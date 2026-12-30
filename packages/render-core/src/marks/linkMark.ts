import { getDpr } from '../canvas2dUtils.ts'
import { SCALE_TYPE_LOG } from '../scoreScale.ts'
import { flooredStrokeWidthPx } from '../shaders/antialias.js.generated.ts'
import {
  farDomeParam,
  legSweepAngle,
} from '../shaders/curveDistance.js.generated.ts'
import {
  LINK_CURVE_SEGMENTS,
  LINK_ELSEWHERE,
  LINK_FOOT_PX,
  LINK_MAX_REGIONS,
  LINK_NO_REGION,
  LINK_NO_SIZE,
  LINK_LINE_MIN_PX,
  LINK_SHAPE_ARC,
  LINK_SHAPE_DOME,
  LINK_SHAPE_LINE,
  LINK_SHAPE_NESTED,
  LINK_SIZE_CONSTANT,
  LINK_SIZE_SCALED,
  LINK_STEM_PX,
} from '../shaders/linkMark.consts.generated.ts'
import * as shader from '../shaders/linkMark.generated.ts'
import {
  linkApexHeld,
  linkApexPx,
  linkArchInwardPx,
  linkBaseYPx,
  linkFootDir,
  linkFootLenPx,
  linkIsArch,
  linkIsFar,
  linkRadiiPx,
  linkStrokeWidthPx,
  linkValuePx,
  linkWidestStrokePx,
} from '../shaders/linkMark.js.generated.ts'
import { slangPass } from '../slangPass.ts'
import { abgrToCssRgba } from './colorFill.ts'
import { ellipseNearest } from './ellipseDistance.ts'
import { linkedRegion, paintsOwnRegion, regionPx } from './linkRegion.ts'
import { inkOnStroke, nearestInk, reachesBox } from './markHit.ts'
import { svgNumber } from './markInk.ts'
import {
  colorBits,
  instanceColor,
  paintColors,
  rampUniforms,
} from './markRamp.ts'
import {
  bandHeightPx,
  rowColor,
  rowLane,
  rowSlot,
  rowTableKeys,
  rowTableTextures,
} from './rowLane.ts'
import { valueScaleUniforms } from './valueScale.ts'

import type { RenderBlock } from '../renderBlock.ts'
import type { LinkRegion } from './linkRegion.ts'
import type { ColorChannel } from './markRamp.ts'
import type { RowChannel, RowParams } from './rowLane.ts'
import type { RowTable } from './rowTable.ts'
import type { InkRect, MarkFrame, MarkColorScale, MarkShape } from './types.ts'
import type { MarkValueScale } from './valueScale.ts'

/**
 * The `link` shape's channels: a stroked curve from `x`, on the displayed
 * region whose payload holds it, to `x2` on the displayed region `x2Region`
 * names, {@link LINK_NO_REGION} where the far end lies on none and
 * {@link LINK_ELSEWHERE} where another payload draws the curve. `y` is the
 * apex's value on the band's scale where the mark names one, and `size` the
 * raw value the stroke width reads through the size scale.
 */
export interface LinkChannels extends ColorChannel, RowChannel {
  x: Uint32Array
  x2: Uint32Array
  x2Region: Uint32Array
  y?: Float32Array
  size?: Float32Array
  /**
   * The breakend ticks each instance carries: two bits per foot, 1 pointing
   * forward along the genome and 2 back, the `x` foot in the low pair.
   */
  feet?: Uint8Array
  count: number
}

export { LINK_FOOT_FORWARD, LINK_FOOT_REVERSE, linkFeet } from '../linkFeet.ts'

/** The channels cut down to instance `i`, for its own painter to trace alone. */
export function linkInstance(c: LinkChannels, i: number): LinkChannels {
  return {
    x: c.x.subarray(i, i + 1),
    x2: c.x2.subarray(i, i + 1),
    x2Region: c.x2Region.subarray(i, i + 1),
    y: c.y?.subarray(i, i + 1),
    size: c.size?.subarray(i, i + 1),
    feet: c.feet?.subarray(i, i + 1),
    row: c.row?.subarray(i, i + 1),
    color: instanceColor(c.color, i),
    count: 1,
  }
}

export interface LinkSizeScale {
  domain: [number, number]
  scale: 'linear' | 'log'
  range: [number, number]
}

export type LinkShape = 'dome' | 'arc' | 'nested' | 'line'

export interface LinkParams extends RowParams, MarkValueScale {
  /** The quantitative color scale, for a link whose color is a ramp or a threshold. */
  colorScale?: MarkColorScale
  /** The view's displayed regions, indexed as `x2Region` and the block's own index are. */
  regions: readonly LinkRegion[]
  /**
   * `dome` clamps the apex to the band; `arc` is a true semicircle; `nested`
   * keeps a pair inside another from crossing it; `line` is a straight segment
   * at the apex height.
   */
  linkShape: LinkShape
  /** How far a stem rises from a foot whose mate lies on no displayed region. */
  stemPx?: number
  /** A straight segment's `[dash, gap]` in CSS px, starting on a dash. */
  strokeDash?: readonly [number, number]
  /** How long a breakend foot runs where its region has the room. */
  footPx?: number
  /** Whether the mark names a `y`, which then places the apex. */
  valued: boolean
  /** The stroke width where no `size` channel is read. */
  sizePx: number
  sizeScale?: LinkSizeScale
  /** How far inside the band the value range ends, the axis's own. */
  insetPx?: number
  /** Whether the domain's minimum sits at the band's top rather than its bottom. */
  reverse?: boolean
}

const KIND_ELLIPSE = 0
const KIND_CIRCLE = 1
const KIND_STEM = 2
const KIND_NONE = 3
const KIND_LINE = 4

// The painter's leg polyline: enough segments that the chord sagitta on any
// leg the band can show is under a pixel.
const LEG_SEGMENTS = 32
const ARCH_COARSE = 16

/**
 * Where an instance's feet stand and how far past them its ink runs: what
 * {@link linksReachingX} measures a reach against, the painter's frame
 * included.
 */
interface LinkReach {
  regions: readonly LinkRegion[]
  /** The drawing region's index among them. */
  own: number
  /** Half the widest stroke and half the shortest line: how far past its feet an instance inks. */
  xPadPx: number
  /** How long a breakend foot runs where its region has the room. */
  footPx: number
}

/**
 * The members of {@link LinkParams} a reach is measured off, for a surface
 * that must gate a walk as the painter does without a frame to place in.
 */
export type LinkReachParams = Pick<
  LinkParams,
  'regions' | 'sizePx' | 'sizeScale' | 'footPx'
>

// The two numbers `reachesX` pads with, off the mark's widths alone.
function linkPad({ sizePx, sizeScale, footPx }: LinkReachParams, dpr: number) {
  return {
    footPx: footPx ?? LINK_FOOT_PX,
    xPadPx:
      flooredStrokeWidthPx(
        Math.max(sizePx, sizeScale?.range[0] ?? 0, sizeScale?.range[1] ?? 0),
        dpr,
      ) /
        2 +
      LINK_LINE_MIN_PX / 2,
  }
}

interface LinkFrame extends LinkReach {
  band: number
  rowOffsetPx: number
  table: RowTable | undefined
  reverse: number
  /** Canvas y per frame y: the frame's y is negative away from the baseline. */
  ySign: number
  stemPx: number
  reach: number
  screenW: number
  dpr: number
  scaleType: number
  symlogConstant: number
  domainMin: number
  domainMax: number
  insetPx: number
  shape: number
  valued: number
  sizeMode: number
  sizeConstantPx: number
  sizeDomainMin: number
  sizeDomainMax: number
  sizeScaleType: number
  sizeRangeMin: number
  sizeRangeMax: number
  /** Half the widest stroke the mark draws. */
  widestHalfPx: number
  // per instance, written by placeLink
  kind: number
  xPx: number
  x2Px: number
  baseY: number
  /** Half the px between the feet, which an arch's `rx` falls short of. */
  half: number
  rx: number
  ry: number
  /** How far above the baseline a far circle's legs reach. */
  legHeight: number
  /** The leg sweep in radians, the painter's and the ink's one number. */
  legSweep: number
  strokePx: number
  /** Each foot's tick as a screen direction and length; 0 draws none. */
  foot1Dir: number
  foot1Len: number
  foot2Dir: number
  foot2Len: number
}

function linkSizeUniforms({ sizeScale, sizePx }: LinkParams) {
  return {
    sizeMode: sizeScale ? LINK_SIZE_SCALED : LINK_SIZE_CONSTANT,
    sizeConstantPx: sizePx,
    sizeDomainMin: sizeScale?.domain[0] ?? 0,
    sizeDomainMax: sizeScale?.domain[1] ?? 1,
    sizeScaleType: sizeScale?.scale === 'log' ? SCALE_TYPE_LOG : 0,
    sizeRangeMin: sizeScale?.range[0] ?? sizePx,
    sizeRangeMax: sizeScale?.range[1] ?? sizePx,
  }
}

function linkFrame(
  block: RenderBlock,
  frame: MarkFrame,
  params: LinkParams,
): LinkFrame {
  const band = bandHeightPx(params, frame.canvasHeight)
  const { valueScaleType, valueSymlogConstant } = valueScaleUniforms(params)
  const size = linkSizeUniforms(params)
  const dpr = frame.pixelRatio ?? getDpr()
  return {
    ...size,
    ...linkPad(params, dpr),
    widestHalfPx:
      linkWidestStrokePx(
        size.sizeMode,
        size.sizeConstantPx,
        size.sizeRangeMin,
        size.sizeRangeMax,
        dpr,
      ) / 2,
    band,
    rowOffsetPx: params.rowOffsetPx ?? 0,
    table: params.rowTable,
    reverse: params.reverse ? 1 : 0,
    ySign: params.reverse ? -1 : 1,
    stemPx: params.stemPx ?? LINK_STEM_PX,
    reach: Math.max(band - (params.insetPx ?? 0), 0),
    screenW: frame.canvasWidth,
    regions: params.regions,
    own: block.displayedRegionIndex,
    dpr,
    scaleType: valueScaleType,
    symlogConstant: valueSymlogConstant,
    domainMin: params.domain[0],
    domainMax: params.domain[1],
    insetPx: params.insetPx ?? 0,
    shape: linkShapeCode(params.linkShape),
    valued: params.valued ? 1 : 0,
    kind: KIND_STEM,
    xPx: 0,
    x2Px: 0,
    baseY: 0,
    half: 0,
    rx: 0,
    ry: 0,
    legHeight: 0,
    legSweep: 0,
    strokePx: 0,
    foot1Dir: 0,
    foot1Len: 0,
    foot2Dir: 0,
    foot2Len: 0,
  }
}

// A straight line's strip needs one segment; a curve's, the full count.
function curveSegments(params: LinkParams) {
  return params.linkShape === 'line' ? 1 : LINK_CURVE_SEGMENTS
}

// The curve's strip, then the two feet's six vertices each.
const FOOT_STRIP_VERTS = 12

const LINK_SHAPE_CODES: Record<LinkShape, number> = {
  dome: LINK_SHAPE_DOME,
  arc: LINK_SHAPE_ARC,
  nested: LINK_SHAPE_NESTED,
  line: LINK_SHAPE_LINE,
}

function linkShapeCode(shape: LinkShape) {
  return LINK_SHAPE_CODES[shape]
}

// Whether instance `i`'s ink can reach [lo, hi] horizontally, off its two feet
// alone: every shape's ink lies between them, padded by half the widest stroke,
// a foot's length, and half a `line`'s shortest length. Two table lookups, so
// a scan over tens of thousands of instances places only those it could hit.
function reachesX(
  c: LinkChannels,
  g: LinkReach,
  i: number,
  lo: number,
  hi: number,
) {
  const region = c.x2Region[i]!
  if (region === LINK_ELSEWHERE) {
    return false
  }
  const x = regionPx(g.regions, g.own, c.x[i]!)
  const x2 = linkedRegion(g.regions, region)
    ? regionPx(g.regions, region, c.x2[i]!)
    : x
  const pad = g.xPadPx + (c.feet?.[i] ? g.footPx : 0)
  return x2 > x
    ? x2 + pad >= lo && x - pad <= hi
    : x + pad >= lo && x2 - pad <= hi
}

function sizeOf(c: LinkChannels, i: number) {
  const v = c.size?.[i]
  return v !== undefined && Number.isFinite(v) ? v : LINK_NO_SIZE
}

// A foot's tick through its own region: the genomic direction mirrored where
// the region draws right to left, and held short of the region's edge.
function footOn(
  region: LinkRegion,
  x: number,
  genomicDir: number,
  footPx: number,
) {
  const dir = genomicDir * Math.sign(region.signedPxPerBp)
  const len = linkFootLenPx(
    x,
    dir,
    region.leftPx ?? -Infinity,
    region.rightPx ?? Infinity,
    footPx,
  )
  return dir !== 0 && len > 0 ? { dir, len } : { dir: 0, len: 0 }
}

function placeFeet(c: LinkChannels, g: LinkFrame, i: number) {
  const feet = c.feet?.[i] ?? 0
  const placed = g.kind !== KIND_STEM && g.kind !== KIND_NONE
  const one =
    feet === 0 || g.kind === KIND_NONE
      ? { dir: 0, len: 0 }
      : footOn(g.regions[g.own]!, g.xPx, linkFootDir(feet, 0), g.footPx)
  const two =
    feet === 0 || !placed
      ? { dir: 0, len: 0 }
      : footOn(
          g.regions[c.x2Region[i]!]!,
          g.x2Px,
          linkFootDir(feet, 2),
          g.footPx,
        )
  g.foot1Dir = one.dir
  g.foot1Len = one.len
  g.foot2Dir = two.dir
  g.foot2Len = two.len
}

function placeLink(c: LinkChannels, g: LinkFrame, i: number) {
  placeCurve(c, g, i)
  placeFeet(c, g, i)
}

function placeCurve(c: LinkChannels, g: LinkFrame, i: number) {
  const slot = rowSlot(c.row, i, g.table)
  if (slot === undefined) {
    g.kind = KIND_NONE
    return
  }
  const { regions } = g
  g.strokePx = linkStrokeWidthPx(
    sizeOf(c, i),
    g.sizeMode,
    g.sizeConstantPx,
    g.sizeDomainMin,
    g.sizeDomainMax,
    g.sizeScaleType,
    g.sizeRangeMin,
    g.sizeRangeMax,
    g.dpr,
  )
  g.baseY = linkBaseYPx(g.rowOffsetPx, g.band, slot, g.reverse)
  g.xPx = regionPx(regions, g.own, c.x[i]!)
  const region = c.x2Region[i]!
  if (region === LINK_ELSEWHERE) {
    g.kind = KIND_NONE
    return
  }
  if (!linkedRegion(regions, region)) {
    g.kind = KIND_STEM
    g.x2Px = g.xPx
    g.half = 0
    g.rx = 0
    g.ry = g.stemPx
    return
  }
  g.x2Px = regionPx(regions, region, c.x2[i]!)
  const pairHalf = Math.abs(g.x2Px - g.xPx) / 2
  g.half = pairHalf
  const valuePx = linkValuePx(
    c.y ? c.y[i]! : 0,
    g.domainMin,
    g.domainMax,
    g.band,
    g.scaleType,
    g.insetPx,
    g.symlogConstant,
  )
  const apex = linkApexPx(
    pairHalf,
    g.reach,
    g.strokePx / 2,
    g.shape,
    g.valued,
    valuePx,
    g.widestHalfPx,
    g.screenW,
  )
  if (g.shape === LINK_SHAPE_LINE) {
    g.kind = KIND_LINE
    g.rx = Math.max(2 * pairHalf, LINK_LINE_MIN_PX)
    g.ry = apex
    return
  }
  const [rx, ry] = linkRadiiPx(
    pairHalf,
    apex,
    g.screenW,
    // The lane is float32, so the top it is held against is too.
    linkApexHeld(g.valued, c.y ? c.y[i]! : 0, Math.fround(g.domainMax)),
  )
  g.rx = rx
  g.ry = ry
  // An arch keeps its apex at any width (`linkRadiiPx`) and is an ellipse
  // still, its halves a level stretch apart (`archPoints`).
  if (linkIsFar(pairHalf, g.screenW) && !linkIsArch(pairHalf, rx)) {
    g.kind = KIND_CIRCLE
    g.legSweep = legSweepAngle(rx, g.reach + g.strokePx / 2)
    g.legHeight = rx * Math.sin(g.legSweep)
  } else {
    g.kind = KIND_ELLIPSE
  }
}

/**
 * Where an instance's curve peaks as the painter and the shader draw it: the
 * centreline's apex in canvas px and how far it stands off its baseline.
 */
export interface LinkApex {
  x: number
  y: number
  rise: number
  /** The curve's half-span at its baseline; 0 for a line or a stem, which enclose nothing. */
  halfWidth: number
  strokePx: number
  /** Canvas y per px toward the baseline: 1 standing on the band's foot, -1 hanging from its top. */
  inward: 1 | -1
}

function apexOf(g: LinkFrame): LinkApex | undefined {
  if (g.kind === KIND_NONE || g.kind === KIND_CIRCLE) {
    return undefined
  }
  const apex: LinkApex = {
    x: (g.xPx + g.x2Px) / 2,
    y: yAt(g, g.ry),
    rise: g.ry,
    halfWidth: g.kind === KIND_ELLIPSE ? g.half : 0,
    strokePx: g.strokePx,
    inward: g.reverse ? -1 : 1,
  }
  if (g.kind !== KIND_ELLIPSE || !linkIsArch(g.half, g.rx)) {
    return apex
  }
  // An arch's geometric apex is the middle of a level stretch that runs as far
  // as the pair is wide, so it is held inside the stretch the canvas shows.
  const from = Math.max(apex.x - g.half, 0)
  const to = Math.min(apex.x + g.half, g.screenW)
  if (to <= from) {
    return apex
  }
  const inset = Math.min(g.half - g.rx, (to - from) / 2, g.screenW / 4)
  const x = Math.min(Math.max(apex.x, from + inset), to - inset)
  const rise = riseAt(g, x)
  return { ...apex, x, y: yAt(g, rise), rise }
}

/**
 * Whether each instance could ink `[lo, hi]` of the canvas, the gate the
 * painter runs before it places anything: a mate another payload draws left
 * out, a region the view no longer shows answering for none, and every other
 * instance measured off its two feet alone.
 *
 * {@link linksOnCanvas} is the painter's whole answer and this is the half of
 * it that places nothing, for a surface that must agree with the painter about
 * which links the canvas holds but cannot place an instance: the value axis,
 * which resolves the domain that placing one reads. It answers for every link
 * the painter draws and for some it does not -- a far pair whose legs have
 * both left the canvas, whose height is the domain's own question.
 */
export function linksReachingX(
  c: LinkChannels,
  own: number,
  params: LinkReachParams,
  pixelRatio?: number,
): (i: number, lo: number, hi: number) => boolean {
  const { regions } = params
  if (!regions[own]) {
    return () => false
  }
  const reach = { regions, own, ...linkPad(params, pixelRatio ?? getDpr()) }
  return (i, lo, hi) => reachesX(c, reach, i, lo, hi)
}

/**
 * Where each instance's curve peaks under one frame, the one anchor every
 * surface labelling a link reads: the apex, held for an arch up to a quarter
 * of the canvas inside the stretch the canvas shows, so a view inside the pair
 * still carries the label rather than dropping it off the edge. The hold grows
 * from 0 with the arch's level stretch, so a pan or a zoom slides the anchor,
 * and `rise` is the curve's height where it lands. Undefined where the
 * instance peaks nowhere on the band: no curve at all, or a far pair's circle,
 * which the band clips to its legs.
 *
 * The frame is built once and the closure places per instance, so a text layer
 * pays for it once a region and not once a label.
 */
export function linkApexes(
  c: LinkChannels,
  block: RenderBlock,
  frame: MarkFrame,
  params: LinkParams,
): (i: number) => LinkApex | undefined {
  const g = linkFrame(block, frame, params)
  return i => {
    placeCurve(c, g, i)
    return apexOf(g)
  }
}

// How far a half-ellipse or an arch rises off its baseline at canvas `x`.
function riseAt(g: LinkFrame, x: number) {
  const left = (g.xPx + g.x2Px) / 2 - g.half
  const inward = linkArchInwardPx(x - left, g.half, g.rx)
  return g.ry * Math.sqrt(Math.max(1 - (inward / g.rx - 1) ** 2, 0))
}

// Whether the placed instance inks the canvas: a far circle by its two legs,
// and a curve with neither foot there by what of it has not risen off it.
function inksCanvas(g: LinkFrame, { canvasWidth, canvasHeight }: MarkFrame) {
  const pad = g.strokePx / 2
  const meets = (a: number, b: number) =>
    Math.max(a, b) + pad >= 0 && Math.min(a, b) - pad <= canvasWidth
  if (footSegments(g).some(({ from, to }) => meets(from, to))) {
    return true
  }
  const left = Math.min(g.xPx, g.x2Px)
  const right = Math.max(g.xPx, g.x2Px)
  if (g.kind === KIND_CIRCLE) {
    const lean = 2 * g.rx * Math.sin(g.legSweep / 2) ** 2
    return meets(left, left + lean) || meets(right - lean, right)
  }
  if (g.kind === KIND_LINE) {
    return meets(lineStart(g), lineStart(g) + g.rx)
  }
  if (g.kind === KIND_ELLIPSE && left < 0 && right > canvasWidth) {
    const room = g.reverse ? canvasHeight - g.baseY : g.baseY
    return Math.min(riseAt(g, 0), riseAt(g, canvasWidth)) - pad <= room
  }
  return g.kind !== KIND_NONE && meets(left, right)
}

/**
 * Which instances put ink on the canvas, as the painter places them: a curve
 * over it with both feet off it included, and a far pair whose legs both stand
 * off it left out.
 */
export function linksOnCanvas(
  c: LinkChannels,
  block: RenderBlock,
  frame: MarkFrame,
  params: LinkParams,
): (i: number) => boolean {
  if (!paintsOwnRegion(block, frame, params)) {
    return () => false
  }
  const g = linkFrame(block, frame, params)
  return i => {
    if (!reachesX(c, g, i, 0, frame.canvasWidth)) {
      return false
    }
    placeLink(c, g, i)
    return inksCanvas(g, frame)
  }
}

function sizeLane(c: LinkChannels) {
  const lane = new Float32Array(c.count)
  for (let i = 0; i < c.count; i++) {
    lane[i] = sizeOf(c, i)
  }
  return lane
}

const NO_VALUES = new Float32Array(0)
const NO_FEET = new Uint8Array(0)

// The region table the uniform writer takes, mutated in place per write so a
// frame allocates nothing per block.
const TABLE = Array.from(
  { length: LINK_MAX_REGIONS },
  (): [number, number, number, number] => [0, 0, 0, 0],
) as Parameters<typeof shader.writeUniforms>[1]['regionTable']

function writeEntry(
  entry: [number, number, number, number],
  { anchorPx, anchorBp, signedPxPerBp }: LinkRegion,
) {
  const lo = anchorBp % 4096
  entry[0] = anchorPx
  entry[1] = anchorBp - lo
  entry[2] = lo
  entry[3] = signedPxPerBp
  return entry
}

const OWN: [number, number, number, number] = [0, 0, 0, 0]

function tableEntry(region: LinkRegion | undefined) {
  return region ? writeEntry(OWN, region) : OWN.fill(0)
}

// Past float32's reach, so an unbounded edge never shortens a foot.
const UNBOUNDED_PX = 1e30

const SPANS = Array.from(
  { length: LINK_MAX_REGIONS / 2 },
  (): [number, number, number, number] => [0, 0, 0, 0],
) as Parameters<typeof shader.writeUniforms>[1]['regionSpan']

const OWN_SPAN: [number, number, number, number] = [0, 0, 0, 0]

function writeSpan(
  entry: [number, number, number, number],
  at: 0 | 2,
  region: LinkRegion | undefined,
) {
  entry[at] = region?.leftPx ?? -UNBOUNDED_PX
  entry[at + 1] = region?.rightPx ?? UNBOUNDED_PX
  return entry
}

function fillTable(regions: readonly LinkRegion[]) {
  const n = Math.min(regions.length, LINK_MAX_REGIONS)
  for (let i = 0; i < n; i++) {
    writeEntry(TABLE[i]!, regions[i]!)
    writeSpan(SPANS[i >> 1]!, (i & 1) === 0 ? 0 : 2, regions[i])
  }
  return n
}

/**
 * The view's region table as a view-spanning shader's uniforms take it: the
 * entries in use, their count, and the drawing region's own entry. Shared
 * arrays, rewritten per call, so a frame allocates nothing per block.
 */
export function viewRegionUniforms(
  regions: readonly LinkRegion[],
  own: number,
) {
  return {
    regionCount: fillTable(regions),
    ownEntry: tableEntry(regions[own]),
    regionTable: TABLE,
  }
}

interface LegPoint {
  x: number
  y: number
}

// Canvas y of a point `up` px from the baseline on the drawn side.
function yAt(g: LinkFrame, up: number) {
  return g.baseY - g.ySign * up
}

function lineStart(g: LinkFrame) {
  return (g.xPx + g.x2Px) / 2 - g.rx / 2
}

// The visible part of a far circle's leg rising from `footX`, in canvas px,
// built from the foot outward with the half-angle identity as the shader
// does, so a radius past 1e6 px cancels nothing.
function legPoints(g: LinkFrame, footX: number, legDir: number): LegPoint[] {
  const points: LegPoint[] = []
  for (let k = 0; k <= LEG_SEGMENTS; k++) {
    const b = (k / LEG_SEGMENTS) * g.legSweep
    const sh = Math.sin(b / 2)
    points.push({
      x: footX + legDir * (-2 * g.rx * sh * sh),
      y: yAt(g, Math.sin(b) * g.rx),
    })
  }
  return points
}

// An arch as chords from the foot nearer the canvas, stepped as the shader
// steps it: fine over the stretch the canvas shows, coarse over the rest, with
// a point at each end of its level stretch.
function archPoints(g: LinkFrame, left: number, right: number): LegPoint[] {
  const fromRight = g.screenW / 2 - left > g.half
  const footX = fromRight ? right : left
  const dir = fromRight ? -1 : 1
  const margin = g.strokePx
  const paramAt = (d: number) =>
    farDomeParam(linkArchInwardPx(d, g.half, g.rx), g.rx)
  const u0 = paramAt(fromRight ? footX - g.screenW - margin : -margin - footX)
  const u1 = Math.max(
    u0,
    paramAt(fromRight ? footX + margin : g.screenW + margin - footX),
  )
  const coarse = Array.from({ length: ARCH_COARSE + 1 }, (_, k) =>
    Math.sin(((k / ARCH_COARSE) * Math.PI) / 2),
  )
  const fine = Array.from(
    { length: LINK_CURVE_SEGMENTS + 1 },
    (_, k) => u0 + ((u1 - u0) * k) / LINK_CURVE_SEGMENTS,
  )
  const us = [
    ...coarse.filter(u => u < u0),
    ...fine,
    ...coarse.filter(u => u > u1),
  ]
  const pointAt = (u: number, passed: number) => ({
    x: footX + dir * (2 * g.rx * u * u + passed),
    y: yAt(g, 2 * g.ry * u * Math.sqrt(1 - u * u)),
  })
  const level = 2 * (g.half - g.rx)
  return [
    ...us.filter(u => u < Math.SQRT1_2).map(u => pointAt(u, 0)),
    pointAt(Math.SQRT1_2, 0),
    pointAt(Math.SQRT1_2, level),
    ...us.filter(u => u > Math.SQRT1_2).map(u => pointAt(u, level)),
  ]
}

function traceChords(ctx: PathSink, points: LegPoint[]) {
  ctx.moveTo(points[0]!.x, points[0]!.y)
  for (let k = 1; k < points.length; k++) {
    ctx.lineTo(points[k]!.x, points[k]!.y)
  }
}

interface PathSink {
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
  ): void
}

function tracePath(ctx: PathSink, g: LinkFrame) {
  const { baseY } = g
  if (g.kind === KIND_STEM) {
    ctx.moveTo(g.xPx, baseY)
    ctx.lineTo(g.xPx, yAt(g, g.stemPx))
    return
  }
  if (g.kind === KIND_LINE) {
    const x = lineStart(g)
    const y = yAt(g, g.ry)
    ctx.moveTo(x, y)
    ctx.lineTo(x + g.rx, y)
    return
  }
  const left = Math.min(g.xPx, g.x2Px)
  const right = Math.max(g.xPx, g.x2Px)
  if (g.kind === KIND_CIRCLE) {
    for (const [footX, legDir] of [
      [right, 1],
      [left, -1],
    ] as const) {
      traceChords(ctx, legPoints(g, footX, legDir))
    }
    return
  }
  if (linkIsArch(g.half, g.rx)) {
    traceChords(ctx, archPoints(g, left, right))
    return
  }
  const mid = (left + right) / 2
  if (g.reverse) {
    ctx.moveTo(mid + g.rx, baseY)
    ctx.ellipse(mid, baseY, g.rx, g.ry, 0, 0, Math.PI)
  } else {
    ctx.moveTo(mid - g.rx, baseY)
    ctx.ellipse(mid, baseY, g.rx, g.ry, 0, Math.PI, 2 * Math.PI)
  }
}

interface FootSegment {
  from: number
  to: number
  y: number
}

// The ticks, a half stroke inside the band so one on its edge draws whole.
function footSegments(g: LinkFrame): FootSegment[] {
  const y = yAt(g, g.strokePx / 2)
  const segments: FootSegment[] = []
  if (g.foot1Len > 0) {
    segments.push({ from: g.xPx, to: g.xPx + g.foot1Dir * g.foot1Len, y })
  }
  if (g.foot2Len > 0) {
    segments.push({ from: g.x2Px, to: g.x2Px + g.foot2Dir * g.foot2Len, y })
  }
  return segments
}

// The curve and its feet as an SVG path, traced by the painter's own
// `tracePath`. Every arc starts where the path already stands.
function svgPathOf(g: LinkFrame) {
  const parts: string[] = []
  const point = (x: number, y: number) => `${svgNumber(x)} ${svgNumber(y)}`
  tracePath(
    {
      moveTo: (x, y) => parts.push(`M${point(x, y)}`),
      lineTo: (x, y) => parts.push(`L${point(x, y)}`),
      ellipse: (cx, cy, rx, ry, _rotation, from, to) => {
        const large = Math.abs(to - from) > Math.PI ? 1 : 0
        const sweep = to > from ? 1 : 0
        const end = point(cx + rx * Math.cos(to), cy + ry * Math.sin(to))
        parts.push(
          `A${svgNumber(rx)} ${svgNumber(ry)} 0 ${large} ${sweep} ${end}`,
        )
      },
    },
    g,
  )
  for (const { from, to, y } of footSegments(g)) {
    parts.push(`M${point(from, y)}L${point(to, y)}`)
  }
  return parts.join('')
}

function footBox({ from, to, y }: FootSegment, half: number): InkRect {
  const left = Math.min(from, to)
  return {
    left: left - half,
    top: y - half,
    width: Math.abs(to - from) + 2 * half,
    height: 2 * half,
  }
}

function union(a: InkRect, b: InkRect): InkRect {
  const left = Math.min(a.left, b.left)
  const top = Math.min(a.top, b.top)
  return {
    left,
    top,
    width: Math.max(a.left + a.width, b.left + b.width) - left,
    height: Math.max(a.top + a.height, b.top + b.height) - top,
  }
}

function dashes(g: LinkFrame) {
  return g.kind === KIND_LINE || g.kind === KIND_STEM
}

// The box from the baseline to `rise` px off it, padded by `pad`.
function riseBox(
  g: LinkFrame,
  left: number,
  width: number,
  rise: number,
  pad: number,
): InkRect {
  const top = g.reverse ? g.baseY - pad : g.baseY - rise - pad
  return { left, top, width, height: rise + 2 * pad }
}

function inkBox(g: LinkFrame): InkRect | undefined {
  const curve = curveBox(g)
  const half = g.strokePx / 2
  return curve
    ? footSegments(g).reduce((box, f) => union(box, footBox(f, half)), curve)
    : undefined
}

function curveBox(g: LinkFrame): InkRect | undefined {
  if (g.kind === KIND_NONE) {
    return undefined
  }
  const half = g.strokePx / 2
  if (g.kind === KIND_STEM) {
    return riseBox(g, g.xPx - half, g.strokePx, g.stemPx, half)
  }
  if (g.kind === KIND_LINE) {
    return {
      left: lineStart(g) - half,
      top: yAt(g, g.ry) - half,
      width: g.rx + g.strokePx,
      height: g.strokePx,
    }
  }
  const left = Math.min(g.xPx, g.x2Px)
  const right = Math.max(g.xPx, g.x2Px)
  const rise = g.kind === KIND_CIRCLE ? g.legHeight : g.ry
  // Feet on one px paint nothing, both radii being 0 and the traced arc having
  // no length, yet this box is a stroke wide and tall and the hit inside it
  // answers distance 0. A floor on the span would change how every sub-pixel
  // mark inks, which wants before-and-after captures, so box and hit stay.
  return riseBox(g, left - half, right - left + g.strokePx, rise, half)
}

interface CurvePoint {
  x: number
  y: number
  dist: number
}

// The nearest point of the drawn curve to (px, py), in canvas px, and how far
// the cursor is from it. Measured with the curve rising above its baseline:
// under a reversed scale the cursor is reflected there and the answer back.
function nearestOnCurve(g: LinkFrame, px: number, py: number): CurvePoint {
  const flip = (y: number) => (g.reverse ? 2 * g.baseY - y : y)
  const rising = nearestRising(g, px, flip(py))
  let near = { ...rising, y: flip(rising.y) }
  for (const { from, to, y } of footSegments(g)) {
    const x = Math.min(Math.max(from, to), Math.max(Math.min(from, to), px))
    const dist = Math.hypot(px - x, py - y)
    if (dist < near.dist) {
      near = { x, y, dist }
    }
  }
  return near
}

function nearestRising(g: LinkFrame, px: number, py: number): CurvePoint {
  const { baseY } = g
  if (g.kind === KIND_STEM) {
    const y = Math.min(baseY, Math.max(baseY - g.stemPx, py))
    return { x: g.xPx, y, dist: Math.hypot(px - g.xPx, py - y) }
  }
  if (g.kind === KIND_LINE) {
    const start = lineStart(g)
    const x = Math.min(start + g.rx, Math.max(start, px))
    const y = baseY - g.ry
    return { x, y, dist: Math.hypot(px - x, py - y) }
  }
  const left = Math.min(g.xPx, g.x2Px)
  const right = Math.max(g.xPx, g.x2Px)
  if (g.kind === KIND_CIRCLE) {
    let best: CurvePoint | undefined
    for (const [footX, legDir] of [
      [right, 1],
      [left, -1],
    ] as const) {
      // The nearest point of the whole circle, then held to the leg the
      // painter drew: from the foot up to the band's reach. Both legs are the
      // one circle -- `footX - legDir * g.rx` is the pair's middle either way,
      // and `g.rx` is its half-width -- so the circle is the same distance
      // from a cursor whichever leg names it, and only the held point tells
      // the legs apart. Hold first, then compare.
      const cx = footX - legDir * g.rx
      const vx = px - cx
      const vy = py - baseY
      const len = Math.hypot(vx, vy) || 1
      let x = cx + (vx / len) * g.rx
      let y = baseY + (vy / len) * g.rx
      if (y >= baseY) {
        x = footX
        y = baseY
      } else if (y < baseY - g.legHeight) {
        const sh = Math.sin(g.legSweep / 2)
        x = footX + legDir * (-2 * g.rx * sh * sh)
        y = baseY - g.legHeight
      }
      const dist = Math.hypot(px - x, py - y)
      if (!best || dist < best.dist) {
        best = { x, y, dist }
      }
    }
    return best!
  }
  const mid = (left + right) / 2
  if (py > baseY) {
    const x = px < mid ? left : right
    return { x, y: baseY, dist: Math.hypot(px - x, py - baseY) }
  }
  // An arch's level stretch taken out is the ellipse its halves make. The point
  // nearest a cursor is on the cursor's side of the middle, or level with it.
  const inward = linkArchInwardPx(px - left, g.half, g.rx)
  const near = ellipseNearest(inward - g.rx, py - baseY, g.rx, g.ry)
  // The drawn half rises from the baseline. A cursor on the baseline is as
  // near the mirrored half, and the solve may name that one.
  return {
    x: px - inward + g.rx + near.x,
    y: baseY - Math.abs(near.y),
    dist: near.dist,
  }
}

export const linkMark: MarkShape<LinkChannels, LinkParams> = {
  id: 'link',
  spansView: true,
  pass: {
    ...slangPass({ id: 'link', mod: shader }),
    pack: c =>
      shader.packInstances(
        {
          x: c.x,
          x2: c.x2,
          x2Region: c.x2Region,
          y: c.y ?? (c.count === 0 ? NO_VALUES : new Float32Array(c.count)),
          size: sizeLane(c),
          color: colorBits(c, c.count),
          row: rowLane(c.row, c.count),
          feet: c.feet ?? (c.count === 0 ? NO_FEET : new Uint8Array(c.count)),
        },
        c.count,
      ),
  },

  writeUniforms(scratch, _clip, block, frame, params) {
    shader.writeUniforms(scratch, {
      canvasHeight: frame.canvasHeight,
      devicePixelRatio: getDpr(),
      rowHeight: bandHeightPx(params, frame.canvasHeight),
      rowOffsetPx: params.rowOffsetPx ?? 0,
      reverse: params.reverse ? 1 : 0,
      stemPx: params.stemPx ?? LINK_STEM_PX,
      dashPx: params.strokeDash?.[0] ?? 0,
      gapPx: params.strokeDash?.[1] ?? 0,
      footPx: params.footPx ?? LINK_FOOT_PX,
      curveSegments: curveSegments(params),
      insetPx: params.insetPx ?? 0,
      domainMin: params.domain[0],
      domainMax: params.domain[1],
      ...valueScaleUniforms(params),
      ...rampUniforms(params.colorScale),
      valued: params.valued ? 1 : 0,
      linkShape: linkShapeCode(params.linkShape),
      ...linkSizeUniforms(params),
      canvasWidth: frame.canvasWidth,
      regionCount: fillTable(params.regions),
      zero: 0,
      ownEntry: tableEntry(params.regions[block.displayedRegionIndex]),
      ownSpan: writeSpan(
        OWN_SPAN,
        0,
        params.regions[block.displayedRegionIndex],
      ),
      regionTable: TABLE,
      regionSpan: SPANS,
      rowTableKeys: rowTableKeys(params),
    })
  },

  textures: rowTableTextures,

  paintsBlock: paintsOwnRegion,

  verticesPerInstance(_frame, params) {
    return (curveSegments(params) + 1) * 2 + FOOT_STRIP_VERTS
  },

  paintBlock(ctx, channels, block, frame, params) {
    const { count } = channels
    if (count === 0) {
      return
    }
    const color = paintColors(channels, count, params.colorScale)
    const g = linkFrame(block, frame, params)
    const dash = params.strokeDash ? [...params.strokeDash] : []
    ctx.lineCap = 'butt'
    for (let i = 0; i < count; i++) {
      if (!reachesX(channels, g, i, 0, frame.canvasWidth)) {
        continue
      }
      placeLink(channels, g, i)
      if (g.kind === KIND_NONE) {
        continue
      }
      const css = abgrToCssRgba(rowColor(color[i]!, channels.row, i, g.table))
      ctx.lineWidth = g.strokePx
      ctx.strokeStyle = css
      ctx.setLineDash(dashes(g) ? dash : [])
      ctx.beginPath()
      tracePath(ctx, g)
      ctx.stroke()
      if (g.kind === KIND_STEM) {
        const start = g.reverse ? 0 : Math.PI
        ctx.fillStyle = css
        ctx.beginPath()
        ctx.arc(g.xPx, yAt(g, g.stemPx), g.strokePx / 2, start, start + Math.PI)
        ctx.fill()
      }
      const feet = footSegments(g)
      if (feet.length > 0) {
        ctx.setLineDash([])
        ctx.beginPath()
        for (const { from, to, y } of feet) {
          ctx.moveTo(from, y)
          ctx.lineTo(to, y)
        }
        ctx.stroke()
      }
    }
    ctx.setLineDash([])
  },

  // The box the stroke lies in, the curve's extent padded by half the stroke,
  // which the sweep holds the painting to; a highlight strokes the curve
  // itself. The hit test below is the curve's own.
  ink(channels, block, frame, params, i) {
    const g = linkFrame(block, frame, params)
    placeLink(channels, g, i)
    const box = inkBox(g)
    return (
      box && {
        ...box,
        stroke: {
          d: svgPathOf(g),
          widthPx: g.strokePx,
          originX: 0,
          originY: 0,
        },
      }
    )
  },

  hitNearest(channels, block, frame, params, xPx, yPx, candidates, maxDistSq) {
    const g = linkFrame(block, frame, params)
    const reach = Math.sqrt(maxDistSq)
    return nearestInk(candidates, maxDistSq, i => {
      if (!reachesX(channels, g, i, xPx - reach, xPx + reach)) {
        return undefined
      }
      placeLink(channels, g, i)
      const box = inkBox(g)
      if (!box || !reachesBox(box, xPx, yPx, reach)) {
        return undefined
      }
      const near = nearestOnCurve(g, xPx, yPx)
      return inkOnStroke(xPx, yPx, near.x, near.y, near.dist, g.strokePx)
    })
  },
}

export { LINK_ELSEWHERE, LINK_NO_REGION }

export { regionPx }
export type { LinkRegion }
