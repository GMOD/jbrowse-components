import { lazy } from 'react'

import { readConfObject } from '@jbrowse/core/configuration'
import { viewPartConfigSchema } from '@jbrowse/core/configuration/viewPartConfigSchema'
import { BaseViewModel } from '@jbrowse/core/pluggableElementTypes/models'
import {
  getDialogHost,
  getSession,
  isSessionWithAddSessionTrack,
} from '@jbrowse/core/util'
import { installInitAutorun } from '@jbrowse/core/util/installInitAutorun'
import { svClassOfToken } from '@jbrowse/core/util/svAlt'
import { blobFilesToReopen, getFileName } from '@jbrowse/core/util/tracks'
import {
  pendingLaunch,
  withLaunchInput,
} from '@jbrowse/core/util/withLaunchInput'
import {
  applySnapshot,
  cast,
  getSnapshot,
  isAlive,
  types,
} from '@jbrowse/mobx-state-tree'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'

import ImportWizard, { isReloadable } from './ImportWizard.ts'
import Spreadsheet from './SpreadsheetModel.tsx'
import { spreadsheetLaunchKeys } from './launchKeys.ts'
import { omitRows, rowsExceedSnapshotBudget } from './snapshotBudget.ts'

import type { SpreadsheetSnapshot } from './SpreadsheetModel.tsx'
import type { SpreadsheetViewCommands } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type { FileLocation } from '@jbrowse/core/util'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { Instance } from '@jbrowse/mobx-state-tree'

const ReturnToImportFormDialog = lazy(
  () => import('@jbrowse/core/ui/ReturnToImportFormDialog'),
)

const minHeight = 40
const defaultHeight = 440

// keyed on the rows, so an undo to an earlier file's rows names that file
const fileOfRows = new WeakMap<object, FileLocation>()

/**
 * #stateModel SpreadsheetView
 * #category view
 * Shows a VCF, BCF, BED, BEDPE or STAR-Fusion file as a filterable table whose
 * rows open their genomic location in a new view.
 *
 * #example
 * Hand-authored under `defaultSession.views`, with every setting written
 * directly on the view object. `uri` loads a VCF, BCF, BED, BEDPE or STAR-Fusion file
 * straight into the grid, skipping the import form; `assembly` names the
 * assembly that resolves genomic coordinates in the rows:
 * ```js
 * {
 *   type: 'SpreadsheetView',
 *   assembly: 'hg38',
 *   uri: 'https://example.com/variants.vcf.gz',
 *   fileType: 'VCF',
 * }
 * ```
 */

export default function stateModelFactory(pluginManager?: PluginManager) {
  const ImportWizardModel = ImportWizard()
  const model = types
    .compose(
      BaseViewModel,
      types
        .model('SpreadsheetView', {
          /**
           * #property
           */
          type: types.literal('SpreadsheetView'),
          /**
           * #property
           * the height of the sheet in pixels
           */
          height: types.stripDefault(types.number, defaultHeight),
          /**
           * #property
           * the handle on the bottom edge, a [](/docs/config/viewpart) object:
           * `{ show: false }` suits an embed that sizes the view itself
           */
          resizeHandle: types.stripDefault(viewPartConfigSchema, {}),
          /**
           * #property
           * trackIds the views a row opens start with, beside the loaded file's
           * own track: the tumor and normal alignments, a coverage track, an
           * assembly's synteny track
           */
          drilldownTracks: types.stripDefault(types.array(types.string), []),

          /**
           * #property
           */
          importWizard: types.optional(ImportWizardModel, () =>
            ImportWizardModel.create(),
          ),
          /**
           * #property
           */
          spreadsheet: types.maybe(Spreadsheet()),
          /**
           * #property
           * transient launch keys lifted off the view object, applied on
           * attach and then cleared; author them directly on the view
           */
          launch: types.frozen<
            LaunchInput<SpreadsheetViewCommands> | undefined
          >(),
        })
        .volatile(() => ({
          /**
           * #volatile
           */
          width: 400,
        }))
        .views(self => ({
          /**
           * #getter
           * the launch keys still waiting to be applied
           */
          get pendingLaunch() {
            return pendingLaunch(self.launch)
          },
          /**
           * #getter
           * the file the sheet's rows were read from
           */
          get shownFile() {
            const rowSet = self.spreadsheet?.rowSet
            return rowSet && fileOfRows.get(rowSet)
          },
          /**
           * #getter
           * `resizeHandle.show`
           */
          get showResizeHandle(): boolean {
            return readConfObject(self.resizeHandle, 'show')
          },
        }))
        .actions(self => ({
          /**
           * #action
           */
          setHeight(newHeight: number) {
            self.height = Math.max(newHeight, minHeight)
            return self.height
          },
          /**
           * #action
           * returns the distance applied, which minHeight can cut short
           */
          resizeHeight(distance: number) {
            const oldHeight = self.height
            self.height = Math.max(self.height + distance, minHeight)
            return self.height - oldHeight
          },

          /**
           * #action
           * show a parsed sheet. One with the same columns as the sheet it
           * replaces, as a reloaded session's re-fetch is, keeps that sheet's
           * column visibility, filters, search and sort. `file` is where its
           * rows came from
           */
          displaySpreadsheet(
            spreadsheet?: SpreadsheetSnapshot,
            file?: FileLocation,
          ) {
            const prev = self.spreadsheet
            // row ids repeat from one file to the next
            if (prev?.selectedRowId !== undefined) {
              prev.setSelectedFeature()
            }
            if (file && spreadsheet?.rowSet) {
              fileOfRows.set(spreadsheet.rowSet, file)
            }
            const sameColumns =
              !!prev &&
              !!spreadsheet &&
              JSON.stringify(prev.columns) ===
                JSON.stringify(spreadsheet.columns)
            self.spreadsheet = cast(
              sameColumns
                ? {
                    ...spreadsheet,
                    visibleColumns: prev.visibleColumns,
                    svTypeFilter: [...prev.svTypeFilter],
                    svEventFilter: prev.svEventFilter,
                    filterText: prev.filterText,
                    sortField: prev.sortField,
                    sortAscending: prev.sortAscending,
                  }
                : spreadsheet,
            )
          },

          /**
           * #action
           */
          setLaunch(launch?: LaunchInput<SpreadsheetViewCommands>) {
            self.launch = launch
          },

          /**
           * #action
           * a failed launch's error, shown in the import form's banner
           */
          setError(error: unknown) {
            self.importWizard.setError(error)
          },

          /**
           * #action
           */
          setDrilldownTracks(trackIds: string[]) {
            self.drilldownTracks = cast(trackIds)
          },

          /**
           * #action
           * Put the loaded file in the session as a track, so the views a row
           * opens show the records it came from. Idempotent: a session that
           * already has a track for the file reuses it.
           *
           * Nothing removes the track, since the views that opened it outlive
           * the sheet; the reader closes it like any session track.
           */
          registerImportedTrack(assemblyName: string) {
            const session = getSession(self)
            const conf =
              self.importWizard.trackConfForImportedFile(assemblyName)
            // a host without session tracks opens the drill-downs without it
            if (conf && isSessionWithAddSessionTrack(session)) {
              session.addSessionTrackConf(conf)
            }
          },
        }))
        .actions(self => ({
          /**
           * #action
           * fetch, parse and show the wizard's file: the one path a launch, a
           * session reload and the Open button all take
           */
          async loadSpreadsheet(
            assemblyName: string,
            superseded?: () => boolean,
          ) {
            const session = getSession(self)
            const { fileSource } = self.importWizard
            try {
              const data = await self.importWizard.import(assemblyName)
              // a newer launch of this live view replaced the file
              if (data && isAlive(self) && !superseded?.()) {
                self.displaySpreadsheet(data, fileSource)
                self.registerImportedTrack(assemblyName)
              }
            } catch (e) {
              console.error(e)
              if (isAlive(self)) {
                session.notifyError(`${e}`, e)
              }
            }
          },
          /**
           * #action
           * drop the sheet and its cached location, so a session reload does
           * not fetch the dismissed file again
           */
          returnToImportForm() {
            self.displaySpreadsheet(undefined)
            self.importWizard.setCachedFileLocation(undefined)
          },
        }))
        .actions(self => ({
          /**
           * #action
           * point the import wizard at a launch's file and load it; without a
           * file or an assembly, only seed the import form with what it names.
           * A file that fails to load over a sheet on screen, or that a newer
           * launch replaces, leaves the sheet and its file as they were; a
           * failure nothing replaced throws for the launcher to report
           */
          async applyInit(
            init: LaunchInput<SpreadsheetViewCommands>,
            superseded?: () => boolean,
          ) {
            const { importWizard } = self
            const { fileSource } = importWizard
            const before = getSnapshot(importWizard)
            const { track, uri, baseUri, fileType, filterText } = init
            const { svEventFilter, svTypeFilter = [] } = init
            const source = track
              ? importWizard.importableTracks.find(
                  t => t.track.trackId === track,
                )
              : undefined
            if (track && !source) {
              throw new Error(
                `This session has no VCF, BED, BEDPE or STAR-Fusion track "${track}"`,
              )
            }
            const assembly = init.assembly ?? source?.assemblyNames[0]
            if (assembly) {
              importWizard.setSelectedAssemblyName(assembly)
            }
            const fileLocation: FileLocation | undefined =
              source?.loc ??
              (uri ? { uri, baseUri, locationType: 'UriLocation' } : undefined)
            if (fileLocation) {
              importWizard.setFileSource(fileLocation)
              importWizard.setCachedFileLocation(fileLocation)
            }
            // after setFileSource, so it overrides the type the name implied
            const type = fileType ?? source?.type
            if (type) {
              importWizard.setFileType(type)
            }
            if (fileLocation && assembly) {
              await self.loadSpreadsheet(assembly, superseded)
              if (!isAlive(self)) {
                return
              }
              const { error } = importWizard
              const replaced = !!superseded?.()
              if ((error || replaced) && self.spreadsheet?.rowSet) {
                applySnapshot(importWizard, before)
                importWizard.restoreFileSource(fileSource)
                if (!replaced) {
                  throw error instanceof Error ? error : new Error(`${error}`)
                }
              }
              // the filters belong to the sheet the load just built
              if (!replaced) {
                self.spreadsheet?.setFilterText(filterText)
                self.spreadsheet?.setSvEventFilter(svEventFilter)
                self.spreadsheet?.setGridFacet(
                  'sv-type-filter',
                  // a link's one type can come as a plain string
                  [svTypeFilter].flat().map(svClassOfToken),
                )
              }
            }
          },
        }))
        .actions(self => ({
          afterAttach() {
            const hadInit = !!self.pendingLaunch
            installInitAutorun(self, {
              name: 'SpreadsheetViewInit',
              ready: () => true,
              materialized: () => !!self.spreadsheet,
              apply: (init, { superseded }) => self.applyInit(init, superseded),
            })
            // a reloaded session re-reads its cached file, one from the
            // reader's computer only where the snapshot had to drop its rows
            const { importWizard } = self
            const { cachedFileLocation } = importWizard
            if (
              !hadInit &&
              cachedFileLocation &&
              (isReloadable(cachedFileLocation) || !self.spreadsheet?.rowSet) &&
              importWizard.selectedAssemblyName
            ) {
              importWizard.restoreFileSource(cachedFileLocation)
              // eslint-disable-next-line @typescript-eslint/no-floating-promises
              self.loadSpreadsheet(importWizard.selectedAssemblyName)
            }
          },
        }))
        .views(self => ({
          /**
           * #getter
           * true while the file loads, which `ViewContainer` publishes as
           * `data-view-phase`; the import form stays on screen under a spinner
           */
          get showLoading() {
            return self.importWizard.loading
          },
          /**
           * #getter
           * the name of the file the rows came from, or of the one loading
           * while there are none, which titles the view
           */
          get fileName() {
            const { fileSource, loading } = self.importWizard
            const file =
              self.shownFile ??
              (loading && !self.spreadsheet?.rowSet ? fileSource : undefined)
            return file ? getFileName(file) : undefined
          },
          /**
           * #getter
           * the track the sheet's rows were read from, where it is one, with no
           * filter, since the sheet reads every record of the file. None for
           * rows the session saved from a local file this page cannot read,
           * whose track would open on an error
           */
          get callset() {
            const { importWizard, shownFile } = self
            const { fileSource, cachedFileLocation } = importWizard
            const unreadable =
              !shownFile &&
              !fileSource &&
              blobFilesToReopen(cachedFileLocation).length > 0
            const trackId = shownFile
              ? importWizard.trackIdForFile(shownFile)
              : unreadable
                ? undefined
                : importWizard.existingTrackId
            return trackId ? { trackId, filters: [] } : undefined
          },
          /**
           * #getter
           * every track a row's drill-down opens with, the loaded file's own
           * first
           */
          get drilldownTrackIds(): string[] {
            return [
              ...(this.callset ? [this.callset.trackId] : []),
              ...self.drilldownTracks,
            ]
          },
          /**
           * #method
           * empty while the import form is what shows
           */
          menuItems(): MenuItem[] {
            return self.spreadsheet?.initialized
              ? [
                  {
                    label: 'Return to import form',
                    icon: FolderOpenIcon,
                    onClick: () => {
                      getDialogHost(self).queueDialog(handleClose => [
                        ReturnToImportFormDialog,
                        {
                          model: {
                            clearView: () => {
                              self.returnToImportForm()
                            },
                          },
                          handleClose,
                        },
                      ])
                    },
                  },
                ]
              : []
          },
        })),
    )
    .volatile(self => ({
      /**
       * #volatile
       * the trackId a selected row is tagged with: the track drawing these
       * rows when one does (the SV inspector's chord track), else this view's
       * id, which no track shares
       */
      rowsTrackId: self.id,
    }))
    .actions(self => ({
      /**
       * #action
       */
      setRowsTrackId(trackId: string) {
        self.rowsTrackId = trackId
      },
    }))
    .postProcessSnapshot(snap => {
      const { spreadsheet, ...rest } = snap
      if (!spreadsheet) {
        return rest
      }
      // rows a reload re-reads from the cached location, or too many to save
      const { cachedFileLocation } = rest.importWizard
      const omit =
        (!!cachedFileLocation && isReloadable(cachedFileLocation)) ||
        rowsExceedSnapshotBudget(spreadsheet.rowSet)
      return {
        ...rest,
        spreadsheet: omit ? omitRows(spreadsheet) : spreadsheet,
      }
    })

  return withLaunchInput(model, spreadsheetLaunchKeys, {
    registry: pluginManager,
    materialized: () => true,
  })
}

export type SpreadsheetViewStateModel = ReturnType<typeof stateModelFactory>

// #region registry
declare module '@jbrowse/core/PluginManager' {
  interface ViewTypeRegistry {
    SpreadsheetView: SpreadsheetViewStateModel
  }
}
// #endregion
export type SpreadsheetViewModel = Instance<SpreadsheetViewStateModel>
