import {
  covBarHeightPx,
  covBottomOffsetPx,
  covEffectiveHeightPx,
  covSegBottomPx,
  covSegTopPx,
  normalizeDepthScalar,
} from '../../../packages/alignments-core/src/coverageBandLayout.generated.ts'
import {
  interbaseBarLeftPx,
  interbaseCutSegment,
  interbaseEdgePx,
  interbaseFullScalePx,
} from '../../../packages/alignments-core/src/interbaseEdge.generated.ts'
import {
  expandToMinWidthLeftPx,
  expandToMinWidthRightPx,
} from '../../../packages/alignments-core/src/spanMinWidth.generated.ts'
import { CLIP_STRIP_PX } from '../../../packages/render-core/src/shaders/clipStrip.generated.ts'
import * as coverageBar from '../../../packages/render-core/src/shaders/coverageBar.generated.ts'
import * as coverageInterbase from '../../../packages/render-core/src/shaders/coverageInterbase.generated.ts'
import { extendToMinWidthPx } from '../../../packages/render-core/src/shaders/hpmath.js.generated.ts'
import { hairlinePx } from '../../../plugins/alignments/src/shaders/slang/alignmentsUniforms.js.generated.ts'
import * as clip from '../../../plugins/alignments/src/shaders/slang/clip.generated.ts'
import * as gap from '../../../plugins/alignments/src/shaders/slang/gap.generated.ts'
import { intronAlpha } from '../../../plugins/alignments/src/shaders/slang/gap.js.generated.ts'
import * as insertion from '../../../plugins/alignments/src/shaders/slang/insertion.generated.ts'
import * as mismatch from '../../../plugins/alignments/src/shaders/slang/mismatch.generated.ts'
import * as read from '../../../plugins/alignments/src/shaders/slang/read.generated.ts'
import { CHEVRON_PX } from '../../../plugins/alignments/src/shaders/slang/readChevron.generated.ts'
import { chevronContains } from '../../../plugins/alignments/src/shaders/slang/readChevron.js.generated.ts'
import {
  CLEAR,
  abgr,
  box,
  boxShape,
  defineFixture,
  paintOver,
  rgba,
} from '../fixture.ts'

import type { Shape } from '../fixture.ts'

const SHADERS = 'plugins/alignments/src/shaders/slang'
const START = 20003

type Rgb = readonly [number, number, number]
type Vec4 = [number, number, number, number]

const BASE: Record<string, Rgb> = {
  A: [0, 200, 0],
  C: [0, 0, 255],
  G: [255, 165, 0],
  T: [255, 0, 0],
}
const FWD: Rgb = [236, 139, 139]
const REV: Rgb = [143, 143, 216]
const COVERAGE: Rgb = [190, 190, 190]
const INSERTION: Rgb = [128, 0, 128]
const SOFTCLIP: Rgb = [0, 0, 255]
const HARDCLIP: Rgb = [255, 0, 0]
const CLIP_STRIP_RGB: Rgb = [0xc6, 0x28, 0x28]

const vec4 = ([r, g, b]: Rgb): Vec4 => [r / 255, g / 255, b / 255, 1]
const slots = <T>(n: number, at: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => at(i))

export function pileupUniforms(
  width: number,
  height: number,
  bpPerPx: number,
  featHeight: number,
  featSpacing: number,
  dpr: number,
) {
  const zero4: Vec4 = [0, 0, 0, 0]
  return {
    bpHi: START,
    bpLo: 0,
    bpLen: width * bpPerPx,
    hpZero: 0,
    canvasW: width,
    canvasH: height,
    rangeY0: 0,
    covOffset: 0,
    featHeight,
    featSpacing,
    chainMode: 0,
    showStroke: 1,
    qualityOpacityZero: 0,
    qualityOpacitySlope: 0,
    qualityOpacityMin: 1,
    qualityOpacityMax: 1,
    reversed: 0,
    colorBaseA: abgr(BASE.A!),
    colorBaseC: abgr(BASE.C!),
    colorBaseG: abgr(BASE.G!),
    colorBaseT: abgr(BASE.T!),
    colorBaseN: abgr([128, 128, 128]),
    colorInsertion: 0,
    colorDeletion: 0,
    colorSkip: 0,
    colorSoftclip: 0,
    colorHardclip: 0,
    colorConnectingLine: 0,
    colorOverlapTint: 0,
    colorOverlap: 0,
    colorMateOverlap: 0,
    connectorColorShift: 0,
    linkedReadColor: slots(
      read.UNIFORM_SLOT_ARRAYS.linkedReadColor.length,
      () => zero4,
    ) as read.Uniforms['linkedReadColor'],
    readCategoryColor: slots(
      read.UNIFORM_SLOT_ARRAYS.readCategoryColor.length,
      i =>
        i === read.RC_FWD_STRAND
          ? vec4(FWD)
          : i === read.RC_REV_STRAND
            ? vec4(REV)
            : zero4,
    ) as read.Uniforms['readCategoryColor'],
    pxPerBp: 1 / bpPerPx,
    devicePixelRatio: dpr,
  }
}

// --- coverage bars ---

const COV_W = 200
const COV_H = 60
const COV_BP_PER_PX = 3.7
const COV_INSET = 5
const BIN_BP = 10
const covPx = (b: number) => (b - START) / COV_BP_PER_PX
const bins = Array.from({ length: 73 }, (_, i) => ({
  position: START + 1 + i * BIN_BP,
  depth: 20 + ((i * 37) % 71) + 0.37 * i,
}))

function coverageBarShape(position: number, depth: number): Shape {
  const x1 = covPx(position)
  const x2 = covPx(position + BIN_BP)
  const left = expandToMinWidthLeftPx(x1, x2, 1)
  const right = expandToMinWidthRightPx(x1, x2, 1)
  const baseline = covBottomOffsetPx(COV_H, COV_INSET)
  const barPx = covBarHeightPx(
    normalizeDepthScalar(depth, 0, 100, 0, 1),
    covEffectiveHeightPx(COV_H, COV_INSET),
  )
  const bottom = covSegBottomPx(baseline, 0, barPx)
  const top = covSegTopPx(baseline, 0, 1, barPx)
  return {
    inside: box(left, top, right, bottom),
    color: rgba(COVERAGE),
    bounds: [left, top, right, bottom],
  }
}

function coverageBandUniforms(interbaseHeight: number) {
  return {
    bpHi: START,
    bpLo: 0,
    bpLen: COV_W * COV_BP_PER_PX,
    hpZero: 0,
    canvasW: COV_W,
    canvasH: COV_H,
    covHeight: COV_H,
    covYOffset: COV_INSET,
    covTop: 0,
    regionMaxDepth: 100,
    depthDomainMax: 100,
    depthDomainMin: 0,
    coverageSymlogConstant: 1,
    binSize: BIN_BP,
    interbaseHeight,
    snpMinFreq: 0,
    reversed: 0,
    coverageScaleType: 0,
    colorCoverage: abgr(COVERAGE),
    colorBaseA: 0,
    colorBaseC: 0,
    colorBaseG: 0,
    colorBaseT: 0,
    colorBaseN: 0,
    colorInsertionIndicator: abgr(INSERTION),
    colorSoftclipIndicator: abgr(SOFTCLIP),
    colorHardclipIndicator: abgr(HARDCLIP),
  }
}

const coverageBarFixture = defineFixture({
  name: 'alignments-coverage-bar',
  slang: 'packages/render-core/src/shaders/coverageBar.slang',
  about: `abutting ${BIN_BP} bp coverage bins, ${(BIN_BP / COV_BP_PER_PX).toFixed(2)} px wide at fractional edges, varied depths`,
  mod: coverageBar,
  width: COV_W,
  height: COV_H,
  count: bins.length,
  instances: {
    position: bins.map(b => b.position),
    relDepth: bins.map(b => b.depth / 100),
  },
  uniforms: () => coverageBandUniforms(0),
  reference: paintOver(bins.map(b => coverageBarShape(b.position, b.depth))),
})

// --- interbase bars ---

const INTERBASE_DOMAIN_MAX = 100
const INTERBASE_MAX_COUNT = 400
const interbaseFullScale = interbaseFullScalePx(
  covEffectiveHeightPx(COV_H, COV_INSET),
)
const interbaseHeight =
  interbaseFullScale * (INTERBASE_MAX_COUNT / INTERBASE_DOMAIN_MAX)
const CLIP_KIND_COLOR = [INSERTION, INSERTION, SOFTCLIP, HARDCLIP] as const

// [bp, events of each kind in stack order]: under the axis, on it, one segment
// over it, and a stack whose second segment starts past it
const STACKS = [
  [START + 40, [30, 20, 10]],
  [START + 180, [100]],
  [START + 320, [10, 250]],
  [START + 460, [0, 120, 90]],
  [START + 600, [60, 0, 240]],
] as const

const interbaseSegments = STACKS.flatMap(([position, counts]) => {
  let events = 0
  return counts.flatMap((count, kind) => {
    const yOffset = events / INTERBASE_MAX_COUNT
    events += count
    return count === 0
      ? []
      : [
          {
            position,
            yOffset,
            segHeight: count / INTERBASE_MAX_COUNT,
            colorType: kind + 1,
          },
        ]
  })
})

function interbaseShapes(seg: (typeof interbaseSegments)[number]) {
  const left = interbaseBarLeftPx(covPx(seg.position))
  const end = seg.yOffset + seg.segHeight
  const top = interbaseEdgePx(seg.yOffset, interbaseHeight, interbaseFullScale)
  const bottom = interbaseEdgePx(end, interbaseHeight, interbaseFullScale)
  return [
    boxShape(
      left,
      top,
      left + 1,
      bottom,
      rgba(CLIP_KIND_COLOR[seg.colorType]!),
    ),
    ...(interbaseCutSegment(
      seg.yOffset,
      end,
      interbaseHeight,
      interbaseFullScale,
    ) === 1
      ? [
          boxShape(
            left,
            bottom - CLIP_STRIP_PX,
            left + 1,
            bottom,
            rgba(CLIP_STRIP_RGB),
          ),
        ]
      : []),
  ]
}

const coverageInterbaseFixture = defineFixture({
  name: 'alignments-coverage-interbase',
  slang: 'packages/render-core/src/shaders/coverageInterbase.slang',
  about:
    'interbase stacks under, on and over the depth axis, the cut ones ending on the half-band in a clip strip',
  mod: coverageInterbase,
  width: COV_W,
  height: COV_H,
  // a 1 px bar is a whole number of device px at these two, and half-covers a
  // column at 1.5, which one sample cannot draw
  dprs: [1, 2],
  count: interbaseSegments.length,
  instances: {
    position: interbaseSegments.map(s => s.position),
    yOffset: interbaseSegments.map(s => s.yOffset),
    segHeight: interbaseSegments.map(s => s.segHeight),
    colorType: interbaseSegments.map(s => s.colorType),
  },
  uniforms: () => coverageBandUniforms(interbaseHeight),
  reference: paintOver(interbaseSegments.flatMap(interbaseShapes)),
  budget: { max: 0.02 },
})

// --- reads ---

const READ_W = 200
const READ_H = 36
const READ_BP_PER_PX = 0.37
const FEAT_H = 7
const FEAT_SPACING = 1
const readBp = (px: number) => Math.round(START + px * READ_BP_PER_PX)
const readPx = (b: number) => (b - START) / READ_BP_PER_PX

// [left px, right px, row, strand]: fractional ends, a sub-pixel read, both caps
const READS = [
  [3.3, 60.6, 0, 1],
  [80.2, 150.9, 0, -1],
  [12.7, 13.2, 1, 1],
  [30.4, 120.1, 1, 1],
  [140.6, 190.3, 1, -1],
  [20.1, 95.5, 2, -1],
  [110.8, 170.4, 2, 1],
  [5.5, 185.2, 3, 1],
] as const

// read.slang's distance from a point to one slanted edge of the cap; the
// generated twin keeps it private behind `chevronContains`.
function chevronEdgeDistPx(dx: number, dy: number, featHeight: number) {
  const halfH = featHeight * 0.5
  return (
    (CHEVRON_PX * halfH - halfH * dx - CHEVRON_PX * dy) /
    Math.hypot(halfH, CHEVRON_PX)
  )
}

function placeRead([l, r, row, strand]: (typeof READS)[number]) {
  const x1 = readPx(readBp(l))
  const x2 = extendToMinWidthPx(x1, readPx(readBp(r)), 1)
  const top = row * (FEAT_H + FEAT_SPACING)
  const rgb = strand > 0 ? FWD : REV
  return {
    x1,
    x2,
    top,
    bottom: top + FEAT_H,
    mid: top + FEAT_H / 2,
    strand,
    outlined: x2 - x1 > read.READ_OUTLINE_MIN_WIDTH_PX,
    fill: rgba(rgb),
    shade: rgba([
      rgb[0] * read.READ_OUTLINE_SHADE,
      rgb[1] * read.READ_OUTLINE_SHADE,
      rgb[2] * read.READ_OUTLINE_SHADE,
    ]),
  }
}

const placedReads = READS.map(placeRead)

// Distance in px to the read's edge that carries its outline, or undefined
// off the read. The body hands the side the cap joins to the cap.
function readEdgeDistPx(p: ReturnType<typeof placeRead>, x: number, y: number) {
  const capDx = p.strand > 0 ? x - p.x2 : p.x1 - x
  return box(p.x1, p.top, p.x2, p.bottom)(x, y)
    ? Math.min(
        p.strand < 0 ? Infinity : x - p.x1,
        p.strand > 0 ? Infinity : p.x2 - x,
        y - p.top,
        p.bottom - y,
      )
    : chevronContains(capDx, y - p.mid, FEAT_H)
      ? Math.min(
          chevronEdgeDistPx(capDx, y - p.mid, FEAT_H),
          chevronEdgeDistPx(capDx, p.mid - y, FEAT_H),
        )
      : undefined
}

// Reads never overlap here, so the last one a point falls on is its color.
function readColorAt(x: number, y: number) {
  let out = CLEAR
  for (const p of placedReads) {
    const edge = readEdgeDistPx(p, x, y)
    if (edge !== undefined) {
      out = p.outlined && edge < read.READ_OUTLINE_PX ? p.shade : p.fill
    }
  }
  return out
}

const readFixture = defineFixture({
  name: 'alignments-read',
  slang: `${SHADERS}/read.slang`,
  about: `pileup reads ${FEAT_H} px tall with chevron caps and the 1 px inner outline, fractional ends at ${(1 / READ_BP_PER_PX).toFixed(2)} px/bp`,
  mod: read,
  width: READ_W,
  height: READ_H,
  count: READS.length,
  instances: {
    startOff: READS.map(r => readBp(r[0])),
    endOff: READS.map(r => readBp(r[1])),
    insertSize: READS.map(() => 0),
    fillColor: READS.map(() => 0),
    packedFields: READS.map(
      r =>
        (r[2] << read.READ_PACK_ROW_SHIFT) |
        ((r[3] > 0 ? read.RC_FWD_STRAND : read.RC_REV_STRAND) <<
          read.READ_PACK_CATEGORY_SHIFT) |
        ((r[3] + 1) << read.READ_PACK_STRAND_SHIFT) |
        (3 << read.READ_PACK_EDGE_SHIFT),
    ),
  },
  uniforms: (dpr: number) =>
    pileupUniforms(READ_W, READ_H, READ_BP_PER_PX, FEAT_H, FEAT_SPACING, dpr),
  reference: readColorAt,
})

// --- mismatches ---

// Rows a whole number of device px tall and apart at every ratio below
const MM_DPRS = [1, 1.25, 1.5, 2]
// Device px per column of the grid per-base cells snap to
const cellColumnPx = (dpr: number) => Math.max(1, Math.floor(dpr))
const MM_FEAT_H = 8
const MM_SPACING = 4
const MM_W = 160
const MM_H = 36
const LETTERS = ['A', 'C', 'G', 'T'] as const

function mismatchFixture(name: string, bpPerPx: number, about: string) {
  const mmPx = (b: number) => (b - START) / bpPerPx
  const span = MM_W * bpPerPx
  const cells = Array.from({ length: 3 }, (_, row) =>
    Array.from({ length: 24 }, (_, i) => ({
      position: START + Math.floor(((i + 0.37 * row) * span) / 24),
      row,
      letter: LETTERS[(i * 7 + row * 3) % 4]!,
    })),
  ).flat()
  const paintAt = new Map(
    MM_DPRS.map(dpr => {
      const h = cellColumnPx(dpr) / dpr
      const minColumns = Math.round(hairlinePx(dpr) / h)
      const column = (b: number) => Math.round(mmPx(b) / h)
      return [
        dpr,
        paintOver(
          cells.map(c => {
            const left = column(c.position)
            const right = Math.max(left + minColumns, column(c.position + 1))
            const top = c.row * (MM_FEAT_H + MM_SPACING)
            return boxShape(
              left * h,
              top,
              right * h,
              top + MM_FEAT_H,
              rgba(BASE[c.letter]!),
            )
          }),
        ),
      ]
    }),
  )
  return defineFixture({
    name,
    slang: `${SHADERS}/mismatch.slang`,
    about,
    mod: mismatch,
    width: MM_W,
    height: MM_H,
    dprs: MM_DPRS,
    count: cells.length,
    instances: {
      position: cells.map(c => c.position),
      rowFrequencyQual: cells.map(
        c =>
          c.row |
          (255 << mismatch.FREQUENCY_SHIFT) |
          (mismatch.QUAL_UNAVAILABLE << mismatch.QUAL_SHIFT),
      ),
      base: cells.map(c => c.letter.charCodeAt(0)),
    },
    uniforms: (dpr: number) =>
      pileupUniforms(MM_W, MM_H, bpPerPx, MM_FEAT_H, MM_SPACING, dpr),
    reference: (x, y, dpr) => paintAt.get(dpr)!(x, y),
    budget: { max: 0.02 },
  })
}

const WALL_BP_PER_PX = 0.9
const WALL_BASES = Math.ceil(MM_W * WALL_BP_PER_PX)

// A base owns the pixels from its own column up to the next base's, so each
// shows between 1 px/bp and a hairline, where the floor overlaps its neighbor.
const baseWallFixture = defineFixture({
  name: 'alignments-base-wall',
  slang: `${SHADERS}/mismatch.slang`,
  about: 'every base of a read painted at 1.11 px/bp, none hidden by the next',
  mod: mismatch,
  width: MM_W,
  height: MM_FEAT_H,
  dprs: [1, 1.25, 1.5, 1.75, 2],
  count: WALL_BASES,
  instances: {
    position: slots(WALL_BASES, i => START + i),
    rowFrequencyQual: slots(
      WALL_BASES,
      () =>
        ((255 << mismatch.FREQUENCY_SHIFT) |
          (mismatch.QUAL_UNAVAILABLE << mismatch.QUAL_SHIFT)) >>>
        0,
    ),
    base: slots(WALL_BASES, i => LETTERS[i % 4]!.charCodeAt(0)),
  },
  uniforms: (dpr: number) =>
    pileupUniforms(MM_W, MM_FEAT_H, WALL_BP_PER_PX, MM_FEAT_H, 0, dpr),
  reference: (x, _y, dpr) => {
    const column = Math.floor((x * dpr) / cellColumnPx(dpr))
    const owner = slots(WALL_BASES, i => i).findLast(
      i =>
        Math.round(((i / WALL_BP_PER_PX) * dpr) / cellColumnPx(dpr)) <= column,
    )!
    return rgba(BASE[LETTERS[owner % 4]!]!)
  },
  budget: { max: 0.02 },
})

// --- hairlines ---

// A hairline's width in device px, the same wherever it lands
const hairlineDevicePx = (dpr: number) => Math.max(1, Math.round(dpr))

const BAR_BP_PER_PX = 1.37
const BARS = Array.from({ length: 36 }, (_, i) => START + 5 + i * 6)

// One bar per boundary, which one sample inks as the hairline's own number of
// columns, from the first whose center it covers.
function barFixture<U, I>(
  name: string,
  about: string,
  f: Pick<
    Parameters<typeof defineFixture<U, I>>[0],
    'slang' | 'mod' | 'instances' | 'uniforms'
  >,
) {
  return defineFixture<U, I>({
    ...f,
    name,
    about,
    width: MM_W,
    height: MM_FEAT_H,
    dprs: [1, 1.1, 1.25, 1.5, 1.75, 2],
    count: BARS.length,
    reference: (x, _y, dpr) => {
      const width = hairlineDevicePx(dpr)
      return BARS.some(b => {
        const first = Math.ceil(
          ((b - START) / BAR_BP_PER_PX) * dpr - width / 2 - 0.5,
        )
        return x * dpr >= first && x * dpr < first + width
      })
        ? rgba(SOFTCLIP)
        : CLEAR
    },
    budget: { max: 0.02 },
  })
}

const barUniforms = (dpr: number) => ({
  ...pileupUniforms(MM_W, MM_FEAT_H, BAR_BP_PER_PX, MM_FEAT_H, 0, dpr),
  colorSoftclip: abgr(SOFTCLIP),
  colorInsertion: abgr(SOFTCLIP),
})

const clipFixture = barFixture(
  'alignments-clip',
  'softclip bars at fractional x, each as many device px wide as the next',
  {
    slang: `${SHADERS}/clip.slang`,
    mod: clip,
    instances: {
      position: BARS,
      y: BARS.map(() => 0),
      frequency: BARS.map(() => 1),
      kind: BARS.map(() => 0),
    },
    uniforms: barUniforms,
  },
)

const insertionFixture = barFixture(
  'alignments-insertion',
  'small insertion bars at fractional x, each as many device px wide as the next',
  {
    slang: `${SHADERS}/insertion.slang`,
    mod: insertion,
    instances: {
      position: BARS,
      y: BARS.map(() => 0),
      length: BARS.map(() => 9),
      frequency: BARS.map(() => 1),
    },
    uniforms: barUniforms,
  },
)

// Rows as fit mode squeezes them, so a row's center falls anywhere in a pixel
const INTRON_FEAT_H = 4.3
const INTRON_PITCH = 5.3
const INTRON_ROWS = 9
const INTRON: Rgb = [90, 90, 90]

const intronFixture = defineFixture({
  name: 'alignments-intron',
  slang: `${SHADERS}/gap.slang`,
  about:
    'an intron line on each fractional row, each as many device px tall as the next',
  mod: gap,
  width: 40,
  height: 60,
  dprs: [1, 1.1, 1.25, 1.5, 1.75, 2],
  count: INTRON_ROWS,
  instances: {
    startOff: slots(INTRON_ROWS, () => START - 100),
    endOff: slots(INTRON_ROWS, () => START + 200),
    rowAndType: slots(
      INTRON_ROWS,
      row => row | (gap.GAP_SKIP << gap.GAP_ROW_BITS),
    ),
    frequency: slots(INTRON_ROWS, () => 0),
  },
  uniforms: (dpr: number) => ({
    ...pileupUniforms(
      40,
      60,
      1,
      INTRON_FEAT_H,
      INTRON_PITCH - INTRON_FEAT_H,
      dpr,
    ),
    colorSkip: abgr(INTRON),
  }),
  reference: (_x, y, dpr) => {
    const height = hairlineDevicePx(dpr)
    return slots(INTRON_ROWS, row => {
      const center = (row * INTRON_PITCH + INTRON_FEAT_H / 2) * dpr
      return Math.floor(center / height) * height
    }).some(top => y * dpr >= top && y * dpr < top + height)
      ? rgba(INTRON, intronAlpha(INTRON_FEAT_H))
      : CLEAR
  },
  budget: { max: 0.02 },
})

export default [
  coverageBarFixture,
  coverageInterbaseFixture,
  readFixture,
  mismatchFixture(
    'alignments-mismatch',
    0.37,
    'opaque 1 bp mismatch cells, edges on whole device px, 2.70 px/bp',
  ),
  mismatchFixture(
    'alignments-mismatch-subpixel',
    1.6,
    'opaque 1 bp mismatch cells under a pixel wide (0.62 px/bp), floored to a hairline',
  ),
  baseWallFixture,
  clipFixture,
  insertionFixture,
  intronFixture,
]
