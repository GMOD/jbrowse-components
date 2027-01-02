import { lazy } from 'react'

import { readConfObject, setConf } from '@jbrowse/core/configuration'
import { viewPartConfigSchema } from '@jbrowse/core/configuration/viewPartConfigSchema'
import { BaseViewModel } from '@jbrowse/core/pluggableElementTypes/models'
import { exportViewSvg } from '@jbrowse/core/svg/exportViewSvg'
import { TrackSelector as TrackSelectorIcon } from '@jbrowse/core/ui/Icons'
import { legendSpecOf } from '@jbrowse/core/ui/colorScale'
import { showLegendCheckboxItem } from '@jbrowse/core/ui/menuItems'
import {
  assembleLocString,
  clamp,
  coarseStripHTML,
  getDialogHost,
  getSession,
  isSessionModelWithWidgets,
  polarToCartesian,
  sum,
} from '@jbrowse/core/util'
import { joinStep } from '@jbrowse/core/util/TimeTraveller'
import { wholeBaseDisplayedRegions } from '@jbrowse/core/util/blockTypes'
import { installInitAutorun } from '@jbrowse/core/util/installInitAutorun'
import {
  getConfAssemblyNamesOrNone,
  getTrackName,
  hideTrackGeneric,
  isSameAssemblyName,
  launchToggleTrackGeneric,
  launchTrackGeneric,
  showTrackGeneric,
  toggleTrackGeneric,
} from '@jbrowse/core/util/tracks'
import { isSessionWithMultipleViews } from '@jbrowse/core/util/types'
import {
  assemblyErrorMessage,
  computeViewStatus,
  viewLoading,
} from '@jbrowse/core/util/viewStatus'
import {
  pendingLaunch,
  withLaunchInput,
} from '@jbrowse/core/util/withLaunchInput'
import { isNamedFeatureHost } from '@jbrowse/display-kit/floatingLabelHost'
import { hiddenLegendConfigSchema } from '@jbrowse/display-kit/hiddenLegendConfigSchema'
import {
  cast,
  destroy,
  isAlive,
  isStateTreeNode,
  types,
} from '@jbrowse/mobx-state-tree'
import { namedAutorun } from '@jbrowse/render-core/namedReactions'
import {
  DiagonalizeProgressMixin,
  SyntenyColorsMixin,
  SyntenyFadeMixin,
  WIDTH_FADE_FLOOR,
  autoFadeWidthOf,
  carriedSyntenySettings,
  carriedTrack,
  colorByMenuItems,
  colorByMenuTargetFor,
  pickOutMenuItem,
  filterMenuItem,
  identityFadeMenuItem,
  installAutoFadeLatch,
  isSyntenyTrack,
  liftSyntenyViewSettings,
  opacityMenuItem,
  reorderChromosomesMenuItem,
  trackSubMenuItem,
  ImportFormSyntenyMixin,
  collectTrackWarnings,
  withDiagonalizeProgress,
} from '@jbrowse/synteny-core'
import CalendarViewDayIcon from '@mui/icons-material/CalendarViewDay'
import CenterFocusStrongIcon from '@mui/icons-material/CenterFocusStrong'
import DataUsageIcon from '@mui/icons-material/DataUsage'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'
import PaletteIcon from '@mui/icons-material/Palette'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'

import { ChordPass } from '../chords/chordPass.ts'
import { partnerShares } from '../chords/partnerShares.ts'
import { samePointerTarget } from '../chords/shapes.ts'
import { calloutGutterPx, calloutSidePx } from '../rings/ringCallouts.ts'
import { RingHost } from '../rings/ringHost.ts'
import { turnAt } from '../rings/warpRing.ts'
import { applyInit, launchAssemblyNames } from './applyInit.ts'
import { circularKey, circularLegendSpec } from './circularLegend.ts'
import {
  elideRegions,
  elisionMask,
  fitLayout,
  labelPaddingAt,
  maxBpPerPxFor,
  ringAt,
} from './fitLayout.ts'
import { circularLaunchKeys } from './launchKeys.ts'
import { buttonTurn, zoomAnchor, zoomedPoint } from './navigation.ts'
import { middleOnScreen } from './onScreen.ts'
import { figureGutterPx, ideogramBand, sliceReachPx } from './rulerLabels.ts'
import { buildChordAxis, gapUnitsAfter, layoutSlices } from './slices.ts'

import type { PaintRun } from '../chords/ideogramPaint.ts'
import type { PartnerSpan } from '../chords/partnerShares.ts'
import type {
  ChordHit,
  ChordLayerDisplay,
  PointerTarget,
} from '../chords/shapes.ts'
import type { RingDisplay } from '../rings/ringHost.ts'
import type { RingFrame } from '../rings/ringMarks.ts'
import type { FitInput, FitLayout } from './fitLayout.ts'
import type { ChordAxis, PolarScale } from './slices.ts'
import type { CircularViewCommands } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { DisplayModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { ViewExportSvgOptions } from '@jbrowse/core/svg/exportViewSvg'
import type { MenuItem } from '@jbrowse/core/ui'
import type { LegendSection, LegendSpec } from '@jbrowse/core/ui/legendSpec'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { AlignmentData } from '@jbrowse/core/util/diagonalizeRegions'
import type { LaunchTrackOptions, TrackInit } from '@jbrowse/core/util/tracks'
import type { Region } from '@jbrowse/core/util/types'
import type { ViewStatus } from '@jbrowse/core/util/viewStatus'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { RegionHost } from '@jbrowse/display-kit/regionHost'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type {
  AttributeRange,
  CigarOpMask,
  ComparativeTrackModel,
  WarningSource,
  ShortFloor,
  PickableGenome,
} from '@jbrowse/synteny-core'

const twoPi = 2 * Math.PI

const DEFAULT_RIBBON_ALPHA = 0.45

function isRibbonDisplay<D extends { type: string }>(
  display: D,
): display is D & ChordSyntenyDisplaySelf {
  return display.type === 'ChordSyntenyDisplay'
}

const maximumRadiusPx = 5000
const controlsHeightPx = 32
// what a message a zoom has moved keeps clear beside it, and above and below its
// first line for each message stacked there
const MESSAGE_EDGE_PX = 16
const MESSAGE_ROW_PX = 48

const ExportSvgDialog = lazy(() => import('./components/ExportSvgDialog.tsx'))
const ReorderChromosomesDialog = lazy(
  () => import('./components/ReorderChromosomesDialog.tsx'),
)
const ReturnToImportFormDialog = lazy(
  () => import('@jbrowse/core/ui/ReturnToImportFormDialog'),
)

export type ExportSvgOptions = ViewExportSvgOptions

// A session saved before `zoomedBpPerPx` names its zoom `bpPerPx`, and means it
// only beside `autoFit: false`: it wrote a fitted circle's scale there too. A
// pan is of a zoomed circle, so without a zoom it drops
function liftZoom(snap: {
  bpPerPx?: number
  autoFit?: boolean
  zoomedBpPerPx?: number
  panX?: number
  panY?: number
}) {
  const { bpPerPx, autoFit, panX, panY, ...rest } = snap
  const zoomedBpPerPx =
    rest.zoomedBpPerPx ?? (autoFit === false ? bpPerPx : undefined)
  return zoomedBpPerPx === undefined
    ? rest
    : { ...rest, zoomedBpPerPx, panX, panY }
}

// A ribbon display as the view reads it, duck-typed since the display's model
// names this view's type
export interface ChordSyntenyDisplaySelf extends WarningSource {
  type: string
  loaded: boolean
  fetchInert: boolean
  displayError: unknown
  attributeRanges: Record<string, AttributeRange>
  alignmentsBetween: (
    referenceAssembly: string,
    currentAssembly: string,
  ) => AlignmentData[]
  ribbonLanes: { count: number }
  shortFloor: ShortFloor
  untangled: boolean
  cappedMeanSpanPx: number
  // the query genome, then the target's
  trackAssemblyNames: readonly string[]
  paintedAssemblyName: string | undefined
  ideogramPaint: ReadonlyMap<string, PaintRun[]>
  partnerSpans: (index: number) => PartnerSpan[]
}

/**
 * #stateModel CircularView
 * Lays one or more assemblies' chromosomes around a circle, and draws
 * structural variants as chords and synteny alignments as ribbons across it.
 *
 * #example
 * Hand-authored under `defaultSession.views`, with every setting written
 * directly on the view object. `assembly` names the genome, a `tracks` entry may
 * include display config inline, and `regions` lists the regions
 * to draw, which keeps an assembly's alt/unplaced contigs off the circle:
 * ```js
 * {
 *   type: 'CircularView',
 *   assembly: 'hg38',
 *   regions: ['chr1', 'chr2', 'chr3'],
 *   tracks: [{ trackId: 'my-sv-vcf', encoding: { color: { value: 'red' } } }],
 * }
 * ```
 * `assembly` also takes a list, for a synteny ribbon plot: each
 * assembly lays its contigs out in turn, so the first genome takes one arc of
 * the circle and the second the next, and a `SyntenyTrack` covering both draws
 * a ribbon per alignment between them. `regions` as `{ assembly, refNames }` records
 * restricts each genome separately, and `autoDiagonalize` reorders the second
 * to follow the first:
 * ```js
 * {
 *   type: 'CircularView',
 *   assembly: ['hg38', 'mm39'],
 *   regions: [{ assembly: 'hg38', refNames: ['chr1', 'chr2'] }],
 *   tracks: ['hg38_vs_mm39'],
 *   autoDiagonalize: true,
 * }
 * ```
 */
function stateModelFactory(pluginManager: PluginManager) {
  const minHeight = 40
  const minWidth = 100
  const defaultHeight = 400
  const windowChromePx = 150
  const defaultOffsetRadians = -Math.PI / 2
  const defaultBpPerPx = 200
  const defaultMinimumRadiusPx = 25
  const defaultSpacingPx = 10
  const defaultPaddingPx = 20
  // the height of the handle CircularView.tsx draws on the bottom edge
  const resizeHandlePx = 6
  const defaultMinVisibleWidth = 6
  function openingHeight(width: number) {
    const room =
      typeof window === 'undefined'
        ? defaultHeight
        : window.innerHeight - windowChromePx
    return Math.max(defaultHeight, Math.min(width, room))
  }
  const model = types
    .compose(
      'CircularView',
      BaseViewModel,
      DiagonalizeProgressMixin(),
      ImportFormSyntenyMixin(),
      SyntenyColorsMixin({
        defaultOpacity: DEFAULT_RIBBON_ALPHA,
        defaultColorField: 'query',
      }),
      SyntenyFadeMixin(),
      types.model({
        /**
         * #property
         */
        type: types.literal('CircularView') as unknown as string,
        /**
         * #property
         * the figure's rotation in radians, the linear view's offsetPx
         */
        offsetRadians: types.stripDefault(types.number, defaultOffsetRadians),
        /**
         * #property
         * the base-pairs per pixel a zoom left the circle at, capped by
         * `minimumRadiusPx`. Unset, the circle fits its box at every size;
         * Reset view and new regions unset it
         */
        zoomedBpPerPx: types.maybe(types.number),
        /**
         * #property
         * how far right of the view's middle the circle's centre sits, in px,
         * which a zoom moves and a fit puts back to 0
         */
        panX: types.stripDefault(types.number, 0),
        /**
         * #property
         * `panX` downward
         */
        panY: types.stripDefault(types.number, 0),
        /**
         * #property
         */
        tracks: types.array(
          pluginManager.pluggableMstType('track', 'stateModel'),
        ),

        /**
         * #property
         * the handle on the bottom edge, a [](/docs/config/viewpart) object:
         * `{ show: false }` suits an embed that sizes the view itself
         */
        resizeHandle: types.stripDefault(viewPartConfigSchema, {}),
        /**
         * #property
         * the track selector button in the controls strip, a
         * [](/docs/config/viewpart) object: `{ show: false }` suits an embed
         * that picks the tracks itself
         */
        trackSelectorButton: types.stripDefault(viewPartConfigSchema, {}),
        /**
         * #property
         * the form a view with nothing to show opens on, a
         * [](/docs/config/viewpart) object: `{ show: false }` never shows it,
         * even on an error, for an embed that picks the assembly itself (the
         * SV inspector)
         */
        importForm: types.stripDefault(viewPartConfigSchema, {}),
        /**
         * #property
         * the key naming each track's ring, chords or ribbons in the corner,
         * a [](/docs/config/hiddenlegend) object: `{ show: true }` draws it
         */
        legend: types.stripDefault(hiddenLegendConfigSchema, {}),

        /**
         * #property
         * the figure's height in px, which sizes the fitted circle; the strip
         * of controls above it is not counted. Left at its
         * default in a multi-view session, the view opens square to its width
         */
        height: types.stripDefault(types.number, defaultHeight),
        /**
         * #property
         * the regions the circle lays out, one arc each, in this order.
         * `regions` names the same thing by refName and is the
         * shorter form.
         */
        displayedRegions: types.stripDefault(
          types.snapshotProcessor(types.frozen<Region[]>(), {
            preProcessor: wholeBaseDisplayedRegions<Region>,
          }),
          [],
        ),
        /**
         * #property
         * the regions the circle drew before the reader hid some of them
         */
        regionsBeforeHiding: types.frozen<Region[] | undefined>(),
        /**
         * #property
         * how far out the circle may zoom, as the smallest radius it shrinks
         * to; it caps bpPerPx
         */
        minimumRadiusPx: types.stripDefault(
          types.number,
          defaultMinimumRadiusPx,
        ),
        /**
         * #property
         * the gap drawn between adjacent chromosome arcs
         */
        spacingPx: types.stripDefault(types.number, defaultSpacingPx),
        /**
         * #property
         * the least margin between the circle and the edge of the figure, which
         * grows to what its labels need
         */
        paddingPx: types.stripDefault(types.number, defaultPaddingPx),
        /**
         * #property
         * arcs thinner than this many pixels are elided instead of drawn, so a
         * few thousand unplaced contigs do not become a ring of hairlines
         */
        minVisibleWidth: types.stripDefault(
          types.number,
          defaultMinVisibleWidth,
        ),
        /**
         * #property
         * the launch keys still to apply, moved here by `preProcessSnapshot`
         * and cleared once applied; not written by hand
         */
        launch: types.frozen<LaunchInput<CircularViewCommands> | undefined>(),
      }),
    )
    .volatile(self => ({
      volatileWidth: undefined as number | undefined,
      heightFollowsWidth: self.height === defaultHeight,

      // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
      volatileError: undefined as unknown,
      /**
       * #volatile
       * ids of the key's sections the reader closed, cleared when the key is
       * shown again
       */
      dismissedLegendSections: [] as string[],
      /**
       * #volatile
       * the strip every linear display in this view lays out along, and the
       * rings drawn from it — see `regionHost`
       */
      ringHost: RingHost.create({}),
      /**
       * #volatile
       * the chord or ribbon under the pointer, which the highlight paths and
       * the tooltip read
       */
      hover: undefined as PointerTarget | undefined,
      /**
       * #volatile
       * where the pointer was on the page while it was on `hover`, which only
       * the tooltip follows
       */
      hoverClientXY: undefined as [number, number] | undefined,
      /**
       * #volatile
       * trackIds a linear view opened from the circle also holds, from a host
       * whose rows the circle draws: the SV inspector's callset and reads
       */
      hostLinearTrackIds: [] as string[],
      /**
       * #volatile
       * the canvas the chords and ribbons of every chord display draw on
       */
      chordPass: ChordPass.create({}),
    }))
    .views(self => ({
      /**
       * #getter
       * `resizeHandle.show`
       */
      get showResizeHandle(): boolean {
        return readConfObject(self.resizeHandle, 'show')
      },
      /**
       * #getter
       * `trackSelectorButton.show`
       */
      get showTrackSelectorButton(): boolean {
        return readConfObject(self.trackSelectorButton, 'show')
      },
      /**
       * #getter
       * `importForm.show`: whether the view may show its import form, where
       * `showImportForm` is whether it does now
       */
      get offersImportForm(): boolean {
        return readConfObject(self.importForm, 'show')
      },
      /**
       * #getter
       * `legend.show`: whether the key draws
       */
      get showLegend(): boolean {
        return readConfObject(self.legend, 'show')
      },
      /**
       * #getter
       * the strip of controls above the figure, which `height` leaves out
       */
      get controlsHeight() {
        return controlsHeightPx
      },
      /**
       * #getter
       * the tracks this view holds itself, for the census
       */
      get ownTracks() {
        return [...self.tracks]
      },
      /**
       * #getter
       */
      get width() {
        if (self.volatileWidth === undefined) {
          throw new Error(
            'wait for view to be initialized first before accessing width',
          )
        }
        return self.volatileWidth
      },

      /**
       * #getter
       * `displayedRegions`, each marked `circular` where it is a whole sequence
       * its assembly lists in `circularRefNames`
       */
      get circleRegions() {
        const { assemblyManager } = getSession(self)
        return self.displayedRegions.map(region => {
          const asm = assemblyManager.get(region.assemblyName)
          if (!asm?.isCircularRefName(region.refName)) {
            return region
          }
          const whole = asm.getRegionForRefName(
            asm.getCanonicalRefName2(region.refName),
          )
          return region.start === 0 && region.end === whole?.end
            ? { ...region, circular: true }
            : region
        })
      },
      /**
       * #getter
       * the circle that fills the box: its scale, radius and padding
       */
      get fitLayout(): FitLayout {
        return fitLayout(this.fitInput)
      },
      /**
       * #getter
       * whether the circle fits its box, no zoom having left it
       */
      get autoFit() {
        return self.zoomedBpPerPx === undefined
      },
      /**
       * #getter
       * base-pairs per pixel: a zoom's, or else the fit's
       */
      get bpPerPx(): number {
        return (
          self.zoomedBpPerPx ??
          (self.volatileWidth === undefined
            ? undefined
            : this.fitLayout.bpPerPx) ??
          defaultBpPerPx
        )
      },
      /**
       * #getter
       * what `fitLayout` measures the circle from
       */
      get fitInput(): FitInput {
        const { namesFeaturesOutside } = this
        return {
          regions: this.circleRegions,
          width: self.width - (namesFeaturesOutside ? 2 * calloutSidePx : 0),
          height: self.height,
          spacingPx: self.spacingPx,
          paddingPx: self.paddingPx,
          edgePx: this.showResizeHandle ? resizeHandlePx : 0,
          minVisibleWidth: self.minVisibleWidth,
          minimumRadiusPx: self.minimumRadiusPx,
          calloutPx: namesFeaturesOutside ? calloutGutterPx : 0,
        }
      },
      /**
       * #getter
       * a circle of one contig is a map: its ring displays' features are
       * named outside the circle with leaders, not along their rows
       */
      get namesFeaturesOutside() {
        return (
          self.displayedRegions.length === 1 &&
          self.tracks.some(t => {
            const display = t.displays[0]
            return !!display && isNamedFeatureHost(display)
          })
        )
      },
      /**
       * #getter
       * `paddingPx`, or what the labels drawn at the fit or at this zoom reach
       * where that is more
       */
      get effectivePaddingPx() {
        return Math.max(
          this.fitLayout.paddingPx,
          labelPaddingAt(this.fitInput, this.elisionMask),
        )
      },
      /**
       * #getter
       * the ring at this zoom: its gaps' spacing, `spacingPx` capped so the
       * gaps take at most a quarter of it, and the radius that closes it — see
       * `ringAt`
       */
      get ring() {
        return ringAt(
          this.totalBp / this.bpPerPx,
          sum(gapUnitsAfter(this.elidedRegions)),
          self.spacingPx,
        )
      },
      /**
       * #getter
       */
      get radiusPx() {
        return this.ring.radiusPx
      },
      /**
       * #getter
       */
      get circumferencePx() {
        return twoPi * this.radiusPx
      },
      /**
       * #getter
       */
      get bpPerRadian() {
        return this.bpPerPx * this.radiusPx
      },
      /**
       * #getter
       */
      get centerXY(): [number, number] {
        const c = this.radiusPx + this.effectivePaddingPx
        return [c, c]
      },
      /**
       * #getter
       */
      get totalBp() {
        return self.displayedRegions.reduce(
          (sum, r) => sum + r.end - r.start,
          0,
        )
      },
      /**
       * #getter
       */
      get maxBpPerPx() {
        return maxBpPerPxFor(this.totalBp, self.minimumRadiusPx)
      },
      /**
       * #getter
       */
      get minBpPerPx() {
        const maxCircumferencePx = twoPi * maximumRadiusPx
        return clamp(
          this.totalBp / maxCircumferencePx,
          0.0000000001,
          this.maxBpPerPx,
        )
      },
      /**
       * #getter
       */
      get atMaxBpPerPx() {
        return this.bpPerPx >= this.maxBpPerPx
      },
      /**
       * #getter
       */
      get atMinBpPerPx() {
        return this.bpPerPx <= this.minBpPerPx
      },
      /**
       * #getter
       * figure is always square, so width === height
       */
      get figureSize() {
        return this.radiusPx * 2 + 2 * this.effectivePaddingPx
      },
      /**
       * #getter
       * the circle's vertical middle before the pan: centered, except that a
       * figure smaller than a box taller than it is wide hangs from the top
       * (the SV inspector's pane). It moves with the figure's size, which
       * `zoomToPoint` undoes
       */
      get figureMiddleY() {
        const { width, height } = this.fitInput
        return (height > width ? Math.min(this.figureSize, height) : height) / 2
      },
      /**
       * #getter
       * the figure's top-left in the view's box, centered horizontally and
       * placed by `figureMiddleY` vertically, plus the pan
       */
      get figureOriginXY(): [number, number] {
        const { figureSize } = this
        return [
          (this.width - figureSize) / 2 + self.panX,
          this.figureMiddleY - figureSize / 2 + self.panY,
        ]
      },
      /**
       * #getter
       * the circle's centre in the view's box
       */
      get circleCenterXY(): [number, number] {
        const [ox, oy] = this.figureOriginXY
        const [cx, cy] = this.centerXY
        return [ox + cx, oy + cy]
      },
      /**
       * #getter
       * what the ring and chord canvases both draw against: the view's box,
       * the circle's centre in it and the figure's rotation
       */
      get polarFrame(): RingFrame {
        const [centerX, centerY] = this.circleCenterXY
        return {
          canvasWidth: this.width,
          canvasHeight: self.height,
          centerX,
          centerY,
          offsetRadians: self.offsetRadians,
        }
      },
      /**
       * #getter
       * `polarFrame` once a zoom may cut the circle off at the box, whose names
       * and axes then keep to the part on screen; undefined while it fits
       */
      get zoomBox(): RingFrame | undefined {
        return this.autoFit ? undefined : this.polarFrame
      },
      /**
       * #getter
       * which displayed regions are too narrow at this zoom to draw as
       * themselves, one character each
       */
      get elisionMask() {
        return elisionMask(
          self.displayedRegions,
          this.bpPerPx,
          self.minVisibleWidth,
        )
      },
      /**
       * #getter
       * `displayedRegions` with each run of too-narrow regions in one assembly
       * folded into one elided slice
       */
      get elidedRegions() {
        return elideRegions(this.circleRegions, this.elisionMask)
      },
      /**
       * #getter
       * the launch state still to apply
       */
      get pendingLaunch() {
        return pendingLaunch(self.launch)
      },
      /**
       * #getter
       */
      get assemblyNames() {
        return [...new Set(self.displayedRegions.map(r => r.assemblyName))]
      },
      /**
       * #getter
       * what `showAllRegions` goes back to, where it would draw more: the
       * regions before the reader hid some, else each genome's whole
       */
      get hiddenFromRegions(): Region[] | undefined {
        const { assemblyManager } = getSession(self)
        const all =
          self.regionsBeforeHiding ??
          this.assemblyNames.flatMap(
            name => assemblyManager.get(name)?.wholeGenomeRegions ?? [],
          )
        return this.offersImportForm &&
          all.length > self.displayedRegions.length
          ? all
          : undefined
      },
      /**
       * #method
       * the tracks drawing ribbons, which the view's color settings paint
       */
      syntenyTracks(): ComparativeTrackModel[] {
        return self.tracks.filter(track => track.displays.some(isRibbonDisplay))
      },
      /**
       * #method
       * each ribbon display's attribute spans, over the alignments it holds
       */
      loadedAttributeRanges(): Record<string, AttributeRange>[] {
        return this.chordSyntenyDisplays.map(d => d.attributeRanges)
      },
      /**
       * #method
       * a ribbon draws no indel blocks, so the key lists none
       */
      legendCigarOps(): CigarOpMask {
        return 0
      },
      /**
       * #getter
       * each track's display, the one the circle draws
       */
      get trackDisplays() {
        return self.tracks.flatMap(({ displays }) => {
          const display = displays[0]
          return display ? [display] : []
        })
      },
      /**
       * #method
       * the name of the track showing a display, which a message on the circle
       * says since neither a ring nor a chord carries a label of its own
       */
      trackNameOf(displayId: string) {
        const track = self.tracks.find(t => t.displays[0]?.id === displayId)
        return track
          ? coarseStripHTML(getTrackName(track.configuration, getSession(self)))
          : ''
      },
      /**
       * #method
       * whether a display draws as a ring: one registered for another view,
       * laid out along the ring host's strip, where one registered for this
       * view draws across the circle
       */
      isRingDisplay(display: { type: string }) {
        return (
          pluginManager.getDisplayType(display.type).viewType !== 'CircularView'
        )
      },
      /**
       * #getter
       * the displays drawn as rings, in track order
       */
      get ringDisplays(): RingDisplay[] {
        return this.trackDisplays.filter((d): d is DisplayModel & RingDisplay =>
          this.isRingDisplay(d),
        )
      },
      /**
       * #getter
       * the displays drawing across the circle, in track order
       */
      get chordDisplays(): ChordLayerDisplay[] {
        return this.trackDisplays.filter(
          (d): d is DisplayModel & ChordLayerDisplay =>
            !this.isRingDisplay(d) && 'chordCell' in d,
        )
      },
      /**
       * #getter
       * the ribbon displays of `syntenyTracks()`; a chromosome reorder reads
       * its alignments from these
       */
      get chordSyntenyDisplays(): ChordSyntenyDisplaySelf[] {
        return this.trackDisplays.filter(isRibbonDisplay)
      },
      /**
       * #getter
       * each ribbon track's warnings, under its name
       */
      get trackWarnings() {
        return collectTrackWarnings(this.chordSyntenyDisplays)
      },
      /**
       * #getter
       * whether a reorder applies: a ribbon track, and exactly two genomes
       * (ADR-121)
       */
      get canDiagonalize() {
        return (
          this.chordSyntenyDisplays.length > 0 &&
          this.assemblyNames.length === 2
        )
      },
      /**
       * #getter
       * the first ribbon display that paints an ideogram, if any
       */
      get paintingDisplay() {
        return this.chordSyntenyDisplays.find(
          d => d.paintedAssemblyName !== undefined,
        )
      },
      /**
       * #getter
       * the genome whose ideogram a ribbon track paints by what aligns to it
       * from the first, rather than in the colors of its chromosomes
       */
      get paintedAssemblyName() {
        return this.paintingDisplay?.paintedAssemblyName
      },
      /**
       * #getter
       * that genome's paint, by slice key
       */
      get ideogramPaint(): ReadonlyMap<string, PaintRun[]> {
        return this.paintingDisplay?.ideogramPaint ?? new Map()
      },
      /**
       * #getter
       * the assemblies a pending launch names, which the gates wait on before
       * `displayedRegions` exist
       */
      get launchAssemblyNames() {
        const launch = this.pendingLaunch
        return launch
          ? launchAssemblyNames(launch, getSession(self).assemblyManager)
          : []
      },
      /**
       * #getter
       */
      get initialized() {
        if (self.volatileWidth === undefined) {
          return false
        }
        const { assemblyManager } = getSession(self)
        const launching = this.launchAssemblyNames
        if (launching.length) {
          return launching.every(name => {
            const asm = assemblyManager.get(name)
            return !!(asm?.initialized && asm.regions)
          })
        }
        return this.assemblyNames.every(
          name => assemblyManager.get(name)?.initialized,
        )
      },

      /**
       * #getter
       */
      get assemblyErrors() {
        const { assemblyManager } = getSession(self)
        return assemblyErrorMessage(assemblyManager, this.assemblyNames)
      },

      /**
       * #getter
       */
      get error(): unknown {
        if (self.volatileError) {
          return self.volatileError
        }
        if (this.assemblyErrors) {
          return this.assemblyErrors
        }
        const { assemblyManager } = getSession(self)
        for (const launching of this.launchAssemblyNames) {
          const asm = assemblyManager.get(launching)
          if (!asm) {
            return `Assembly ${launching} not found`
          }
          if (asm.error) {
            return asm.error
          }
        }
        return undefined
      },

      /**
       * #getter
       */
      get hasSomethingToShow() {
        return self.displayedRegions.length > 0 || !!this.pendingLaunch
      },

      /**
       * #getter
       * whether the loading screen stands in for the form or the figure
       */
      get showLoading() {
        return (
          self.awaitingAutoDiagonalize ||
          (!this.initialized && !this.error && this.hasSomethingToShow)
        )
      },

      /**
       * #getter
       * the assembly whose load the spinner waits on
       */
      get loadingAssembly() {
        const { assemblyManager } = getSession(self)
        const launching = this.launchAssemblyNames
        return assemblyManager.loadingAssembly(
          launching.length ? launching : this.assemblyNames,
        )
      },

      /**
       * #getter
       * the loading screen's text while `showLoading`
       */
      get loading() {
        return viewLoading(this.showLoading, () => this.loadingAssembly)
      },

      /**
       * #getter
       * whether the figure draws: regions, and every assembly loaded
       */
      get showView() {
        return !!self.displayedRegions.length && this.initialized
      },

      /**
       * #getter
       * nothing to show or an error, unless `importForm.show` is off, which an
       * error does not override
       */
      get showImportForm() {
        return (
          this.offersImportForm && (!this.hasSomethingToShow || !!this.error)
        )
      },

      /**
       * #getter
       * the lifecycle as one value, as the linear view answers it
       */
      get status(): ViewStatus {
        return computeViewStatus({
          error: this.error,
          hasSomethingToShow: this.hasSomethingToShow,
          loading: () => this.loading,
        })
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the strip a linear display lays out along and draws its ring from
       * (ADR-119)
       */
      get regionHost(): RegionHost {
        return self.ringHost
      },
      /**
       * #getter
       * Where the chord displays start: inside the innermost ring, or at the
       * ruler when the view holds none.
       */
      get chordRadiusPx() {
        return self.ringHost.chordRadiusPx
      },
      /**
       * #getter
       * the room a line of a chord track's message has: short of the diameter,
       * since a second message sits below the first
       */
      get messageRoomPx() {
        return Math.min(1.8 * this.chordRadiusPx, 0.9 * self.width)
      },
      /**
       * #method
       * where a chord track's message `widthPx` wide stands: the circle's
       * middle, or as near it as a zoom leaves on screen, in px from the middle
       * in the screen frame
       */
      messageAt(widthPx: number): [number, number] {
        const { zoomBox, chordDisplays } = self
        const rows = chordDisplays.filter(d => d.displayPhase !== 'ready')
        return zoomBox
          ? middleOnScreen(
              zoomBox,
              widthPx / 2 + MESSAGE_EDGE_PX,
              rows.length * MESSAGE_ROW_PX + MESSAGE_EDGE_PX,
            )
          : [0, 0]
      },
      /**
       * #method
       * the chord or ribbon under a point `dx`,`dy` CSS px from the circle's
       * centre in the screen frame
       */
      chordAt(dx: number, dy: number): ChordHit | undefined {
        const displays = self.chordDisplays
        for (let i = displays.length - 1; i >= 0; i--) {
          const display = displays[i]!
          const feature = display.hitAt(dx, dy)
          if (feature) {
            return { display, feature }
          }
        }
        return undefined
      },
      /**
       * #method
       * the place of the chromosome whose ideogram band, ticks or label hold a
       * point `dx`,`dy` CSS px from the circle's centre in the screen frame
       */
      bandAt(dx: number, dy: number): string | undefined {
        const { radiusPx } = self
        const { staticSlices } = this
        const r = Math.hypot(dx, dy)
        if (r < ideogramBand(radiusPx).innerPx) {
          return undefined
        }
        const radians = turnAt(dx, dy, self.offsetRadians)
        const slice = staticSlices.find(
          s => s.startRadians <= radians && radians < s.endRadians,
        )
        return slice &&
          !slice.region.elided &&
          r <= radiusPx + sliceReachPx(slice, { radiusPx, staticSlices })
          ? slice.key
          : undefined
      },
      /**
       * #method
       * the middle of the ideogram band `key` names, CSS px from the circle's
       * centre in the screen frame: the point `bandAt` answers `key` for
       */
      bandCenter(key: string): [number, number] | undefined {
        const slice = this.staticSlices.find(s => s.key === key)
        const { innerPx, outerPx } = ideogramBand(self.radiusPx)
        return slice
          ? polarToCartesian(
              (innerPx + outerPx) / 2,
              (slice.startRadians + slice.endRadians) / 2 + self.offsetRadians,
            )
          : undefined
      },
      /**
       * #getter
       * the chord or ribbon under the pointer
       */
      get hoveredChord(): ChordHit | undefined {
        return self.hover?.kind === 'chord' ? self.hover : undefined
      },
      /**
       * #getter
       * the chromosome whose band is under the pointer, on the chord axis
       */
      get hoveredBand() {
        const { hover } = self
        const index =
          hover?.kind === 'band'
            ? this.staticSlices.findIndex(s => s.key === hover.key)
            : -1
        return this.chordAxis.slices[index]
      },
      /**
       * #getter
       * that chromosome as the chord stage's focus: its slice's gap count,
       * the name a foot gives it, or -1 for none
       */
      get chordFocusGaps() {
        return this.hoveredBand?.gaps ?? -1
      },
      /**
       * #getter
       * the hovered chromosome's name and the share of it each chromosome
       * aligned to it covers, most first
       */
      get bandComposition() {
        const band = this.hoveredBand
        if (!band || band.region.elided) {
          return undefined
        }
        const { assemblyName, refName, start, end } = band.region
        const displayName =
          getSession(self).assemblyManager.get(assemblyName)?.displayName
        return {
          name:
            self.assemblyNames.length > 1 && displayName
              ? `${displayName} ${refName}`
              : refName,
          shares: partnerShares(
            self.chordSyntenyDisplays.flatMap(d => d.partnerSpans(band.index)),
            { start, end },
          ),
        }
      },
      /**
       * #getter
       * whether the pointer is on a chord or ribbon, which only changes as it
       * crosses onto one or off it
       */
      get hoversChord() {
        return self.hover?.kind === 'chord'
      },
      /**
       * #getter
       * the circle's slices on the unrolled genome axis, unchanged by a zoom
       * or rotation
       */
      get chordAxis(): ChordAxis {
        return buildChordAxis(self.elidedRegions)
      },
      /**
       * #getter
       * the scale from the unrolled axis to radians
       */
      get chordScale(): PolarScale {
        return {
          radiansPerBp: 1 / self.bpPerRadian,
          gapRadians: self.ring.spacingPx / self.radiusPx,
        }
      },
      /**
       * #getter
       * the narrowest capped mean ribbon span on screen, which the auto fade
       * judges
       */
      get autoFadeWidthPx(): number {
        if (!self.initialized) {
          return Infinity
        }
        return autoFadeWidthOf(
          self.chordSyntenyDisplays
            .filter(d => !d.untangled)
            .map(d => ({
              count: d.ribbonLanes.count,
              meanPx: d.cappedMeanSpanPx,
            })),
        )
      },
      /**
       * #getter
       * the alignments hidden as too short to see, and of how many
       */
      get shortAlignments() {
        const floors = self.initialized
          ? self.chordSyntenyDisplays.map(d => d.shortFloor)
          : []
        return {
          hidden: floors.reduce((n, f) => n + f.hidden, 0),
          total: floors.reduce((n, f) => n + f.total, 0),
        }
      },
      /**
       * #getter
       * the least alpha the thin fade leaves a ribbon, 1 while it is off
       */
      get chordThinFadeFloor() {
        return self.fadeThinAlignments ? WIDTH_FADE_FLOOR : 1
      },
      /**
       * #getter
       * the slices at this zoom, in radians
       */
      get staticSlices() {
        return layoutSlices(this.chordAxis, this.chordScale)
      },
      /**
       * #method
       * the tracks a linear view of one genome on this circle opens with: each
       * track on that genome but the synteny tracks, a ring as its display and
       * a chord track as the linear view's own. The SV inspector's chord track
       * is its own and in no session, so no other view can open it; the file
       * it draws is among `hostLinearTrackIds`
       */
      linearTracksFor(assemblyName: string): TrackInit[] {
        const session = getSession(self)
        const { assemblyManager } = session
        const own = self.tracks.flatMap(({ configuration, displays }) => {
          const onGenome = getConfAssemblyNamesOrNone(configuration).some(
            name => isSameAssemblyName(name, assemblyName, assemblyManager),
          )
          const trackId = readConfObject(configuration, 'trackId')
          if (
            !onGenome ||
            isSyntenyTrack(configuration) ||
            !session.getTrackById(trackId)
          ) {
            return []
          }
          const display = displays[0]
          return [
            display && self.isRingDisplay(display)
              ? { trackId, type: display.type }
              : { trackId },
          ]
        })
        const ownIds = new Set(own.map(t => t.trackId))
        return [
          ...own,
          ...self.hostLinearTrackIds
            .filter(trackId => !ownIds.has(trackId))
            .map(trackId => ({ trackId })),
        ]
      },
    }))
    .actions(self => ({
      /**
       * #action
       * leave any zoom: the figure fills the smaller of the view's two
       * dimensions, and keeps filling it as they change
       */
      fitToWindow() {
        self.zoomedBpPerPx = undefined
        self.panX = 0
        self.panY = 0
      },
      /**
       * #action
       */
      setWidth(newWidth: number): number {
        const clamped = Math.max(newWidth, minWidth)
        if (
          self.volatileWidth === undefined &&
          self.heightFollowsWidth &&
          isSessionWithMultipleViews(getSession(self))
        ) {
          joinStep(self, () => {
            self.height = openingHeight(clamped)
          })
        }
        self.volatileWidth = clamped
        return clamped
      },
      /**
       * #action
       */
      setHeight(newHeight: number) {
        self.heightFollowsWidth = false
        self.height = Math.max(newHeight, minHeight)
        return self.height
      },
      /**
       * #action
       */
      setShowLegend(flag: boolean) {
        setConf(self.legend, 'show', flag)
        if (flag) {
          self.dismissedLegendSections = []
        }
      },
      /**
       * #action
       * close one section of the key, leaving the others up
       */
      dismissLegendSection(id: string) {
        self.dismissedLegendSections = [...self.dismissedLegendSections, id]
      },
      /**
       * #action
       */
      rotateClockwiseButton() {
        this.rotate(
          buttonTurn(self.radiusPx, Math.min(self.width, self.height)),
        )
      },

      /**
       * #action
       */
      rotateCounterClockwiseButton() {
        this.rotate(
          -buttonTurn(self.radiusPx, Math.min(self.width, self.height)),
        )
      },

      /**
       * #action
       */
      rotate(delta: number) {
        self.offsetRadians += delta
      },

      /**
       * #action
       * reset rotation, pan, and zoom back to the default fit-to-window view
       */
      resetView() {
        self.offsetRadians = defaultOffsetRadians
        this.fitToWindow()
      },

      /**
       * #action
       */
      zoomInButton() {
        this.zoomWithoutCursor(self.bpPerPx / 1.4)
      },

      /**
       * #action
       */
      zoomOutButton() {
        this.zoomWithoutCursor(self.bpPerPx * 1.4)
      },

      /**
       * #action
       * zoom about `zoomAnchor`, or, where the whole figure then fits the
       * view, center it. A rim held by its top keeps the room above it that the
       * labels drawn at the new zoom need, up to half the view: more than
       * `effectivePaddingPx`, which a fitted circle caps to keep its size
       */
      zoomWithoutCursor(newBpPerPx: number) {
        const { bpPerPx: fitBpPerPx = 0 } = self.fitLayout
        // give or take the rounding of a zoom in and back out
        if (Math.abs(newBpPerPx - fitBpPerPx) <= fitBpPerPx * 1e-9) {
          this.fitToWindow()
        } else if (newBpPerPx > fitBpPerPx) {
          this.setBpPerPx(newBpPerPx)
          self.panX = 0
          self.panY = 0
        } else {
          const [x, y] = zoomAnchor(self)
          const holdsTop = y === -self.radiusPx
          this.zoomToPoint(newBpPerPx, x, y)
          if (holdsTop) {
            const needPx = Math.max(
              self.effectivePaddingPx,
              figureGutterPx(self) + self.fitInput.edgePx,
            )
            const roomPx = self.circleCenterXY[1] - self.radiusPx
            self.panY += Math.max(0, Math.min(needPx, self.height / 2) - roomPx)
          }
        }
      },

      /**
       * #action
       */
      setBpPerPx(newVal: number) {
        self.zoomedBpPerPx = clamp(newVal, self.minBpPerPx, self.maxBpPerPx)
      },

      /**
       * #action
       * zoom about a point on the figure, keeping the chord, ring or ruler
       * drawn there under it (`zoomedPoint`). The point is its offset in
       * screen px from the middle of the circle
       */
      zoomToPoint(newBpPerPx: number, cursorX: number, cursorY: number) {
        const { radiusPx, chordRadiusPx, chordAxis, chordScale } = self
        const oldMiddleY = self.figureMiddleY
        this.setBpPerPx(newBpPerPx)
        if (!radiusPx) {
          return
        }
        const [x, y] = zoomedPoint(
          [cursorX, cursorY],
          self.offsetRadians,
          { radiusPx, chordRadiusPx, chordAxis, chordScale },
          self,
        )
        self.panX += cursorX - x
        // vertically the middle itself can move too (`figureMiddleY`)
        self.panY += cursorY - y + oldMiddleY - self.figureMiddleY
      },

      /**
       * #action
       */
      setDisplayedRegions(regions: Region[]) {
        self.displayedRegions = cast(regions)
        self.regionsBeforeHiding = undefined
        this.fitToWindow()
      },

      /**
       * #action
       * draw only the regions `keep` answers for, which `showAllRegions` undoes
       */
      filterRegions(keep: (region: Region) => boolean) {
        const before = self.regionsBeforeHiding ?? self.displayedRegions
        this.setDisplayedRegions(self.displayedRegions.filter(keep))
        self.regionsBeforeHiding = before
      },

      /**
       * #action
       */
      showAllRegions() {
        if (self.hiddenFromRegions) {
          this.setDisplayedRegions(self.hiddenFromRegions)
        }
      },

      /**
       * #action
       */
      activateTrackSelector() {
        const session = getSession(self)
        if (!isSessionModelWithWidgets(session)) {
          return
        }
        const selector = session.openWidget(
          'HierarchicalTrackSelectorWidget',
          'hierarchicalTrackSelector',
          { view: self },
        )
        return selector
      },

      /**
       * #action
       */
      toggleTrack(trackId: string) {
        return toggleTrackGeneric(self, trackId)
      },

      /**
       * #action
       */
      setError(error: unknown) {
        self.volatileError = error
      },
      /**
       * #action
       * the pointer is on `target`, or on nothing, at client `x`,`y`. A move
       * that stays on one target keeps it, so only the tooltip follows it
       */
      setHover(target: PointerTarget | undefined, clientX = 0, clientY = 0) {
        if (!samePointerTarget(self.hover, target)) {
          self.hover = target
        }
        self.hoverClientXY = target ? [clientX, clientY] : undefined
      },

      /**
       * #action
       */
      setLaunch(launch?: LaunchInput<CircularViewCommands>) {
        self.launch = launch
      },

      /**
       * #action
       */
      setHostLinearTrackIds(trackIds: string[]) {
        self.hostLinearTrackIds = trackIds
      },

      /**
       * #action
       * back to the import form: no regions, no tracks, no pending launch and
       * no error from the one before
       */
      clearView() {
        this.setDisplayedRegions([])
        self.tracks.clear()
        self.clearPickedOut()
        self.dropParkedPick()
        self.launch = undefined
        self.volatileError = undefined
        self.cancelAutoDiagonalize()
      },

      /**
       * #action
       */
      showTrack(
        trackId: string,
        initialSnapshot = {},
        displayInitialSnapshot = {},
        inlineConf?: Record<string, unknown>,
      ) {
        return showTrackGeneric(
          self,
          trackId,
          initialSnapshot,
          displayInitialSnapshot,
          inlineConf,
        )
      },
      /**
       * #action
       */
      addTrackConf(
        configuration: Record<string, unknown>,
        initialSnapshot = {},
      ) {
        const { trackId } = configuration
        if (typeof trackId === 'string') {
          return showTrackGeneric(
            self,
            trackId,
            initialSnapshot,
            {},
            configuration,
          )
        } else {
          return undefined
        }
      },

      /**
       * #action
       */
      hideTrack(trackId: string) {
        return hideTrackGeneric(self, trackId)
      },

      /**
       * #action
       */
      openExportDialog() {
        getDialogHost(self).queueDialog(handleClose => [
          ExportSvgDialog,
          { model: self as CircularViewModel, handleClose },
        ])
      },

      /**
       * #action
       */
      openReorderChromosomesDialog() {
        getDialogHost(self).queueDialog(handleClose => [
          ReorderChromosomesDialog,
          { model: self as CircularViewModel, handleClose },
        ])
      },

      /**
       * #action
       * a linear synteny view of this circle's genomes, a row each over the
       * chromosomes the circle shows with the tracks it shows for that genome,
       * its ribbon tracks between them, reordered, in this view's color and
       * length filter. A self-alignment opens the genome against itself
       */
      openInLinearSyntenyView() {
        const session = getSession(self)
        const [first, second = first] = self.assemblyNames
        if (first === undefined || second === undefined) {
          return
        }
        const row = (assembly: string) => {
          const names = self.displayedRegions
            .filter(r => r.assemblyName === assembly)
            .map(r => r.refName)
          const whole = new Set(
            session.assemblyManager
              .get(assembly)
              ?.wholeGenomeRegions.map(r => r.refName),
          )
          const isWholeGenome =
            names.length === whole.size && names.every(n => whole.has(n))
          return {
            assembly,
            tracks: self.linearTracksFor(assembly),
            ...(isWholeGenome ? {} : { regions: names }),
          }
        }
        void session.launchView('LinearSyntenyView', {
          views: [row(first), row(second)],
          tracks: [self.syntenyTracks().map(track => carriedTrack(track))],
          autoDiagonalize: first !== second,
          ...carriedSyntenySettings(self),
          ...(self.declutter ? {} : { render: { declutter: false } }),
        })
      },
      /**
       * #action
       * The init-time reorder, behind the "Reordering chromosomes" screen
       * `withDiagonalizeProgress` drives.
       */
      async autoDiagonalize() {
        await withDiagonalizeProgress(self, async opts => {
          const { runCircularDiagonalize } =
            await import('./util/runCircularDiagonalize.ts')
          await runCircularDiagonalize(self as CircularViewModel, opts)
          // a reorder that threw leaves the gate up, so a capture times out
          if (isAlive(self)) {
            self.finishAutoDiagonalize()
          }
        })
      },

      /**
       * #action
       * renders the view to SVG markup, which it returns; saves it through
       * FileSaver unless `save: false`
       */
      // stated, or the type references itself (TS2456)
      async exportSvg(opts: ExportSvgOptions = {}): Promise<string> {
        return exportViewSvg(
          self as CircularViewModel,
          opts,
          () => import('./svgcomponents/SVGCircularView.tsx'),
        )
      },
    }))
    .actions(self => ({
      /**
       * #action
       * showTrack for a track whose display state model may be lazily
       * loaded: loads it, then shows
       */
      async launchTrack(
        trackId: string,
        options: LaunchTrackOptions = {},
        ...extra: never[]
      ) {
        return launchTrackGeneric(self, trackId, options, ...extra)
      },
      /**
       * #action
       * toggleTrack with launchTrack's loading behavior
       */
      async launchToggleTrack(trackId: string) {
        return launchToggleTrackGeneric(self, trackId)
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      resizeHeight(distance: number) {
        const oldHeight = self.height
        return self.setHeight(oldHeight + distance) - oldHeight
      },
    }))
    .actions(self => ({
      afterCreate() {
        self.ringHost.setView(self)
        self.chordPass.setView(self)
      },
      beforeDestroy() {
        destroy(self.ringHost)
        destroy(self.chordPass)
      },
      afterAttach() {
        installAutoFadeLatch(self)
        // a track hidden under the pointer would leave the hover on a dead node
        namedAutorun(
          self,
          () => {
            const display = self.hoveredChord?.display
            if (
              display &&
              isStateTreeNode(display) &&
              (!isAlive(display) || !self.chordDisplays.includes(display))
            ) {
              self.setHover(undefined)
            }
          },
          { name: 'CircularViewClearHoverOnHide' },
        )
        installInitAutorun(self, {
          name: 'CircularViewInit',
          ready: () => self.initialized,
          // once regions are on the circle, a later failure leaves the figure up
          materialized: () => self.displayedRegions.length > 0,
          apply: (init, ctx) => applyInit(self, init, ctx),
        })
      },
    }))
    .views(self => ({
      /**
       * #method
       * each track's own menu, which on a linear view hangs off its label and
       * on the circle has nowhere else to go
       */
      tracksMenuItem(): MenuItem {
        return {
          label: 'Tracks',
          type: 'subMenu',
          subMenu: self.tracks.map(track => trackSubMenuItem(self, track)),
        }
      },
    }))
    .views(self => ({
      /**
       * #getter
       * one row per track: its name beside the color or ramp it paints with
       */
      get legendSpec(): LegendSpec {
        return this.legendSpecIn()
      },
      /**
       * #method
       * `legendSpec` in another theme, the SVG export's, without the tracks
       * whose displays the export left out
       */
      legendSpecIn(
        palette?: JBrowsePalette,
        undrawnIds: readonly string[] = [],
      ): LegendSpec {
        return circularKey(
          this.legendSectionsIn(palette, undrawnIds).filter(
            s => !self.dismissedLegendSections.includes(s.id),
          ),
        )
      },
      /**
       * #method
       * every section `legendSpecIn` draws, the ones the reader closed included
       */
      legendSectionsIn(
        palette?: JBrowsePalette,
        undrawnIds: readonly string[] = [],
      ): LegendSection[] {
        const { sections } = circularLegendSpec(self, palette, undrawnIds)
        return self.chordSyntenyDisplays.length > 0 && self.hasLegendKey
          ? [...sections, ...legendSpecOf(self.colorScales).sections]
          : sections
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the menu item that undoes `filterRegions`, while it would
       */
      get showAllMenuItems(): MenuItem[] {
        return self.hiddenFromRegions
          ? [
              {
                label: 'Show all chromosomes',
                icon: DataUsageIcon,
                onClick: () => {
                  self.showAllRegions()
                },
              },
            ]
          : []
      },
    }))
    .views(self => ({
      /**
       * #method
       * the genomes the ribbons join, where every synteny track joins the same
       * two
       */
      pickableGenomes(): PickableGenome[] {
        const { assemblyManager } = getSession(self)
        const pairs = self.chordSyntenyDisplays.map(d => d.trackAssemblyNames)
        const [pair] = pairs
        return pair?.length === 2 &&
          pairs.every(p => p[0] === pair[0] && p[1] === pair[1])
          ? (['query', 'target'] as const).map((field, i) => {
              const assembly = assemblyManager.get(pair[i]!)
              return {
                field,
                genome: assembly?.displayName ?? pair[i]!,
                refNames: [
                  ...new Set(
                    self.displayedRegions
                      .filter(r => r.assemblyName === pair[i])
                      .map(r => r.refName),
                  ),
                ],
                namePosition: assembly?.getRefNamePosition,
                nameColor: assembly && (name => assembly.getRefNameColor(name)),
              }
            })
          : []
      },
    }))
    .views(self => ({
      /**
       * #method
       * the menu on the chromosome `bandAt` names, which hides and shows
       * chromosomes unless the host picks them (`importForm.show` off)
       */
      chromosomeMenuItems(key: string): MenuItem[] {
        const slice = self.staticSlices.find(s => s.key === key)
        if (!slice || slice.region.elided) {
          return []
        }
        const { assemblyName, refName, start, end } = slice.region
        const session = getSession(self)
        const isThis = (r: Region) =>
          r.assemblyName === assemblyName &&
          r.refName === refName &&
          r.start === start &&
          r.end === end
        const inGenome = self.displayedRegions.filter(
          r => r.assemblyName === assemblyName,
        )
        const genome =
          session.assemblyManager.get(assemblyName)?.displayName ?? assemblyName
        const name =
          self.assemblyNames.length > 1 ? `${refName} of ${genome}` : refName
        const pickable = self
          .pickableGenomes()
          .find(g => g.genome === genome && g.refNames.includes(refName))
        return [
          ...(pickable ? [pickOutMenuItem(self, pickable.field, refName)] : []),
          ...(inGenome.some(r => !isThis(r)) && self.offersImportForm
            ? [
                {
                  label: `Show only ${name}`,
                  icon: VisibilityIcon,
                  onClick: () => {
                    self.filterRegions(
                      r => r.assemblyName !== assemblyName || isThis(r),
                    )
                  },
                },
                {
                  label: `Hide ${name}`,
                  icon: VisibilityOffIcon,
                  onClick: () => {
                    self.filterRegions(r => !isThis(r))
                  },
                },
              ]
            : []),
          ...self.showAllMenuItems,
          ...(pluginManager.viewTypes.has('LinearGenomeView')
            ? [
                {
                  label: 'Open in linear genome view',
                  icon: CalendarViewDayIcon,
                  onClick: () => {
                    void session.launchView('LinearGenomeView', {
                      assembly: assemblyName,
                      loc: assembleLocString({ refName, start, end }),
                      tracks: self.linearTracksFor(assemblyName),
                    })
                  },
                },
              ]
            : []),
        ]
      },
      /**
       * #method
       * return the view menu items, none while the import form shows
       */
      menuItems(): MenuItem[] {
        if (self.showImportForm) {
          return []
        }
        return [
          ...(self.offersImportForm
            ? [
                {
                  label: 'Return to import form',
                  onClick: () => {
                    getDialogHost(self).queueDialog(handleClose => [
                      ReturnToImportFormDialog,
                      { model: self, handleClose },
                    ])
                  },
                  icon: FolderOpenIcon,
                },
              ]
            : []),
          {
            label: 'Reset view',
            onClick: () => {
              self.resetView()
            },
            icon: CenterFocusStrongIcon,
          },
          ...self.showAllMenuItems,
          {
            label: 'Export image...',
            icon: PhotoCameraIcon,
            onClick: () => {
              self.openExportDialog()
            },
          },
          ...(self.canDiagonalize
            ? [
                reorderChromosomesMenuItem(() => {
                  self.openReorderChromosomesDialog()
                }),
              ]
            : []),
          ...(self.chordSyntenyDisplays.length > 0
            ? [
                {
                  label: 'Color by',
                  icon: PaletteIcon,
                  type: 'subMenu' as const,
                  subMenu: colorByMenuItems(colorByMenuTargetFor(self)),
                },
                opacityMenuItem(self),
                identityFadeMenuItem(self),
                filterMenuItem(self),
                ...(self.assemblyNames.length <= 2 &&
                pluginManager.viewTypes.has('LinearSyntenyView')
                  ? [
                      {
                        label: 'Open in linear synteny view',
                        icon: CalendarViewDayIcon,
                        onClick: () => {
                          self.openInLinearSyntenyView()
                        },
                      },
                    ]
                  : []),
              ]
            : []),
          {
            label: 'Open track selector',
            onClick: () => {
              self.activateTrackSelector()
            },
            icon: TrackSelectorIcon,
          },
          ...(self.legendSectionsIn().length
            ? [
                showLegendCheckboxItem(self.showLegend, () => {
                  self.setShowLegend(!self.showLegend)
                }),
              ]
            : []),
          ...(self.tracks.length ? [self.tracksMenuItem()] : []),
        ]
      },
    }))

  // `liftZoom` runs after the launch keys sort, which unwraps a nested `init`
  return withLaunchInput(
    model.preProcessSnapshot(liftZoom),
    circularLaunchKeys,
    {
      registry: pluginManager,
      materialized: snap => !!snap.displayedRegions?.length,
    },
  ).preProcessSnapshot(liftSyntenyViewSettings)
}

export interface CircularViewStateModel extends ReturnType<
  typeof stateModelFactory
> {}

// #region registry
declare module '@jbrowse/core/PluginManager' {
  interface ViewTypeRegistry {
    CircularView: CircularViewStateModel
  }
}
// #endregion
export type CircularViewModel = Instance<CircularViewStateModel>

export default stateModelFactory
