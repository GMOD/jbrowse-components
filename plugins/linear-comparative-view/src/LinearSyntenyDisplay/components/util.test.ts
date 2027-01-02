import {
  CIGAR_D,
  CIGAR_EQ,
  CIGAR_I,
  CIGAR_M,
  CIGAR_X,
} from '@jbrowse/cigar-utils'

import { buildSyntenyGeometry } from '../../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import {
  KIND_BASE,
  KIND_BASE_TILE,
} from '../../LinearSyntenyRPC/syntenyKinds.ts'
import { viewportWindow } from '../../LinearSyntenyRPC/testUtils.ts'
import { getFeatureAtIndex } from '../model.ts'
import { packSyntenyFeatureData } from '../testUtils.ts'
import {
  getCigarOpAtInstance,
  getCigarOpsAt,
  getStretchSides,
  getTooltipLines,
  sharedByOf,
} from './util.ts'

import type { FeatPos } from '../model.ts'

const packed = (len: number, op: number) => (len << 4) | op

// One feature whose CIGAR is M100 D50 M100 I30 M100. Deletions advance the top
// axis (loc1) only, insertions the bottom axis (loc2) only — bpPerPx=1 so both
// indels clear the MIN_INDEL_PX gate and emit as their own quads on top of the
// KIND_BASE block.
function buildIndelGeometry() {
  const refSpan = 100 + 50 + 100 + 100 // M + D + M + M
  const querySpan = 100 + 100 + 30 + 100 // M + M + I + M
  return buildSyntenyGeometry({
    p11_cumBp: new Float64Array([0]),
    p12_cumBp: new Float64Array([refSpan]),
    p21_cumBp: new Float64Array([0]),
    p22_cumBp: new Float64Array([querySpan]),
    queryGridAnchors: new Float64Array([0]),
    strands: new Int8Array([1]),
    parsedCigars: [
      [
        packed(100, CIGAR_M),
        packed(50, CIGAR_D),
        packed(100, CIGAR_M),
        packed(30, CIGAR_I),
        packed(100, CIGAR_M),
      ],
    ],
    cigarMode: 'full',
    bpPerPx0: 1,
    bpPerPx1: 1,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: 1000,
    window0: viewportWindow({ viewOff: 0, viewWidth: 1000, bpPerPx: 1 }),
    window1: viewportWindow({ viewOff: 0, viewWidth: 1000, bpPerPx: 1 }),
  })
}

test('getCigarOpAtInstance resolves D length from loc1 axis, I from loc2', () => {
  const g = buildIndelGeometry()
  const ops = Array.from({ length: g.instanceCount }, (_, i) =>
    getCigarOpAtInstance(g, i),
  )
  expect(ops).toContainEqual({ op: 'D', length: 50 })
  expect(ops).toContainEqual({ op: 'I', length: 30 })
})

test('getCigarOpAtInstance returns undefined for the base block', () => {
  const g = buildIndelGeometry()
  const baseIdx = [...g.kinds].indexOf(KIND_BASE)
  expect(baseIdx).toBeGreaterThanOrEqual(0)
  expect(getCigarOpAtInstance(g, baseIdx)).toBeUndefined()
})

test('getTooltipLines appends the CIGAR operator line only when given one', () => {
  const feat: FeatPos = {
    id: 'f1',
    lodTier: 'fine',
    strand: 1,
    name: '',
    refName: 'chr1',
    start: 100,
    end: 200,
    assemblyName: 'hg38',
    mate: {
      start: 300,
      end: 380,
      refName: 'chr2',
      assemblyName: 'mm10',
      name: '',
    },
    attributes: {},
  }
  expect(getTooltipLines({ feat })).not.toContain('CIGAR operator: 50D')
  expect(
    getTooltipLines({ feat, cigarOps: [{ op: 'D', length: 50 }] }),
  ).toContain('CIGAR operator: 50D')
})

// Lines, not one `<br/>`-joined string: a refName and a feature name both come
// out of an alignment file, and the renderer puts these on screen as text nodes
// with no sanitizer on the path.
test('getTooltipLines emits no markup, and drops the lines it has no value for', () => {
  const feat: FeatPos = {
    id: 'f1',
    lodTier: 'fine',
    strand: -1,
    name: '',
    refName: '<img src=x onerror=alert(1)>',
    start: 100,
    end: 200,
    assemblyName: 'hg38',
    mate: {
      start: 300,
      end: 380,
      refName: 'chr2',
      assemblyName: 'mm10',
      name: '',
    },
    attributes: {},
  }
  const lines = getTooltipLines({ feat })
  expect(lines.some(l => l.includes('<br'))).toBe(false)
  // the hostile refName rides through verbatim, as text
  expect(lines[0]).toContain('<img src=x onerror=alert(1)>')
  // no identity on this feature, so no line is emitted for it
  expect(lines.some(l => l.startsWith('Identity:'))).toBe(false)
  expect(lines).toContain('Inverted')
})

// It listed identity and nothing else, while the fetch carried mapping quality,
// dN/dS and every column an MCScan table declares — all of which the dotplot
// tooltip showed for the same track.
test('getTooltipLines lists every numeric channel the feature carries', () => {
  const feat: FeatPos = {
    id: 'f1',
    lodTier: 'fine',
    strand: 1,
    name: 'gene1',
    refName: 'chr1',
    start: 100,
    end: 200,
    assemblyName: 'hg38',
    mate: {
      start: 300,
      end: 380,
      refName: 'chr2',
      assemblyName: 'mm10',
      name: '',
    },
    attributes: { identity: 0.987, mappingQual: 60, ka_ks: 1.5 },
  }
  const lines = getTooltipLines({ feat })
  expect(lines).toContain('Identity: 98.7%')
  expect(lines).toContain('Mapping quality: 60')
  expect(lines).toContain('ka_ks: 1.5')
})

// one block reads the same here as in the linear view's synteny hover: each
// side's assembly, gene and span, with no arrow between two genes that have no
// direction
test('getTooltipLines names each side of an ortholog pair on its own line', () => {
  const feat: FeatPos = {
    id: 'f1',
    lodTier: 'fine',
    strand: -1,
    name: 'FGFR2',
    refName: 'chr10',
    start: 121_478_000,
    end: 121_598_000,
    assemblyName: 'hg38',
    mate: {
      start: 129_764_000,
      end: 129_868_000,
      refName: 'chr7',
      assemblyName: 'mm39',
      name: 'Fgfr2',
    },
    attributes: { syntenicDepth: 2 },
  }
  expect(getTooltipLines({ feat })).toEqual([
    'hg38 FGFR2 chr10:121.48-121.60 Mbp (120Kbp)',
    'mm39 Fgfr2 chr7:129.76-129.87 Mbp (104Kbp)',
    'Inverted',
    'Shared by 2 genes',
  ])
})

// FGFR2 pairs with three mouse genes, one of them held on the other side of its
// link, and the human paralog FGFR2B with one of the three: the hover over any
// FGFR2 link names FGFR2's three partners, the side its depth was counted on,
// in genome order rather than the order the links were fetched in
test('a shared gene names every partner the loaded links hold, from either side', () => {
  const human = { assembly: 'hg38', mateAssembly: 'mm39' }
  const data = packSyntenyFeatureData([
    {
      ...human,
      start: 0,
      end: 10,
      name: 'FGFR2',
      mateName: 'Fgfr2b',
      mateStart: 40,
      mateEnd: 45,
    },
    {
      ...human,
      start: 0,
      end: 10,
      name: 'FGFR2',
      mateName: 'Fgfr2',
      mateStart: 10,
      mateEnd: 15,
    },
    {
      assembly: 'mm39',
      mateAssembly: 'hg38',
      start: 50,
      end: 60,
      name: 'Fgfr2c',
      mateName: 'FGFR2',
    },
    {
      ...human,
      start: 20,
      end: 30,
      name: 'FGFR2B',
      mateName: 'Fgfr2',
      mateStart: 10,
      mateEnd: 15,
    },
  ])
  expect(sharedByOf(data, getFeatureAtIndex(data, 0))).toEqual([
    'Fgfr2',
    'Fgfr2b',
    'Fgfr2c',
  ])
  expect(sharedByOf(data, getFeatureAtIndex(data, 3))).toEqual([
    'FGFR2',
    'FGFR2B',
  ])
})

// Transparent-indel mode over M100 M100 D50 M100 I30 M100: four match tiles,
// the first two meeting edge to edge, on a query row showing chr1 from 5,000.
function buildTiledGeometry(cigar: number[], querySpan = 450, mateSpan = 430) {
  return buildSyntenyGeometry({
    p11_cumBp: new Float64Array([0]),
    p12_cumBp: new Float64Array([querySpan]),
    p21_cumBp: new Float64Array([0]),
    p22_cumBp: new Float64Array([mateSpan]),
    queryGridAnchors: new Float64Array([0]),
    strands: new Int8Array([1]),
    parsedCigars: [cigar],
    cigarMode: 'matches',
    bpPerPx0: 1,
    bpPerPx1: 1,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: 1000,
    window0: viewportWindow({ viewOff: 0, viewWidth: 1000, bpPerPx: 1 }),
    window1: viewportWindow({ viewOff: 0, viewWidth: 1000, bpPerPx: 1 }),
  })
}

const tiledCigar = [
  packed(100, CIGAR_M),
  packed(100, CIGAR_M),
  packed(50, CIGAR_D),
  packed(100, CIGAR_M),
  packed(30, CIGAR_I),
  packed(100, CIGAR_M),
]

function row(assemblyName: string, refName: string, start: number) {
  return {
    bpPerPx: 1,
    offsetPx: 0,
    pxToBp: (px: number) => ({
      assemblyName,
      refName,
      start,
      end: start + 1000,
      offset: px,
    }),
  }
}

const rows = { v0: row('hg38', 'chr1', 5000), v1: row('mm10', 'chr2', 0) }

const tiledFeat: FeatPos = {
  id: 'f1',
  lodTier: 'fine',
  strand: 1,
  name: '',
  refName: 'chr1',
  start: 5000,
  end: 5450,
  assemblyName: 'hg38',
  mate: { start: 0, end: 430, refName: 'chr2', assemblyName: 'mm10', name: '' },
  attributes: {},
}

function stretchSpans(feat = tiledFeat, cigar = tiledCigar) {
  const g = buildTiledGeometry(cigar)
  return [...g.kinds.keys()]
    .filter(i => g.kinds[i] === KIND_BASE_TILE)
    .map(i =>
      getStretchSides(g, i, feat, rows)?.map(side => [side.start, side.end]),
    )
}

test('a tile reads as the stretch of matches between the indels around it', () => {
  expect(stretchSpans()).toEqual([
    [
      [5000, 5200],
      [0, 200],
    ],
    [
      [5000, 5200],
      [0, 200],
    ],
    [
      [5250, 5350],
      [200, 300],
    ],
    [
      [5350, 5450],
      [330, 430],
    ],
  ])
})

test('an alignment drawn as one stretch has no part to name', () => {
  const cigar = [packed(200, CIGAR_M), packed(250, CIGAR_M)]
  expect(
    stretchSpans(
      { ...tiledFeat, mate: { ...tiledFeat.mate, end: 450 } },
      cigar,
    ),
  ).toEqual([undefined, undefined])
})

// The fetch clips a long alignment to its window, so the outermost tile ends
// where the clip fell and not where the stretch does.
test('a stretch running past the geometry is not named', () => {
  const clipped = {
    ...tiledFeat,
    end: 90_000,
    mate: { ...tiledFeat.mate, end: 89_980 },
  }
  expect(stretchSpans(clipped).map(spans => spans !== undefined)).toEqual([
    true,
    true,
    true,
    false,
  ])
})

// One base is a real difference: an alignment running a single bp past the
// last tile is still one the geometry does not show the end of.
test('a stretch one base short of the alignment end is not snapped to it', () => {
  const oneMore = {
    ...tiledFeat,
    end: tiledFeat.end + 1,
    mate: { ...tiledFeat.mate, end: tiledFeat.mate.end + 1 },
  }
  expect(stretchSpans(oneMore).at(-1)).toBeUndefined()
})

test('a gap between two tiles reads as the indel left unpainted there', () => {
  const g = buildTiledGeometry(tiledCigar)
  expect(getCigarOpsAt(g, 1, 'gap')).toEqual([{ op: 'D', length: 50 }])
  expect(getCigarOpsAt(g, 2, 'gap')).toEqual([{ op: 'I', length: 30 }])
  expect(getCigarOpsAt(g, 1, 'instance')).toEqual([])
  expect(getCigarOpsAt(g, 0, 'run')).toEqual([])
})

test('a named stretch takes the place of the two whole spans', () => {
  const g = buildTiledGeometry(tiledCigar)
  expect(
    getTooltipLines({
      feat: tiledFeat,
      segment: getStretchSides(g, 2, tiledFeat, rows),
    }),
  ).toEqual([
    'hg38 chr1:5,251-5,350 (100bp)',
    'mm10 chr2:201-300 (100bp)',
    'Part of an alignment spanning 450bp and 430bp',
  ])
})

// A 1.2 Mb inversion at 100 bp/px, its two ends on a 1400 px screen and its
// middle, where `middle` sits, past both windows.
function wideInversionStretches(middle: number[]) {
  const matches = Array.from({ length: 595 }, () => [
    packed(999, CIGAR_EQ),
    packed(1, CIGAR_X),
  ]).flat()
  const cigar = [...matches, ...middle, ...matches]
  const span = (gapOp: number) =>
    cigar
      .filter(p => (p & 0xf) !== gapOp)
      .reduce((total, p) => total + (p >>> 4), 0)
  const end = span(CIGAR_I)
  const mateEnd = span(CIGAR_D)
  const window = viewportWindow({ viewOff: 0, viewWidth: 1400, bpPerPx: 100 })
  const room = { left: Infinity, right: 0 }
  const g = buildSyntenyGeometry({
    p11_cumBp: new Float64Array([end]),
    p12_cumBp: new Float64Array([0]),
    p21_cumBp: new Float64Array([0]),
    p22_cumBp: new Float64Array([mateEnd]),
    queryGridAnchors: new Float64Array([0]),
    strands: new Int8Array([-1]),
    parsedCigars: [cigar],
    cigarMode: 'matches',
    bpPerPx0: 100,
    bpPerPx1: 100,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: 1400,
    window0: window,
    window1: window,
    tileMerge: { heightPx: 128, room0: room, room1: room },
  })
  const axis = (assemblyName: string, refName: string) => ({
    bpPerPx: 100,
    offsetPx: 0,
    pxToBp: (px: number) => ({
      assemblyName,
      refName,
      start: 0,
      end: 2_000_000,
      offset: px * 100,
    }),
  })
  const feat: FeatPos = {
    ...tiledFeat,
    strand: -1,
    start: 0,
    end,
    mate: { ...tiledFeat.mate, start: 0, end: mateEnd },
  }
  return [...g.kinds.keys()]
    .filter(i => g.kinds[i] === KIND_BASE_TILE)
    .map(i =>
      getStretchSides(g, i, feat, {
        v0: axis('hg38', 'chr1'),
        v1: axis('mm10', 'chr2'),
      })?.map(side => [side.start, side.end]),
    )
}

test('the off-screen middle of a wide inversion is no break in it', () => {
  expect(wideInversionStretches([packed(10_000, CIGAR_EQ)])).toEqual([
    undefined,
  ])
})

test.each([
  ['a deletion', [packed(10_000, CIGAR_D)], 10_000, 0],
  [
    'a deletion meeting an insertion',
    [packed(10_000, CIGAR_D), packed(4000, CIGAR_I)],
    10_000,
    4000,
  ],
])('%s off screen still ends the stretch', (_, middle, deleted, inserted) => {
  expect(wideInversionStretches(middle)).toEqual([
    [
      [0, 595_000],
      [595_000 + inserted, 1_190_000 + inserted],
    ],
    [
      [595_000 + deleted, 1_190_000 + deleted],
      [0, 595_000],
    ],
  ])
})
