import { indexesOnAdd } from '@jbrowse/add-track-core'
import {
  getSession,
  isRootModelWithInternetAccounts,
  isTrackContainer,
  isUriLocation,
  makeTrackId,
} from '@jbrowse/core/util'
import { isBlank } from '@jbrowse/core/util/assemblyConfigUtils'
import { deepMerge } from '@jbrowse/core/util/deepMerge'
import { detectIndexLocation } from '@jbrowse/core/util/indexCandidates'
import { locationExists, resolveUriLocation } from '@jbrowse/core/util/io'
import {
  UNKNOWN,
  getFileName,
  guessAdapter,
  guessTrackType,
  localIndexNeed,
} from '@jbrowse/core/util/tracks'
import { ElementId } from '@jbrowse/core/util/types/mst'
import { types } from '@jbrowse/mobx-state-tree'
import { namedAutorun } from '@jbrowse/render-core/namedReactions'

import { bulkInput } from '../BulkAddTracksWorkflow/bulkInput.ts'
import {
  isBlockedHttpUrl,
  isFtpUrl,
  isRelativeUrl as isRelativeUrlString,
} from './urlWarnings.ts'
import { BULK_WORKFLOW, DEFAULT_WORKFLOW } from './workflowNames.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { TrackContainer } from '@jbrowse/core/util'
import type { FileLocation } from '@jbrowse/core/util/types'
import type { Instance } from '@jbrowse/mobx-state-tree'

const TABLE_KEYED_ON_ROWS_FIELD = new Set(['BedAdapter', 'BedTabixAdapter'])

function getUri(location: FileLocation | undefined) {
  return isUriLocation(location) ? location.uri : undefined
}

export interface IndexingAttr {
  attributes: string[]
  exclude?: string[]
}

/**
 * The track config this widget builds, before the session validates it: the
 * fields it always writes, plus whatever a plugin's `mixinData` contributed.
 * `mixinData` may replace `assemblyNames` (a multi-genome track names more than
 * the view's one assembly) and add to `adapter`; `trackId`, `type` and `name`
 * stay the widget's.
 */
export interface DraftTrackConfig extends Record<string, unknown> {
  trackId: string
  type: string
  name: string
  // `assembly` is `string | undefined` until one is picked, and the config is
  // built either way — `addTrackConf` is what rejects it
  assemblyNames: (string | undefined)[]
  adapter: Record<string, unknown>
}

// A factory (not a shared const) so each model instance — and each clearData
// call — gets its own fresh objects rather than aliasing one shared reference.
function createVolatileState() {
  return {
    trackData: undefined as FileLocation | undefined,
    indexTrackData: undefined as FileLocation | undefined,
    altAssemblyName: '',
    // A sentinel, not a plain string: `undefined` is "the user has not touched
    // the name", which is what falls back to the filename, and `''` is "the
    // user emptied the field". Conflating the two makes the field impossible to
    // clear — deleting the last character refills it with the filename. The
    // resolved value is `trackName`.
    altTrackName: undefined as string | undefined,
    altTrackType: '',
    adapterHint: undefined as string | undefined,
    /**
     * #volatile
     * The samples table picked in the form; the track config carries it only
     * while the adapter takes one (`chosenSamplesTsvLocation`).
     */
    samplesTsvLocation: undefined as FileLocation | undefined,
    /**
     * #volatile
     * the form's answer to "Index track for text searching?"; undefined until
     * the user ticks or clears it, when `textIndexTrack` answers by file type
     */
    textIndexChoice: undefined as boolean | undefined,
    textIndexingConf: undefined as IndexingAttr | undefined,
    mixinData: {} as Record<string, unknown>,
    mixinMissing: undefined as string | undefined,
    // The filename of an index this widget found beside the main file, so the
    // form can say the field was filled in for you rather than leaving a path
    // you did not type looking like one you did. Cleared the moment you set an
    // index yourself.
    detectedIndexName: undefined as string | undefined,
    workflowForms: {} as Record<string, object | undefined>,
  }
}

/**
 * #stateModel AddTrackModel
 * #category widget
 * Holds the Add track widget's form: the data file and its index, the adapter
 * and track type guessed from them, the track name and assembly, and the URL
 * list for adding several tracks at once.
 */
export default function f(pluginManager: PluginManager) {
  return types
    .model('AddTrackModel', {
      /**
       * #property
       */
      id: ElementId,
      /**
       * #property
       */
      type: types.literal('AddTrackWidget'),
      /**
       * #property
       */
      view: types.safeReference(
        pluginManager.pluggableMstType('view', 'stateModel'),
      ),
      /**
       * #property
       * Which of the view's track containers the new track opens in, by id.
       * Absent, the usual case, means the view itself. The same property on
       * HierarchicalTrackSelectorWidget sets this one.
       */
      trackContainerId: types.maybe(types.string),
    })
    .volatile(() => ({
      /**
       * #volatile
       * The workflow on screen. Outside `createVolatileState`, so it outlives
       * `clearData`: a user adding several MAF tracks keeps the MAF form.
       */
      workflowName: DEFAULT_WORKFLOW,
    }))
    .volatile(() => createVolatileState())
    .views(self => ({
      /**
       * #getter
       * The track list a submitted track opens in.
       */
      get trackContainer(): TrackContainer | undefined {
        const { view, trackContainerId } = self
        if (trackContainerId !== undefined) {
          return view?.trackContainerFor?.(trackContainerId)
        }
        return isTrackContainer(view) ? view : undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       * What the adapter's picker adds to the track config, and why it cannot
       * make a track yet, if it cannot.
       */
      setMixinData(arg: Record<string, unknown>, missing?: string) {
        self.mixinData = arg
        self.mixinMissing = missing
      },
      /**
       * #action
       * Store one workflow's form; `workflowForm` in core reads and patches it.
       */
      setWorkflowForm(key: string, form: object) {
        self.workflowForms = { ...self.workflowForms, [key]: form }
      },
      /**
       * #action
       */
      setWorkflowName(name: string) {
        self.workflowName = name
      },
      /**
       * #action
       */
      setAdapterHint(obj: string) {
        self.adapterHint = obj
      },
      /**
       * #action
       * Picks the samples table the form offers beside the main file.
       */
      setSamplesTsvLocation(loc: FileLocation) {
        self.samplesTsvLocation = loc
      },
      /**
       * #action
       */
      setTextIndexingConf(conf: IndexingAttr) {
        self.textIndexingConf = conf
      },
      /**
       * #action
       */
      setTextIndexTrack(flag: boolean) {
        self.textIndexChoice = flag
      },
      /**
       * #action
       */
      setTrackData(obj: FileLocation) {
        self.trackData = obj
        // a new file is guessed afresh, whatever was picked for the last one
        self.adapterHint = undefined
        self.altTrackType = ''
        // a samples table and a detected index belong to the file they were
        // chosen for, so a new main file drops the table, the detection's note
        // and the index it filled in
        self.samplesTsvLocation = undefined
        if (self.detectedIndexName !== undefined) {
          self.detectedIndexName = undefined
          self.indexTrackData = undefined
        }
      },
      /**
       * #action
       */
      setIndexTrackData(obj: FileLocation) {
        // The adapter hint deliberately survives this, unlike setTrackData: an
        // index names no format, so supplying one after choosing an adapter
        // used to discard the choice with nothing on screen to say so.
        self.indexTrackData = obj
        // typed by hand, so it is no longer this widget's guess to explain
        self.detectedIndexName = undefined
      },
      /**
       * #action
       * Records an index found beside the main file. Ignored when an index is
       * already set, since a probe resolving late must never overwrite one
       * typed while it was in flight.
       */
      setDetectedIndex(obj: FileLocation, name: string) {
        if (!self.indexTrackData) {
          self.indexTrackData = obj
          self.detectedIndexName = name
        }
      },
      /**
       * #action
       */
      setAssembly(str: string) {
        self.altAssemblyName = str
      },
      /**
       * #action
       */
      setTrackName(str: string) {
        self.altTrackName = str
      },
      /**
       * #action
       */
      setTrackType(str: string) {
        self.altTrackType = str
      },
      /**
       * #action
       */
      clearData() {
        Object.assign(self, createVolatileState())
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Opens the bulk workflow with these local files added to any already
       * staged.
       */
      stageLocations(locations: FileLocation[]) {
        self.setWorkflowName(BULK_WORKFLOW)
        const input = bulkInput(self)
        input.update({
          mode: 'local',
          localLocations: [...input.form.localLocations, ...locations],
        })
      },
    }))
    .actions(self => {
      // where a submitted track would land: the view, and the track list within
      // it. Two levels of one synteny view are different targets sharing a view
      // id, so both halves matter.
      function targetKey() {
        return `${self.view?.id}-${self.trackContainerId}`
      }

      // Whether opening this location could put a login in front of the user: a
      // configured internet account handles it and has no token yet.
      //
      // The index probe is speculative, so it must never be what starts an auth
      // flow. An OAuth account opens a popup to get its token, and this one
      // would open it from a promise chain while the user is still filling in
      // the form — outside the click gesture browsers require, so as likely to
      // be blocked as answered.
      //
      // Skipping is final for the file on screen, not deferred: the token lives
      // in sessionStorage, which nothing observes, so a token arriving later
      // re-runs no autorun. The NEXT file entered against that account is
      // probed. Not worth an observable flag on the account model — what the
      // skipped file falls back to is the conventional guess, which is what it
      // had before any of this existed.
      function wouldPromptForAuth(location: FileLocation) {
        const { rootModel } = pluginManager
        if (
          !isUriLocation(location) ||
          !isRootModelWithInternetAccounts(rootModel)
        ) {
          return false
        }
        const account = rootModel.findAppropriateInternetAccount(
          resolveUriLocation(location),
        )
        return !!account && !account.retrieveToken()
      }

      return {
        afterAttach() {
          // The widget instance is reused (reconciled) across opens because it
          // is keyed by a fixed id in session.widgets. Reopening it for a
          // different target leaves the previously entered form data —
          // including altAssemblyName — in place, which would add the track to
          // the wrong assembly.
          //
          // `lastTarget` seeds from the target the widget attached with, so the
          // autorun's first pass is a no-op — clearing there would wipe form
          // state legitimately restored from the session.
          let lastTarget = targetKey()
          namedAutorun(
            self,
            () => {
              const target = targetKey()
              if (target !== lastTarget) {
                lastTarget = target
                self.clearData()
              }
            },
            { name: 'AddTrackClearOnNewTarget' },
          )

          // Fill the index field from whatever is actually beside the main
          // file. The guess it replaces is a bare `<file>.bai`/`.tbi` append
          // (makeIndex), so a `.csi` or a Picard-style `reads.bai` — both
          // ordinary htslib output — produced a track that failed on a path
          // nobody typed.
          //
          // The probe reads a location, which costs a request for a URL, so it
          // runs only when there is no index yet and only for a file type that
          // has one. A Blob gets no candidates at all: a file picked out of a
          // browser dialog has no directory to look in.
          namedAutorun(
            self,
            () => {
              // read inside the autorun body, not through an action, or the
              // dependency is never recorded
              const { trackData, indexTrackData } = self
              if (
                !trackData ||
                indexTrackData ||
                wouldPromptForAuth(trackData)
              ) {
                return
              }
              // captured so a probe that resolves after the user has moved to
              // another file cannot write the wrong answer into the form
              const probedFor = trackData
              detectIndexLocation(trackData, location =>
                locationExists(location, pluginManager),
              )
                .then(found => {
                  if (found && self.trackData === probedFor) {
                    self.setDetectedIndex(found, getFileName(found))
                  }
                })
                .catch(() => {
                  // a probe that cannot run is not a failure the user needs
                  // told about: the conventional guess still applies, and it is
                  // what they got before this existed
                })
            },
            { name: 'AddTrackDetectIndex' },
          )
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       */
      get trackAdapter() {
        const { trackData, indexTrackData, adapterHint } = self

        return trackData
          ? guessAdapter(trackData, indexTrackData, adapterHint, self)
          : undefined
      },

      /**
       * #getter
       */
      get trackName() {
        return (
          self.altTrackName ??
          (self.trackData ? getFileName(self.trackData) : '')
        )
      },

      /**
       * #getter
       * The trimmed name the track is added under. Check this one for an
       * all-whitespace entry: `!!trackName` accepts `'   '` and creates a track
       * whose name is blank in the selector.
       */
      get submittableTrackName() {
        return this.trackName.trim()
      },

      /**
       * #getter
       */
      get uris() {
        return [getUri(self.trackData), getUri(self.indexTrackData)]
      },
      /**
       * #getter
       */
      get isFtp() {
        return this.uris.some(isFtpUrl)
      },

      /**
       * #getter
       */
      get isRelativeUrl() {
        // isRelativeUrlString('') is true, so skip empty/undefined uris that
        // getUri returns for non-URI (e.g. local file) locations
        return this.uris.some(uri => !!uri && isRelativeUrlString(uri))
      },

      /**
       * #getter
       */
      get wrongProtocol() {
        return this.uris.some(isBlockedHttpUrl)
      },

      /**
       * #getter
       * Returns true if the user selected an adapter from the dropdown
       * but the extension point couldn't build a config for it
       */
      get adapterHintNotConfigurable() {
        const { adapterHint } = self
        return !!(adapterHint && this.trackAdapter?.type !== adapterHint)
      },

      /**
       * #getter
       */
      get assembly() {
        return (
          self.altAssemblyName ||
          (self.trackContainer ?? self.view)?.assemblyNames?.[0]
        )
      },

      /**
       * #getter
       */
      get trackAdapterType() {
        return this.trackAdapter?.type
      },
      /**
       * #getter
       * Whether the track is indexed for text search when added: the user's
       * choice, else on for an annotation file and off for a variant file
       */
      get textIndexTrack() {
        return self.textIndexChoice ?? indexesOnAdd(this.trackAdapterType)
      },
      /**
       * #getter
       * Whether the selected adapter reads a samples table, its
       * `samplesTsvLocation` slot, which the form then offers. Not a BED's,
       * keyed on the display's `rows.field`, which this form cannot set.
       */
      get takesSamplesTable() {
        const type = this.trackAdapterType
        return (
          !!type &&
          !TABLE_KEYED_ON_ROWS_FIELD.has(type) &&
          pluginManager.hasAdapterType(type) &&
          pluginManager.getAdapterType(type).declaresSlot('samplesTsvLocation')
        )
      },
      /**
       * #getter
       * The samples table the track config carries: the one picked, while the
       * adapter takes one.
       */
      get chosenSamplesTsvLocation() {
        const loc = self.samplesTsvLocation
        return loc && !isBlank(loc) && this.takesSamplesTable ? loc : undefined
      },
      /**
       * #getter
       * What a file picked from this computer is missing: its index
       * (`required`, and the track cannot be added), or nothing, because it is
       * read whole (`wholeFile`), as a local `.fa.gz` is even given its `.fai`.
       * Only when the format table's adapter is the one guessed, so a plugin's
       * own guess is left be.
       */
      get localIndexNeed() {
        const { trackData, indexTrackData, adapterHint } = self
        const need = trackData
          ? localIndexNeed(trackData, indexTrackData, adapterHint)
          : undefined
        return need?.adapterType === this.trackAdapterType ? need : undefined
      },
      /**
       * #getter
       */
      get trackType() {
        return (
          self.altTrackType ||
          (this.trackAdapterType
            ? guessTrackType(this.trackAdapterType, self, self.trackData)
            : '')
        )
      },
    }))
    .views(self => ({
      /**
       * #method
       */
      getTrackConfig(timestamp: number): DraftTrackConfig | undefined {
        const session = getSession(self)
        const assemblyInstance = self.assembly
          ? session.assemblyManager.get(self.assembly)
          : undefined

        // `name` gates alongside the adapter and assembly rather than being
        // taken on trust: an all-whitespace entry otherwise mints a track that
        // renders as a blank row in the selector, with a trackId to match
        const name = self.submittableTrackName
        const samplesTsvLocation = self.chosenSamplesTsvLocation
        if (
          !name ||
          !assemblyInstance ||
          !self.trackAdapter ||
          self.trackAdapter.type === UNKNOWN
        ) {
          return undefined
        }
        const base: DraftTrackConfig = {
          trackId: makeTrackId({
            name,
            timestamp,
          }),
          type: self.trackType,
          name,
          assemblyNames: [self.assembly],
          adapter: {
            ...self.trackAdapter,
            ...(samplesTsvLocation ? { samplesTsvLocation } : {}),
          },
        }
        // Synteny add-track components seed mixinData with the assemblies the
        // file covers — on the adapter, and on the track itself, since the
        // track selector only offers a track that lists every assembly the
        // view displays (filterTracks). Non-synteny tracks leave it empty so
        // their config isn't polluted with assembly-pair fields. The identity
        // fields are the widget's own, whatever a picker contributed.
        const { trackId, type } = base
        return { ...deepMerge(base, self.mixinData), trackId, type, name }
      },
      /**
       * #getter
       */
      get warningMessage() {
        if (self.isFtp) {
          return 'Warning: JBrowse cannot access files using the ftp protocol'
        } else if (self.isRelativeUrl) {
          return `Warning: one or more of your files do not provide the protocol e.g.
          https://, please provide an absolute URL unless you are sure a
          relative URL is intended.`
        } else if (self.wrongProtocol) {
          return `Warning: You entered a http:// resources but we cannot access HTTP
          resources from JBrowse when it is running on https. Please use an
          https URL for your track, or access the JBrowse app from the http
          protocol`
        } else {
          return ''
        }
      },
    }))
}

export type AddTrackStateModel = ReturnType<typeof f>
export type AddTrackModel = Instance<AddTrackStateModel>
