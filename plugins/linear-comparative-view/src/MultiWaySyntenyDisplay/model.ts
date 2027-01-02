import {
  ConfigurationReference,
  getConf,
  setConf,
} from '@jbrowse/core/configuration'
import {
  BaseDisplay,
  preprocessTrackConfigSnapshot,
} from '@jbrowse/core/pluggableElementTypes'
import { pushLaunchViewMenuItem } from '@jbrowse/core/ui'
import { colorScaleIsEmpty, legendSpecOf } from '@jbrowse/core/ui/colorScale'
import { featureDefaultColor } from '@jbrowse/core/ui/palette'
import {
  animationAllowed,
  assembleLocString,
  getEnv,
  getPaletteHost,
  getSession,
  isObject,
  morphClockMs,
  openFeatureWidget,
  persistTrackConfigNow,
  selectedFeatureIdFor,
} from '@jbrowse/core/util'
import { deepEqual } from '@jbrowse/core/util/deepEqual'
import {
  fieldTextReader,
  mayReadSubfeatures,
} from '@jbrowse/core/util/fieldReader'
import { isDataCurrent } from '@jbrowse/core/util/isDataCurrent'
import { runLazyAfterAttach } from '@jbrowse/core/util/lazyAfterAttach'
import { measureText } from '@jbrowse/core/util/measureText'
import { selectEncodedFeature } from '@jbrowse/core/util/selectEncodedFeature'
import {
  adapterNamespaceNames,
  allSessionTracks,
  getConfAssemblyNamesOrNone,
  toTrackConfigEntry,
  getTrackAssemblyNames,
  isSameAssemblyName,
  openAssemblyInLinearView,
} from '@jbrowse/core/util/tracks'
import ColorWritesMixin, {
  writtenColorOf,
} from '@jbrowse/display-kit/ColorWritesMixin'
import { ContextMenuMixin } from '@jbrowse/display-kit/ContextMenuMixin'
import GlobalFetchMixin from '@jbrowse/display-kit/GlobalFetchMixin'
import LegendMixin from '@jbrowse/display-kit/LegendMixin'
import { queueSolidColorDialog } from '@jbrowse/display-kit/SolidColorDialog'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import {
  colorForField,
  colorForValue,
  colorSnapshotOf,
} from '@jbrowse/display-kit/colorConfigSchema'
import { hostIsLinearView } from '@jbrowse/display-kit/foundationView'
import { heldColorSlots } from '@jbrowse/display-kit/heldColorSlots'
import { editPlotMenuItems } from '@jbrowse/display-kit/plotMenu'
import { regionTooLargeConfigViews } from '@jbrowse/display-kit/regionTooLargeViews'
import { sameAsLast } from '@jbrowse/display-kit/stableIdentityComputed'
import { isAlive, isStateTreeNode, types } from '@jbrowse/mobx-state-tree'
import {
  configJexlProblems,
  getFeatureName,
  uncutFeatureId,
} from '@jbrowse/plugin-features'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import {
  buildMarkLegend,
  constantKeyScales,
  findMarkHit,
  keySettingOf,
  markChannelsOf,
  markColorScales,
  markColorsOf,
  markDrawsAt,
  markSizeOf,
  paintScalesOver,
  valueInsetPxOf,
} from '@jbrowse/plugin-marks'
import { installUpload } from '@jbrowse/render-core/installUpload'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'
import {
  CIGAR_OP_D,
  CIGAR_OP_I,
  CIGAR_OP_N,
  NO_CIGAR_OPS,
  PRESET_ATTRIBUTES,
  bandGroundColor,
  bandInk,
  bandPalette,
  colorableColumns,
  declaredAttributes,
  declaredLanesOf,
  featureAttributeRanges,
  lodMenuItems,
  lodTierAt,
  LodTierInfoMixin,
  opacityLevel,
  opacityMapsField,
  opacityRangeAt,
  orderAttributeLabels,
  trackHasLodTiers,
  widenAttributeRanges,
} from '@jbrowse/synteny-core'
import MenuOpenIcon from '@mui/icons-material/MenuOpen'

import { containingPanelStack } from '../LGVSyntenyDisplay/matePanelNavigation.ts'
import { anchorPanelTracks } from '../LaunchSyntenyView/anchorPanelTracks.ts'
import {
  syntenyRegionMenuItems,
  widestRegion,
} from '../LaunchSyntenyView/regionLaunchMenuItems.ts'
import { createSyntenyPicker } from '../LinearSyntenyDisplay/syntenyPickEngine.ts'
import { captureStackViewports } from '../SyntenyFollow/stackMove.ts'
import { isNamedRecord } from '../syntenyMate.ts'
import { NO_GAPS_BESIDE, NO_OPS } from './alignmentOps.ts'
import { anchorReversedAt, axisTickXs } from './anchorAxis.ts'
import LaneSelectionDialog from './components/LaneSelectionDialog.tsx'
import {
  configSlotActions,
  configSlotViews,
  releaseHideUnlabelled,
  ribbonColorFieldOf,
} from './configSlotViews.ts'
import {
  laneGenome,
  laneKeyIn,
  pieceContig,
  readsCopies,
  touchesWindow,
} from './copyLane.ts'
import { featureWidgetOf } from './featureWidget.ts'
import {
  dealGeneColors,
  dealGroupColors,
  geneColorRampOf,
  geneColors,
} from './geneColor.ts'
import { laneGeneTracksOf } from './laneAnnotation.ts'
import { laneColorActions, laneColorDialogActions } from './laneColorActions.ts'
import { nudgeDecision, sameDecisions } from './laneDecision.ts'
import {
  failedLanesOf,
  forgetFailedLanes,
  landLaneFetch,
  laneFetchAwaits,
  laneGenesFetchSpecsOf,
  laneGroupsFetchSpecsOf,
  keptUnderLaneSpecs,
  keptUnderSpecKeys,
  laneLinksFetchSpecsOf,
  lanePairsOf,
  starAnchorOf,
  staleLaneSpecs,
  unheldLanePairsOf,
  unlandedLaneFetch,
} from './laneFetch.ts'
import {
  LABEL_FONT_SIZE,
  laneHeaderRows,
  laneRegion,
  shownLaneChanges,
} from './laneHeader.ts'
import { releaseLaneAssembly } from './laneHolders.ts'
import { GENE_LABEL_FONT_PX, placeLaneLabels } from './laneLabels.ts'
import {
  laneMapAt,
  laneMotionEase,
  laneTransitionsAfter,
  laneTransitionsRunning,
  lanesPastHalfway,
  shownFrame,
} from './laneMotion.ts'
import {
  againstAnchorViews,
  laneNameKeyViews,
  laneNameViews,
} from './laneNameViews.ts'
import { lanePanelsForRegion } from './lanePanels.ts'
import { isFlipPin, pinnedRowOf, withPin } from './lanePins.ts'
import { laneRowProblemViews } from './laneRowProblems.ts'
import {
  anchorRowViews,
  fetchLaneSelectionViews,
  filedGroupViews,
  laneDomainViews,
  laneFetchViews,
  laneFieldActions,
  laneGroupListViews,
  laneGroupViews,
  laneIndelViews,
  laneOrderHoldActions,
  laneOrderViews,
  laneCapacityViews,
  laneRowAssemblyViews,
  laneShownViews,
  laneSelectionActions,
  laneSelectionViews,
  laneSourceViews,
  laneStructureOrderViews,
  placelessLaneViews,
  unalignedLaneViews,
} from './laneRowViews.ts'
import { laneUniverseOf, noLanesPlacedText } from './laneSelection.ts'
import {
  MORE_LANES_NOTICE_PX,
  gutterNearViewport,
  laneGeometry,
  stackReach,
} from './laneStack.ts'
import {
  canvasBlocks,
  decideLanesOn,
  laneFrameOn,
  laneStackOn,
  windowGroupsOn,
} from './laneStage.ts'
import { laneTrackIds } from './laneTrackPattern.ts'
import {
  laneGeneTrackProblems,
  laneTrackProblems,
  laneTrackTemplateOf,
  laneTrackSlotsOf,
} from './laneTrackProblems.ts'
import {
  UNSET_STRIP_COLOR,
  WIDEST_RANGE_TEXT,
  coloredLaneTrack,
  constantStripColor,
  hitIndexedRegion,
  laneHitMarksOf,
  laneMarkEntriesOf,
  laneStripNotesOf,
  laneStripNotices,
  laneStripTroublesOf,
  laneTrackCellsOf,
  laneTrackFetchSpecsOf,
  laneTrackMarks,
  laneTrackPlacementsOf,
  laneTrackRangeText,
  laneTrackScalesOf,
  laneTrackSourcesOf,
} from './laneTracks.ts'
import {
  laneTreeActions,
  laneTreeAxisViews,
  laneTreeOrderViews,
  laneTreeSidebarViews,
  laneTreeState,
} from './laneTree.ts'
import {
  anchorlessGroupsOf,
  frameBpPerPx,
  groupsByLane,
  laneWindowRegion,
  laneMatchedInterval,
  laneStripRegion,
  stripRegionOf,
  rowFramesOf,
  mergeContiguousRegions,
  tickIntervalFor,
} from './layoutMultiWay.ts'
import {
  geneColorKey,
  ribbonColorScales,
  anchorLineKey,
  laneSequenceKey,
  offscreenEndKey,
  laneTrackKeyScales,
  keyRowEntries,
  KEY_LINE_PX,
  LANE_TRACK_KEY_ID,
  drawnRibbonScales,
  fadedRibbonScales,
  keyRowsOf,
  declaresOneKey,
  mergeSharedFieldKey,
} from './legend.ts'
import { laneLocusMenuItems, multiWayTrackMenuItems } from './menus.ts'
import {
  BANDS_KEY,
  boxesKey,
  buildAnchorRule,
  buildBandCell,
  buildLaneCells,
  buildRibbonGeometry,
  buildTickGeometry,
  drawsSequenceBar,
  glyphHitAt,
  glyphsKey,
  mismatchCss,
  ribbonEnds,
  ribbonSides,
  outlineKey,
  ribbonFeatureId,
  ribbonInkOnScreen,
  ribbonTooltip,
} from './multiwayGeometry.ts'
import {
  laneStripAt,
  laneStripState,
  multiwayBlocks,
  multiwayMarkList,
} from './multiwayMarks.ts'
import {
  drawnPx,
  layerYSpan,
  packedPx,
  ribbonPickState,
  screenMapOf,
} from './multiwayRenderTypes.ts'
import {
  offscreenEndAt,
  offscreenEndBox,
  offscreenEndsOf,
} from './offscreenEnds.ts'
import { openLaneGene } from './openLaneGene.ts'
import { REPEAT_NOTICE, showsRepeatNotice } from './repeatNotice.ts'
import { RIBBON_GREY } from './ribbonColorConfigSchema.ts'
import { adapterShapeViews, ribbonKeyViews } from './ribbonKeyViews.ts'
import { RIBBON_OPACITY, unreadRibbonNotices } from './ribbonPaint.ts'
import { decideWithRowSpans, rowSpanViews } from './rowSpans.ts'
import {
  headerDeclaresHaplotypeLanes,
  headerDrawsEveryContig,
} from './sourceShape.ts'
import {
  ticksUnelectedMatches,
  unelectedLanesOf,
  unelectedMatchAt,
  unelectedStrip,
} from './unelectedMatches.ts'

import type { SyntenyRenderState } from '../LinearSyntenyDisplay/syntenyRenderingBackendTypes.ts'
import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type {
  AlignmentOpsById,
  GapsBesideById,
  LaneLinks,
} from './alignmentOps.ts'
import type { MultiWaySyntenyDisplayConfigModel } from './configSchema.ts'
import type { FiledPiece, LaneAssemblies, LaneRowsSetting } from './copyLane.ts'
import type { ColoredRecord, GeneColors } from './geneColor.ts'
import type { LaneGene } from './geneGlyph.ts'
import type { AnchorCoord, FrozenLanes, LaneDecision } from './laneDecision.ts'
import type {
  HeldLane,
  HeldLaneGenes,
  HeldLaneGroups,
  HeldLaneLinks,
  LaneFetchSpec,
  LaneFetchState,
  LaneGenesFetchSpec,
  LaneGroupsFetchSpec,
  LaneLinksFetchSpec,
  LanePair,
  LaneWindow,
} from './laneFetch.ts'
import type { AssemblyGap } from './laneGaps.ts'
import type { GeneLabel, NamedSpan, PlacedLaneLabel } from './laneLabels.ts'
import type { LaneTransition } from './laneMotion.ts'
import type { LanePin, LanePlacePin } from './lanePins.ts'
import type { HeldLaneOrder } from './laneRowViews.ts'
import type { LaneChoice } from './laneSelection.ts'
import type { Lane, LaneStack } from './laneStack.ts'
import type { AnchorStage } from './laneStage.ts'
import type {
  HeldLaneTrack,
  LaneMarkEntries,
  LaneStripNote,
  LaneStripTrouble,
  LaneTrackFetchSpec,
  LaneTrackScaleSetting,
  LaneTrackSource,
} from './laneTracks.ts'
import type { CladePick } from './laneTree.ts'
import type {
  FetchRegion,
  PlacedGroup,
  RowFrame,
  Span,
} from './layoutMultiWay.ts'
import type {
  LaneGlyphColors,
  PaintedIndel,
  RibbonPair,
  TickGeometry,
} from './multiwayGeometry.ts'
import type {
  LaneMap,
  LaneTracksState,
  MultiWayCell,
  MultiWayLayer,
  MultiWayRenderState,
  MultiWayRenderingBackend,
  LaneEnd,
  RibbonRef,
} from './multiwayRenderTypes.ts'
import type { OffscreenEnd } from './offscreenEnds.ts'
import type { AssemblyDescription } from '@jbrowse/core/PluginManager'
import type {
  AnyConfigurationModel,
  AnyTrackConfig,
  TrackConfigEntry,
} from '@jbrowse/core/configuration'
import type { ContextMenuAnchor, MenuItem, MouseState } from '@jbrowse/core/ui'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type { LegendSpec } from '@jbrowse/core/ui/legendSpec'
import type { AbstractSessionModel, Feature } from '@jbrowse/core/util'
import type {
  CoreGetEncodedLayersArgs,
  EncodedChannels,
} from '@jbrowse/core/util/markEncoding'
import type {
  HighlightRect,
  HighlightStyle,
} from '@jbrowse/display-kit/highlightHost'
import type { SvgControlsStrip } from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { ValueRamp } from '@jbrowse/display-kit/valueRamp'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type {
  ColorSource,
  MarkHitInfo,
  MarkLegendSection,
  StoredLayer,
} from '@jbrowse/plugin-marks'
import type { MarkColorScale } from '@jbrowse/render-core/marks'
import type { AttributeRange, DeclaredLane } from '@jbrowse/synteny-core'
import type React from 'react'

/**
 * `loci`: where the glyph, or each end of the ribbon, sits on its lane;
 * `trackId`: the track the feature's id is unique within
 */
export interface HoverTarget extends RibbonRef {
  label: string
  feature: Feature
  trackId: string
  geneLane?: string
  loci?: LaneEnd[]
  /** a click places the lane here rather than opening the feature */
  pin?: LanePlacePin
}

/**
 * A lane track mark instance under the pointer: the hit as the mark
 * display's hit test answers it, at its flat mark index, and the request its
 * payload came back under, at the entry's own mark index.
 */
export interface LaneTrackHover {
  hit: MarkHitInfo
  layer: number
  /** the strip's name and the genome of the lane it is in */
  heading: string
  request?: Omit<CoreGetEncodedLayersArgs, 'byteLimit'>
}

export interface MultiWayContextMenu extends ContextMenuAnchor {
  target: HoverTarget
}

interface AnchorFetch {
  anchor: string
  features: Feature[]
  ops: AlignmentOpsById
  lanes?: string[]
  skippers: readonly string[]
  assemblyGaps: readonly AssemblyGap[]
  gapsBeside: GapsBesideById
}

const NO_ENDS: readonly OffscreenEnd[] = []

const NO_FETCH: AnchorFetch = {
  anchor: '',
  features: [],
  ops: NO_OPS,
  skippers: [],
  assemblyGaps: [],
  gapsBeside: NO_GAPS_BESIDE,
}

interface MultiWayVolatiles {
  fetchedFeatures: AnchorFetch | undefined
  seenAttributeRanges: Record<string, AttributeRange>
  laneGenes: LaneFetchState<HeldLaneGenes>
  laneDescriptions: Map<string, AssemblyDescription>
  describedLanes: Set<string>
  lanesBeingDescribed: Set<string>
  releasedLanes: Set<string>
  laneLinks: LaneFetchState<HeldLaneLinks>
  laneGroups: LaneFetchState<HeldLaneGroups>
  laneTrackData: LaneFetchState<HeldLaneTrack>
  laneTrackHover: LaneTrackHover | undefined
  hoverTarget: HoverTarget | undefined
  clickedTarget: RibbonRef | undefined
  laneDecisions: Map<string, LaneDecision | undefined>
  /** the decisions those were made from; undefined where they were set by hand */
  laneDecisionsFrom: Map<string, LaneDecision | undefined> | undefined
  renderOriginPx: number
  renderBpPerPx: number
  laneTransitions: Map<string, LaneTransition>
  laneMotionClockMs: number
  laneMotionHalfway: ReadonlySet<string>
  laneDragPx: ReadonlyMap<string, number>
  heldLaneOrder: HeldLaneOrder | undefined
  filedPieces: readonly FiledPiece[]
}

const NO_GENES: LaneGene[] = []

function drawnRect(
  map: LaneMap,
  [x1, x2]: Span,
  top: number,
  height: number,
): HighlightRect {
  const a = drawnPx(map, x1)
  const b = drawnPx(map, x2)
  return {
    left: Math.min(a, b),
    top,
    width: Math.abs(b - a),
    height,
  }
}

function ribbonChannelNames(adapterConfig: Record<string, unknown>) {
  return [...PRESET_ATTRIBUTES, ...declaredAttributes(adapterConfig)]
}

// the widest a lane header's scale reads, so the key clears it at any zoom
const SCALE_COLUMN_PX = Math.ceil(measureText('8.88Mbp', LABEL_FONT_SIZE)) + 4

// one line of the key's row, and the close button at its end
const KEY_CLOSE_PX = 16

const NO_INK: HighlightRect[] = []
const NO_INDELS: readonly PaintedIndel[] = []
const NO_GUTTER_YS: number[] = []
const NO_FAILED_GUTTERS: { y: number; error: unknown }[] = []
const NO_FETCH_ERRORS: ReadonlyMap<string, unknown> = new Map()
const NO_STRIP_NOTES: LaneStripNote[] = []

// how far a zoom stretches the stack before it is laid out again
const ZOOM_RESTAMP_FACTOR = 1.25

/**
 * #stateModel MultiWaySyntenyDisplay
 * #displayFoundation GlobalFetchMixin
 * Draws a multi-genome ortholog track as one lane per assembly inside a linear
 * genome view, with ribbons joining each gene's placements between adjacent
 * lanes.
 */
export function stateModelFactory(
  configSchema: MultiWaySyntenyDisplayConfigModel,
) {
  return types
    .compose(
      'MultiWaySyntenyDisplay',
      BaseDisplay,
      TrackHeightMixin(),
      GlobalFetchMixin(),
      LegendMixin(),
      ColorWritesMixin(),
      LodTierInfoMixin(),
      ContextMenuMixin<MultiWayContextMenu>(),
      types.model({
        /** #property */
        type: types.literal('MultiWaySyntenyDisplay'),
        /** #property */
        configuration: ConfigurationReference(configSchema),
        /**
         * #property
         * the lanes a reader hid from the lane menu, by assembly name; the
         * lanes chosen are `rows.kept`
         */
        hiddenLaneNames: types.frozen<readonly string[] | undefined>(),
        /** #property */
        frozenLanes: types.frozen<FrozenLanes | undefined>(),
        /**
         * #property
         * the reader's pins: a lane's contig, or a block on it, and its
         * orientation on a contig against the anchor it was set under
         */
        lanePins: types.frozen<readonly LanePin[] | undefined>(),
        /**
         * #property
         * a clade picked off the tree, with the lanes it replaced
         */
        cladePick: types.frozen<CladePick | undefined>(),
        /**
         * #property
         * the pieces of each contig a setting names a piece of, as last filed,
         * which a reload files under the same names
         */
        namedPieces: types.frozen<readonly FiledPiece[] | undefined>(),
      }),
    )
    .volatile((): MultiWayVolatiles => ({
      /** #volatile */
      fetchedFeatures: undefined,
      /** #volatile */
      seenAttributeRanges: {},
      /** #volatile */
      laneGenes: unlandedLaneFetch(),
      /** #volatile */
      laneDescriptions: new Map(),
      /** #volatile */
      describedLanes: new Set(),
      /** #volatile */
      lanesBeingDescribed: new Set(),
      /** #volatile */
      releasedLanes: new Set(),
      /**
       * #volatile
       * per adjacent mate-lane pair, at the lanes' own coordinates
       */
      laneLinks: unlandedLaneFetch(),
      /**
       * #volatile
       * per mate lane, a gene table's rows on the lane's own window
       */
      laneGroups: unlandedLaneFetch(),
      /** #volatile */
      laneTrackData: unlandedLaneFetch(),
      /**
       * #volatile
       * the lane track mark instance under the pointer
       */
      laneTrackHover: undefined,
      /** #volatile */
      hoverTarget: undefined,
      /** #volatile */
      clickedTarget: undefined,
      /** #volatile */
      laneDecisions: new Map(),
      /**
       * #volatile
       * the decisions `laneDecisions` were made from
       */
      laneDecisionsFrom: undefined,
      /**
       * #volatile
       * the view's `offsetPx` the stack was last laid out against
       */
      renderOriginPx: 0,
      /**
       * #volatile
       * the view's `bpPerPx` the stack was last laid out at; 0 before the
       * first layout
       */
      renderBpPerPx: 0,
      /** #volatile */
      laneTransitions: new Map(),
      /** #volatile */
      laneMotionClockMs: 0,
      /**
       * #volatile
       * the structure order graph haplotype lanes stack by while nothing pins
       * one, with the window and lane selection it was worked out on
       */
      heldLaneOrder: undefined,
      /**
       * #volatile
       * the piece lanes as last filed, whose names a refetch's pieces take
       */
      filedPieces: [],
      /** #volatile */
      laneMotionHalfway: new Set(),
      /** #volatile */
      laneDragPx: new Map(),
    }))
    .volatile(laneTreeState)
    .actions(self => {
      function observeRibbonFeatures(features: readonly Feature[]) {
        self.seenAttributeRanges = widenAttributeRanges(
          self.seenAttributeRanges,
          featureAttributeRanges(
            features,
            ribbonChannelNames(self.adapterConfig),
          ),
        )
      }
      return {
        /** #action */
        setFeatures(
          features: Feature[],
          anchor: string = containingLgv(self).assemblyNames[0]!,
          lanes?: string[],
          ops: AlignmentOpsById = NO_OPS,
          skippers: readonly string[] = [],
          assemblyGaps: readonly AssemblyGap[] = [],
          gapsBeside: GapsBesideById = NO_GAPS_BESIDE,
        ) {
          self.fetchedFeatures = {
            anchor,
            features,
            ops,
            lanes,
            skippers,
            assemblyGaps,
            gapsBeside,
          }
          observeRibbonFeatures(features)
        },
        /**
         * #action
         * `GlobalFetchMixin`'s hook: the ortholog records were fetched for
         * the old displayed regions. The lane fetches stay, each held under
         * the key its own window stamps.
         */
        clearDisplaySpecificData() {
          self.fetchedFeatures = undefined
        },
        /** #action */
        setFiledPieces(pieces: readonly FiledPiece[]) {
          self.filedPieces = pieces
        },
        /** #action */
        setNamedPieces(pieces: readonly FiledPiece[] | undefined) {
          self.namedPieces = pieces
        },
        /** #action */
        beginDescribingLanes(names: string[]) {
          self.describedLanes = new Set([...self.describedLanes, ...names])
          self.lanesBeingDescribed = new Set([
            ...self.lanesBeingDescribed,
            ...names,
          ])
        },
        /** #action */
        endDescribingLanes(
          names: string[],
          descriptions: Record<string, AssemblyDescription>,
        ) {
          const ended = new Set(names)
          self.lanesBeingDescribed = new Set(
            [...self.lanesBeingDescribed].filter(name => !ended.has(name)),
          )
          if (Object.keys(descriptions).length > 0) {
            self.laneDescriptions = new Map([
              ...self.laneDescriptions,
              ...Object.entries(descriptions),
            ])
          }
        },
        /** #action */
        forgetUndescribedLanes() {
          self.describedLanes = new Set(
            [...self.describedLanes].filter(
              name =>
                self.laneDescriptions.has(name) ||
                self.lanesBeingDescribed.has(name),
            ),
          )
        },
        /**
         * #action
         * `specs` are the lanes current as the run lands, `anchor` the one
         * the run was issued under, and `kept` the lanes further off whose
         * genes stay while their window does
         */
        setLaneGenes(
          fetched: ReadonlyMap<string, HeldLaneGenes>,
          specs: LaneFetchSpec[],
          anchor: string,
          kept: readonly LaneFetchSpec[] = [],
        ) {
          self.laneGenes = landLaneFetch(
            self.laneGenes,
            fetched,
            specs,
            anchor,
            keptUnderLaneSpecs(kept),
          )
        },
        /** #action */
        setLaneTrackData(
          fetched: ReadonlyMap<string, HeldLaneTrack>,
          specs: LaneFetchSpec[],
          anchor: string,
        ) {
          self.laneTrackData = landLaneFetch(
            self.laneTrackData,
            fetched,
            specs,
            anchor,
          )
        },
        /** #action */
        setLaneLinks(
          fetched: ReadonlyMap<string, HeldLaneLinks>,
          specs: LaneFetchSpec[],
          anchor: string,
        ) {
          self.laneLinks = landLaneFetch(
            self.laneLinks,
            fetched,
            specs,
            anchor,
            keptUnderSpecKeys(specs),
          )
          for (const { links } of fetched.values()) {
            observeRibbonFeatures(links)
          }
        },
        /** #action */
        setLaneGroups(
          fetched: ReadonlyMap<string, HeldLaneGroups>,
          specs: LaneFetchSpec[],
          anchor: string,
        ) {
          self.laneGroups = landLaneFetch(
            self.laneGroups,
            fetched,
            specs,
            anchor,
          )
          for (const { features } of fetched.values()) {
            observeRibbonFeatures(features)
          }
        },
        /** #action */
        retryFailedLanes() {
          self.laneGenes = forgetFailedLanes(self.laneGenes)
          self.laneTrackData = forgetFailedLanes(self.laneTrackData)
          self.laneLinks = forgetFailedLanes(self.laneLinks)
          self.laneGroups = forgetFailedLanes(self.laneGroups)
        },
        /**
         * #action
         * writes `rows.kept`; undefined restores `configuredLanes`, or every
         * lane
         */
        setSelectedLanes(names: readonly string[] | undefined) {
          setConf(self, ['rows', 'kept'], names ?? [])
          self.cladePick = undefined
          self.hiddenLaneNames = undefined
          persistTrackConfigNow(self)
        },
        /**
         * #action
         * writes `rows.field`: a lane per genome, or per copy of the window
         */
        setLaneField(field: LaneRowsSetting) {
          setConf(self, ['rows', 'field'], field)
          persistTrackConfigNow(self)
        },
        /** #action */
        setRibbonColorField(field: string | undefined) {
          const ribbonColor = self.configuration.ribbons.encoding.color
          const painted = ribbonColorFieldOf(self)
          const written = writtenColorOf(ribbonColor)
          const next =
            field === undefined
              ? colorForValue(written, undefined)
              : colorForField(written, field, self.parkedColorOf('ribbons'))
          self.parkColor('ribbons', written, next)
          setConf(self, ['ribbons', 'encoding', 'color'], next)
          releaseHideUnlabelled(self, painted)
          self.seenAttributeRanges = {}
          observeRibbonFeatures(self.fetchedFeatures?.features ?? [])
          for (const { links } of self.laneLinks.held.values()) {
            observeRibbonFeatures(links)
          }
          for (const { features } of self.laneGroups.held.values()) {
            observeRibbonFeatures(features)
          }
        },
      }
    })
    .actions(configSlotActions)
    .views(self => ({
      /** #getter */
      get declaredLanes(): DeclaredLane[] {
        return declaredLanesOf(self.adapterHeader)
      },
      /** #getter */
      get starAnchor(): string | undefined {
        return starAnchorOf(self.adapterHeader)
      },
      /** #getter */
      get lgv() {
        return containingLgv(self)
      },
      /** #getter */
      get anchorAssemblyName() {
        return this.lgv.assemblyNames[0]!
      },
      /** #getter */
      get anchorAssembly() {
        return getSession(self).assemblyManager.get(this.anchorAssemblyName)
      },
      /**
       * #getter
       * the anchor assembly's canonical spelling of a refName
       */
      get anchorCanon(): (refName: string) => string {
        const assembly = this.anchorAssembly
        return refName => assembly?.getCanonicalRefName2(refName) ?? refName
      },
      /**
       * #getter
       * how the session spells a lane's genome and contigs
       */
      get laneAssemblies(): LaneAssemblies {
        return getSession(self).assemblyManager
      },
      /** #getter */
      get trackAssemblyNames() {
        return getTrackAssemblyNames(self.parentTrack)
      },
      /**
       * #getter
       * the genomes the adapter answers for, as it spells them: its config's,
       * else the lanes its file declares, else the track's
       */
      get adapterGenomes(): string[] {
        return adapterNamespaceNames(
          self.adapterConfig,
          this.declaredLanes.length > 0
            ? this.declaredLanes.map(lane => lane.name)
            : this.trackAssemblyNames,
        )
      },
      /**
       * #getter
       * the held anchor fetch, empty while none is held or the view's anchor
       * differs from the fetch's
       */
      get currentFetch() {
        const held = self.fetchedFeatures
        return held &&
          isSameAssemblyName(
            held.anchor,
            this.anchorAssemblyName,
            getSession(self).assemblyManager,
          )
          ? held
          : NO_FETCH
      },
      /** #getter */
      get anchorRecordsLoaded() {
        return this.currentFetch !== NO_FETCH
      },
      /** #getter */
      get features() {
        return this.currentFetch.features
      },
      /** #getter */
      get featureOps() {
        return this.currentFetch.ops
      },
      /**
       * #getter
       * the lanes that pass over the whole fetched window with no step in it
       */
      get windowSkippers() {
        return this.currentFetch.skippers
      },
      /**
       * #getter
       * the gaps in the lanes' assemblies over the fetched window, which no
       * lane states a change across
       */
      get assemblyGaps() {
        return this.currentFetch.assemblyGaps
      },
      /** #getter */
      get hoveredGroupKey() {
        return self.hoverTarget?.groupKey
      },
    }))
    .views(configSlotViews)
    .views(self => ({
      /** #getter */
      get hasLodCapableAdapter() {
        return trackHasLodTiers(self.parentTrack)
      },
      /**
       * #getter
       * read off the settled zoom, so a passing gesture refetches nothing
       */
      get lodTier() {
        return lodTierAt(self, self.host.coarseBpPerPx, self.resolution)
      },
      /** #getter */
      get liveLodTier() {
        return lodTierAt(self, self.lgv.bpPerPx, self.resolution)
      },
    }))
    .views(self => ({
      /** #getter */
      get viewSignature() {
        const blocks = self.staticBlockSignature
        return blocks === undefined ? undefined : `${blocks}|${self.lodTier}`
      },
    }))
    .views(self => ({
      /** #getter */
      get adapterCapabilities(): readonly string[] {
        const type = self.adapterConfig.type
        return typeof type === 'string'
          ? getEnv(self).pluginManager.getAdapterType(type).adapterCapabilities
          : []
      },
    }))
    .views(laneGroupViews)
    .views(filedGroupViews)
    .views(laneGroupListViews)
    .views(self => ({
      /** #getter */
      get ribbonColorAttributes(): string[] {
        return colorableColumns(declaredAttributes(self.adapterConfig))
      },
      /** #getter */
      get ribbonAttributeRanges(): Record<string, AttributeRange> {
        return orderAttributeLabels(
          self.seenAttributeRanges,
          self.ribbonColorDomain,
          self.ribbonColorRange,
        )
      },
    }))
    .views(self => ({
      /** #getter */
      get defaultOpacity() {
        return RIBBON_OPACITY
      },
      /**
       * #getter
       * the opacity every ribbon draws at before a field's fade
       */
      get opacityLevel() {
        return opacityLevel(
          self.ribbonOpacity,
          RIBBON_OPACITY,
          self.ribbonAttributeRanges,
        )
      },
    }))
    .actions(self => ({
      /**
       * #action
       * the Opacity slider: the constant, or under a field its range scaled so
       * its most opaque end equals `value`
       */
      setOpacity(value: number) {
        const setting = self.ribbonOpacity
        setConf(
          self,
          ['ribbons', 'encoding', 'opacity'],
          opacityMapsField(setting)
            ? {
                ...setting,
                scale: {
                  ...setting.scale,
                  range: opacityRangeAt(
                    setting,
                    value,
                    self.ribbonAttributeRanges,
                  ),
                },
              }
            : { ...setting, value },
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The slots an ordinal gene color deals its values into.
       */
      get geneColorSlots() {
        return heldColorSlots(self, self.geneColorEncoding)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The boxes' records and every lane's genes, which a gene color field
       * reads together
       */
      get geneColorRecords(): ColoredRecord[] {
        return [
          ...self.features.map(feature => ({ feature })),
          ...[...self.laneGenes.held.values()].flatMap(({ genes }) => genes),
        ]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * `geneColorSlots` once every value the boxes and lane genes show is
       * dealt as one batch, so the two take colors apart whichever lands first
       */
      get dealtGeneColorSlots() {
        dealGeneColors(
          self.geneColorEncoding,
          self.geneColorSlots,
          getEnv(self).pluginManager.jexl,
          self.geneColorRecords,
        )
        return self.geneColorSlots
      },
      /**
       * #getter
       * The ramp a numeric gene color field paints along, over the values the
       * boxes and lane genes show
       */
      get geneColorRamp(): ValueRamp | undefined {
        return geneColorRampOf(
          self.geneColorEncoding,
          getEnv(self).pluginManager.jexl,
          () => self.geneColorRecords,
        )
      },
      /**
       * #getter
       * whether the gene color, UTR color or name may read a gene's
       * transcripts and exons, which a lane otherwise leaves in the worker
       */
      get readsGeneParts(): boolean {
        const encoding = self.geneColorEncoding
        return [
          typeof encoding === 'object' ? encoding.field : encoding,
          self.geneColorSettings.utrColor,
          self.geneTextField,
        ].some(ref => typeof ref === 'string' && mayReadSubfeatures(ref))
      },
    }))
    .views(self => {
      const { jexl } = getEnv(self).pluginManager
      // a fresh resolver per data identity and settings, since each memoizes
      // by feature id
      interface Held {
        data: unknown
        settings: string
        ramp: ValueRamp | undefined
        colors: GeneColors
      }
      const colorsFor = (prev: Held | undefined, data: unknown): Held => {
        const settings = JSON.stringify(self.geneColorSettings)
        const ramp = self.geneColorRamp
        return prev !== undefined &&
          prev.data === data &&
          prev.settings === settings &&
          prev.ramp === ramp
          ? prev
          : {
              data,
              settings,
              ramp,
              colors: geneColors(
                self.configuration,
                self.geneColorEncoding,
                self.geneColorSettings.utrColor,
                jexl,
                self.dealtGeneColorSlots,
                ramp,
              ),
            }
      }
      let boxes: Held | undefined
      let lanes = new Map<string, Held>()
      return {
        /** #getter */
        get boxColors(): GeneColors {
          boxes = colorsFor(boxes, self.features)
          return boxes.colors
        },
        /**
         * #getter
         * a lane whose colors came to read transcripts it does not hold keeps
         * the colors it had until those land
         */
        get laneGeneColors(): ReadonlyMap<string, GeneColors> {
          lanes = new Map(
            [...self.laneGenes.held].map(([lane, held]) => {
              const prev = lanes.get(lane)
              return [
                lane,
                prev && self.readsGeneParts && !held.withParts
                  ? prev
                  : colorsFor(prev, held),
              ]
            }),
          )
          return new Map([...lanes].map(([lane, { colors }]) => [lane, colors]))
        },
      }
    })
    .views(adapterShapeViews)
    .views(self => ({
      /** #getter */
      get adapterDeclaresLanes(): boolean {
        return self.adapterCapabilities.includes('headerLanes')
      },
      /**
       * #getter
       * whether lane headers name a lane's changes and repeats; a graph's
       * walk lanes, the sources answering lane pairs on the anchor, name
       * neither
       */
      get namesLaneEvents(): boolean {
        return !self.adapterPairsOnAnchor
      },
      /**
       * #getter
       * the adapter answers a window's `lanePairs` in one call
       */
      get adapterBatchesLanePairs(): boolean {
        return self.adapterCapabilities.includes('lanePairBatches')
      },
      /**
       * #method
       * the canonical name, so two spellings of one lane share a key: a copy
       * lane's assembly and refName each canonical, where the session holds
       * its genome
       */
      laneKey(lane: string) {
        return laneKeyIn(getSession(self).assemblyManager, lane)
      },
      /**
       * #method
       * the lane's genome and every alias the session holds it under
       */
      laneSpellings(lane: string) {
        const assemblyName = laneGenome(lane)
        const { assemblyManager } = getSession(self)
        return [
          assemblyName,
          ...((assemblyManager.has(assemblyName) &&
            assemblyManager.get(assemblyName)?.allAliases) ||
            []),
        ]
      },
      /**
       * #getter
       * every session track, connections' included
       */
      get sessionTracksById(): ReadonlyMap<string, AnyTrackConfig> {
        return new Map(
          allSessionTracks(getSession(self)).map(track => [
            track.trackId,
            track,
          ]),
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the tracks added to the session, which an unnamed gene row takes only
       * where the config and its hubs have none, so adding one swaps no genes. Add
       * track writes an admin's, and JBrowse Desktop's, to the config instead
       * where it holds the track's genome
       */
      get addedTrackIds(): ReadonlySet<string> {
        return new Set(
          getSession(self).sessionTracks?.map(({ trackId }) => String(trackId)),
        )
      },
      /**
       * #getter
       * every trackId the session holds, undefined while a hub it lists is
       * loading or off, since an id it lacks may be one of that hub's
       */
      get knownTrackIds(): readonly string[] | undefined {
        // an embedded view's session has no connections at all
        const { connections = [], connectionInstances = [] } = getSession(
          self,
        ) as Partial<
          Pick<AbstractSessionModel, 'connections' | 'connectionInstances'>
        >
        return connectionInstances.length < connections.length ||
          connectionInstances.some(({ loading }) => loading)
          ? undefined
          : [...self.sessionTracksById.keys()]
      },
      /**
       * #method
       * the tracks `entries` names for the lane keyed `key`, best first:
       * plain ids, then `{assembly}` entries, each in entry order
       */
      namedLaneTracks(entries: readonly string[], key: string) {
        const spellings = [...new Set(self.laneSpellings(key))]
        return laneTrackIds(entries, spellings).flatMap(id => {
          const track = self.sessionTracksById.get(id)
          return track &&
            getConfAssemblyNamesOrNone(track).some(
              name => self.laneKey(name) === key,
            )
            ? [track]
            : []
        })
      },
    }))
    .views(rowSpanViews)
    .views(laneIndelViews)
    .views(laneSourceViews)
    .views(laneFetchViews)
    .views(laneDomainViews)
    .views(laneTreeOrderViews)
    .views(laneTreeAxisViews)
    .views(laneSelectionViews)
    .views(self => ({
      /**
       * #getter
       * the pieces last filed on each contig that `rows`, the hidden lanes, a
       * clade pick, the pins or a freeze names a piece of: all of them, or a
       * piece filed afresh could take a name a setting holds for another
       */
      get piecesNamedInSettings(): readonly FiledPiece[] {
        const names = [
          ...getConf(self, ['rows', 'sort']),
          ...getConf(self, ['rows', 'kept']),
          ...Object.keys(getConf(self, ['rows', 'labels'])),
          ...Object.keys(getConf(self, ['rows', 'colors'])),
          ...(self.hiddenLaneNames ?? []),
          ...(self.cladePick?.before.kept ?? []),
          ...(self.cladePick?.before.hidden ?? []),
          ...(self.lanePins ?? []).map(pin => pin.lane),
          ...Object.keys(self.frozenLanes?.decisions ?? {}),
        ]
        const contigKey = (lane: string) => {
          const contig = pieceContig(lane)
          return contig === undefined ? [] : [self.laneKey(contig)]
        }
        const contigs = new Set(names.flatMap(contigKey))
        return contigs.size > 0
          ? self.filedPieces.filter(({ lane }) =>
              contigKey(lane).some(key => contigs.has(key)),
            )
          : []
      },
    }))
    .views(fetchLaneSelectionViews)
    .views(self => ({
      /**
       * reads only user-controlled state, never a fetch's output, or it loops
       */
      rpcProps() {
        return { haplotypes: self.fetchLaneSelection }
      },
      /** #getter */
      get anchorLocString() {
        const view = self.lgv
        return view.coarseVisibleLocStrings || view.visibleLocStrings
      },
      /** #method */
      holdsAssembly(lane: string) {
        return getSession(self).assemblyManager.has(laneGenome(lane))
      },
      /** #method */
      holdsTemporarily(assemblyName: string) {
        const name = self.laneKey(laneGenome(assemblyName))
        return (getSession(self).temporaryAssemblies ?? []).some(
          conf => isObject(conf) && conf.name === name,
        )
      },
      /**
       * #method
       * whether a genome is not in the session and no plugin described it
       */
      lacksAssembly(genome: string) {
        return (
          !this.holdsAssembly(genome) &&
          self.describedLanes.has(genome) &&
          !self.lanesBeingDescribed.has(genome)
        )
      },
    }))
    .views(laneNameKeyViews)
    .views(laneNameViews)
    .views(againstAnchorViews)
    .views(ribbonKeyViews)
    .views(unalignedLaneViews)
    .views(placelessLaneViews)
    .views(self => ({
      /**
       * #getter
       * the lines the key row takes: the marks every lane source draws alike,
       * whose longest list is known before a draw (the anchor's line where the
       * lanes are read against it, the ribbons' orientation,
       * each indel color where `ribbons.indels` paints them, a mismatch and a
       * lane's sequence), laid across the canvas. None where no lane is placed,
       * so a pan that draws more or less moves no lane
       */
      get keyRows(): number {
        const noun = headerDeclaresHaplotypeLanes(self.adapterHeader)
          ? 'haplotype'
          : 'lane'
        const marks = [
          ...anchorLineKey(self.againstAnchor, 'beside'),
          ...(self.ribbonColorField === 'strand'
            ? ribbonColorScales('strand', self.ribbonAttributeRanges, {
                ...self.ribbonKeyOptions,
                mismatch: bandInk().sequence,
                indels:
                  self.ribbonIndels === 'full'
                    ? CIGAR_OP_I | CIGAR_OP_D | CIGAR_OP_N
                    : NO_CIGAR_OPS,
              })
            : []),
          ...laneSequenceKey(true, noun),
          ...laneTrackKeyScales(
            self.configuration.laneTracks.map(({ name, marks }) => ({
              name,
              range: laneMarkEntriesOf([{ marks }]).entries.some(
                mark => mark.valued,
              )
                ? WIDEST_RANGE_TEXT
                : '',
            })),
          ),
        ]
        return self.showLegend && self.filedLanes.length > 0
          ? keyRowsOf(
              keyRowEntries(marks).map(entry => entry.label),
              self.canvasWidthPx - self.treeReservePx - KEY_CLOSE_PX,
            )
          : 0
      },
      /**
       * #getter
       * the band above the anchor lane the key row stands in, which no lane
       * enters
       */
      get keyBandPx(): number {
        return this.keyRows * KEY_LINE_PX
      },
    }))
    .views(laneRowAssemblyViews)
    .views(laneCapacityViews)
    .views(laneShownViews)
    .views(self => ({
      /**
       * #getter
       * the anchor is never a lane, and a lane past `laneCapacity` is
       * offered unticked
       */
      get laneUniverse(): LaneChoice[] {
        const placed = self.filedLanes
        const genomes = new Set(
          placed.map(lane => self.laneKey(laneGenome(lane))),
        )
        const universe = laneUniverseOf({
          anchor: self.anchorAssemblyName,
          mateNames: [
            ...placed,
            ...[
              ...self.windowSkippers,
              ...self.windowGaps.map(g => g.assemblyName),
            ].filter(name => !genomes.has(self.laneKey(name))),
            ...self.spannedLanes,
          ],
          unaligned: self.unalignedChosenLanes,
          declared: self.declaredLanes,
          trackAssemblies: self.trackAssemblyNames,
          keyOf: self.laneKey,
          labelOf: name => self.laneLabel(name),
          selection: self.laneSelection,
          hidden: self.hiddenLanes,
          featuresLoaded: self.anchorRecordsLoaded,
          landedLanes: self.currentFetch.lanes,
          underFloor: self.copyLanesUnderFloor,
        })
        const shown = new Set(self.rowAssemblies.map(self.laneKey))
        return self.lanesPastCapacity > 0
          ? universe.map(lane => ({
              ...lane,
              drawn: lane.drawn && shown.has(self.laneKey(lane.name)),
            }))
          : universe
      },
    }))
    .views(self => ({
      /**
       * #method
       * a lane's contig as its loaded assembly holds it, null where the
       * loaded assembly has no such contig, undefined until it loads or
       * where the session does not hold it
       */
      loadedContigOf(
        lane: string,
        refName: string,
      ): { start: number; end: number } | null | undefined {
        if (!self.holdsAssembly(lane)) {
          return undefined
        }
        const assembly = getSession(self).assemblyManager.get(laneGenome(lane))
        const regions = assembly?.regions
        if (!assembly || !regions) {
          return undefined
        }
        const index = assembly.refNameToIndex?.get(
          assembly.getCanonicalRefName2(refName),
        )
        return index === undefined ? null : (regions[index] ?? null)
      },
    }))
    .views(laneRowProblemViews)
    .views(self => {
      const superConfigProblemsOf = self.configProblemsOf
      return {
        /**
         * #method
         * the schema's rules, a gene color or name whose `jexl:` does not
         * compile, each `rows` setting that cannot draw as written
         * (`rowProblemsOf`), then what no strip or gene row can draw
         */
        configProblemsOf(conf: AnyConfigurationModel): string[] {
          const { pluginManager } = getEnv(self)
          const trackIds = self.knownTrackIds
          const { laneGeneTracks, laneTracks } = laneTrackSlotsOf(conf)
          return [
            ...superConfigProblemsOf(conf),
            ...configJexlProblems(conf, pluginManager.jexl),
            ...self.rowProblemsOf(conf),
            ...laneGeneTrackProblems(laneGeneTracks, trackIds),
            ...laneTrackProblems(laneTracks, trackIds, pluginManager),
          ]
        },
      }
    })
    .views(anchorRowViews)
    .views(laneOrderViews)
    .views(laneStructureOrderViews)
    .views(self => ({
      /**
       * #getter
       * the genomes the lanes draw that the session lacks, each once however
       * many copy lanes it draws
       */
      get lanesToDescribe(): string[] {
        return [...new Set(self.rowAssemblies.map(laneGenome))].filter(
          name =>
            !self.describedLanes.has(name) &&
            (!self.holdsAssembly(name) || self.holdsTemporarily(name)),
        )
      },
      /** #getter */
      get laneAssemblyConfs() {
        const out = new Map<string, Record<string, unknown>>()
        for (const [lane, { assembly }] of self.laneDescriptions) {
          if (assembly && !self.releasedLanes.has(lane)) {
            out.set(lane, assembly)
          }
        }
        return out
      },
      /**
       * #getter
       * Whether the host is a linear view, which a lane's "Go to" moves.
       */
      get hostNavigates() {
        return hostIsLinearView(self)
      },
      /** #getter */
      get canReanchor() {
        const anchor = self.laneKey(self.anchorAssemblyName)
        const declared = self.declaredLanes
        return (
          hostIsLinearView(self) &&
          self.starAnchor === undefined &&
          (declared.length === 0 ||
            declared.some(lane => self.laneKey(lane.name) === anchor))
        )
      },
      /**
       * #getter
       * the bp the canvas spans: a lane's bpPerPx is this times its rung over
       * `canvasWidthPx`, so the two read one width or every lane but the
       * anchor is scaled against a box it doesn't fill
       */
      get visibleBpSpan() {
        const view = self.lgv
        return view.initialized ? self.canvasWidthPx * view.bpPerPx : 0
      },
      /**
       * #getter
       * the zoom the stack is laid out at, which a gesture draws through
       * `viewScale` until a restamp
       */
      get stackBpPerPx() {
        return self.renderBpPerPx > 0 ? self.renderBpPerPx : self.lgv.bpPerPx
      },
    }))
    .actions(laneOrderHoldActions)
    .actions(laneFieldActions)
    .actions(laneSelectionActions)
    .actions(laneColorActions)
    .actions(laneColorDialogActions)
    .actions(self => ({
      /** #action */
      openLaneSelection() {
        getSession(self).queueDialog(handleClose => [
          LaneSelectionDialog,
          { model: self, handleClose },
        ])
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the groups the settled blocks meet, cut as `windowGroupsOn` cuts them
       */
      get windowGroups() {
        const view = self.lgv
        const { displayedRegions, coarseBpPerPx, coarseOffsetPx } = view
        return view.initialized && self.anchorAssembly
          ? windowGroupsOn(
              {
                layout: {
                  displayedRegions,
                  bpPerPx: coarseBpPerPx,
                  offsetPx: coarseOffsetPx,
                },
                canon: self.anchorCanon,
              },
              self.groups,
              canvasBlocks(
                view.settledDynamicBlocks,
                coarseOffsetPx + self.canvasWidthPx,
                coarseBpPerPx,
              ),
              self.featureOps,
            )
          : { shown: [], fit: [] }
      },
    }))
    .views(self => ({
      /**
       * #getter
       * uncut at the viewport edge, cut only at a displayed region's end
       */
      get visibleGroups() {
        return self.windowGroups.shown
      },
      /**
       * #getter
       * the visible groups cut to the viewport, which each lane's frame fits
       */
      get fitGroups() {
        return self.windowGroups.fit
      },
      /** #getter */
      get stackBpSpan() {
        return self.lgv.initialized ? self.canvasWidthPx * self.stackBpPerPx : 0
      },
      /** #getter */
      get tickIntervalBp() {
        return tickIntervalFor(this.stackBpSpan)
      },
      /**
       * #getter
       * every lane's band, the anchor's first
       */
      get stackGeometry() {
        return laneGeometry(
          self.lanesPastCapacity > 0
            ? self.height - MORE_LANES_NOTICE_PX
            : self.height,
          1 + self.rowAssemblies.length,
          self,
        )
      },
      /** #getter */
      get scrollContentHeight() {
        return this.stackGeometry.contentHeight
      },
      /**
       * #getter
       * keyed by each lane's own spelling, not by `laneKey`
       */
      get laneGeneTracks() {
        const entries = getConf(self, 'laneGeneTracks')
        return laneGeneTracksOf({
          lanes: self.laneOrder,
          keyOf: lane => self.laneKey(laneGenome(lane)),
          tracks: self.sessionTracksById.values(),
          isAdded: ({ trackId }) => self.addedTrackIds.has(trackId),
          namedTracks: key => self.namedLaneTracks(entries, key),
          takesFallback: lane => this.laneTakesFallbackGenes(lane),
        })
      },
      /**
       * #method
       * whether a lane with no gene track named for it fetches its genome's
       * best annotation track: the anchor always, a mate while the stack is
       * not `lanesCrowded`
       */
      laneTakesFallbackGenes(lane: string) {
        return (
          !self.lanesCrowded ||
          self.laneKey(laneGenome(lane)) ===
            self.laneKey(self.anchorAssemblyName)
        )
      },
    }))
    .views(laneTreeSidebarViews)
    .actions(laneTreeActions)
    .views(self => ({
      /**
       * #getter
       * each lane's gene track config as a hydrated track reads it, so a
       * frozen entry's `displayDefaults` and retired display types count
       */
      get laneGeneTrackEntries() {
        const { pluginManager } = getEnv(self)
        const out = new Map<string, TrackConfigEntry>()
        for (const [lane, track] of self.laneGeneTracks) {
          const entry = toTrackConfigEntry(track)
          try {
            out.set(
              lane,
              isStateTreeNode(track)
                ? entry
                : preprocessTrackConfigSnapshot(pluginManager, entry),
            )
          } catch {
            out.set(lane, entry)
          }
        }
        return out
      },
      /** #getter */
      get laneGeneAdapters() {
        const out = new Map<string, Record<string, unknown>>()
        for (const [lane, track] of self.laneGeneTracks) {
          out.set(
            lane,
            toTrackConfigEntry(track).adapter as Record<string, unknown>,
          )
        }
        for (const lane of self.laneOrder) {
          const geneAdapter = self.laneDescriptions.get(
            laneGenome(lane),
          )?.geneAdapter
          if (
            geneAdapter &&
            !out.has(lane) &&
            self.laneTakesFallbackGenes(lane)
          ) {
            out.set(lane, geneAdapter)
          }
        }
        return out
      },
      /**
       * #method
       * the track a lane gene's selection names: the lane's gene track, or one
       * per lane under this display where a described genome brings the genes
       */
      laneSelectionTrackId(assemblyName: string) {
        return (
          self.laneGeneTracks.get(assemblyName)?.trackId ??
          `${self.id}:${self.laneKey(assemblyName)}`
        )
      },
    }))
    .views(self => ({
      /** #getter */
      get scrollViewportHeight() {
        return self.height
      },
      /**
       * #getter
       * how much the view has zoomed in since the stack was laid out
       */
      get viewScale() {
        const view = self.lgv
        return view.initialized ? self.stackBpPerPx / view.bpPerPx : 1
      },
      /**
       * #getter
       * stack px `x` lands on screen at `scale * x + offset`: the zoom and
       * the scroll since the stack was laid out
       */
      get viewMap(): LaneMap {
        const view = self.lgv
        const scale = this.viewScale
        return {
          scale,
          offset: view.initialized
            ? scale * self.renderOriginPx - view.offsetPx
            : 0,
        }
      },
      /**
       * #getter
       * whether the screen shows stack px the stack did not lay out
       * (`stackReach`), or a zoom has stretched it past `ZOOM_RESTAMP_FACTOR`
       */
      get stackStale() {
        if (!self.lgv.initialized) {
          return false
        }
        const { scale, offset } = this.viewMap
        const width = self.canvasWidthPx
        const [lo, hi] = stackReach(width)
        return (
          scale > ZOOM_RESTAMP_FACTOR ||
          scale < 1 / ZOOM_RESTAMP_FACTOR ||
          -offset / scale < lo ||
          (width - offset) / scale > hi
        )
      },
      /**
       * #method
       * whether the displayed region holding an anchor coord is reversed
       */
      anchorReversedAt(coord: AnchorCoord) {
        return anchorReversedAt(self.lgv.displayedRegions, coord)
      },
    }))
    .views(self => ({
      /**
       * #method
       * the view at `bpPerPx`, laid out against `originPx`, as the lanes
       * decide against it
       */
      anchorStageAt(originPx: number, bpPerPx: number): AnchorStage {
        return {
          layout: {
            displayedRegions: self.lgv.displayedRegions,
            bpPerPx,
            offsetPx: originPx,
          },
          originPx,
          width: self.canvasWidthPx,
          canon: self.anchorCanon,
        }
      },
      /**
       * #getter
       * the view at `stackBpPerPx`, laid out against `renderOriginPx`, as the
       * lanes draw against it
       */
      get anchorStage(): AnchorStage {
        return this.anchorStageAt(self.renderOriginPx, self.stackBpPerPx)
      },
      /**
       * #method
       * undefined once the pivot is off the displayed regions
       */
      laneFrameOf(
        decision: LaneDecision,
        assemblyName: string,
      ): RowFrame | undefined {
        return laneFrameOn(this.anchorStage, decision, d =>
          self.laneOpenings(assemblyName, d.refName, d.flipped),
        )
      },
    }))
    .views(self => ({
      /** #getter */
      get rowFrames(): Map<string, RowFrame | undefined> {
        const out = new Map<string, RowFrame | undefined>()
        for (const assemblyName of self.rowAssemblies) {
          const decision = self.laneDecisions.get(assemblyName)
          const frame = decision && self.laneFrameOf(decision, assemblyName)
          const motion = frame && self.laneTransitions.get(assemblyName)
          const morphFrom = motion?.from.flatMap(seed => {
            const from = self.laneFrameOf(seed.decision, assemblyName)
            return from ? [{ frame: from, weight: seed.weight }] : []
          })
          out.set(
            assemblyName,
            frame && motion && morphFrom?.length === motion.from.length
              ? { ...frame, morphFrom }
              : frame,
          )
        }
        return out
      },
      /**
       * #getter
       * true only while the view, on the anchor the lanes froze on, still shows
       * part of the window they froze on
       */
      get lanesFrozen(): boolean {
        const frozen = self.frozenLanes
        return (
          frozen !== undefined &&
          self.laneKey(frozen.anchor) ===
            self.laneKey(self.anchorAssemblyName) &&
          self.lgv.dynamicBlocks.contentBlocks.some(block =>
            touchesWindow(frozen.window, block),
          )
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * empty unless `lanesFrozen`; a decision a span made is not the
       * reader's to keep once the span is gone
       */
      get frozenDecisions(): ReadonlyMap<string, LaneDecision> {
        return new Map(
          self.lanesFrozen
            ? Object.entries(self.frozenLanes!.decisions).filter(
                ([, decision]) => !decision.span,
              )
            : [],
        )
      },
      /**
       * #method
       * at the settled view, as `fitGroups` are cut to it: which group is the
       * pivot and what the hold test counts are judged in it. A lane in
       * `frozen` keeps its frozen decision, and a spanned lane its
       * `rowSpanDecisions` one, which the lane below votes against as it
       * would a frozen one
       */
      settledLaneDecisions({
        previous,
        frozen,
      }: {
        previous: ReadonlyMap<string, LaneDecision | undefined>
        frozen: ReadonlyMap<string, LaneDecision>
      }) {
        const { coarseOffsetPx, coarseBpPerPx } = self.lgv
        return decideWithRowSpans(
          self.rowAssemblies,
          self.laneKey,
          self.rowSpanDecisions,
          frozen,
          held =>
            decideLanesOn(self.anchorStageAt(coarseOffsetPx, coarseBpPerPx), {
              groups: self.fitGroups,
              assemblyNames: self.rowAssemblies,
              anchorRow: self.anchorRow,
              vsAnchor: readsCopies(self.laneField),
              everyContig: headerDrawsEveryContig(self.adapterHeader),
              previous,
              frozen: held,
              pins: self.pinsInForce,
              openingsOf: self.laneOpenings,
            }),
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * whether the lanes stand where the records and the view as they are now
       * put them, which a landing or a settled view leaves behind until
       * `setLaneFrames` has decided again
       */
      get lanesDecided(): boolean {
        const { laneDecisions, laneDecisionsFrom: previous } = self
        if (previous === undefined) {
          return true
        }
        if (!self.lgv.initialized) {
          return false
        }
        const now = self.settledLaneDecisions({
          previous,
          frozen: self.frozenDecisions,
        })
        // by lane, since a move of the rows alone leaves the held map as it was
        return (
          now.size === laneDecisions.size &&
          [...now].every(
            ([lane, decision]) =>
              laneDecisions.has(lane) &&
              deepEqual(laneDecisions.get(lane), decision),
          )
        )
      },
    }))
    .actions(self => {
      function setFrozenDecision(
        assemblyName: string,
        decision: LaneDecision | undefined,
      ) {
        const decisions = Object.fromEntries(self.frozenDecisions)
        if (decision) {
          decisions[assemblyName] = decision
        } else {
          delete decisions[assemblyName]
        }
        self.frozenLanes = { ...self.frozenLanes!, decisions }
      }
      function setLaneDragPx(assemblyName: string, dxPx: number | undefined) {
        if (dxPx !== undefined && self.isSpannedLane(assemblyName)) {
          return
        }
        const next = new Map(self.laneDragPx)
        if (dxPx === undefined) {
          next.delete(assemblyName)
        } else {
          next.set(assemblyName, dxPx)
        }
        self.laneDragPx = next
      }
      function setPin(
        assemblyName: string,
        flip: boolean,
        pin: LanePin | undefined,
      ) {
        self.lanePins = withPin(
          self.lanePins ?? [],
          p =>
            isFlipPin(p) === flip &&
            pinnedRowOf(
              p,
              self.rowAssemblies,
              self.anchorAssemblyName,
              self.laneKey,
            ) === assemblyName,
          pin,
        )
      }
      function nudgeLane(assemblyName: string, dxPx: number) {
        const base = self.laneDecisions.get(assemblyName)
        if (
          self.lanesFrozen &&
          base &&
          dxPx !== 0 &&
          !self.isSpannedLane(assemblyName)
        ) {
          const nudged = nudgeDecision(
            base,
            dxPx,
            (base.rung * self.visibleBpSpan) / self.canvasWidthPx,
            self.anchorReversedAt,
            d => self.laneOpenings(assemblyName, d.refName, d.flipped),
          )
          setFrozenDecision(assemblyName, nudged)
          self.laneDecisions = new Map(self.laneDecisions).set(
            assemblyName,
            nudged,
          )
        }
      }
      function realign(assemblyName: string) {
        if (self.lanesFrozen) {
          const previous = new Map(self.laneDecisions)
          previous.delete(assemblyName)
          const frozen = new Map(self.frozenDecisions)
          frozen.delete(assemblyName)
          setFrozenDecision(
            assemblyName,
            self.settledLaneDecisions({ previous, frozen }).get(assemblyName),
          )
        }
      }
      return {
        /** #action */
        setLanesFrozen(flag: boolean) {
          self.frozenLanes = flag
            ? {
                anchor: self.anchorAssemblyName,
                decisions: Object.fromEntries(
                  [...self.laneDecisions].filter(
                    (entry): entry is [string, LaneDecision] => !!entry[1],
                  ),
                ),
                window: mergeContiguousRegions(
                  self.lgv.dynamicBlocks.contentBlocks,
                ),
              }
            : undefined
          self.laneDragPx = new Map()
        },
        /** #action */
        realignLane(assemblyName: string) {
          realign(assemblyName)
        },
        /**
         * #action
         * slides a mate lane `dxPx` screen px, only while the lanes are frozen
         */
        nudgeLane(assemblyName: string, dxPx: number) {
          nudgeLane(assemblyName, dxPx)
        },
        /** #action */
        setLaneDragPx(assemblyName: string, dxPx: number) {
          setLaneDragPx(assemblyName, dxPx)
        },
        /** #action */
        endLaneDrag(assemblyName: string) {
          const dxPx = self.laneDragPx.get(assemblyName)
          setLaneDragPx(assemblyName, undefined)
          if (dxPx !== undefined) {
            nudgeLane(assemblyName, dxPx)
          }
        },
        /**
         * #action
         * a contig, or a block on it; `undefined` lets the lane choose again
         */
        pinLane(
          assemblyName: string,
          pin: Omit<LanePlacePin, 'lane'> | undefined,
        ) {
          setPin(assemblyName, false, pin && { lane: assemblyName, ...pin })
          realign(assemblyName)
        },
        /** #action */
        flipLane(assemblyName: string) {
          const decision = self.laneDecisions.get(assemblyName)
          if (decision) {
            setPin(assemblyName, true, {
              lane: assemblyName,
              refName: decision.refName,
              flipped: !decision.flipped,
              anchor: self.anchorAssemblyName,
            })
            realign(assemblyName)
          }
        },
        /** #action */
        unpinLaneFlip(assemblyName: string) {
          setPin(assemblyName, true, undefined)
          realign(assemblyName)
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       * lays the lanes out against where the view is now and at its zoom; a
       * lane's drawn position does not depend on the stamp, only what the
       * stack clips to and how far a gesture stretches it do
       */
      restampOrigin() {
        self.renderOriginPx = self.lgv.offsetPx
        self.renderBpPerPx = self.lgv.bpPerPx
      },
    }))
    .actions(self => {
      let stampedCoarse = { offsetPx: Number.NaN, bpPerPx: Number.NaN }
      function setHalfway(next: ReadonlySet<string>) {
        const held = self.laneMotionHalfway
        if (
          next.size !== held.size ||
          [...next].some(lane => !held.has(lane))
        ) {
          self.laneMotionHalfway = next
        }
      }
      return {
        /**
         * #action
         * stamps the view as it is now (`restampOrigin`) when the settled
         * view moved or the decisions changed, so a fetch landing mid-pan
         * builds no extra stack
         */
        setLaneFrames(
          decisions: Map<string, LaneDecision | undefined>,
          from?: Map<string, LaneDecision | undefined>,
        ) {
          const previous = self.laneDecisions
          self.laneDecisionsFrom = from
          const { coarseOffsetPx, coarseBpPerPx } = self.lgv
          if (
            coarseOffsetPx !== stampedCoarse.offsetPx ||
            coarseBpPerPx !== stampedCoarse.bpPerPx ||
            !sameDecisions(previous, decisions)
          ) {
            stampedCoarse = { offsetPx: coarseOffsetPx, bpPerPx: coarseBpPerPx }
            self.restampOrigin()
            self.laneDecisions = decisions
            const nowMs = morphClockMs()
            self.laneTransitions = laneTransitionsAfter({
              previous,
              next: decisions,
              running: self.laneTransitions,
              drawnAtMs: self.laneMotionClockMs,
              nowMs,
              allowed: animationAllowed(getSession(self).animationMode),
              frameOf: (decision, assemblyName) =>
                self.laneFrameOf(decision, assemblyName),
              width: self.canvasWidthPx,
            })
            setHalfway(lanesPastHalfway(self.laneTransitions, nowMs))
          }
        },
        /** #action */
        advanceAnimation(nowMs: number) {
          self.laneMotionClockMs = nowMs
          const running = laneTransitionsRunning(self.laneTransitions, nowMs)
          if (running.size !== self.laneTransitions.size) {
            self.laneTransitions = running
          }
          setHalfway(lanesPastHalfway(running, nowMs))
        },
        /** #action */
        endAnimation() {
          if (self.laneTransitions.size > 0) {
            self.laneTransitions = new Map()
          }
          setHalfway(new Set())
        },
      }
    })
    .views(self => ({
      /** #getter */
      get anchorFetchRegions(): FetchRegion[] {
        const view = self.lgv
        return view.initialized
          ? mergeContiguousRegions(view.staticBlocks.contentBlocks)
          : []
      },
      /**
       * #getter
       * what the anchor's strips read, each visible region's as a mate lane's
       * is, cut to the region displayed
       */
      get anchorStripRegions(): FetchRegion[] {
        const view = self.lgv
        if (!view.initialized) {
          return []
        }
        // regions that abut are one stretch of sequence, on screen and off
        const displayed = mergeContiguousRegions(view.displayedRegions)
        return mergeContiguousRegions(view.settledDynamicBlocks).map(
          ({ assemblyName, refName, start, end }) => ({
            assemblyName,
            refName,
            ...stripRegionOf(
              { min: start, max: end },
              self.stackBpSpan,
              displayed.find(
                region =>
                  region.assemblyName === assemblyName &&
                  region.refName === refName &&
                  region.start <= start &&
                  region.end >= end,
              ),
            ),
          }),
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the zoom each lane is laid out at, which a gesture draws through
       * `viewScale` until a restamp
       */
      get laneBpPerPx(): ReadonlyMap<string, number> {
        return new Map([
          [self.anchorAssemblyName, self.stackBpPerPx],
          ...[...self.rowFrames].flatMap(([lane, frame]) =>
            frame
              ? [[lane, frameBpPerPx(frame, self.canvasWidthPx)] as const]
              : [],
          ),
        ])
      },
    }))
    .views(self => ({
      /**
       * #getter
       * what each lane's dependent fetches ask for: the anchor's merged blocks,
       * and each held, framed lane's window, a spanned lane's under its
       * contig's canonical name, so records landing refetch nothing
       */
      get laneWindows(): ReadonlyMap<string, LaneWindow> {
        const out = new Map<string, LaneWindow>()
        if (!self.lgv.initialized) {
          return out
        }
        const regions = self.anchorFetchRegions
        if (regions.length) {
          out.set(self.anchorAssemblyName, {
            regions,
            stripRegions: self.anchorStripRegions,
            spanBp: self.stackBpSpan,
            bpPerPx: self.laneBpPerPx.get(self.anchorAssemblyName)!,
          })
        }
        for (const [assemblyName, frame] of self.rowFrames) {
          const region = frame && laneWindowRegion(frame)
          const [, ...beside] = rowFramesOf(frame)
          if (frame && region && self.holdsAssembly(assemblyName)) {
            const genome = laneGenome(assemblyName)
            const stripOf = (f: RowFrame) =>
              laneStripRegion(
                f,
                self.loadedContigOf(assemblyName, f.refName) ?? undefined,
              )
            const strip = stripOf(frame)
            const besideRegions = (
              regionOf: (f: RowFrame) => ReturnType<typeof laneWindowRegion>,
            ) =>
              beside.flatMap(f => {
                const own = regionOf(f)
                return own ? [{ ...own, assemblyName: genome }] : []
              })
            const named = {
              assemblyName: genome,
              refName:
                self.rowSpans.get(self.laneKey(assemblyName))?.refName ??
                region.refName,
            }
            out.set(assemblyName, {
              regions: [
                { ...region, ...named },
                ...besideRegions(laneWindowRegion),
              ],
              stripRegions: [
                ...(strip ? [{ ...strip, ...named }] : []),
                ...besideRegions(stripOf),
              ],
              spanBp: frame.max - frame.min,
              bpPerPx: self.laneBpPerPx.get(assemblyName)!,
            })
          }
        }
        return out
      },
      /** #getter */
      get lanePairs(): LanePair[] {
        return lanePairsOf(self.laneOrder, self.anchorAssemblyName)
      },
      /** #getter */
      get anchorlessGroups(): PlacedGroup[] {
        const anchor = self.laneKey(self.anchorAssemblyName)
        return anchorlessGroupsOf(
          [...self.laneGroups.held].map(
            ([lane, { features }]) => [lane, features] as const,
          ),
          assemblyName => self.laneKey(assemblyName) === anchor,
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * every framed lane's, near the screen or not; a lane scrolled off keeps
       * the genes it holds under one of these
       */
      get laneGenesWindowSpecs(): LaneGenesFetchSpec[] {
        return laneGenesFetchSpecsOf({
          windows: self.laneWindows,
          adapters: self.laneGeneAdapters,
          tracks: self.laneGeneTrackEntries,
          withParts: self.readsGeneParts,
        })
      },
      /**
       * #getter
       * the anchor lane's, and each mate lane's near the screen, so genes for
       * lanes further off fetch as they come near
       */
      get laneGenesFetchSpecs(): LaneGenesFetchSpec[] {
        const near = this.nearScreenLanes
        const anchor = self.anchorAssemblyName
        return this.laneGenesWindowSpecs.filter(
          spec => spec.lane === anchor || near.has(spec.lane),
        )
      },
      /**
       * #getter
       * a gene table read on each mate lane's window, for the rows the anchor
       * lacks; a star source indexes its anchor alone, so it has none to give
       */
      get laneGroupsFetchSpecs(): LaneGroupsFetchSpec[] {
        return self.laneFetchKinds.laneRows
          ? laneGroupsFetchSpecsOf(
              self.adapterConfig,
              self.rowAssemblies,
              self.laneWindows,
              self.lodTier,
            )
          : []
      },
      /**
       * #getter
       * the first lane whose band is on screen, so a scroll inside one band
       * changes no layer
       */
      get firstRowOnScreen() {
        return self.stackGeometry.rows.findIndex(
          row => row.bandEnd > self.scrollTop,
        )
      },
      /**
       * #getter
       * the last lane whose band is on screen, which bounds the stack px a
       * frame draws
       */
      get lastRowOnScreen() {
        return self.stackGeometry.rows.findLastIndex(
          row => row.bandStart < self.scrollTop + self.height,
        )
      },
      /**
       * #getter
       * the first lane whose gutter below is on screen or within a screen of
       * it, so a scroll that brings no gutter near changes no fetch spec
       */
      get firstNearGutterRow() {
        const { rows } = self.stackGeometry
        const near = gutterNearViewport(
          self.stackGeometry,
          self.scrollTop,
          self.height,
        )
        return rows.findIndex(
          (_row, i) => i + 1 < rows.length && near(i, i + 1),
        )
      },
      /**
       * #getter
       * the last lane whose gutter below is on screen or within a screen of
       * it, which with `firstNearGutterRow` bounds a contiguous run
       */
      get lastNearGutterRow() {
        const near = gutterNearViewport(
          self.stackGeometry,
          self.scrollTop,
          self.height,
        )
        const { rows } = self.stackGeometry
        return rows.findLastIndex(
          (_row, i) => i + 1 < rows.length && near(i, i + 1),
        )
      },
      /**
       * #getter
       * the lanes either side of a gutter on screen or within a screen of it
       */
      get nearScreenLanes(): ReadonlySet<string> {
        const first = this.firstNearGutterRow
        return new Set(
          first === -1
            ? []
            : self.laneOrder.slice(first, this.lastNearGutterRow + 2),
        )
      },
      /**
       * #getter
       * one spec per adjacent mate-lane pair whose gutter is on screen or
       * within a screen of it
       */
      get laneLinksFetchSpecs(): LaneLinksFetchSpec[] {
        const first = this.firstNearGutterRow
        const last = this.lastNearGutterRow
        return self.laneFetchKinds.lanePairs
          ? laneLinksFetchSpecsOf({
              adapterConfig: self.adapterConfig,
              pairs: self.lanePairs,
              windows: self.laneWindows,
              rowFrames: self.rowFrames,
              anchor: self.anchorAssemblyName,
              onAnchor: self.adapterPairsOnAnchor,
              lodTier: self.lodTier,
              nearViewport: upper => upper >= first && upper <= last,
            })
          : []
      },
    }))
    .views(self => ({
      /**
       * #getter
       * each lane track's `fromSequence`, where its type computes from the
       * reference (COMPUTES_FROM_REFERENCE), so each lane reads it through its
       * own genome
       */
      get laneTrackTemplates(): (Record<string, unknown> | undefined)[] {
        const { pluginManager } = getEnv(self)
        return self.configuration.laneTracks.map(
          layer =>
            laneTrackTemplateOf(layer.fromSequence, pluginManager).template,
        )
      },
    }))
    .views(self => ({
      /** #getter */
      get laneTrackSources(): Map<string, LaneTrackSource>[] {
        return laneTrackSourcesOf({
          lanes: self.laneOrder,
          trackFor: (layer, lane) =>
            self.namedLaneTracks(
              self.configuration.laneTracks[layer]!.tracks,
              self.laneKey(laneGenome(lane)),
            )[0],
          templates: self.laneTrackTemplates,
        })
      },
      /** #getter */
      get laneTracksFetchSpecs(): LaneTrackFetchSpec[] {
        const { laneTracks } = self.configuration
        return laneTrackFetchSpecsOf({
          layers: laneTracks,
          gates: laneTracks.map(configuration =>
            regionTooLargeConfigViews({ configuration }),
          ),
          sources: this.laneTrackSources,
          windows: self.laneWindows,
        })
      },
      /**
       * #getter
       * the lanes laid across the canvas and a screen either side; has no
       * lane genes, so a gene commit re-uploads no ribbon or tick
       */
      get laneStack(): LaneStack {
        const { assemblyManager } = getSession(self)
        const { anchorSpan } = self
        const heldAssembly = (assemblyName: string) =>
          self.holdsAssembly(assemblyName)
            ? assemblyManager.get(laneGenome(assemblyName))
            : undefined
        return laneStackOn(self.anchorStage, {
          assemblyNames: self.laneOrder,
          anchorRow: self.anchorRow,
          groups: [...self.visibleGroups, ...self.anchorlessGroups],
          rowFrames: self.rowFrames,
          contigOf: (assemblyName, refName) => {
            const assembly = heldAssembly(assemblyName)
            const index = assembly?.refNameToIndex?.get(refName)
            return index === undefined ? undefined : assembly?.regions?.[index]
          },
          contigsKnown: assemblyName =>
            heldAssembly(assemblyName)?.regions !== undefined,
          refNameAliasOf: assemblyName => {
            const assembly = heldAssembly(assemblyName)
            return (
              assembly && (refName => assembly.getCanonicalRefName2(refName))
            )
          },
          geometry: self.stackGeometry,
          pastHalfway: self.laneMotionHalfway,
          labelOf: assemblyName => self.laneLabel(assemblyName),
          anchorSpan: anchorSpan && {
            refName: anchorSpan.refName,
            start: anchorSpan.start,
            end: anchorSpan.end,
          },
        })
      },
    }))
    .views(self => ({
      /**
       * #getter
       * a lane's motion and slide, which `viewMap` then draws; a slide is in
       * screen px, so it divides out the zoom the view map applies
       */
      get laneMaps(): ReadonlyMap<number, LaneMap> {
        const out = new Map<number, LaneMap>()
        if (self.laneTransitions.size > 0 || self.laneDragPx.size > 0) {
          const nowMs = self.laneMotionClockMs
          self.laneStack.lanes.forEach(({ assemblyName, frame }, row) => {
            const motion = self.laneTransitions.get(assemblyName)
            const moving =
              motion && frame?.morphFrom
                ? laneMapAt(
                    frame.morphFrom,
                    frame,
                    laneMotionEase(motion, nowMs),
                    self.canvasWidthPx,
                  )
                : undefined
            const dx = self.laneDragPx.get(assemblyName) ?? 0
            if (moving || dx !== 0) {
              out.set(row, {
                scale: moving?.scale ?? 1,
                offset: (moving?.offset ?? 0) + dx / self.viewScale,
              })
            }
          })
        }
        return out
      },
    }))
    .views(self => ({
      /**
       * #method
       * the changes a lane's header states, led by those read on the strand
       * it is drawn on. Inversions alone where the lane can have more than was
       * read: off an indexed file, which holds whole genomes and whose coarse
       * tier folds the bases beside a gap, and where a record passes over the
       * whole window
       */
      statedLaneChanges(assemblyName: string, refName: string) {
        const flipped = self.laneDecisions.get(assemblyName)?.flipped
        const readWhole =
          !self.hasLodCapableAdapter && self.windowSkippers.length === 0
        return self.namesLaneEvents
          ? self
              .laneChanges(assemblyName, refName, flipped)
              .filter(({ kind }) =>
                readWhole ? kind !== 'unstated' : kind === 'inversion',
              )
          : []
      },
    }))
    .views(self => ({
      /** #getter */
      get groupsOfLane() {
        return groupsByLane(self.groups)
      },
      /** #getter */
      get laneHeaderRows() {
        const lanes = self.laneStack.lanes.map(lane => {
          return lane.frame?.morphFrom
            ? {
                ...lane,
                frame: shownFrame(
                  lane.frame,
                  self.laneMotionHalfway.has(lane.assemblyName),
                ),
              }
            : lane
        })
        return laneHeaderRows({
          lanes,
          shown: {
            bp: self.stackBpSpan,
            px: self.canvasWidthPx,
            length: self.lgv.coarseTotalBpDisplayStr,
          },
          anchorWhere: self.anchorLocString,
          inlineGlyphHeight: self.inlineLaneNames
            ? self.laneStack.glyphHeight
            : undefined,
          against: self.againstAnchor,
          changesOf: self.statedLaneChanges,
          repeatsOf: (assemblyName, refName) =>
            self.namesLaneEvents ? self.laneRepeats(assemblyName, refName) : [],
          placelessOf: self.placelessOf,
          colorOf: self.laneColor,
          matchedOf: lane => this.laneMatchedOf(lane),
          labelWrittenOf: assemblyName =>
            self.rowLabels.has(self.laneKey(assemblyName)),
          drawnFlippedOf: lane => {
            const pivot = self.laneDecisions.get(lane.assemblyName)?.pivotAnchor
            return (
              pivot !== undefined &&
              lane.frame !== undefined &&
              lane.frame.flipped !== self.anchorReversedAt(pivot)
            )
          },
        })
      },
      /**
       * #method
       * the stretch of a lane's contig from the first to the last base its
       * records match to the settled window, inside its frame; a gene
       * lane's frame. A spanned row's header states its span instead
       */
      laneMatchedOf(lane: Lane) {
        const region = laneRegion(lane)
        const own = this.groupsOfLane.get(lane.assemblyName) ?? []
        const aligned = own.some(group => !isNamedRecord(group.feature))
        return lane.frame && region
          ? aligned
            ? laneMatchedInterval(
                own,
                lane.assemblyName,
                lane.frame.refName,
                self.featureOps,
                self.lgv.settledDynamicBlocks,
                region,
                self.anchorCanon,
              )
            : region
          : undefined
      },
      /**
       * #method
       * the changes a lane's header chip names, largest first
       */
      shownChangesOf(lane: Pick<Lane, 'frame' | 'canon' | 'assemblyName'>) {
        return lane.frame
          ? shownLaneChanges(
              lane,
              self.statedLaneChanges(lane.assemblyName, lane.frame.refName),
            )
          : []
      },
      /**
       * #getter
       * the alignments the source answered for each adjacent mate-lane pair,
       * keyed `upper|lower`; a pair it has not answered draws nothing
       */
      get pairLinks(): ReadonlyMap<string, LaneLinks> {
        const out = new Map<string, LaneLinks>()
        for (const { key } of self.lanePairs) {
          const fetched = self.laneLinks.held.get(key)
          if (fetched !== undefined && fetched.links.length > 0) {
            out.set(key, fetched)
          }
        }
        return out
      },
      /**
       * #getter
       * the line beside the key, where one side of a shown lane pair has
       * repeated sequence without a ribbon; a pair with a spanned lane
       * raises none
       */
      get repeatNotice() {
        return showsRepeatNotice(
          self.lanePairs.filter(
            ({ upper, lower }) =>
              !self.isSpannedLane(upper) && !self.isSpannedLane(lower),
          ),
          this.pairLinks,
        )
          ? REPEAT_NOTICE
          : undefined
      },
      /**
       * #getter
       * the key row's band as far as it shows above the scroll, which the
       * SVG export leaves out, keying in a gutter of its own, unless it
       * holds the line beside the key, which the export draws there
       */
      get svgControlsStrip(): SvgControlsStrip {
        return {
          top: 0,
          height:
            this.repeatNotice === undefined
              ? Math.max(0, self.keyBandPx - self.scrollTop)
              : 0,
        }
      },
      /**
       * #getter
       * where the stack says that no lane has sequence placed in the window:
       * only on records fetched for this window and every lane the track
       * names, whatever is hidden, counting the track's lanes where it names
       * them
       */
      get noLanesNote(): { y: number; text: string } | undefined {
        const { lanes, glyphHeight } = self.laneStack
        const anchor = lanes.find(lane => lane.isAnchor)
        return anchor &&
          isDataCurrent(self.loadedFetchKey, self.currentFetchKey) &&
          !self.error &&
          self.laneChoice.length === 0 &&
          self.filedLanes.length === 0
          ? {
              y:
                anchor.glyphTop +
                glyphHeight +
                self.geneLabelPx +
                2 * LABEL_FONT_SIZE,
              text: noLanesPlacedText(
                self.configuredLanes.length,
                headerDeclaresHaplotypeLanes(self.adapterHeader),
              ),
            }
          : undefined
      },
      /**
       * #getter
       * the centre, in stack px, of each gutter whose lane pair was asked for
       * and has not landed
       */
      get loadingGutterYs(): number[] {
        const pending = new Set(
          staleLaneSpecs(self.laneLinksFetchSpecs, self.laneLinks).map(
            spec => spec.lane,
          ),
        )
        const ys = self.lanePairs.flatMap(({ key, row }) => {
          const y = this.gutterY(row)
          return pending.has(key) && y !== undefined ? [y] : []
        })
        return ys.length > 0 ? ys : NO_GUTTER_YS
      },
      /**
       * #method
       * the centre, in stack px, of the gutter under the lane at `row`
       */
      gutterY(row: number) {
        const { lanes, glyphHeight } = self.laneStack
        const upper = lanes[row]
        const lower = lanes[row + 1]
        return upper && lower
          ? (upper.glyphTop + glyphHeight + lower.layerTop) / 2
          : undefined
      },
      /**
       * #getter
       * the error each lane's gene, group or lane track fetch failed with, by lane
       */
      get laneFetchErrors(): ReadonlyMap<string, unknown> {
        const failed = [
          ...failedLanesOf(self.laneGenes, self.laneGenesFetchSpecs),
          ...failedLanesOf(self.laneGroups, self.laneGroupsFetchSpecs),
        ].map(([spec, { error }]) => [spec.lane, error] as const)
        const failedLayers = failedLanesOf(
          self.laneTrackData,
          self.laneTracksFetchSpecs,
        ).map(([spec, { error }]) => [spec.assemblyName, error] as const)
        return failed.length + failedLayers.length > 0
          ? new Map([...failed, ...failedLayers])
          : NO_FETCH_ERRORS
      },
      /**
       * #getter
       * the centre, in stack px, of each gutter whose lane pair failed to
       * load, with the error
       */
      get failedGutters(): { y: number; error: unknown }[] {
        const failed = new Map(
          failedLanesOf(self.laneLinks, self.laneLinksFetchSpecs).map(
            ([spec, held]) => [spec.lane, held],
          ),
        )
        const gutters = self.lanePairs.flatMap(({ key, row }) => {
          const error = failed.get(key)?.error
          const y = this.gutterY(row)
          return error !== undefined && y !== undefined ? [{ y, error }] : []
        })
        return gutters.length > 0 ? gutters : NO_FAILED_GUTTERS
      },
      /**
       * #getter
       * the centre, in stack px, of each gutter left empty because a lane's
       * genome is not in the session and no plugin described it, with those
       * lanes' labels
       */
      get unheldGutters(): { y: number; labels: string[] }[] {
        if (!self.laneFetchKinds.lanePairs) {
          return []
        }
        return unheldLanePairsOf({
          pairs: self.lanePairs,
          rowFrames: self.rowFrames,
          onAnchor: self.adapterPairsOnAnchor,
          isMissing: name => self.lacksAssembly(name),
        }).flatMap(({ row, missing }) => {
          const y = this.gutterY(row)
          return y === undefined
            ? []
            : [{ y, labels: missing.map(name => self.laneLabel(name)) }]
        })
      },
    }))
    .views(self => {
      // a zoom step moves the fetch specs these are read by and none of the
      // answers, and the corner notice would render each frame
      const sameTroubles = sameAsLast<LaneStripTrouble[]>()
      return {
        /**
         * #getter
         * what keeps each strip from drawing all it was asked to, by entry and
         * lane
         */
        get laneStripTroubles(): LaneStripTrouble[] {
          return sameTroubles(
            laneStripTroublesOf({
              layers: self.configuration.laneTracks,
              lanes: self.laneStack.lanes,
              sources: self.laneTrackSources,
              specs: self.laneTracksFetchSpecs,
              held: self.laneTrackData.held,
              isMissing: lane =>
                !!self.rowFrames.get(lane) &&
                self.lacksAssembly(laneGenome(lane)),
            }),
          )
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * an anchor span off the displayed regions, a strip drawing less than
       * it was asked to, and a `ribbons.filter` field no record carries, once
       * every lane pair that could carry it has landed
       */
      get liveNotices(): string[] {
        return [
          ...self.anchorSpanNotices,
          ...laneStripNotices(self.laneStripTroubles, lane =>
            self.laneLabel(lane),
          ),
          ...(self.loadingGutterYs.length > 0
            ? []
            : unreadRibbonNotices(self.ribbonFilter, [
                ...self.features,
                ...[...self.pairLinks.values()].flatMap(({ links }) => links),
              ])),
        ]
      },
      /**
       * #getter
       * in the stack's own px
       */
      get ribbonGeometry() {
        return buildRibbonGeometry({
          stack: self.laneStack,
          anchorRecords: self.features,
          anchorOps: self.featureOps,
          laneLinks: self.pairLinks,
          ribbonColor: self.ribbonColor,
          ribbonColorField: self.ribbonColorField,
          attributeRanges: self.ribbonAttributeRanges,
          opacity: self.ribbonOpacity,
          filter: self.ribbonFilter,
          paint: self.ribbonPaint,
          drawCurves: self.interpolate === 'bump',
          rowsVsAnchor: self.rowsVsAnchor,
          indels: self.ribbonIndels,
          assemblyGaps: self.assemblyGaps,
          gapsBeside: self.currentFetch.gapsBeside,
          graphNodes: self.adapterPairsOnAnchor,
          width: self.canvasWidthPx,
        })
      },
      /**
       * #getter
       * each insertion and deletion shape the ribbons paint: the op, its lane,
       * and its stretch on the lane and on the anchor, in bases and not cut to
       * the screen. Between two runs of one alignment, cut apart at an op of
       * 10 kb or more, it lists what is painted: all the skipped anchor bases as
       * one entry and all the added ones as another, and not each op. For a graph's
       * lanes it is one entry a change, by how many bases the lane has more or
       * fewer there. Two fetch
       * windows that overlap list a shape twice. Built with the drawing, so a
       * check can hold what is painted to a file's own alignments without
       * reading pixels. Empty while the records or the view have moved on and
       * the lanes are not decided on them yet
       */
      get paintedIndels(): readonly PaintedIndel[] {
        return self.lanesDecided ? this.ribbonGeometry.indels : NO_INDELS
      },
      /**
       * #getter
       * the ribbon colors the settled window shows, which the key lists
       */
      get ribbonInk() {
        return ribbonInkOnScreen(this.ribbonGeometry.cells, self.canvasWidthPx)
      },
    }))
    .views(self => ({
      /** #getter */
      get tickGeometry(): TickGeometry {
        return self.showLaneTicks
          ? buildTickGeometry({
              stack: self.laneStack,
              tickIntervalBp: self.tickIntervalBp,
              width: self.canvasWidthPx,
              color: bandInk().gridline,
            })
          : { cells: new Map(), layers: [] }
      },
      /**
       * #method
       * the lanes' bands across `width` px of `page`, which an SVG export
       * draws at its own width, the view's, on its own theme's page
       */
      bandCellOn(page: string, width: number): MultiWayCell {
        return {
          kind: 'glyphs',
          data: buildBandCell({
            ...self.stackGeometry,
            width,
            paper: bandGroundColor(),
            // a stripe spans the canvas, so it would run on past the end of a
            // row whose span stops short; one spanned lane drops every stripe
            stripe: self.spannedLanes.length ? undefined : bandInk().stripe,
            page,
          }),
        }
      },
      /** #getter */
      get bandCell(): MultiWayCell {
        return this.bandCellOn(
          getPaletteHost(self).palette.background.paper,
          self.canvasWidthPx,
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * px of the anchor's ticks across the displayed regions, over the reach
       * the anchor's rule draws
       */
      get anchorTickXs(): number[] {
        const step = self.tickIntervalBp
        return self.lgv.initialized && step > 0
          ? axisTickXs(
              self.anchorStage.layout,
              step,
              stackReach(self.canvasWidthPx),
              self.renderOriginPx,
            )
          : []
      },
      /**
       * #getter
       * the anchor's axis beside each lane read against it, ticked where
       * `axis.show` ticks the lanes
       */
      get anchorRule() {
        return self.rowsVsAnchor
          ? buildAnchorRule({
              stack: self.laneStack,
              ticks: self.showLaneTicks ? this.anchorTickXs : [],
              stroke: bandInk().text,
            })
          : undefined
      },
    }))
    .views(self => {
      interface LaneCellRow {
        lane: Lane
        genes: LaneGene[]
        colors: LaneGlyphColors
        glyphs: MultiWayCell
        boxes: MultiWayCell
        boxNames: NamedSpan[]
        geneGroups: Map<string, string>
      }
      // a row whose lane, genes and colors are unchanged keeps its cells
      function laneCellRows(previous: LaneCellRow[]) {
        const { laneGeneColors, boxColors } = self
        const { lanes, glyphHeight } = self.laneStack
        dealGroupColors(
          self.geneColorEncoding,
          self.geneColorSlots,
          self.visibleGroups,
          self.anchorlessGroups,
        )
        const laneGenes = self.laneGenes.held
        const ink = bandInk()
        return lanes.map((lane, row): LaneCellRow => {
          const colors = {
            genes: laneGeneColors.get(lane.assemblyName) ?? boxColors,
            boxes: boxColors,
            stroke: ink.text,
            divider: ink.divider,
            sequence: ink.sequence,
          }
          const genes = laneGenes.get(lane.assemblyName)?.genes ?? NO_GENES
          const prev = previous[row]
          if (
            prev?.lane === lane &&
            prev.genes === genes &&
            prev.colors.genes === colors.genes &&
            prev.colors.boxes === colors.boxes &&
            prev.colors.stroke === colors.stroke &&
            prev.colors.divider === colors.divider &&
            prev.colors.sequence === colors.sequence
          ) {
            return prev
          }
          const { glyphs, boxes, boxNames, geneGroups } = buildLaneCells({
            lane,
            genes,
            glyphHeight,
            width: self.canvasWidthPx,
            colors,
          })
          return {
            lane,
            genes,
            colors,
            glyphs: { kind: 'glyphs', data: glyphs },
            boxes: { kind: 'glyphs', data: boxes },
            boxNames,
            geneGroups,
          }
        })
      }
      let held: LaneCellRow[] = []
      return {
        /**
         * #getter
         * boxes before glyphs, so an in-order hit test finds a box over a gene
         */
        get laneCells() {
          held = laneCellRows(held)
          const cells = new Map<string, MultiWayCell>()
          held.forEach(({ glyphs, boxes }, row) => {
            cells.set(boxesKey(row), boxes)
            cells.set(glyphsKey(row), glyphs)
          })
          return {
            cells,
            boxNames: new Map(
              held.map(({ lane, boxNames }) => [lane.assemblyName, boxNames]),
            ),
            geneGroups: new Map(
              held.map(({ lane, geneGroups }) => [
                lane.assemblyName,
                geneGroups,
              ]),
            ),
          }
        },
      }
    })
    .views(self => ({
      /** #getter */
      get laneGlyphCells() {
        return self.laneCells.cells
      },
      /** #getter */
      get laneBoxNames(): Map<string, NamedSpan[]> {
        return self.laneCells.boxNames
      },
      /**
       * #getter
       * per lane, each drawn gene's group, keyed by feature id
       */
      get laneGeneGroups(): Map<string, Map<string, string>> {
        return self.laneCells.geneGroups
      },
      /** #getter */
      get pinnedLabelGroups(): ReadonlySet<string> {
        return new Set(
          [self.hoveredGroupKey, self.clickedTarget?.groupKey].filter(
            (key): key is string => key !== undefined,
          ),
        )
      },
    }))
    .views(self => ({
      /** #getter */
      get geneTextOf(): (feature: Feature) => string | undefined {
        const read = fieldTextReader(
          self.geneTextField,
          getEnv(self).pluginManager.jexl,
        )
        return feature => read(feature) || undefined
      },
    }))
    .views(self => {
      function labelReader(
        text: (feature: Feature) => string | undefined,
        fontFamily: string | undefined,
      ) {
        const labels = new Map<Feature, GeneLabel | null>()
        return (feature: Feature) => {
          let label = labels.get(feature)
          if (label === undefined) {
            const name = text(feature)
            label = name
              ? {
                  name,
                  width: measureText(name, GENE_LABEL_FONT_PX, fontFamily),
                }
              : null
            labels.set(feature, label)
          }
          return label ?? undefined
        }
      }
      let memo = {
        text: getFeatureName,
        fontFamily: '' as string | undefined,
        genes: undefined as unknown,
        labelOf: labelReader(getFeatureName, ''),
      }
      let lastPlacement: {
        inputs: readonly unknown[]
        pinnedGroups: ReadonlySet<string>
        placed: PlacedLaneLabel[]
      } = { inputs: [], pinnedGroups: new Set(), placed: [] }
      return {
        /**
         * #method
         * placed in the stack's px, each name whole right of `screenStartPx`
         */
        laneGeneLabels(
          fontFamily: string | undefined,
          pinnedGroups: ReadonlySet<string> = new Set(),
          screenStartPx = 0,
        ): PlacedLaneLabel[] {
          if (!self.showGeneLabels) {
            return []
          }
          const text = self.geneTextOf
          const genes = self.laneGenes.held
          if (
            memo.text !== text ||
            memo.fontFamily !== fontFamily ||
            memo.genes !== genes
          ) {
            memo = {
              text,
              fontFamily,
              genes,
              labelOf: labelReader(text, fontFamily),
            }
          }
          const { labelOf } = memo
          const boxNames = self.laneBoxNames
          const groups = self.laneGeneGroups
          const width = self.canvasWidthPx
          const { lanes, glyphHeight } = self.laneStack
          const height = self.scrollContentHeight
          const crowded = self.lanesCrowded
          const anchorName = lanes.find(lane => lane.isAnchor)?.assemblyName
          const named = (assemblyName: string) =>
            !crowded || assemblyName === anchorName
          const inputs = [
            text,
            fontFamily,
            genes,
            lanes,
            crowded,
            glyphHeight,
            boxNames,
            groups,
            screenStartPx,
            width,
            height,
          ]
          const unchanged =
            inputs.every((input, i) => input === lastPlacement.inputs[i]) &&
            pinnedGroups.size === lastPlacement.pinnedGroups.size &&
            [...pinnedGroups].every(key => lastPlacement.pinnedGroups.has(key))
          if (!unchanged) {
            lastPlacement = {
              inputs,
              pinnedGroups,
              placed: placeLaneLabels({
                lanes,
                genesOf: assemblyName =>
                  named(assemblyName)
                    ? (genes.get(assemblyName)?.genes ?? [])
                    : [],
                boxesOf: assemblyName =>
                  named(assemblyName) ? (boxNames.get(assemblyName) ?? []) : [],
                labelOf,
                groupsOf: assemblyName => groups.get(assemblyName),
                pinnedGroups,
                glyphHeight,
                screenStartPx,
                width,
                height,
                fontFamily,
              }),
            }
          }
          return lastPlacement.placed
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * keys every lane, over the settled window, or the anchor lane alone
       * where every lane's values are too many to list
       */
      get geneColorScales(): ColorScale[] {
        const hitsByRow = self.laneStack.lanes.map((_lane, row) =>
          [boxesKey(row), glyphsKey(row)].flatMap(key => {
            const cell = self.laneGlyphCells.get(key)
            return cell?.kind === 'glyphs' ? cell.data.hits : []
          }),
        )
        return geneColorKey({
          hitsByRow,
          anchorRow: self.anchorRow,
          onScreen: [0, self.canvasWidthPx],
          setting: self.geneColorSettings.color,
          encoding: self.geneColorEncoding,
          held: self.geneColorSlots,
          ramp: self.geneColorRamp,
        })
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Paint every ribbon `value`, undefined returning to the strand colors.
       */
      setRibbonColorValue(value: string | undefined) {
        const painted = ribbonColorFieldOf(self)
        const written = writtenColorOf(
          self.configuration.ribbons.encoding.color,
        )
        const next = colorForValue(written, value)
        self.parkColor('ribbons', written, next)
        setConf(self, ['ribbons', 'encoding', 'color'], next)
        releaseHideUnlabelled(self, painted)
      },
      /**
       * #action
       * the picker the ribbon Color by's Solid color... opens
       */
      openRibbonSolidColorDialog() {
        const written = getConf(self, ['ribbons', 'encoding', 'color', 'value'])
        queueSolidColorDialog(self, {
          label: 'Ribbon color',
          color: written ?? RIBBON_GREY,
          written,
          setColor: color => {
            this.setRibbonColorValue(color)
          },
        })
      },
      /**
       * #action
       * the picker the gene Color by's Solid color... opens
       */
      openSolidColorDialog() {
        queueSolidColorDialog(self, {
          label: 'Gene color',
          color: self.geneSolidColor ?? featureDefaultColor,
          written: self.geneColorSettings.color.value,
          setColor: self.setColorValue,
        })
      },
    }))
    .views(self => {
      // an equal list keeps its identity, so a color edit, which reaches no
      // mark entry, rebuilds no backend
      const sameEntries = sameAsLast<LaneMarkEntries>()
      return {
        /**
         * #getter
         * every lane track's marks end to end, as the mark list is built
         */
        get laneMarkEntries(): LaneMarkEntries {
          return sameEntries(laneMarkEntriesOf(self.configuration.laneTracks))
        },
        /**
         * #getter
         * the stack's marks and every lane track's, which the backend and
         * the export draw
         */
        get markList() {
          return multiwayMarkList(this.laneMarkEntries.entries)
        },
      }
    })
    .views(self => {
      // a fresh array per read would recolor every held payload on each read
      // nothing observes, so an equal one keeps the last one's identity
      const sameColors = sameAsLast<ColorSource[][]>()
      return {
        /**
         * #getter
         * where each lane track's marks take their color from, one per mark,
         * read the way the mark display reads its colors
         */
        get laneTrackColors(): ColorSource[][] {
          return sameColors(
            self.configuration.laneTracks.map(layer =>
              markColorsOf(
                layer.marks,
                markChannelsOf(layer.marks),
                self,
                [],
                undefined,
                UNSET_STRIP_COLOR,
              ),
            ),
          )
        },
        /**
         * #method
         * a held payload's layers, each colored as its mark declares
         */
        coloredLayersOf(held: HeldLaneTrack): EncodedChannels[] {
          const colors = this.laneTrackColors[held.layer]
          return held.channels.map((channels, mark) => {
            const color = colors?.[mark]
            return color ? coloredLaneTrack(channels, color) : channels
          })
        },
        /**
         * #method
         * whether any lane's zoom is in the range a strip's mark draws at, by
         * the mark's flat index
         */
        laneMarkShows(index: number) {
          const entry = self.laneMarkEntries.entries[index]
          return (
            entry !== undefined &&
            [...self.laneBpPerPx.values()].some(zoom =>
              markDrawsAt(entry, zoom),
            )
          )
        },
        /**
         * #getter
         * the color keys of every lane track mark whose color is a scale,
         * over every held lane's payload, at the marks' flat indices, as the
         * mark display builds its own
         */
        get laneTrackLegendSections(): MarkLegendSection[] {
          const { laneTracks } = self.configuration
          const marks = laneTracks.flatMap(layer => [...layer.marks])
          const { offsets } = self.laneMarkEntries
          const regions = [...self.laneTrackData.held.values()].map(held => {
            const layers: StoredLayer[] = []
            this.coloredLayersOf(held).forEach((layer, i) => {
              layers[(offsets[held.layer] ?? 0) + i] = layer
            })
            return { layers }
          })
          return buildMarkLegend(
            regions,
            i => this.laneMarkShows(i),
            (i, channel) => keySettingOf(marks[i], channel),
          )
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * each payload's region placed on its lane; a payload whose lane or
       * contig no longer draws is left out
       */
      get laneTrackPlacements() {
        return laneTrackPlacementsOf({
          lanes: self.laneStack.lanes,
          heights: self.laneTrackHeights,
          held: self.laneTrackData.held,
        })
      },
      /**
       * #method
       * the zoom a lane's window draws at, which its marks' zoom ranges gate on
       */
      laneTrackBpPerPxOf(assemblyName: string) {
        return self.laneBpPerPx.get(assemblyName) ?? 0
      },
      /**
       * #getter
       * the stack px the view shows once a move settles, which the lane
       * tracks' y scales fold the values of
       */
      get settledStackPx(): readonly [number, number] {
        const view = self.lgv
        const scale = view.initialized
          ? self.stackBpPerPx / view.coarseBpPerPx
          : 1
        const offset = view.initialized
          ? scale * self.renderOriginPx - view.coarseOffsetPx
          : 0
        return [-offset / scale, (self.canvasWidthPx - offset) / scale]
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the selected feature's glyph hits per row, which a pan leaves alone
       */
      get selectedGlyphHits() {
        const session = getSession(self)
        const boxId = self.selectedFeatureId
        return self.laneStack.lanes.map((lane, row) => {
          const geneId = selectedFeatureIdFor(
            session,
            self.laneSelectionTrackId(lane.assemblyName),
          )
          return [
            { key: boxesKey(row), id: boxId },
            { key: glyphsKey(row), id: geneId },
          ].flatMap(({ key, id }) => {
            const cell = self.laneGlyphCells.get(key)
            return id !== undefined && cell?.kind === 'glyphs'
              ? cell.data.hits.filter(
                  hit =>
                    uncutFeatureId(hit.feature.id()) === uncutFeatureId(id),
                )
              : []
          })
        })
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the ramp or threshold each lane track's bars paint numbers through,
       * one per mark and undefined for a mark colored another way; a ramp's
       * domain covers the values of every drawn lane, as `laneTrackDomains`
       * does for y, so one value takes one color in all of them
       */
      get laneTrackColorScales(): (MarkColorScale | undefined)[][] {
        const colors = self.laneTrackColors
        const drawn = colors.map(() => [] as { layers: EncodedChannels[] }[])
        for (const { held } of self.laneTrackPlacements) {
          drawn[held.layer]?.push({ layers: self.coloredLayersOf(held) })
        }
        return drawn.map((regions, layer) =>
          paintScalesOver(regions, colors[layer]!.length),
        )
      },
      /**
       * #getter
       * each lane track's `encoding.y.scale` and `origin`, as written
       */
      get laneTrackScaleSettings(): LaneTrackScaleSetting[] {
        return self.configuration.laneTracks.map(layer => {
          const { scale } = layer.encoding.y
          return {
            type: scale.type,
            domainMin: scale.domainMin,
            domainMax: scale.domainMax,
            zero: scale.zero,
            fenceQuantile: scale.fenceQuantile,
            constant: scale.constant,
            origin: layer.origin,
          }
        })
      },
      /**
       * #getter
       * each lane track's y domain and row count, shared by every lane;
       * undefined domain for one no drawn lane holds values for yet
       */
      get laneTrackScales() {
        return laneTrackScalesOf({
          placements: self.laneTrackPlacements,
          marks: self.laneMarkEntries,
          coloredLayersOf: held => self.coloredLayersOf(held),
          bpPerPxOf: assemblyName => self.laneTrackBpPerPxOf(assemblyName),
          settings: this.laneTrackScaleSettings,
          visiblePx: self.settledStackPx,
        })
      },
      /**
       * #getter
       * what the lane tracks' marks draw under, one scale per entry and, per
       * flat mark index, its color scale, size and band
       */
      get laneTracksState(): LaneTracksState {
        const { laneTracks } = self.configuration
        const marks = laneTracks.flatMap(layer => [...layer.marks])
        const { entries } = self.laneMarkEntries
        const markSizes = marks.map(mark => markSizeOf(mark))
        return {
          scales: this.laneTrackScales.map(scale => ({
            domainY: scale.domain ?? [0, 1],
            scaleTypeY: scale.scaleType,
            symlogConstantY: scale.symlogConstant,
            origin: scale.origin,
            rowCount: scale.rowCount,
            valueInsetPx: valueInsetPxOf(
              scale.drawing.map(i => ({
                type: entries[i]!.type,
                size: markSizes[i]!,
              })),
            ),
          })),
          colorScales: this.laneTrackColorScales.flat(),
          colorsFromY: self.laneTrackColors
            .flat()
            .map(color => color.kind === 'numbers' && color.fromY),
          markSizes,
          rowProportions: marks.map(mark => mark.mark.height.band),
        }
      },
      /** #getter */
      get laneTrackCells() {
        return laneTrackCellsOf({
          placements: self.laneTrackPlacements,
          marks: self.laneMarkEntries,
          coloredLayersOf: held => self.coloredLayersOf(held),
          bpPerPxOf: assemblyName => self.laneTrackBpPerPxOf(assemblyName),
        })
      },
      /** #getter */
      get namedCells(): ReadonlyMap<string, MultiWayCell> {
        return new Map<string, MultiWayCell>([
          [BANDS_KEY, self.bandCell],
          ...self.ribbonGeometry.cells,
          ...self.tickGeometry.cells,
          ...(self.anchorRule ? self.anchorRule.cells : []),
          ...this.laneTrackCells.cells,
          ...self.laneGlyphCells,
        ])
      },
      /**
       * #getter
       * back to front, bands first to cover the view's gridlines
       */
      get namedLayers(): MultiWayLayer[] {
        const { lanes } = self.laneStack
        return [
          { kind: 'glyphs', key: BANDS_KEY },
          ...self.ribbonGeometry.layers,
          ...self.tickGeometry.layers,
          ...(self.anchorRule ? [self.anchorRule.layer] : []),
          ...this.laneTrackCells.layers,
          ...lanes.flatMap(({ bandStart, bandEnd }, row): MultiWayLayer[] => {
            const ySpan = [bandStart, bandEnd] as const
            return [
              { kind: 'glyphs', key: glyphsKey(row), row, ySpan },
              { kind: 'glyphs', key: boxesKey(row), row, ySpan },
            ]
          }),
        ]
      },
      /** #getter */
      get hoveredFeatureId() {
        return ribbonFeatureId(self.ribbonGeometry, self.hoverTarget)
      },
      /** #getter */
      get clickedFeatureId() {
        return ribbonFeatureId(self.ribbonGeometry, self.clickedTarget)
      },
      /** #getter */
      get hoverInk(): HighlightRect[] {
        const { hoveredGroupKey } = self
        const { lanes, glyphHeight } = self.laneStack
        return hoveredGroupKey === undefined
          ? NO_INK
          : lanes.flatMap((lane, row) =>
              (lane.placements.get(hoveredGroupKey)?.spans ?? []).map(span =>
                drawnRect(
                  screenMapOf(self, row),
                  span,
                  lane.glyphTop - self.scrollTop,
                  glyphHeight,
                ),
              ),
            )
      },
      /** #getter */
      get selectionInk(): HighlightRect[] {
        const selected = self.selectedGlyphHits
        return selected.some(hits => hits.length > 0)
          ? selected.flatMap((hits, row) =>
              hits.map(hit =>
                drawnRect(
                  screenMapOf(self, row),
                  [hit.x1, hit.x2],
                  hit.y1 - self.scrollTop,
                  hit.y2 - hit.y1,
                ),
              ),
            )
          : NO_INK
      },
      /** #getter */
      get highlightStyle(): HighlightStyle {
        return 'shade'
      },
      /** #getter */
      get groundPalette() {
        return bandPalette
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the words each blank strip prints in its own band, in stack px
       */
      get laneStripNotes(): LaneStripNote[] {
        const { laneStripTroubles } = self
        return laneStripTroubles.length > 0
          ? laneStripNotesOf(
              laneStripTroubles,
              self.laneStack.lanes,
              self.laneTrackHeights,
            )
          : NO_STRIP_NOTES
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the alignments a ribbon color by category marks at a lane's edge,
       * since their other end is not in view. A gene-pair source marks its
       * unelected matches instead, and lanes each read against the anchor
       * have no edge of its to mark
       */
      get offscreenEnds(): readonly OffscreenEnd[] {
        return self.offscreenDrawn &&
          self.features.length > 0 &&
          !ticksUnelectedMatches(self.features) &&
          !self.rowsVsAnchor
          ? offscreenEndsOf({
              stack: self.laneStack,
              anchorRecords: self.features,
              laneLinks: self.pairLinks,
              namesPxOf: lane =>
                self.laneGenes.held.get(lane)?.genes.length
                  ? self.geneLabelPx
                  : 0,
              width: self.canvasWidthPx,
              field: self.ribbonColorField,
              ribbonColor: self.ribbonColor,
              attributeRanges: self.ribbonAttributeRanges,
              opacity: self.ribbonOpacity,
              filter: self.ribbonFilter,
              paint: self.ribbonPaint,
            })
          : NO_ENDS
      },
      /**
       * #method
       * the boxes of `offscreenEnds` the scrolled window shows, in content px,
       * under a render state's maps: the export's rests every lane
       */
      offscreenEndBoxesOn(
        maps: Pick<MultiWayRenderState, 'laneMaps' | 'viewMap'>,
        width: number,
      ) {
        const { scrollTop, height } = self
        return this.offscreenEnds
          .map(end => ({
            ...offscreenEndBox(end, screenMapOf(maps, end.row)),
            color: end.color,
            key: `${end.row}-${end.record.id()}`,
          }))
          .filter(
            box =>
              box.y + box.height > scrollTop &&
              box.y < scrollTop + height &&
              box.x + box.width > 0 &&
              box.x < width,
          )
      },
      /** #getter */
      get offscreenEndBoxes() {
        return this.offscreenEndBoxesOn(self, self.canvasWidthPx)
      },
    }))
    .views(self => ({
      /** #getter */
      get colorScales(): ColorScale[] {
        const scales: ColorScale[] = [
          ...self.geneColorScales,
          ...ribbonColorScales(
            self.ribbonColorField,
            self.ribbonAttributeRanges,
            {
              ...self.ribbonKeyOptions,
              alpha: self.opacityLevel,
              mismatch: self.ribbonInk.mismatches
                ? mismatchCss(self.ribbonColorField)
                : undefined,
              indels: self.ribbonInk.indels,
            },
          ),
        ]
        const drawn = drawnRibbonScales(
          [...scales, ...this.laneSequenceScales],
          new Set([
            ...self.ribbonInk.colors,
            ...self.offscreenEnds.map(end => end.color & 0xffffff),
          ]),
        ).filter(scale => !colorScaleIsEmpty(scale))
        const geneColor = self.geneColorSettings.color
        const ribbonColor = colorSnapshotOf(
          self.configuration.ribbons.encoding.color,
        )
        return [
          ...anchorLineKey(self.againstAnchor, self.anchorRule?.side),
          ...fadedRibbonScales(
            declaresOneKey(geneColor, ribbonColor)
              ? mergeSharedFieldKey(
                  drawn,
                  geneColor.legend.title ??
                    ribbonColor.legend.title ??
                    geneColor.field,
                )
              : drawn,
            self.opacityLevel,
          ),
          // after the ribbons, whose title heads the key
          ...offscreenEndKey(self.offscreenEnds.length > 0),
          ...this.laneTrackKey,
          ...constantKeyScales(
            laneTrackMarks(self.configuration.laneTracks),
            i => self.laneMarkShows(i),
          ),
          ...markColorScales(self.laneTrackLegendSections),
        ]
      },
      /**
       * #getter
       * the strips' names in the order they stack, each with the range its
       * values draw over, which is the one axis a strip has
       */
      get laneTrackKey(): ColorScale[] {
        return laneTrackKeyScales(
          self.configuration.laneTracks.map(({ name }, i) => ({
            name,
            range: laneTrackRangeText(self.laneTrackScales[i]?.domain),
            color: constantStripColor(self.laneTrackColors[i]),
          })),
        )
      },
      /**
       * #getter
       * the key to an alignment lane's sequence bar
       */
      get laneSequenceScales(): ColorScale[] {
        const asked = new Map(
          self.laneGenesFetchSpecs.map(spec => [spec.lane, spec.key]),
        )
        const geneless = (lane: string) => {
          const key = asked.get(lane)
          const held = self.laneGenes.held.get(lane)
          return (key === undefined || held?.key === key) && !held?.genes.length
        }
        return laneSequenceKey(
          self.laneStack.lanes.some(
            lane =>
              drawsSequenceBar(lane) &&
              self.nearScreenLanes.has(lane.assemblyName) &&
              geneless(lane.assemblyName),
          ),
          headerDeclaresHaplotypeLanes(self.adapterHeader)
            ? 'haplotype'
            : 'lane',
        )
      },
      /**
       * #getter
       * the scales the key row lists: the marks every lane source draws alike
       */
      get keyRowScales(): ColorScale[] {
        const orientation = self.ribbonColorField === 'strand'
        return this.colorScales.filter(
          scale =>
            scale.id === 'anchor-line' ||
            scale.id === 'lane-sequence' ||
            scale.id === LANE_TRACK_KEY_ID ||
            (orientation && scale.id === 'ribbons'),
        )
      },
      /**
       * #getter
       * the floating key: every scale the key row leaves out, the colors data
       * picks, such as a gene's or a ribbon field's
       */
      get legendSpec(): LegendSpec {
        const row = new Set(this.keyRowScales.map(scale => scale.id))
        return legendSpecOf(
          this.colorScales.filter(
            scale =>
              !row.has(scale.id) &&
              !self.dismissedLegendSections.includes(scale.id),
          ),
        )
      },
      /** #getter */
      get legendRight(): number {
        return SCALE_COLUMN_PX
      },
      /**
       * #getter
       * the anchor lane's foot, so the floating key sits in the gutter under
       * it rather than over the genes every lane is read against
       */
      get legendTop(): number {
        const { rows, glyphHeight } = self.stackGeometry
        const anchor = rows[self.anchorRow]
        return anchor
          ? Math.max(
              0,
              anchor.glyphTop + glyphHeight + self.geneLabelPx - self.scrollTop,
            )
          : 0
      },
    }))
    .views(self => ({
      /** #getter */
      get outlineCells(): ReadonlyMap<string, MultiWayCell> {
        const featureId = self.clickedFeatureId
        const out = new Map<string, MultiWayCell>()
        if (featureId > 0) {
          for (const [key, cell] of self.ribbonGeometry.cells) {
            if (cell.kind === 'ribbons') {
              out.set(outlineKey(key), {
                kind: 'outline',
                data: cell.data,
                featureId,
              })
            }
          }
        }
        return out
      },
    }))
    .views(self => ({
      /**
       * #getter
       * keyed by `sharedBackendKey`
       */
      get renderCells(): ReadonlyMap<number, MultiWayCell> {
        const out = new Map<number, MultiWayCell>()
        for (const [key, cell] of self.namedCells) {
          out.set(sharedBackendKey(key), cell)
        }
        for (const [key, cell] of self.outlineCells) {
          out.set(sharedBackendKey(key), cell)
        }
        return out
      },
      /**
       * #getter
       * the layers of the lanes on screen, back to front, each outline
       * immediately over the gutter it traces
       */
      get renderLayers(): ReadonlyMap<number, MultiWayLayer> {
        const { rows } = self.stackGeometry
        const top = rows[self.firstRowOnScreen]?.bandStart ?? -Infinity
        const bottom = rows[self.lastRowOnScreen]?.bandEnd ?? Infinity
        const out = new Map<number, MultiWayLayer>()
        for (const layer of self.namedLayers) {
          const ySpan = layerYSpan(layer)
          if (!ySpan || (ySpan[0] < bottom && ySpan[1] > top)) {
            out.set(sharedBackendKey(layer.key), layer)
            const key = outlineKey(layer.key)
            if (layer.kind === 'ribbons' && self.outlineCells.has(key)) {
              out.set(sharedBackendKey(key), {
                kind: 'outline',
                key,
                ribbon: layer,
              })
            }
          }
        }
        return out
      },
      /**
       * #getter
       * in draw order
       */
      get ribbonRegions(): ReadonlyMap<number, SyntenyInstanceData> {
        const out = new Map<number, SyntenyInstanceData>()
        for (const [key, cell] of self.ribbonGeometry.cells) {
          if (cell.kind === 'ribbons') {
            out.set(sharedBackendKey(key), cell.data)
          }
        }
        return out
      },
      /**
       * #getter
       * the upper and lower row of each ribbon layer, keyed by
       * `sharedBackendKey`
       */
      get ribbonLayerRows(): ReadonlyMap<number, readonly [number, number]> {
        return new Map(
          self.ribbonGeometry.layers.map(
            layer => [sharedBackendKey(layer.key), layer.rows] as const,
          ),
        )
      },
      /**
       * #getter
       * `ribbonGeometry.pairs` keyed by `sharedBackendKey`
       */
      get ribbonPairs(): ReadonlyMap<
        number,
        readonly (RibbonPair | undefined)[]
      > {
        return new Map(
          [...self.ribbonGeometry.pairs].map(
            ([key, pairs]) => [sharedBackendKey(key), pairs] as const,
          ),
        )
      },
    }))
    .views(self => ({
      /** #getter */
      get renderState(): MultiWayRenderState {
        return {
          canvasWidth: self.canvasWidthPx,
          canvasHeight: self.height,
          viewMap: self.viewMap,
          scrollTopPx: self.scrollTop,
          hoveredFeatureId: self.hoveredFeatureId,
          clickedFeatureId: self.clickedFeatureId,
          laneMaps: self.laneMaps,
          groundColor: bandGroundColor(),
          layers: self.renderLayers,
          laneTracks: self.laneTracksState,
        }
      },
    }))
    .views(self => ({
      /** #getter */
      get renderBlocks() {
        return multiwayBlocks(self.renderState)
      },
      /** #getter */
      get ribbonPickState(): SyntenyRenderState {
        return ribbonPickState(self.renderState)
      },
    }))
    .views(self => {
      const pick = createSyntenyPicker()
      return {
        /**
         * #method
         * `x` and `y` are container-relative; the topmost ribbon wins
         */
        pickRibbonAt(x: number, y: number) {
          return pick(
            self.ribbonRegions,
            self.ribbonPickState,
            self.canvasWidthPx,
            x,
            y,
          )
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * whether lanes tick their unelected matches: a gene-pair source only
       */
      get ticksUnelected() {
        return ticksUnelectedMatches(self.features)
      },
      /**
       * #getter
       * each lane's matches for the anchors in view that it draws no ribbon
       * for, since they sit on a contig or block it did not elect
       */
      get unelectedLanes() {
        return this.ticksUnelected && self.offscreenDrawn
          ? unelectedLanesOf(self.laneStack, self.geneLabelPx)
          : []
      },
      /**
       * #getter
       * the unelected lanes whose ticks the scrolled window shows
       */
      get shownUnelectedLanes() {
        const { scrollTop, height } = self
        return this.unelectedLanes.filter(
          ({ top, markPx }) =>
            top + markPx > scrollTop && top < scrollTop + height,
        )
      },
    }))
    .views(self => ({
      /**
       * #method
       * `x` and `y` are container-relative
       */
      unelectedHitAt(x: number, y: number): HoverTarget | undefined {
        const oy = y + self.scrollTop
        const anchor = self.laneStack.lanes.find(lane => lane.isAnchor)
        for (const lane of self.shownUnelectedLanes) {
          const hit = unelectedMatchAt(
            lane,
            unelectedStrip(lane, self.canvasWidthPx, self.viewMap),
            x,
            oy - lane.top,
          )
          const group = hit && anchor?.placements.get(hit.groupKey)?.group
          if (group) {
            const locus = assembleLocString({
              ...hit,
              refName: lane.canon(hit.refName),
            })
            return {
              label: [
                hit.count > 1
                  ? `${lane.label} also matches ${locus}, the nearest of ${hit.count} matches here`
                  : `${lane.label} also matches ${locus}`,
                'Click to place the lane there',
              ].join('\n'),
              feature: group.feature,
              trackId: self.parentTrack.configuration.trackId,
              groupKey: hit.groupKey,
              pin: {
                lane: lane.assemblyName,
                refName: hit.refName,
                at: Math.round((hit.start + hit.end) / 2),
              },
            }
          }
        }
        return undefined
      },
      /**
       * #method
       * `y` is container-relative; undefined unless the lanes are frozen,
       * and over a spanned lane
       */
      slidableLaneAt(y: number): string | undefined {
        const oy = y + self.scrollTop
        const { lanes, glyphHeight } = self.laneStack
        const lane = self.lanesFrozen
          ? lanes.find(
              lane =>
                !lane.isAnchor &&
                oy >= lane.bandTop &&
                oy <= lane.glyphTop + glyphHeight + self.geneLabelPx,
            )
          : undefined
        // a span places its lane, so a slide would not move it
        return lane?.frame && !lane.frame.span ? lane.assemblyName : undefined
      },
      /**
       * #method
       * the lane track mark instance under container-relative `x`, `y`,
       * through the mark display's hit test over the strip it is in
       */
      laneTrackHitAt(x: number, y: number): LaneTrackHover | undefined {
        const state = self.renderState
        const strip = laneStripAt(state, x, y)
        const cell =
          strip && self.renderCells.get(strip.block.displayedRegionIndex)
        const data = cell?.kind === 'laneTrack' ? cell.data : undefined
        const region = data?.request?.region
        if (!strip || !data || !region) {
          return undefined
        }
        const { block, layer } = strip
        const lane = self.laneStack.lanes[layer.row]
        const { offsets, entries } = self.laneMarkEntries
        const hit = findMarkHit(
          x,
          y,
          [{ ...block, displayedRegionIndex: 0 }],
          new Map([[0, hitIndexedRegion(data)]]),
          laneHitMarksOf(entries),
          {
            ...laneStripState(state, block),
            bpPerPx:
              Math.abs(block.end - block.start) /
              (block.screenEndPx - block.screenStartPx),
          },
          [region],
          (a, b) => a === b,
        )
        return (
          hit && {
            hit,
            layer: hit.markIndex - (offsets[layer.entry] ?? 0),
            heading: [
              self.configuration.laneTracks[layer.entry]?.name,
              lane?.label,
            ]
              .filter(Boolean)
              .join(', '),
            request: data.request,
          }
        )
      },
      /**
       * #method
       * `x` and `y` are container-relative
       */
      hitTest(x: number, y: number): HoverTarget | undefined {
        return (
          this.unelectedHitAt(x, y) ??
          this.offscreenEndHitAt(x, y) ??
          this.laneHitAt(x, y)
        )
      },
      /**
       * #method
       * `x` and `y` are container-relative
       */
      offscreenEndHitAt(x: number, y: number): HoverTarget | undefined {
        const end = offscreenEndAt(
          self.offscreenEnds,
          row => screenMapOf(self, row),
          x,
          y + self.scrollTop,
        )
        return (
          end && {
            label: ribbonTooltip(
              end.label,
              [],
              end.record,
              self.ribbonAttributeRanges,
            ),
            feature: end.record,
            linkId: end.record.id(),
            trackId: self.parentTrack.configuration.trackId,
            loci: end.loci,
          }
        )
      },
      /**
       * #method
       * `x` and `y` are container-relative
       */
      laneHitAt(x: number, y: number): HoverTarget | undefined {
        const oy = y + self.scrollTop
        const { lanes, glyphHeight } = self.laneStack
        const row = lanes.findIndex(
          lane => oy >= lane.glyphTop && oy <= lane.glyphTop + glyphHeight,
        )
        if (row >= 0) {
          const px = packedPx(screenMapOf(self, row), x)
          for (const key of [boxesKey(row), glyphsKey(row)]) {
            const cell = self.laneGlyphCells.get(key)
            const hit =
              cell?.kind === 'glyphs'
                ? glyphHitAt(cell.data.hits, px, oy)
                : undefined
            if (hit) {
              const { assemblyName } = lanes[row]!
              const isGene = key === glyphsKey(row)
              return {
                label: hit.label,
                feature: hit.feature,
                trackId: isGene
                  ? self.laneSelectionTrackId(assemblyName)
                  : self.parentTrack.configuration.trackId,
                geneLane: isGene ? assemblyName : undefined,
                groupKey: hit.groupKey,
                loci: [{ ...hit.locus, assemblyName }],
              }
            }
          }
        }
        const hit = self.pickRibbonAt(x, y)
        const targetIdx =
          hit &&
          self.ribbonRegions.get(hit.key)?.instanceFeatureIdx[hit.instanceIndex]
        const target =
          targetIdx === undefined
            ? undefined
            : self.ribbonGeometry.targets[targetIdx]
        const pair = hit && self.ribbonPairs.get(hit.key)?.[hit.instanceIndex]
        const record = pair?.record ?? target?.feature
        const rows = hit && self.ribbonLayerRows.get(hit.key)
        const upper = rows && lanes[rows[0]]
        const lower = rows && lanes[rows[1]]
        const sides =
          target && upper && lower
            ? ribbonSides(upper, lower, target, pair)
            : []
        return target && record
          ? {
              ...target,
              feature: record,
              trackId: self.parentTrack.configuration.trackId,
              label: ribbonTooltip(
                target.label,
                sides,
                record,
                self.ribbonAttributeRanges,
              ),
              loci: ribbonEnds(sides),
            }
          : undefined
      },
    }))
    .views(self => ({
      /** #getter */
      get animating() {
        return self.laneTransitions.size > 0
      },
      /** #getter */
      get laneFetches(): {
        state: LaneFetchState<HeldLane>
        specs: LaneFetchSpec[]
      }[] {
        return [
          { state: self.laneGenes, specs: self.laneGenesFetchSpecs },
          { state: self.laneLinks, specs: self.laneLinksFetchSpecs },
          { state: self.laneGroups, specs: self.laneGroupsFetchSpecs },
          { state: self.laneTrackData, specs: self.laneTracksFetchSpecs },
        ]
      },
      /**
       * #getter
       * every near-screen lane pair holds its ribbons, landed or failed, or
       * the anchor fetch they wait on failed
       */
      get laneLinksLanded() {
        return (
          self.error !== undefined ||
          staleLaneSpecs(self.laneLinksFetchSpecs, self.laneLinks).length === 0
        )
      },
      /** #getter */
      get awaitingDependentData(): boolean {
        const anchor = self.anchorAssemblyName
        const describing = self.lanesBeingDescribed.size > 0
        return this.laneFetches.some(({ state, specs }) =>
          laneFetchAwaits(state, specs, anchor, describing),
        )
      },
      /** #getter */
      get dataSuperseded(): boolean {
        return (
          this.laneFetches.some(
            ({ state, specs }) => staleLaneSpecs(specs, state).length > 0,
          ) ||
          self.lanesBeingDescribed.size > 0 ||
          self.lodTier !== self.liveLodTier ||
          this.animating
        )
      },
      /** #getter */
      get hoveredFeature() {
        return self.hoverTarget?.feature
      },
    }))
    .actions(self => ({
      /**
       * #action
       * holds a lane's temporary assembly again, after the new view it was
       * released to failed to open
       */
      holdReleasedLane(assemblyName: string) {
        self.releasedLanes = new Set(
          [...self.releasedLanes].filter(lane => lane !== assemblyName),
        )
      },
      /** #action */
      selectFeature(feature: Feature, sourceTrackId?: string) {
        openFeatureWidget(self, feature.toJSON(), {
          feature,
          sourceTrackId,
          widget: featureWidgetOf(
            feature,
            assemblyName =>
              self.laneKey(assemblyName) ===
              self.laneKey(self.anchorAssemblyName),
          ),
        })
      },
    }))
    .actions(self => ({
      /**
       * #action
       * opens a target's details, a lane gene's with every transcript it has
       */
      selectTarget({ feature, trackId, geneLane }: HoverTarget) {
        const adapterConfig =
          geneLane === undefined
            ? undefined
            : self.laneGeneAdapters.get(geneLane)
        if (geneLane === undefined || adapterConfig === undefined) {
          self.clickRotation.cancel()
          self.selectFeature(feature, trackId)
        } else {
          void openLaneGene(
            self,
            self.clickRotation,
            { feature, assemblyName: laneGenome(geneLane), adapterConfig },
            gene => {
              self.selectFeature(gene, trackId)
            },
          )
        }
      },
      /** #action */
      openInNewView(lane: string, loc: string) {
        const session = getSession(self)
        const assemblyName = laneGenome(lane)
        const described = self.laneAssemblyConfs.get(assemblyName)
        if (described) {
          self.releasedLanes = new Set([...self.releasedLanes, assemblyName])
          releaseLaneAssembly(self, String(described.name))
        }
        const genes = self.laneGeneTracks.get(lane)
        openAssemblyInLinearView({
          session,
          id: `${self.id}-mate-${lane}`,
          assemblyName,
          loc,
          tracks: [
            self.parentTrack.configuration.trackId,
            ...(genes ? [genes.trackId] : []),
          ],
        }).catch((e: unknown) => {
          if (isAlive(self)) {
            self.holdReleasedLane(assemblyName)
          }
          session.notifyError(`${e}`, e)
        })
      },
      /** #action */
      zoomTo(loc: string) {
        self.lgv.navToLocString(loc).catch((e: unknown) => {
          getSession(self).notifyError(`${e}`, e)
        })
      },
      /** #action */
      reanchor(lane: string, loc: string) {
        const session = getSession(self)
        const assemblyName = laneGenome(lane)
        const view = self.lgv
        const outgoing = self.anchorAssemblyName
        const label = self.laneLabel(assemblyName)
        const restore = captureStackViewports([view])
        view
          .navToLocString(loc, assemblyName)
          .then(landed => {
            if (landed) {
              if (isAlive(self)) {
                self.showLane(outgoing)
              }
              session.notify(`Re-anchored on ${label}`, 'info', {
                name: 'Undo',
                onClick: () => {
                  restore()
                },
              })
            }
          })
          .catch((e: unknown) => {
            session.notifyError(`${e}`, e)
          })
      },
      /** #action */
      setHoverTarget(target: HoverTarget | undefined) {
        self.hoverTarget = target
      },
      /** #action */
      startRenderingBackend(backend: MultiWayRenderingBackend) {
        installUpload(self, backend, {
          cells: () => self.renderCells,
          render: b => {
            b.renderBlocks(
              self.renderBlocks,
              self.renderCells,
              self.renderState,
            )
            return self.anchorRecordsLoaded
          },
        })
      },
    }))
    .views(self => {
      const superMenuItems = self.trackMenuItems
      return {
        /** #method */
        contextMenuItems(): MenuItem[] {
          const { lanes } = self.laneStack
          const target = self.contextMenuInfo?.target
          return target
            ? [
                {
                  label: 'Open feature details',
                  icon: MenuOpenIcon,
                  onClick: () => {
                    self.selectTarget(target)
                  },
                },
                ...(target.loci ?? []).flatMap(locus => {
                  const lane = lanes.find(
                    l => l.assemblyName === locus.assemblyName,
                  )
                  return lane && (hostIsLinearView(self) || !lane.isAnchor)
                    ? laneLocusMenuItems(self, lane, locus)
                    : []
                }),
              ]
            : []
        },
        /** #method */
        trackMenuItems(): MenuItem[] {
          const view = self.lgv
          const items = [
            ...superMenuItems(),
            ...multiWayTrackMenuItems(self),
            ...editPlotMenuItems(self),
            ...lodMenuItems(self),
          ]
          for (const item of syntenyRegionMenuItems({
            label: 'Linear synteny view (visible region)...',
            region: widestRegion(view.dynamicBlocks.contentBlocks),
            session: getSession(self),
            openTracks: [self.parentTrack.configuration],
            anchorTracks: anchorPanelTracks(view.tracks),
            sourceView: containingPanelStack(view) ?? view,
            discoverMatesFor: (_trackId, region) => async () =>
              lanePanelsForRegion({
                groups: self.groups,
                ops: self.featureOps,
                rowAssemblies: self.rowAssemblies,
                laneDecisions: self.laneDecisions,
                region,
                anchorCanon: self.anchorCanon,
                trackAssemblyNames: self.trackAssemblyNames,
                laneKey: self.laneKey,
              }),
            starAnchor: self.starAnchor,
          })) {
            pushLaunchViewMenuItem(items, item)
          }
          return items
        },
      }
    })
    .actions(self => ({
      /** #action */
      setPointer(state?: MouseState) {
        const live =
          state && !self.isLoadingOrCanceled && state.x >= self.treeRightEdge
            ? state
            : undefined
        const laneTrack = live && self.laneTrackHitAt(live.x, live.y)
        self.laneTrackHover = laneTrack
        self.setHoverTarget(
          live && !laneTrack ? self.hitTest(live.x, live.y) : undefined,
        )
      },
      /** #action */
      clearHoveredFeature() {
        self.laneTrackHover = undefined
        self.setHoverTarget(undefined)
      },
      /** #action */
      selectHovered() {
        const { hoverTarget, laneTrackHover } = self
        const pin = hoverTarget?.pin
        self.clickRotation.cancel()
        if (laneTrackHover?.request) {
          selectEncodedFeature(
            self,
            self.clickRotation,
            {
              ...laneTrackHover.request,
              layer: laneTrackHover.layer,
              featureIndex: laneTrackHover.hit.featureIndex,
            },
            {},
          )
        } else if (pin) {
          self.pinLane(pin.lane, pin)
        } else {
          self.clickedTarget = hoverTarget && {
            groupKey: hoverTarget.groupKey,
            linkId: hoverTarget.linkId,
          }
          if (hoverTarget) {
            self.selectTarget(hoverTarget)
          }
        }
      },
    }))
    .actions(self => ({
      afterAttach() {
        // The cast stays: the `Omit<Model, 'afterAttach' | 'beforeDestroy'>`
        // parameter the synteny and dotplot siblings take gave 8 TS errors
        // here, since `renderSvg` is declared below and the lane installs take
        // the full model
        runLazyAfterAttach(
          self as MultiWaySyntenyDisplayModel,
          async () => (await import('./afterAttach.ts')).doAfterAttach,
        )
      },
      /** #action */
      async renderSvg(
        opts?: ExportSvgDisplayOptions,
      ): Promise<React.ReactNode> {
        const { renderMultiWaySvg } = await import('./renderSvg.tsx')
        return renderMultiWaySvg(self as MultiWaySyntenyDisplayModel, opts)
      },
    }))
}

export type MultiWaySyntenyDisplayStateModel = ReturnType<
  typeof stateModelFactory
>

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    MultiWaySyntenyDisplay: MultiWaySyntenyDisplayStateModel
  }
}

export interface MultiWaySyntenyDisplayModel extends Instance<MultiWaySyntenyDisplayStateModel> {}
