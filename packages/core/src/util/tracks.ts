// Re-exported because `@jbrowse/core/util/tracks` is the path plugins import it
// from. It must come first: `../configuration` imports the util barrel, which
// imports this module back, and a re-export declared after that cycle has a
// getter that fires before its own require has run.
export { getFileName } from './getFileName.ts'

// Lives in `./mstUtils.ts` with the rest of the tree walks, and is re-exported
// here because `@jbrowse/core/util/tracks` is a plugin ABI module that offers
// it. `fetchContext.ts` takes it from mstUtils instead, which is what keeps the
// configuration schemas this file pulls in out of the fetch harness's graph.
export { getRpcSessionId } from './parentWalk.ts'
export { localIndexNeed, makeIndex } from './formatGuessers.ts'
export { pickDisplayForView, resolveDisplayConf } from './displayChoice.ts'
export {
  clearFileFromCache,
  getFileFromCache,
  hasFileHandlesInCache,
  setFileInCache,
} from './fileHandleFiles.ts'
export {
  adapterAssemblyNames,
  adapterNamespaceNames,
  adapterSpelling,
  spellingAmong,
} from './adapterAssemblyNames.ts'

export {
  isLooseTrackConfig,
  type LooseTrackInput,
} from '@jbrowse/add-track-core'

import {
  currentTextSearch,
  isLooseTrackConfig,
  looseIndexUri,
  type LooseTrackInput,
} from '@jbrowse/add-track-core'
import {
  asModelType,
  getParent,
  getSnapshot,
  getType,
  hasParent,
  isAlive,
  isStateTreeNode,
} from '@jbrowse/mobx-state-tree'

import { isConfigurationModel, readConfObject } from '../configuration/index.ts'
import { adapterConfigCacheKey } from '../data_adapters/dataAdapterCache.ts'
import {
  adapterCapabilities,
  displayTypesFedBy,
} from '../pluggableElementTypes/models/baseTrackConfig.ts'
import { migrateDisplayEntry } from '../pluggableElementTypes/models/migrateTrackConfig.ts'
import { adapterSpelling } from './adapterAssemblyNames.ts'
import { withAbsoluteLocations } from './addRelativeUris.ts'
import { chooseDisplay } from './displayChoice.ts'
import { expandSearchIndexes } from './expandLooseSearchIndex.ts'
import {
  getFileFromCache,
  noteFileHandleId,
  setFileInCache,
} from './fileHandleFiles.ts'
import {
  getFileHandle,
  storeFileHandle,
  verifyPermission,
} from './fileHandleStore.ts'
import { getFileName } from './getFileName.ts'
import {
  getContainingView,
  getEnv,
  getSession,
  objectHash,
} from './mstUtils.ts'
import { isPlainObject } from './objectUtils.ts'
import { getNotificationSink } from './sessionServices.ts'
import { isBlobLocation, isFileHandleLocation } from './types/data.ts'
import { isViewModel } from './types/index.ts'
import {
  displayConfigSchema,
  displayMisnamed,
  unappliedSettingsMessages,
} from './unknownSnapshotKeys.ts'

import type PluginManager from '../PluginManager.ts'
import type { BaseAssemblyConfigModel } from '../assemblyManager/assemblyConfigSchema.ts'
import type {
  AnyConfiguration,
  AnyConfigurationModel,
  AnyTrackConfig,
  TrackConfigEntry,
} from '../configuration/index.ts'
import type { TrackConfigModel } from '../pluggableElementTypes/models/baseTrackConfig.ts'
import type { TrackConfigSnapshot } from '../pluggableElementTypes/models/migrateTrackConfig.ts'
import type { DisplayConfSnapshot } from './displayChoice.ts'
import type {
  BlobLocation,
  FileHandleLocation,
  FileLocation,
  PreBlobLocation,
  PreFileLocation,
} from './types/data.ts'
import type { AbstractViewContainer, TrackCatalog } from './types/index.ts'
import type { UnappliedSetting } from './unknownSnapshotKeys.ts'
import type {
  IAnyStateTreeNode,
  IAnyType,
  IStateTreeNode,
  Instance,
  types,
} from '@jbrowse/mobx-state-tree'

// Deliberately uncached. This used to memoize on a permanent WeakMap keyed by
// track, but every caller reads it from inside a reactive getter or autorun: the
// memo meant the reaction never subscribed to the config, so editing
// assemblyNames in the config editor did not invalidate it. The reads are
// per-view-change, not per-feature, so MobX's own computed caching is enough.
export function getTrackAssemblyNames(
  track: IStateTreeNode & { configuration: AnyConfigurationModel },
) {
  return getConfAssemblyNames(track.configuration)
}

/**
 * What {@link canonicalAssemblyNames} needs of an assembly manager — the one
 * method — so a picker that only resolves names says so in its signature and a
 * test can stand in for it without building a session.
 */
export interface AssemblyNameResolver {
  getCanonicalAssemblyName: (name: string) => string | undefined
}

/**
 * {@link AssemblyNameResolver} plus the presence test, for a picker that also
 * has to screen out names the session cannot open at all.
 *
 * The screen is `has`, not `get`, which reports a name it lacks to
 * `Core-handleUnrecognizedAssembly`.
 */
export interface SessionAssemblies extends AssemblyNameResolver {
  has: (assemblyName: string) => boolean
}

/**
 * Assembly names as the aliases resolve them, so a track configured against
 * `hg38` compares equal to a view on `GRCh38`. Every "does this track belong to
 * these assemblies" test should run both sides through this, or the same track
 * is offered by one picker and hidden by another.
 *
 * A name the assembly manager doesn't know is kept **as written**, not dropped.
 * Dropping it means "matches nothing" on the track side but "no constraint at
 * all" on the list side, and those disagree; kept, both sides compare the same
 * raw string and matching degrades to the exact name. Empty
 * names are dropped: a half-initialized view pads its assembly list with them.
 */
export function canonicalAssemblyNames(
  names: string[],
  assemblyManager: AssemblyNameResolver,
) {
  return names
    .filter(name => !!name)
    .map(name => assemblyManager.getCanonicalAssemblyName(name) ?? name)
}

function countByName(names: string[]) {
  const counts = new Map<string, number>()
  for (const name of names) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return counts
}

/**
 * Whether a track naming `trackAssemblies` covers every one of `assemblies`,
 * aliases resolved and each name counted as often as it appears, so a
 * self-synteny track names its assembly twice to cover a band between two rows
 * of it, and a multi-genome track covers every adjacent pair it names.
 */
export function coversAssemblies(
  trackAssemblies: string[],
  assemblies: string[],
  assemblyManager: AssemblyNameResolver,
) {
  const available = countByName(
    canonicalAssemblyNames(trackAssemblies, assemblyManager),
  )
  return [
    ...countByName(canonicalAssemblyNames(assemblies, assemblyManager)),
  ].every(([name, count]) => (available.get(name) ?? 0) >= count)
}

/**
 * Whether two names name the same assembly, resolving aliases on both sides.
 *
 * The pairwise counterpart to {@link canonicalAssemblyNames}, for the two
 * places a list cannot be mapped: an index-aligned array, which that function's
 * empty-name filter would desync, and a comparison where one side must come
 * back in the caller's own spelling rather than the canonical one.
 *
 * **Both sides, or it buys nothing.** The names meeting at these comparisons
 * come from different places — a view holds what the session opened it on, a
 * track config holds what its author wrote, and a synteny mate holds whatever
 * the adapter resolved a PanSN prefix to. Any two of those can be aliases of
 * one assembly, and `===` says no.
 *
 * A name the assembly manager doesn't know compares as written, the same
 * degradation {@link canonicalAssemblyNames} makes and for the same reason: an
 * all-vs-all file carries sample names no config declares, and those still have
 * to compare equal to themselves.
 */
export function isSameAssemblyName(
  a: string | undefined,
  b: string | undefined,
  assemblyManager: AssemblyNameResolver,
) {
  if (!a || !b) {
    return false
  }
  return (
    a === b ||
    (assemblyManager.getCanonicalAssemblyName(a) ?? a) ===
      (assemblyManager.getCanonicalAssemblyName(b) ?? b)
  )
}

/**
 * Whether an assembly is one of the `names` a track declares. A track naming
 * none is on every assembly.
 */
export function onAssemblies(
  names: readonly string[],
  assemblyManager: AssemblyNameResolver,
) {
  return (assemblyName: string) =>
    names.length === 0 ||
    names.some(name => isSameAssemblyName(name, assemblyName, assemblyManager))
}

/**
 * The assemblies a track config names, or `undefined` when it names none.
 *
 * Two shapes, and the second is why this is a function rather than a slot read.
 * A track built on `createBaseTrackConfig` carries `assemblyNames`.
 * `ReferenceSequenceTrack` does not — its schema omits the slot deliberately
 * (see `createReferenceSeqTrackConfig`), because the assembly config holding it
 * IS its assembly, so the name is read off that assembly instead
 * ({@link getSequenceAssemblyConf}).
 *
 * A frozen {@link TrackConfigEntry} omits a slot at its default, so one
 * without `assemblyNames` names the slot's default, `[]` — except a frozen
 * sequence track, which is what `getTrackById` answers for one in a session
 * that keeps track edits (`withSequenceEdits`), and which only the assemblies
 * that `owners` lists can name.
 */
function confAssemblyNames(conf: AnyConfiguration, owners?: SequenceOwners) {
  if (!isConfigurationModel(conf)) {
    const assembly =
      conf.type === 'ReferenceSequenceTrack' && owners
        ? sequenceOwner(owners, conf.trackId)
        : undefined
    return assembly
      ? [readConfObject(assembly, 'name')]
      : ((conf.assemblyNames as string[] | undefined) ?? [])
  }
  const trackAssemblyNames = readConfObject(conf, 'assemblyNames') as
    | string[]
    | undefined
  const assembly = trackAssemblyNames
    ? undefined
    : getSequenceAssemblyConf(conf)
  return (
    trackAssemblyNames ??
    (assembly ? [readConfObject(assembly, 'name')] : undefined)
  )
}

/**
 * The assembly config whose `sequence` a `ReferenceSequenceTrack` config is,
 * and undefined for every other track.
 *
 * The config is either the assembly's own child or, in a session that keeps
 * track edits, a detached working copy of it (`withSequenceEdits`, ADR-032),
 * which only its trackId ties back to the assembly.
 */
export function getSequenceAssemblyConf(conf: AnyConfigurationModel) {
  const parent = hasParent(conf)
    ? getParent<BaseAssemblyConfigModel>(conf)
    : undefined
  return parent?.sequence === conf
    ? parent
    : conf.type === 'ReferenceSequenceTrack'
      ? assemblyBySequenceId(conf)
      : undefined
}

/**
 * The assemblies a sequence track's trackId is looked up among, which an
 * assembly manager is.
 */
export interface SequenceOwners {
  assemblyList: BaseAssemblyConfigModel[]
}

function sequenceOwner(owners: SequenceOwners, trackId: unknown) {
  return owners.assemblyList.find(a => a.sequence.trackId === trackId)
}

function assemblyBySequenceId(conf: AnyConfigurationModel) {
  const owners = getEnv(conf).pluginManager.rootModel?.session?.assemblyManager
  return owners ? sequenceOwner(owners, conf.trackId) : undefined
}

export function getConfAssemblyNames(conf: AnyConfiguration) {
  const names = confAssemblyNames(conf)
  if (!names) {
    throw new Error('unknown assembly names')
  }
  return names
}

/**
 * {@link getConfAssemblyNames} for a caller that cannot afford its throw — a
 * config answering neither way leaves the question unanswered instead.
 *
 * `BaseTrackModel.refNameMismatch` is the caller: it runs on every render of
 * every track label, so an unanswerable question must not become a thrown
 * getter. It used to read the raw `assemblyNames` slot itself for that reason,
 * which is a second, subtly different copy of the walk above — and one that
 * answers `[]` for a ReferenceSequenceTrack whose assembly this already knows
 * how to name.
 *
 * A caller holding a `getTrackById` answer passes the session's assembly
 * manager as `owners`, since a frozen sequence track names its assembly only
 * through it.
 */
export function getConfAssemblyNamesOrNone(
  conf: AnyConfiguration,
  owners?: SequenceOwners,
) {
  return confAssemblyNames(conf, owners) ?? []
}

/**
 * The one of a view's assemblies, `shown`, that a track is on, as the view
 * spells it: the first for a track on several, and the view's first for a track
 * on none of them.
 */
export function shownAssemblyName(
  shown: readonly string[],
  conf: AnyConfiguration | undefined,
  assemblyManager: AssemblyNameResolver,
): string | undefined {
  const own = conf ? getConfAssemblyNamesOrNone(conf) : []
  return (
    shown.find(name =>
      own.some(o => isSameAssemblyName(o, name, assemblyManager)),
    ) ?? shown[0]
  )
}

/**
 * A track config as a frozen entry: `conf` itself, or a live node's snapshot.
 * Either way a slot at its default is absent, so a read supplies the default.
 */
export function toTrackConfigEntry(conf: AnyTrackConfig): TrackConfigEntry {
  return isStateTreeNode(conf) ? (getSnapshot(conf) as TrackConfigEntry) : conf
}

/**
 * The trackId `id` names in `catalog`, resolving an alias. Compare or key an
 * id from a session, link, search index or caller by this.
 */
export function canonicalTrackId(
  catalog: Pick<TrackCatalog, 'canonicalTrackId'>,
  id: string,
) {
  return catalog.canonicalTrackId?.(id) ?? id
}

/**
 * The RPC session id a track's own requests go out under, from its config:
 * what `BaseTrackModel.rpcSessionId` computes, for a caller holding no model.
 * A call under any other id lands on another worker, which builds a second
 * copy of the adapter that nothing frees.
 */
export function getConfRpcSessionId(conf: TrackConfigModel) {
  return adapterConfigCacheKey(readConfObject(conf, 'adapter'))
}

export const UNKNOWN = 'UNKNOWN'
export const UNSUPPORTED = 'UNSUPPORTED'

let blobMap: Record<string, File> = {}

export function getBlob(id: string) {
  return blobMap[id]
}

/**
 * The names of the files an adapter config opened from this computer whose
 * bytes this page does not hold: a blob from an earlier session, or a file
 * handle this page has no access to yet. One track can hold two (a BAM and its
 * BAI); the track's settings mark each "(need to reload)".
 */
export function blobFilesToReopen(adapterConfig: unknown) {
  const names: string[] = []
  function walk(node: unknown) {
    if (isBlobLocation(node)) {
      if (!getBlob(node.blobId)) {
        names.push(node.name)
      }
    } else if (isFileHandleLocation(node)) {
      if (!getFileFromCache(node.handleId)) {
        names.push(node.name)
      }
    } else if (typeof node === 'object' && node !== null) {
      for (const value of Object.values(node)) {
        walk(value)
      }
    }
  }
  walk(adapterConfig)
  return names
}

export function getBlobMap() {
  return blobMap
}

// Populates the blobMap in a fresh JS realm (e.g. a web worker, which starts
// with an empty module-level blobMap). RPC args are the only channel into the
// worker, so the main thread ships its full blobMap and the worker replaces its
// own here before adapters call the synchronous getBlob() during openLocation.
export function setBlobMap(map: Record<string, File>) {
  blobMap = map
}

let counter = 0

// blob files are stored in a global map. the blobId is based on a combination
// of timestamp plus counter to be unique across sessions and fast repeated
// calls
export function storeBlobLocation(location: PreBlobLocation): BlobLocation
export function storeBlobLocation(
  location: PreFileLocation,
): BlobLocation | PreFileLocation
export function storeBlobLocation(
  location: PreFileLocation,
): BlobLocation | PreFileLocation {
  if ('blob' in location) {
    const blobId = `b${Date.now()}-${counter++}`
    blobMap[blobId] = location.blob
    return {
      name: location.blob.name,
      blobId,
      locationType: 'BlobLocation' as const,
    }
  }
  return location
}

class MissingFileHandleError extends Error {}

export async function ensureFileHandleReady(
  handleId: string,
  requestPermission = true,
) {
  noteFileHandleId(handleId)
  const cached = getFileFromCache(handleId)
  if (cached) {
    return cached
  }

  const handle = await getFileHandle(handleId)
  if (!handle) {
    throw new MissingFileHandleError(
      `File handle not found for handleId: ${handleId}. The file may have been opened in a different browser or the IndexedDB was cleared.`,
    )
  }

  const hasPermission = await verifyPermission(handle, requestPermission)
  if (!hasPermission) {
    throw new Error(
      `Permission denied for file "${handle.name}". Click "Restore access" to grant permission.`,
    )
  }

  const file = await handle.getFile()
  setFileInCache(handleId, file, handle)
  return file
}

export async function storeFileHandleLocation(
  handle: FileSystemFileHandle,
): Promise<FileHandleLocation> {
  const handleId = await storeFileHandle(handle)
  const file = await handle.getFile()
  setFileInCache(handleId, file, handle)
  return {
    locationType: 'FileHandleLocation',
    name: handle.name,
    handleId,
  }
}

async function settleFileHandle(handleId: string, requestPermission: boolean) {
  try {
    await ensureFileHandleReady(handleId, requestPermission)
    return { handleId, success: true as const }
  } catch (error) {
    return {
      handleId,
      success: false as const,
      missing: error instanceof MissingFileHandleError,
      error,
    }
  }
}

/**
 * Resolves a batch of stored file handles, one result per id.
 *
 * With `requestPermission` set these run ONE AT A TIME, and that is the whole
 * point of the branch. `requestPermission()` needs transient user activation and
 * the browser puts a single file-access prompt on screen at a time, so N of them
 * fired off one "Restore access" click means the first call takes the prompt and
 * the rest are refused without the user ever seeing a dialog — files reported
 * back as permission failures that nobody was asked about. Taking turns, each
 * prompt waits for the one before it to be answered, and whatever the activation
 * window no longer covers is simply still pending for the next click instead of
 * being spent.
 *
 * Without it nothing can prompt, so there is nothing to take turns over and the
 * batch runs at once.
 */
export async function restoreFileHandles(
  handleIds: string[],
  requestPermission = false,
) {
  if (!requestPermission) {
    return Promise.all(handleIds.map(id => settleFileHandle(id, false)))
  }
  const results: Awaited<ReturnType<typeof settleFileHandle>>[] = []
  for (const handleId of handleIds) {
    results.push(await settleFileHandle(handleId, true))
  }
  return results
}

export function findFileHandleIds(obj: unknown) {
  const handleIds = new Set<string>()
  const seen = new WeakSet<object>()
  function walk(o: unknown) {
    if (!o || typeof o !== 'object' || seen.has(o)) {
      return
    }
    seen.add(o)
    if (Array.isArray(o)) {
      for (const item of o) {
        walk(item)
      }
    } else {
      const record = o as Record<string, unknown>
      if (
        record.locationType === 'FileHandleLocation' &&
        typeof record.handleId === 'string'
      ) {
        handleIds.add(record.handleId)
      }
      for (const value of Object.values(record)) {
        walk(value)
      }
    }
  }
  walk(obj)
  return handleIds
}

export async function restoreFileHandlesFromSnapshot(
  sessionSnapshot: unknown,
  requestPermission = false,
) {
  return restoreFileHandles(
    [...findFileHandleIds(sessionSnapshot)],
    requestPermission,
  )
}

/**
 * constructs a potential index file (with suffix) from the provided file name
 *
 * @param name - the name of the index file
 * @param typeA - one option of a potential two file suffix (e.g. CSI, BAI)
 * @param typeB - the second option of a potential two file suffix (e.g. CSI, BAI)
 * @returns a likely name of the index file for a given filename
 */
export function makeIndexType(
  name: string | undefined,
  typeA: string,
  typeB: string,
) {
  return name?.toUpperCase().endsWith(typeA) ? typeA : typeB
}

export interface AdapterConfig {
  type: string
  [key: string]: unknown
}

export type AdapterGuesser = (
  file: FileLocation,
  index?: FileLocation,
  adapterHint?: string,
) => AdapterConfig | undefined

export type TrackTypeGuesser = (
  adapterName: string,
  file?: FileLocation,
) => string | undefined

// Both guess points are accumulator-of-functions: each callback receives the
// previously-registered guesser and returns a new one that either matches the
// file itself or delegates to its predecessor (chain of responsibility). Typing
// them here removes the `as AdapterGuesser`/`as TrackTypeGuesser` casts at every
// fire site and gives plugin callbacks a checked signature.
declare module '../PluginManager.ts' {
  interface ExtensionPointRegistry {
    'Core-guessAdapterForLocation': {
      args: AdapterGuesser
      result: AdapterGuesser
    }
    'Core-guessTrackTypeForLocation': {
      args: TrackTypeGuesser
      result: TrackTypeGuesser
    }
  }
}

/**
 * Register a guess on `Core-guessAdapterForLocation`. Return an adapter config
 * to claim the file, or `undefined` to defer to the plugins registered before
 * this one.
 *
 * Prefer this over calling `addToExtensionPoint` directly: the chaining is done
 * once here, so a plugin cannot break the chain by forgetting to delegate, nor
 * drop an argument on the way through.
 */
export function addAdapterGuesser(
  pluginManager: PluginManager,
  guess: AdapterGuesser,
) {
  pluginManager.addToExtensionPoint(
    'Core-guessAdapterForLocation',
    next => (file, index, adapterHint) =>
      guess(file, index, adapterHint) ?? next(file, index, adapterHint),
  )
}

/**
 * Register a guess on `Core-guessTrackTypeForLocation`. Return a track type
 * name to claim the adapter, or `undefined` to defer. See `addAdapterGuesser`
 * for why this wrapper exists — hand-written delegates here used to drop the
 * optional `file`, which hid it from every guesser registered earlier in the
 * chain.
 */
export function addTrackTypeGuesser(
  pluginManager: PluginManager,
  guess: TrackTypeGuesser,
) {
  pluginManager.addToExtensionPoint(
    'Core-guessTrackTypeForLocation',
    next => (adapterName, file) =>
      guess(adapterName, file) ?? next(adapterName, file),
  )
}

const COMPRESSION_SUFFIXES = ['.gz', '.bgz', '.bz2', '.zst']

/**
 * Drop the format extension from a filename, plus any compression suffix, so
 * `volvox.vcf.gz` becomes `volvox` rather than `volvox.vcf`. Names with no
 * extension, and dotfiles, are returned unchanged.
 */
export function stripFileExtension(name: string) {
  const lower = name.toLowerCase()
  const base = COMPRESSION_SUFFIXES.some(suffix => lower.endsWith(suffix))
    ? name.slice(0, name.lastIndexOf('.'))
    : name
  const dot = base.lastIndexOf('.')
  return dot > 0 ? base.slice(0, dot) : base
}

function adapterGuesserFor(pluginManager: PluginManager) {
  return pluginManager.evaluateExtensionPoint(
    /** #extensionPoint Core-guessAdapterForLocation | sync | Guess an adapter config from a file location */
    'Core-guessAdapterForLocation',
    () => undefined,
  )
}

function trackTypeGuesserFor(pluginManager: PluginManager) {
  return pluginManager.evaluateExtensionPoint(
    /** #extensionPoint Core-guessTrackTypeForLocation | sync | Guess a track type from a file location */
    'Core-guessTrackTypeForLocation',
    () => undefined,
  )
}

/**
 * Without `model` this answers UNKNOWN, and `guessTrackType` 'FeatureTrack': a
 * caller with no model (worker, Node export, converter, test) uses
 * `matchFormat` and `trackTypeForAdapter` from `@jbrowse/add-track-core`.
 */
export function guessAdapter(
  file: FileLocation,
  index: FileLocation | undefined,
  adapterHint?: string,
  model?: IAnyStateTreeNode,
) {
  if (model) {
    const { pluginManager } = getEnv(model)
    const adapter = adapterGuesserFor(pluginManager)(file, index, adapterHint)
    if (adapter) {
      return adapter
    }
  }

  return {
    type: UNKNOWN,
  }
}

export function guessTrackType(
  adapterType: string,
  model?: IAnyStateTreeNode,
  file?: FileLocation,
): string {
  if (model) {
    // getEnv(model), not getEnv(getSession(model)): the env is tree-wide, so
    // the session hop only narrowed what may be passed here — a session itself
    // has no session ancestor, so guessAdapter above accepted one and this
    // threw on it
    const { pluginManager } = getEnv(model)
    const trackType = trackTypeGuesserFor(pluginManager)(adapterType, file)
    if (trackType) {
      return trackType
    }
  }
  return 'FeatureTrack'
}

/**
 * Expand a loose track description — a bare data-file URI, or an object with
 * `uri` (and optional `index`, or `csi: true` for the `.csi` beside it) plus
 * any extra config keys — into a full track
 * config, the same inference the "Add track" flow does: the adapter and track
 * type are guessed from the file via the format plugins, a stable `trackId` and
 * a `name` are derived from the filename, and the assembly is stamped on. Extra
 * keys on the input (`name`, `category`, `displays`, ...) override the inferred
 * defaults. Takes a `pluginManager` (not a model) so it runs headlessly — in a
 * worker/Node export as well as the browser. Throws when no format matches, so
 * the caller can ask for a full config instead.
 */
export function guessTrackConf(
  input: string | LooseTrackInput,
  pluginManager: PluginManager,
  assemblyName?: string,
) {
  const { uri, index, csi, baseUri, ...extra } =
    typeof input === 'string' ? { uri: input } : input
  const base = baseUri ? { baseUri } : {}
  const indexUri = looseIndexUri({ uri, index, csi })
  return {
    ...guessTrackConfForLocation(
      { uri, locationType: 'UriLocation', ...base },
      indexUri
        ? { uri: indexUri, locationType: 'UriLocation', ...base }
        : undefined,
      pluginManager,
      assemblyName,
    ),
    ...extra,
  }
}

/**
 * {@link guessTrackConf} over an already-built {@link FileLocation}, for a
 * caller holding a location the loose `{ uri }` vocabulary cannot spell — a
 * desktop local path. Kept separate so `LooseTrackInput` stays URI-only: it
 * sits on the track-config union and the root config's `tracks`, where a
 * local path would be a config a web deployment could not open.
 *
 * The `trackId` is a content hash of the adapter, not a timestamp, so adding
 * the same file twice is idempotent — `addToSession` dedupes on it.
 */
export function guessTrackConfForLocation(
  file: FileLocation,
  index: FileLocation | undefined,
  pluginManager: PluginManager,
  assemblyName?: string,
) {
  const adapter = adapterGuesserFor(pluginManager)(file, index, undefined)
  const name = getFileName(file)
  if (!adapter || adapter.type === UNKNOWN) {
    throw new Error(
      `could not infer a track type from "${name}"; pass a full track config instead`,
    )
  }
  return {
    trackId: `${name}-${objectHash(adapter).slice(0, 8)}`,
    type:
      trackTypeGuesserFor(pluginManager)(adapter.type, file) ?? 'FeatureTrack',
    name,
    assemblyNames: assemblyName ? [assemblyName] : [],
    adapter,
  }
}

/**
 * Expand a loose track config into a full one and leave any other snapshot
 * untouched, so it can sit on every path a track snapshot enters the tree by:
 * the track config union, the root config's frozen `tracks`, `addTrackConf`,
 * and `showTrackGeneric`'s inline config.
 *
 * `{ "trackId": "reads", "uri": "reads.bam", "assemblyNames": ["hg38"] }` is a
 * whole track: the adapter and track type come from the file's extension
 * through the format plugins' guessers, the same inference the "Add track"
 * flow runs, and `name` defaults to the file name. Any key written beside
 * `uri` — `trackId`, `name`, `category`, `displayDefaults`, an explicit `type`
 * — overrides what was inferred. `assemblyName` fills `assemblyNames` when the
 * snapshot has none, for a config or embed that has exactly one assembly.
 */
export function expandLooseTrackConfig<T>(
  snap: T,
  pluginManager: PluginManager,
  assemblyName?: string,
): T {
  return isLooseTrackConfig(snap)
    ? (guessTrackConf(snap, pluginManager, assemblyName) as T)
    : snap
}

export function generateProblemTrackConf(
  trackName: string,
  categories: string[] | undefined,
  label: string,
  description: string,
) {
  const conf = {
    type: 'FeatureTrack',
    name: `${trackName} (${label})`,
    description,
    category: categories,
    trackId: '',
  }
  conf.trackId = objectHash(conf)
  return conf
}

export function generateUnsupportedTrackConf(
  trackName: string,
  trackUrl: string,
  categories: string[] | undefined,
) {
  return generateProblemTrackConf(
    trackName,
    categories,
    'Unsupported',
    `Support not yet implemented for "${trackUrl}"`,
  )
}

export function generateUnknownTrackConf(
  trackName: string,
  trackUrl: string,
  categories?: string[],
) {
  return generateProblemTrackConf(
    trackName,
    categories,
    'Unknown',
    `Could not determine track type for "${trackUrl}"`,
  )
}

export function getTrackName(
  conf: AnyConfiguration,
  session: { assemblies: BaseAssemblyConfigModel[] },
): string {
  const trackName = isConfigurationModel(conf)
    ? (readConfObject(conf, 'name') as string)
    : ((conf.name as string | undefined) ?? '')
  if (!trackName && conf.type === 'ReferenceSequenceTrack') {
    const asm = session.assemblies.find(
      a => a.sequence.trackId === conf.trackId,
    )
    return asm
      ? `Reference sequence (${
          readConfObject(asm, 'displayName') || readConfObject(asm, 'name')
        })`
      : 'Reference sequence'
  }
  return trackName || ((conf.trackId as string | undefined) ?? '')
}

type MSTArray<T extends IAnyType> = Instance<ReturnType<typeof types.array<T>>>

interface MinimalTrack extends IAnyType {
  configuration: { trackId: string }
}

export interface SettingsReport {
  applied: string[]
  unapplied: UnappliedSetting[]
  failed: { key: string; error: string }[]
}

export interface LaunchSettingsReport extends SettingsReport {
  skipped: string[]
}

const launchSettingsReports = new WeakMap<object, LaunchSettingsReport>()

export function takeLaunchSettingsReport(settings: object) {
  const report = launchSettingsReports.get(settings)
  launchSettingsReports.delete(settings)
  return report
}

function settingsKeys(displayInitialSnapshot: DisplayInitialSnapshot) {
  return Object.keys(displayInitialSnapshot).filter(key => key !== 'type')
}

function recordWritten(
  displayInitialSnapshot: DisplayInitialSnapshot,
  written: SettingsReport | undefined,
  stillUnapplied: UnappliedSetting[],
) {
  const landed = (written?.unapplied ?? [])
    .filter(entry => !stillUnapplied.includes(entry))
    .map(entry => entry.key)
  launchSettingsReports.set(displayInitialSnapshot, {
    applied: [
      ...('type' in displayInitialSnapshot ? ['type'] : []),
      ...(written?.applied ?? []),
      ...landed,
    ],
    unapplied: stillUnapplied,
    failed: written?.failed ?? [],
    skipped: [],
  })
}

function recordStopped(
  displayInitialSnapshot: DisplayInitialSnapshot,
  error: unknown,
) {
  launchSettingsReports.set(displayInitialSnapshot, {
    applied: [],
    unapplied: [],
    failed: [
      {
        key: 'type' in displayInitialSnapshot ? 'type' : '',
        error: `${error}`,
      },
    ],
    skipped: settingsKeys(displayInitialSnapshot),
  })
}

// The first-show path spreads the same settings into the display's `create()`
// snapshot, so a DECLARED PROP (`resolution` on the wiggle displays) has
// already landed by the time applyDisplaySettings reports it took no slot.
// Only a declared prop: MST restores nothing else from a snapshot, so a
// volatile or a getter of the same name (`scrollTop`) did not land and the
// caller has to hear about it.
function didNotLand(unapplied: UnappliedSetting[], display: unknown) {
  const model = display ? asModelType(getType(display)) : undefined
  const props = model ? Object.keys(model.properties) : []
  return unapplied.filter(entry => !props.includes(entry.key))
}

function notifySettingsReport(
  session: { notifyError: (message: string) => void },
  trackId: string,
  display: unknown,
  displayType: string,
  unapplied: UnappliedSetting[],
  failed: SettingsReport['failed'],
) {
  for (const message of unappliedSettingsMessages(
    `${displayType} for track "${trackId}"`,
    unapplied,
    displayMisnamed(display),
    displayConfigSchema(display),
  )) {
    session.notifyError(message)
  }
  if (failed.length) {
    session.notifyError(
      `Track "${trackId}" rejected ${failed.map(f => `${f.key}: ${f.error}`).join('; ')}`,
    )
  }
}

export interface ShownTrack {
  configuration: IStateTreeNode & { trackId: string }
  activeDisplay: {
    type: string
    configuration: IStateTreeNode & { displayId: string }
  }
  displays: Record<string, unknown>[]
  compatibleDisplays: { type: string; displayId: string }[]
  replaceDisplay: (
    oldDisplayId: string,
    newDisplayId: string,
    initialSnapshot?: Record<string, unknown>,
  ) => void
  applyDisplaySettings?: (settings: Record<string, unknown>) => SettingsReport
  persistConfigurationNow?: () => void
}

interface SettingsShownTrack extends ShownTrack {
  applyDisplaySettings: NonNullable<ShownTrack['applyDisplaySettings']>
}

// The display a shown track switches to for a `type` it is not drawn as.
function displaySwitch(
  self: GenericView,
  trackId: string,
  track: ShownTrack,
  requested: string | undefined,
) {
  if (requested === undefined) {
    return undefined
  }
  const { pluginManager } = getEnv(self)
  const type = pluginManager.resolveDisplayTypeRecord(requested)?.name
  if (type === track.activeDisplay.type) {
    return undefined
  }
  const target = track.compatibleDisplays.find(d => d.type === type)
  if (!target) {
    const view = isViewModel(self) ? self : getContainingView(self)
    throw new Error(
      `Track "${trackId}" cannot be shown as "${requested}" in a ${view.type}. It takes: ${track.compatibleDisplays.map(d => d.type).join(', ')}`,
    )
  }
  return target
}

// A launch naming a retired display type carries the settings that type's
// config entry loads with.
function launchSettings(
  pluginManager: PluginManager,
  trackId: string,
  launched: DisplayInitialSnapshot,
): DisplayInitialSnapshot {
  const { type } = launched
  return type !== undefined &&
    pluginManager.resolveDisplayTypeRecord(type)?.name !== type
    ? migrateDisplayEntry(pluginManager, trackId, launched).entry
    : launched
}

// A switch carries the settings in the new display's snapshot, as a first show
// does, and hands off to the async launch while that display's state model is
// still a dynamic import.
function findShownTrack(self: GenericView, trackId: string) {
  const found: unknown = self.tracks.find(
    t => t.configuration.trackId === trackId,
  )
  return isShownTrack(found) ? found : undefined
}

function isShownTrack(track: unknown): track is ShownTrack {
  return typeof track === 'object' && track !== null && 'activeDisplay' in track
}

function restyleShown(
  self: GenericView,
  trackId: string,
  found: ShownTrack,
  displayInitialSnapshot: DisplayInitialSnapshot,
) {
  const { pluginManager } = getEnv(self)
  const track: ShownTrack = found
  try {
    const target = displaySwitch(
      self,
      trackId,
      track,
      displayInitialSnapshot.type,
    )
    const { type: _type, ...settings } = launchSettings(
      pluginManager,
      trackId,
      displayInitialSnapshot,
    )
    if (target) {
      const record = pluginManager.resolveDisplayTypeRecord(target.type)
      if (record && !record.isStateModelLoaded) {
        void launchTrackGeneric(self, trackId, {
          settings: displayInitialSnapshot,
        })
        return undefined
      }
      track.replaceDisplay(
        track.activeDisplay.configuration.displayId,
        target.displayId,
        settings,
      )
    }
    const report =
      Object.keys(settings).length && track.applyDisplaySettings
        ? track.applyDisplaySettings(settings)
        : undefined
    const stillUnapplied = report
      ? target
        ? didNotLand(report.unapplied, track.displays[0])
        : report.unapplied
      : []
    if (report) {
      track.persistConfigurationNow?.()
      notifySettingsReport(
        getNotificationSink(self),
        trackId,
        track.activeDisplay,
        track.activeDisplay.type,
        stillUnapplied,
        report.failed,
      )
    }
    recordWritten(displayInitialSnapshot, report, stillUnapplied)
    return found
  } catch (e) {
    recordStopped(displayInitialSnapshot, e)
    getNotificationSink(self).notifyError(`${e}`, e)
    return undefined
  }
}

interface GenericView {
  type: string
  tracks: MSTArray<MinimalTrack>
  assemblyNames?: string[]
  displayedRegions?: unknown[]
  // the view's own MST action: an async launch holds action context only for
  // its synchronous prologue, so the show after the await re-enters the tree
  // through it. Optional because `self` inside the actions block that defines
  // showTrack does not carry it yet.
  showTrack?: (
    trackId: string,
    initialSnapshot?: object,
    displayInitialSnapshot?: DisplayInitialSnapshot,
    inlineConf?: Record<string, unknown>,
  ) => ShownTrack | undefined
}

/**
 * The display-snapshot argument of `showTrackGeneric`, exported so a view's own
 * `showTrack` can annotate its parameter with it rather than approximate it.
 * `Record<string, unknown>` is the approximation that reads as equivalent and is
 * not: it rejects the precise snapshot interfaces callers legitimately pass,
 * which have no index signature — the same hazard the `initialSnapshot`
 * parameter's `object` annotation exists to avoid.
 */
export interface DisplayInitialSnapshot {
  type?: string
  [key: string]: unknown
}

/**
 * The display type names a view can render, as a lookup set. Built once per
 * view and handed to {@link viewCanDisplayTrack} for every track, rather than
 * rebuilt per track.
 */
export function viewDisplayNames(
  pluginManager: PluginManager,
  viewType: string,
) {
  return new Set(
    pluginManager.getViewType(viewType).displayTypes.map(d => d.name),
  )
}

/**
 * Whether a view rendering `viewDisplays` can open a track at all: does the
 * track's adapter feed a display the view draws. The coarse half of the
 * question {@link pickDisplayForView} answers precisely, over the same
 * candidates, so a picker never offers a track `showTrackGeneric` will refuse.
 *
 * Two answers that are easy to get wrong, and both have been:
 *
 * - A type **no plugin registered** answers false rather than throwing.
 *   `getTrackType` throws on an unknown name, and a frozen track config never
 *   passes the schema that would have rejected it at load — so a config naming
 *   a plugin that failed to load put that throw inside whatever loop was
 *   filtering tracks, and one unopenable track took out the entire list. The
 *   track selector and jb2export's circular-view filter met this separately.
 * - A view type registering **no displays at all** constrains nothing, so
 *   every track passes. That is a policy rather than a fact, and it lives here
 *   so the pickers agree on it.
 */
export function viewCanDisplayTrack(
  pluginManager: PluginManager,
  viewDisplays: Set<string>,
  track: { type: string; adapter?: unknown },
) {
  if (!pluginManager.trackTypes.has(track.type)) {
    return false
  }
  return (
    viewDisplays.size === 0 ||
    displayTypesFedBy(pluginManager, track.type, track.adapter).some(name =>
      viewDisplays.has(name),
    )
  )
}

/**
 * The tracks a view can be offered: those that support every assembly it
 * displays, and that declare a display it can draw. The track selector's tree
 * and every other picker that opens a track into a view read this one answer,
 * or one of them offers a track the next hides.
 */
export function filterTracks<T extends AnyTrackConfig>(
  tracks: T[],
  self: {
    // the view the tracks would open into, and the node the session and the
    // plugin manager are read off: a caller whose assembly list comes from
    // somewhere else — the track selector's, off whichever container it writes
    // into — still names the view here
    view?: IStateTreeNode & { type: string }
    assemblyNames: string[]
  },
) {
  const { view } = self
  return view
    ? filterTracksForDisplays(
        tracks,
        self.assemblyNames,
        view,
        viewDisplayNames(getEnv(view).pluginManager, view.type),
      )
    : []
}

function filterTracksForDisplays<T extends AnyTrackConfig>(
  tracks: T[],
  assemblyNames: string[],
  view: IStateTreeNode,
  viewDisplays: Set<string>,
) {
  const { assemblyManager } = getSession(view)
  const { pluginManager } = getEnv(view)
  const viewAssemblyNames = canonicalAssemblyNames(
    assemblyNames,
    assemblyManager,
  )
  return tracks.filter(c => {
    const trackAssemblies = getConfAssemblyNamesOrNone(c)
    return (
      // a view that declares no assemblies (one still initializing) constrains
      // nothing; otherwise the track must cover every one of them, a track
      // between assemblies as often as each appears, as opening it asks
      (viewAssemblyNames.length === 0 ||
        coversAssemblies(
          trackAssemblies,
          trackAssemblies.length > 1
            ? viewAssemblyNames
            : [...new Set(viewAssemblyNames)],
          assemblyManager,
        )) &&
      viewCanDisplayTrack(pluginManager, viewDisplays, {
        type: c.type,
        adapter: c.adapter,
      })
    )
  })
}

/**
 * The assembly's own sequence track, when the view can draw one. It is in no
 * track list — the config lives on the assembly (see {@link getConfAssemblyNames}
 * on why a sequence track's assembly is positional) — so a picker that walks
 * `session.tracks` alone cannot offer the track most views open first.
 */
function refSeqTrackConf(
  assemblyName: string,
  view: IStateTreeNode,
  viewDisplays: Set<string>,
) {
  const { assemblyManager } = getSession(view)
  const { pluginManager } = getEnv(view)
  const conf = assemblyManager.get(assemblyName)?.configuration.sequence
  // the same display-compatibility question filterTracks asks of every other
  // track, so a view that cannot draw a sequence is not offered one
  return conf &&
    viewCanDisplayTrack(pluginManager, viewDisplays, {
      type: conf.type,
      adapter: conf.adapter,
    })
    ? conf
    : undefined
}

/**
 * Every track config a view can be offered, each assembly's sequence track
 * first and then {@link filterTracks} over the list handed in.
 */
export function offeredTracks(
  tracks: AnyTrackConfig[],
  self: {
    view?: IStateTreeNode & { type: string }
    assemblyNames: string[]
  },
) {
  const { view, assemblyNames } = self
  if (!view) {
    return []
  }
  const viewDisplays = viewDisplayNames(getEnv(view).pluginManager, view.type)
  return [
    ...assemblyNames.map(name => refSeqTrackConf(name, view, viewDisplays)),
    ...filterTracksForDisplays(tracks, assemblyNames, view, viewDisplays),
  ].filter(conf => conf !== undefined)
}

// #region trackInit
export type TrackInit =
  | string
  | {
      trackId: string
      // track state such as `pinned`, not the track's config. Any key not
      // listed here is a display setting: `{ trackId, height: 200 }`, which
      // the older form nests as `{ trackId, displaySnapshot: { height: 200 } }`
      trackSnapshot?: Record<string, unknown>
      displaySnapshot?: Record<string, unknown>
      // the command line's track options (`color:strand`, `sort:base`,
      // `color.field=type`), which a linear genome view applies over the
      // display settings once it has navigated
      modifiers?: string[]
      [key: string]: unknown
    }
// #endregion

// Resolve a session-spec `TrackInit` into the (trackId, trackSnapshot,
// displaySnapshot) triple that `showTrackGeneric` expects. Display props written
// inline on the track object (everything except trackId/trackSnapshot/
// displaySnapshot) fold into the display snapshot, so a spec can write
// `{ trackId, height: 200 }` instead of nesting under
// `displaySnapshot`. An explicit `displaySnapshot` still wins over an inline
// key of the same name, and the older nested form keeps working unchanged.
// `showTrackGeneric` then routes any inline key that is a real config slot (e.g.
// `forceLoad`) onto the display config, so a session spec can declaratively
// force-load a track with `{ trackId, forceLoad: true }`.
export function normalizeTrackInit(t: TrackInit) {
  if (typeof t === 'string') {
    return {
      trackId: t,
      trackSnapshot: {},
      displaySnapshot: {},
      modifiers: [] as string[],
    }
  } else {
    const { trackId, trackSnapshot, displaySnapshot, modifiers, ...rest } = t
    return {
      trackId,
      trackSnapshot: trackSnapshot ?? {},
      displaySnapshot: { ...rest, ...displaySnapshot },
      modifiers:
        modifiers === undefined
          ? []
          : Array.isArray(modifiers)
            ? modifiers
            : [modifiers as string],
    }
  }
}

/**
 * The display a view of `viewType` opens `conf` as, chosen from the displays the
 * track's adapter feeds and the view draws. `requested` is the display type a
 * caller asks for; a name no display answers to leaves `picked` undefined.
 * Aliases resolve first, so a caller or a config naming a pre-consolidation
 * display type (`LinearPileupDisplay`) reaches the type that replaced it.
 */
function pickTrackDisplay(
  pluginManager: PluginManager,
  conf: {
    type: string
    adapter?: { type?: unknown }
    displays?: DisplayConfSnapshot[]
  },
  viewTypeName: string,
  requested: string | undefined,
) {
  const canonical = (name: string) =>
    pluginManager.resolveDisplayTypeRecord(name)?.name ?? name
  return chooseDisplay({
    trackDisplays: pluginManager.getTrackType(conf.type).displayTypes,
    adapterCapabilities: adapterCapabilities(pluginManager, conf.adapter),
    declaredDisplays: (conf.displays ?? []).map(d => ({
      ...d,
      type: canonical(d.type),
    })),
    viewType: viewTypeName,
    viewDisplays: pluginManager.getViewType(viewTypeName).displayTypes,
    requestedType: requested === undefined ? undefined : canonical(requested),
  })
}

/**
 * The display type a view of `viewType` opens the track `rawConf` as, the one
 * `showTrack` picks, or undefined when the view draws none of the track's
 * displays. For a caller that needs to know the display before the view exists,
 * such as a CLI choosing which settings to write.
 */
export function trackDisplayType(
  pluginManager: PluginManager,
  rawConf: { type: string },
  viewType: string,
  requested?: string,
) {
  return trackDisplayChoice(pluginManager, rawConf, viewType, requested)?.type
}

export function trackDisplayChoice(
  pluginManager: PluginManager,
  rawConf: { type: string },
  viewType: string,
  requested?: string,
) {
  const conf = pluginManager.evaluateExtensionPoint(
    'Core-preProcessTrackConfig',
    structuredClone(rawConf),
  ) as Parameters<typeof pickTrackDisplay>[1]
  return pickTrackDisplay(pluginManager, conf, viewType, requested).picked
}

export function shownTrackSnapshot({
  trackId,
  trackType,
  configuration,
  picked,
  initialSnapshot = {},
  displayInitialSnapshot = {},
}: {
  trackId: string
  trackType: string
  configuration: unknown
  picked: { type: string; conf?: DisplayConfSnapshot }
  initialSnapshot?: object
  displayInitialSnapshot?: DisplayInitialSnapshot
}) {
  const { type, conf } = picked
  return {
    ...initialSnapshot,
    type: trackType,
    configuration,
    displays: [
      {
        ...conf,
        configuration: conf?.displayId ?? `${trackId}-${type}`,
        ...displayInitialSnapshot,
        type,
      },
    ],
  }
}

function resolveTrackDisplayChoice(
  self: GenericView,
  trackId: string,
  displayInitialSnapshot: DisplayInitialSnapshot,
  inlineConf?: Record<string, unknown>,
) {
  const { pluginManager } = getEnv(self)
  const session = getSession(self)
  // `trackId` seeds the expansion because `guessTrackConf` otherwise
  // synthesizes one from the filename, and the dedupe in the callers and
  // `hideTrackGeneric` both look the track up by the id the caller passed.
  // Only for the loose form: spreading a live MST node (SvInspector's
  // circular track) would flatten it out of the `isStateTreeNode` branch.
  const inlineRawConf = isLooseTrackConfig(inlineConf)
    ? expandLooseTrackConfig<Record<string, unknown>>(
        { trackId, ...inlineConf },
        pluginManager,
      )
    : inlineConf
  const rawConf = inlineRawConf ?? session.getTrackById(trackId)
  if (!rawConf) {
    throw new Error(`Could not resolve identifier "${trackId}"`)
  }
  const view = isViewModel(self) ? self : getContainingView(self)
  if (!inlineRawConf) {
    const { assemblyManager } = session
    const trackAssemblies = canonicalAssemblyNames(
      getConfAssemblyNamesOrNone(rawConf, assemblyManager),
      assemblyManager,
    )
    const shown = canonicalAssemblyNames(
      self.assemblyNames ?? [],
      assemblyManager,
    )
    const drawsBetweenAxes = self.displayedRegions === undefined
    const betweenAssemblies =
      drawsBetweenAxes && trackAssemblies.length > 1 && shown.length > 1
    const fits = betweenAssemblies
      ? coversAssemblies(trackAssemblies, shown, assemblyManager)
      : trackAssemblies.some(name => shown.includes(name))
    if (trackAssemblies.length > 0 && shown.length > 0 && !fits) {
      throw new Error(
        `Track "${trackId}" is on ${trackAssemblies.join(', ')}, and the ${view.type} it was asked into shows ${shown.join(', ')}: ${betweenAssemblies ? 'show it on a band or view between its assemblies' : 'open it in a view on its assembly'}`,
      )
    }
  }

  const confSnapshot: TrackConfigSnapshot = structuredClone(
    isStateTreeNode(rawConf) ? getSnapshot(rawConf) : rawConf,
  )
  // `& { type: string }` because `rawConf` unions a live node with a loose
  // `Record<string, unknown>`, and the node's `type: string` widens back to
  // `unknown` across that union
  const conf = pluginManager.evaluateExtensionPoint(
    'Core-preProcessTrackConfig',
    confSnapshot,
  ) as typeof rawConf & { type: string }

  const trackType = pluginManager.getTrackType(conf.type)
  // Validate only a conf that is not already in the tree. `configSchema.create`
  // here builds an entire config node and throws it away purely to surface a
  // nice error; its preProcessSnapshot also re-runs Core-preProcessTrackConfig
  // on a snapshot this function just preprocessed. A conf that is a state tree
  // node was validated when MST created it, so all of that is pure waste on
  // the common showTrack path.
  if (!isStateTreeNode(rawConf)) {
    try {
      trackType.configSchema.create(conf, getEnv(self))
    } catch (e) {
      throw new Error(`Track "${trackId}" has an invalid configuration: ${e}`, {
        cause: e,
      })
    }
  }

  // A track container that isn't itself a view — a synteny level, which owns
  // a track list but has no width and no registered view type — takes the
  // display choice from the view it sits in, which is the same node
  // getContainingView already resolves to for everything else beneath it.
  const requested = displayInitialSnapshot.type
  const { picked, candidates, viewDisplayTypes } = pickTrackDisplay(
    pluginManager,
    conf,
    view.type,
    requested,
  )

  if (!picked) {
    const drawable = candidates.filter(name => viewDisplayTypes.includes(name))
    throw new Error(
      requested === undefined
        ? `Could not find a compatible display for view type ${view.type}`
        : `Track "${trackId}" cannot be shown as "${requested}" in a ${view.type}. ${
            drawable.length > 0
              ? `It takes: ${drawable.join(', ')}`
              : 'This view draws none of its display types'
          }`,
    )
  }
  return { rawConf, conf, trackType, picked }
}

export function showTrackGeneric(
  self: GenericView,
  id: string,
  // `object`, annotated, rather than inferred from the default. A bare `{}`
  // accepts every non-nullish value, numbers included, which is how a synteny
  // level index typechecked its way into a track snapshot — see the dotplot and
  // comparative views' own `showTrack`, whose second parameter is this one.
  //
  // `object` and not `Record<string, unknown>`: the hazard is a primitive, and
  // an index signature additionally rejects the precise snapshot interfaces
  // callers legitimately pass (jbrowse-img's `DisplaySnapshot` is one).
  initialSnapshot: object = {},
  displayInitialSnapshot: DisplayInitialSnapshot = {},
  // The config itself, for a track no session list holds: a view that
  // synthesizes a track only it can draw passes the config here and it lives on
  // the track node, so closing the track takes the config with it. Without it
  // such a config has to be parked in a session list that outlives the view.
  inlineConf?: Record<string, unknown>,
) {
  const { pluginManager } = getEnv(self)
  const session = getSession(self)
  const trackId = inlineConf ? id : canonicalTrackId(session, id)

  const found = findShownTrack(self, trackId)
  if (found) {
    return restyleShown(self, trackId, found, displayInitialSnapshot)
  }

  // Single choke point for all "open a track" paths — errors surface as
  // snackbars. Config is validated before the push so the open set never holds
  // a broken track.
  try {
    const { rawConf, conf, trackType, picked } = resolveTrackDisplayChoice(
      self,
      trackId,
      displayInitialSnapshot,
      inlineConf,
    )

    const displayType = picked.type

    // a registered display whose model is not loaded yet: the load re-enters
    // through the view's own showTrack action, so a synchronous caller gets the
    // track a tick late; a caller that needs it back awaits launchTrack
    const displayRecord = pluginManager.resolveDisplayTypeRecord(displayType)
    if (displayRecord && !displayRecord.isStateModelLoaded) {
      void launchTrackGeneric(self, trackId, {
        trackSnapshot: initialSnapshot,
        settings: displayInitialSnapshot,
        inlineConf,
      })
      return undefined
    }

    const launched = launchSettings(
      pluginManager,
      trackId,
      displayInitialSnapshot,
    )
    const track: SettingsShownTrack = trackType.stateModel.create(
      shownTrackSnapshot({
        trackId,
        trackType: conf.type,
        picked,
        initialSnapshot,
        displayInitialSnapshot: launched,
        // `rawConf`, not the caller's `inlineConf`: the loose `{ trackId, uri }`
        // form has no `type` for the config schema to dispatch on, and the
        // concrete schema this lands on carries no loose preprocessor — that
        // one is on `pluggableConfigSchemaType('track')`, which a track model's
        // `ConfigurationReference` is not. Not `conf` either: that has already
        // run Core-preProcessTrackConfig, which the schema's own
        // preProcessSnapshot runs again.
        configuration: inlineConf ? rawConf : trackId,
      }),
    )
    self.tracks.push(track)

    // Display settings (height, color, …) are config slots now, not display
    // instance props — passed in the display snapshot they'd be dropped as
    // unknown MST keys. applyDisplaySettings routes the ones that are real
    // slots onto the persistent display config so they take effect and
    // survive hide/retick (#5591), running the schema's preProcessSnapshot
    // first so shorthand expansions and legacy-key migrations reach this path
    // too — a session spec, share link, or embed writes slots here rather
    // than creating a config from a snapshot, and those surfaces are meant to
    // speak the same vocabulary. Runs after the push so the display's config
    // reference can resolve. Slots only, deliberately: this is the
    // declarative surface, and `allowSetters` stays off so a spec key cannot
    // reach internal display actions.
    const displaySettings = Object.fromEntries(
      Object.entries(launched).filter(([key]) => key !== 'type'),
    )
    const report = track.applyDisplaySettings(displaySettings)
    if (!inlineConf && Object.keys(displaySettings).length) {
      track.persistConfigurationNow?.()
    }
    const drawn = track.displays[0]
    const stillUnapplied = didNotLand(report.unapplied, drawn)
    notifySettingsReport(
      getNotificationSink(self),
      trackId,
      drawn,
      displayType,
      stillUnapplied,
      report.failed,
    )
    recordWritten(displayInitialSnapshot, report, stillUnapplied)
    // if this track came from a connection, persist its config so it survives
    // reload without re-establishing the connection (no-op otherwise)
    session.captureConnectionTrack?.(trackId)
    return track
  } catch (e) {
    recordStopped(displayInitialSnapshot, e)
    getNotificationSink(self).notifyError(`${e}`, e)
    return undefined
  }
}

// The shape stripTrackIds walks, exported because a caller that TRANSFORMS the
// same track snapshots before handing them over needs to name it too (the
// collapsed-intron launch seeds a display's solo set on the way past).
export interface DisplaySnapshot {
  id: string
  [key: string]: unknown
}
export interface TrackSnapshot {
  id: string
  displays: DisplaySnapshot[]
  [key: string]: unknown
}

// Strip a track's identifier and its nested display identifiers (both are
// types.identifier) so a duplicated/copied snapshot doesn't collide with the
// source's ids when added back into the same session tree. The height a split
// view panel holds (`panelHeight`) stays with that panel.
export function stripTrackIds(tracks: TrackSnapshot[]) {
  return tracks.map(({ id, displays, ...rest }) => ({
    ...rest,
    displays: displays.map(({ id, panelHeight, ...d }) => d),
  }))
}

export function hideTrackGeneric(self: GenericView, id: string) {
  const session = getSession(self)
  const trackId = canonicalTrackId(session, id)
  const t = self.tracks.find(t => t.configuration.trackId === trackId)
  if (t) {
    self.tracks.remove(t)
    // drop the persisted connection-track config if no other view holds it
    // (persisted → guards saved-session size; the volatile working-copy cache
    // in SessionTracks is deliberately not pruned, see editableTrackConfigs)
    session.pruneConnectionTrackConfig?.(trackId)
    return true
  }
  return false
}

// Returns true if the track is now shown, false if it was hidden or failed to
// open (callers use this to e.g. record only newly-opened tracks as recent).
export function toggleTrackGeneric(self: GenericView, trackId: string) {
  return hideTrackGeneric(self, trackId)
    ? false
    : !!showTrackGeneric(self, trackId)
}

/**
 * Start loading the state model and component of the display a track would
 * open with, without opening it, for a caller that knows the track is coming.
 * Anything that fails here is the launch's to report.
 */
export function warmTrackDisplayGeneric(
  self: GenericView,
  trackId: string,
  displayInitialSnapshot: DisplayInitialSnapshot = {},
  assemblyName?: string,
) {
  const { pluginManager } = getEnv(self)
  try {
    const { picked } = resolveTrackDisplayChoice(
      self,
      trackId,
      displayInitialSnapshot,
    )
    const display = pluginManager.resolveDisplayTypeRecord(picked.type)
    display?.loadStateModel().catch(() => {})
    warmTrackAdapter(self, trackId, display?.rpcMethods ?? [], assemblyName)
  } catch {
    // the launch reports an unresolvable track
  }
}

/**
 * Boot the workers of the tracks a view already holds, as a restored session's
 * does, and load the code their first requests run there, before the view has
 * a width to fetch at. Reads no track data, so a view that is never shown
 * downloads none and asks for no login. The display types come off the
 * snapshot, since reading a display builds it, and one built before the view
 * has a width runs its autoruns against a view that throws.
 *
 * Not to be called while the view attaches: a track that cannot load throws
 * when first read, and the session load that drops such a track would drop
 * the view instead.
 */
export function warmOpenTracksGeneric(self: {
  tracks: readonly (IStateTreeNode & {
    configuration: TrackConfigModel
    minimized: boolean
  })[]
}) {
  const { pluginManager } = getEnv(self)
  for (const track of self.tracks) {
    try {
      const type = getSnapshot<TrackSnapshot>(track).displays[0]?.type
      if (typeof type === 'string' && !track.minimized) {
        loadTrackCode(
          self,
          track.configuration,
          pluginManager.resolveDisplayTypeRecord(type)?.rpcMethods ?? [],
        )
      }
    } catch {
      // a track that cannot load reports what is wrong with it
    }
  }
}

function loadTrackCode(
  self: object,
  conf: TrackConfigModel,
  rpcMethods: readonly string[],
) {
  const { pluginManager } = getEnv(self)
  const { rpcManager } = getSession(self)
  rpcManager
    // eslint-disable-next-line no-restricted-syntax -- a code download the track's first request would make anyway: nothing to show, and nothing a user can move on from
    .call(getConfRpcSessionId(conf), 'CoreLoadTrackCode', {
      adapterTypes: [
        ...adapterTypesIn(readConfObject(conf, 'adapter'), pluginManager),
      ],
      rpcMethods: [...rpcMethods],
    })
    .catch(() => {})
}

function adapterTypesIn(
  value: unknown,
  pluginManager: PluginManager,
  found = new Set<string>(),
) {
  if (typeof value === 'object' && value !== null) {
    const { type } = value as { type?: unknown }
    if (typeof type === 'string' && pluginManager.hasAdapterType(type)) {
      found.add(type)
    }
    for (const child of Object.values(value)) {
      adapterTypesIn(child, pluginManager, found)
    }
  }
  return found
}

/**
 * Load the track's adapter code and its display's RPC code, and read its index,
 * in the worker, beside the assembly load the track's first request waits for.
 *
 * Sent under the id the track's own requests will use, so it reaches, and
 * boots, the worker that serves them. That id hashes the adapter config as the
 * track's config node reads it, so a frozen config.json entry is read through a
 * node of its type: its raw adapter snapshot hashes to another worker.
 *
 * `assemblyName` is the one the view is launching on. The track's own
 * `assemblyNames[0]` is not that: a reference-reading adapter is built for the
 * genome its request names, and warming it for the config's first assembly
 * would build an instance the view never reads.
 */
function declaresLanes(
  adapterConfig: Record<string, unknown>,
  pluginManager: PluginManager,
) {
  const { type } = adapterConfig
  return (
    typeof type === 'string' &&
    pluginManager.hasAdapterType(type) &&
    pluginManager
      .getAdapterType(type)
      .adapterCapabilities.includes('headerLanes')
  )
}

function warmTrackAdapter(
  self: GenericView,
  trackId: string,
  rpcMethods: readonly string[],
  assemblyName?: string,
) {
  const { pluginManager } = getEnv(self)
  const session = getSession(self)
  const raw = session.getTrackById(trackId)
  const conf = isStateTreeNode(raw)
    ? raw
    : typeof raw?.type === 'string'
      ? pluginManager
          .getTrackType(raw.type)
          .configSchema.create(raw, { pluginManager })
      : undefined
  if (conf) {
    const adapterConfig = readConfObject(conf, 'adapter')
    const sessionId = getConfRpcSessionId(conf)
    loadTrackCode(self, conf, rpcMethods)
    // a source that declares its lanes reads an index per lane asked about,
    // and only its display knows which; asked about none it would read all
    if (assemblyName && !declaresLanes(adapterConfig, pluginManager)) {
      const assembly = session.assemblyManager.get(assemblyName)
      session.rpcManager
        // eslint-disable-next-line no-restricted-syntax -- an index read the track's first request would make anyway: nothing to show, and nothing a user can move on from
        .call(sessionId, 'CoreGetRefNames', {
          adapterConfig,
          assemblyName: assembly
            ? adapterSpelling(assembly, adapterConfig)
            : assemblyName,
          prewarm: true,
          signal: undefined,
        })
        .catch(() => {})
    }
  }
}

/**
 * `launchTrack`'s second argument on every view; a synteny view's also takes
 * `level`, the band to show the track on.
 */
export interface LaunchTrackOptions {
  settings?: DisplayInitialSnapshot
  trackSnapshot?: object
  inlineConf?: Record<string, unknown>
}

export const launchTrackOptionKeys = ['settings', 'trackSnapshot', 'inlineConf']

/**
 * Throws unless a `launchTrack` call is the options-record form. The positional
 * form it replaced put a track snapshot second and display settings third, so
 * settings written second were dropped silently.
 */
export function assertLaunchTrackForm(
  options: unknown,
  extra: readonly unknown[],
  keys: readonly string[] = launchTrackOptionKeys,
) {
  const form = `launchTrack takes (trackId, { ${keys.join(', ')} }); display settings go under settings.`
  const isRecord = isPlainObject(options)
  const strayKeys = isRecord
    ? Object.keys(options).filter(key => !keys.includes(key))
    : []
  if (extra.length > 0 || (!isRecord && options !== undefined)) {
    throw new Error(form)
  } else if (strayKeys.length > 0) {
    throw new Error(
      `${form} ${strayKeys.join(', ')} ${strayKeys.length === 1 ? 'is not an option' : 'are not options'}`,
    )
  }
}

export async function launchTrackGeneric(
  self: GenericView,
  id: string,
  options: LaunchTrackOptions = {},
  ...extra: never[]
) {
  assertLaunchTrackForm(options, extra)
  return launchTrackRecord(self, id, options)
}

async function launchTrackRecord(
  self: GenericView,
  id: string,
  {
    trackSnapshot: initialSnapshot = {},
    settings: displayInitialSnapshot = {},
    inlineConf,
  }: LaunchTrackOptions,
) {
  const { pluginManager } = getEnv(self)
  const trackId = inlineConf ? id : canonicalTrackId(getSession(self), id)
  const found = findShownTrack(self, trackId)
  if (found) {
    let target
    try {
      target = displaySwitch(self, trackId, found, displayInitialSnapshot.type)
      if (target) {
        await pluginManager
          .resolveDisplayTypeRecord(target.type)
          ?.loadStateModel()
      }
    } catch (e) {
      recordStopped(displayInitialSnapshot, e)
      getNotificationSink(self).notifyError(`${e}`, e)
      return undefined
    }
    if (!target) {
      return restyleShown(self, trackId, found, displayInitialSnapshot)
    }
    return isAlive(self) && isAlive(found)
      ? self.showTrack?.(
          trackId,
          initialSnapshot,
          displayInitialSnapshot,
          inlineConf,
        )
      : undefined
  }
  try {
    const { picked } = resolveTrackDisplayChoice(
      self,
      trackId,
      displayInitialSnapshot,
      inlineConf,
    )
    await pluginManager.resolveDisplayTypeRecord(picked.type)?.loadStateModel()
  } catch (e) {
    recordStopped(displayInitialSnapshot, e)
    getNotificationSink(self).notifyError(`${e}`, e)
    return undefined
  }
  if (!isAlive(self)) {
    return undefined
  }
  return self.showTrack?.(
    trackId,
    initialSnapshot,
    displayInitialSnapshot,
    inlineConf,
  )
}

// the hide runs in the synchronous prologue, so it keeps action context
export async function launchToggleTrackGeneric(
  self: GenericView,
  trackId: string,
) {
  return hideTrackGeneric(self, trackId)
    ? false
    : !!(await launchTrackGeneric(self, trackId))
}

/**
 * Every track config the session can show, connection-supplied ones included.
 *
 * `session.tracks` is only sessionTracks plus the admin config (see
 * product-core's SessionTracks), so a track that arrived from a hub or registry
 * connection is absent from it while still being toggleable from the track
 * selector, which unions the same two sources. Anything answering "what tracks
 * exist for X" wants this, or a feature silently can't see connection tracks.
 *
 * Note `session.tracks` already contains `sessionTracks` — unioning those two
 * yields every session track twice.
 *
 * Each trackId is listed once, resolved as the session's `trackBaseById`
 * resolves it: a session or config track wins over a hub track, and a later
 * hub over an earlier one.
 */
export function allSessionTracks(session: {
  tracks: TrackConfigEntry[]
  connectionInstances?: { tracks: TrackConfigEntry[] }[]
}): TrackConfigEntry[] {
  const own = new Set(session.tracks.map(t => t.trackId))
  const connectionTracks = [
    ...new Map(
      (session.connectionInstances ?? []).flatMap(conn =>
        conn.tracks.map(t => [t.trackId, t] as const),
      ),
    ).values(),
  ].filter(t => !own.has(t.trackId))
  return connectionTracks.length
    ? [...session.tracks, ...connectionTracks]
    : session.tracks
}

/**
 * The search indexes `tracks` name for themselves, each with its `trackId` and
 * the assemblies it covers: what a session keeps of a hub's tracks, so gene
 * search works before the hub is fetched again.
 */
export function trackSearchIndexes(tracks: Record<string, unknown>[]) {
  return tracks.flatMap(track => {
    const names = getConfAssemblyNamesOrNone(track)
    return expandSearchIndexes([currentTextSearch(track)?.adapter], names).map(
      index => ({
        ...withAbsoluteLocations(index),
        assemblyNames:
          Array.isArray(index.assemblyNames) && index.assemblyNames.length
            ? index.assemblyNames
            : names,
        trackId: track.trackId,
      }),
    )
  })
}

/**
 * #api
 * A track config as the record a track selector lists: its id, the name it
 * shows (`getTrackName`), its track type, the assemblies it is on, the
 * category path it nests under and its description. Raw member reads, so a
 * frozen entry answers without hydrating.
 */
export function trackCatalogEntry(
  conf: AnyTrackConfig,
  session: { assemblies: BaseAssemblyConfigModel[] },
) {
  const category = conf.category as string | string[] | undefined
  return {
    trackId: conf.trackId,
    name: getTrackName(conf, session),
    type: conf.type,
    assemblyNames: getConfAssemblyNamesOrNone(conf, {
      assemblyList: session.assemblies,
    }),
    category: typeof category === 'string' ? [category] : (category ?? []),
    description: (conf.description as string | undefined) ?? '',
  }
}

/**
 * #api
 * Every track the session can show, as {@link trackCatalogEntry} records.
 */
export function trackCatalog(session: {
  tracks: TrackConfigEntry[]
  connectionInstances?: { tracks: TrackConfigEntry[] }[]
  assemblies: BaseAssemblyConfigModel[]
}) {
  return allSessionTracks(session).map(conf => trackCatalogEntry(conf, session))
}

/**
 * The session's annotation for `assemblyName`, as trackIds: what a view opened
 * on another genome starts with. Only FeatureTracks, not everything configured
 * for the assembly — an alignments track turned on behind the user's back
 * fetches data nobody asked for, and a FeatureTrack over a few kb is one tabix
 * range query.
 */
export function annotationTrackIds(
  session: {
    tracks: TrackConfigEntry[]
    connectionInstances?: { tracks: TrackConfigEntry[] }[]
    assemblyManager: AssemblyNameResolver
  },
  assemblyName: string,
): string[] {
  return allSessionTracks(session).flatMap(track =>
    track.type === 'FeatureTrack' &&
    getConfAssemblyNamesOrNone(track).some(name =>
      isSameAssemblyName(name, assemblyName, session.assemblyManager),
    )
      ? [track.trackId]
      : [],
  )
}

interface NavigableView {
  navToLocString: (loc: string, assemblyName?: string) => Promise<unknown>
}

function isNavigableView(view: object): view is NavigableView {
  return 'navToLocString' in view
}

/**
 * One assembly on its own in a linear genome view, at `loc`. Keyed on `id`:
 * following several alignments to one genome re-navigates the view rather than
 * stacking a new one each time.
 */
export async function openAssemblyInLinearView({
  session,
  id,
  assemblyName,
  loc,
  tracks,
}: {
  session: AbstractViewContainer
  id: string
  assemblyName: string
  loc: string
  tracks: TrackInit[]
}) {
  const view = session.views.find(v => v.id === id)
  if (view && isNavigableView(view)) {
    await view.navToLocString(loc, assemblyName)
  } else {
    session.addView('LinearGenomeView', {
      id,
      assembly: assemblyName,
      loc,
      tracks,
    })
  }
}

export function openMateLabel(assemblyName: string) {
  return `Open ${assemblyName} at the matching region`
}
