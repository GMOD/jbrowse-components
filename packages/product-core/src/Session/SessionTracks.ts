import { readConfObject } from '@jbrowse/core/configuration'
import {
  diffTrackConfig,
  editableConfig,
  flattenTrackConfigDelta,
  mergeTrackConfig,
} from '@jbrowse/core/util'
import { recordStep } from '@jbrowse/core/util/TimeTraveller'
import {
  expandLooseTrackConfig,
  getConfAssemblyNamesOrNone,
  getTrackName,
  trackCatalog,
  trackCatalogEntry,
} from '@jbrowse/core/util/tracks'
import {
  addDisposer,
  applySnapshot,
  getParent,
  getSnapshot,
  getType,
  isAlive,
  isArrayType,
  isStateTreeNode,
  onPatch,
  types,
} from '@jbrowse/mobx-state-tree'
import { autorun, compareStructural, computed } from 'mobx'

import { BaseSessionModel } from './BaseSession.ts'
import { isSessionWithConnections } from './Connections.ts'
import { ReferenceManagementSessionMixin } from './ReferenceManagement.ts'
import { displayForms, hydratedTrackForm } from './hydratedForms.ts'
import { assertNotReaddedDifferently } from './readdedTrackConf.ts'
import { assertTrackConfOutlivesItsAssemblies } from './temporaryAssemblyTracks.ts'
import { baseTracks, sessionEntries, trackSources } from './trackSources.ts'

import type { ConnectionTrackConfigEntry } from './Connections.ts'
import type { ReferringNode } from './ReferenceManagement.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseAssemblyConfigModel } from '@jbrowse/core/assemblyManager'
import type {
  AnyConfiguration,
  AnyConfigurationModel,
  AnyTrackConfig,
  TrackConfigEntry,
} from '@jbrowse/core/configuration'
import type { DisplayForms } from '@jbrowse/core/util'
import type {
  IAnyStateTreeNode,
  IAnyType,
  IMSTArray,
  IType,
  Instance,
} from '@jbrowse/mobx-state-tree'
import type { IComputedValue } from 'mobx'

export interface PlainTrackConfig {
  trackId: string
  [key: string]: unknown
}

// One working copy, plus the resolved config it mirrors. That stamp is the
// cache key, not trackId — see getEditableTrackConfig.
//
// Exported because it reaches an exported signature, so un-exporting it fails
// TS4058 in three files — and only under `pnpm typecheck`, since jest strips
// types.
export interface EditableTrackConfig {
  node: IAnyStateTreeNode
  source: unknown
}

// Not a key count: every delta keeps its trackId, and one can hold nothing but
// content-free display stubs. A stored delta lights the edited badge, so only a
// changed slot — a reset included — counts.
function deltaHasChanges(
  base: PlainTrackConfig,
  delta: PlainTrackConfig,
  forms: DisplayForms,
): boolean {
  return flattenTrackConfigDelta(base, delta, forms).length > 0
}

// The assemblies a track config names that the config.json does not carry.
// `self.jbrowse.assemblies` is the catalog alone — the session's own
// `assemblies` getter adds sessionAssemblies to it, which is the opposite of
// what this asks.
//
// An assembly's `aliases` are names of that assembly, so a track naming one
// names something the catalog carries and publishes like any other. Matching on
// `name` alone diverted it to the session and told the admin the config.json
// has no such assembly while they were looking at it. Read off the configs
// rather than through the assembly manager: the question is what the config.json
// declares, and the manager also answers for sessionAssemblies, which is the
// case this exists to catch.
function assembliesNotInTheCatalog(
  self: { jbrowse: { assemblies: BaseAssemblyConfigModel[] } },
  trackConf: AnyConfiguration,
) {
  const catalog = new Set(
    self.jbrowse.assemblies.flatMap(a => [
      readConfObject(a, 'name'),
      ...readConfObject(a, 'aliases'),
    ]),
  )
  return getConfAssemblyNamesOrNone(trackConf).filter(
    name => !catalog.has(name),
  )
}

/**
 * What a deleted track left behind, for `restoreTrackConf` to put back: its
 * entry and place in the config's tracks or the session's, or the copy kept of
 * a hub track, its edits, and its entry and place in each view that showed it.
 */
export interface DeletedTrack {
  configEntry?: { index: number; conf: TrackConfigEntry }
  sessionEntry?: { index: number; conf: TrackConfigEntry }
  connectionEntry?: ConnectionTrackConfigEntry
  delta?: PlainTrackConfig
  shownIn: { tracks: IMSTArray<IAnyType>; index: number; snapshot: unknown }[]
}

function indexedEntry(list: TrackConfigEntry[], trackId: string) {
  const index = list.findLastIndex(t => t.trackId === trackId)
  return index === -1 ? undefined : { index, conf: list[index]! }
}

function viewEntries(referring: ReferringNode[]) {
  return referring.flatMap(({ node }) => {
    const tracks = getParent<IMSTArray<IAnyType>>(node)
    return isArrayType(getType(tracks))
      ? [{ tracks, index: tracks.indexOf(node), snapshot: getSnapshot(node) }]
      : []
  })
}

interface TrackSnapshot {
  configuration: unknown
}

// A view closed since has nothing to put back
function isShownAgain({ tracks, snapshot }: DeletedTrack['shownIn'][number]) {
  const { configuration } = snapshot as TrackSnapshot
  return (
    !isAlive(tracks) ||
    tracks.some(
      (track: IAnyStateTreeNode) =>
        getSnapshot<TrackSnapshot>(track).configuration === configuration,
    )
  )
}

function withoutDelta(
  deltas: Record<string, PlainTrackConfig>,
  trackId: string,
): Record<string, PlainTrackConfig> {
  const { [trackId]: _dropped, ...rest } = deltas
  return rest
}

// Not evicted: bounded by the distinct ids read this session.
function perIdComputed<T>(derive: (trackId: string) => T) {
  const computeds = new Map<string, IComputedValue<T>>()
  return (trackId: string) => {
    let c = computeds.get(trackId)
    if (!c) {
      c = computed(() => derive(trackId))
      computeds.set(trackId, c)
    }
    return c.get()
  }
}

/**
 * #stateModel SessionTracksManagerSessionMixin
 * Adds tracks to a session: looking one up by trackId among its own tracks,
 * the config's, assembly sequences and connection tracks, adding one, and
 * storing the user's edits to any of them as a delta against its base config.
 */
export function SessionTracksManagerSessionMixin(pluginManager: PluginManager) {
  // A base is the raw config-file object — shorthand `uri`, no display stubs —
  // while a working copy's snapshot is hydrated. Diffing or merging across the
  // two reads every expanded field as an edit, pinning whole adapters into the
  // delta, and every member one form has and the other lacks as a reset. So
  // both sides go through the same schema first; a base is memoized per
  // frozen-base identity, which is stable until a jbrowse.tracks write.
  const hydrate = hydratedTrackForm(pluginManager)
  const forms = displayForms(pluginManager)
  const canonicalBaseCache = new WeakMap<object, TrackConfigEntry>()
  function toPlainConfig(base: TrackConfigEntry): TrackConfigEntry {
    const cached = canonicalBaseCache.get(base)
    if (cached) {
      return cached
    }
    const hydrated = hydrate(base) as TrackConfigEntry
    canonicalBaseCache.set(base, hydrated)
    return hydrated
  }
  function mergedOver(plainBase: TrackConfigEntry, delta: PlainTrackConfig) {
    return mergeTrackConfig(plainBase, delta, forms)
  }
  return types
    .compose(
      'SessionTracksManagerSessionMixin',
      BaseSessionModel(pluginManager),
      ReferenceManagementSessionMixin(pluginManager),
    )
    .props({
      /**
       * #property
       * Tracks the session added, each entry the base its edits
       * (trackConfigDeltas) diff against, as a config.json entry is for a
       * config track.
       */
      sessionTracks: types.stripDefault(
        types.array(pluginManager.pluggableConfigSchemaType('track')),
        [],
      ),
      /**
       * #property
       * Per-track config overrides, keyed by trackId, stored as a *delta*
       * against the base config (the sessionTracks or jbrowse.tracks entry)
       * rather than a full copy —
       * so a later change to an untouched field of the base still flows through
       * (see trackConfigDelta.ts). A `null` member resets a slot the base sets.
       * An admin's edits land here too, and reach jbrowse.tracks only through
       * `promoteTrackConfigDeltas`. Frozen (not a typed track array) on purpose: a typed
       * create() would fill defaults, erasing the "unset vs default"
       * distinction the delta merge relies on.
       *
       * `stripDefault` for the reason every other persisted prop beside it has
       * it: without it the empty map is written into every snapshot and every
       * share link, so a session that never overrode a track still ships
       * `"trackConfigDeltas":{}`. It was the one prop added since that convention
       * without it.
       */
      trackConfigDeltas: types.stripDefault(
        types.frozen<Record<string, PlainTrackConfig>>(),
        {},
      ),
    })
    .volatile(() => ({
      /**
       * Per-track private working copies, keyed by trackId. A plain
       * Map — not observable, not persisted — mirroring the pluginManager
       * hydration cache: it holds the live MST config node a shown track's
       * in-place quick-edits mutate, so the shared frozen base is never touched.
       * See
       * [ADR-032](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/architecture-decision-records/adr-032-track-config-nodes-are-throwaway-views.md).
       *
       * Not evicted: it's a pure memoization cache, bounded by the count of
       * distinct tracks shown this session (each entry a lazily-hydrated config
       * node), holding no authoritative state — the persisted delta is the
       * source of truth, and reset/programmatic edits keep a retained copy in
       * sync. Retention is volatile RAM only (never serialized), so it's not
       * worth a reference-counted prune at every track-removal path.
       *
       * Each entry stores the resolved config it mirrors, so a delta or base
       * replaced from outside this mixin invalidates it — see
       * `getEditableTrackConfig`.
       */
      editableTrackConfigs: new Map<string, EditableTrackConfig>(),
      /**
       * The save each edited working copy is waiting on, with its timer.
       */
      pendingTrackSaves: new Map<() => void, ReturnType<typeof setTimeout>>(),
    }))
    .volatile(self => ({
      /**
       * The indexes behind the lookups below, each cached while observed.
       */
      trackSources: trackSources(self),
    }))
    .views(self => {
      const { sequencesById, connectionBasesById, baseIndex, trackIdsByAlias } =
        self.trackSources
      // A session or config track wins over a hub track of the same id
      function trackBaseById(id: string): TrackConfigEntry | undefined {
        return baseIndex.get().byId.get(id) ?? connectionBasesById.get().get(id)
      }
      // Reads the id indexes only, which no settings edit rebuilds
      function canonicalTrackId(id: string) {
        return id in sequencesById.get() || trackBaseById(id)
          ? id
          : (trackIdsByAlias.get().get(id) ?? id)
      }
      // Memoize merged configs per (base object, delta value) pair so the tracks
      // getter returns stable object identity across unrelated recomputes. A
      // fresh merged object each time would rehydrate a new MST node in
      // TrackConfigurationReference, losing open display state.
      // Both keys have stable identity until they actually change: a track's
      // delta only when that track is edited, and the base only on a
      // jbrowse.tracks write or a sessionTracks entry replaced. This relies on
      // a base config never mutating in place. If an in-place base edit is ever
      // added, key this cache on base content too.
      const mergeCache = new WeakMap<
        object,
        { delta: PlainTrackConfig; merged: TrackConfigEntry }
      >()
      function withDelta(
        base: TrackConfigEntry,
        delta: PlainTrackConfig | undefined,
      ) {
        if (!delta) {
          return base
        }
        const cached = mergeCache.get(base)
        if (cached?.delta === delta) {
          return cached.merged
        }
        const merged = mergedOver(toPlainConfig(base), delta)
        mergeCache.set(base, { delta, merged })
        return merged
      }
      // A write replaces the whole delta map but keeps every other id's delta
      // by identity, so reading one id's through its own computed wakes only
      // the edited track's readers.
      const deltaFor = perIdComputed(trackId => self.trackConfigDeltas[trackId])
      const sequenceBaseFor = perIdComputed(trackId => {
        const sequence = sequencesById.get()[trackId]
        return sequence && isStateTreeNode(sequence)
          ? getSnapshot<TrackConfigEntry>(sequence)
          : undefined
      })
      const baseFor = perIdComputed(trackId => {
        const base = trackBaseById(trackId) ?? sequenceBaseFor(trackId)
        return base ? toPlainConfig(base) : undefined
      })
      return {
        /**
         * #getter
         * Each track's base by trackId: its sessionTracks entry, else its
         * config.json entry. Rebuilt when either list changes, never on an
         * edit.
         */
        get trackBasesById(): Map<string, TrackConfigEntry> {
          return baseIndex.get().byId
        },
        /**
         * #method
         * The trackId `id` names: itself when a track, assembly sequence or
         * connection track has it, else the track listing it in `aliases`,
         * else `id` unchanged. Compare or key an id from a session, link,
         * search index or caller by this.
         */
        canonicalTrackId,
        /**
         * #method
         * The assembly's own sequence track config under `id`, before any
         * edit, or undefined.
         */
        assemblySequenceById(id: string): AnyTrackConfig | undefined {
          return sequencesById.get()[id]
        },
        /**
         * #method
         * The entry `id`'s edits diff against: its `trackBasesById` entry,
         * else its connection's entry, which is the copy kept when the track
         * was opened or else the live hub's.
         */
        trackBaseById,
        /**
         * #method
         * `base` with its delta (trackConfigDeltas) merged over it, or `base`
         * itself by identity when it has none, which keeps the hydration cache
         * warm.
         */
        withTrackEdits(base: TrackConfigEntry): TrackConfigEntry {
          return withDelta(base, deltaFor(base.trackId))
        },
        /**
         * #method
         * An assembly's sequence track with its delta (trackConfigDeltas)
         * merged over it, the same as any track's. Its base is a snapshot of
         * the assembly's node, so an edit lands in a working copy and a delta
         * rather than in the assembly config.
         */
        withSequenceEdits(sequence: AnyTrackConfig): AnyTrackConfig {
          const base = sequenceBaseFor(sequence.trackId)
          return base ? withDelta(base, deltaFor(base.trackId)) : sequence
        },
        /**
         * #getter
         * Session tracks first, then the config tracks, each with its edits.
         * An edit copies the list of bases and lays each delta at its track's
         * position, so past that copy it costs the count of edited tracks.
         */
        get tracks(): TrackConfigEntry[] {
          const { list, at } = baseIndex.get()
          const tracks = list.slice()
          for (const [trackId, delta] of Object.entries(
            self.trackConfigDeltas,
          )) {
            const i = at.get(trackId)
            if (i !== undefined) {
              tracks[i] = withDelta(list[i]!, delta)
            }
          }
          return tracks
        },
        /**
         * #method
         * The entry `trackId` edits over, hydrated: the one the session added
         * it with, its config.json entry, or its hub's (`trackBaseById`), else
         * the assembly sequence it names. What a display's "is this
         * arranged" and "reset" compare its live config against. Per-id
         * reactive, and resolving an alias, like `getTrackById`.
         */
        baseTrackConfig(trackId: string): TrackConfigEntry | undefined {
          return baseFor(canonicalTrackId(trackId))
        },
        /**
         * #method
         * The overridden slots for `trackId` (empty when it has no delta): each
         * changed setting's path, its base/default value and the edited value.
         * Drives the "view changes" dialog opened from the edited badge.
         */
        getTrackConfigChanges(trackId: string) {
          // Every rendered track row asks this (the edited badge); only an
          // edited one has a delta, so an unedited row subscribes to no base.
          const delta = deltaFor(trackId)
          const base = delta ? baseFor(trackId) : undefined
          return delta && base
            ? flattenTrackConfigDelta(base, delta, forms)
            : []
        },
      }
    })
    .extend(self => {
      const { sequenceOwners, sequencesById, connectionBasesById } =
        self.trackSources
      const sequencesWithEdits = computed<Record<string, AnyTrackConfig>>(
        () =>
          Object.fromEntries(
            Object.entries(sequencesById.get()).map(([trackId, sequence]) => [
              trackId,
              self.withSequenceEdits(sequence),
            ]),
          ),
        { name: 'sequencesWithEdits' },
      )
      // Kept against the lists it was built from rather than held, since
      // holding it would rebuild it on every edit
      let tracksById:
        | {
            tracks: TrackConfigEntry[]
            sequences: Record<string, AnyTrackConfig>
            connectionBases: Map<string, TrackConfigEntry>
            record: Record<string, AnyTrackConfig>
          }
        | undefined
      function exactTrackById(id: string) {
        const sequence = sequencesById.get()[id]
        const base = self.trackBaseById(id)
        return sequence
          ? self.withSequenceEdits(sequence)
          : base && self.withTrackEdits(base)
      }
      // Per-id computeds backing getTrackById, so an id's readers wake only
      // when it resolves to another config. Not evicted: bounded by the
      // distinct ids resolved this session.
      const trackByIdComputeds = new Map<
        string,
        IComputedValue<AnyTrackConfig | undefined>
      >()
      return {
        views: {
          /**
           * #method
           * Config for one trackId — a track, assembly sequence, or connection
           * track — or undefined. Per-id reactive: every display resolves its
           * config through this (via TrackConfigurationReference) and
           * subscribes only to that track's id, so one track's settings edit doesn't
           * re-render the others. An alias resolves to its track, which
           * carries its current trackId.
           */
          getTrackById(id: string): AnyTrackConfig | undefined {
            let c = trackByIdComputeds.get(id)
            if (!c) {
              c = computed(() => exactTrackById(self.canonicalTrackId(id)))
              trackByIdComputeds.set(id, c)
            }
            return c.get()
          },
          /**
           * #getter
           * Every track the session can show, as `trackCatalogEntry` records
           * of trackId, name, type, assemblyNames, category and description:
           * `tracks`, the connections' tracks, and each assembly's sequence
           * track, which `tracks` leaves out
           */
          get trackCatalog() {
            return [
              ...trackCatalog(self),
              ...Object.values(sequencesWithEdits.get()).map(conf =>
                trackCatalogEntry(conf, { assemblies: sequenceOwners.get() }),
              ),
            ]
          },
          /**
           * #method
           * Every track config the session can resolve, keyed by trackId.
           * Prefer the per-id reactive `getTrackById(id)`: this map is rebuilt
           * over every track on the first read after any edit, and reading it
           * subscribes the caller to all of them. Kept for plugins that look
           * up ids in a non-reactive context.
           *
           * @deprecated
           */
          getTracksById(): Record<string, AnyTrackConfig> {
            const { tracks } = self
            const sequences = sequencesWithEdits.get()
            const connectionBases = connectionBasesById.get()
            if (
              tracksById?.tracks !== tracks ||
              tracksById.sequences !== sequences ||
              tracksById.connectionBases !== connectionBases
            ) {
              tracksById = {
                tracks,
                sequences,
                connectionBases,
                record: Object.fromEntries([
                  ...[...connectionBases.values()].map(t => [
                    t.trackId,
                    self.withTrackEdits(t),
                  ]),
                  ...tracks.map(t => [t.trackId, t]),
                  ...Object.entries(sequences),
                ]),
              }
            }
            return tracksById.record
          },
        },
        actions: {
          // Holds the indexes getTrackById reads and the track list, so a
          // reader outside any reaction (ranking search hits: 33ms per search
          // unheld on a 2000-track config, 0.07ms held; the search box's
          // adapter list) gets the cache too. Not `keepAlive`: that
          // subscription never ends, and it reaches jbrowse.tracks on the
          // root, so it pinned every superseded session for the tab's life.
          afterAttach() {
            addDisposer(
              self,
              autorun(
                () => {
                  void self.tracks
                  void self.trackBasesById
                  sequencesWithEdits.get()
                  connectionBasesById.get()
                },
                { name: 'trackIndex' },
              ),
            )
          },
        },
      }
    })
    .views(self => ({
      /**
       * #method
       * Whether `trackId` has an edit over its base config, which drives
       * the "Reset track settings" item and the edited badge. Changed slots,
       * not mere presence in trackConfigDeltas: a delta can hold only
       * content-free display stubs, which must not read as an override.
       */
      isTrackOverride(trackId: string): boolean {
        return self.getTrackConfigChanges(trackId).length > 0
      },
      /**
       * #getter
       * The edited tracks `promoteTrackConfigDeltas` can write: those whose
       * base is a config.json entry. A session track's delta has no file to
       * go to.
       */
      get promotableTrackIds(): string[] {
        const sessionIds = new Set(self.sessionTracks.map(t => t.trackId))
        return Object.keys(self.trackConfigDeltas).filter(
          id => !sessionIds.has(id) && self.trackBasesById.has(id),
        )
      },
    }))
    .actions(self => ({
      afterAttach() {
        // One-time format upgrade: a legacy session stored a non-admin's edits as
        // a full-config sessionTracks entry shadowing the same-id admin track.
        // Convert those to deltas so the whole app uses one override mechanism.
        // Genuinely-added session tracks (no matching base) are left in place.
        // A shadow saved before its admin track was renamed matches an alias.
        const configById = new Map<string, TrackConfigEntry>(
          baseTracks(self).flatMap(t =>
            [...(t.aliases ?? []), t.trackId].map(id => [id, t]),
          ),
        )
        const legacy = self.sessionTracks.filter(t => configById.has(t.trackId))
        if (legacy.length > 0) {
          const deltas = { ...self.trackConfigDeltas }
          for (const track of legacy) {
            const base = configById.get(track.trackId)!
            const plainBase = toPlainConfig(base)
            const delta = diffTrackConfig(
              plainBase,
              {
                ...getSnapshot<PlainTrackConfig>(track),
                trackId: base.trackId,
              },
              forms,
            ) as PlainTrackConfig
            // a legacy override identical to its base contributes no changed
            // slots: drop it rather than migrate a content-free delta
            if (deltaHasChanges(plainBase, delta, forms)) {
              deltas[base.trackId] = delta
            }
          }
          self.trackConfigDeltas = deltas
          for (const track of legacy) {
            self.sessionTracks.remove(track)
          }
        }
        // An edit saved before its track was renamed is keyed by, and carries,
        // an id the track now lists in `aliases`. One the track also has under
        // its current id is the later edit, and wins.
        const entries = Object.entries(self.trackConfigDeltas)
        if (entries.some(([id]) => self.canonicalTrackId(id) !== id)) {
          const ids = new Set(entries.map(([id]) => id))
          self.trackConfigDeltas = Object.fromEntries(
            entries.flatMap(([id, delta]) => {
              const trackId = self.canonicalTrackId(id)
              return trackId === id
                ? [[id, delta]]
                : ids.has(trackId)
                  ? []
                  : [[trackId, { ...delta, trackId }]]
            }),
          )
        }
      },
    }))
    .actions(self => {
      // A cleared delta reverts the track's live working copy to the base in
      // place, so an open view re-renders to the default. applySnapshot keeps
      // the node identity (existing observers just update); no-op for a track
      // that was never shown (no working copy).
      function revertEditableTrackConfig(trackId: string) {
        const entry = self.editableTrackConfigs.get(trackId)
        const base = self.baseTrackConfig(trackId)
        if (entry && base) {
          applySnapshot(entry.node, base)
        }
      }
      // Re-stamp a working copy with what its track resolves to after a write,
      // so the copy this mixin just persisted from stays the one the next read
      // resolves.
      function stampEditableTrackConfig(trackId: string) {
        const entry = self.editableTrackConfigs.get(trackId)
        if (entry) {
          entry.source = self.getTrackById(trackId)
        }
      }
      // Single writer for trackConfigDeltas (pass undefined to clear). Clearing
      // also reverts the working copy, which is what makes a Reset visible in an
      // open view. A hub track's copy is kept while it has a delta, so writing
      // one keeps the copy it was diffed against, and clearing one drops the
      // copy of a track no view shows.
      function writeDelta(
        trackId: string,
        delta: PlainTrackConfig | undefined,
      ) {
        if (delta && isSessionWithConnections(self)) {
          self.captureConnectionTrack(trackId)
        }
        self.trackConfigDeltas = delta
          ? { ...self.trackConfigDeltas, [trackId]: delta }
          : withoutDelta(self.trackConfigDeltas, trackId)
        if (!delta) {
          revertEditableTrackConfig(trackId)
        }
        stampEditableTrackConfig(trackId)
        if (!delta && isSessionWithConnections(self)) {
          self.pruneConnectionTrackConfig(trackId)
        }
      }
      // Push a *programmatic* update (the config editor's Apply, or any
      // updateTrackConfiguration not driven by this node's own live edits) into
      // the working copy. When the node IS the edit source its snapshot already
      // equals fullConfig, so this skips — which also avoids clobbering an
      // in-progress live drag.
      function syncEditableTrackConfig(
        trackId: string,
        fullConfig: PlainTrackConfig,
      ) {
        const entry = self.editableTrackConfigs.get(trackId)
        if (entry && !compareStructural(getSnapshot(entry.node), fullConfig)) {
          applySnapshot(entry.node, fullConfig)
        }
      }
      // A working copy's own snapshot, which the saver passes, is already in
      // the schema's form; anything else a caller hands in may not be.
      function inTrackForm(trackConf: PlainTrackConfig) {
        const entry = self.editableTrackConfigs.get(trackConf.trackId)
        return entry && getSnapshot(entry.node) === trackConf
          ? trackConf
          : hydrate(trackConf)
      }
      // The session-scoped add, shared by the action that always means the
      // session and the one that means it only for a non-admin. A plain closure
      // rather than `this.addSessionTrackConf` so neither action's inferred
      // return type depends on the other's.
      function addToSession(loose: AnyConfiguration) {
        const trackConf = expandLooseTrackConfig(loose, pluginManager)
        const { trackId, type } = trackConf as {
          type: string
          trackId: string
        }
        if (!type) {
          throw new Error(`track type not specified for "${trackId}"`)
        }
        assertTrackConfOutlivesItsAssemblies(self, trackConf, 'sessionTracks')
        // Dedupe against everything the session can already resolve — config
        // catalog (jbrowse.tracks), assembly sequences, connection tracks and
        // prior sessionTracks — not just sessionTracks. Re-adding a config
        // already in the catalog would otherwise push a full shadow into
        // sessionTracks, silently demoting a catalog track to a session track
        // and dropping its trackConfigDeltas override semantics. An id a track
        // lists in `aliases` is that track's too.
        const existing = self.getTrackById(trackId)
        if (existing) {
          // by its base, since the session's own edits do not make a track
          // another one; an alias names a track by an id of its past
          if (existing.trackId === trackId) {
            assertNotReaddedDifferently(
              pluginManager,
              self.trackBaseById(trackId) ?? existing,
              { ...trackConf, trackId, type },
            )
          }
          return existing
        }
        // sessionTracks is a typed MST array (unlike the frozen
        // jbrowse.tracks), so an invalid config throws on push. Surface it as
        // a snackbar and skip the add, rather than letting it crash the app.
        try {
          const length = self.sessionTracks.push(trackConf)
          return self.sessionTracks[length - 1]
        } catch (e) {
          self.notifyError(
            `Track "${trackId}" has an invalid configuration: ${e}`,
            e,
          )
          return undefined
        }
      }
      return {
        /**
         * #action
         * Add a track config to *this session*: it is added to `sessionTracks`,
         * travels with the session when it is saved or shared, and never
         * reaches the config.json the server hands every visitor.
         *
         * **The default destination.** Everything that is not an Add-track
         * workflow wants this one, whoever is looking — a session spec's
         * `sessionTracks`, a URL's `&sessionTracks=`, and every track a feature
         * stands up on the user's behalf. Mirrors `addSessionConnectionConf` in
         * the connections mixins.
         *
         * Returns the entry, which is the track's base: edit the track through
         * `updateTrackConfiguration` or a display's `setConf`, not the entry.
         */
        addSessionTrackConf(trackConf: AnyConfiguration) {
          return addToSession(trackConf)
        },

        /**
         * #action
         * Publish a track config to the shared catalog if this user can, and
         * fall back to their session if they cannot: an admin's goes to
         * `jbrowse.tracks`, which the admin server writes back into the
         * config.json every visitor is served; everyone else's goes to
         * `sessionTracks`.
         *
         * **Call it only from the "Add track" workflows**, where an admin
         * adding a track means to add it for the whole site. For a track a
         * feature creates on the user's behalf (a search result, a computed
         * consensus, a reconstruction's segment labels), one admin click on
         * this publishes it to every visitor, and each later click publishes
         * another copy, because the per-launch trackId prevents deduplication.
         * Use `addSessionTrackConf` above for those.
         *
         * An admin's track still goes to the session when it names an assembly
         * the config.json does not contain: a session spec's assembly, a MAF
         * sample's genome, or a comparative view's synthesized pair. The
         * Add-track widget takes its assembly from the containing view, so an
         * admin adding a track in such a view passes a name no visitor can
         * resolve. A published entry would go to every visitor, and no visitor could
         * draw it. A session entry keeps the track usable and writes no
         * dangling entry; a snackbar names the assembly that caused the
         * fallback.
         *
         * **The snackbar names the assembly and not the track**, so a batch
         * produces one message: `pushSnackbarMessage` dedupes on the exact
         * text, and `BulkAddTracksWorkflow` publishes in a loop. Including the
         * track name would show one snackbar per file to an admin adding
         * thirty. The assembly is all the admin needs to act on.
         */
        publishTrackConf(trackConf: AnyConfiguration) {
          if (!self.adminMode) {
            return addToSession(trackConf)
          }
          const missing = assembliesNotInTheCatalog(self, trackConf)
          if (!missing.length) {
            assertTrackConfOutlivesItsAssemblies(
              self,
              trackConf,
              'jbrowse.tracks',
            )
            return editableConfig(self).addTrackConf(trackConf)
          }
          self.notify(
            `A track naming assembly "${missing.join('", "')}" goes to this session rather than to the site configuration: the config.json does not carry that assembly, so a published track naming it would be served to every visitor and drawn by none of them.`,
            'info',
          )
          return addToSession(trackConf)
        },

        /**
         * #action
         * Deprecated alias of `addSessionTrackConf`. Call that, or
         * `publishTrackConf`.
         *
         * @deprecated
         *
         * Kept because a prebuilt plugin bundle reaches this by name at runtime
         * and cannot be recompiled — `jbrowse-plugin-civic` adds its track
         * with it, and a member lookup that stops resolving throws nothing at all
         * (`pluginFacingSessionApi.test.ts` is the guard). It means the session,
         * which is the destination every such caller wanted: a track a plugin
         * stands up for one user is not a catalog entry. Nothing in tree may
         * call it — `no-restricted-syntax` says so.
         */
        addTrackConf(trackConf: AnyConfiguration) {
          return addToSession(trackConf)
        },

        /**
         * #action
         * Persist an edited track config as a delta (trackConfigDeltas) against
         * its base (`baseTrackConfig`) — only the changed slots — so the edits
         * persist, are shared, undo and reset, while changes to untouched
         * fields of the base still flow through. An admin's edit is a delta
         * like anyone's: it reaches the config.json the server hands every
         * visitor only through `promoteTrackConfigDeltas`.
         */
        updateTrackConfiguration(trackConf: PlainTrackConfig) {
          const { trackId } = trackConf
          const plainBase = self.baseTrackConfig(trackId)
          if (plainBase) {
            const delta = diffTrackConfig(
              plainBase,
              inTrackForm(trackConf),
              forms,
            ) as PlainTrackConfig
            // an edit that nets back to the base clears any prior override
            if (deltaHasChanges(plainBase, delta, forms)) {
              // An edit saved at once (`persistConfigurationNow`) is saved
              // again by the working copy's own saver, with an identical
              // delta. Skip a structurally-identical re-store: writing a fresh
              // trackConfigDeltas object would churn its identity and make the
              // tracks getter rehydrate a new merged node for no real change.
              const existing = self.trackConfigDeltas[trackId]
              if (!existing || !compareStructural(existing, delta)) {
                writeDelta(trackId, delta)
              }
              syncEditableTrackConfig(trackId, trackConf)
            } else if (trackId in self.trackConfigDeltas) {
              writeDelta(trackId, undefined)
            }
          } else {
            // a track holding its config inline has no base to diff against
            syncEditableTrackConfig(trackId, trackConf)
            stampEditableTrackConfig(trackId)
          }
        },

        /**
         * #action
         * Save the track edits still waiting out their 400 ms. Undo, a share
         * link, an export and the save a closing session makes call it before
         * they read the session's snapshot; an autosave need not, since the
         * save itself wakes it.
         */
        savePendingTrackEdits() {
          for (const save of [...self.pendingTrackSaves.keys()]) {
            save()
          }
        },

        /**
         * #action
         * Write this session's track edits into the base configs — the
         * config.json an admin server hands every visitor — and drop the
         * deltas they were held in. One track's, or every track's when
         * `trackId` is omitted, of `promotableTrackIds`: a session track's
         * edits stay in the session. An admin's alone: anyone else's base is
         * the in-memory copy of a file they cannot write.
         */
        promoteTrackConfigDeltas(trackId?: string) {
          if (!self.adminMode) {
            throw new Error('only an admin can save track settings to config')
          }
          this.savePendingTrackEdits()
          const promotable = self.promotableTrackIds
          const ids =
            trackId === undefined
              ? promotable
              : promotable.includes(trackId)
                ? [trackId]
                : []
          const bases = self.trackBasesById
          for (const id of ids) {
            const base = bases.get(id)!
            editableConfig(self).updateTrackConf(
              mergedOver(toPlainConfig(base), self.trackConfigDeltas[id]!),
            )
            writeDelta(id, undefined)
          }
        },

        /**
         * #action
         * Drop a track's delta (trackConfigDeltas) so it reverts to its base,
         * the sessionTracks or jbrowse.tracks entry. Unlike deleteTrackConf this
         * does not dereference the track from open views — the base config
         * re-resolves in place, so an open track stays open and simply reverts.
         */
        resetTrackConfiguration(trackId: string) {
          if (trackId in self.trackConfigDeltas) {
            writeDelta(trackId, undefined)
          }
        },

        /**
         * #action
         */
        deleteTrackConf(trackConf: { trackId: string }) {
          const { trackId } = trackConf
          self.dereferenceTrack(trackId, self.getReferring(trackId))
          if (self.adminMode) {
            editableConfig(self).deleteTrackConf(trackConf)
          }
          // A delta only outlives its base if the base is gone, so drop it here
          // rather than strand it.
          if (trackId in self.trackConfigDeltas) {
            writeDelta(trackId, undefined)
            self.editableTrackConfigs.delete(trackId)
          }
          const idx = self.sessionTracks.findIndex(t => t.trackId === trackId)
          if (idx === -1) {
            return undefined
          }
          return self.sessionTracks.splice(idx, 1)
        },

        /**
         * #action
         * `deleteTrackConf` as one undoable step, then a snackbar whose Undo
         * puts the track back (`restoreTrackConf`). Ctrl+Z restores it the
         * same way, because the config.json half of the delete is outside the
         * session the history snapshots. The track menu's Delete track calls
         * this.
         */
        deleteTrackConfWithUndo(trackConf: AnyTrackConfig) {
          this.deleteTrackConfsWithUndo([trackConf])
        },

        /**
         * #action
         * `deleteTrackConfWithUndo` for several tracks: one undoable step and
         * one snackbar. The track selector's bulk Delete tracks calls this.
         */
        deleteTrackConfsWithUndo(trackConfs: AnyTrackConfig[]) {
          const trackIds = [...new Set(trackConfs.map(c => c.trackId))]
          // what each delete left behind, captured just before it, against
          // the lists as the deletes before it left them; restoring in reverse
          // puts each back into the list it was taken from, so the saved
          // indexes stay right
          let deleted: DeletedTrack[] = []
          const remove = () => {
            deleted = trackIds.map(trackId => {
              const entry: DeletedTrack = {
                configEntry: self.adminMode
                  ? indexedEntry(self.jbrowse.tracks, trackId)
                  : undefined,
                sessionEntry: indexedEntry(sessionEntries(self), trackId),
                connectionEntry: isSessionWithConnections(self)
                  ? self.connectionTrackConfigs[trackId]
                  : undefined,
                delta: self.trackConfigDeltas[trackId],
                shownIn: viewEntries(self.getReferring(trackId)),
              }
              this.deleteTrackConf({ trackId })
              return entry
            })
          }
          const restore = () => {
            for (const entry of deleted.toReversed()) {
              this.restoreTrackConf(entry)
            }
          }
          const message =
            trackIds.length === 1
              ? `Deleted ${getTrackName(trackConfs[0]!, self)}`
              : `Deleted ${trackIds.length} tracks`
          recordStep(self.root, { redo: remove, undo: restore })
          self.notify(message, 'info', {
            name: 'Undo',
            onClick: () => {
              // a hub track keeps its base through a delete, so what it lost,
              // its edits and its places in views, is what says it is back
              const isBack =
                trackIds.some(id => self.trackBasesById.has(id)) ||
                deleted.every(
                  ({ configEntry, sessionEntry, delta, shownIn }) =>
                    !configEntry &&
                    !sessionEntry &&
                    (!delta || delta.trackId in self.trackConfigDeltas) &&
                    shownIn.every(isShownAgain),
                )
              if (!isBack) {
                recordStep(self.root, { redo: restore, undo: remove })
              }
            },
          })
        },

        /**
         * #action
         * Put back a track `deleteTrackConfWithUndo` deleted: its config at
         * its old place, its edits, and its entry in each view still open
         * that showed it and does not show it again already.
         */
        restoreTrackConf({
          configEntry,
          sessionEntry,
          connectionEntry,
          delta,
          shownIn,
        }: DeletedTrack) {
          if (connectionEntry && isSessionWithConnections(self)) {
            const { connectionId, config } = connectionEntry
            self.setConnectionTrackConfig(config.trackId, connectionId, config)
          }
          if (configEntry) {
            editableConfig(self).addTrackConf(
              configEntry.conf,
              configEntry.index,
            )
          }
          if (sessionEntry) {
            self.sessionTracks.splice(sessionEntry.index, 0, sessionEntry.conf)
          }
          if (delta) {
            writeDelta(delta.trackId, delta)
          }
          for (const entry of shownIn) {
            if (!isShownAgain(entry)) {
              entry.tracks.splice(entry.index, 0, entry.snapshot)
            }
          }
        },
      }
    })
    .views(self => {
      const editableBySchema = new Map<
        IAnyType,
        (trackId: string) => AnyConfigurationModel | undefined
      >()
      function savesItsEdits(
        trackId: string,
        schemaType: IAnyType,
        node: AnyConfigurationModel,
      ) {
        const pending = self.pendingTrackSaves
        const save = () => {
          clearTimeout(pending.get(save))
          pending.delete(save)
          // a copy an undo or a session restore has since replaced
          // would write the undone value back
          if (
            isAlive(self) &&
            editableTrackConfig(trackId, schemaType) === node
          ) {
            self.updateTrackConfiguration(getSnapshot<PlainTrackConfig>(node))
          }
        }
        onPatch(node, () => {
          clearTimeout(pending.get(save))
          pending.set(save, setTimeout(save, 400))
        })
        return node
      }
      function workingCopy(
        resolved: TrackConfigEntry,
        schemaType: IType<unknown, unknown, AnyConfigurationModel>,
      ) {
        const existing = self.editableTrackConfigs.get(resolved.trackId)
        const node: AnyConfigurationModel =
          existing?.source === resolved
            ? existing.node
            : savesItsEdits(
                resolved.trackId,
                schemaType,
                schemaType.create(resolved, { pluginManager }),
              )
        if (existing?.node !== node) {
          self.editableTrackConfigs.set(resolved.trackId, {
            node,
            source: resolved,
          })
        }
        return node
      }
      function editableTrackConfig(
        trackId: string,
        schemaType: IAnyType,
      ): AnyConfigurationModel | undefined {
        let editable = editableBySchema.get(schemaType)
        if (!editable) {
          editable = perIdComputed(id => {
            const resolved = self.getTrackById(id)
            return !resolved || isStateTreeNode(resolved)
              ? resolved
              : workingCopy(resolved, schemaType)
          })
          editableBySchema.set(schemaType, editable)
        }
        return editable(trackId)
      }
      return {
        /**
         * #method
         * The config node `trackId` resolves to: a live node as it stands,
         * otherwise a private working copy of its current frozen (base+delta)
         * config, so a shown track's in-place quick-edits (setSlot) mutate
         * this copy and never the shared frozen base (see ADR-032). The session
         * saves an edit to the copy as a delta 400 ms after the last one, or
         * when `savePendingTrackEdits` asks.
         * Called by TrackConfigurationReference during lazy hydration.
         *
         * Cached against the resolved config it was built from, not by trackId
         * alone. A write this mixin makes re-stamps the entry, so the copy an
         * edit is still being typed into is never swapped out mid-keystroke;
         * a delta or base replaced from outside — an undo's `applySnapshot` on
         * the session, a session restore, a session track deleted and added
         * again under its id — cannot, so the next read rebuilds the copy from
         * what now resolves. Per-id reactive on the node rather than the
         * config, so a display reading its config does not recompute when
         * the track's working copy is persisted. Per schema type as well, since
         * an id re-added under another track type resolves through that
         * type's reference.
         */
        getEditableTrackConfig: editableTrackConfig,
      }
    })
}

/** Session mixin MST type for a session that has `sessionTracks` */
export type SessionWithSessionTracksType = ReturnType<
  typeof SessionTracksManagerSessionMixin
>

/** Instance of a session that has `sessionTracks` */
export type SessionWithSessionTracks = Instance<SessionWithSessionTracksType>

// The `isSessionWithSessionTracks` guard that used to live here now lives in
// `@jbrowse/core/util/types` beside the rest of the session capability guards.
// Its only caller was the hierarchical track selector — a plugin, which could
// not reach product-core through the ABI it publishes against, so this package
// was a runtime dependency of two shipped plugins for three type guards.
