import { canonicalLocString } from '@jbrowse/core/TextSearch/places'
import { readConfObject } from '@jbrowse/core/configuration'
import { BaseViewModel } from '@jbrowse/core/pluggableElementTypes/models'
import { exportViewSvg } from '@jbrowse/core/svg/exportViewSvg'
import { highlightListMenuItems } from '@jbrowse/core/ui/menuItems'
import {
  assembleLocString,
  clamp,
  getBpDisplayStr,
  getEnv,
  getNotificationSink,
  getSession,
  isObject,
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
} from '@jbrowse/core/util/Base1DUtils'
import { scaleBandHeights } from '@jbrowse/core/util/bandHeight'
import { wholeBaseRegions } from '@jbrowse/core/util/blockTypes'
import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'
import calculateStaticBlocks, {
  MINIMUM_BLOCK_WIDTH,
} from '@jbrowse/core/util/calculateStaticBlocks'
import { coerceHighlight } from '@jbrowse/core/util/highlights'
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
  MINI_CONTROLS_HEIGHT,
  MINIMIZED_TRACK_HEIGHT,
  RESIZE_ALL_HANDLE_HEIGHT,
  RESIZE_HANDLE_HEIGHT,
  SCALE_BAR_HEIGHT,
  SHOW_ALL_REGIONS_FILL,
  TRACK_OUTLINE_BORDER,
  TRACK_TOP_GAP,
} from './consts.ts'
import { planFlight } from './flyTo.ts'
import { setupKeyboardHandler } from './keyboardHandler.ts'
import { lgvLaunchKeys } from './launchKeys.ts'
import {
  buildHighlightsSubMenuItems,
  buildMenuItems,
  buildRubberBandMenuItems,
  buildRubberbandClickMenuItems,
} from './menuItems.ts'
import { sharedScaleContainerOf } from './sharedScaleContainer.ts'
import { showFiles } from './showFiles.ts'
import { translationModel } from './translation.ts'
import {
  calculateVisibleLocStrings,
  cytobandLabelGutterWidth,
  expandRegion,
  fitAllRegionsWindow,
  generateLocations,
  getGridlineTicks,
  getPaddingSpans,
  getScalebarLabels,
  getScalebarRefNameLabels,
  regionsOrientation,
  sequenceBp,
  setDisplayedRegionsKeepingCenter,
} from './util.ts'
import {
  sessionTrackLabels,
  storedToggle,
  storedTrackLabels,
} from './viewPreferences.ts'
import { visibleBlocksOf } from './visibleBlocks.ts'
import { isZoomLinkable, visibleEdges, zoomMarker } from './zoomOf.ts'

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
import type { RegionEdit } from './util.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'
import type { MenuItem } from '@jbrowse/core/ui'
import type { AssemblyManager, ParsedLocString } from '@jbrowse/core/util'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { BlockSet, ContentBlock } from '@jbrowse/core/util/blockTypes'
import type { LaunchTrackOptions } from '@jbrowse/core/util/tracks'
import type { Region } from '@jbrowse/core/util/types'
import type { ViewStatus } from '@jbrowse/core/util/viewStatus'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { LinearDisplayModel } from '@jbrowse/display-kit/types'
import type { IAnyStateTreeNode, Instance } from '@jbrowse/mobx-state-tree'

/** One place a name search points at, as a picker lists it. */
export interface SearchPickerRow {
  id: string
  label: string
  /** the canonical location string, or the hit's own when the assembly is not loaded */
  location: string
  /** the name of the track the hit's index came from, or '' when the session has none */
  trackName: string
}

/**
 * A name search's hits as a host lists them: what `view.search` returns, and
 * what the picker holds.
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
 * user to choose; its `pick` also closes the picker. A host draws them however
 * it likes: the Material view shows a dialog, and `SearchPicker` in
 * `@jbrowse/display-ui/embed` a plain list.
 */
export type SearchPickerState = SearchHits

export type { PaddingSpan } from './util.ts'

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

/**
 * Calculate the offsetPx needed to center content within a viewport.
 * Returns a negative offset when content is smaller than viewport (padding on left).
 */
function getCenteredOffsetPx(contentPx: number, viewportPx: number) {
  return Math.round(contentPx / 2 - viewportPx / 2)
}

/**
 * A refName in the named assembly's canonical spelling, or unchanged when that
 * assembly is missing or unknown, so a highlight authored without one still
 * lands in a single-assembly view.
 */
function canonicalRefName(
  assemblyManager: AssemblyManager,
  assemblyName: string | undefined,
  refName: string,
) {
  const asm = assemblyName ? assemblyManager.get(assemblyName) : undefined
  return asm?.getCanonicalRefName2(refName) ?? refName
}

function canonicalHighlight(self: IAnyStateTreeNode, region: HighlightRegion) {
  const { assemblyManager } = getSession(self)
  return {
    ...region,
    refName: canonicalRefName(
      assemblyManager,
      region.assemblyName,
      region.refName,
    ),
  }
}

// bpPerPx deltas smaller than this are treated as no zoom change, avoiding
// pointless offset re-anchoring on micro-steps

const BP_PER_PX_EPSILON = 0.000001

// px of blank space a view may scroll past either end of its regions, enough to
// read as an edge and too little to lose the content
const OVERSCROLL_PX = 100

// The offsets a view can scroll to: the content edge to edge plus a little
// overscroll. Content narrower than the view collapses the range to the
// centered offset, which is what `showAllRegions` and `fitAllRegions` ask for.
function offsetBounds(contentPx: number, viewportPx: number) {
  const centered = getCenteredOffsetPx(contentPx, viewportPx)
  return contentPx > viewportPx
    ? { min: -OVERSCROLL_PX, max: contentPx - viewportPx + OVERSCROLL_PX }
    : { min: centered, max: centered }
}

/**
 * Resolve one end of a navigation range to the displayedRegion index that
 * contains it plus the bp offset into that region. `side` selects which edge of
 * the (grow-expanded) interval anchors the offset — 'left' for the range start,
 * 'right' for the range end — accounting for reversed regions. Omitted
 * start/end default to the first occurrence of the refName; containment is then
 * resolved against those raw coords, and only the region it picks bounds `grow`.
 */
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
  const refName = canonicalRefName(
    assemblyManager,
    location.assemblyName || defaultAssemblyName,
    location.refName,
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
  // grow AFTER resolving the containing region, and clamp to that region — not
  // to the first occurrence of the refName. Growing first clamped the padded
  // interval to a region that need not be the one containing it, so on a
  // duplicated refName (collapsed introns, a refName displayed twice) the
  // clamp dragged an endpoint back to the wrong region and the containment
  // search below then found nothing: `navTo(loc)` succeeded where
  // `navTo(loc, 0.2)` threw for the very same loc.
  const { start, end } = grow
    ? expandRegion(rawStart, rawEnd, grow, r.start, r.end)
    : { start: rawStart, end: rawEnd }
  const leftEdge = r.reversed ? r.end - end : start - r.start
  const rightEdge = r.reversed ? r.end - start : end - r.start
  return { index, offset: side === 'left' ? leftEdge : rightEdge }
}

// Widget id of the hierarchical track selector. One id, shared by the two
// helpers below, since `isTrackSelectorVisible` identifies the widget by id
// rather than by holding a reference to it.
const TRACK_SELECTOR_WIDGET_ID = 'hierarchicalTrackSelector'

/**
 * Add (or reuse) the hierarchical track-selector widget for this view. Returns
 * the widget alongside the (narrowed) session so callers can show/hide it.
 */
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

/**
 * Whether the drawer is showing this view's track selector right now. One
 * spelling for the `isTrackSelectorOpen` getter (which lights up the header
 * button) and for `toggleTrackSelector` (which decides hide-vs-show). The
 * widget id is shared by every view, so the selector's `view` is what says
 * whose it is.
 */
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
 * `translation`, `showCenterLine` and `trackLabels` are plain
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
         * this is a string instead of the const literal 'LinearGenomeView' to
         * reduce some typescripting strictness, but you should pass the string
         * 'LinearGenomeView' to the model explicitly
         */
        type: types.literal('LinearGenomeView') as unknown as string,

        /**
         * #property
         * Left edge of the viewport, in linearized bp — the concatenated
         * `displayedRegions` space that `offsetPx` indexes, which has no
         * inter-region padding, so the two differ only by `bpPerPx`. May be
         * negative when the view is scrolled past the left end.
         *
         * The view stores the genomic window it frames. Pixels mean nothing
         * without the width they were measured at, and a snapshot does not
         * include one. A session
         * authored in a 1000px window therefore shows the same region when
         * opened at 500px, as the same location given as a `&loc=` does: both
         * ways to share a view store intent.
         */
        windowStartBp: types.stripDefault(types.number, 0),

        /**
         * #property
         * Width of the viewport in bp. Zero means "not established yet": no
         * width has been measured, so there is nothing to divide by. The first
         * measure fills it in, and `bpPerPx` is `windowWidthBp / width` from
         * then on.
         */
        windowWidthBp: types.stripDefault(types.number, 0),

        /**
         * #property
         * Used for migration only, and permanent: share links written before the
         * window was stored contain `bpPerPx`/`offsetPx`, and there are many of
         * them.
         *
         * A snapshot written before the window was stored has `offsetPx` and
         * `bpPerPx` but not the width they were measured at, so the window they
         * framed cannot be recovered. `windowStartBp` can (it is
         * `offsetPx * bpPerPx`, no width needed); the width in bp cannot. This
         * property holds the old `bpPerPx` until the first measure, which adopts it at
         * whatever width arrives — exactly what the old code did — and clears
         * this. So an old link keeps its old behavior rather than being
         * reinterpreted, and everything authored since restores its window.
         */
        legacyBpPerPx: types.stripDefault(types.number, 0),

        /**
         * #property
         * currently displayed regions, can be a single chromosome, arbitrary
         * subsections, or the entire set of chromosomes in the genome. The entire
         * set is not advised if your assembly is very fragmented
         */
        displayedRegions: types.stripDefault(types.frozen<Region[]>(), []),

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
         * drop the header bar entirely — location box, navigation buttons and
         * overview
         */
        hideHeader: types.stripDefault(types.boolean, false),

        /**
         * #property
         * id of another LinearGenomeView in the session that this view is a
         * close-up of: the source marks this view's extent, and this view
         * draws a connector strip from that mark down to its own width
         */
        zoomOf: types.maybe(types.string),

        /**
         * #property
         * keep the header, drop the whole-chromosome overview strip below it
         */
        hideHeaderOverview: types.stripDefault(types.boolean, false),

        /**
         * #property
         * suppress the "No tracks active" placeholder, for an embed that opens
         * with no tracks on purpose
         */
        hideNoTracksActive: types.stripDefault(types.boolean, false),

        /**
         * #property
         * show the "center line". A personal preference: never in a session
         * snapshot. It, showCytobands, trackLabels, translation and
         * showTrackOutlines start from this browser's last choice, which
         * their setters record.
         */
        showCenterLine: types.optional(types.boolean, () =>
          storedToggle('lgv-showCenterLine'),
        ),

        /**
         * #property
         * whether to show the "cytobands" in the overview scale bar (the
         * resolved, capability-gated value is the `effectiveShowCytobands`
         * getter)
         */
        showCytobands: types.optional(types.boolean, () =>
          storedToggle('lgv-showCytobands'),
        ),

        /**
         * #property
         * how to display the track labels, can be "overlapping", "offset", or
         * "hidden", or empty string "" (which uses the LinearGenomeViewPlugin
         * config default). The resolved value is the `effectiveTrackLabels`
         * getter. See the LinearGenomeViewPlugin docs at
         * https://jbrowse.org/jb2/docs/config/lineargenomeviewconfigschema/ for
         * how the config is used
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
        translation: types.optional(translationModel, {}),

        /**
         * #property
         * show the track outlines
         */
        showTrackOutlines: types.optional(types.boolean, () =>
          storedToggle('lgv-showTrackOutlines'),
        ),

        /**
         * #property
         * when true, only the header and coordinate scalebar are rendered
         */
        scalebarOnly: types.stripDefault(types.boolean, false),
        /**
         * #property
         * transient launch state: the settings written on the view object that
         * need resolving before they can be view state — an assembly, a
         * location, track recipes, highlights. `preProcessSnapshot` moves them
         * here off the snapshot, the afterAttach autorun applies them and
         * clears this, so a saved session never retains it. Not written by
         * hand: author every setting directly on the view.
         */
        launch: types.frozen<LaunchInput<InitState> | undefined>(),
      }),
    )
    .volatile(() => {
      // typed locals so `unknown`/`Record` aren't narrowed to `undefined`/`{}`; inline
      // type assertions here get stripped by no-unnecessary-type-assertion
      const volatileError: unknown = undefined
      return {
        /**
         * #volatile
         * Height of each track's in-flow label band, measured by
         * TrackContainer as the rendering container's offset inside its Paper.
         * Absent (0) while the label is hidden, overlapping, or not yet
         * measured. Observable, so the offset and height getters re-derive
         * when a band changes.
         */
        trackLabelBands: observable.map<string, number>(),
        /**
         * #volatile
         * How much taller the view's box is than the scroll port it sits in,
         * in px, negative when it is shorter. Measured by the view component
         * for a top-level view; undefined until then, and for a nested one.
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
        // A real scale rather than the not-yet-measured 0, for the canvas
        // displays that lay out against it; `setWidth` seeds the true one at
        // the first measure.
        coarseBpPerPx: 1,
        /**
         * #volatile
         * the scroll offset the coarse blocks were laid out at, in px at
         * `coarseBpPerPx`: the settled viewport's left edge, which the first
         * coarse block is not while the view is scrolled before the first region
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
      // The viewport in pixels, derived from the window it frames — declared
      // ahead of every other getter so that the ~300 reads of `self.bpPerPx` /
      // `self.offsetPx` across the codebase go on resolving by name. Only the
      // writes had to move, and they are six actions below.
      /**
       * #getter
       * the launch state that still has something to apply — the gate every
       * loading and error path below reads.
       */
      get pendingLaunch() {
        return pendingLaunch(self.launch)
      },
      /**
       * #getter
       * corresponds roughly to the zoom level, base-pairs per pixel.
       *
       * Zero before a width is measured, which is the same not-yet-measured
       * sentinel `Base1DView` uses and which `displayedRegionsTotalPx` and the
       * offset getters already guard for. Reads `volatileWidth` rather than the
       * `width` getter on purpose: that one throws when unmeasured, and these
       * are read from the first render.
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
        return this.width - (self.showTrackOutlines ? 2 : 0)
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
        // `=== true` rather than a session guard: the member is optional on
        // AbstractSessionModel, and a session with no such notion (the embedded
        // products) should read as "don't pin", which is what absent gives.
        // Tested before isTopLevelView, the order the guard used to impose — a
        // session without the preference is also the one least likely to have
        // anything useful behind `views`, and there is no reason to walk it
        return (
          getSession(self).stickyViewHeaders === true && this.isTopLevelView
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The census entry for this view: the tracks it holds itself. Declared
       * rather than derived — see `BaseViewModel.ownTracks`.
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
       * undefined for none. A container view (e.g. LinearSyntenyView) opts its sub-views in by
       * exposing showAssemblyNameInSubviewScalebar; duck-typed rather than
       * matching a concrete view type so no upward plugin dependency is needed
       * and any container can opt in. A wrong nesting depth simply yields no
       * prefix — hence the hasParent guard, since getParent throws (rather than
       * returning undefined) when the view sits shallower than depth 2.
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
       * #getter
       */
      get assembliesNotFound() {
        const { assemblyManager } = getSession(self)
        const r0 = self.assemblyNames
          .filter(a => !assemblyManager.assemblyNameMap[a])
          .join(',')
        return r0 ? `Assemblies ${r0} not found` : undefined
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
       * the assembly named by a pending `init`, or undefined when no init is
       * set. `init`'s assembly isn't in `assemblyNames` yet (that derives from
       * displayedRegions, still empty pre-navigation), so init-phase readiness
       * and error checks resolve it directly through here.
       */
      get initAssembly() {
        const name = this.launchAssemblyName
        return self.pendingLaunch && name !== undefined
          ? getSession(self).assemblyManager.get(name)
          : undefined
      },

      /**
       * #getter
       * The assembly a pending launch is for: the one it names, else the one
       * the view already shows. A re-launch of a materialized view (an
       * applied snapshot writing `loc` beside the built state) need not
       * restate it; without the default the readiness gate waited on
       * `assemblyManager.get(undefined)` for good. Undefined on a fresh view
       * whose blob names none, which `error` reports.
       */
      get launchAssemblyName(): string | undefined {
        return self.pendingLaunch?.assembly ?? self.assemblyNames[0]
      },

      /**
       * #getter
       * False until the view has a measured width. A view that is not on
       * screen gets no assumed width, since a width it was never laid out at
       * is false information; a hidden or minimized window keeps it false.
       */
      get initialized() {
        if (self.volatileWidth === undefined) {
          return false
        }
        // if init is set, wait for that assembly to have regions loaded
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
       * The assembly whose load the spinner is waiting on: the one `init` names
       * before navigation (it isn't in assemblyNames yet), else the first of the
       * displayed assemblies that hasn't finished loading.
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
       * init is set but its async navigation (the afterAttach autorun) hasn't
       * populated displayedRegions yet. `initialized` can already be true here
       * (it only tracks assembly readiness), so without this the container
       * would mount over empty regions and pxToBp/hover would throw.
       *
       * **Not dotplot's or synteny's `initPending`**, which is the bare
       * `!!self.pendingLaunch` — "an init blob has not been applied" — and which those
       * views read from their `settled` gate rather than from `showLoading`.
       * This one is narrower on purpose: it closes only the window where there
       * is nothing on screen. Once navigation has produced regions the view is
       * usable and gets shown, even though `init` is still set while the tracks
       * and highlights land. Renamed away from the shared spelling because the
       * two predicates disagree exactly there, and the bare name reads as
       * theirs.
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
       * Is there anything to draw yet? The gate anything reading block geometry
       * — a ruler, a scalebar, a display — has to pass first, because
       * `width`/`staticBlocks` throw by design before the view has been
       * measured and navigated.
       *
       * Use this getter rather than `initialized`.
       * That one answers "have the assembly's regions loaded", which is only
       * the first of two async steps: navigating then populates
       * `displayedRegions`, and in the window between the two `initialized` is
       * already true while there is still nothing on screen. `showLoading`
       * folds in `awaitingInitNavigation`, the getter for exactly
       * that gap.
       *
       * `error` is the third outcome and is why this is not a bare
       * `!showLoading`: a failed assembly load also ends the loading state, so
       * that alone would mount over the wreckage. Read `error` yourself if you
       * want to draw it.
       */
      get ready() {
        return !this.showLoading && !this.error
      },

      /**
       * #getter
       * Like `ready`, but reports all four outcomes, for a
       * host that draws its own chrome and has to render all four. See
       * `computeViewStatus`, whose precedence this defers to — and note its
       * `ready` is narrower than the getter above, which is true when nothing
       * has told the view where to look.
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
       * A track's full cost beyond its display height.
       *
       * The track *label* is not counted here: an offset label is an in-flow
       * box whose height is whatever the theme renders a Paper of icon buttons
       * at, so it is measured into `trackLabelBands` per track and added by
       * `trackLabelBand` rather than derived.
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
        if (self.hideHeader) {
          return 0
        } else if (self.hideHeaderOverview) {
          return HEADER_BAR_HEIGHT
        } else {
          return HEADER_BAR_HEIGHT + HEADER_OVERVIEW_HEIGHT
        }
      },

      /**
       * #method
       * rendered height of a single track, using a fixed height when
       * minimized. Shared by trackHeights and getTrackYOffset so the two can't
       * disagree. Reads `activeDisplay` — the display TrackContainer actually
       * mounts — rather than re-picking `displays[0]`, so the view's height math
       * can't diverge from what is on screen.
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
          // taller than its ruler where the floating controls have only the
          // title bar above them, which would cover them
          return self.hideHeader && self.isTopLevelView
            ? MINI_CONTROLS_HEIGHT
            : this.headerHeight + this.scalebarHeight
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
       * Y offset (in pixels, from the top of the view) where a track's
       * rendering container starts. Walks tracks in DOM render order (pinned
       * first, then unpinned), from the same constants TrackContainer lays its
       * Paper out with. Returns `undefined` if the track is not present.
       *
       * Includes each track's measured label band, this track's own included,
       * since an in-flow label sits above the rendering container inside the
       * same Paper. Exact once TrackContainer has measured; before that it is
       * short by the unmeasured bands.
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
       * up/down/top/bottom reorder inside this section rather than the full
       * `tracks` array, since the two sections lay out independently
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
        // floored so a tiny region set cannot put maxBpPerPx under
        // minBpPerPx, which would invert the zoom slider and zoomTo's clamp
        return Math.max(
          this.minBpPerPx,
          this.totalBp / (self.width * SHOW_ALL_REGIONS_FILL),
        )
      },

      /**
       * #getter
       * The zoom-out limit. Equal to the fit for this view's regions, except
       * while a container holds it on a coarser shared scale, such as a small
       * genome next to a large one, drawn short so the two compare by length.
       *
       * The shared scale raises the limit. A bpPerPx written past the limit
       * would be undone by the first operation that clamps (a wheel tick, a
       * rubberband, a `setDisplayedRegions`), as with the dotplot's locked
       * aspect ratio turning "zoom out" into a zoom in (`axisMaxBpPerPx`).
       * Every zoom clamps against the same ceiling, so full zoom-out stops at
       * the shared scale.
       */
      get maxBpPerPx() {
        return Math.max(this.fitBpPerPx, this.sharedFitBpPerPx)
      },

      /**
       * #getter
       * The zoom-out ceiling a containing comparative view holds this row to,
       * or 0 for a standalone view, a mode that is off, and a stack that cannot
       * answer yet.
       *
       * A getter, because the number is a
       * function of every row's fit, all of which change on a resize, and a
       * stored copy would be stale by the next layout.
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
        // Check init assembly for errors (displayedRegions may be empty during init)
        if (self.pendingLaunch) {
          // `assembly` is required by InitState, but init is a frozen blob and
          // hand-authored JSON is what fills it, so the type is not a guarantee.
          // Naming the authoring mistake beats the downstream symptom, which is
          // the literal string "Assembly undefined not found".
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
       * some of each. `horizontallyFlip` reverses the order and flips every
       * region at once, so a flipped row is uniformly `reversed` and `mixed`
       * takes going out of your way — the scalebar label menu's per-region
       * "Reverse region". Read off `displayedRegions` rather than off blocks
       * because blocks cover the window and this is a fact about the row.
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
       * displayId of the active (shown) display for a track in this view, used
       * by the config editor to expand the relevant display and collapse the
       * track's other displays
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
        self.showTrackOutlines = arg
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
        self.showCytobands = flag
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
      setScrollPortExcess(px: number | undefined) {
        self.scrollPortExcess = px
      },
      /**
       * #action
       * Grow or shrink every unminimized track by `distance` px in all, each
       * by its share of the height it has above the display minimum. `from` is
       * the heights to scale, by track instance id; a drag passes the heights
       * it started with, so whole-pixel rounding does not compound frame by
       * frame. Returns how far the stack moved.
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
       * A resize keeps the window in bp, so `bpPerPx` follows the new width
       * and the view keeps framing the same sequence (ADR-070).
       */
      setWidth(newWidth: number) {
        const unmeasured = self.bpPerPx <= 0
        self.volatileWidth = newWidth
        if (newWidth > 0 && self.windowWidthBp <= 0) {
          // First measure, and nothing has established a window yet: a migrated
          // snapshot names the bpPerPx it was written with (see legacyBpPerPx),
          // and a view with no viewport at all takes the historical default of
          // 1. From here the window is the state and every later width divides
          // into it.
          self.windowWidthBp = (self.legacyBpPerPx || 1) * newWidth
          self.legacyBpPerPx = 0
        }
        if (unmeasured && self.bpPerPx > 0) {
          // The coarse blocks settle once the view initializes, which can be
          // after the first measure; until then a restored snapshot's consumers
          // would lay out and fetch at 1 bp/px.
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
      setHideHeader(b: boolean) {
        self.hideHeader = b
      },
      /**
       * #action
       */
      setHideHeaderOverview(b: boolean) {
        self.hideHeaderOverview = b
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
      setHideNoTracksActive(b: boolean) {
        self.hideNoTracksActive = b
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
       * `scrollTo`'s bp-space twin: place the window's left edge at a
       * linearized bp coordinate, clamped to the same scroll limits.
       *
       * It exists so a caller that already knows where it wants to be in bp —
       * zoomTo, anchoring the base under the cursor — does not have to convert
       * to pixels and let this convert back. That round trip is lossy once per
       * frame, and a scroll-zoom burst is a few dozen frames, which is enough
       * to walk the base out from under the cursor.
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
          // Anchor the base under the cursor. The window is stored in bp, so
          // this is exact arithmetic in the units the state is already in: the
          // cursor sits at `windowStartBp + offset * oldBpPerPx` before the
          // zoom, and must sit at the same base `offset` pixels in after it.
          //
          // Neither conversion to pixels nor rounding appears, and that is the
          // point — either one loses a fraction of a pixel per frame, which at
          // high bpPerPx is a real number of bases, and a scroll-zoom burst is
          // dozens of frames of it compounding.
          const anchorBp = self.windowStartBp + offset * oldBpPerPx
          // widen/narrow about the left edge, then put the anchor back under
          // the cursor. Guarded on displayedRegions as it always was: with
          // nothing displayed there is no scroll space to place it in.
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
       * Search the view's assembly by name, for a host listing the hits
       * itself. A row's `pick` lands as the search box does: it navigates
       * there and shows the track the hit's index came from.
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
        // a ruler-only view draws no tracks, so a new one would open unseen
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
        const session = getSession(self)
        const assemblyName =
          self.assemblyNames[0] ?? self.launchAssemblyName ?? ''
        session.setHighlights(
          highlights.map(h => {
            const highlight = coerceHighlight(h, assemblyName, (ref, asm) =>
              session.assemblyManager.isValidRefName(ref, asm ?? assemblyName),
            )
            if (!highlight) {
              throw new Error(`not a region to highlight: ${JSON.stringify(h)}`)
            }
            return highlight
          }),
        )
      },
      /**
       * #action
       * Show files from the user's disk as session tracks: one per data file,
       * beside the index among them that names it, its type guessed from its
       * name. Adds nothing when one file has no known type. Resolves the new
       * tracks' ids.
       */
      async showFiles(files: readonly File[]): Promise<string[]> {
        return showFiles(self as LinearGenomeViewModel, files)
      },
    }))
    .views(self => ({
      /**
       * #method
       * The shown track a move action means: the menu passes a track model's
       * own `id`, an agent passes the `trackId` it knows the track by, and
       * both name one shown track. Answers the model id, or the argument
       * unchanged when nothing shown matches, so the move reports it.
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
        // splicing at newIndex after removing oldIndex lands a track dragged
        // down after its target and one dragged up before it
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
        self.showCenterLine = b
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
        // newOffsetPx is the actual offset after the scroll is clamped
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
       * Helper method for the fetchSequence.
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
        // mirror Base1DView.scrollTo clamping: raw offsetPx can be far outside
        // the valid range when both offsets are oob on the same side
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
       * an ideogram only reads correctly against an entire chromosome: on a
       * sub-region it is a meaningless slice of bands, and the centromere shows
       * up as a lone half-triangle. The chromosome also needs bands: a cytoband
       * file often lists only the main chromosomes, not chrM or the
       * unplaced scaffolds
       */
      get canShowCytobands() {
        const region = self.displayedRegions[0]
        return (
          this.showsWholeChromosome &&
          !!region &&
          cytobandsFor(
            getSession(self).assemblyManager.get(region.assemblyName),
            region.refName,
          ).length > 0
        )
      },
      /**
       * #getter
       * the `showCytobands` setting gated by whether cytobands can be shown at
       * all (whole chromosome with bands in the cytoband file) and by the header
       * and its overview they draw in being on, which the SVG export follows too
       */
      get effectiveShowCytobands() {
        return (
          this.canShowCytobands &&
          self.showCytobands &&
          !self.hideHeader &&
          !self.hideHeaderOverview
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
       * what a plugin can start from the selected region — a synteny view, a
       * consensus call. Extend this rather than `rubberBandMenuItems` so the
       * entries collect under the menu's "Launch" submenu; that grouping is
       * decided once here rather than by whichever contributor runs first, and
       * keeps the rubberband menu itself short as plugins pile on.
       */
      rubberBandLaunchMenuItems(): MenuItem[] {
        return []
      },
      /**
       * #getter
       * geometry of the overview scalebar — derived from displayedRegions,
       * width, and cytobandOffset so it stays cached by MobX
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
         * static blocks are an important concept jbrowse uses to avoid
         * re-rendering when you scroll to the side. when you horizontally
         * scroll to the right, old blocks to the left may be removed, and new
         * blocks may be instantiated on the right. tracks may use the static
         * blocks to render their data for the region represented by the block
         */
        get staticBlocks() {
          const { offsetPx, bpPerPx, width, displayedRegions } = self

          // Fast path: if only offsetPx changed and viewport is still within
          // the coverage range of existing blocks, skip the expensive
          // calculateStaticBlocks call entirely.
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
          // Hand back the previous BlockSet when the recompute produced the same
          // blocks, so a sideways scroll past the coverage edge doesn't re-render
          // every track. Geometry is compared first: on a zoom it always
          // differs, which skips the key walk entirely — the whole-genome view
          // has one block per refName, so joining those keys into a string (as
          // this used to) allocated an array and a string per zoom frame.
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

          // Update coverage range from content block extent only.
          // Using all blocks (including padding) would inflate the range
          // and let the fast path return stale blocks when the viewport
          // scrolls into the padding area where no content blocks exist.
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
         * visible genome regions on the screen. Static blocks can go
         * offscreen, while dynamic blocks represent exactly what is on screen
         */
        get dynamicBlocks() {
          return calculateDynamicBlocks(self)
        },
        /**
         * #getter
         * all overview scalebar blocks (content + elided), laid out on the
         * overviewLayout. memoized so the scalebar doesn't recompute it per
         * render
         */
        get overviewBlocks() {
          return calculateDynamicBlocks(self.overviewLayout).blocks
        },
        /**
         * #getter
         * leading/trailing pixel span of the visible regions projected onto the
         * overviewLayout — the geometry of the overview's "you are here"
         * rectangle, and of the top edge of the polygon drawn under it. Elided
         * regions count: at whole-genome zoom the tail of an assembly is all
         * coalesced tiny contigs, and stopping at the last *content* block left
         * the rectangle short of (or, scrolled onto that tail, absent from) the
         * polygon it sits on.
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
         * The x shift that maps the **staticBlocks frame** onto the viewport:
         * `translateX(view.staticBlocksTranslateX)` on one container places
         * every `gridlineTicks`, `scalebarLabels` and `paddingSpans` entry at
         * once, and a pan then moves that single transform rather than each
         * child.
         *
         * The frame exists because those three are laid out across every
         * displayed region rather than across the viewport — it overhangs on
         * both sides — so their `x` values are stable under a scroll and only
         * this number moves. `scalebarRefNameLabels` is the exception: its `transform` is already a screen x, because a sticky label's
         * position is a function of the scroll rather than of block geometry.
         *
         * **The subtraction must happen here, in float64.** `offsetPx` is a whole-genome pixel coordinate —
         * hg38 chr1 at base resolution is already past 1e10 — and a length that
         * size does not survive the trip through CSS: the transform matrix is
         * float32 by the time it reaches the compositor, where consecutive
         * representable values at 1e10 are ~1024px apart, and layout saturates
         * sooner still (Blink's `LayoutUnit` is int32 at 1/64px, so ±33.5M px).
         * So the shape that looks obvious — lay an overlay out in absolute
         * genome pixels, write `translateX(-view.offsetPx)` — does not lose a
         * subpixel, it puts the row somewhere else entirely, and only on large
         * assemblies at high zoom, which tests do not cover. Both
         * operands here are large and their difference is bounded by the
         * overhang (a block or two), so what reaches CSS is small and exact.
         * This applies the GPU side's rule one layer up; see
         * `agent-docs/reference/GPU.md`.
         *
         * Published so a host drawing its own chrome can reuse this coordinate
         * arithmetic; copies written out at each call site disagree about
         * rounding. Round it where the content is text (a fractional offset
         * blurs a label); leave it alone for paths and boxes.
         */
        get staticBlocksTranslateX() {
          return this.staticBlocks.offsetPx - self.offsetPx
        },
        /**
         * #getter
         * Gridline tick positions (x relative to the staticBlocks frame),
         * derived from staticBlocks + bpPerPx. Computed once and shared by every
         * Gridlines instance (scalebar, main view, each pinned track) rather
         * than recomputing the makeTicks loop per component.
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
         * Scalebar coordinate labels (x in the staticBlocks frame + display
         * text). Sibling of gridlineTicks sharing the same makeBlockTicks
         * formula, so labels line up exactly with their gridlines. staticBlocks
         * chop a region into ~800px chunks; groupContiguousBlocks merges them
         * back per region so a label on an internal chunk boundary isn't clipped
         * away by both neighbors — only genuine region edges clip a label.
         *
         * A run that can hold too few labels to make a ruler goes unnumbered
         * (`tickLabelsWorthDrawing`), the same rule the overview scalebar and
         * the dotplot axes apply: with a whole genome displayed each chromosome
         * catches one lone coordinate, which conveys no scale by itself and
         * reads as the same number repeated across the row.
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
         * `{key, refName, displayedRegionIndex, lastDisplayedRegionIndex,
         * sticky, transform, maxWidth, paddingLeft, text}` each. One per run of
         * same-refName regions, plus a "sticky" one pinned to the viewport's
         * left edge naming the refName under it, so panning into a chromosome
         * does not scroll the chromosome's name off the screen.
         *
         * This getter applies three rules that a host drawing region names would
         * otherwise have to rediscover, and two of them are invisible until the
         * data is awkward:
         *
         * - the sticky label rides the rightmost run that has scrolled off the
         *   left, not the region's first block — that one is gone from
         *   staticBlocks entirely once you zoom into a region's interior, taking
         *   the chromosome name off screen at exactly the zoom where nothing
         *   else names it.
         * - adjacent regions of the same refName (collapsed introns) get one
         *   label between them, not one each. That label is fitted to the part
         *   of the run in the static blocks, which `displayedRegionIndex` /
         *   `lastDisplayedRegionIndex` bracket; `regionRunBounds` widens that to
         *   the whole run, for anything acting on it.
         * - a name is drawn whole or not at all, measured against the space its
         *   run leaves. Clipped to that space, `chr16` reads as `chr1` —
         *   a different chromosome rather than a shortened name, which is why
         *   this is a fit test rather than an ellipsis.
         *
         * **Viewport frame, unlike its siblings.** `transform` is a screen x,
         * already net of `offsetPx`, where gridlineTicks / scalebarLabels /
         * paddingSpans are all in the staticBlocks frame. The sticky label's
         * position is a function of `offsetPx` rather than of block geometry, so
         * it has no fixed position in that frame — and for the same reason this
         * getter recomputes on every scroll frame where those three do not.
         *
         * `caption` accompanies the labels: the chip at the row's left edge,
         * saying which assembly the row is (a container view — synteny — opts
         * into that through `scalebarDisplayPrefix`) and whether it is flipped.
         * A ` [rev]` there is a fact about the ROW; the same marker on a
         * chromosome name means that one region, which only happens under mixed
         * orientation. `captionSpanPx` is the width it takes: the sticky label
         * pins to its right edge rather than the viewport's, and the coordinate
         * numbers stay out from under it. The SVG export deliberately
         * calls `getScalebarRefNameLabels` itself with no prefix rather than
         * reading this, since it draws the assembly name itself above the ruler.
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
         * Every span along the row that is not track data, as plain geometry in
         * the staticBlocks frame — the same frame as gridlineTicks and
         * scalebarLabels, so one `translateX(staticBlocksTranslateX)` places all
         * three. A host that draws the row's chrome itself needs all three kinds:
         *
         * - `seam`: the 3px bar at a region's right edge. Displayed regions are
         *   laid out **contiguously** (calculateStaticBlocks emits boundary
         *   padding only before the first region and after the last), so this
         *   bar is the only thing separating two of them. Without it a
         *   two-region view looks like a single region.
         *   `isRightEndOfDisplayedRegion` marks it; the right edge of the
         *   currently *loaded* blocks, which block geometry gives you, is a
         *   different set.
         * - `elided`: a region too narrow to draw at this zoom. Whole-genome on
         *   a real assembly is mostly these (hg38 has 455 sequences, and all
         *   but the 24 chromosomes are under a pixel wide), so a host that
         *   skips them leaves that part of the row empty.
         * - `boundary`: past the start of the first region or the end of the
         *   last. With the seam greyed, the last region ends at what looks like
         *   the edge of a filled area, where it would otherwise look like a
         *   line in the middle of the track.
         *
         * Elided blocks get no seam even though they have the flag: at the
         * zoom where regions elide, one bar per region would fill the row solid
         * grey.
         *
         * PaddingBlocks draws all three. The SVG export's
         * `SVGRegionSeparators` draws only the seams, because `elided` and
         * `boundary` mark state for an interactive row. In a static figure the
         * striped grey would cover most of the row at whole-genome zoom. The
         * export keeps the seam because regions lay out contiguously and the
         * seam is all that separates two of them.
         */
        // Annotated with the shape spelled out rather than as `PaddingSpan`,
        // because the API doc's type column is where a host drawing its own
        // chrome reads the field names, and a named type prints as its name.
        // `spans` and NO_PADDING_SPANS are both `PaddingSpan[]`, so the two
        // cannot drift without failing here.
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
         * Integer-rounded sum of all visible block widths. Slightly less than
         * view.width when the genome ends before the right edge; use view.width
         * for SVG clip rects (display boundary) and this for paint canvas sizing
         * (actual content width).
         */
        get totalWidthPx(): number {
          return Math.round(this.dynamicBlocks.totalWidthPx)
        },
        /**
         * #getter
         * Like totalWidthPx but excluding inter-region boundary blocks. Used
         * when column layout divides the canvas width by feature count.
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
         * Whether any part of a displayed region actually falls inside the
         * viewport. False both when the view holds no regions at all and when
         * it holds some but is scrolled entirely off them; either way there is
         * no visible span for the scalebar, ruler and refName labels to
         * describe. The SVG export checks it before drawing its header.
         * `hasDisplayedRegions` tells whether the view has been given
         * regions, whether or not any are on screen.
         */
        get hasVisibleContent() {
          return this.dynamicBlocks.contentBlocks.length > 0
        },

        /**
         * #getter
         * What is on screen, as regions that address whole bases — what a
         * reader means by "the visible region" when they ask to fetch it,
         * bookmark it or read it back in a locString field. `visibleBlocks`
         * below is the other half: pixels, and fractional by design.
         */
        get visibleRegions() {
          return wholeBaseRegions(this.dynamicBlocks.contentBlocks)
        },

        /**
         * #getter
         * Returns the currently visible content blocks with screen pixel
         * positions and displayedRegionIndex guaranteed.
         * Used by WebGL displays for per-region data fetching and rendering.
         */
        get visibleBlocks() {
          return visibleBlocksOf(
            this.dynamicBlocks.contentBlocks,
            self.offsetPx,
          )
        },
        /**
         * #getter
         * Right edge (px, viewport-relative) of the on-screen content, clamped
         * to the track — where a right-pinned overlay such as a wiggle's color
         * or score legend belongs, rather than out in the empty gutter the
         * regions can leave at whole-genome zoom. `@jbrowse/display-kit`'s
         * `contentRightEdgePx` states the rule; an SVG export applies the same
         * one against the export's canvas width instead of this track's.
         *
         * Published as a SCALAR on purpose. `visibleBlocks` rebuilds a fresh
         * array of fresh objects on every pan and zoom frame, so a component
         * that derived this number itself re-rendered on every frame of every
         * gesture — to produce, whenever content fills the track, the unchanged
         * `trackWidthPx`. A component that reads the scalar lets MobX's `===` stop the chain at
         * this computed instead. Measured over 20 zoom frames: the wiggle
         * family's three body instances fell from 66 renders to 7.
         */
        get contentRightEdgePx() {
          // The `trackWidthPx` rule sends a DISPLAY to `model.canvasWidthPx`
          // so it cannot pick the wrong one of four view getters. This is the
          // view, publishing its own geometry, and `canvasWidthPx` is defined
          // as exactly this host's `trackWidthPx` (MultiRegionDisplayMixin) —
          // the same source of truth, read from the side that owns it.
          // eslint-disable-next-line no-restricted-syntax
          return contentRightEdgePx(this.visibleBlocks, self.trackWidthPx)
        },

        /**
         * #getter
         * visibleBlocks expanded by a half-screen buffer on each side,
         * clamped to displayedRegion bounds, with integer-rounded coordinates.
         * Use this when fetching data that should extend slightly beyond the
         * viewport for smooth scrolling.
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
         * the screen
         */
        get visibleLocStrings() {
          return calculateVisibleLocStrings(this.dynamicBlocks.contentBlocks)
        },

        /**
         * #getter
         * **The blocks a throttled consumer clips to**: the coarse blocks once
         * the view has settled at least once, the live ones before that.
         *
         * The coarse blocks stop a per-bp scan from recomputing on every
         * animation frame during a pan or zoom. Wiggle's autoscale domain, the
         * alignments coverage scale and MAF's coverage band use them. While the
         * coarse blocks are stale the result is a frame or two old, as the
         * throttle intends. **Empty coarse blocks are a different case.** A scan
         * over no blocks yields no entries, and the consumer falls back to the
         * domain `[0,1]`, which draws a line plot blank and a density plot
         * saturated. The coarse blocks are empty until the view initializes,
         * and a consumer running in that same batch can read them before the
         * settle reaction fills them in.
         *
         * Falling back to the live blocks costs one extra recompute at that
         * transition, compared with N per frame without the throttle.
         */
        get settledDynamicBlocks(): ContentBlock[] {
          return self.coarseDynamicBlocks.length
            ? self.coarseDynamicBlocks
            : this.dynamicBlocks.contentBlocks
        },

        /**
         * #getter
         * same as visibleLocStrings, but only updated every 500ms
         */
        get coarseVisibleLocStrings() {
          return calculateVisibleLocStrings(self.coarseDynamicBlocks)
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
        // Consumers diff the coarse blocks by reference (the alignments and
        // wiggle fetch autoruns), so assigning an equivalent array would make
        // them refetch. `settleCoarseBlocks` flushes these on a discrete jump
        // and the throttled autorun then fires once more with the same blocks —
        // that follow-up has to cost nothing.
        const next = blocks.contentBlocks
        if (
          bpPerPx !== self.coarseBpPerPx ||
          !sameBlockKeys(next, self.coarseDynamicBlocks)
        ) {
          self.coarseDynamicBlocks = next
          self.coarseBpPerPx = bpPerPx
        }
        // on every call, since a scroll through the padding before the first
        // region, or over regions too narrow to draw, moves the viewport and
        // leaves the blocks the same
        self.coarseOffsetPx = self.offsetPx
        self.coarseTotalBp = sequenceBp(blocks, bpPerPx)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Bring the coarse blocks to the viewport as it stands now, for a
       * placement that JUMPED rather than travelled.
       *
       * The coarse blocks are a 500ms throttle, and every consumer trades
       * freshness for not recomputing per animation frame — the location box,
       * the feature display's on-screen feature set, and the two per-bp scans behind
       * `settledDynamicBlocks`. That trade is only sound while the answer is a
       * few frames old. After a jump the answer is unrelated to the new viewport, so
       * there is nothing to coalesce: the viewport left behind is not an
       * approximation of the new one, it is a different place. Unsettled, the location box reads
       * as a navigation that didn't happen, and wiggle's autoscale domain is
       * computed over the window the user just left — measured at `[0,200]`
       * against a correct `[0,300]` when a 40bp coarse window survived a jump to
       * 4040bp on screen.
       *
       * **The continuous paths skip this call.** A drag writes through
       * `scrollTo` and every spring frame through `zoomTo`/`scrollTo`, so this
       * adds no per-frame work; the springs and `flyTo` call it once, where they
       * land. The settle is idempotent (`setCoarseDynamicBlocks` compares block
       * keys), so the throttled autorun's follow-up run costs nothing.
       *
       * Every placer calls it, and `placersSettleCoarseBlocks.test.ts` enforces
       * that for the next one: it scans this file for the writes and
       * fails on a placer that reaches neither the settle nor its named list of
       * continuous paths.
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

      // Both animations pass `read`, so the spring yields the moment anything
      // else moves the view: an animation drives zoomTo/scrollTo from its own
      // position for up to a second, and a direct interaction landing in that
      // window — a wheel/pinch zoom, a locstring nav, a rubberband "zoom to
      // region", a click-drag pan — used to be overwritten on the next frame.
      // Only the zoom slider defended itself, via cancelZoomAnimation, and
      // expecting every future call site to remember that is not a workable
      // contract.

      /**
       * #action
       * perform animated slide
       */
      function slide(viewWidths: number) {
        const [animate, cancelAnimation] = springAnimate({
          from: self.offsetPx,
          to: self.offsetPx + self.width * viewWidths,
          read: () => self.offsetPx,
          write: px => {
            self.scrollTo(px)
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
        // nothing to animate when already at the limit, or at the target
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
       * cancel an in-flight animated zoom. Any other zoom already stops the
       * animation, so this is for stopping it *without* changing the
       * zoom — the slider grabbing the thumb, before it has a value to commit.
       */
      function cancelZoomAnimation() {
        cancelLastZoom()
      }

      return { slide, zoom, cancelZoomAnimation }
    })
    .actions(self => {
      function layOutAt(width: number) {
        self.setWidth(width)
        self.settleCoarseBlocks()
      }
      return {
        /**
         * #method
         * renders the view to SVG markup, which it returns; saves it through
         * FileSaver unless `save: false`. A `viewWidth` lays the view out at
         * that many pixels for the export, as a window that wide would, and
         * puts the on-screen width back after; a `pageWidth` lays it out to
         * fill a figure that wide. One export runs at a time.
         */
        // Promise<string> is stated: renderToSvg is typed against this very
        // model, so an inferred return makes the type reference itself (TS2456)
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
       * Place the viewport by `bpPerPx` and `offsetPx`, the pixel pair the view
       * stored before it stored the window. Prefer `setWindow`: pixels mean nothing without the width they were
       * measured at, so a round trip through here is only exact while the width
       * holds still. Kept for callers that genuinely have pixels — a wheel
       * gesture, a rubberband.
       */
      setNewView(bpPerPx: number, offsetPx: number) {
        self.zoomTo(bpPerPx)
        self.scrollTo(offsetPx)
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * Place the viewport by the pair it is actually STORED as: the window's
       * width and left edge, both in bp. The bp-space counterpart of `setNewView`, and the
       * right one for anything that captures a viewport and puts it back later
       * (an Undo, a saved location) — those two moments can be a window resize
       * apart, and this pair survives one where a pixel pair does not.
       *
       * Still clamped, by the same zoom and scroll limits as every other mover:
       * the regions may have changed under it, and a window the new set can't
       * hold is not restorable however it was spelled.
       */
      setWindow(windowWidthBp: number, windowStartBp: number) {
        this.setWindowFrame(windowWidthBp, windowStartBp)
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * `setWindow` without the settle, for a writer that runs per animation
       * frame. Flushing the coarse blocks sixty times a second is the one thing
       * such a writer must not do: they are a 500ms throttle that a synteny
       * follow pass and two autoscale domains hang off, and settling each frame
       * turns each of those into per-frame work — `positionViewOnSpans` states
       * the same rule for the same reason.
       */
      setWindowFrame(windowWidthBp: number, windowStartBp: number) {
        // via zoomTo (not a bare assignment) for its clamp; `width` cancels, so
        // the bp width in is the bp width out at whatever width is current
        self.zoomTo(windowWidthBp / self.width)
        self.scrollToBp(windowStartBp)
      },

      /**
       * #action
       * Settles the coarse blocks, since this is the worst jump to leave
       * unsettled: they are keyed by `displayedRegionIndex`, so a set that outlives the region list has a
       * consumer reading one contig's data against another's blocks.
       */
      setDisplayedRegions(regions: Region[]) {
        self.displayedRegions = cast(regions)
        // new regions move both bounds: zoomTo re-clamps bpPerPx into the new
        // [minBpPerPx, maxBpPerPx], scrollTo re-clamps offsetPx into the new
        // [minOffset, maxOffset]. scrollTo is called explicitly rather than
        // left to zoomTo's internal scrollTo, which is skipped when bpPerPx
        // is already in range — shrinking the region set would otherwise
        // strand the view scrolled past the end, on blank space. An unmeasured
        // view has no bounds to clamp to, and keeps its window as a restored
        // snapshot does.
        if (self.bpPerPx > 0) {
          self.zoomTo(self.bpPerPx)
          self.scrollTo(self.offsetPx)
        }
        self.settleCoarseBlocks()
      },

      /**
       * #action
       * Re-assert `maxBpPerPx` over the current zoom, for a container whose
       * shared ceiling just fell — otherwise the view is stranded above it with
       * zoom-out disabled and the slider's min past its value. Goes through
       * `zoomTo` so the clamp keeps one definition, and settles because a
       * ceiling drop moves the window in one step.
       *
       * Requires an `initialized` view; the caller checks, since an MST action
       * reads untracked and a guard here would never re-run once the row
       * arrived.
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
       * Fit the displayed regions to the width exactly, edge to edge.
       *
       * Not the same as `showAllRegions`, which goes to `maxBpPerPx` — the
       * zoom-out LIMIT, where `SHOW_ALL_REGIONS_FILL` deliberately keeps a 10%
       * margin so the whole genome doesn't sit flush against both edges. That
       * margin is right for "show me everything" and wrong for a caller that
       * named the regions it wants: it draws them at 1/0.9 of fit-to-width,
       * centered, which is a silent 11% scale difference from the
       * single-region path (`moveTo`, span/width) reached through the same
       * location box.
       *
       * The scale comes from `fitAllRegionsWindow`, which is where the rule is
       * written — a snapshot builder that cannot call an action needs the same
       * answer, and the two agreeing matters more than either being local. Where
       * it clamps up to `minBpPerPx` the content is narrower than the view, and
       * the centering is what frames it.
       */
      fitAllRegions() {
        // The window IS the displayed regions, which is what fitting them means.
        // Nothing is fitted into a width of zero, where the pixel form was
        // equally meaningless.
        if (self.width) {
          self.windowWidthBp = fitAllRegionsWindow(
            self.totalBp,
            self.width,
            self.minBpPerPx,
          ).windowWidthBp
        }
        // Deliberately not the helper's `windowStartBp`: this is the same
        // centering, but going through scrollTo gets the scroll clamp with it,
        // and getCenteredOffsetPx is already the one definition of it in pixels.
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
        self.setDisplayedRegions([])
        self.tracks.clear()
      },

      /**
       * #action
       * Navigate to a location based on its refName and optionally start, end,
       * and assemblyName. Will not try to change displayed regions, use
       * `navToLocations` instead. Only navigates to a location if it is
       * entirely within a displayedRegion. Navigates to the first matching
       * location encountered.
       *
       * Throws an error if navigation was unsuccessful, as it is for an
       * assemblyName the view does not display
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
       * Navigate to a location based on its refName and optionally start, end,
       * and assemblyName. Will not try to change displayed regions, use
       * navToLocations instead. Only navigates to a location if it is entirely
       * within a displayedRegion. Navigates to the first matching location
       * encountered.
       *
       * Throws an error if navigation was unsuccessful, as it is for an
       * assemblyName the view does not display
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
        // The range spans from the first location's left edge to the last
        // location's right edge (any locations in between are ignored).
        const common = {
          assemblyManager,
          defaultAssemblyName,
          displayedRegions,
          grow,
        }
        self.moveTo(
          resolveNavEndpoint({
            ...common,
            location: firstLocation,
            side: 'left',
          }),
          resolveNavEndpoint({
            ...common,
            location: lastLocation,
            side: 'right',
          }),
        )
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Replace the region list and place the viewport in one step. The pair is
       * the unit a coarse-block consumer can act on: called separately they
       * publish the viewport in between, and post-await in `navToLocations`
       * they are two transactions, so a per-bp scan runs over a window that was
       * never on screen.
       *
       * With no location named it fits the regions rather than going through
       * `showAllRegions`: the caller named the regions it wants, so it gets the
       * width, where showAllRegions goes to the zoom-out LIMIT and its 10%
       * margin is dead frame for a named subset.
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
      // annotated, not inferred: the same type cycle `showTrack` names. Left to
      // infer, the `boolean` reaches this model's type through `self` and 180
      // unrelated files lose their parameter types to it.
      async navToLocString(
        input: string,
        optAssemblyName?: string,
        grow?: number,
        opts?: { showHitTrack?: boolean },
      ): Promise<boolean> {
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
        if (!isAlive(self)) {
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
       */
      async navToLocations(
        regions: ParsedLocString[],
        assemblyName?: string,
        grow?: number,
      ) {
        // an empty parse (e.g. blank/whitespace locstring) must not fall
        // through to the multi-region branch below, which would call
        // setDisplayedRegions([]) and blank the view
        if (regions.length === 0) {
          return
        }
        const { assemblyManager } = getSession(self)
        // A one-sided `volatileWidth !== undefined` parks forever on a view
        // that never mounts, and `navToMultiLevelBreak` awaits a Promise.all of
        // these one line before the `whenViewSettled` that was written to cure
        // exactly that hang. `isAlive` is the second terminal state and the
        // guard below is what it means. NOT `self.error`, which is a transient
        // truth (`assembliesNotFound` while a session assembly is registering)
        // independent of mounting, so it would return without navigating where
        // waiting would have navigated correctly.
        await when(() => self.volatileWidth !== undefined || !isAlive(self))
        if (!isAlive(self) || self.volatileWidth === undefined) {
          return
        }

        // Generate locations from the parsed regions
        const locations = await generateLocations({
          regions,
          assemblyManager,
          assemblyName,
          grow,
        })

        // the view may have been closed/detached while the assembly loaded
        if (!isAlive(self)) {
          return
        }
        if (locations.length === 0) {
          return
        }

        // Handle single location case
        if (locations.length === 1) {
          const location = locations[0]!
          const { reversed, parentRegion, start, end } = location

          // Clamped into the parentRegion bounds, whose lower bound is
          // parentRegion.start and not 0: the region being displayed IS
          // parentRegion, so a start below it fails navTo's containment check
          // wherever the parentRegion doesn't begin at 0.
          self.showRegions([{ ...parentRegion, reversed }], {
            ...location,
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
          })
        }
        // Handle multiple locations case. Each region is built from
        // parentRegion (not the parsed location) so it carries the canonical
        // refName rather than whatever alias/casing the user typed, doesn't
        // drag the whole nested parentRegion object into the persisted
        // displayedRegions, and stays clamped to the chromosome bounds that
        // `grow` may have pushed it past.
        else {
          self.showRegions(
            locations.map(({ start, end, reversed, parentRegion }) =>
              start === undefined || end === undefined
                ? { ...parentRegion, reversed }
                : {
                    ...parentRegion,
                    reversed,
                    start: clamp(start, parentRegion.start, parentRegion.end),
                    end: clamp(end, parentRegion.start, parentRegion.end),
                  },
            ),
          )
        }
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
       * navigates to a highlight, zoomed out a little for context. Goes through
       * a locstring so it reaches a refName the view is not displaying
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
        refName,
        coord,
        displayedRegionIndex,
      }: {
        refName: string
        coord: number
        displayedRegionIndex?: number
      }) {
        return bpToPx({ refName, coord, displayedRegionIndex, self })
      },

      /**
       * #getter
       * where each close-up of this view (a view whose `zoomOf` is this id)
       * sits in this view's pixels, at least a few pixels wide
       */
      get zoomMarkers() {
        const sourceLeft = -self.offsetPx
        const sourceRight = self.displayedRegionsTotalPx - self.offsetPx
        const { assemblyManager } = getSession(self)
        const toPx = (edge: {
          assemblyName: string
          refName: string
          coord: number
        }) =>
          this.bpToPx({
            refName: canonicalRefName(
              assemblyManager,
              edge.assemblyName,
              edge.refName,
            ),
            coord: edge.coord,
          })
        return getSession(self)
          .views.filter(isZoomLinkable)
          .filter(
            v =>
              v.zoomOf === self.id &&
              !v.minimized &&
              v.volatileWidth !== undefined,
          )
          .flatMap(v => {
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
       * view's full width (bottom), in view-content pixels; the session's view
       * stack draws it between the two views when they are adjacent. Only while
       * the two views are the same width (see `zoomSource`): the source still
       * marks a close-up of another width, but no connector joins them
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
       * Map a highlight region to its pixel position+width inside
       * the tracks container. Falls back to the raw refName if the region's
       * assemblyName is missing or unknown so highlights authored without an
       * assembly still render in single-assembly views.
       */
      getHighlightCoords(region: HighlightRegion) {
        return getLayoutHighlightCoords(self, canonicalHighlight(self, region))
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
          canonicalHighlight(self, region),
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
       * stack's follow reads as the reader's gesture on this row; see
       * `setDisplayedRegionsKeepingCenter`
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
      // Where a flight in progress is going, and nothing while none is. A
      // flight's frames are presentation: the viewport the view has COMMITTED
      // to is the destination, and a reader that wants "the zoom this view is
      // on" wants that rather than whatever the arc is passing through. Without
      // it a second click landing mid-flight framed its mate at the apex's
      // zoom, which is a whole chromosome wide for no reason the reader can see.
      let heading: FlightViewport | undefined

      /**
       * #action
       * Animate to a window along the Van Wijk arc from the current window to
       * the target, over a duration derived from the arc.
       *
       * The final state is the one `setWindow` would produce; only the path in
       * between differs. A caller can therefore offer an Undo, a snackbar or a
       * follow anchor around this exactly as around the instant move.
       *
       * The flight stops when anything else moves the view: it reads back what
       * it wrote and stops as soon as the view holds something else, such as a
       * wheel zoom, a drag, a locstring nav, or the Undo on the snackbar the
       * flight was launched with. It compares against the written value, not
       * the requested one, because the write clamps: an arc that pulls back
       * past `maxBpPerPx` reads back its clamped result, and treating that as
       * interference would end the flight after one frame. `springAnimate`
       * handles the same value the same way.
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
            // Liveness before any read: a row can be removed mid-flight — the
            // level holding it closed, the track detached — and every read
            // below throws on a dead node, in a callback with nobody to catch
            // it.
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
         * `centerAt`'s animated twin: the same destination, reached along the
         * arc instead of jumped to, at the zoom the view is already on.
         */
        flyToCenter(
          coord: number,
          refName: string,
          displayedRegionIndex?: number,
        ) {
          // `bpToLinearBp` rather than `bpToPx`, which rounds to a whole pixel
          // at the current zoom: mid-flight that zoom is a point on somebody
          // else's arc, and a destination quantized against it moves with it.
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
         * A flight to a linear bp centre at the zoom the view is on, or is
         * already flying to, widened where that is narrower than `fitWidthBp`.
         * The current width mid-flight is a point on the arc, so a second
         * flight read from it would land pulled back.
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
      // v4's `showCytobandsSetting` persists as the bare `showCytobands` prop
      // (the capability-gated getter is `effectiveShowCytobands`), v4's
      // `colorByCDS` as `translation.frame`, and v4's `showGridlines` as
      // `axis.grid`. v2.10–v4.3.0 wrote `trackSelectorType` into every saved
      // view, and v4 its per-view highlight toggles `highlightsVisible` and
      // `labelsVisible`, which are session-wide now; none is read.
      const {
        showCytobandsSetting,
        colorByCDS,
        translation,
        showGridlines,
        offsetPx,
        bpPerPx,
        trackSelectorType,
        highlightsVisible,
        labelsVisible,
        ...rest
      } = snap
      return {
        ...(showCytobandsSetting !== undefined
          ? { showCytobands: showCytobandsSetting }
          : {}),
        ...liftTranslation(translation, colorByCDS),
        ...(typeof showGridlines === 'boolean' && rest.axis === undefined
          ? { axis: { grid: showGridlines } }
          : {}),
        // The viewport used to persist as pixels. Half of that converts
        // exactly and needs no width — the left edge in bp is offsetPx *
        // bpPerPx — and half of it cannot convert at all, because the width
        // those pixels were measured at was never written down. So bpPerPx
        // rides to the first measure as `legacyBpPerPx` and is adopted at
        // whatever width arrives, which is precisely what the old code did.
        // An old link therefore keeps its old behavior instead of being
        // reinterpreted, and anything authored since restores its window.
        //
        // Also the path for the several places that BUILD a view from a
        // snapshot naming bpPerPx/offsetPx (a synteny row, a split view) —
        // they get the same treatment as a saved session, so none of them had
        // to change. A snapshot that also carries `windowWidthBp` keeps it and
        // ignores the pair, so `{ ...getSnapshot(view), bpPerPx }` opens
        // at the source's zoom: build a viewport with `fitAllRegionsWindow`
        // or `setWindow` instead.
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
      // showCenterLine is a personal preference and stays out of the session.
      // The other localStorage-seeded settings are always written: the
      // receiving browser's localStorage fills an absent one, so stripping a
      // default would show a share link's reader their own setting instead
      // of the author's.
      const { showCenterLine, ...rest } = snap
      return rest
    })
}

function liftTranslation(translation: unknown, frame: unknown) {
  const lifted = {
    ...(frame !== undefined ? { frame } : {}),
    ...(isObject(translation) ? translation : {}),
  }
  return Object.keys(lifted).length ? { translation: lifted } : {}
}

// an interface, so a model composing this one names it in its declaration
// rather than inlining it (TS7056)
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
