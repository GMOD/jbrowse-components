import {
  fullConfSnapshot,
  readConfObject,
  refusingUndeclaredKeys,
} from '@jbrowse/core/configuration'
import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import { getAdapter } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { rampKeyOf } from '@jbrowse/core/ui/rampKey'
import { dedupe } from '@jbrowse/core/util'
import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'
import calculateStaticBlocks, {
  MINIMUM_BLOCK_WIDTH,
} from '@jbrowse/core/util/calculateStaticBlocks'
import {
  abgrToHex,
  cssColorToHex,
  cssColorToNormalizedRgba,
  cssColorToRgb,
  packAbgr,
} from '@jbrowse/core/util/colorBits'
import { adapterAssemblyNames } from '@jbrowse/core/util/tracks'
import { colorSnapshotOf } from '@jbrowse/display-kit/colorConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'
import { getFeatureName } from '@jbrowse/plugin-features'
import {
  PRESET_ATTRIBUTES,
  bandGroundColor,
  bandInk,
  blendOverGround,
  comparativeFrame,
  declaredAttributes,
  declaredLanesOf,
  featureAttributeRanges,
  isAttributeLabels,
  isInstanceInvisible,
  locateCum,
  opacityLevel,
  orderAttributeLabels,
  readChannelValue,
  unpack,
} from '@jbrowse/synteny-core'
import { runInAction } from 'mobx'

import { resolveInstanceFill } from './LinearSyntenyDisplay/drawSyntenyTrack.ts'
import { isCigarKind } from './LinearSyntenyDisplay/shaders/syntenyTypes.js.generated.ts'
import { ribbonThinFade } from './LinearSyntenyDisplay/syntenyRibbonPath.ts'
import {
  KIND_CIGAR_D,
  KIND_CIGAR_I,
  KIND_CIGAR_N,
  KIND_CIGAR_X,
} from './LinearSyntenyRPC/syntenyKinds.ts'
import {
  executeMultiWayFeatures,
  liftAlignmentOps,
  multiWayFeaturesOf,
} from './MultiWaySyntenyDisplay/MultiWayGetFeatures.ts'
import { NO_OPS } from './MultiWaySyntenyDisplay/alignmentOps.ts'
import { displayedRegionSpans } from './MultiWaySyntenyDisplay/anchorAxis.ts'
import { configSchemaFactory } from './MultiWaySyntenyDisplay/configSchema.ts'
import { configSlotViews } from './MultiWaySyntenyDisplay/configSlotViews.ts'
import {
  copyLaneName,
  laneGenome,
  laneKeyIn,
  laneOf,
  readsCopies,
} from './MultiWaySyntenyDisplay/copyLane.ts'
import {
  dealGeneColors,
  geneColorRampOf,
  geneColors,
} from './MultiWaySyntenyDisplay/geneColor.ts'
import { laneGeneFeatures } from './MultiWaySyntenyDisplay/geneGlyph.ts'
import {
  laneGenesFetchSpecsOf,
  laneGroupsFetchSpecsOf,
  laneLinksFetchSpecsOf,
  lanePairsOf,
  starAnchorOf,
} from './MultiWaySyntenyDisplay/laneFetch.ts'
import {
  againstAnchorViews,
  laneNameKeyViews,
  laneNameViews,
} from './MultiWaySyntenyDisplay/laneNameViews.ts'
import { laneRowProblemViews } from './MultiWaySyntenyDisplay/laneRowProblems.ts'
import {
  anchorRowViews,
  fetchLaneSelectionViews,
  filedGroupViews,
  laneDomainViews,
  laneFetchViews,
  laneGroupListViews,
  laneGroupViews,
  laneIndelViews,
  laneOrderHoldActions,
  laneOrderViews,
  laneStructureOrderViews,
  laneRowAssemblyViews,
  laneShownViews,
  laneSelectionViews,
  laneSourceViews,
  unalignedLaneViews,
} from './MultiWaySyntenyDisplay/laneRowViews.ts'
import {
  laneGeometry,
  lineSegments,
} from './MultiWaySyntenyDisplay/laneStack.ts'
import {
  decideLanesOn,
  laneFrameOn,
  laneStackOn,
  windowGroupsOn,
} from './MultiWaySyntenyDisplay/laneStage.ts'
import { laneTreeOrderViews } from './MultiWaySyntenyDisplay/laneTree.ts'
import {
  anchorlessGroupsOf,
  frameOpenings,
  laneBpAt,
  laneBpOfOpened,
  laneWindowRegion,
  rowFramesOf,
  mergeContiguousRegions,
  rowAssembliesOf,
  tickIntervalFor,
} from './MultiWaySyntenyDisplay/layoutMultiWay.ts'
import {
  drawnRibbonScales,
  fadedRibbonScales,
  geneColorKey,
  laneSequenceKey,
  ribbonColorScales,
} from './MultiWaySyntenyDisplay/legend.ts'
import {
  SEQUENCE_BAR_PX,
  buildRibbonGeometry,
  claimPlacements,
  contigFrameOf,
  drawnGeneGeometry,
  drawnGenesOf,
  drawsSequenceBar,
  mismatchCss,
  ribbonInkOnScreen,
  ribbonSides,
} from './MultiWaySyntenyDisplay/multiwayGeometry.ts'
import { MULTIWAY_FADE_THIN } from './MultiWaySyntenyDisplay/multiwayRenderTypes.ts'
import {
  adapterShapeViews,
  ribbonKeyViews,
} from './MultiWaySyntenyDisplay/ribbonKeyViews.ts'
import {
  RIBBON_OPACITY,
  unreadRibbonNotices,
} from './MultiWaySyntenyDisplay/ribbonPaint.ts'
import {
  decideWithRowSpans,
  readRowSpans,
  rowSpanViews,
} from './MultiWaySyntenyDisplay/rowSpans.ts'
import {
  headerDeclaresHaplotypeLanes,
  headerDrawsEveryContig,
} from './MultiWaySyntenyDisplay/sourceShape.ts'
import { getMate, getRecordName } from './syntenyMate.ts'

import type {
  AlignmentOpsById,
  LaneLinks,
} from './MultiWaySyntenyDisplay/alignmentOps.ts'
import type { ConfigSlotSelf } from './MultiWaySyntenyDisplay/configSlotViews.ts'
import type {
  FiledPiece,
  LaneAssemblies,
  LaneRowsSetting,
} from './MultiWaySyntenyDisplay/copyLane.ts'
import type { GeneColors } from './MultiWaySyntenyDisplay/geneColor.ts'
import type { LaneGene } from './MultiWaySyntenyDisplay/geneGlyph.ts'
import type { AssemblyGap } from './MultiWaySyntenyDisplay/laneGaps.ts'
import type { LanePin } from './MultiWaySyntenyDisplay/lanePins.ts'
import type {
  HeldLaneOrder,
  LaneRowFrame,
} from './MultiWaySyntenyDisplay/laneRowViews.ts'
import type { Lane, LaneStack } from './MultiWaySyntenyDisplay/laneStack.ts'
import type { AnchorStage } from './MultiWaySyntenyDisplay/laneStage.ts'
import type {
  FetchRegion,
  RowFrame,
  Span,
} from './MultiWaySyntenyDisplay/layoutMultiWay.ts'
import type { KeyedGene } from './MultiWaySyntenyDisplay/legend.ts'
import type { LaneOrderSetting } from './MultiWaySyntenyDisplay/sourceShape.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type {
  IndelsArg,
  AttributeRange,
  AxisArgs,
  ColorArg,
  ComparativeAxis,
  ComparativeOptions,
  RibbonInterpolation,
  SyntenyOpacitySnapshot,
} from '@jbrowse/synteny-core'

export interface MultiWayTablesArgs {
  adapterConfig: Record<string, unknown>
  /**
   * The anchor lane, the regions a linear genome view shows across `width`
   * px: its assembly is the view's, the adapter's first unless named. Every
   * other lane picks its own contig, block, zoom and orientation from the
   * alignments, as the display does.
   */
  anchor: AxisArgs
  /**
   * The reader's pins, as the display's `lanePins` holds them: `{ lane,
   * refName, at }` draws the lane on a contig and, with `at`, the block
   * holding that lane bp; `{ lane, refName, flipped, anchor }` sets which way
   * it faces there against the anchor's order, under `anchor` or, naming
   * none, any anchor
   */
  pins?: LanePin[]
  /** The lanes the reader hid, as the display's `hiddenLaneNames` holds them */
  hidden?: string[]
  /**
   * The display's settings, as a `MultiWaySyntenyDisplay` config writes
   * them: `ribbons.encoding.color` (a field such as `'strand'`, or the color
   * channel's slots such as `{ value: 'grey' }`), `ribbons.encoding.opacity`,
   * `ribbons.mark.interpolate`, `ribbons.indels`, `ribbons.filter`, `encoding.color`, the lanes'
   * genes', `rows` (`field`, a lane
   * per genome, with `'refName'` per copy of the window, or `'auto'`, per
   * copy where the adapter and its header name at most one genome besides the
   * anchor and `spans` names none, `sort`, the lanes
   * that stack first, `tree`, a newick the lanes stack down, `order`, whether the rest follow as the adapter's
   * `assemblyNames` lists them, where it has any, or by structure, `kept`, the lanes drawn, `spans`, the stretch a lane draws by name, and `labels` and `colors`, a label and a color for a
   * lane by name), `labels.name.show`,
   * `labels.lanes.placement` and `height`, the stack's px.
   */
  display?: {
    ribbons?: {
      encoding?: { color?: ColorArg; opacity?: number | SyntenyOpacitySnapshot }
      mark?: { interpolate?: RibbonInterpolation }
      indels?: IndelsArg
      filter?: FieldPredicate[]
    }
    encoding?: { color?: ColorArg }
    rows?: {
      field?: LaneRowsSetting
      sort?: string[]
      order?: LaneOrderSetting
      tree?: string
      kept?: string[]
      spans?: Record<string, string>
      labels?: Record<string, string>
      colors?: Record<string, string>
    }
    labels?: {
      name?: { show?: boolean; field?: string }
      lanes?: { placement?: 'above' | 'overlay' }
    }
    height?: number
  }
  /**
   * A lane's assembly, by the lane's assembly name, as the session holds it
   * for the display: its contigs, each name its canonical spelling, the
   * canonical spelling of any name, and the name its label shows. A lane's
   * line stops at its contig's ends; a lane with none runs to the view's
   * edge.
   */
  laneAssemblyOf?: (assemblyName: string) => LaneAssembly | undefined
  /**
   * Each lane's genes, as `laneGeneTracks` names them for the display: a gene
   * file's adapter config, by the lane's assembly name. A lane it leaves out
   * draws none.
   */
  laneGenes?: Record<string, Record<string, unknown>>
}

export interface LaneAssembly {
  regions: { refName: string; start: number; end: number }[]
  canonical: (refName: string) => string
  displayName?: string
  /** its sequence's adapter config, for an adapter that reads the reference */
  sequenceAdapter?: Record<string, unknown>
}

const SESSION = 'tables'

// `|| 0` drops the sign of a negative zero, which JSON cannot carry
const wholeBp = (bp: number) => Math.round(bp) || 0

const KIND_NAMES: Record<number, string> = {
  [KIND_CIGAR_X]: 'mismatch',
  [KIND_CIGAR_I]: 'insertion',
  [KIND_CIGAR_D]: 'deletion',
  [KIND_CIGAR_N]: 'skip',
}

// a walk that passes over a stretch of the anchor can hold it elsewhere
const WALK_KIND_NAMES: Record<number, string> = {
  ...KIND_NAMES,
  [KIND_CIGAR_I]: 'adds',
  [KIND_CIGAR_D]: 'skips',
  [KIND_CIGAR_N]: 'skips',
}

/**
 * The `names` the file holds no sequence for. A lane compares by its key, and
 * a copy or piece lane needs its genome to hold its contig, since a piece is
 * named afresh by each fetch.
 */
async function lanesNotInFile(
  names: readonly string[],
  known: readonly string[],
  dataAdapter: AnyDataAdapter,
  keyOf: (lane: string) => string,
) {
  const has = new Set(known.map(keyOf))
  const unknown: string[] = []
  for (const name of names.filter(name => !has.has(keyOf(name)))) {
    const { assemblyName, refName } = laneOf(name)
    const contigs =
      dataAdapter instanceof BaseFeatureDataAdapter
        ? await dataAdapter.getRefNames({ assemblyName })
        : [refName ?? name]
    const contigKeys = new Set(
      contigs.map(contig => keyOf(copyLaneName(assemblyName, contig))),
    )
    if (
      refName === undefined
        ? contigs.length === 0
        : !contigKeys.has(keyOf(copyLaneName(assemblyName, refName)))
    ) {
      unknown.push(name)
    }
  }
  return unknown
}

const displayConfigSchema = configSchemaFactory()

/**
 * The display's settings its config views have no getter for, as its own
 * config reads them, defaults included
 */
function readDisplay(conf: ConfigSlotSelf['configuration']) {
  const setting = colorSnapshotOf(conf.ribbons.encoding.color)
  return {
    domain: setting.scale.domain,
    range: setting.scale.range,
    height: readConfObject(conf, 'height'),
    config: fullConfSnapshot(conf),
  }
}

const sameRefName = (refName: string) => refName

/**
 * What the static host reads off the call: the anchor's view, the track's
 * genomes, what the adapter can do and its header, and each lane's assembly
 */
interface MultiWayTablesFrame {
  lgv: LaneRowFrame
  anchorAssemblyName: string
  trackAssemblyNames: readonly string[]
  adapterCapabilities: readonly string[]
  header: unknown
  laneAssemblyOf: (assemblyName: string) => LaneAssembly | undefined
}

interface TablesFetch {
  features: Feature[]
  ops: AlignmentOpsById
  lanes?: string[]
  skippers: readonly string[]
  assemblyGaps: readonly AssemblyGap[]
}

const NO_FRAME: MultiWayTablesFrame = {
  lgv: { initialized: false, displayedRegions: [], settledDynamicBlocks: [] },
  anchorAssemblyName: '',
  trackAssemblyNames: [],
  adapterCapabilities: [],
  header: undefined,
  laneAssemblyOf: () => undefined,
}

const NO_TABLES_FETCH: TablesFetch = {
  features: [],
  ops: NO_OPS,
  skippers: [],
  assemblyGaps: [],
}

/**
 * The multi-way display reduced to its config, the reader's hidden lanes and
 * pins, the frame and the anchor fetch, under the lane row and lane name
 * views the display installs, in the display's order: which lanes draw, how
 * copy lanes file, their order, the anchor's row, the pins in force and each
 * lane's label. No session and no view: a lane's spellings and display name
 * are its assembly's as the call gives it, and the anchor's refNames are the
 * call's.
 */
const MultiWayTablesHost = types
  .model('MultiWayTablesHost', {
    configuration: displayConfigSchema,
    hiddenLaneNames: types.frozen<readonly string[] | undefined>(),
    lanePins: types.frozen<readonly LanePin[] | undefined>(),
  })
  .volatile(
    (): {
      frame: MultiWayTablesFrame
      fetched: TablesFetch | undefined
      heldLaneOrder: HeldLaneOrder | undefined
    } => ({ frame: NO_FRAME, fetched: undefined, heldLaneOrder: undefined }),
  )
  .actions(self => ({
    setFrame(frame: MultiWayTablesFrame) {
      self.frame = frame
    },
    setFeatures(fetched: TablesFetch) {
      self.fetched = fetched
    },
  }))
  .views(self => ({
    get lgv() {
      return self.frame.lgv
    },
    get anchorAssemblyName() {
      return self.frame.anchorAssemblyName
    },
    get anchorCanon() {
      return sameRefName
    },
    get laneAssemblies(): LaneAssemblies {
      const { laneAssemblyOf } = self.frame
      return {
        getCanonicalAssemblyName: name => name,
        has: name => laneAssemblyOf(name) !== undefined,
        get: name => {
          const assembly = laneAssemblyOf(name)
          return assembly && { getCanonicalRefName2: assembly.canonical }
        },
        getDisplayName: name => laneAssemblyOf(name)?.displayName || name,
      }
    },
    get trackAssemblyNames() {
      return self.frame.trackAssemblyNames
    },
    get adapterGenomes() {
      return self.frame.trackAssemblyNames
    },
    get adapterCapabilities() {
      return self.frame.adapterCapabilities
    },
    get adapterDeclaresLanes() {
      return self.frame.adapterCapabilities.includes('headerLanes')
    },
    get adapterHeader() {
      return self.frame.header
    },
    get declaredLanes() {
      return declaredLanesOf(self.frame.header)
    },
    get starAnchor() {
      return starAnchorOf(self.frame.header)
    },
    get currentFetch() {
      return self.fetched ?? NO_TABLES_FETCH
    },
    get anchorRecordsLoaded() {
      return self.fetched !== undefined
    },
    get filedPieces(): readonly FiledPiece[] {
      return []
    },
    get laneCapacity() {
      return Number.POSITIVE_INFINITY
    },
    loadedContigOf(lane: string, refName: string) {
      const assembly = self.frame.laneAssemblyOf(laneGenome(lane))
      const name = assembly?.canonical(refName)
      return (
        assembly && (assembly.regions.find(r => r.refName === name) ?? null)
      )
    },
  }))
  .views(self => ({
    get features() {
      return self.currentFetch.features
    },
    get featureOps() {
      return self.currentFetch.ops
    },
    get windowSkippers() {
      return self.currentFetch.skippers
    },
    get assemblyGaps() {
      return self.currentFetch.assemblyGaps
    },
    laneKey(lane: string) {
      return laneKeyIn(self.laneAssemblies, lane)
    },
    laneSpellings(lane: string) {
      return [laneGenome(lane)]
    },
  }))
  .views(configSlotViews)
  .views(laneGroupViews)
  .views(filedGroupViews)
  .views(laneGroupListViews)
  .views(rowSpanViews)
  .views(laneIndelViews)
  .views(laneSourceViews)
  .views(laneFetchViews)
  .views(laneDomainViews)
  .views(laneTreeOrderViews)
  .views(laneSelectionViews)
  .views(fetchLaneSelectionViews)
  .views(laneNameKeyViews)
  .views(laneNameViews)
  .views(againstAnchorViews)
  .views(adapterShapeViews)
  .views(ribbonKeyViews)
  .views(unalignedLaneViews)
  .views(laneRowAssemblyViews)
  .views(laneRowProblemViews)
  .views(laneShownViews)
  .views(anchorRowViews)
  .views(laneOrderViews)
  .views(laneStructureOrderViews)
  .actions(laneOrderHoldActions)

/** `color` as it shows over the band's ground, its own alpha composited */
function onBandGround(color: string) {
  return cssColorToHex(
    blendOverGround(
      color,
      cssColorToNormalizedRgba(color)[3],
      bandGroundColor(),
    ),
  )
}

/**
 * The key the display shows for its ribbons: chips, and each ramp's bar. The
 * display's legend draws each chip on the band's ground, a ribbon chip at the
 * ribbons' opacity and a lane key chip at its own translucent ink, so a chip's
 * color is that composite and `legendAlpha` is 1.
 */
function ribbonKey(scales: ColorScale[]) {
  const legend = { label: [] as string[], color: [] as string[] }
  let legendTitle = ''
  const ramps = []
  for (const scale of scales) {
    if (scale.kind === 'categorical') {
      for (const { label, color } of scale.entries) {
        if (color !== undefined) {
          legendTitle ||= scale.title ?? ''
          legend.label.push(label)
          legend.color.push(onBandGround(color))
        }
      }
    } else {
      ramps.push(rampKeyOf(scale))
    }
  }
  return { legend, legendTitle, legendAlpha: 1, ramps }
}

/** The key the display shows for its genes' colors, each chip its gene's ink */
function geneKey(scales: ColorScale[]) {
  const { legend, legendTitle, ramps } = ribbonKey(scales)
  return { geneLegend: legend, geneLegendTitle: legendTitle, geneRamps: ramps }
}

/** Which of the anchor's regions a lane's px span lies on; 0 on a mate lane. */
type RegionOn = (lane: Lane, x1: number, x2: number) => number

/**
 * Each lane, and each stretch of its sequence across the view with the px it
 * spans, the region it lies on and its ink: the anchor's regions end to end,
 * or a mate lane's frame cut at the holes it opens. An alignment lane draws
 * its stretches as a `sequenceBarPx` bar, `bar`; any other lane draws a
 * hairline.
 */
function laneTables(
  { lanes, glyphHeight }: LaneStack,
  axis: ComparativeAxis,
  width: number,
  regionOn: RegionOn,
  hasGenes: (lane: Lane) => boolean,
  laneColors: readonly (string | undefined)[],
) {
  const lane = {
    lane: [] as number[],
    assembly: [] as string[],
    label: [] as string[],
    anchor: [] as boolean[],
    chrom: [] as (string | null)[],
    flipped: [] as boolean[],
    bpPerPx: [] as number[],
    alsoOn: [] as string[],
    color: [] as (string | null)[],
    yTop: [] as number[],
    yBottom: [] as number[],
  }
  const segments = {
    lane: [] as number[],
    region: [] as number[],
    chrom: [] as string[],
    start: [] as number[],
    end: [] as number[],
    x1: [] as number[],
    x2: [] as number[],
    color: [] as string[],
    bar: [] as boolean[],
  }
  const holes = {
    lane: [] as number[],
    region: [] as number[],
    chrom: [] as string[],
    at: [] as number[],
    bp: [] as number[],
    x1: [] as number[],
    x2: [] as number[],
    color: [] as string[],
  }
  const drawsBar = (l: Lane) => drawsSequenceBar(l) && !hasGenes(l)
  const ink = bandInk()
  const barColor = onBandGround(ink.sequence)
  const lineColor = onBandGround(ink.divider)
  const segment = (
    i: number,
    chrom: string,
    start: number,
    end: number,
    [x1, x2]: Span,
  ) => {
    const bar = drawsBar(lanes[i]!)
    segments.color.push(bar ? barColor : lineColor)
    segments.bar.push(bar)
    segments.lane.push(i)
    segments.region.push(regionOn(lanes[i]!, x1, x2))
    segments.chrom.push(chrom)
    segments.start.push(start)
    segments.end.push(end)
    segments.x1.push(x1)
    segments.x2.push(x2)
  }
  lanes.forEach((l, i) => {
    const { frame } = l
    lane.lane.push(i)
    lane.assembly.push(l.assemblyName)
    lane.label.push(l.label)
    lane.anchor.push(l.isAnchor)
    lane.chrom.push(
      l.isAnchor
        ? [...new Set(axis.regions.map(r => r.refName))].join(',')
        : (frame?.refName ?? null),
    )
    lane.flipped.push(frame?.flipped ?? false)
    lane.bpPerPx.push(l.bpPerPx)
    lane.alsoOn.push(frame?.alsoOn.join(',') ?? '')
    lane.color.push(laneColors[i] ?? null)
    lane.yTop.push(l.glyphTop)
    lane.yBottom.push(l.glyphTop + glyphHeight)
    if (l.isAnchor && l.span) {
      for (const r of axis.regions) {
        for (const s of l.segmentsOf(r.refName, r.start, r.end)) {
          segment(i, r.refName, s.start, s.end, s.px)
        }
      }
    } else if (l.isAnchor) {
      displayedRegionSpans(
        {
          displayedRegions: axis.regions,
          bpPerPx: axis.bpPerPx,
          offsetPx: 0,
          wholePx: false,
        },
        0,
      ).forEach((span, k) => {
        const r = axis.regions[k]!
        segment(i, r.refName, r.start, r.end, span)
      })
    } else if (frame && l.sequence) {
      for (const { frame: f, sequence } of [
        { frame, sequence: l.sequence },
        ...(l.beside ?? []),
      ]) {
        const openings = frameOpenings(f)
        const lo = Math.max(
          sequence.start,
          Math.ceil(laneBpOfOpened(openings, f.min)),
        )
        const hi = Math.min(
          sequence.end,
          Math.floor(laneBpOfOpened(openings, f.max)),
        )
        if (f === frame || hi > lo) {
          for (const s of lineSegments(f, lo, hi, width)) {
            segment(i, f.refName, s.start, s.end, s.px)
          }
        }
      }
    }
  })
  return {
    lanes: lane,
    segments,
    holes,
    /** The px sizes the display draws its fixed-size marks at. */
    glyph: { sequenceBarPx: SEQUENCE_BAR_PX },
    ...blockRows(lanes, regionOn),
  }
}

/** Each run of each group on each lane: the boxes the ribbons join. */
function blockRows(lanes: Lane[], regionOn: RegionOn) {
  const blocks = {
    lane: [] as number[],
    region: [] as number[],
    group: [] as string[],
    name: [] as (string | null)[],
    chrom: [] as string[],
    start: [] as number[],
    end: [] as number[],
    strand: [] as number[],
    x1: [] as number[],
    x2: [] as number[],
  }
  lanes.forEach((lane, i) => {
    for (const [key, { spans, intervals, orientations }] of lane.placements) {
      intervals.forEach((interval, j) => {
        const [x1, x2] = spans[j]!
        blocks.lane.push(i)
        blocks.region.push(regionOn(lane, x1, x2))
        blocks.group.push(key)
        blocks.name.push(interval.name ?? null)
        blocks.chrom.push(interval.refName)
        blocks.start.push(interval.start)
        blocks.end.push(interval.end)
        blocks.strand.push(orientations[j]!)
        blocks.x1.push(x1)
        blocks.x2.push(x2)
      })
    }
  })
  return { blocks }
}

/**
 * Reads each lane's genes over its window, by the file's own spelling of its
 * contig, and names the lanes whose file has no such contig.
 */
async function fetchLaneGenes(
  pluginManager: PluginManager,
  laneGenes: Record<string, Record<string, unknown>>,
  windows: ReadonlyMap<string, { regions: FetchRegion[] }>,
  laneAssemblyOf: (assemblyName: string) => LaneAssembly | undefined,
) {
  const specs = laneGenesFetchSpecsOf({
    windows,
    adapters: new Map(
      [...windows.keys()].flatMap(lane => {
        const adapter = laneGenes[laneGenome(lane)]
        return adapter ? [[lane, adapter] as const] : []
      }),
    ),
    tracks: new Map(),
  })
  const missing: string[] = []
  const genes = new Map<string, LaneGene[]>()
  await Promise.all(
    specs.map(async ({ lane, assemblyName, adapterConfig, ...spec }) => {
      const { dataAdapter } = await getAdapter(
        pluginManager,
        SESSION,
        adapterConfig,
      )
      if (!(dataAdapter instanceof BaseFeatureDataAdapter)) {
        throw new TypeError(`the genes of ${lane} are no feature file`)
      }
      const names = await dataAdapter.getRefNames()
      const canonical =
        laneAssemblyOf(assemblyName)?.canonical ?? ((name: string) => name)
      const regions = spec.regions.flatMap(region => {
        const refName = names.includes(region.refName)
          ? region.refName
          : names.find(n => canonical(n) === canonical(region.refName))
        return refName === undefined ? [] : [{ ...region, refName }]
      })
      if (regions.length < spec.regions.length) {
        missing.push(lane)
      }
      genes.set(
        lane,
        laneGeneFeatures(
          await dataAdapter.getFeaturesInMultipleRegionsArray(regions),
          spec.settings,
        ),
      )
    }),
  )
  return { genes, missing }
}

/**
 * Each gene a lane draws, by the transcript its glyph is of, and `geneParts`,
 * the glyph: its `full` and `thin` boxes and the `intron` lines between, each
 * naming its gene by row. `dir` is the way the gene reads on screen, 0 with no
 * strand.
 */
function geneTables(
  { lanes, glyphHeight }: LaneStack,
  genesOf: ReadonlyMap<string, LaneGene[]>,
  width: number,
  regionOn: RegionOn,
  colors: GeneColors,
) {
  const genes = {
    lane: [] as number[],
    region: [] as number[],
    name: [] as (string | null)[],
    type: [] as (string | null)[],
    chrom: [] as string[],
    start: [] as number[],
    end: [] as number[],
    strand: [] as number[],
    dir: [] as number[],
    x1: [] as number[],
    x2: [] as number[],
    yTop: [] as number[],
    yBottom: [] as number[],
    color: [] as string[],
    utrColor: [] as string[],
  }
  const hitsByRow: KeyedGene[][] = lanes.map(() => [])
  const geneParts = {
    gene: [] as number[],
    part: [] as string[],
    x1: [] as number[],
    x2: [] as number[],
  }
  lanes.forEach((lane, i) => {
    const drawn = drawnGenesOf(
      lane,
      genesOf.get(lane.assemblyName) ?? [],
      glyphHeight,
      width,
    )
    claimPlacements(lane, drawn)
    for (const d of drawn) {
      const { feature } = d.gene
      const transcript = d.gene.drawn
      const { left, right, pxDir, full, thin, introns } = drawnGeneGeometry(
        lane,
        d,
      )
      const fill = colors.fill(d.gene, d.cluster)
      const row = genes.lane.length
      hitsByRow[i]!.push({
        x1: left,
        x2: right,
        lane: lane.label,
        feature,
        locus: {
          refName: feature.get('refName'),
          start: feature.get('start'),
          end: feature.get('end'),
        },
        fill,
      })
      genes.lane.push(i)
      genes.region.push(regionOn(lane, left, right))
      genes.name.push(
        getFeatureName(feature) ?? getFeatureName(transcript) ?? null,
      )
      genes.type.push(textOf(feature.get('type')))
      genes.chrom.push(feature.get('refName'))
      genes.start.push(transcript.get('start'))
      genes.end.push(transcript.get('end'))
      genes.strand.push(transcript.get('strand') ?? feature.get('strand') ?? 0)
      genes.dir.push(pxDir)
      genes.x1.push(left)
      genes.x2.push(right)
      genes.yTop.push(d.row.top)
      genes.yBottom.push(d.row.top + d.row.height)
      genes.color.push(fill.css)
      genes.utrColor.push(unpack(colors.utr(feature, fill)).color)
      for (const [part, spans] of [
        ['intron', introns],
        ['thin', thin],
        ['full', full],
      ] as const) {
        for (const [x1, x2] of spans) {
          geneParts.gene.push(row)
          geneParts.part.push(part)
          geneParts.x1.push(x1)
          geneParts.x2.push(x2)
        }
      }
    }
  })
  return { tables: { genes, geneParts }, hitsByRow }
}

function textOf(value: unknown) {
  return typeof value === 'string' ? value : null
}

/** The records the ribbons draw, each with its mate and the measurements it carries. */
function alignmentRows(
  features: Feature[],
  groups: string[],
  attributeRanges: Record<string, AttributeRange>,
) {
  const mates = features.map(f => getMate(f))
  const columns: Record<string, (number | string | null)[]> = {}
  for (const [name, range] of Object.entries(attributeRanges)) {
    columns[name === 'mappingQual' ? 'mapq' : name] = features.map(f => {
      const value: unknown = isAttributeLabels(range)
        ? f.get(name)
        : readChannelValue(f, name)
      return typeof value === 'string' ||
        (typeof value === 'number' && !Number.isNaN(value))
        ? value
        : null
    })
  }
  return {
    id: features.map(f => f.id()),
    group: groups,
    name: features.map(f => textOf(getRecordName(f))),
    assembly: features.map(f => textOf(f.get('assemblyName'))),
    chrom: features.map((f): string => f.get('refName')),
    start: features.map((f): number => f.get('start')),
    end: features.map((f): number => f.get('end')),
    strand: features.map(f => (f.get('strand') === -1 ? -1 : 1)),
    mateAssembly: mates.map(m => m?.assemblyName ?? null),
    mateChrom: mates.map(m => m?.refName ?? null),
    mateStart: mates.map(m => m?.start ?? null),
    mateEnd: mates.map(m => m?.end ?? null),
    ...columns,
  }
}

/**
 * #api
 * A multi-genome synteny track as the multi-way display stacks it under a
 * linear genome view, as tables: `lanes`, the anchor first and then each
 * mate lane in the order a fresh load stacks it, with the contig, zoom and orientation
 * it picked and the `color` of its label's bar, null for none; `segments`,
 * the stretches of each lane's sequence across the view, cut where two of its
 * alignments lie 10 kb or more closer together than on the anchor and where its
 * assembly has a gap, and stopped at the ends of its contig where the lane's
 * assembly is given, each with the px it
 * spans, its `color`, and `bar`, whether it draws as the alignment lane's
 * sequence bar, `glyph.sequenceBarPx` tall on the lane's middle, or as a
 * hairline; `holes`, always empty, since a lane draws nothing where it is cut;
 * `blocks`, each alignment's placement on each lane; `ribbons`, what
 * each gutter draws in paint order, a trapezoid from a span on its upper
 * lane to a span on its lower one, with its color and the alpha it
 * composites at; `alignments`, the records the ribbons draw; `legend`, the
 * key, and `legendAlpha`, the alpha the display draws its chips at;
 * `config`, the display's config with its defaults filled; and `warnings`, the
 * `rows` settings that cannot draw as written, as the display's notices name
 * them, and the settings no table holds. The marks of `offscreen`, for what a
 * lane matches out of view, are in none of these. With `laneGenes`,
 * `genes` has each gene drawn on each lane, with the px it spans, its
 * sub-row and its color, `geneParts` the boxes and introns of each, by its
 * row in `genes`, `geneLegend` and `geneRamps` the key of their colors where
 * more than one paints, and `genesMissing` the lanes whose gene file lacks their
 * contig; a lane holding a gene draws a hairline, as the display's does.
 * Positions are
 * genomic on each lane, and px across the view's `width`, where a lane's
 * own frame puts them. A segment's and a block's `region`, and a ribbon
 * foot's `upperRegion` and `lowerRegion`, is the 0-based index of the
 * anchor's region it is drawn on, read from its px; 0 on a mate lane, whose
 * frame is one stretch of one contig. Heights are px down from the
 * stack's top as the display lays it out over `display.height`: `height` is
 * the whole stack, each lane's `yTop` and `yBottom` bound its gene boxes,
 * and each ribbon's bound its gutter, the height its `thin` flag and fade
 * are measured at.
 */
export async function multiwayTables(
  pluginManager: PluginManager,
  {
    adapterConfig,
    anchor: anchorArgs,
    pins = [],
    hidden = [],
    display,
    laneAssemblyOf = () => undefined,
    laneGenes = {},
  }: MultiWayTablesArgs,
) {
  if (!Array.isArray(pins)) {
    throw new TypeError(
      'pins is a list of { lane, refName, at } and { lane, refName, flipped } records',
    )
  }
  const host = refusingUndeclaredKeys(() =>
    MultiWayTablesHost.create({
      configuration: {
        type: 'MultiWaySyntenyDisplay',
        displayId: SESSION,
        ...display,
      },
      hiddenLaneNames: hidden,
      lanePins: pins,
    }),
  )
  const settings = readDisplay(host.configuration)
  const {
    window: axis,
    frame: anchorFrame,
    offsetPx,
  } = comparativeFrame(anchorArgs, adapterConfig, 0)
  const anchor = axis.assemblyName
  const { width } = anchorArgs
  const { bpPerPx } = axis
  const unitBp = bpPerPx * width
  const stage: AnchorStage = {
    layout: {
      displayedRegions: anchorFrame.regions,
      bpPerPx,
      offsetPx,
      wholePx: false,
    },
    originPx: offsetPx,
    width,
    anchorReversed:
      anchorFrame.regions.length > 0 &&
      anchorFrame.regions.every(r => !!r.reversed),
    canon: sameRefName,
  }

  const type = adapterConfig.type
  const capabilities =
    typeof type === 'string'
      ? pluginManager.getAdapterType(type).adapterCapabilities
      : []
  const pairsOnAnchor = capabilities.includes('lanePairsOnAnchor')
  const { dataAdapter } = await getAdapter(
    pluginManager,
    SESSION,
    adapterConfig,
    laneAssemblyOf(anchor)?.sequenceAdapter,
  )
  const headerOpts: ComparativeOptions = { readsLanesAgainstAnchor: true }
  const header: unknown =
    dataAdapter instanceof BaseFeatureDataAdapter
      ? await dataAdapter.getHeader(headerOpts)
      : undefined
  host.setFrame({
    lgv: {
      initialized: true,
      displayedRegions: anchorFrame.regions,
      settledDynamicBlocks: axis.regions,
    },
    anchorAssemblyName: anchor,
    trackAssemblyNames: adapterAssemblyNames(adapterConfig),
    adapterCapabilities: capabilities,
    header,
    laneAssemblyOf,
  })
  const haplotypes = host.fetchLaneSelection

  const fetch = async (
    regions: FetchRegion[],
    opts: Parameters<typeof executeMultiWayFeatures>[0]['opts'],
    haplotypes?: string[],
  ) =>
    multiWayFeaturesOf(
      liftAlignmentOps(
        await executeMultiWayFeatures({
          pluginManager,
          sessionId: SESSION,
          adapterConfig,
          // of the genome the regions lie on, as a display's call carries it
          sequenceAdapter: laneAssemblyOf(regions[0]?.assemblyName ?? anchor)
            ?.sequenceAdapter,
          regions,
          ...(haplotypes === undefined ? {} : { haplotypes }),
          opts,
        }),
      ),
    )

  const blockLayout = {
    offsetPx,
    width,
    displayedRegions: anchorFrame.regions,
    bpPerPx,
    minimumBlockWidth: MINIMUM_BLOCK_WIDTH,
  }
  const anchorRegions = mergeContiguousRegions(
    calculateStaticBlocks(blockLayout).contentBlocks,
  )
  const fetched = await fetch(
    anchorRegions,
    { mateShape: 'grouped', readsLanesAgainstAnchor: true },
    haplotypes,
  )
  const features = dedupe(fetched.features, f => f.id())
  host.setFeatures({
    features,
    ops: fetched.ops,
    lanes: haplotypes,
    skippers: fetched.skippers,
    assemblyGaps: fetched.assemblyGaps,
  })
  host.holdLaneOrder(
    anchorRegions,
    calculateDynamicBlocks(blockLayout).contentBlocks,
  )
  const {
    field,
    groups,
    openingsOf,
    rowsVsAnchor,
    fetches,
    kept,
    rows,
    anchorRow,
    laneOrder,
    pinsInForce,
    spanDecisions,
    anchorSpan,
    declared,
    keyOptions,
    indels,
    ribbon,
  } = runInAction(() => ({
    field: host.laneField,
    groups: host.groups,
    openingsOf: host.laneOpenings,
    rowsVsAnchor: host.rowsVsAnchor,
    fetches: host.laneFetchKinds,
    kept: host.laneChoice,
    rows: host.rowAssemblies,
    anchorRow: host.anchorRow,
    laneOrder: host.laneOrder,
    pinsInForce: host.pinsInForce,
    spanDecisions: host.rowSpanDecisions,
    anchorSpan: host.anchorSpan,
    declared: host.declaredLanes,
    keyOptions: host.ribbonKeyOptions,
    indels: host.ribbonIndels,
    ribbon: {
      value: host.ribbonColor,
      field: host.ribbonColorField,
      paint: host.ribbonPaint,
      opacity: host.ribbonOpacity,
      filter: host.ribbonFilter,
      hideUnlabelled: host.hideUnlabelled,
      curves: host.interpolate === 'bump',
      geneLabelPx: host.geneLabelPx,
      inlineLaneNames: host.inlineLaneNames,
    },
  }))
  const keyOf = host.laneKey
  const knownLanes = [
    anchor,
    ...declared.map(lane => lane.name),
    ...(host.adapterDeclaresLanes ? host.trackAssemblyNames : []),
    ...rowAssembliesOf(groups, [], keyOf, [
      ...fetched.skippers,
      ...fetched.assemblyGaps.map(g => g.assemblyName),
    ]),
  ]
  const unknownKept = await lanesNotInFile(kept, knownLanes, dataAdapter, keyOf)
  if (unknownKept.length > 0) {
    throw new Error(
      `rows.kept names ${unknownKept.join(', ')}, which this file has no lane for; its lanes here are ${knownLanes.join(', ')}`,
    )
  }
  const unknownSpanned = await lanesNotInFile(
    Object.keys(readRowSpans(host.configuration)),
    knownLanes,
    dataAdapter,
    keyOf,
  )

  const { shown, fit } = windowGroupsOn(
    stage,
    groups,
    axis.regions,
    fetched.ops,
  )
  const decisions = decideWithRowSpans(
    rows,
    keyOf,
    spanDecisions,
    new Map(),
    frozen =>
      decideLanesOn(stage, {
        groups: fit,
        assemblyNames: rows,
        anchorRow,
        vsAnchor: readsCopies(field),
        everyContig: headerDrawsEveryContig(host.adapterHeader),
        previous: new Map(),
        frozen,
        pins: pinsInForce,
        openingsOf,
      }),
  )
  const rowFrames = new Map<string, RowFrame | undefined>(
    rows.map(name => {
      const decision = decisions.get(name)
      return [
        name,
        decision &&
          laneFrameOn(stage, decision, d =>
            openingsOf(name, d.refName, d.flipped),
          ),
      ]
    }),
  )
  const windows = new Map<string, { regions: FetchRegion[] }>([
    [anchor, { regions: anchorRegions }],
  ])
  for (const [name, frame] of rowFrames) {
    const region = frame && laneWindowRegion(frame)
    if (region) {
      windows.set(name, {
        regions: [
          region,
          ...rowFramesOf(frame)
            .slice(1)
            .flatMap(f => laneWindowRegion(f) ?? []),
        ].map(r => ({ assemblyName: laneGenome(name), ...r })),
      })
    }
  }

  const genomes = new Set([anchor, ...rows].map(laneGenome))
  const strays = Object.keys(laneGenes).filter(name => !genomes.has(name))
  if (strays.length > 0) {
    throw new Error(
      `laneGenes names ${strays.join(', ')}, which no lane draws; the lanes here are ${[...genomes].join(', ')}`,
    )
  }
  const laneGenesRead = fetchLaneGenes(
    pluginManager,
    laneGenes,
    windows,
    laneAssemblyOf,
  )

  const laneLinks = new Map<string, LaneLinks>()
  if (fetches.lanePairs) {
    const specs = laneLinksFetchSpecsOf({
      adapterConfig,
      pairs: lanePairsOf(laneOrder, anchor),
      windows,
      rowFrames,
      anchor,
      onAnchor: pairsOnAnchor,
      lodTier: 'fine',
      nearViewport: () => true,
    })
    await Promise.all(
      specs.map(async spec => {
        const pair = await fetch(spec.regions, {
          ...(spec.onAnchor ? { queryAssemblyName: spec.assemblyName } : {}),
          targetAssemblyName: spec.lowerAssembly,
        })
        if (pair.features.length) {
          laneLinks.set(spec.lane, {
            links: pair.features,
            ops: pair.ops,
            gapsBeside: pair.gapsBeside,
          })
        }
      }),
    )
  }
  const laneGroups = fetches.laneRows
    ? await Promise.all(
        laneGroupsFetchSpecsOf(adapterConfig, rows, windows, 'fine').map(
          async spec =>
            [
              spec.lane,
              (await fetch(spec.regions, { mateShape: 'grouped' })).features,
            ] as const,
        ),
      )
    : []
  const anchorless = anchorlessGroupsOf(laneGroups, name => name === anchor)

  const laneGeom = laneGeometry(settings.height, 1 + rows.length, ribbon)
  const stack = runInAction(() =>
    laneStackOn(stage, {
      assemblyNames: laneOrder,
      anchorRow,
      groups: [...shown, ...anchorless],
      rowFrames,
      contigOf: (name, refName) =>
        laneAssemblyOf(laneGenome(name))?.regions.find(
          r => r.refName === refName,
        ),
      refNameAliasOf: name => laneAssemblyOf(laneGenome(name))?.canonical,
      contigsKnown: name => laneAssemblyOf(laneGenome(name)) !== undefined,
      geometry: laneGeom,
      labelOf: name => host.laneLabel(name),
      anchorSpan: anchorSpan && {
        refName: stage.canon(anchorSpan.refName),
        start: anchorSpan.start,
        end: anchorSpan.end,
      },
    }),
  )

  const channelNames = [
    ...PRESET_ATTRIBUTES,
    ...declaredAttributes(adapterConfig),
  ]
  // as the display's `observeRibbonFeatures` reads every fetch, so a value only
  // the records between two lower lanes have is in the key
  const attributeRanges = orderAttributeLabels(
    featureAttributeRanges(
      [
        ...features,
        ...[...laneLinks.values()].flatMap(({ links }) => links),
        ...laneGroups.flatMap(([, grouped]) => grouped),
      ],
      channelNames,
    ),
    settings.domain,
    settings.range,
  )
  const geometry = buildRibbonGeometry({
    stack,
    anchorRecords: features,
    anchorOps: fetched.ops,
    laneLinks,
    ribbonColor: ribbon.value,
    ribbonColorField: ribbon.field,
    attributeRanges,
    opacity: ribbon.opacity,
    filter: ribbon.filter,
    paint: ribbon.paint,
    drawCurves: ribbon.curves,
    rowsVsAnchor,
    indels,
    assemblyGaps: fetched.assemblyGaps,
    gapsBeside: fetched.gapsBeside,
    graphNodes: keyOptions.graphNodes,
    width,
  })

  const onAnchor = (px: number, hint: number) =>
    locateCum(
      anchorFrame,
      (px + offsetPx) * bpPerPx,
      (hint + offsetPx) * bpPerPx,
    )
  const regionOn: RegionOn = (lane, x1, x2) =>
    lane.isAnchor ? onAnchor(x1, x2).region : 0
  // `stated` is where the record puts the foot: it picks the frame the px are
  // read in, and is the answer on a lane with none
  const footOn = (
    lane: Lane,
    stated: { refName: string; start: number; end: number },
    a: number,
    b: number,
  ) => {
    if (lane.isAnchor) {
      const from = onAnchor(a, b)
      return {
        region: from.region,
        refName: anchorFrame.regions[from.region]!.refName,
        start: wholeBp(from.coord),
        end: wholeBp(onAnchor(b, a).coord),
      }
    }
    const frame = contigFrameOf(lane, stated.refName)
    return frame
      ? {
          region: 0,
          refName: frame.refName,
          start: wholeBp(laneBpAt(frame, a, b, width)),
          end: wholeBp(laneBpAt(frame, b, a, width)),
        }
      : {
          region: 0,
          refName: stated.refName,
          start: stated.start,
          end: stated.end,
        }
  }

  const ribbons = {
    alignment: [] as number[],
    group: [] as string[],
    kind: [] as string[],
    gutter: [] as number[],
    upperLane: [] as number[],
    lowerLane: [] as number[],
    upperRegion: [] as number[],
    upperChrom: [] as string[],
    upperStart: [] as number[],
    upperEnd: [] as number[],
    lowerRegion: [] as number[],
    lowerChrom: [] as string[],
    lowerStart: [] as number[],
    lowerEnd: [] as number[],
    upperX1: [] as number[],
    upperX2: [] as number[],
    lowerX1: [] as number[],
    lowerX2: [] as number[],
    yTop: [] as number[],
    yBottom: [] as number[],
    color: [] as string[],
    alpha: [] as number[],
    thin: [] as boolean[],
    bridge: [] as boolean[],
  }
  const corners = { sx1: 0, sx2: 0, sx3: 0, sx4: 0 }
  const ground = cssColorToRgb(bandGroundColor())
  const kindNames = keyOptions.graphNodes ? WALK_KIND_NAMES : KIND_NAMES
  for (const layer of geometry.layers) {
    const cell = geometry.cells.get(layer.key)
    if (cell?.kind !== 'ribbons') {
      continue
    }
    const [upperRow, toRow] = layer.rows
    const upper = stack.lanes[upperRow]!
    const lower = stack.lanes[toRow]!
    // a lane stacked over the anchor has its gutter below it, not above
    const gutter = rowsVsAnchor && !lower.isAnchor ? toRow - 1 : upperRow
    const pairs = geometry.pairs.get(layer.key)
    // all a lane with no frame draws is its skips of the anchor, a shape each
    const unframed = [upper, lower].find(l => !l.isAnchor && !l.frame)
    const skips =
      unframed &&
      geometry.indels.filter(({ lane }) => lane === unframed.assemblyName)
    const { bp1, bp2, bp3, bp4, kinds, colors, instanceFeatureIdx } = cell.data
    for (let i = 0; i < cell.data.instanceCount; i++) {
      const packed = colors[i] ?? 0
      if (isInstanceInvisible(packed, 1)) {
        continue
      }
      corners.sx1 = bp1[i] ?? 0
      corners.sx2 = bp2[i] ?? 0
      corners.sx3 = bp3[i] ?? 0
      corners.sx4 = bp4[i] ?? 0
      const kind = kinds[i] ?? 0
      const { thin, fade } = ribbonThinFade(
        corners,
        layer.height,
        layer.curves,
        kind,
        MULTIWAY_FADE_THIN,
      )
      // as painted: an indel or a mismatch is opaque over the band's ground
      const { r, g, b, a } = resolveInstanceFill(
        packed,
        isCigarKind(kind),
        0,
        1,
        ground,
      )
      const target = instanceFeatureIdx[i] ?? 0
      const ref = geometry.targets[target]!
      const [above, below] = ribbonSides(upper, lower, ref, pairs?.[i])
      const skip = skips?.[i]?.mate
      const top = footOn(
        upper,
        skip ?? above!.placement,
        corners.sx1,
        corners.sx2,
      )
      const bottom = footOn(
        lower,
        skip ?? below!.placement,
        corners.sx4,
        corners.sx3,
      )
      ribbons.alignment.push(target)
      ribbons.group.push(ref.groupKey ?? ref.linkId ?? '')
      ribbons.kind.push(kindNames[kind] ?? 'match')
      ribbons.gutter.push(gutter)
      ribbons.upperLane.push(upperRow)
      ribbons.lowerLane.push(toRow)
      ribbons.upperRegion.push(top.region)
      ribbons.upperChrom.push(top.refName)
      ribbons.upperStart.push(top.start)
      ribbons.upperEnd.push(top.end)
      ribbons.lowerRegion.push(bottom.region)
      ribbons.lowerChrom.push(bottom.refName)
      ribbons.lowerStart.push(bottom.start)
      ribbons.lowerEnd.push(bottom.end)
      ribbons.upperX1.push(corners.sx1)
      ribbons.upperX2.push(corners.sx2)
      ribbons.lowerX1.push(corners.sx4)
      ribbons.lowerX2.push(corners.sx3)
      ribbons.yTop.push(layer.yTop)
      ribbons.yBottom.push(layer.yTop + layer.height)
      ribbons.color.push(abgrToHex(packAbgr(r, g, b, 255)))
      ribbons.alpha.push(a * fade)
      ribbons.thin.push(thin)
      ribbons.bridge.push(!rowsVsAnchor && toRow !== upperRow + 1)
    }
  }

  const { genes: genesOf, missing: genesMissing } = await laneGenesRead
  const hasGenes = (lane: Lane) => !!genesOf.get(lane.assemblyName)?.length
  const { jexl } = pluginManager
  const { geneColorEncoding, geneColorSettings } = host
  const colored = [
    ...features.map(feature => ({ feature })),
    ...[...genesOf.values()].flat(),
  ]
  const slots = new Map<string, number>()
  dealGeneColors(geneColorEncoding, slots, jexl, colored)
  const geneRamp = geneColorRampOf(geneColorEncoding, jexl, () => colored)
  const paint = geneColors(
    host.configuration,
    geneColorEncoding,
    geneColorSettings.utrColor,
    jexl,
    slots,
    geneRamp,
  )
  const { tables: laneGeneTables, hitsByRow } = geneTables(
    stack,
    genesOf,
    width,
    regionOn,
    paint,
  )

  const level = opacityLevel(ribbon.opacity, RIBBON_OPACITY, attributeRanges)
  const { laneColors, warnings } = runInAction(() => ({
    laneColors: stack.lanes.map(lane => host.laneColor(lane.assemblyName)),
    warnings: [
      ...host.rowProblemsOf(
        host.configuration,
        lane => !unknownSpanned.includes(lane),
      ),
      ...host.anchorSpanNotices,
      ...unreadRibbonNotices(ribbon.filter, [
        ...features,
        ...[...laneLinks.values()].flatMap(({ links }) => links),
      ]),
      ...(host.configuration.laneTracks.length > 0
        ? ['laneTracks: no table holds a lane track, so none is here']
        : []),
    ],
  }))
  const ribbonInk = ribbonInkOnScreen(geometry.cells, width)
  return {
    ...laneTables(stack, axis, width, regionOn, hasGenes, laneColors),
    ...laneGeneTables,
    ...geneKey(
      genesOf.size === 0
        ? []
        : geneColorKey({
            hitsByRow,
            anchorRow,
            onScreen: [0, width],
            setting: geneColorSettings.color,
            encoding: geneColorEncoding,
            held: slots,
            ramp: geneRamp,
          }),
    ),
    genesMissing,
    ribbons,
    alignments: alignmentRows(
      geometry.targets.map(t => t.feature),
      geometry.targets.map(t => t.groupKey ?? t.linkId ?? ''),
      attributeRanges,
    ),
    ...ribbonKey(
      fadedRibbonScales(
        drawnRibbonScales(
          ribbonColorScales(ribbon.field, attributeRanges, {
            ...keyOptions,
            alpha: level,
            mismatch: ribbonInk.mismatches
              ? mismatchCss(ribbon.field)
              : undefined,
            indels: ribbonInk.indels,
          }).concat(
            laneSequenceKey(
              stack.lanes.some(l => drawsSequenceBar(l) && !hasGenes(l)),
              headerDeclaresHaplotypeLanes(host.adapterHeader)
                ? 'haplotype'
                : 'lane',
            ),
          ),
          ribbonInk.colors,
        ),
        level,
      ),
    ),
    height: laneGeom.contentHeight,
    tickInterval: tickIntervalFor(unitBp),
    rowsVsAnchor,
    config: settings.config,
    warnings,
  }
}

export type MultiWayTables = Awaited<ReturnType<typeof multiwayTables>>
