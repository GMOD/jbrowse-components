import { alpha, getContrastText } from '@jbrowse/core/ui/palette'
import { abgrToCssRgba } from '@jbrowse/core/util/colorBits'
import { CappedPath } from '@jbrowse/render-core/canvas2dUtils'

import type { OffscreenMateData } from '../LinearSyntenyRPC/collectOffscreenMates.ts'
import type { PathPaintContext } from '@jbrowse/render-core/canvas2dUtils'

// A mark is a short tick hanging off one edge of the band for an alignment the
// level cannot draw a ribbon for; a strip is the row of them along one edge.

// Short enough to visibly stop: a mark spanning the band would read as an
// alignment to whatever sits directly across from it.
export const OFFSCREEN_MATE_HEIGHT_PX = 6

export const MIN_OFFSCREEN_MATE_WIDTH_PX = 1.5

// A category's color is what its mark says, and at the grey's size a saturated
// color over a pale ribbon reads as grey (ADR-310)
export const CATEGORY_MARK_HEIGHT_PX = 12

export const MIN_CATEGORY_MARK_WIDTH_PX = 2.5

// A contig draws marks only where the sequence it holds is worth about this
// much of the band. Every mark is at least MIN_OFFSCREEN_MATE_WIDTH_PX wide
// however small its alignment, so a contig with three stray anchors puts down
// as much ink as one with a syntenic block, and at whole-genome zoom that ink
// is the whole strip: peach chr1 over grape chr1 draws 2,767 marks whose median
// alignment is 3.2kb against 34kb per pixel, so nothing there is drawn at its
// own size. Pixels rather than bp because the question is what a reader can act
// on: the floor lifts as the window widens and falls as it narrows, so the
// scattered contigs a wide view cannot use appear on the way in, which is where
// there is room for them.
const MIN_CONTIG_MARK_PX = 4

const MAX_BAND_FRACTION = 1 / 3

const MIN_LABEL_PADDING_PX = 6

const LABEL_FONT_PX = 10

function labelFont(fontFamily = 'sans-serif') {
  return `${LABEL_FONT_PX}px ${fontFamily}`
}

const LABEL_HALO_PX = 3

// The top strip's labels sit below its marks and the bottom strip's above them
const LABEL_BASELINE_PX = 16
const LABEL_BASELINE_FROM_BOTTOM_PX = 10

// Marks to one contig closer than this many of its own name are one stretch:
// a break too small to hold a second name is not one a reader can see
const LABEL_MERGE_GAP_LABELS = 2

const LABEL_ROW_PX = 12

const LABEL_ASCENT_PX = 8

// three names the paleohexaploid case; past that the band is a wall of text
const MAX_LABEL_ROWS = 3

// How much of a name has to sit over the marks it names. A stretch is allowed
// to be narrower than its own name and carry it anyway, overhanging a quarter
// of it each side: the reader already reads a name by what is under its centre
// — two names a row apart may overlap in x, and a row-3 name sits 26px from the
// marks — so a name whose middle half is over its own marks says the same
// thing. Containment instead decided the contest before it ran — the test comes
// before the strongest-first sort — and dropped the fourth-strongest contig in
// the demo window, 920kb of it, for a name a few pixels too long.
const MIN_LABEL_COVERAGE = 0.5

export const MARK_ALPHA = 0.35

const LABEL_ALPHA = 0.6

// Both greys come off the band's own ground rather than the theme: a dark theme
// once resolved the text color white over a band still cleared white
export function offscreenMateColors(groundColor: string) {
  const ink = getContrastText(groundColor)
  return {
    markColor: alpha(ink, MARK_ALPHA),
    labelColor: alpha(ink, LABEL_ALPHA),
    haloColor: groundColor,
  }
}

export type OffscreenMateSide = 'top' | 'bottom'

export interface MateBand {
  lo: number
  hi: number
}

// Without `mateAxis` every entry is a mark: the worker found no place on the
// facing axis for it. With it the entry has a place, and whether it is a mark
// depends on where the facing row currently sits (`culledRibbonMates`).
export interface OffscreenMateDataset extends OffscreenMateData {
  mateAxis?: MateAxisPlacement
  // per entry, the ABGR its ribbon would draw at, where the ribbons are colored
  // by a category (`categoryMarkColors`)
  colors?: Uint32Array
}

// Where a dataset's entries sit on the facing axis, in its cumBp, with the
// extent over all of them
export interface MateAxisPlacement {
  starts: Float64Array
  ends: Float64Array
  lo: number
  hi: number
}

// One strip's input: what to mark, the ruler to mark it against, and the box
// it is drawn in. A band has at most two, and they are not interchangeable
// (`offscreenMateStrips`).
export interface OffscreenMateLane {
  datasets: OffscreenMateDataset[]
  // the facing axis's drawable span in its cumBp, the same band
  // `isRibbonCulled` keeps a ribbon for; read only by datasets with `mateAxis`
  mateBand: MateBand
  bpPerPx: number
  offsetPx: number
  side: OffscreenMateSide
  // the color for the contig a mark names, or absent for the band's grey
  markColorFor?: (refName: string) => string
  width: number
  height: number
}

export interface OffscreenMatePaint {
  markColor: string
  labelColor: string
  haloColor: string
  // an export's, which the labels are drawn and measured in
  fontFamily?: string
  // label width in the label font; defaults to the context's own measureText,
  // which on an SvgCanvas is an advance table rather than the browser's font
  measure?: (text: string) => number
}

export function canvasLabelMeasurer(fontFamily?: string) {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) {
    return undefined
  }
  ctx.font = labelFont(fontFamily)
  return (text: string) => ctx.measureText(text).width
}

// A dataset with an extent already inside the band hides nothing, so the
// strip need not walk it. No extent means the worker placed nothing on the
// facing axis, so everything is a mark; an extent with no band means there is
// no facing row to have scrolled away, so nothing is.
export function datasetMayHide(
  data: OffscreenMateDataset,
  band: MateBand | undefined,
) {
  const { mateAxis } = data
  return mateAxis === undefined
    ? true
    : band !== undefined && (mateAxis.lo < band.lo || mateAxis.hi > band.hi)
}

function ribbonDrawn(mateAxis: MateAxisPlacement, i: number, band: MateBand) {
  return mateAxis.ends[i]! >= band.lo && mateAxis.starts[i]! <= band.hi
}

function offscreenMateRefName(data: OffscreenMateDataset, i: number) {
  return data.mateRefNameDict[data.mateRefNameIds[i]!]!
}

// One kind of mark to a strip: half-colored reads as two
function marksByCategory({ datasets }: Pick<OffscreenMateLane, 'datasets'>) {
  return datasets.length > 0 && datasets.every(d => d.colors !== undefined)
}

interface StripGeometry {
  markY: number
  markHeight: number
}

function stripGeometry({
  width,
  height,
  side,
  datasets,
}: OffscreenMateLane): StripGeometry | undefined {
  if (width <= 0 || height <= 0) {
    return undefined
  }
  const markHeight = Math.max(
    1,
    Math.min(
      marksByCategory({ datasets })
        ? CATEGORY_MARK_HEIGHT_PX
        : OFFSCREEN_MATE_HEIGHT_PX,
      height * MAX_BAND_FRACTION,
    ),
  )
  return {
    markY: side === 'bottom' ? height - markHeight : 0,
    markHeight,
  }
}

// Each contig a lane's datasets name with the aligned bp of that contig across
// the whole lane: one contig split over two tracks, or over the worker's marks
// and the band's, is one contig to a reader, and the floor is a question about
// it.
function laneContigBpByName(datasets: readonly OffscreenMateData[]) {
  const byName = new Map<string, number>()
  for (const { mateRefNameDict, alignedBp } of datasets) {
    for (const [id, name] of mateRefNameDict.entries()) {
      byName.set(name, (byName.get(name) ?? 0) + (alignedBp[id] ?? Infinity))
    }
  }
  return byName
}

export function laneContigBp(datasets: readonly OffscreenMateData[]) {
  const byName = laneContigBpByName(datasets)
  return (data: OffscreenMateData) =>
    Float64Array.from(
      data.mateRefNameDict,
      name => byName.get(name) ?? Infinity,
    )
}

type MarkRuler = Pick<
  OffscreenMateLane,
  'datasets' | 'mateBand' | 'bpPerPx' | 'offsetPx' | 'width'
>

// The one place a mark's x is decided, so the draw, the hit test and the
// table cannot disagree. Entries whose instances all fell off screen keep a
// sentinel span (`starts` above `ends`) that the x test drops before
// `mateAxis` is read, since reading that sentinel as a position would call it
// hidden. A mark on a contig under the floor is placed but not drawn.
export function forEachPlacedMark(
  lane: MarkRuler,
  contigBpOf: (data: OffscreenMateData) => Float64Array,
  visit: (
    data: OffscreenMateDataset,
    datasetIndex: number,
    i: number,
    x: number,
    w: number,
    clearsContigFloor: boolean,
  ) => void,
) {
  const { bpPerPx, offsetPx, width, mateBand } = lane
  const contigFloor = MIN_CONTIG_MARK_PX * bpPerPx
  const minWidth = marksByCategory(lane)
    ? MIN_CATEGORY_MARK_WIDTH_PX
    : MIN_OFFSCREEN_MATE_WIDTH_PX
  for (const [d, data] of lane.datasets.entries()) {
    const { starts, ends, mateRefNameIds, mateAxis } = data
    const bpOfContig = contigBpOf(data)
    for (let i = 0; i < starts.length; i++) {
      const x1 = starts[i]! / bpPerPx - offsetPx
      const x2 = ends[i]! / bpPerPx - offsetPx
      if (
        x2 >= 0 &&
        x1 <= width &&
        !(mateAxis && ribbonDrawn(mateAxis, i, mateBand))
      ) {
        visit(
          data,
          d,
          i,
          x1,
          Math.max(minWidth, x2 - x1),
          bpOfContig[mateRefNameIds[i]!]! >= contigFloor,
        )
      }
    }
  }
}

function forEachMark(
  lane: OffscreenMateLane,
  visit: (
    data: OffscreenMateDataset,
    datasetIndex: number,
    i: number,
    x: number,
    w: number,
  ) => void,
) {
  forEachPlacedMark(
    lane,
    laneContigBp(lane.datasets),
    (data, d, i, x, w, clearsContigFloor) => {
      if (clearsContigFloor) {
        visit(data, d, i, x, w)
      }
    },
  )
}

function pointerOnStrip(strip: StripGeometry, y: number) {
  return y >= strip.markY && y <= strip.markY + strip.markHeight
}

export interface OffscreenMateLocus {
  start: number
  end: number
}

// What a pointer on a mark resolves to, hover and click alike. With
// `mateCumBp` the facing row draws those alignments off screen and a click
// scrolls there; without it nothing on that row places them, and `locus`
// frames the window a click shows.
export interface OffscreenMateSpan {
  refName: string
  // the blocks' untrimmed extent in the contig's own bp
  locus: OffscreenMateLocus
  // where the alignments are drawn on the facing axis, in that row's cumBp
  mateCumBp?: OffscreenMateLocus
}

// The contig whose color is painted over the others at the point, and the
// union of that contig's alignments under it, since a mark is a column of
// them. `fillMarks` paints a lane's colors weakest first by the longest
// alignment each holds, so the color on top is the one with the strongest
// such alignment among those under the point; within one color, the longest
// alignment under the point decides. An uncolored lane is one color.
export function offscreenMateAt(
  lane: OffscreenMateLane,
  x: number,
  y: number,
): OffscreenMateSpan | undefined {
  const strip = stripGeometry(lane)
  if (!strip || !pointerOnStrip(strip, y)) {
    return undefined
  }
  const colorOf = markColorIndexer(lane)?.indexOf
  const strongest = [0]
  // sparse: a color with no mark under the point has a hole
  const under: ({ bp: number; refName: string } | undefined)[] = []
  const spans = new Map<string, OffscreenMateLocus>()
  const drawn = new Map<string, OffscreenMateLocus>()
  forEachMark(lane, (data, d, i, mx, w) => {
    let c = 0
    if (colorOf) {
      c = colorOf(d, i)
      strongest[c] = Math.max(strongest[c] ?? 0, data.lengths[i]!)
    }
    if (x >= mx && x <= mx + w) {
      const refName = offscreenMateRefName(data, i)
      const bp = data.lengths[i]!
      const best = under[c]
      if (!best || bp > best.bp) {
        under[c] = { bp, refName }
      }
      extendSpan(spans, refName, data.mateStarts[i]!, data.mateEnds[i]!)
      const { mateAxis } = data
      if (mateAxis) {
        extendSpan(drawn, refName, mateAxis.starts[i]!, mateAxis.ends[i]!)
      }
    }
  })
  // colors are numbered in first-seen order, which is the order the paint's
  // stable sort breaks a tie in, so `>=` lands on the one painted later
  let top: string | undefined
  let topStrongest = -Infinity
  for (const [c, best] of under.entries()) {
    if (best && strongest[c]! >= topStrongest) {
      topStrongest = strongest[c]!
      top = best.refName
    }
  }
  return top
    ? { refName: top, locus: spans.get(top)!, mateCumBp: drawn.get(top) }
    : undefined
}

// A small integer per color a lane paints, numbered in the order the marks
// first meet it, and the colors by that number. A category's color is read per
// mark and a contig's resolved once per (dataset, contig id). None for an
// uncolored lane, which is one color.
function markColorIndexer(lane: OffscreenMateLane) {
  const { datasets, markColorFor } = lane
  const colors: string[] = []
  if (marksByCategory(lane)) {
    const byAbgr = new Map<number, number>()
    return {
      colors,
      indexOf: (d: number, i: number) => {
        const abgr = datasets[d]!.colors![i]!
        const known = byAbgr.get(abgr)
        if (known !== undefined) {
          return known
        }
        byAbgr.set(abgr, colors.length)
        return colors.push(abgrToCssRgba(abgr)) - 1
      },
    }
  }
  if (!markColorFor) {
    return undefined
  }
  const byColor = new Map<string, number>()
  const byId = datasets.map(d =>
    new Int32Array(d.mateRefNameDict.length).fill(-1),
  )
  return {
    colors,
    indexOf: (d: number, i: number) => {
      const id = datasets[d]!.mateRefNameIds[i]!
      let c = byId[d]![id]!
      if (c === -1) {
        const color = markColorFor(datasets[d]!.mateRefNameDict[id]!)
        c = byColor.get(color) ?? colors.push(color) - 1
        byColor.set(color, c)
        byId[d]![id] = c
      }
      return c
    },
  }
}

function extendSpan(
  spans: Map<string, OffscreenMateLocus>,
  refName: string,
  start: number,
  end: number,
) {
  const span = spans.get(refName)
  if (span) {
    span.start = Math.min(span.start, start)
    span.end = Math.max(span.end, end)
  } else {
    spans.set(refName, { start, end })
  }
}

// One lane's marks as parallel arrays. Nothing per mark is an object or a
// string: the contig is reached through the dataset's dictionary id, and the
// two readers below resolve a name once per contig rather than once per mark.
export interface LaneMarks {
  lane: OffscreenMateLane
  strip: StripGeometry
  count: number
  xs: Float64Array
  widths: Float64Array
  dataset: Uint32Array
  entry: Uint32Array
  // Aligned bp, the number a `length` filter reads, decides every
  // contest a zoomed-out strip has more entrants than room for: which stretch
  // gets a label row, which contig a pointer over stacked marks names, and
  // which color is painted last. A whole-genome band puts a 12Mb block and a
  // 200bp scrap in the same pixel, and both draw at the 1.5px floor.
  bp: Float64Array
}

function laneMarks(lane: OffscreenMateLane): LaneMarks | undefined {
  const strip = stripGeometry(lane)
  if (!strip) {
    return undefined
  }
  let capacity = 0
  for (const data of lane.datasets) {
    capacity += data.starts.length
  }
  const xs = new Float64Array(capacity)
  const widths = new Float64Array(capacity)
  const dataset = new Uint32Array(capacity)
  const entry = new Uint32Array(capacity)
  const bp = new Float64Array(capacity)
  let count = 0
  forEachMark(lane, (data, d, i, x, w) => {
    xs[count] = x
    widths[count] = w
    dataset[count] = d
    entry[count] = i
    bp[count] = data.lengths[i]!
    count++
  })
  return { lane, strip, count, xs, widths, dataset, entry, bp }
}

// The marks of a lane grouped by the contig they name: membership is an integer
// read per mark, which keeps a 250k-mark repaint off the string path.
function marksByContig({ lane, count, dataset, entry }: LaneMarks) {
  const groups = new Map<string, number[]>()
  const groupById = lane.datasets.map(
    d => new Array<number[] | undefined>(d.mateRefNameDict.length),
  )
  for (let i = 0; i < count; i++) {
    const d = dataset[i]!
    const data = lane.datasets[d]!
    const id = data.mateRefNameIds[entry[i]!]!
    let group = groupById[d]![id]
    if (!group) {
      const refName = data.mateRefNameDict[id]!
      group = groups.get(refName) ?? []
      groups.set(refName, group)
      groupById[d]![id] = group
    }
    group.push(i)
  }
  return groups
}

// The marks of a lane grouped by color, weakest first by the longest alignment
// each color holds
function marksByColor({ lane, count, dataset, entry, bp }: LaneMarks) {
  const indexer = markColorIndexer(lane)
  if (!indexer) {
    return undefined
  }
  const groups: { color: string; marks: number[]; strongest: number }[] = []
  for (let i = 0; i < count; i++) {
    const c = indexer.indexOf(dataset[i]!, entry[i]!)
    const group = (groups[c] ??= {
      color: indexer.colors[c]!,
      marks: [],
      strongest: 0,
    })
    group.marks.push(i)
    group.strongest = Math.max(group.strongest, bp[i]!)
  }
  return groups.sort((a, b) => a.strongest - b.strongest)
}

interface LabelRun {
  refName: string
  x: number
  end: number
  textWidth: number
  // every alignment the stretch holds, which is how it ranks for a row
  alignedBp: number
}

// Each contig's marks joined where they sit closer than a reader could tell
// apart, so a block of anchors is one label and a contig in two separate
// places is still named twice.
//
// Marks are visited by pixel column rather than sorted by x: a column holds
// the leftmost x and rightmost end of the marks that start in it, and walking
// the touched columns in order makes the same merge decisions a sort would,
// since every mark in a column is within a pixel of the first and the merge
// gap is never under one.
function labelRuns(marks: LaneMarks, measure: (text: string) => number) {
  const { lane, xs, widths } = marks
  const { width } = lane
  const colX = new Float64Array(width + 1).fill(Infinity)
  const colEnd = new Float64Array(width + 1).fill(-Infinity)
  const colBp = new Float64Array(width + 1)
  const runs: LabelRun[] = []
  for (const [refName, list] of marksByContig(marks)) {
    const touched: number[] = []
    for (const i of list) {
      const x = xs[i]!
      const c = Math.min(width, Math.max(0, Math.floor(x)))
      if (colX[c] === Infinity) {
        touched.push(c)
      }
      colX[c] = Math.min(colX[c]!, x)
      colEnd[c] = Math.max(colEnd[c]!, x + widths[i]!)
      colBp[c] = colBp[c]! + marks.bp[i]!
    }
    const textWidth = measure(refName)
    const mergeGap = textWidth * LABEL_MERGE_GAP_LABELS
    let run: LabelRun | undefined
    for (const c of Int32Array.from(touched).sort()) {
      const x = colX[c]!
      const end = colEnd[c]!
      if (run && x - run.end <= mergeGap) {
        run.end = Math.max(run.end, end)
        run.alignedBp += colBp[c]!
      } else {
        run = { refName, x, end, textWidth, alignedBp: colBp[c]! }
        runs.push(run)
      }
      colX[c] = Infinity
      colEnd[c] = -Infinity
      colBp[c] = 0
    }
  }
  return runs
}

interface PlacedLabel {
  refName: string
  x: number
  y: number
}

interface BandSpan {
  from: number
  to: number
}

// The baselines a lane may put a name on, nearest its own edge first, clear
// of every lane's marks
function labelBaselines(
  side: OffscreenMateSide,
  height: number,
  zones: BandSpan[],
) {
  const first =
    side === 'top' ? LABEL_BASELINE_PX : height - LABEL_BASELINE_FROM_BOTTOM_PX
  const step = side === 'top' ? LABEL_ROW_PX : -LABEL_ROW_PX
  const out: number[] = []
  for (let row = 0; row < MAX_LABEL_ROWS; row++) {
    const y = first + row * step
    const top = y - LABEL_ASCENT_PX
    const clear = !zones.some(z => top < z.to && z.from < y)
    if (top >= 0 && y <= height && clear) {
      out.push(y)
    }
  }
  return out
}

interface LabelSlot {
  y: number
  boxes: BandSpan[]
}

// Every lane at once, because the two strips' labels stack inward and meet in
// the middle. Candidates go strongest first, interleaving one from each lane
// before a second from either, so where both lanes cover the same pixels the
// top strip does not take every row. A stretch is measured by the part in
// view, so one wider than the window can still be named.
//
// Strongest first is what a zoomed-out band needs and a zoomed-in one cannot
// tell apart: at whole-genome zoom a dozen stretches overlap in the pixels
// three rows have room for, and taken left to right the rows went to whatever
// sat furthest left — a scrap of an alignment to an unplaced contig outranking
// the chromosome most of the window aligns to.
function placeLabels(
  lanes: { runs: LabelRun[]; baselines: number[] }[],
  width: number,
): PlacedLabel[] {
  const slots: LabelSlot[] = []
  const placed: PlacedLabel[] = []
  const candidates = lanes
    .flatMap(({ runs, baselines }) =>
      [...runs]
        .sort((a, b) => b.alignedBp - a.alignedBp || a.x - b.x)
        .map((run, rank) => ({ run, baselines, rank })),
    )
    .sort((a, b) => b.run.alignedBp - a.run.alignedBp || a.rank - b.rank)
  for (const { run, baselines } of candidates) {
    const from = Math.max(run.x, 0)
    const to = Math.min(run.end, width)
    const { textWidth } = run
    if (to - from >= textWidth * MIN_LABEL_COVERAGE) {
      // centred on the stretch, then kept inside the window, which only the
      // overhang can leave
      const x = Math.min(
        Math.max(from + (to - from - textWidth) / 2, 0),
        Math.max(width - textWidth, 0),
      )
      const box = {
        from: x - MIN_LABEL_PADDING_PX / 2,
        to: x + textWidth + MIN_LABEL_PADDING_PX / 2,
      }
      const y = baselines.find(
        candidate =>
          !slots.some(
            s =>
              Math.abs(s.y - candidate) < LABEL_ROW_PX &&
              s.boxes.some(b => box.from < b.to && b.from < box.to),
          ),
      )
      if (y !== undefined) {
        let slot = slots.find(s => s.y === y)
        if (!slot) {
          slot = { y, boxes: [] }
          slots.push(slot)
        }
        slot.boxes.push(box)
        placed.push({ refName: run.refName, x, y })
      }
    }
  }
  return placed
}

export interface OffscreenMateMarkContext extends PathPaintContext {
  fillStyle: string | CanvasGradient | CanvasPattern
  rect(x: number, y: number, w: number, h: number): void
}

export interface OffscreenMateLabelContext {
  font: string
  textBaseline: CanvasTextBaseline
  lineWidth: number
  lineJoin: CanvasLineJoin
  strokeStyle: string | CanvasGradient | CanvasPattern
  fillStyle: string | CanvasGradient | CanvasPattern
  measureText(text: string): { width: number }
  strokeText(text: string, x: number, y: number): void
  fillText(text: string, x: number, y: number): void
}

export interface OffscreenMateContext
  extends OffscreenMateMarkContext, OffscreenMateLabelContext {}

// One path per color rather than a fill per mark: the color carries alpha, so
// marks filled separately composite against each other and a dense strip
// saturates to a solid bar. Marks of different colors do composite, which is
// honest, weakest color first by its longest alignment in this lane, the order
// `offscreenMateAt` names a pixel by. An uncolored lane, the common one, is
// rected straight from its arrays with no grouping at all.
function fillMarks(
  ctx: OffscreenMateMarkContext,
  marks: LaneMarks,
  markColor: string,
) {
  const { xs, widths, strip, count } = marks
  const groups = marksByColor(marks) ?? [{ color: markColor, marks: undefined }]
  for (const { color, marks: list } of groups) {
    ctx.fillStyle = color
    const path = new CappedPath(ctx, 'fill')
    if (list) {
      for (const i of list) {
        path.add()
        ctx.rect(xs[i]!, strip.markY, widths[i]!, strip.markHeight)
      }
    } else {
      for (let i = 0; i < count; i++) {
        path.add()
        ctx.rect(xs[i]!, strip.markY, widths[i]!, strip.markHeight)
      }
    }
    path.flush()
  }
}

/**
 * Every lane's marks, or none when no lane has one to draw. Computed once for
 * a band whose marks and labels paint in separate layers.
 */
export function offscreenMateMarks(lanes: OffscreenMateLane[]) {
  const marks = lanes.map(lane => laneMarks(lane)).filter(m => m !== undefined)
  return marks.some(m => m.count > 0) ? marks : []
}

export function fillOffscreenMateMarks(
  ctx: OffscreenMateMarkContext,
  marks: LaneMarks[],
  markColor: string,
) {
  for (const m of marks) {
    fillMarks(ctx, m, markColor)
  }
}

// Every lane in one call: the band's two strips share the vertical room their
// labels stack into. A label names a stretch and goes on wherever it fits;
// fitting is what "too many to label" means.
export function drawOffscreenMateLabels(
  ctx: OffscreenMateLabelContext,
  marks: LaneMarks[],
  { labelColor, haloColor, fontFamily, measure }: OffscreenMatePaint,
) {
  const width = marks[0]?.lane.width
  if (width !== undefined) {
    ctx.font = labelFont(fontFamily)
    ctx.textBaseline = 'alphabetic'
    ctx.lineWidth = LABEL_HALO_PX
    ctx.lineJoin = 'round'
    ctx.strokeStyle = haloColor
    ctx.fillStyle = labelColor
    const measureLabel = measure ?? (text => ctx.measureText(text).width)
    const zones = marks.map(({ strip }) => ({
      from: strip.markY,
      to: strip.markY + strip.markHeight,
    }))
    const labels = placeLabels(
      marks.map(m => ({
        runs: labelRuns(m, measureLabel),
        baselines: labelBaselines(m.lane.side, m.lane.height, zones),
      })),
      width,
    )
    for (const { refName, x, y } of labels) {
      ctx.strokeText(refName, x, y)
      ctx.fillText(refName, x, y)
    }
  }
}

export function drawOffscreenMates(
  ctx: OffscreenMateContext,
  lanes: OffscreenMateLane[],
  paint: OffscreenMatePaint,
) {
  const marks = offscreenMateMarks(lanes)
  fillOffscreenMateMarks(ctx, marks, paint.markColor)
  drawOffscreenMateLabels(ctx, marks, paint)
}
