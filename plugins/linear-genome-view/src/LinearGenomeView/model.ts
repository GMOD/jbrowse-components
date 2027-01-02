import { canonicalLocString } from '@jbrowse/core/TextSearch/places'
import { readConfObject, setConf } from '@jbrowse/core/configuration'
import { viewPartConfigSchema } from '@jbrowse/core/configuration/viewPartConfigSchema'
import { BaseViewModel } from '@jbrowse/core/pluggableElementTypes/models'
import { exportViewSvg } from '@jbrowse/core/svg/exportViewSvg'
import { highlightListMenuItems } from '@jbrowse/core/ui/menuItems'
import {
  assembleLocString,
  canonicalRefNameOn,
  clamp,
  getBpDisplayStr,
  getEnv,
  getNotificationSink,
  getSession,
  isSessionModelWithWidgets,
  localStorageSetBoolean,
  localStorageSetItem,
  springAnimate,
  sum,
} from '@jbrowse/core/util'
import {
  bpToLinearBp,
  bpToPx,
  computeMoveToLayout,
  createOverviewLayout,
  getLayoutHighlightCoords,
  getOverviewRegionPxSpan,
  moveTo,
  pxToBp,
  setDisplayedRegionsKeepingCenter,
} from '@jbrowse/core/util/Base1DUtils'
import { joinStep } from '@jbrowse/core/util/TimeTraveller'
import { scaleBandHeights } from '@jbrowse/core/util/bandHeight'
import {
  wholeBaseDisplayedRegions,
  wholeBaseRegions,
} from '@jbrowse/core/util/blockTypes'
import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'
import calculateStaticBlocks, {
  MINIMUM_BLOCK_WIDTH,
} from '@jbrowse/core/util/calculateStaticBlocks'
import {
  canonicalTrackId,
  getTrackName,
  hideTrackGeneric,
  isSameAssemblyName,
  launchToggleTrackGeneric,
  launchTrackGeneric,
  showTrackGeneric,
} from '@jbrowse/core/util/tracks'
import { ElementId } from '@jbrowse/core/util/types/mst'
import { highlightsOnAssemblies } from '@jbrowse/core/util/viewHighlights'
import {
  assembliesNotFoundMessage,
  assemblyErrorMessage,
  computeViewStatus,
  viewLoading,
} from '@jbrowse/core/util/viewStatus'
import {
  pendingLaunch,
  withLaunchInput,
} from '@jbrowse/core/util/withLaunchInput'
import { sameBlockKeys } from '@jbrowse/display-kit/coarseBlocks'
import { MIN_DISPLAY_HEIGHT } from '@jbrowse/display-kit/const'
import {
  bufferedVisibleRegionsOf,
  contentRightEdgePx,
} from '@jbrowse/display-kit/regionHost'
import { VIEW_TRACK_LABEL_MODES } from '@jbrowse/display-kit/types'
import {
  cast,
  getParent,
  getSnapshot,
  hasParent,
  isAlive,
  types,
} from '@jbrowse/mobx-state-tree'
import { observable, when } from 'mobx'

import {
  fetchResults,
  claimNavigation,
  handleSelectedRegion,
  isOpenInView,
  navToOption,
} from '../searchUtils.ts'
import { doAfterAttach } from './afterAttach.ts'
import { linearGenomeViewAxisConfigSchema } from './axisConfigSchema.ts'
import { cytobandsFor, shouldSwapTracks } from './components/util.ts'
import {
  HEADER_BAR_HEIGHT,
  HEADER_OVERVIEW_HEIGHT,
  MIN_BP_PER_PX,
  MINIMIZED_TRACK_HEIGHT,
  RESIZE_ALL_HANDLE_HEIGHT,
  RESIZE_HANDLE_HEIGHT,
  SCALE_BAR_HEIGHT,
  SHOW_ALL_REGIONS_FILL,
  TRACK_OUTLINE_BORDER,
  TRACK_TOP_GAP,
} from './consts.ts'
import { planFlight } from './flyTo.ts'
import { linearGenomeViewHeaderConfigSchema } from './headerConfigSchema.ts'
import { setupKeyboardHandler } from './keyboardHandler.ts'
import { lgvLaunchKeys } from './launchKeys.ts'
import { coversGenome, locationSummary } from './locationSummary.ts'
import {
  buildHighlightsSubMenuItems,
  buildMenuItems,
  buildRubberBandMenuItems,
  buildRubberbandClickMenuItems,
} from './menuItems.ts'
import { sharedScaleContainerOf } from './sharedScaleContainer.ts'
import { showFiles } from './showFiles.ts'
import {
  centerLineModel,
  cytobandsModel,
  trackOutlinesModel,
} from './storedParts.ts'
import { translationModel } from './translation.ts'
import {
  calculateVisibleLocStrings,
  cytobandLabelGutterWidth,
  expandRegion,
  fitAllRegionsWindow,
  generateLocations,
  getGridlineTicks,
  getPaddingSpans,
  placeHighlightChips,
  getScalebarLabels,
  getScalebarRefNameLabels,
  readHighlight,
  regionsOrientation,
  sequenceBp,
} from './util.ts'
import { sessionTrackLabels, storedTrackLabels } from './viewPreferences.ts'
import { visibleBlocksOf } from './visibleBlocks.ts'
import {
  NO_ZOOM_MARKERS,
  isZoomLinkable,
  visibleEdges,
  zoomMarker,
} from './zoomOf.ts'

import type { FlightViewport } from './flyTo.ts'
import type {
  BpOffset,
  ExportSvgOptions,
  HighlightInput,
  HighlightType,
  InitState,
  NavLocation,
  ViewTrackLabelMode,
  VolatileGuide,
} from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'
import type { MenuItem } from '@jbrowse/core/ui'
import type { AssemblyManager, ParsedLocString } from '@jbrowse/core/util'
import type { RegionEdit, ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { BlockSet, ContentBlock } from '@jbrowse/core/util/blockTypes'
import type { LaunchTrackOptions } from '@jbrowse/core/util/tracks'
import type { Region } from '@jbrowse/core/util/types'
import type { ViewStatus } from '@jbrowse/core/util/viewStatus'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { LinearDisplayModel } from '@jbrowse/display-kit/types'
import type {
  IAnyStateTreeNode,
  IStateTreeNode,
  Instance,
} from '@jbrowse/mobx-state-tree'

/** One place a name search points at, as a picker lists it. */
export interface SearchPickerRow {
  id: string
  label: string
  /** the canonical location string, or the hit's own when the assembly is not loaded */
  location: string
  /** the name of the hit's index track, or '' when the session has none */
  trackName: string
}

/**
 * A name search's hits as `view.search` returns them.
 */
export interface SearchHits {
  query: string
  assemblyName: string
  /** one row per hit, hits in a track the view already shows first */
  rows: SearchPickerRow[]
  /** lands on the row's place and reports a failure */
  pick: (id: string) => Promise<unknown>
}

/**
 * The hits of a name search that point at more than one place, waiting for the
 * user to choose; its `pick` also closes the picker.
 */
export type SearchPickerState = SearchHits

export type { PaddingSpan } from './util.ts'
import type { ZoomMarker } from './zoomOf.ts'

function trackNameOf(
  session: ReturnType<typeof getSession>,
  trackId: string | undefined,
) {
  const conf = trackId ? session.getTrackById(trackId) : undefined
  return conf ? getTrackName(conf, session) : ''
}

function searchHitsOf(
  model: LinearGenomeViewModel,
  results: BaseResult[],
  query: string,
  assemblyName: string,
  land: (result: BaseResult) => Promise<unknown>,
): SearchHits {
  const session = getSession(model)
  const assembly = session.assemblyManager.get(assemblyName)
  const ordered = [...results].sort(
    (a, b) => Number(isOpenInView(b, model)) - Number(isOpenInView(a, model)),
  )
  return {
    query,
    assemblyName,
    rows: ordered.map(result => {
      const location = result.getLocation() ?? ''
      const trackId = result.getTrackId()
      return {
        id: result.getId(),
        label: result.getLabel(),
        location:
          assembly && location
            ? canonicalLocString(location, assembly)
            : location,
        trackName: trackNameOf(session, trackId),
      }
    }),
    pick: async id => {
      const picked = ordered.find(result => result.getId() === id)
      try {
        if (picked) {
          await land(picked)
        }
      } catch (e) {
        console.error(e)
        if (isAlive(model)) {
          getNotificationSink(model).notifyError(`${e}`, e)
        }
      }
    },
  }
}

export interface HighlightRegion {
  assemblyName?: string
  refName: string
  start: number
  end: number
}

function getCenteredOffsetPx(contentPx: number, viewportPx: number) {
  return Math.round(contentPx / 2 - viewportPx / 2)
}

// `locus` under the names the view's regions have, so `bpToPx` finds it on its
// own genome in a view of two holding one refName. One naming no genome takes
// the first region of its refName, read as the view's first genome spells it.
function inViewNames<T extends { assemblyName?: string; refName: string }>(
  self: IStateTreeNode & { assemblyNames: string[] },
  locus: T,
) {
  const { assemblyManager } = getSession(self)
  const { assemblyName, refName } = locus
  return {
    ...locus,
    assemblyName:
      self.assemblyNames.find(name =>
        isSameAssemblyName(name, assemblyName, assemblyManager),
      ) ?? assemblyName,
    refName: canonicalRefNameOn(
      assemblyName ?? self.assemblyNames[0],
      refName,
      assemblyManager,
    ),
  }
}

const BP_PER_PX_EPSILON = 0.000001

const OVERSCROLL_PX = 100

function offsetBounds(contentPx: number, viewportPx: number) {
  const centered = getCenteredOffsetPx(contentPx, viewportPx)
  return contentPx > viewportPx
    ? { min: -OVERSCROLL_PX, max: contentPx - viewportPx + OVERSCROLL_PX }
    : { min: centered, max: centered }
}

function resolveNavEndpoint({
  location,
  assemblyManager,
  defaultAssemblyName,
  side,
  displayedRegions,
  grow,
}: {
  location: NavLocation
  assemblyManager: AssemblyManager
  defaultAssemblyName: string
  side: 'left' | 'right'
  displayedRegions: Region[]
  grow?: number
}) {
  const refName = canonicalRefNameOn(
    location.assemblyName || defaultAssemblyName,
    location.refName,
    assemblyManager,
  )
  const { assemblyName } = location
  const candidate = (r: Region) =>
    r.refName === refName &&
    (!assemblyName ||
      isSameAssemblyName(r.assemblyName, assemblyName, assemblyManager))
  const first = displayedRegions.find(candidate)
  if (!first) {
    throw new Error(
      `could not find a region with refName "${refName}"${assemblyName ? ` in assembly "${assemblyName}"` : ''}`,
    )
  }
  const rawStart = location.start ?? first.start
  const rawEnd = location.end ?? first.end
  const index = displayedRegions.findIndex(
    r =>
      candidate(r) &&
      rawStart >= r.start &&
      rawStart <= r.end &&
      rawEnd <= r.end &&
      rawEnd >= r.start,
  )
  if (index === -1) {
    throw new Error(
      `could not find a region that contained "${assembleLocString(location)}"`,
    )
  }
  const r = displayedRegions[index]!
  // grow after resolving the containing region, else a duplicated refName clamps to the wrong one
  const { start, end } = grow
    ? expandRegion(rawStart, rawEnd, grow, r.start, r.end)
    : { start: rawStart, end: rawEnd }
  const leftEdge = r.reversed ? r.end - end : start - r.start
  const rightEdge = r.reversed ? r.end - start : end - r.start
  return { index, offset: side === 'left' ? leftEdge : rightEdge }
}

const TRACK_SELECTOR_WIDGET_ID = 'hierarchicalTrackSelector'

function openTrackSelectorWidget(self: IAnyStateTreeNode) {
  const session = getSession(self)
  if (isSessionModelWithWidgets(session)) {
    const selector = session.addWidget(
      'HierarchicalTrackSelectorWidget',
      TRACK_SELECTOR_WIDGET_ID,
      { view: self },
    )
    return { session, selector }
  }
  throw new Error('session does not support widgets')
}

function isTrackSelectorVisible(self: IAnyStateTreeNode & { id: string }) {
  const session = getSession(self)
  return (
    isSessionModelWithWidgets(session) &&
    session.visibleWidget?.id === TRACK_SELECTOR_WIDGET_ID &&
    session.visibleWidget.view?.id === self.id &&
    !session.minimized
  )
}

/**
 * #stateModel LinearGenomeView
 * #category view
 * Stacks tracks under a horizontal axis of one or more genomic regions laid
 * end to end, which the user scrolls, zooms and searches.
 *
 * #example
 * A `LinearGenomeView` is what you hand-author under `defaultSession.views`, and
 * every setting goes directly on the view object. `assembly`/`loc` fill in
 * `displayedRegions`/`bpPerPx`/`offsetPx` for you:
 * ```js
 * defaultSession: {
 *   name: 'My session',
 *   views: [
 *     {
 *       type: 'LinearGenomeView',
 *       translation: { frame: true },
 *       assembly: 'hg38',
 *       loc: 'chr1:1,000,000-1,100,000',
 *       tracks: ['genes', 'alignments'],
 *     },
 *   ],
 * }
 * ```
 * `assembly`, `loc`, `tracks`, `tracklist`, `nav` and `highlight` need
 * on-attach resolution and are captured into the `launch` property below;
 * `translation`, `header` and `trackLabels` are plain
 * view props MST restores natively. Both are written the same way.
 * At runtime the same model is driven imperatively — every property and action
 * below is reachable on `viewState.session.views[0]`:
 * ```js
 * const view = viewState.session.views[0]
 * await view.navToLocString('chr1:2,000,000-2,100,000')
 * view.showTrack('alignments')
 * view.zoomTo(view.bpPerPx * 2) // zoom out 2x
 * ```
 */
export function stateModelFactory(pluginManager: PluginManager) {
  const model = types
    .compose(
      'LinearGenomeView',
      BaseViewModel,
      types.model({
        /**
         * #property
         */
        id: ElementId,

        /**
         * #property
         * typed as string rather than the literal, but pass 'LinearGenomeView'
         */
        type: types.literal('LinearGenomeView') as unknown as string,

        /**
         * #property
         * Left edge of the viewport in linearized bp (the concatenated
         * `displayedRegions`, without padding). May be negative when scrolled past the
         * left end.
         */
        windowStartBp: types.stripDefault(types.number, 0),

        /**
         * #property
         * Width of the viewport in bp; zero until a width has been measured.
         * `bpPerPx` is `windowWidthBp / width`.
         */
        windowWidthBp: types.stripDefault(types.number, 0),

        /**
         * #property
         * Migration only, and permanent: holds the `bpPerPx` of a snapshot written
         * before the window was stored, until the first measure adopts it.
         */
        legacyBpPerPx: types.stripDefault(types.number, 0),

        /**
         * #property
         * currently displayed regions, can be a single chromosome, arbitrary
         * subsections, or the entire set of chromosomes in the genome. The entire
         * set is not advised if your assembly is very fragmented
         */
        displayedRegions: types.stripDefault(
          types.snapshotProcessor(types.frozen<Region[]>(), {
            preProcessor: wholeBaseDisplayedRegions<Region>,
          }),
          [],
        ),

        /**
         * #property
         * array of currently displayed tracks state models instances
         */
        tracks: types.array(
          pluginManager.pluggableMstType<LinearDisplayModel>(
            'track',
            'stateModel',
          ),
        ),

        /**
         * #property
         * the bar above the tracks — location box, navigation buttons — and
         * the overview strip below it, a
         * [](/docs/config/lineargenomeviewheader) object: `{ show: false }`
         * drops both, `{ overview: { show: false } }` the strip alone
         */
        header: types.stripDefault(linearGenomeViewHeaderConfigSchema, {}),

        /**
         * #property
         * id of another LinearGenomeView in the session that this view is a
         * close-up of: the source marks this view's extent, and this view
         * draws a connector strip from that mark down to its own width
         */
        zoomOf: types.maybe(types.string),

        /**
         * #property
         * the "No tracks active" placeholder, a [](/docs/config/viewpart)
         * object: `{ show: false }` suits an embed that opens with no tracks
         * on purpose
         */
        emptyMessage: types.stripDefault(viewPartConfigSchema, {}),

        /**
         * #property
         * the line down the middle of the view, drawn under `{ show: true }`. A
         * config or a link can set it, and a session saved from the app leaves
         * it out; its default is this browser's last choice.
         */
        centerLine: types.optional(centerLineModel, {}, [undefined, null]),

        /**
         * #property
         * the ideogram bands in the overview, left out under `{ show: false }`;
         * the default is this browser's last choice. The `effectiveShowCytobands`
         * getter is whether they draw, which also takes an assembly that has
         * them.
         */
        cytobands: types.optional(cytobandsModel, {}, [undefined, null]),

        /**
         * #property
         * how to display the track labels: "overlapping", "offset", "hidden", or ""
         * for the LinearGenomeViewPlugin config default (see `effectiveTrackLabels`
         * and https://jbrowse.org/jb2/docs/config/lineargenomeviewconfigschema/)
         */
        trackLabels: types.optional(
          types.enumeration('ViewTrackLabels', ['', ...VIEW_TRACK_LABEL_MODES]),
          () => storedTrackLabels(),
        ),

        /**
         * #property
         * The ruler's guide, a [](/docs/config/lineargenomeviewaxis) object:
         * `{ grid: false }` stops its ticks running down through the tracks.
         */
        axis: types.stripDefault(linearGenomeViewAxisConfigSchema, {}),

        /**
         * #property
         * how coding features show their translation: `{ frame: true }`
         * colors CDS segments by reading frame
         */
        translation: types.optional(translationModel, {}, [undefined, null]),

        /**
         * #property
         * the border around each track, left out under `{ show: false }`; the
         * default is this browser's last choice
         */
        trackOutlines: types.optional(trackOutlinesModel, {}, [
          undefined,
          null,
        ]),

        /**
         * #property
         * when true, only the header and coordinate scalebar are rendered
         */
        scalebarOnly: types.stripDefault(types.boolean, false),
        /**
         * #property
         * transient launch state (assembly, location, track recipes, highlights),
         * applied and cleared by the afterAttach autorun. Not written by hand: author
         * every setting directly on the view.
         */
        launch: types.frozen<LaunchInput<InitState> | undefined>(),
      }),
    )
    .volatile(() => {
      const volatileError: unknown = undefined
      return {
        /**
         * #volatile
         * Height of each track's in-flow label band, measured by TrackContainer;
         * absent (0) while the label is hidden, overlapping, or not yet measured.
         */
        trackLabelBands: observable.map<string, number>(),
        /**
         * #volatile
         * Right edge of each open track's label in view px, by trackId, as measured
         */
        trackLabelRights: observable.map<string, number>(),
        /**
         * #volatile
         * How much taller the view's box is than its scroll port, in px; undefined
         * until measured, and for a nested view.
         */
        scrollPortExcess: undefined as number | undefined,
        /**
         * #volatile
         */
        volatileWidth: undefined as number | undefined,
        /**
         * #volatile
         */
        draggingTrackId: undefined as undefined | string,
        /**
         * #volatile
         * Set by a search whose hits name more than one place, until the user
         * picks one or closes it.
         */
        searchPicker: undefined as SearchPickerState | undefined,
        /**
         * #volatile
         */
        lastTrackDragY: undefined as undefined | number,
        /**
         * #volatile
         */

        volatileError,
        /**
         * #volatile
         */
        coarseDynamicBlocks: [] as ContentBlock[],
        /**
         * #volatile
         */
        coarseTotalBp: 0,
        /**
         * #volatile
         */
        // 1 rather than 0: canvas displays lay out against it before the first measure
        coarseBpPerPx: 1,
        /**
         * #volatile
         * the scroll offset the coarse blocks were laid out at, in px at
         * `coarseBpPerPx`
         */
        coarseOffsetPx: 0,
        /**
         * #volatile
         */
        leftOffset: undefined as undefined | BpOffset,
        /**
         * #volatile
         */
        rightOffset: undefined as undefined | BpOffset,
        /**
         * #volatile
         */
        isScalebarRefNameMenuOpen: false,
        /**
         * #volatile
         * temporary vertical guides that can be set by displays (e.g., LD display hover)
         */
        volatileGuides: [] as VolatileGuide[],
      }
    })
    .views(self => ({
      /**
       * #getter
       * `axis.grid`: whether the ruler's ticks run down through the tracks.
       */
      get axisGrid(): boolean {
        return readConfObject(self.axis, 'grid')
      },
      /**
       * #getter
       * `header.show`
       */
      get showHeader(): boolean {
        return readConfObject(self.header, 'show')
      },
      /**
       * #getter
       * `header.overview.show`, which draws only while the header does
       */
      get showHeaderOverview(): boolean {
        return readConfObject(self.header, ['overview', 'show'])
      },
      /**
       * #getter
       * `emptyMessage.show`
       */
      get showEmptyMessage(): boolean {
        return readConfObject(self.emptyMessage, 'show')
      },
      /**
       * #getter
       * `centerLine.show`
       */
      get showCenterLine() {
        return self.centerLine.show
      },
      /**
       * #getter
       * `cytobands.show`
       */
      get showCytobands() {
        return self.cytobands.show
      },
      /**
       * #getter
       * `trackOutlines.show`
       */
      get showTrackOutlines() {
        return self.trackOutlines.show
      },
      /**
       * #getter
       * v4's name, which plugins read; use `showHeader`
       */
      get hideHeader() {
        return !this.showHeader
      },
      /**
       * #getter
       * v4's name, which plugins read; use `showHeaderOverview`
       */
      get hideHeaderOverview() {
        return !this.showHeaderOverview
      },
      /**
       * #getter
       * v4's name, which plugins read; use `showEmptyMessage`
       */
      get hideNoTracksActive() {
        return !this.showEmptyMessage
      },
      /**
       * #getter
       * the launch state that still has something to apply
       */
      get pendingLaunch() {
        return pendingLaunch(self.launch)
      },
      /**
       * #getter
       * corresponds roughly to the zoom level, base-pairs per pixel. Zero before a
       * width is measured.
       */
      get bpPerPx() {
        const width = self.volatileWidth
        return width === undefined || width <= 0 || self.windowWidthBp <= 0
          ? 0
          : self.windowWidthBp / width
      },
      /**
       * #getter
       * corresponds roughly to the horizontal scroll of the LGV
       */
      get offsetPx() {
        const { bpPerPx } = this
        return bpPerPx <= 0 ? 0 : self.windowStartBp / bpPerPx
      },
      /**
       * #getter
       * a displayed region narrower than this many pixels draws as an elided
       * block
       */
      get minimumBlockWidth() {
        return MINIMUM_BLOCK_WIDTH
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
       */
      get pinnedTracks() {
        return self.tracks.filter(t => t.pinned)
      },
      /**
       * #getter
       */
      get unpinnedTracks() {
        return self.tracks.filter(t => !t.pinned)
      },
      /**
       * #getter
       * the effective track labels setting, resolving the stored `trackLabels`
       * against the LinearGenomeViewPlugin config default
       */
      get effectiveTrackLabels(): ViewTrackLabelMode {
        return self.trackLabels || sessionTrackLabels(getSession(self))
      },
      /**
       * #getter
       */
      get width(): number {
        if (self.volatileWidth === undefined) {
          throw new Error(
            'width undefined, make sure to check for model.initialized',
          )
        }
        return self.volatileWidth
      },
      /**
       * #getter
       * width minus track outline borders (1px each side when shown)
       */
      get trackWidthPx(): number {
        return this.width - (this.showTrackOutlines ? 2 : 0)
      },
      /**
       * #getter
       */
      get assemblyNames() {
        return [...new Set(self.displayedRegions.map(r => r.assemblyName))]
      },
      /**
       * #getter
       */
      get assemblyDisplayNames() {
        const { assemblyManager } = getSession(self)
        return this.assemblyNames.map(a => assemblyManager.getDisplayName(a))
      },
      /**
       * #getter
       * the session's highlights on this view's assemblies
       */
      get highlights() {
        const { highlights, assemblyManager } = getSession(self)
        return highlightsOnAssemblies(
          highlights,
          this.assemblyNames,
          assemblyManager,
        )
      },
      /**
       * #getter
       * checking if lgv is a 'top-level' view is used for toggling pin track
       * capability, sticky positioning
       */
      get isTopLevelView() {
        return getSession(self).views.some(r => r.id === self.id)
      },
      /**
       * #getter
       * only uses sticky view headers when it is a 'top-level' view and
       * session allows it
       */
      get stickyViewHeaders() {
        return (
          getSession(self).stickyViewHeaders === true && this.isTopLevelView
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The census entry for this view: the tracks it holds itself.
       */
      get ownTracks() {
        return [...self.tracks]
      },
      /**
       * #getter
       * See `BaseViewModel.rendersDisplays`.
       */
      get rendersDisplays() {
        return !self.scalebarOnly
      },
      /**
       * #getter
       * Assembly name captioning the scalebar ahead of its refName labels, or
       * undefined. A container view opts its sub-views in by exposing
       * showAssemblyNameInSubviewScalebar.
       */
      get scalebarDisplayPrefix() {
        const parent = hasParent(self, 2)
          ? getParent<{ showAssemblyNameInSubviewScalebar?: boolean }>(self, 2)
          : undefined
        return parent?.showAssemblyNameInSubviewScalebar
          ? self.assemblyDisplayNames[0]
          : undefined
      },
      /**
       * #method
       * What a container view adds to the menu on a chromosome's name, through
       * a subviewRefNameMenuItems of its own.
       */
      refNameMenuItems(refName: string): MenuItem[] {
        const parent = hasParent(self, 2)
          ? getParent<{
              subviewRefNameMenuItems?: (
                view: { id: string },
                refName: string,
              ) => MenuItem[]
            }>(self, 2)
          : undefined
        return parent?.subviewRefNameMenuItems?.(self, refName) ?? []
      },
      /**
       * #getter
       */
      get assembliesNotFound() {
        const { assemblyManager } = getSession(self)
        return assembliesNotFoundMessage(assemblyManager, self.assemblyNames)
      },

      /**
       * #getter
       */
      get assemblyErrors() {
        const { assemblyManager } = getSession(self)
        return assemblyErrorMessage(assemblyManager, self.assemblyNames)
      },

      /**
       * #getter
       */
      get assembliesInitialized() {
        const { assemblyManager } = getSession(self)
        return self.assemblyNames.every(
          name => assemblyManager.get(name)?.initialized,
        )
      },

      /**
       * #getter
       * the assembly named by a pending `init`, or undefined when no init is set
       */
      get initAssembly() {
        const name = this.launchAssemblyName
        return self.pendingLaunch && name !== undefined
          ? getSession(self).assemblyManager.get(name)
          : undefined
      },

      /**
       * #getter
       * The assembly a pending launch is for: the one it names, else the one the
       * view already shows.
       */
      get launchAssemblyName(): string | undefined {
        return self.pendingLaunch?.assembly ?? self.assemblyNames[0]
      },

      /**
       * #getter
       * False until the view has a measured width; a view that is not on screen
       * gets no assumed width.
       */
      get initialized() {
        if (self.volatileWidth === undefined) {
          return false
        }
        if (self.pendingLaunch) {
          const asm = this.initAssembly
          return !!(asm?.initialized && asm.regions)
        }
        return this.assembliesInitialized
      },

      /**
       * #getter
       */
      get hasDisplayedRegions() {
        return self.displayedRegions.length > 0
      },

      /**
       * #getter
       * The assembly whose load the spinner is waiting on: the one `init` names,
       * else the first displayed assembly that hasn't finished loading.
       */
      get loadingAssembly() {
        return self.pendingLaunch
          ? this.initAssembly
          : getSession(self).assemblyManager.loadingAssembly(self.assemblyNames)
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
       */
      get hasSomethingToShow() {
        return this.hasDisplayedRegions || !!self.pendingLaunch
      },

      /**
       * #getter
       * init is set but its async navigation hasn't populated displayedRegions yet.
       * Unlike dotplot's and synteny's `initPending`, false once there is something
       * on screen.
       */
      get awaitingInitNavigation() {
        return !!self.pendingLaunch && !this.hasDisplayedRegions
      },

      /**
       * #getter
       * a launch still has tracks to open, so the view's empty track list is
       * not yet the user's to fill
       */
      get awaitingInitTracks() {
        return !!self.pendingLaunch?.tracks?.length
      },

      /**
       * #getter
       * Whether to show a loading indicator instead of the import form or view
       */
      get showLoading() {
        return (
          this.hasSomethingToShow &&
          !this.error &&
          (!this.initialized || this.awaitingInitNavigation)
        )
      },

      /**
       * #getter
       * Whether to show the import form
       */
      get showImportForm() {
        return !this.hasSomethingToShow || !!this.error
      },

      /**
       * #getter
       * Is there anything to draw yet? Gate anything reading block geometry on this
       * rather than `initialized`, which is true before navigation. A failed load
       * also ends loading, so read `error` to draw it.
       */
      get ready() {
        return !this.showLoading && !this.error
      },

      /**
       * #getter
       * Like `ready`, but reports all four outcomes, for a host that draws its own
       * chrome. Its `ready` is narrower than the getter above.
       */
      get status(): ViewStatus {
        return computeViewStatus({
          error: this.error,
          hasSomethingToShow: this.hasSomethingToShow,
          loading: () => this.loading,
        })
      },

      /**
       * #getter
       */
      get scalebarHeight() {
        return SCALE_BAR_HEIGHT
      },

      /**
       * #getter
       * What TrackContainer puts *above* a track's rendering container: the gap
       * over its Paper, and the Paper's own top border when outlines are on.
       */
      get trackLeadingChrome() {
        return (
          TRACK_TOP_GAP + (self.showTrackOutlines ? TRACK_OUTLINE_BORDER : 0)
        )
      },

      /**
       * #getter
       * ...and what it puts below: the resize divider, plus the matching bottom
       * border.
       */
      get trackTrailingChrome() {
        return (
          RESIZE_HANDLE_HEIGHT +
          (self.showTrackOutlines ? TRACK_OUTLINE_BORDER : 0)
        )
      },

      /**
       * #getter
       * A track's full cost beyond its display height. The track label is not
       * counted: it is measured into `trackLabelBands`.
       */
      get trackChromeHeight() {
        return this.trackLeadingChrome + this.trackTrailingChrome
      },

      /**
       * #getter
       * the session's LinearGenomeView this view is a close-up of, while it is
       * shown at the same width
       */
      get zoomSource() {
        const { zoomOf, volatileWidth } = self
        const source = zoomOf
          ? getSession(self)
              .views.filter(isZoomLinkable)
              .find(v => v.id === zoomOf)
          : undefined
        return source &&
          !source.minimized &&
          volatileWidth !== undefined &&
          source.volatileWidth === volatileWidth
          ? source
          : undefined
      },

      /**
       * #getter
       */
      get headerHeight() {
        if (!self.showHeader) {
          return 0
        } else if (!self.showHeaderOverview) {
          return HEADER_BAR_HEIGHT
        } else {
          return HEADER_BAR_HEIGHT + HEADER_OVERVIEW_HEIGHT
        }
      },

      /**
       * #method
       * rendered height of a single track, using a fixed height when minimized
       */
      trackHeight(track: (typeof self.tracks)[number]) {
        return track.minimized
          ? MINIMIZED_TRACK_HEIGHT
          : track.activeDisplay.height
      },

      /**
       * #method
       * the measured in-flow label band above a track's rendering container,
       * 0 until TrackContainer has measured one or when no label is in flow
       */
      trackLabelBand(track: (typeof self.tracks)[number]) {
        return self.trackLabelBands.get(track.configuration.trackId) ?? 0
      },

      /**
       * #getter
       */
      get trackHeights() {
        return sum(self.tracks.map(t => this.trackHeight(t)))
      },

      /**
       * #getter
       */
      get trackHeightsWithChrome() {
        return (
          this.trackHeights +
          self.tracks.length * this.trackChromeHeight +
          sum(self.tracks.map(t => this.trackLabelBand(t)))
        )
      },

      /**
       * #getter
       */
      get height() {
        if (self.scalebarOnly) {
          return this.headerHeight + this.scalebarHeight
        }
        return (
          this.trackHeightsWithChrome +
          this.headerHeight +
          this.scalebarHeight +
          (self.tracks.length && self.isTopLevelView
            ? RESIZE_ALL_HANDLE_HEIGHT
            : 0)
        )
      },

      /**
       * #getter
       * The display height of each track a whole-stack resize moves, by track
       * instance id: every shown track that is not minimized.
       */
      get resizableTrackHeights() {
        return new Map(
          self.tracks
            .filter(t => !t.minimized)
            .map(t => [t.id, t.activeDisplay.height] as const),
        )
      },

      /**
       * #method
       * Y offset in pixels from the top of the view where a track's rendering
       * container starts, including measured label bands. Returns `undefined` if the
       * track is not present.
       */
      getTrackYOffset(trackId: string) {
        return this.trackYOffsets.get(trackId)
      },

      /**
       * #getter
       * `getTrackYOffset` for every shown track, by trackId, from one walk
       */
      get trackYOffsets() {
        const offsets = new Map<string, number>()
        let y =
          this.headerHeight + this.scalebarHeight + this.trackLeadingChrome
        for (const t of [...self.pinnedTracks, ...self.unpinnedTracks]) {
          y += this.trackLabelBand(t)
          offsets.set(t.configuration.trackId, y)
          y += this.trackHeight(t) + this.trackChromeHeight
        }
        return offsets
      },

      /**
       * #method
       * the pinned or unpinned sibling list a track renders within; move
       * up/down/top/bottom reorder inside this section
       */
      trackSection(id: string) {
        return self.tracks.find(t => t.id === id)?.pinned
          ? self.pinnedTracks
          : self.unpinnedTracks
      },

      /**
       * #getter
       */
      get totalBp() {
        return sum(self.displayedRegions.map(r => r.end - r.start))
      },

      /**
       * #getter
       */
      get fitBpPerPx() {
        if (this.totalBp === 0 || self.width === 0) {
          return 1
        }
        // floored so maxBpPerPx cannot go under minBpPerPx and invert zoomTo's clamp
        return Math.max(
          this.minBpPerPx,
          this.totalBp / (self.width * SHOW_ALL_REGIONS_FILL),
        )
      },

      /**
       * #getter
       * The zoom-out limit: the fit for this view's regions, unless a container
       * holds it on a coarser shared scale.
       */
      get maxBpPerPx() {
        return Math.max(this.fitBpPerPx, this.sharedFitBpPerPx)
      },

      /**
       * #getter
       * The zoom-out ceiling a containing comparative view holds this row to, or 0
       * for none.
       */
      get sharedFitBpPerPx() {
        const fit = sharedScaleContainerOf(self)?.sharedFit
        return fit?.answered ? fit.bpPerPx : 0
      },

      /**
       * #getter
       */
      get minBpPerPx() {
        return MIN_BP_PER_PX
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
        if (this.assembliesNotFound) {
          return this.assembliesNotFound
        }
        if (self.pendingLaunch) {
          if (!this.launchAssemblyName) {
            return 'LinearGenomeView init needs an "assembly"'
          }
          const asm = this.initAssembly
          if (!asm) {
            return `Assembly ${this.launchAssemblyName} not found`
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
      get maxOffset() {
        return offsetBounds(this.displayedRegionsTotalPx, self.width).max
      },

      /**
       * #getter
       */
      get minOffset() {
        return offsetBounds(this.displayedRegionsTotalPx, self.width).min
      },

      /**
       * #getter
       * Whether the displayed regions read left-to-right, right-to-left, or
       * some of each.
       */
      get displayedRegionsOrientation() {
        return regionsOrientation(self.displayedRegions)
      },

      /**
       * #getter
       */
      get displayedRegionsTotalPx() {
        return self.bpPerPx === 0 ? 0 : this.totalBp / self.bpPerPx
      },

      /**
       * #getter
       */
      get trackMap() {
        const map = new Map<string, (typeof self.tracks)[number]>()
        for (const track of self.tracks) {
          map.set(track.configuration.trackId, track)
        }
        return map
      },

      /**
       * #method
       */
      getTrack(id: string) {
        return this.trackMap.get(canonicalTrackId(getSession(self), id))
      },

      /**
       * #method
       * displayId of the active (shown) display for a track in this view
       */
      getActiveDisplayId(trackId: string): string | undefined {
        return this.getTrack(trackId)?.activeDisplay.configuration.displayId
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Dismiss the search picker without choosing a place.
       */
      closeSearchPicker() {
        self.searchPicker = undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       */
      setShowTrackOutlines(arg: boolean) {
        self.trackOutlines.show = arg
        localStorageSetBoolean('lgv-showTrackOutlines', arg)
      },
      /**
       * #action
       */
      setScrollZoom(flag: boolean) {
        getSession(self).setScrollZoom(flag)
      },
      /**
       * #action
       */
      setTranslationFrame(flag: boolean) {
        self.translation.frame = flag
        localStorageSetBoolean('lgv-colorByFrame', flag)
      },
      /**
       * #action
       */
      setTranslationAminoAcids(flag: boolean) {
        self.translation.aminoAcids = flag
        localStorageSetBoolean('lgv-showAminoAcids', flag)
      },
      /**
       * #action
       */
      setShowCytobands(flag: boolean) {
        self.cytobands.show = flag
        localStorageSetBoolean('lgv-showCytobands', flag)
      },
      /**
       * #action
       */
      setTrackLabelBand(trackId: string, band: number) {
        if (band === 0) {
          self.trackLabelBands.delete(trackId)
        } else {
          self.trackLabelBands.set(trackId, band)
        }
      },
      /**
       * #action
       */
      setTrackLabelRight(trackId: string, right: number) {
        if (right > 0) {
          self.trackLabelRights.set(trackId, right)
        } else {
          self.trackLabelRights.delete(trackId)
        }
      },
      /**
       * #action
       */
      setScrollPortExcess(px: number | undefined) {
        self.scrollPortExcess = px
      },
      /**
       * #action
       * Grow or shrink every unminimized track by `distance` px in all, in
       * proportion to its height above the display minimum. `from` is the heights to
       * scale; a drag passes its starting heights. Returns how far the stack moved.
       */
      resizeTracks(distance: number, from = self.resizableTrackHeights) {
        const tracks = self.tracks.filter(t => !t.minimized && from.has(t.id))
        const start = tracks.map(t => from.get(t.id)!)
        const next = scaleBandHeights(start, distance, MIN_DISPLAY_HEIGHT)
        for (const [i, track] of tracks.entries()) {
          const display = track.activeDisplay
          const delta = next[i]! - display.height
          if (delta !== 0) {
            display.resizeHeight(delta)
          }
        }
        return sum(next) - sum(start)
      },
      /**
       * #action
       * Give a view that holds no window one from its measured width, as part of
       * the undo step it is on: an undo back past the first measure would
       * otherwise leave the view with no window.
       */
      adoptWindow() {
        const width = self.volatileWidth ?? 0
        if (width > 0 && self.windowWidthBp <= 0) {
          joinStep(self, () => {
            self.windowWidthBp = (self.legacyBpPerPx || 1) * width
            self.legacyBpPerPx = 0
          })
        }
      },
      /**
       * #action
       * A resize keeps the window in bp, so `bpPerPx` follows the new width.
       */
      setWidth(newWidth: number) {
        const unmeasured = self.bpPerPx <= 0
        self.volatileWidth = newWidth
        this.adoptWindow()
        if (unmeasured && self.bpPerPx > 0) {
          // a restored snapshot's consumers would otherwise fetch at 1 bp/px until the blocks settle
          self.coarseBpPerPx = self.bpPerPx
          self.coarseOffsetPx = self.offsetPx
        }
      },
      /**
       * #action
       */
      setError(error: unknown) {
        self.volatileError = error
      },
      /**
       * #action
       */
      setIsScalebarRefNameMenuOpen(isOpen: boolean) {
        self.isScalebarRefNameMenuOpen = isOpen
      },
      /**
       * #action
       */
      setShowHeader(show: boolean) {
        setConf(self.header, 'show', show)
      },
      /**
       * #action
       */
      setShowHeaderOverview(show: boolean) {
        setConf(self.header, ['overview', 'show'], show)
      },
      /**
       * #action
       */
      setShowEmptyMessage(show: boolean) {
        setConf(self.emptyMessage, 'show', show)
      },
      /**
       * #action
       * v4's name, which plugins call; use `setShowHeader`
       */
      setHideHeader(hide: boolean) {
        this.setShowHeader(!hide)
      },
      /**
       * #action
       * v4's name, which plugins call; use `setShowHeaderOverview`
       */
      setHideHeaderOverview(hide: boolean) {
        this.setShowHeaderOverview(!hide)
      },
      /**
       * #action
       * v4's name, which plugins call; use `setShowEmptyMessage`
       */
      setHideNoTracksActive(hide: boolean) {
        this.setShowEmptyMessage(!hide)
      },
      /**
       * #action
       */
      setScalebarOnly(b: boolean) {
        self.scalebarOnly = b
      },
      /**
       * #action
       */
      setAxisGrid(grid: boolean) {
        self.axis = cast({ ...getSnapshot(self.axis), grid })
      },
      /**
       * #action
       * set temporary vertical guides (e.g., for LD display hover)
       */
      setVolatileGuides(guides: VolatileGuide[]) {
        self.volatileGuides = guides
      },
      /**
       * #action
       */
      scrollTo(offsetPx: number) {
        const newOffsetPx = clamp(offsetPx, self.minOffset, self.maxOffset)
        self.windowStartBp = newOffsetPx * self.bpPerPx
        return newOffsetPx
      },

      /**
       * #action
       * `scrollTo`'s bp-space twin: place the window's left edge at a linearized bp
       * coordinate, clamped to the same scroll limits.
       */
      scrollToBp(startBp: number) {
        const { bpPerPx } = self
        if (bpPerPx > 0) {
          self.windowStartBp = clamp(
            startBp,
            self.minOffset * bpPerPx,
            self.maxOffset * bpPerPx,
          )
        }
        return self.windowStartBp
      },

      /**
       * #action
       */
      zoomTo(bpPerPx: number, offset = self.width / 2) {
        const newBpPerPx = clamp(bpPerPx, self.minBpPerPx, self.maxBpPerPx)
        const oldBpPerPx = self.bpPerPx
        if (Math.abs(oldBpPerPx - newBpPerPx) >= BP_PER_PX_EPSILON) {
          // Anchor the base under the cursor in bp; a round trip through pixels drifts
          // a little every zoom frame.
          const anchorBp = self.windowStartBp + offset * oldBpPerPx
          self.windowWidthBp = newBpPerPx * self.width
          if (self.displayedRegions.length) {
            this.scrollToBp(anchorBp - offset * newBpPerPx)
          }
        }
        return self.bpPerPx
      },

      /**
       * #action
       * sets offsets of rubberband, used in the get sequence dialog can call
       * view.getSelectedRegions(view.leftOffset,view.rightOffset) to compute
       * the selected regions from the offsets
       */
      setOffsets(left?: BpOffset, right?: BpOffset) {
        self.leftOffset = left
        self.rightOffset = right
      },

      /**
       * #action
       * Raise the picker over search results that name more than one place.
       * @param onPick - where a picked result lands; by default it navigates
       * there and shows the track its index came from
       */
      setSearchResults(
        searchResults: BaseResult[],
        searchQuery: string,
        assemblyName: string,
        onPick: (result: BaseResult) => Promise<unknown> = result =>
          navToOption({
            option: result,
            model: self as LinearGenomeViewModel,
            assemblyName,
          }),
      ) {
        const hits = searchHitsOf(
          self as LinearGenomeViewModel,
          searchResults,
          searchQuery,
          assemblyName,
          onPick,
        )
        const picker: SearchPickerState = {
          ...hits,
          pick: async id => {
            await hits.pick(id)
            if (isAlive(self) && self.searchPicker === picker) {
              self.closeSearchPicker()
            }
          },
        }
        self.searchPicker = picker
      },

      /**
       * #action
       * Search the view's assembly by name, for a host listing the hits itself.
       */
      async search(
        query: string,
        opts?: { signal?: AbortSignal },
      ): Promise<SearchHits> {
        const assemblyName = self.assemblyNames[0] ?? self.launchAssemblyName
        if (!assemblyName) {
          throw new Error('the view has no assembly to search yet')
        }
        const results = await fetchResults({
          session: getSession(self),
          queryString: query,
          assemblyName,
          signal: opts?.signal,
        })
        return searchHitsOf(
          self as LinearGenomeViewModel,
          results,
          query,
          assemblyName,
          result =>
            navToOption({
              option: result,
              model: self as LinearGenomeViewModel,
              assemblyName,
            }),
        )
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
        const before = self.tracks.length
        const track = showTrackGeneric(
          self,
          trackId,
          initialSnapshot,
          displayInitialSnapshot,
          inlineConf,
        )
        if (self.tracks.length > before) {
          self.scalebarOnly = false
        }
        return track
      },
      /**
       * #action
       */
      hideTrack(trackId: string) {
        return hideTrackGeneric(self, trackId)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Resize every unminimized track so the view is exactly as tall as the
       * scroll port it sits in. Does nothing until the view has measured one.
       */
      fitTracksToWindow() {
        if (self.scrollPortExcess) {
          self.resizeTracks(-self.scrollPortExcess)
        }
      },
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
       * Replace the highlights `highlights` reads, each written as the launch
       * spec's `highlight` writes one: a locstring, or an object whose
       * `assemblyName` defaults to the view's. Throws on one that names no
       * region, writing none.
       */
      setHighlights(highlights: readonly (string | HighlightInput)[]) {
        const assemblyName =
          self.assemblyNames[0] ?? self.launchAssemblyName ?? ''
        getSession(self).setHighlights(
          highlights.map(h => {
            const highlight = readHighlight(self, h, assemblyName)
            if (!highlight) {
              throw new Error(`not a region to highlight: ${JSON.stringify(h)}`)
            }
            return highlight
          }),
        )
      },
      /**
       * #action
       * Show files from the user's disk as session tracks, one per data file with
       * its index. Adds nothing when one file has no known type. Resolves the new
       * tracks' ids.
       */
      async showFiles(files: readonly File[]): Promise<string[]> {
        return showFiles(self as LinearGenomeViewModel, files)
      },
    }))
    .views(self => ({
      /**
       * #method
       * The shown track a move action means, given a track model `id` or a
       * `trackId`. Returns the argument unchanged when nothing shown matches.
       */
      trackModelId(idOrTrackId: string) {
        return (
          (
            self.tracks.find(t => t.id === idOrTrackId) ??
            self.getTrack(idOrTrackId)
          )?.id ?? idOrTrackId
        )
      },
    }))
    .actions(self => {
      function shownIndex(idOrTrackId: string) {
        const id = self.trackModelId(idOrTrackId)
        const index = self.tracks.findIndex(track => track.id === id)
        if (index === -1) {
          throw new Error(
            `No shown track has id or trackId "${idOrTrackId}" — the view's tracks are ${self.tracks.map(t => t.configuration.trackId).join(', ') || 'none'}`,
          )
        }
        return index
      }

      /**
       * #action
       * Move one shown track to another's position; each is a track model id
       * or a trackId.
       */
      function moveTrack(moving: string, target: string) {
        const oldIndex = shownIndex(moving)
        const newIndex = shownIndex(target)
        const tracks = self.tracks.filter((_, idx) => idx !== oldIndex)
        tracks.splice(newIndex, 0, self.tracks[oldIndex]!)
        self.tracks = cast(tracks)
      }

      function moveWithinSection(
        idOrTrackId: string,
        pick: <T>(section: T[], index: number) => T | undefined,
      ) {
        const moving = self.tracks[shownIndex(idOrTrackId)]!
        const section = self.trackSection(moving.id)
        const target = pick(section, section.indexOf(moving))
        if (target && target !== moving) {
          moveTrack(moving.id, target.id)
        }
      }

      return {
        moveTrack,
        /**
         * #action
         */
        moveTrackDown(idOrTrackId: string) {
          moveWithinSection(idOrTrackId, (section, i) => section[i + 1])
        },
        /**
         * #action
         */
        moveTrackUp(idOrTrackId: string) {
          moveWithinSection(idOrTrackId, (section, i) => section[i - 1])
        },
        /**
         * #action
         */
        moveTrackToTop(idOrTrackId: string) {
          moveWithinSection(idOrTrackId, section => section[0])
        },
        /**
         * #action
         */
        moveTrackToBottom(idOrTrackId: string) {
          moveWithinSection(idOrTrackId, section => section.at(-1))
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       */
      toggleTrack(trackId: string) {
        return self.hideTrack(trackId) ? false : !!self.showTrack(trackId)
      },
      /**
       * #action
       * toggleTrack with launchTrack's loading behavior
       */
      async launchToggleTrack(trackId: string) {
        return launchToggleTrackGeneric(self, trackId)
      },

      /**
       * #action
       */
      setTrackLabels(setting: ViewTrackLabelMode) {
        self.trackLabels = setting
        localStorageSetItem('lgv-trackLabels', setting)
      },

      /**
       * #action
       */
      setShowCenterLine(b: boolean) {
        self.centerLine.show = b
        localStorageSetBoolean('lgv-showCenterLine', b)
      },

      /**
       * #action
       */
      activateTrackSelector() {
        const { session, selector } = openTrackSelectorWidget(self)
        session.showWidget(selector)
        return selector
      },

      /**
       * #action
       */
      toggleTrackSelector() {
        const wasVisible = isTrackSelectorVisible(self)
        const { session, selector } = openTrackSelectorWidget(self)
        if (wasVisible) {
          session.hideWidget(selector)
        } else {
          session.showWidget(selector)
        }
        return selector
      },

      /**
       * #action
       */
      horizontalScroll(distance: number) {
        const oldOffsetPx = self.offsetPx
        const newOffsetPx = self.scrollTo(self.offsetPx + distance)
        return newOffsetPx - oldOffsetPx
      },

      /**
       * #action
       */
      setDraggingTrackId(idx?: string) {
        self.draggingTrackId = idx
        if (idx === undefined) {
          self.lastTrackDragY = undefined
        }
      },

      /**
       * #action
       * called while dragging a track over the track at `targetId`; reorders
       * once the cursor has moved far enough (see shouldSwapTracks) to avoid
       * jitter when a short track is dragged over a tall one
       */
      onTrackDragOver(targetId: string, currentY: number) {
        const { draggingTrackId } = self
        if (draggingTrackId !== undefined && draggingTrackId !== targetId) {
          const draggingIdx = self.tracks.findIndex(
            t => t.id === draggingTrackId,
          )
          const targetIdx = self.tracks.findIndex(t => t.id === targetId)
          if (draggingIdx !== -1 && targetIdx !== -1) {
            const movingDown = targetIdx > draggingIdx
            if (shouldSwapTracks(self.lastTrackDragY, currentY, movingDown)) {
              self.lastTrackDragY = currentY
              self.moveTrack(draggingTrackId, targetId)
            }
          }
        }
      },

      /**
       * #action
       */
      setLaunch(launch?: LaunchInput<InitState>) {
        self.launch = launch
      },
    }))
    .views(self => ({
      /**
       * #method
       * Returns the regions the user selected with the
       * rubberband
       *
       * @param leftOffset - `object as {start, end, index, offset}`, offset = start
       * of user drag
       * @param rightOffset - `object as {start, end, index, offset}`,
       * offset = end of user drag
       * @returns array of Region[]
       */
      getSelectedRegions(leftOffset?: BpOffset, rightOffset?: BpOffset) {
        if (!leftOffset || !rightOffset) {
          return []
        }
        const layout = {
          displayedRegions: self.displayedRegions,
          bpPerPx: self.bpPerPx,
          offsetPx: self.offsetPx,
          width: self.width,
          minimumBlockWidth: self.minimumBlockWidth,
        }
        const { bpPerPx, offsetPx: rawOffsetPx } = computeMoveToLayout(
          layout,
          leftOffset,
          rightOffset,
        )
        const { min, max } = offsetBounds(self.totalBp / bpPerPx, self.width)
        const offsetPx = clamp(rawOffsetPx, min, max)
        return wholeBaseRegions(
          calculateDynamicBlocks({
            ...layout,
            bpPerPx,
            offsetPx,
          }).contentBlocks,
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get showsWholeChromosome() {
        const { displayedRegions } = self
        const region =
          displayedRegions.length === 1 ? displayedRegions[0] : undefined
        const full = region
          ? getSession(self)
              .assemblyManager.get(region.assemblyName)
              ?.getRegionForRefName(region.refName)
          : undefined
        return region && full
          ? region.start === full.start && region.end === full.end
          : false
      },
      /**
       * #getter
       * an ideogram only reads correctly against an entire chromosome that has
       * bands; UCSC files give every other sequence one placeholder `gneg` row
       */
      get canShowCytobands() {
        const region = self.displayedRegions[0]
        return (
          this.showsWholeChromosome &&
          !!region &&
          cytobandsFor(
            getSession(self).assemblyManager.get(region.assemblyName),
            region.refName,
          ).some(({ stain }) => stain !== 'gneg')
        )
      },
      /**
       * #getter
       * the `showCytobands` setting gated by whether cytobands can be shown and by
       * the header and its overview being on
       */
      get effectiveShowCytobands() {
        return (
          this.canShowCytobands &&
          self.showCytobands &&
          self.showHeader &&
          self.showHeaderOverview
        )
      },
      /**
       * #getter
       * the cytoband is displayed to the right of the chromosome name, and
       * that offset is calculated manually with this method
       */
      get cytobandOffset() {
        return this.effectiveShowCytobands
          ? cytobandLabelGutterWidth(self.displayedRegions[0]?.refName || '')
          : 0
      },
      /**
       * #getter
       */
      get isTrackSelectorOpen() {
        return isTrackSelectorVisible(self)
      },
    }))
    .views(self => ({
      /**
       * #method
       * return the view menu items
       */
      menuItems(): MenuItem[] {
        return buildMenuItems(self as LinearGenomeViewModel)
      },
      /**
       * #method
       * the view menu's Highlights submenu; extend this to add a row there
       */
      highlightsSubMenuItems(): MenuItem[] {
        return buildHighlightsSubMenuItems(self as LinearGenomeViewModel)
      },
      /**
       * #method
       * what a plugin can start from the selected region. Extend this rather than
       * `rubberBandMenuItems` so the entries collect under the "Launch" submenu.
       */
      rubberBandLaunchMenuItems(): MenuItem[] {
        return []
      },
      /**
       * #getter
       * geometry of the overview scalebar
       */
      get overviewLayout(): ViewLayout {
        return createOverviewLayout({
          displayedRegions: self.displayedRegions,
          width: self.width - self.cytobandOffset,
          minimumBlockWidth: self.minimumBlockWidth,
        })
      },
    }))
    .views(self => {
      let currentlyCalculatedStaticBlocks: BlockSet | undefined
      let coverageLeftPx = 0
      let coverageRightPx = 0
      let prevBpPerPx: number | undefined
      let prevWidth: number | undefined
      let prevDisplayedRegions: typeof self.displayedRegions | undefined
      return {
        /**
         * #getter
         * static blocks avoid re-rendering on a sideways scroll: old blocks are
         * dropped and new ones made at the edges, and tracks may render their data per
         * block
         */
        get staticBlocks() {
          const { offsetPx, bpPerPx, width, displayedRegions } = self

          if (
            currentlyCalculatedStaticBlocks !== undefined &&
            bpPerPx === prevBpPerPx &&
            width === prevWidth &&
            displayedRegions === prevDisplayedRegions &&
            offsetPx >= coverageLeftPx &&
            offsetPx + width <= coverageRightPx
          ) {
            return currentlyCalculatedStaticBlocks
          }

          const newBlocks = calculateStaticBlocks(self)
          if (
            currentlyCalculatedStaticBlocks === undefined ||
            bpPerPx !== prevBpPerPx ||
            width !== prevWidth ||
            !sameBlockKeys(
              currentlyCalculatedStaticBlocks.blocks,
              newBlocks.blocks,
            )
          ) {
            currentlyCalculatedStaticBlocks = newBlocks
          }

          // content blocks only: including padding would let the fast path return stale blocks
          const cBlocks = currentlyCalculatedStaticBlocks.contentBlocks
          if (cBlocks.length > 0) {
            const last = cBlocks[cBlocks.length - 1]!
            coverageLeftPx = cBlocks[0]!.offsetPx
            coverageRightPx = last.offsetPx + last.widthPx
          }

          prevBpPerPx = bpPerPx
          prevWidth = width
          prevDisplayedRegions = displayedRegions
          return currentlyCalculatedStaticBlocks
        },
        /**
         * #getter
         * dynamic blocks represent the exact coordinates of the currently
         * visible genome regions on the screen
         */
        get dynamicBlocks() {
          return calculateDynamicBlocks(self)
        },
        /**
         * #getter
         * all overview scalebar blocks (content + elided), laid out on the
         * overviewLayout
         */
        get overviewBlocks() {
          return calculateDynamicBlocks(self.overviewLayout).blocks
        },
        /**
         * #getter
         * leading/trailing pixel span of the visible regions projected onto the
         * overviewLayout, elided regions included
         */
        get overviewRegionPxSpan() {
          return getOverviewRegionPxSpan({
            overview: self.overviewLayout,
            bpPerPx: self.bpPerPx,
            blocks: this.dynamicBlocks.blocks,
          })
        },
        /**
         * #getter
         * The x shift that maps the **staticBlocks frame** (used by `gridlineTicks`,
         * `scalebarLabels` and `paddingSpans`) onto the viewport:
         * `translateX(view.staticBlocksTranslateX)` on one container. Subtract here in
         * float64: genome pixel offsets such as `-view.offsetPx` are too large for CSS
         * and misplace content.
         */
        get staticBlocksTranslateX() {
          return this.staticBlocks.offsetPx - self.offsetPx
        },
        /**
         * #getter
         * Gridline tick positions (x relative to the staticBlocks frame),
         * derived from staticBlocks + bpPerPx
         */
        get gridlineTicks() {
          const { blocks, offsetPx: firstBlockOffset } = this.staticBlocks
          return getGridlineTicks({
            blocks,
            firstBlockOffset,
            bpPerPx: self.bpPerPx,
          })
        },
        /**
         * #getter
         * Scalebar coordinate labels (x in the staticBlocks frame + display text),
         * aligned with `gridlineTicks`. A run that can hold too few labels to make a
         * ruler goes unnumbered.
         */
        get scalebarLabels() {
          const { blocks, offsetPx: firstBlockOffset } = this.staticBlocks
          return getScalebarLabels({
            blocks,
            firstBlockOffset,
            bpPerPx: self.bpPerPx,
            orientation: self.displayedRegionsOrientation,
          })
        },
        /**
         * #getter
         * The bold refName labels drawn along the scalebar, as plain data:
         * `{key, refName, displayedRegionIndex, lastDisplayedRegionIndex, sticky,
         * transform, maxWidth, paddingLeft, text}`, one per run of same-refName regions
         * plus a sticky one. Unlike `gridlineTicks`, `transform` is a screen x, already
         * net of `offsetPx`.
         */
        get scalebarRefNameLabels() {
          return getScalebarRefNameLabels({
            blocks: this.staticBlocks.blocks,
            offsetPx: self.offsetPx,
            prefix: self.scalebarDisplayPrefix,
            orientation: self.displayedRegionsOrientation,
          })
        },
        /**
         * #getter
         * Every span along the row that is not track data, in the staticBlocks frame:
         * `seam` (bar at a region's right edge), `elided` (too narrow to draw) and
         * `boundary` (past the first or last region).
         */
        // spelled out rather than `PaddingSpan`, so the API docs show the field names
        get paddingSpans(): readonly {
          key: string
          x: number
          width: number
          kind: 'seam' | 'elided' | 'boundary'
        }[] {
          const { blocks, offsetPx: firstBlockOffset } = this.staticBlocks
          return getPaddingSpans(blocks, firstBlockOffset)
        },
        /**
         * #getter
         * Integer-rounded sum of all visible block widths. Use view.width for SVG clip
         * rects and this for paint canvas sizing.
         */
        get totalWidthPx(): number {
          return Math.round(this.dynamicBlocks.totalWidthPx)
        },
        /**
         * #getter
         * Like totalWidthPx but excluding inter-region boundary blocks
         */
        get totalWidthPxWithoutBorders(): number {
          return Math.round(this.dynamicBlocks.totalWidthPxWithoutBorders)
        },
        /**
         * #getter
         */
        get visibleBp() {
          return this.dynamicBlocks.totalBp
        },

        /**
         * #getter
         * Whether any part of a displayed region falls inside the viewport
         */
        get hasVisibleContent() {
          return this.dynamicBlocks.contentBlocks.length > 0
        },

        /**
         * #getter
         * What is on screen, as regions that address whole bases
         */
        get visibleRegions() {
          return wholeBaseRegions(this.dynamicBlocks.contentBlocks)
        },

        /**
         * #getter
         * Returns the currently visible content blocks with screen pixel
         * positions and displayedRegionIndex guaranteed
         */
        get visibleBlocks() {
          return visibleBlocksOf(
            this.dynamicBlocks.contentBlocks,
            self.offsetPx,
          )
        },
        /**
         * #getter
         * Right edge (px, viewport-relative) of the on-screen content, clamped to the
         * track. A scalar so a reader does not re-render on every pan frame, as one
         * reading `visibleBlocks` would.
         */
        get contentRightEdgePx() {
          // eslint-disable-next-line no-restricted-syntax
          return contentRightEdgePx(this.visibleBlocks, self.trackWidthPx)
        },

        /**
         * #getter
         * visibleBlocks expanded by a half-screen buffer on each side,
         * clamped to displayedRegion bounds, with integer-rounded coordinates
         */
        get bufferedVisibleRegions() {
          return bufferedVisibleRegionsOf({
            visibleBlocks: this.visibleBlocks,
            displayedRegions: self.displayedRegions,
            width: self.width,
            bpPerPx: self.bpPerPx,
          })
        },

        /**
         * #getter
         * a single "combo-locstring" representing all the regions visible on
         * the screen, each naming its assembly in a view of more than one: a
         * location naming none is read on the view's first
         */
        get visibleLocStrings() {
          return calculateVisibleLocStrings(
            this.dynamicBlocks.contentBlocks,
            self.assemblyNames.length > 1,
          )
        },

        /**
         * #getter
         * The coarse blocks once the view has settled, the live ones before that, so
         * that a throttled scan never runs over an empty set.
         */
        get settledDynamicBlocks(): ContentBlock[] {
          return self.coarseDynamicBlocks.length
            ? self.coarseDynamicBlocks
            : this.dynamicBlocks.contentBlocks
        },

        /**
         * #getter
         * The visible regions in a few words, or undefined for a view of one
         * region, or of two assemblies, which it does not name.
         * Updated every 500ms, as `coarseVisibleLocStrings` is: read off the
         * live position it would say what the settled regions do not.
         */
        get locationSummary() {
          const { assemblyManager } = getSession(self)
          const { coarseOffsetPx, coarseBpPerPx, assemblyNames } = self
          if (assemblyNames.length > 1) {
            return undefined
          }
          const [name] = assemblyNames
          const assembly = name ? assemblyManager.get(name) : undefined
          return locationSummary(
            self.coarseDynamicBlocks,
            coarseOffsetPx <= 1 &&
              coarseOffsetPx + self.width >= self.totalBp / coarseBpPerPx - 1 &&
              coversGenome(
                self.displayedRegions,
                assembly?.wholeGenomeRegions ?? [],
              ),
          )
        },
        /**
         * #getter
         * same as visibleLocStrings, but only updated every 500ms
         */
        get coarseVisibleLocStrings() {
          return calculateVisibleLocStrings(
            self.coarseDynamicBlocks,
            self.assemblyNames.length > 1,
          )
        },

        /**
         * #getter
         */
        get coarseTotalBpDisplayStr() {
          return getBpDisplayStr(self.coarseTotalBp)
        },

        /**
         * #getter
         * bp of sequence on screen, leaving out the blank margin past the
         * ends of the regions. The stored window until the view initializes.
         */
        get effectiveTotalBp() {
          return self.initialized
            ? sequenceBp(this.dynamicBlocks, self.bpPerPx)
            : self.windowWidthBp
        },

        /**
         * #getter
         */
        get effectiveTotalBpDisplayStr() {
          return getBpDisplayStr(this.effectiveTotalBp)
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       */
      setCoarseDynamicBlocks(blocks: BlockSet, bpPerPx: number) {
        // consumers diff these by reference, so an equivalent array would make them refetch
        const next = blocks.contentBlocks
        if (
          bpPerPx !== self.coarseBpPerPx ||
          !sameBlockKeys(next, self.coarseDynamicBlocks)
        ) {
          self.coarseDynamicBlocks = next
          self.coarseBpPerPx = bpPerPx
        }
        // set on every call: a scroll can move the viewport and leave the blocks the same
        self.coarseOffsetPx = self.offsetPx
        self.coarseTotalBp = sequenceBp(blocks, bpPerPx)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Bring the coarse blocks to the current viewport. Call it from any placement
       * that jumps; per-frame paths (drag, spring) must not.
       */
      settleCoarseBlocks() {
        if (self.initialized) {
          self.setCoarseDynamicBlocks(self.dynamicBlocks, self.bpPerPx)
        }
      },
    }))
    .actions(self => {
      let cancelLastSlide = () => {}
      let cancelLastZoom = () => {}

      // both animations pass `read`, so the spring yields when anything else moves the view

      /**
       * #action
       * perform animated slide
       */
      function slide(viewWidths: number) {
        let last = self.offsetPx
        const [animate, cancelAnimation] = springAnimate({
          from: self.offsetPx,
          to: self.offsetPx + self.width * viewWidths,
          read: () => self.offsetPx,
          // a relative scroll, which linked views repeat frame by frame
          write: px => {
            self.horizontalScroll(px - last)
            last = px
          },
          onFinish: () => {
            if (isAlive(self)) {
              self.settleCoarseBlocks()
            }
          },
          tension: 200,
        })
        cancelLastSlide()
        cancelLastSlide = cancelAnimation
        animate()
      }

      /**
       * #action
       * perform animated zoom
       */
      function zoom(targetBpPerPx: number) {
        cancelLastZoom()
        const effectiveTarget = clamp(
          targetBpPerPx,
          self.minBpPerPx,
          self.maxBpPerPx,
        )
        if (effectiveTarget !== self.bpPerPx) {
          const [animate, cancelAnimation] = springAnimate({
            from: self.bpPerPx,
            to: effectiveTarget,
            read: () => self.bpPerPx,
            write: bpPerPx => {
              self.zoomTo(bpPerPx)
            },
            onFinish: () => {
              if (isAlive(self)) {
                self.settleCoarseBlocks()
              }
            },
            tension: 1000,
            friction: 50,
          })
          cancelLastZoom = cancelAnimation
          animate()
        }
      }

      /**
       * #action
       * cancel an in-flight animated slide, leaving the view where it is
       */
      function cancelSlideAnimation() {
        cancelLastSlide()
      }

      /**
       * #action
       * cancel an in-flight animated zoom without changing the zoom
       */
      function cancelZoomAnimation() {
        cancelLastZoom()
      }

      return { slide, zoom, cancelSlideAnimation, cancelZoomAnimation }
    })
    .actions(self => {
      function layOutAt(width: number) {
        self.setWidth(width)
        self.settleCoarseBlocks()
      }
      return {
        /**
         * #method
         * renders the view to SVG markup, which it returns; saves it through FileSaver
         * unless `save: false`. `viewWidth` or `pageWidth` lays the view out at that
         * width for the export. One export runs at a time.
         */
        async exportSvg(opts: ExportSvgOptions = {}): Promise<string> {
          const { exportLaidOut } =
            await import('./svgcomponents/pageLayout.ts')
          return exportLaidOut(
            { node: self, views: [self] },
            opts,
            { width: () => self.width, layOutAt },
            laidOut =>
              exportViewSvg(
                self as LinearGenomeViewModel,
                laidOut,
                () => import('./svgcomponents/SVGLinearGenomeView.tsx'),
              ),
          )
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       * offset is the base-pair-offset in the displayed region, index is the
       * index of the displayed region in the linear genome view
       *
       * @param start - object as `{start, end, offset, index}`
       * @param end - object as `{start, end, offset, index}`
       */
      moveTo(start?: BpOffset, end?: BpOffset) {
        moveTo(self, start, end)
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * Place the viewport by `bpPerPx` and `offsetPx`. Prefer `setWindow`, since
       * pixels only mean something at the width they were measured at.
       */
      setNewView(bpPerPx: number, offsetPx: number) {
        self.zoomTo(bpPerPx)
        self.scrollTo(offsetPx)
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * Place the viewport by the pair it is stored as, the window's width and left
       * edge in bp. Use it to restore a captured viewport.
       */
      setWindow(windowWidthBp: number, windowStartBp: number) {
        this.setWindowFrame(windowWidthBp, windowStartBp)
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * `setWindow` without the settle, for a writer that runs per animation frame
       */
      setWindowFrame(windowWidthBp: number, windowStartBp: number) {
        // via zoomTo for its clamp
        self.zoomTo(windowWidthBp / self.width)
        self.scrollToBp(windowStartBp)
      },

      /**
       * #action
       * Replace the displayed regions, and settle the coarse blocks, which are keyed
       * by `displayedRegionIndex`.
       */
      setDisplayedRegions(regions: Region[]) {
        self.displayedRegions = cast(regions)
        // scrollTo explicitly: zoomTo skips its own when bpPerPx is already in range
        if (self.bpPerPx > 0) {
          self.zoomTo(self.bpPerPx)
          self.scrollTo(self.offsetPx)
        }
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * Re-assert `maxBpPerPx` over the current zoom after a container's shared
       * ceiling falls. Requires an `initialized` view.
       */
      clampZoomToCeiling() {
        self.zoomTo(self.bpPerPx)
        self.settleCoarseBlocks()
      },

      /**
       * #action
       */
      showAllRegions() {
        self.windowWidthBp = self.maxBpPerPx * self.width
        self.scrollTo(
          getCenteredOffsetPx(self.displayedRegionsTotalPx, self.width),
        )
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * Fit the displayed regions to the width exactly, edge to edge, where
       * `showAllRegions` leaves a margin.
       */
      fitAllRegions() {
        if (self.width) {
          self.windowWidthBp = fitAllRegionsWindow(
            self.totalBp,
            self.width,
            self.minBpPerPx,
          ).windowWidthBp
        }
        self.scrollTo(
          getCenteredOffsetPx(self.displayedRegionsTotalPx, self.width),
        )
        self.settleCoarseBlocks()
      },

      /**
       * #action
       */
      horizontallyFlip() {
        self.displayedRegions = cast(
          [...self.displayedRegions]
            .reverse()
            .map(region => ({ ...region, reversed: !region.reversed })),
        )
        self.scrollTo(self.displayedRegionsTotalPx - self.offsetPx - self.width)
        self.settleCoarseBlocks()
      },
    }))
    .actions(self => {
      function showRegionsOfAssembly(
        assemblyName: string | undefined,
        pick: (assembly: Assembly) => readonly Region[],
      ) {
        const session = getSession(self)
        const { assemblyNames } = self
        if (!assemblyName && assemblyNames.length > 1) {
          session.notify(
            `Can't perform operation with multiple assemblies currently`,
          )
        } else {
          const resolvedName = assemblyName ?? assemblyNames[0]
          const assembly = resolvedName
            ? session.assemblyManager.get(resolvedName)
            : undefined
          const regions = assembly ? pick(assembly) : []
          if (regions.length) {
            claimNavigation(self as LinearGenomeViewModel)
            self.setDisplayedRegions([...regions])
            self.showAllRegions()
          }
        }
      }
      return {
        /**
         * #action
         * the assembly's whole genome: its assembled molecules where it knows
         * them, else every region (`Assembly.wholeGenomeRegions`)
         */
        showAllRegionsInAssembly(assemblyName?: string) {
          showRegionsOfAssembly(assemblyName, a => a.wholeGenomeRegions)
        },
        /**
         * #action
         * every region of the assembly, the alt and unplaced contigs the whole
         * genome leaves out included
         */
        showEveryRegionInAssembly(assemblyName?: string) {
          showRegionsOfAssembly(assemblyName, a => a.regions ?? [])
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       * this "clears the view" and makes the view return to the import form
       */
      clearView() {
        claimNavigation(self as LinearGenomeViewModel)
        self.setDisplayedRegions([])
        self.tracks.clear()
      },

      /**
       * #action
       * Navigate to a location based on its refName and optionally start, end,
       * and assemblyName. Will not try to change displayed regions, use
       * `navToLocations` instead. Throws if the location is not entirely within a
       * displayedRegion.
       *
       * @param query - a proposed location to navigate to
       * @param grow - optional multiplier to expand the region by (e.g., 0.2
       * adds 20% padding on each side)
       */
      navTo(query: NavLocation, grow?: number) {
        this.navToMultiple([query], grow)
      },

      /**
       * #action
       * Navigate to the range from the first location's left edge to the last one's
       * right edge, without changing displayed regions (use navToLocations for
       * that). Throws if navigation is unsuccessful.
       *
       * @param locations - proposed location to navigate to
       * @param grow - optional multiplier to expand the region by (e.g., 0.2
       * adds 20% padding on each side)
       */
      navToMultiple(locations: NavLocation[], grow?: number) {
        if (
          locations.some(
            l =>
              l.start !== undefined && l.end !== undefined && l.start > l.end,
          )
        ) {
          throw new Error('found start greater than end')
        }

        const firstLocation = locations.at(0)
        const lastLocation = locations.at(-1)
        if (!firstLocation || !lastLocation) {
          return
        }

        const defaultAssemblyName = self.assemblyNames[0]!
        const { assemblyManager } = getSession(self)
        const { displayedRegions } = self
        const common = {
          assemblyManager,
          defaultAssemblyName,
          displayedRegions,
          grow,
        }
        const left = resolveNavEndpoint({
          ...common,
          location: firstLocation,
          side: 'left',
        })
        const right = resolveNavEndpoint({
          ...common,
          location: lastLocation,
          side: 'right',
        })
        claimNavigation(self as LinearGenomeViewModel)
        self.moveTo(left, right)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Replace the region list and place the viewport in one step. With no location
       * named it fits the regions edge to edge.
       */
      showRegions(regions: Region[], location?: NavLocation) {
        self.setDisplayedRegions(regions)
        if (location) {
          self.navTo(location)
        } else {
          self.fitAllRegions()
        }
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Navigate to the given locstring, will change displayed regions if
       * needed, and wait for assemblies to be initialized
       *
       * @param input - e.g. "chr1:1-100", "chr1:1-100 chr2:1-100", "chr 1 100"
       * @param optAssemblyName - (optional) the assembly name to use when
       * navigating to the locstring
       * @param grow - optional multiplier to expand the region by (e.g., 0.2
       * adds 20% padding on each side)
       * @param opts - `showHitTrack: false` keeps a text-search hit from also
       * showing the track its index was built from
       * @returns whether the view moved. A multi-hit search raises the picker
       * instead of navigating, and both resolve — see `handleSelectedRegion`.
       */
      async navToLocString(
        input: string,
        optAssemblyName?: string,
        grow?: number,
        opts?: { showHitTrack?: boolean },
      ): Promise<boolean> {
        if (!input.trim()) {
          return false
        }
        const superseded = claimNavigation(self as LinearGenomeViewModel)
        const { assemblyNames } = self
        const { assemblyManager } = getSession(self)
        const assemblyName = optAssemblyName || assemblyNames[0]!
        if (assemblyName) {
          await assemblyManager.waitForAssembly(assemblyName)
        } else if (!input.startsWith('{')) {
          throw new Error(
            self.volatileWidth === undefined
              ? `View ${self.id} has no assembly to read "${input}" against, and no measured width to navigate in: a hidden or minimized window never measures one`
              : `View ${self.id} has no assembly to read "${input}" against: pass it as navToLocString's second argument`,
          )
        }
        if (superseded()) {
          return false
        }
        return handleSelectedRegion({
          input,
          assemblyName,
          grow,
          showHitTrack: opts?.showHitTrack,
          model: self as LinearGenomeViewModel,
        })
      },

      /**
       * #action
       * Similar to `navToLocString`, but accepts a list of parsed location
       * objects instead of a locstring. Will try to perform
       * `setDisplayedRegions` if changing regions
       *
       * @param regions - array of parsed location objects
       * @param assemblyName - optional assembly name
       * @param grow - optional multiplier to expand the region by (e.g., 0.2
       * adds 20% padding on each side)
       * @returns whether the view moved: false for no regions, a closed view, or
       * one asked to go elsewhere meanwhile
       */
      async navToLocations(
        regions: ParsedLocString[],
        assemblyName?: string,
        grow?: number,
      ): Promise<boolean> {
        // an empty parse would otherwise call setDisplayedRegions([]) and blank the view
        if (regions.length === 0) {
          return false
        }
        const superseded = claimNavigation(self as LinearGenomeViewModel)
        const { assemblyManager } = getSession(self)
        // isAlive too, or a view that never mounts parks this forever
        await when(() => self.volatileWidth !== undefined || !isAlive(self))
        if (superseded() || self.volatileWidth === undefined) {
          return false
        }

        const locations = await generateLocations({
          regions,
          assemblyManager,
          assemblyName,
          grow,
        })

        if (superseded()) {
          return false
        }
        if (locations.length === 0) {
          return false
        }

        // built from parentRegion for the canonical refName, without persisting the nested parentRegion
        const spans = locations.map(
          ({ start, end, reversed, parentRegion }) => ({
            ...parentRegion,
            reversed,
            // lower bound is parentRegion.start, not 0, or navTo's containment check fails
            start: clamp(
              start ?? parentRegion.start,
              parentRegion.start,
              parentRegion.end,
            ),
            end: clamp(
              end ?? parentRegion.end,
              parentRegion.start,
              parentRegion.end,
            ),
          }),
        )
        if (locations.length === 1) {
          const { reversed, parentRegion } = locations[0]!
          self.showRegions([{ ...parentRegion, reversed }], spans[0])
        } else {
          self.showRegions(spans)
        }
        return true
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Similar to `navToLocString`, but accepts a parsed location object
       * instead of a locstring. Will try to perform `setDisplayedRegions` if
       * changing regions
       *
       * @param parsedLocString - a parsed location object with refName, start,
       * end, etc.
       * @param assemblyName - optional assembly name
       * @param grow - optional multiplier to expand the region by (e.g., 0.2
       * adds 20% padding on each side)
       */
      async navToLocation(
        parsedLocString: ParsedLocString,
        assemblyName?: string,
        grow?: number,
      ) {
        return self.navToLocations([parsedLocString], assemblyName, grow)
      },
      /**
       * #action
       * adds the region in view to the session's highlights
       */
      highlightCurrentRegion() {
        const [region] = self.visibleRegions
        if (region) {
          getSession(self).addHighlight(region)
        }
      },
      /**
       * #action
       * navigates to a highlight, zoomed out a little for context
       */
      navToHighlight(highlight: HighlightType): Promise<boolean> {
        const { assemblyName, ...region } = highlight
        return self.navToLocString(assembleLocString(region), assemblyName, 0.2)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * navigates to the most recently added highlight on this view's
       * assemblies
       */
      async navigateNewestHighlight() {
        const newest = self.highlights.at(-1)
        if (newest) {
          await self.navToHighlight(newest)
        } else {
          getSession(self).notify(
            'There are no highlights to navigate to.',
            'info',
          )
        }
      },
    }))
    .views(self => ({
      /**
       * #method
       */
      rubberBandMenuItems(): MenuItem[] {
        return buildRubberBandMenuItems(
          self as LinearGenomeViewModel,
          self.rubberBandLaunchMenuItems(),
        )
      },

      /**
       * #method
       */
      bpToPx({
        assemblyName,
        refName,
        coord,
        displayedRegionIndex,
      }: {
        assemblyName?: string
        refName: string
        coord: number
        displayedRegionIndex?: number
      }) {
        return bpToPx({
          assemblyName,
          refName,
          coord,
          displayedRegionIndex,
          self,
        })
      },

      /**
       * #getter
       * where each close-up of this view (a view whose `zoomOf` is this id)
       * sits in this view's pixels, at least a few pixels wide
       */
      get zoomMarkers(): readonly ZoomMarker[] {
        const closeUps = getSession(self)
          .views.filter(isZoomLinkable)
          .filter(
            v =>
              v.zoomOf === self.id &&
              !v.minimized &&
              v.volatileWidth !== undefined,
          )
        if (closeUps.length === 0) {
          return NO_ZOOM_MARKERS
        }
        const sourceLeft = -self.offsetPx
        const sourceRight = self.displayedRegionsTotalPx - self.offsetPx
        const toPx = (edge: {
          assemblyName: string
          refName: string
          coord: number
        }) => this.bpToPx(inViewNames(self, edge))
        return closeUps.flatMap(v => {
          const edges = visibleEdges(v.visibleBlocks)
          const left = edges ? toPx(edges.left) : undefined
          const right = edges ? toPx(edges.right) : undefined
          return edges && (left || right)
            ? [
                zoomMarker(
                  v.id,
                  left ? left.offsetPx - self.offsetPx : sourceLeft,
                  right ? right.offsetPx - self.offsetPx : sourceRight,
                ),
              ]
            : []
        })
      },

      /**
       * #getter
       * the trapezoid from this view's marker in its zoom source (top) to this
       * view's full width (bottom), in view-content pixels, while the two views are
       * the same width
       */
      get zoomConnector() {
        const marker = self.zoomSource?.zoomMarkers.find(m => m.id === self.id)
        return marker
          ? {
              top: { leftPx: marker.left, rightPx: marker.left + marker.width },
              bottom: { leftPx: 0, rightPx: self.width },
            }
          : undefined
      },

      /**
       * #method
       * Map a highlight region to its pixel position+width inside the tracks
       * container, undefined where its genome is not shown. One naming no
       * genome is placed by refName alone.
       */
      getHighlightCoords(region: HighlightRegion) {
        return getLayoutHighlightCoords(self, inViewNames(self, region))
      },

      /**
       * #getter
       * x of each highlight's chip, by its index in `highlights`: the band's left
       * edge, or past the first track's label where the two would meet
       */
      get highlightChipLefts() {
        const [first] = [...self.pinnedTracks, ...self.unpinnedTracks]
        const labels = getSession(self).highlightLabelsVisible
        return placeHighlightChips(
          self.highlights.map(h => ({
            coords: this.getHighlightCoords(h),
            label: labels ? h.label : undefined,
          })),
          first
            ? self.trackLabelRights.get(first.configuration.trackId)
            : undefined,
          self.width,
        )
      },

      /**
       * #method
       * y ranges, from the top of the highlight bands, of tracks whose display
       * sets `drawsGenomicCoordinates` to false; the bands skip them
       */
      nonGenomicTrackBands() {
        const y0 = self.headerHeight + self.scalebarHeight
        const { trackYOffsets } = self
        return [...self.pinnedTracks, ...self.unpinnedTracks].flatMap(track => {
          const top = trackYOffsets.get(track.configuration.trackId)
          return track.activeDisplay.drawsGenomicCoordinates === false &&
            top !== undefined
            ? [{ top: top - y0, height: self.trackHeight(track) }]
            : []
        })
      },

      /**
       * #method
       * like getHighlightCoords but laid out against the overview scalebar and
       * shifted by the cytoband offset
       */
      getOverviewHighlightCoords(region: HighlightRegion) {
        const coords = getLayoutHighlightCoords(
          self.overviewLayout,
          inViewNames(self, region),
        )
        return coords
          ? { ...coords, left: coords.left + self.cytobandOffset }
          : undefined
      },

      /**
       * #method
       * scrolls the view to center on the given bp. if that is not in any of
       * the displayed regions, does nothing
       *
       * @param coord - basepair at which you want to center the view
       * @param refName - refName of the displayedRegion you are centering at
       * @param displayedRegionIndex - index of the displayedRegion
       */
      centerAt(coord: number, refName: string, displayedRegionIndex?: number) {
        const centerPx = this.bpToPx({
          refName,
          coord,
          displayedRegionIndex,
        })
        if (centerPx !== undefined) {
          self.scrollTo(Math.round(centerPx.offsetPx - self.width / 2))
          self.settleCoarseBlocks()
        }
      },

      /**
       * #method
       */
      pxToBp(px: number) {
        return pxToBp(self, px)
      },

      /**
       * #getter
       */
      get centerLineInfo() {
        return self.displayedRegions.length > 0
          ? this.pxToBp(self.width / 2)
          : undefined
      },
    }))
    .actions(self => ({
      /**
       * #action
       * a region edit from the ruler's menu as one action, which a synteny
       * stack's follow reads as the reader's gesture on this row
       */
      editDisplayedRegions(edit: RegionEdit) {
        setDisplayedRegionsKeepingCenter(self, edit)
      },
    }))
    .views(self => ({
      /**
       * #method
       */
      rubberbandClickMenuItems(clickOffset: BpOffset): MenuItem[] {
        return buildRubberbandClickMenuItems(
          self as LinearGenomeViewModel,
          clickOffset,
        )
      },

      /**
       * #method
       * a highlight chip's menu rows after Dismiss; extend this to add one
       */
      highlightMenuItems(_highlight: HighlightType): MenuItem[] {
        return highlightListMenuItems(
          getSession(self),
          getEnv(self).pluginManager,
        )
      },
    }))
    .actions(self => {
      let cancelLastFlight = () => {}
      // the destination of a flight in progress: the zoom the view has committed to
      let heading: FlightViewport | undefined

      /**
       * #action
       * Animate to a window along the Van Wijk arc; the final state is the one
       * `setWindow` would produce. The flight stops when anything else moves the
       * view.
       */
      function flyTo(centerBp: number, windowWidthBp: number) {
        cancelLastFlight()
        cancelLastFlight = () => {}
        const flight = planFlight(
          {
            centerBp: self.windowStartBp + self.windowWidthBp / 2,
            windowWidthBp: self.windowWidthBp,
          },
          { centerBp, windowWidthBp },
        )
        if (flight.durationMs > 0 && self.width > 0) {
          heading = { centerBp, windowWidthBp }
          const startedAt = performance.now()
          let frameId: number | undefined
          let written: { widthBp: number; startBp: number } | undefined
          cancelLastFlight = () => {
            if (frameId !== undefined) {
              cancelAnimationFrame(frameId)
            }
          }
          function place(t: number) {
            const at = flight.at(t)
            self.setWindowFrame(
              at.windowWidthBp,
              at.centerBp - at.windowWidthBp / 2,
            )
            written = {
              widthBp: self.windowWidthBp,
              startBp: self.windowStartBp,
            }
          }
          function frame() {
            // a row can be removed mid-flight, and reads on a dead node throw
            if (isAlive(self)) {
              const moved =
                written !== undefined &&
                (self.windowWidthBp !== written.widthBp ||
                  self.windowStartBp !== written.startBp)
              if (!moved) {
                const t = (performance.now() - startedAt) / flight.durationMs
                if (t < 1) {
                  place(t)
                  frameId = requestAnimationFrame(frame)
                } else {
                  place(1)
                  self.settleCoarseBlocks()
                  heading = undefined
                }
              } else {
                heading = undefined
              }
            }
          }
          frame()
        } else {
          heading = undefined
          self.setWindow(windowWidthBp, centerBp - windowWidthBp / 2)
        }
      }

      return {
        flyTo,

        /**
         * #action
         * `centerAt`'s animated twin, at the zoom the view is already on
         */
        flyToCenter(
          coord: number,
          refName: string,
          displayedRegionIndex?: number,
        ) {
          // not `bpToPx`, which rounds to a pixel at the mid-flight zoom
          const centerBp = bpToLinearBp({
            refName,
            coord,
            displayedRegions: self.displayedRegions,
            displayedRegionIndex,
          })
          if (centerBp !== undefined) {
            flyTo(
              centerBp,
              heading ? heading.windowWidthBp : self.windowWidthBp,
            )
          }
        },

        /**
         * #action
         * A flight to a linear bp centre at the current or in-flight destination zoom,
         * widened where that is narrower than `fitWidthBp`
         */
        flyToFit(centerBp: number, fitWidthBp: number) {
          flyTo(
            centerBp,
            Math.max(
              heading ? heading.windowWidthBp : self.windowWidthBp,
              fitWidthBp,
            ),
          )
        },
      }
    })
    .actions(self => ({
      afterCreate() {
        setupKeyboardHandler(self as LinearGenomeViewModel)
      },

      afterAttach() {
        doAfterAttach(self as LinearGenomeViewModel)
      },
    }))

  return withLaunchInput(model, lgvLaunchKeys, {
    registry: pluginManager,
    materialized: snap => !!snap.displayedRegions?.length,
  })
    .preProcessSnapshot((snap: Record<string, unknown> | undefined) => {
      if (!snap) {
        return snap
      }
      // migrates keys that older saved sessions wrote
      const {
        offsetPx,
        bpPerPx,
        trackSelectorType,
        highlightsVisible,
        labelsVisible,
        ...rest
      } = snap
      return {
        // pre-window snapshots: the offset converts to bp now, bpPerPx waits for the first measure
        ...(typeof bpPerPx === 'number' &&
        bpPerPx > 0 &&
        rest.windowWidthBp === undefined
          ? {
              legacyBpPerPx: bpPerPx,
              windowStartBp:
                (typeof offsetPx === 'number' ? offsetPx : 0) * bpPerPx,
            }
          : {}),
        ...rest,
      }
    })
    .postProcessSnapshot(snap => {
      // centerLine stays out of the session; other localStorage-seeded settings
      // are always written so a share link keeps the author's
      const { centerLine, ...rest } = snap
      return rest
    })
}

export interface LinearGenomeViewStateModel extends ReturnType<
  typeof stateModelFactory
> {}
export type LinearGenomeViewModel = Instance<LinearGenomeViewStateModel>
export type LinearGenomeViewTrack = LinearGenomeViewModel['tracks'][number]

// #region registry
declare module '@jbrowse/core/PluginManager' {
  interface ViewTypeRegistry {
    LinearGenomeView: LinearGenomeViewStateModel
  }
}
// #endregion
