import { lazy } from 'react'

import { readConfObject } from '@jbrowse/core/configuration'
import BaseViewModel from '@jbrowse/core/pluggableElementTypes/models/BaseViewModel'
import { exportViewSvg } from '@jbrowse/core/svg/exportViewSvg'
import {
  clamp,
  getDialogHost,
  getSession,
  isInSession,
  isSessionModelWithWidgets,
  namesTemporaryAssembly,
  scheduleDetachedDestroy,
  sum,
} from '@jbrowse/core/util'
import {
  MIN_BAND_HEIGHT,
  scaleBandHeights,
} from '@jbrowse/core/util/bandHeight'
import {
  assertLaunchTrackForm,
  launchTrackOptionKeys,
} from '@jbrowse/core/util/tracks'
import { ElementId } from '@jbrowse/core/util/types/mst'
import { computeViewStatus, viewLoading } from '@jbrowse/core/util/viewStatus'
import {
  pendingLaunch,
  withLaunchInput,
} from '@jbrowse/core/util/withLaunchInput'
import {
  addDisposer,
  cast,
  detach,
  getSnapshot,
  types,
} from '@jbrowse/mobx-state-tree'
import {
  exportLaidOut,
  multiLevelRowClickMenuItems,
  multiLevelRowMenuItems,
  pageLayout,
  stackLayout,
  stackTrackLabels,
} from '@jbrowse/plugin-linear-genome-view'
import { namedAutorun } from '@jbrowse/render-core/namedReactions'
import {
  DiagonalizeProgressMixin,
  ImportFormSyntenyMixin,
  SyntenyFadeMixin,
  SyntenyViewMixin,
  allSessionTracks,
  autoFadeWidthOf,
  carriedSyntenySettings,
  carriedTrack,
  collectTrackWarnings,
  getSyntenyTracks,
  indelsDrawingOf,
  indelsOfDrawing,
  releaseTemporaryAssemblies,
  reorderChromosomesMenuItem,
  syntenyCoordConfigSchema,
  syntenyIndelsConfigSchema,
  syntenyMarkConfigSchema,
  pickOutMenuItem,
} from '@jbrowse/synteny-core'
import AddIcon from '@mui/icons-material/Add'
import DataUsageIcon from '@mui/icons-material/DataUsage'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import SwapVertIcon from '@mui/icons-material/SwapVert'
import ViewStreamIcon from '@mui/icons-material/ViewStream'
import VisibilityIcon from '@mui/icons-material/Visibility'
import { transaction, when } from 'mobx'

import { categoryRanges } from '../LinearSyntenyDisplay/categoryMarkColors.ts'
import { linearSyntenyViewHelperModelFactory } from '../LinearSyntenyViewHelper/stateModelFactory.ts'
import { followDirection } from '../SyntenyFollow/followDirection.ts'
import { EMPTY_FOLLOW_REPORT } from '../SyntenyFollow/followHost.ts'
import { installSyntenyFollow } from '../SyntenyFollow/installSyntenyFollow.ts'
import { doAfterAttach } from './afterAttach.ts'
import { linearSyntenyAxisConfigSchema } from './axisConfigSchema.ts'
import { DEFAULT_ALPHA, DEFAULT_OVERDRAW_PX } from './consts.ts'
import { linearSyntenyLaunchKeys } from './launchKeys.ts'
import { levelHeightForCount } from './levelHeightBudget.ts'
import {
  autoScaleMenuItems,
  compactViewsMenuItems,
  displayCanShowCigar,
  navigationMenuItems,
  removeRowMenuItems,
  syntenyTracksMenuItems,
} from './menus.ts'
import { syntenyNavigationConfigSchema } from './navigationConfigSchema.ts'
import { syntenyOffscreenConfigSchema } from './offscreenConfigSchema.ts'
import { sharedFit } from './sharedFit.ts'
import { syntenyPageSubject } from './svgcomponents/pageSubject.ts'
import { liftLegacySyntenyView } from './util/liftViewLevelTracks.ts'
import {
  unplacedScaffolds,
  withUnplacedScaffolds,
} from './util/unplacedScaffolds.ts'
import { wholeGenomeInShownOrder } from './util/wholeGenomeInShownOrder.ts'

import type { FollowReport } from '../SyntenyFollow/followHost.ts'
import type {
  CigarMode,
  ExportSvgOptions,
  LinearSyntenyViewCommands,
} from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type { TrackContainer } from '@jbrowse/core/util'
import type {
  DisplayInitialSnapshot,
  LaunchTrackOptions,
} from '@jbrowse/core/util/tracks'
import type { ViewStatus } from '@jbrowse/core/util/viewStatus'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type {
  IAnyStateTreeNode,
  Instance,
  SnapshotIn,
} from '@jbrowse/mobx-state-tree'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'
import type {
  AttributeRange,
  CigarOpMask,
  ComparativeTrackModel,
  RibbonInterpolation,
  NameField,
  PickableGenome,
} from '@jbrowse/synteny-core'

// lazies
const ReturnToImportFormDialog = lazy(
  () => import('@jbrowse/core/ui/ReturnToImportFormDialog'),
)
const ExportSvgDialog = lazy(() => import('./components/ExportSvgDialog.tsx'))
const ReorderChromosomesDialog = lazy(
  () => import('./components/ReorderChromosomesDialog.tsx'),
)
const AddRowDialog = lazy(() => import('./components/AddRowDialog.tsx'))

// detached, then destroyed on a later task, so a display still mounted over the
// row or band never reads a dead node (ADR-069)
function takeOut(rowOrBand: IAnyStateTreeNode) {
  detach(rowOrBand)
  scheduleDetachedDestroy(rowOrBand)
}

/**
 * Keep picked-out chromosomes on their genome over an edit to the rows: a field
 * names a side, and the edit moves genomes between sides. Call before the edit,
 * and what it returns after. Picks go where no field colors by that genome.
 */
function pickFollower(self: {
  views: readonly LinearGenomeViewModel[]
  pickedField: string | undefined
  pickedOut: readonly string[]
  pickFieldOf: (row: number) => NameField | undefined
  movePickedOut: (field: NameField | undefined) => void
  dropParkedPick: () => void
}) {
  const row =
    self.pickedOut.length > 0
      ? self.views.find((_, i) => self.pickFieldOf(i) === self.pickedField)
      : undefined
  const id = row?.id
  const assembly = row?.assemblyNames[0]
  return () => {
    self.dropParkedPick()
    if (self.pickedOut.length > 0) {
      const same = self.views.findIndex(v => v.id === id)
      const at =
        same < 0
          ? self.views.findIndex(v => v.assemblyNames[0] === assembly)
          : same
      self.movePickedOut(at < 0 ? undefined : self.pickFieldOf(at))
    }
  }
}

/**
 * #stateModel LinearSyntenyView
 * Stacks a linear genome view per genome, and draws the synteny tracks
 * between adjacent rows as ribbons joining the aligned regions.
 *
 * #example
 * Hand-authored under `defaultSession.views`, with every setting written
 * directly on the view object. `views` declares the member assemblies (stacked
 * as linear views) and `tracks` the synteny feature track connecting them with
 * a ribbon:
 * ```js
 * {
 *   type: 'LinearSyntenyView',
 *   views: [{ assembly: 'hg38' }, { assembly: 'mm10' }],
 *   tracks: ['hg38_vs_mm10.paf'],
 *   mark: { interpolate: 'bump' },
 *   encoding: { color: 'query' },
 * }
 * ```
 * The launch keys are `views`, `tracks`, `levelHeights`, `autoDiagonalize`,
 * `coord` and `collapseEmptyRows`; everything else is a property below and
 * needs no list to join.
 */
export default function stateModelFactory(pluginManager: PluginManager) {
  const LinearSyntenyLevel = linearSyntenyViewHelperModelFactory(pluginManager)
  const model = types
    .compose(
      'LinearSyntenyView',
      BaseViewModel,
      DiagonalizeProgressMixin(),
      ImportFormSyntenyMixin(),
      // no `defaultColorField: 'strand'` as the multi-way ribbons have:
      // declined 2026-10-26, since most synteny view figures draw on the red
      // default
      SyntenyViewMixin({ defaultOpacity: DEFAULT_ALPHA }),
      SyntenyFadeMixin(),
      types.model({
        /**
         * #property
         */
        id: ElementId,
        /**
         * #property
         */
        type: types.literal('LinearSyntenyView'),
        /**
         * #property
         * The insertions and deletions inside each alignment, a
         * [](/docs/config/syntenyindels) part: `{ show: false }` draws each
         * alignment as one block. Each indel is a gap unless
         * `{ encoding: { opacity: 1 } }` paints it in its operation's color.
         */
        indels: types.stripDefault(syntenyIndelsConfigSchema, {}),
        /**
         * #property
         * How every band's ribbons draw, a [](/docs/config/syntenymark)
         * object: `{ interpolate: 'bump' }` curves their sides.
         */
        mark: types.stripDefault(syntenyMarkConfigSchema, {}),
        /**
         * #property
         * Each row's ruler guide, a [](/docs/config/linearsyntenyaxis)
         * object: `{ grid: true }` continues the query row's scalebar ticks
         * down through every band, each joined to the coordinate the alignment
         * pairs it with.
         */
        axis: types.stripDefault(linearSyntenyAxisConfigSchema, {}),
        /**
         * #property
         * The marks along both edges of each band for the alignments the view
         * cannot draw a ribbon for, a [](/docs/config/syntenyoffscreen) part:
         * `{ show: false }` removes them and the second query per pair of rows
         * they cost.
         */
        offscreen: types.stripDefault(syntenyOffscreenConfigSchema, {}),
        /**
         * #property
         * pixels beyond the visible viewport edge that synteny lines are still
         * drawn. Effective up to the pan buffer (`syntenyPanBufferPx`: 2000px,
         * or half the viewport when that is wider) — the worker emits CIGAR
         * detail and location markers only that far, so a larger value draws
         * ribbons whose detail stops partway along them.
         */
        overdrawPx: types.stripDefault(types.number, DEFAULT_OVERDRAW_PX),
        /**
         * #property
         * Transient launch state: the settings written on the view object that
         * need resolving before they can be view state — the genome rows to
         * open, the synteny tracks for each band, the shared scale. The afterAttach
         * autorun applies and clears it. Not written by hand: author every
         * setting directly on the view.
         */
        launch: types.frozen<
          LaunchInput<LinearSyntenyViewCommands> | undefined
        >(),
        /**
         * #property
         * How a move on one row applies to the others, a
         * [](/docs/config/syntenynavigation) object: `{ follow: true }` has
         * the rows follow the `anchor` row through the alignment.
         */
        navigation: types.stripDefault(syntenyNavigationConfigSchema, {}),
        /**
         * #property
         * The coordinate system, a [](/docs/config/syntenycoord) object:
         * `{ ratio: 1 }` holds every genome row on one bp/px, the coarsest
         * row's fit, so the rows compare by drawn length instead of each
         * filling its pane. It moves the rows' zoom-out limit (`sharedFit`),
         * so it holds across later zooms.
         */
        coord: types.stripDefault(syntenyCoordConfigSchema, {}),
        /**
         * #property
         * Which genome row "Re-order chromosomes" keeps as it is: the rows
         * below it are ordered against the row above them, and the rows above
         * it against the row below. It matters wherever the top row is not the
         * one whose order means something: `linkage_groups/alg_stack` stacks
         * six genomes whose linkage groups are the jellyfish row's
         * chromosomes, and anchored on the top row every row below is ordered
         * off a comb jelly instead.
         */
        diagonalizeAnchorRow: types.stripDefault(types.number, 0),
        /**
         * #property
         * One synteny band per adjacent pair of `views`, each holding one
         * track list. The track-selector and add-track widgets address a band
         * through `trackContainerFor`.
         */
        levels: types.array(LinearSyntenyLevel),
        /**
         * #property
         * N genome rows, with N-1 synteny `levels` between adjacent pairs (see
         * reconcileLevels).
         */
        views: types.array(
          pluginManager.getViewType('LinearGenomeView').stateModel,
        ),
      }),
    )
    .volatile(() => ({
      /**
       * #volatile
       */
      width: undefined as number | undefined,
      /**
       * #volatile
       * View-level failure, e.g. a launch that couldn't be applied. Volatile so
       * a reload retries from a clean slate.
       */
      volatileError: undefined as unknown,
      /**
       * #volatile
       * What the follow's last settled pass reports, for the header's follow
       * button: rows holding because nothing aligns under the anchor, a row
       * placed proportionally rather than by a CIGAR walk, a level with no
       * synteny track, a multi-contig answer refused as mostly filler.
       */
      followReport: EMPTY_FOLLOW_REPORT,
    }))
    .views(self => ({
      /**
       * #getter
       * `navigation.follow`
       */
      get followSynteny(): boolean {
        return readConfObject(self.navigation, 'follow')
      },
      /**
       * #getter
       * `navigation.anchor`
       */
      get followAnchorIndex(): number {
        return readConfObject(self.navigation, 'anchor')
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Rewrite members of `navigation`, keeping the rest.
       */
      setNavigation(members: { follow?: boolean; anchor?: number }) {
        const now = getSnapshot(self.navigation) as Record<string, unknown>
        const was = {
          follow: self.followSynteny,
          anchor: self.followAnchorIndex,
        }
        if (
          Object.entries(members).some(
            ([k, v]) => was[k as keyof typeof was] !== v,
          )
        ) {
          self.navigation = cast({ ...now, ...members })
        }
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The rows a drag or a wheel on a band moves: every row the follow
       * cannot place. Off, that is every row; on, it is the anchor and any row
       * whose level toward the anchor has no synteny track.
       */
      get bandGestureRows() {
        if (!self.followSynteny) {
          return self.views
        }
        const placed = new Set(
          this.followPairs
            .filter(p => p.level.linearSyntenyDisplays.length)
            .map(p => p.movingView),
        )
        return self.views.filter(row => !placed.has(row))
      },
      /**
       * #getter
       * scroll-to-zoom is a global, personal preference resolved from the
       * session; toggling it in any view applies everywhere
       */
      get scrollZoom() {
        return getSession(self).scrollZoom
      },
      /**
       * #getter
       * Whether Square view can answer: the shared scale is unanswered while a
       * row is still loading, and a row squared against its own fit instead
       * cannot be lifted to the shared one afterwards.
       */
      get canSquareView() {
        return (
          self.views.length > 1 &&
          self.views.every(view => view.initialized || !!view.error)
        )
      },
      /**
       * #getter
       * the track label mode the rows share, which the export dialog opens
       * on; `offset` when they differ
       */
      get effectiveTrackLabels() {
        return stackTrackLabels(self.views)
      },
      /**
       * #getter
       */
      get initialized() {
        /* oxlint-disable typescript/no-unnecessary-condition -- width is nominally number but undefined before first layout */
        return (
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          self.width !== undefined &&
          self.views.length > 0 &&
          self.views.every(view => view.initialized)
        )
        /* oxlint-enable typescript/no-unnecessary-condition */
      },

      /**
       * #getter
       * The view's own failure or the first failed row's, so an export or
       * launcher waiting on a stack with a failed row is told why.
       */
      get error(): unknown {
        return self.volatileError ?? self.views.find(v => v.error)?.error
      },

      /**
       * #getter
       * The failure that leaves the stack nothing to show: the view's own, or
       * every row's. One failed row reports itself in its place in the stack.
       */
      get stackError(): unknown {
        const rowErrors = self.views.map(v => v.error)
        return (
          self.volatileError ??
          (rowErrors.every(Boolean) ? rowErrors[0] : undefined)
        )
      },

      /**
       * #getter
       */
      get assemblyNames() {
        return [...new Set(self.views.flatMap(v => v.assemblyNames))]
      },

      /**
       * #getter
       * `axis.grid`: whether the ruler ticks run down through the bands.
       */
      get axisGrid(): boolean {
        return readConfObject(self.axis, 'grid')
      },
      /**
       * #getter
       * Whether the `offscreen` part draws.
       */
      get offscreenDrawn(): boolean {
        return readConfObject(self.offscreen, 'show')
      },
      /**
       * #getter
       * How the `indels` part draws: `off`, `matches` (gaps) or `full`.
       */
      get cigarMode(): CigarMode {
        return indelsDrawingOf(self.indels, 'matches')
      },
      /**
       * #getter
       * The zoom-out limit every row shares while `coord.ratio` is 1
       * (`sharedFit.ts`). Each row reads it through its `maxBpPerPx`,
       * detecting this view by the presence of this getter.
       */
      get sharedFit() {
        return sharedFit(self.views, this.ratio === 1)
      },
      /**
       * #getter
       * `coord.ratio`: 1 while every row is held at one bp/px.
       */
      get ratio(): 1 | undefined {
        return readConfObject(self.coord, 'ratio') === 1 ? 1 : undefined
      },
      /**
       * #getter
       * The curve every ribbon side takes, `mark.interpolate`.
       */
      get interpolate(): RibbonInterpolation {
        return readConfObject(self.mark, 'interpolate')
      },

      /**
       * #getter
       * each row's regions beside its assembly's, with and without scaffolds
       */
      get scaffoldRows() {
        const { assemblyManager } = getSession(self)
        return self.views.map(view => {
          const [name] = view.assemblyNames
          const assembly = name ? assemblyManager.get(name) : undefined
          return {
            assemblyName: name ?? '',
            shown: [...view.displayedRegions],
            chromosomes: assembly?.wholeGenomeRegions ?? [],
            all: assembly?.regions ?? [],
          }
        })
      },
      /**
       * #getter
       * the sequences the rows' assemblies place on no chromosome, undefined
       * where none says which those are
       */
      get unplacedScaffolds() {
        return unplacedScaffolds(this.scaffoldRows)
      },
      /**
       * #getter
       * Every synteny display across every level.
       */
      get allSyntenyDisplays() {
        return self.levels.flatMap(l => l.linearSyntenyDisplays)
      },

      /**
       * #getter
       */
      get hiddenFeatureCount() {
        return this.allSyntenyDisplays.reduce(
          (sum, d) => sum + d.hiddenFeatureKeys.length,
          0,
        )
      },

      /**
       * #getter
       * Each connected synteny level resolved into the pair of rows a follow
       * moves it between: which row stays, which moves, which axis the anchor
       * window is read off, and the assembly naming the level's lane of an
       * all-vs-all track.
       *
       * Ordered outward from the anchor, so each level's staying row is the
       * anchor or a row a nearer level has already placed, and a stack of three
       * or more settles in one pass.
       */
      get followPairs() {
        const { followAnchorIndex } = self
        return self.levels
          .map(level => ({
            level,
            ...followDirection(level.level, followAnchorIndex),
          }))
          .sort((a, b) => a.distance - b.distance)
          .flatMap(({ level, stayingIndex, movingIndex, toMate }) => {
            const rows = level.connectedRows
            return rows
              ? [
                  {
                    level,
                    stayingView: self.views[stayingIndex]!,
                    movingView: self.views[movingIndex]!,
                    toMate,
                    // the lower row is the alignments' mate axis
                    mateAssembly: rows.v1.assemblyNames[0],
                  },
                ]
              : []
          })
      },

      /**
       * #getter
       * Every synteny display's data-quality warnings (e.g. a reversed assembly
       * row order), grouped under the track that raised each: what the
       * header's warning button counts and its dialog reports.
       */
      get trackWarnings() {
        return collectTrackWarnings(this.allSyntenyDisplays)
      },

      /**
       * #method
       * The level that owns a given track list, by id. The track-selector and
       * add-track widgets target a level through here, since this view holds
       * one track list per band rather than a single list for the view.
       */
      trackContainerFor(id: string): TrackContainer | undefined {
        return self.levels.find(level => level.id === id)
      },
      /**
       * #getter
       * Every band's track list, for a reader walking the session for displays.
       */
      get trackContainers(): TrackContainer[] {
        return [...self.levels]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Every track in the view, across its bands.
       */
      get ownTracks() {
        return self.trackContainers.flatMap(c => c.tracks)
      },
      /**
       * #getter
       */
      get ownViews() {
        return [...self.views]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the launch state that still has something to apply — the gate the
       * loading and import-form paths below read.
       */
      get pendingLaunch() {
        return pendingLaunch(self.launch)
      },
      /**
       * #getter
       */
      get hasSomethingToShow() {
        return self.views.length > 0 || !!this.pendingLaunch
      },
      /**
       * #getter
       * A launch that has not finished applying: the rows can exist, and be
       * initialized, while the synteny tracks are still several awaits away.
       * The levels' `settled` gate reads it.
       */
      get initPending() {
        return !!this.pendingLaunch
      },
      /**
       * #getter
       * Opts each row's scalebar into captioning its refName labels with the
       * assembly name ("hg38" ahead of "chr1"). Read duck-typed by the child
       * LinearGenomeView.
       */
      get showAssemblyNameInSubviewScalebar() {
        return true
      },
      /**
       * #method
       * Every synteny track across every level, in order.
       */
      syntenyTracks(): ComparativeTrackModel[] {
        return self.levels.flatMap((l): ComparativeTrackModel[] => l.tracks)
      },
      /**
       * #getter
       * Whether any synteny display could show CIGAR detail, which gates the
       * CIGAR setting. True while no display has fetched yet, and false with no
       * synteny tracks.
       */
      get hasCigarData() {
        return self.allSyntenyDisplays.some(displayCanShowCigar)
      },
      /**
       * #getter
       * Union across loaded displays of the CIGAR indel ops drawn on screen,
       * which the legend lists chips for.
       */
      get presentCigarKinds(): CigarOpMask {
        return self.allSyntenyDisplays.reduce(
          (mask, d) => mask | d.presentCigarKinds,
          0,
        )
      },
      /**
       * #getter
       * The width 'auto' compares against its thresholds: the narrowest capped
       * mean block width of any loaded display with at least
       * `FADE_AUTO_MIN_FEATURES` blocks, or `Infinity` with none. A display
       * whose short alignments are hidden has no tangle left to fade, and the
       * thin ribbons it still draws are the rearrangements to see.
       */
      get autoFadeWidthPx(): number {
        return autoFadeWidthOf(
          self.allSyntenyDisplays
            .filter(d => !d.untangled)
            .map(d => ({
              count: d.numFeats,
              meanPx: d.cappedMeanAlignmentPx,
            })),
        )
      },
      /**
       * #getter
       * The alignments hidden as too short to see, and of how many, over
       * every band
       */
      get shortAlignments() {
        const floors = self.allSyntenyDisplays.map(d => d.shortFloor)
        return {
          hidden: floors.reduce((n, f) => n + f.hidden, 0),
          total: floors.reduce((n, f) => n + f.total, 0),
        }
      },
      /**
       * #getter
       * The assembly the 'reference' color field keys on: the one bordering the
       * most synteny levels, ties to the topmost. In a stacked ref-vs-A /
       * ref-vs-B layout that is the shared reference, so a region keeps its
       * color across levels.
       */
      get anchorAssemblyName() {
        // positional: a row that doesn't know its assembly yet contributes no
        // adjacency
        const asms = self.views.map(v => v.assemblyNames[0])
        const counts = new Map<string, number>()
        for (const [i, a] of asms.entries()) {
          const b = asms[i + 1]
          if (a !== undefined && b !== undefined) {
            counts.set(a, (counts.get(a) ?? 0) + 1)
            counts.set(b, (counts.get(b) ?? 0) + 1)
          }
        }
        let best: string | undefined
        let bestCount = -1
        for (const a of asms) {
          // -1 keeps an assembly-less row from winning
          const c = a === undefined ? -1 : (counts.get(a) ?? 0)
          if (c > bestCount) {
            bestCount = c
            best = a
          }
        }
        return best
      },
      /**
       * #method
       * Each loaded display's observed attribute spans, which the mixin unions
       * into the domain the legend labels its ramp with. An off-screen mark wears
       * a category's color but no ramp's, so the marks add labels alone.
       */
      loadedAttributeRanges(): Record<string, AttributeRange>[] {
        return self.allSyntenyDisplays.flatMap(({ featureData }) =>
          featureData
            ? [
                featureData.attributeRanges,
                ...(self.offscreenDrawn
                  ? [
                      featureData.offscreenMates,
                      featureData.targetOffscreenMates,
                    ].map(mates => categoryRanges(mates.attributeRanges))
                  : []),
              ]
            : [],
        )
      },

      /**
       * #method
       * Only the indel ops drawn on screen get a chip.
       */
      legendCigarOps(): CigarOpMask {
        return this.presentCigarKinds
      },
      /**
       * #method
       * A stack of two or more levels shares an anchor assembly.
       */
      offersReferenceColor(): boolean {
        return self.levels.length > 1
      },
      /**
       * #method
       * Both rows of a pair. In a stack only the anchor assembly, since a
       * name on any other row is colored on one level and not the next.
       */
      pickableGenomes(): PickableGenome[] {
        const { assemblyManager } = getSession(self)
        return self.levels.length === 0 || this.syntenyTracks().length === 0
          ? []
          : (['query', 'target', 'reference'] as const).flatMap(field => {
              const rows = self.views.filter(
                (_, i) => this.pickFieldOf(i) === field,
              )
              const assembly = rows[0]?.assemblyNames[0]
              return assembly === undefined
                ? []
                : [
                    {
                      field,
                      genome: rows[0]!.assemblyDisplayNames[0]!,
                      refNames: [
                        ...new Set(
                          rows.flatMap(row =>
                            row.displayedRegions.map(r => r.refName),
                          ),
                        ),
                      ],
                      namePosition:
                        assemblyManager.get(assembly)?.getRefNamePosition,
                    },
                  ]
            })
      },
      /**
       * #method
       * The field that colors every level by this row's sequences, undefined
       * where none does
       */
      pickFieldOf(row: number): NameField | undefined {
        return self.views.length === 2
          ? row === 0
            ? 'query'
            : 'target'
          : self.views[row]?.assemblyNames[0] === this.anchorAssemblyName
            ? 'reference'
            : undefined
      },
      /**
       * #method
       * Read duck-typed by the child LinearGenomeView: the row a chromosome's
       * name adds to its menu here
       */
      subviewRefNameMenuItems(view: { id: string }, refName: string) {
        const field = this.pickFieldOf(
          self.views.findIndex(v => v.id === view.id),
        )
        return field === undefined || this.syntenyTracks().length === 0
          ? []
          : [pickOutMenuItem(self, field, refName)]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * Whether to show a loading indicator instead of the import form or view
       */
      get showLoading() {
        return (
          self.awaitingAutoDiagonalize ||
          (self.hasSomethingToShow &&
            !self.stackError &&
            !self.views.some(v => v.initialized))
        )
      },
      /**
       * #getter
       * The assembly whose load the spinner is waiting on. `init` names them
       * before the rows are built, so it is the source until then.
       */
      get loadingAssembly() {
        const { assemblyManager } = getSession(self)
        return assemblyManager.loadingAssembly(
          self.views.length > 0
            ? self.views.flatMap(v => v.assemblyNames)
            : (self.pendingLaunch?.views?.map(v => v.assembly) ?? []),
        )
      },
      /**
       * #getter
       * The loading screen's text while `showLoading`, taken from the
       * assembly being waited on; undefined otherwise.
       */
      get loading() {
        return viewLoading(this.showLoading, () => this.loadingAssembly)
      },
      /**
       * #getter
       * Whether to show the import form: nothing to show, or a failure that
       * leaves the stack nothing to show (`stackError`), which the form reports
       * in a banner.
       */
      get showImportForm() {
        return !self.hasSomethingToShow || !!self.stackError
      },
      /**
       * #getter
       * The view's lifecycle as one value — ready, error, loading or noRegions
       * — for a host that draws its own chrome. Same shape and precedence as
       * the linear view's.
       */
      get status(): ViewStatus {
        return computeViewStatus({
          error: self.stackError,
          hasSomethingToShow: self.hasSomethingToShow,
          loading: () => this.loading,
        })
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Merge into `followReport`. Declared ahead of afterAttach, which
       * installs the follow that calls it.
       */
      setFollowReport(report: Partial<FollowReport>) {
        self.followReport = { ...self.followReport, ...report }
      },
      /**
       * #action
       */
      setFollowSynteny(flag: boolean) {
        self.setNavigation({ follow: flag })
      },
      /**
       * #action
       */
      setFollowAnchorIndex(idx: number) {
        self.setNavigation({ anchor: idx })
      },
      /**
       * #action
       * Release the clicked ribbon in every band before a band sets a new one:
       * the drawer shows one feature, so one ribbon is outlined
       */
      clearClickedFeatures() {
        for (const display of self.allSyntenyDisplays) {
          display.setClickedInstance(-1)
        }
      },
      /**
       * #action
       * A press or key inside a row, a wheel it zooms or pans on, or a pick
       * from that row's menu: while following, the row the reader is driving
       * leads. A script that navigates a row sets the anchor itself with
       * `setFollowAnchorIndex`.
       */
      rowTouched(idx: number) {
        if (self.followSynteny) {
          self.setNavigation({ anchor: idx })
        }
      },
      /**
       * #action
       */
      takeOutRows() {
        for (const row of [...self.views]) {
          takeOut(row)
        }
      },
      /**
       * #action
       * Remove every synteny band, each destroyed once nothing reads it.
       */
      takeOutLevels() {
        for (const level of [...self.levels]) {
          takeOut(level)
        }
      },
      /**
       * #action
       * Keep exactly one synteny level per gap between adjacent views, growing
       * or shrinking from the end, and both anchors inside the stack.
       */
      reconcileLevels() {
        while (self.levels.length < self.views.length - 1) {
          self.levels.push(
            cast({
              // matches its neighbour rather than the type's 100px default
              height: self.levels.at(-1)?.height,
            }),
          )
        }
        while (self.levels.length > Math.max(self.views.length - 1, 0)) {
          takeOut(self.levels.at(-1)!)
        }
        // Both anchors address a row, and every path that changes the views
        // array comes through here. A spec attaches with no views yet, so an
        // empty stack leaves them alone.
        if (self.views.length > 0) {
          const lastRow = self.views.length - 1
          self.setNavigation({
            anchor: clamp(self.followAnchorIndex, 0, lastRow),
          })
          self.diagonalizeAnchorRow = clamp(
            self.diagonalizeAnchorRow,
            0,
            lastRow,
          )
        }
      },
    }))
    .actions(self => ({
      // releases session assemblies made for this view, e.g. read vs ref.
      // Both hooks: `removeView` detaches before it destroys.
      beforeDetach() {
        releaseTemporaryAssemblies(self)
      },
      beforeDestroy() {
        releaseTemporaryAssemblies(self)
      },

      /**
       * #action
       */
      setWidth(newWidth: number) {
        self.width = newWidth
      },

      /**
       * #action
       */
      setError(e: unknown) {
        self.volatileError = e
      },

      /**
       * #action
       */
      setViews(views: SnapshotIn<LinearGenomeViewModel>[]) {
        self.takeOutRows()
        self.views = cast(views)
        self.takeOutLevels()
        self.reconcileLevels()
        // a rebuild supersedes whatever failed last time
        self.volatileError = undefined
      },

      /**
       * #action
       * Push a new genome row. The new trailing level starts with no synteny
       * tracks.
       */
      addView(view: SnapshotIn<LinearGenomeViewModel>) {
        const followPick = pickFollower(self)
        self.views.push(view)
        self.reconcileLevels()
        // the anchor can change only once the row knows its genome, which for one
        // launched by name is when the assembly loads
        addDisposer(
          self,
          when(
            () => self.views.every(v => v.assemblyNames[0] !== undefined),
            followPick,
          ),
        )
      },

      /**
       * #action
       * Drop one genome row and the bands beside it. An interior row leaves
       * one new band between the rows it separated, drawn by a track that
       * connects them where the session has one — a track the removed bands
       * were already showing first, which is what an all-vs-all file gives.
       */
      removeRow(idx: number) {
        const row = self.views[idx]
        if (!row) {
          return
        }
        const followPick = pickFollower(self)
        const interior = idx > 0 && idx < self.views.length - 1
        const firstBand = Math.max(idx - 1, 0)
        const removedBands = self.levels.slice(
          firstBand,
          firstBand + (interior ? 2 : 1),
        )
        const shown = new Set(
          removedBands.flatMap(band =>
            band.tracks.map(t => t.configuration.trackId),
          ),
        )
        const height = removedBands[0]?.height
        takeOut(row)
        for (const band of removedBands) {
          takeOut(band)
        }
        if (interior) {
          self.levels.splice(firstBand, 0, cast({ height }))
        }
        if (idx < self.followAnchorIndex) {
          self.setNavigation({ anchor: self.followAnchorIndex - 1 })
        }
        if (idx < self.diagonalizeAnchorRow) {
          self.diagonalizeAnchorRow -= 1
        }
        self.reconcileLevels()
        followPick()
        if (interior) {
          const session = getSession(self)
          const connecting = getSyntenyTracks(
            allSessionTracks(session),
            [firstBand, firstBand + 1].map(
              i => self.views[i]!.assemblyNames[0] ?? '',
            ),
            session.assemblyManager,
          ).map(t => t.trackId)
          const trackId = connecting.find(id => shown.has(id)) ?? connecting[0]
          if (trackId) {
            const band = self.levels[firstBand]!
            band.launchTrack(trackId).catch((e: unknown) => {
              // a band taken out meanwhile has no session to launch in
              if (isInSession(band)) {
                session.notifyError(`${e}`, e)
              }
            })
          }
        }
      },

      /**
       * #action
       * Flip the stack top to bottom. Every band keeps the pair of rows it
       * draws between, so its tracks stay with it.
       */
      reverseRows() {
        const followPick = pickFollower(self)
        const lastRow = self.views.length - 1
        self.views.replace([...self.views].reverse())
        self.levels.replace([...self.levels].reverse())
        self.setNavigation({ anchor: lastRow - self.followAnchorIndex })
        self.diagonalizeAnchorRow = lastRow - self.diagonalizeAnchorRow
        followPick()
      },

      /**
       * #action
       */
      setScrollZoom(arg: boolean) {
        getSession(self).setScrollZoom(arg)
      },
      /**
       * #action
       */
      activateTrackSelector(level: number) {
        const session = getSession(self)
        if (isSessionModelWithWidgets(session)) {
          const selector = session.openWidget(
            'HierarchicalTrackSelectorWidget',
            'hierarchicalTrackSelector',
            {
              view: self.id,
              trackContainerId: self.levels[level]?.id,
            },
          )
          return selector
        }
        throw new Error('session does not support widgets')
      },

      /**
       * #action
       */
      toggleTrack(trackId: string, level = 0) {
        return self.levels[level]?.toggleTrack(trackId)
      },

      /**
       * #action
       * No-op for a level that doesn't exist, matching toggleTrack.
       */
      showTrack(
        trackId: string,
        level = 0,
        // annotated: a bare `{}` accepts a number, and `level` sits beside it
        initialSnapshot: object = {},
        displayInitialSnapshot: DisplayInitialSnapshot = {},
        inlineConf?: Record<string, unknown>,
      ) {
        return self.levels[level]?.showTrack(
          trackId,
          initialSnapshot,
          displayInitialSnapshot,
          inlineConf,
        )
      },
      /**
       * #action
       * showTrack for a track whose display state model may be lazily
       * loaded: loads it, then shows, on band `level`. Throws on the
       * positional form; a level the stack does not have is refused with an
       * error notification.
       */
      async launchTrack(
        trackId: string,
        options: LaunchTrackOptions & { level?: number } = {},
        ...extra: never[]
      ) {
        const keys = ['level', ...launchTrackOptionKeys]
        assertLaunchTrackForm(options, extra, keys)
        const { level = 0, ...bandOptions } = options
        const band = Number.isInteger(level) ? self.levels[level] : undefined
        if (band) {
          return band.launchTrack(trackId, bandOptions)
        } else {
          getSession(self).notifyError(
            `A LinearSyntenyView's launchTrack takes (trackId, { ${keys.join(', ')} }), level the index of one of its ${self.levels.length} bands, not ${JSON.stringify(level)}`,
          )
          return undefined
        }
      },

      /**
       * #action
       * Hides the track on band `level`, 0 by default, written as
       * `launchTrack` takes it or as a bare number, and answers whether that
       * band had it. A level the stack does not have, or another key, is
       * refused with an error notification.
       */
      hideTrack(trackId: string, band: number | { level?: number } = {}) {
        const { level = 0, ...stray } =
          typeof band === 'number' ? { level: band } : band
        const held =
          Number.isInteger(level) && Object.keys(stray).length === 0
            ? self.levels[level]
            : undefined
        if (held) {
          return held.hideTrack(trackId)
        } else {
          getSession(self).notifyError(
            `A LinearSyntenyView's hideTrack takes (trackId, { level }), level the index of one of its ${self.levels.length} bands, not ${JSON.stringify(band)}`,
          )
          return false
        }
      },
      /**
       * #action
       * A band's drag, over `bandGestureRows`. The rows' scrolls nest under
       * this action, so none of them reads as a gesture that would take the
       * anchor.
       */
      panStack(dx: number) {
        for (const row of self.bandGestureRows) {
          row.horizontalScroll(dx)
        }
      },
      /**
       * #action
       * Every row onto the coarsest row's bp/px, each keeping its centre, so
       * every row still shows at least what it did. `coord.ratio` latches,
       * which raises the rows' zoom-out limit to the shared fit: after Show
       * whole genome this draws the genomes to scale, and a row then zooms out
       * no further than that scale until Show whole genome releases it.
       */
      squareView() {
        const live = self.views.filter(v => v.initialized)
        this.setRatio(1)
        this.zoomEveryRowTo(Math.max(...live.map(v => v.bpPerPx)))
        for (const view of live) {
          // a discrete jump, so the coarse blocks flush rather than waiting out
          // their throttle
          view.settleCoarseBlocks()
        }
      },
      /**
       * #action
       */
      zoomEveryRowTo(bpPerPx: number) {
        for (const view of self.views) {
          if (view.initialized) {
            view.zoomTo(bpPerPx)
          }
        }
      },
      /**
       * #action
       * Every row onto its whole assembly, either all on one bp/px — the
       * coarsest row's fit, so the largest genome fills its pane and the others
       * draw shorter in proportion — or each fit to its pane. `coord.ratio`
       * latches, so the shared scale holds across later zooms.
       * A row keeps the chromosome order and flips it shows, so this does not
       * undo a Re-order chromosomes; a row narrowed to one contig takes the
       * assembly's order back (`wholeGenomeInShownOrder`). The row's own Show
       * whole genome is the reset to assembly order.
       */
      showAllRegionsAcrossRows(sameScale: boolean) {
        const { assemblyManager } = getSession(self)
        this.setRatio(sameScale ? 1 : undefined)
        for (const view of self.views) {
          const [assemblyName] = view.assemblyNames
          const whole = assemblyName
            ? assemblyManager.get(assemblyName)?.wholeGenomeRegions
            : undefined
          if (whole?.length) {
            view.setDisplayedRegions(
              wholeGenomeInShownOrder(whole, view.displayedRegions),
            )
          } else {
            view.showAllRegionsInAssembly()
          }
        }
        // second pass: a row's fit moves with its regions, so the ceiling
        // settles only once every row has been reset
        for (const view of self.views) {
          view.showAllRegions()
        }
      },
      /**
       * #action
       * Adds the unplaced scaffolds of every row showing its whole genome, or
       * takes every row's away. A row zoomed in keeps its place, and one zoomed out
       * stays so. No setting is kept: the regions the rows show are the answer.
       */
      setUnplacedScaffoldsShown(show: boolean) {
        // read before any row changes, since a shared scale is every row's
        const zoomedOut = self.views.filter(
          view => view.bpPerPx >= view.maxBpPerPx * 0.999,
        )
        for (const [i, row] of self.scaffoldRows.entries()) {
          const regions = withUnplacedScaffolds(row, show)
          if (regions) {
            const before = row.shown
            self.views[i]!.editDisplayedRegions({
              regions,
              newIndexOf: index => regions.indexOf(before[index]!),
            })
          }
        }
        for (const view of zoomedOut) {
          view.showAllRegions()
        }
      },
      /**
       * #action
       */
      setRatio(ratio: 1 | undefined) {
        self.coord = cast(ratio === undefined ? {} : { ratio })
      },
      /**
       * #action
       */
      setDiagonalizeAnchorRow(row: number) {
        self.diagonalizeAnchorRow = clamp(
          row,
          0,
          Math.max(self.views.length - 1, 0),
        )
      },
      /**
       * #action
       * Latch `coord.ratio` and zoom every row onto the shared scale, keeping
       * each row's regions and centre.
       */
      applySharedScale() {
        this.setRatio(1)
        for (const view of self.views) {
          if (view.initialized) {
            view.zoomTo(view.maxBpPerPx)
          }
        }
      },
      /**
       * #action
       * Back to the import form. Drops `launch` too, which `hasSomethingToShow`
       * keys off while there are no rows.
       */
      clearView() {
        self.takeOutRows()
        self.takeOutLevels()
        self.clearPickedOut()
        self.dropParkedPick()
        self.volatileError = undefined
        self.launch = undefined
        self.cancelAutoDiagonalize()
      },
      /**
       * #action
       */
      compactAllViews() {
        for (const view of self.views) {
          view.setScalebarOnly(true)
        }
      },
      /**
       * #action
       */
      expandAllViews() {
        for (const view of self.views) {
          view.setScalebarOnly(false)
        }
      },
      /**
       * #action
       * Resize every synteny band at once by `scaleBandHeights`, choosing the
       * total so the bar under band `levelIdx` moves by `distance`: the bands
       * down to it take exactly that, and the rest keep their proportion to
       * them. `from` is the heights to scale; a drag passes the ones it started
       * with, so whole-pixel rounding does not compound frame by frame.
       * Returns how far that bar can go, which is `distance` unless the floor
       * stopped it.
       */
      resizeAllLevelHeights(
        distance: number,
        levelIdx = self.levels.length - 1,
        from: number[] = self.levels.map(l => l.height),
      ) {
        const upTo = levelIdx + 1
        const room = from.map(h => h - Math.min(h, MIN_BAND_HEIGHT))
        const above = sum(room.slice(0, upTo))
        const reachable = Math.max(distance, -above)
        const next =
          above > 0
            ? scaleBandHeights(from, (reachable * sum(room)) / above)
            : [
                ...scaleBandHeights(from.slice(0, upTo), reachable),
                ...from.slice(upTo),
              ]
        for (const [i, level] of self.levels.entries()) {
          level.setHeight(next[i]!)
        }
        return reachable
      },
      /**
       * #action
       */
      autoScaleLevelHeights() {
        const numLevels = self.levels.length
        if (numLevels > 0) {
          const targetHeight = levelHeightForCount(numLevels)
          for (const level of self.levels) {
            level.setHeight(targetHeight)
          }
        }
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Append an assembly to the bottom of the stack, optionally showing a
       * synteny track on the new level. Returns `launchTrack`'s promise rather
       * than awaiting it, so the action stays synchronous.
       */
      appendRow({
        assembly,
        loc,
        syntenyTrackId,
      }: {
        assembly: string
        loc?: string
        syntenyTrackId?: string
      }) {
        const level = self.views.length - 1
        self.addView({
          type: 'LinearGenomeView',
          header: { show: false },
          assembly,
          loc,
        })
        return syntenyTrackId
          ? self.launchTrack(syntenyTrackId, { level })
          : undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setInterpolate(interpolate: RibbonInterpolation) {
        self.mark = cast({ ...getSnapshot(self.mark), interpolate })
      },
      /**
       * #action
       */
      setCigarMode(arg: CigarMode) {
        self.indels = cast(indelsOfDrawing(arg))
      },
      /**
       * #action
       */
      setAxisGrid(grid: boolean) {
        self.axis = cast({ ...getSnapshot(self.axis), grid })
      },
      /**
       * #action
       */
      setOffscreenDrawn(drawn: boolean) {
        self.offscreen = cast({ ...getSnapshot(self.offscreen), show: drawn })
      },
      /**
       * #action
       */
      setOverdrawPx(arg: number) {
        self.overdrawPx = arg
      },
      /**
       * #action
       * Every row back to its whole assembly, fit to the row's width, which
       * also clears `coord.ratio`.
       */
      showAllRegions() {
        self.showAllRegionsAcrossRows(false)
      },
      /**
       * #action
       */
      setLaunch(launch?: LaunchInput<LinearSyntenyViewCommands>) {
        self.launch = launch
      },
    }))
    .actions(self => ({
      /**
       * #action
       * renders the view to SVG markup, which it returns; saves it through
       * FileSaver unless `save: false`. A `pageWidth` lays every row out to
       * fill a figure that wide, and puts the on-screen width back after. One
       * export runs at a time.
       */
      // Promise<string> is stated: renderToSvg is typed against this very
      // model, so an inferred return makes the type reference itself (TS2456)
      async exportSvg(opts: ExportSvgOptions = {}): Promise<string> {
        const model = self as LinearSyntenyViewModel
        return exportLaidOut(
          syntenyPageSubject(model),
          opts,
          stackLayout(model),
          laidOut =>
            exportViewSvg(
              model,
              laidOut,
              () => import('./svgcomponents/SVGLinearSyntenyView.tsx'),
            ),
        )
      },
      /**
       * #action
       * a circular view of this view's two genomes with its synteny tracks
       * as ribbons, the second genome reordered to follow the first, and this
       * view's color and length filter
       */
      openInCircularSyntenyView() {
        const assembly = [
          ...new Set(
            self.views.flatMap(view => view.assemblyNames.slice(0, 1)),
          ),
        ]
        // a track in two bands goes along once
        const tracks = new Map(
          self.levels.flatMap(level =>
            level.tracks.map(
              track =>
                [track.configuration.trackId, carriedTrack(track)] as const,
            ),
          ),
        )
        void getSession(self).launchView('CircularView', {
          assembly,
          tracks: [...tracks.values()],
          autoDiagonalize: assembly.length === 2,
          ...carriedSyntenySettings(self),
          ...(self.declutter ? {} : { render: { declutter: false } }),
        })
      },
    }))
    .views(self => {
      const exportSvgMenuItem = {
        label: 'Export image...',
        icon: PhotoCameraIcon,
        onClick: () => {
          getDialogHost(self).queueDialog(handleClose => [
            ExportSvgDialog,
            {
              model: self,
              handleClose,
              figureLayout: {
                pageLayout: (opts: ExportSvgOptions) =>
                  pageLayout(
                    syntenyPageSubject(self as LinearSyntenyViewModel),
                    opts,
                  ),
              },
            },
          ])
        },
      }
      const circularMenuItems = () =>
        self.views.length === 2 &&
        !self.levels.some(level =>
          level.tracks.some(track =>
            namesTemporaryAssembly(getSession(self), track.configuration),
          ),
        ) &&
        pluginManager.viewTypes.has('CircularView')
          ? [
              {
                label: 'Open in circular synteny view',
                icon: DataUsageIcon,
                onClick: () => {
                  self.openInCircularSyntenyView()
                },
              },
            ]
          : []
      const returnToImportFormMenuItem = {
        label: 'Return to import form',
        icon: FolderOpenIcon,
        onClick: () => {
          getDialogHost(self).queueDialog(handleClose => [
            ReturnToImportFormDialog,
            {
              model: self,
              handleClose,
            },
          ])
        },
      }
      return {
        /**
         * #method
         * The header's ⋮ menu, what acts on the picture now: the zoom actions,
         * Re-order chromosomes, and what varies with the stack under "Rows".
         * Every setting is in `SyntenySettingsMenu`, and what acts on the view
         * as a whole is in `menuItems`.
         */
        headerMenuItems(): MenuItem[] {
          return [
            ...navigationMenuItems(self),
            reorderChromosomesMenuItem(() => {
              getDialogHost(self).queueDialog(handleClose => [
                ReorderChromosomesDialog,
                {
                  handleClose,
                  model: self as LinearSyntenyViewModel,
                },
              ])
            }),
            {
              label: 'Rows',
              icon: ViewStreamIcon,
              subMenu: [
                // nothing to append to while the import form is up
                ...(self.showImportForm
                  ? []
                  : [
                      {
                        label: 'Add assembly row...',
                        icon: AddIcon,
                        onClick: () => {
                          getDialogHost(self).queueDialog(handleClose => [
                            AddRowDialog,
                            {
                              handleClose,
                              model: self as LinearSyntenyViewModel,
                            },
                          ])
                        },
                      },
                    ]),
                ...removeRowMenuItems(self),
                {
                  label: 'Reverse row order',
                  icon: SwapVertIcon,
                  onClick: () => {
                    self.reverseRows()
                  },
                },
                ...autoScaleMenuItems(self),
                ...compactViewsMenuItems(self),
              ],
            },
            ...(self.hiddenFeatureCount > 0
              ? [
                  {
                    label: `Show all hidden features (${self.hiddenFeatureCount})`,
                    icon: VisibilityIcon,
                    onClick: () => {
                      for (const display of self.allSyntenyDisplays) {
                        display.showAllHidden()
                      }
                    },
                  },
                ]
              : []),
          ]
        },
        /**
         * #method
         * The title bar's view menu: each synteny track's menu under "Tracks",
         * then what acts on the view as a whole.
         */
        menuItems(): MenuItem[] {
          return self.showImportForm
            ? []
            : [
                ...syntenyTracksMenuItems(self),
                exportSvgMenuItem,
                ...circularMenuItems(),
                returnToImportFormMenuItem,
              ]
        },
        /**
         * #method
         */
        rubberBandMenuItems(): MenuItem[] {
          // captured here rather than read inside onClick: the menu's onClose
          // runs first and releases the selection, so a live read sees undefined
          // and the zoom silently no-ops
          const selection = self.views.map(view => ({
            view,
            leftOffset: view.leftOffset,
            rightOffset: view.rightOffset,
          }))
          return [
            {
              label: 'Zoom to region(s)',
              onClick: () => {
                // one stack zoom, so the follow sees every row's move at once
                transaction(() => {
                  for (const { view, leftOffset, rightOffset } of selection) {
                    if (leftOffset && rightOffset) {
                      view.moveTo(leftOffset, rightOffset)
                    }
                  }
                })
              },
            },
            ...multiLevelRowMenuItems(self.views),
          ]
        },
        /**
         * #method
         * What a bare click on the shared rubberband strip offers: one row per
         * genome row, each holding that row's click menu at the base it
         * paints under `px`. A pixel rather than an offset, since each row maps
         * it through that row's `pxToBp`.
         */
        rubberbandClickMenuItemsAtPx(px: number): MenuItem[] {
          return multiLevelRowClickMenuItems(self.views, px)
        },
      }
    })
    .actions(self => ({
      afterAttach() {
        // a hand-authored session typically writes `views` and no `levels`
        self.reconcileLevels()
        installSyntenyFollow(self)
        namedAutorun(
          self,
          function comparativeViewWidthAutorun() {
            if (self.width) {
              for (const view of self.views) {
                view.setWidth(self.width)
              }
            }
          },
          { name: 'ComparativeViewWidth' },
        )
        // Rows pull the ceiling, but `bpPerPx` is clamped only where it is
        // written, so a ceiling that drops strands them above it. Gated on
        // `coord.ratio` too: unset answers without reading a row, and a
        // restored row saved past its own fit should stay there.
        namedAutorun(
          self,
          function comparativeViewSameScaleAutorun() {
            if (self.ratio === 1 && self.sharedFit.answered) {
              for (const view of self.views) {
                if (view.initialized) {
                  view.clampZoomToCeiling()
                }
              }
            }
          },
          { name: 'ComparativeViewSameScale' },
        )
        doAfterAttach(self as LinearSyntenyViewModel)
      },
    }))

  return withLaunchInput(model, linearSyntenyLaunchKeys, {
    registry: pluginManager,
    materialized: snap => !!snap.views?.length,
  })
    .preProcessSnapshot(liftLegacySyntenyView)
    .postProcessSnapshot(snap => {
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (!snap) {
        return snap
      }
      // redundant once the rows exist; until then it is the only thing a
      // reload can rebuild the view from
      if (snap.views.length) {
        const { launch, ...rest } = snap
        return rest as typeof snap
      }
      return snap
    })
}
export type LinearSyntenyViewStateModel = ReturnType<typeof stateModelFactory>

declare module '@jbrowse/core/PluginManager' {
  interface ViewTypeRegistry {
    LinearSyntenyView: LinearSyntenyViewStateModel
  }
}
export type LinearSyntenyViewModel = Instance<LinearSyntenyViewStateModel>
