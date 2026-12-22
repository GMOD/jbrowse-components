import { Dotplot1DView } from '../DotplotView/1dview.ts'
import { getDotplotTooltipLines } from './dotplotTooltip.ts'
import { fakeDotplotRpcData } from './testUtils.ts'

import type { DotplotRpcData } from './types.ts'

function axis({
  assemblyName,
  refName,
  reversed = false,
  offsetPx = 0,
  end = 1000,
  bpPerPx = 1,
}: {
  assemblyName: string
  refName: string
  reversed?: boolean
  offsetPx?: number
  end?: number
  bpPerPx?: number
}) {
  const view = Dotplot1DView.create({
    bpPerPx,
    offsetPx,
    displayedRegions: [{ assemblyName, refName, start: 0, end, reversed }],
  })
  view.setVolatileWidth(500)
  return view
}

// One feature: h axis 100..200, v axis 300..450, forward strand. The refName
// dictionaries deliberately hold the ADAPTER's names, which a PAF spells `1` and
// `5` where the assemblies are canonicalized `chr1`/`chr5`.
function fakeRpcData(overrides: Partial<DotplotRpcData> = {}): DotplotRpcData {
  return fakeDotplotRpcData({
    p11: new Float64Array([100]),
    p12: new Float64Array([200]),
    p21: new Float64Array([300]),
    p22: new Float64Array([450]),
    starts: new Uint32Array([100]),
    ends: new Uint32Array([200]),
    mateStarts: new Uint32Array([300]),
    mateEnds: new Uint32Array([450]),
    attributes: {
      identity: new Float32Array([0.9876]),
      meanIdentity: new Float32Array([Number.NaN]),
      mappingQual: new Float32Array([60]),
      dnds: new Float32Array([Number.NaN]),
    },
    refNameDict: ['1'],
    mateRefNameDict: ['5'],
    ...overrides,
  })
}

function lines(
  rpcData = fakeRpcData(),
  hview = axis({ assemblyName: 'hg38', refName: 'chr1' }),
  vview = axis({ assemblyName: 'mm10', refName: 'chr5' }),
) {
  return getDotplotTooltipLines({ rpcData, featureIdx: 0, hview, vview })
}

// The lines of a stretch between two indels of an alignment far longer than it,
// whose spans are read back off the axes
function stretchLines({
  x = [100, 200],
  y = [300, 450],
  hview = axis({ assemblyName: 'hg38', refName: 'chr1' }),
  vview = axis({ assemblyName: 'mm10', refName: 'chr5' }),
}: {
  x?: [number, number]
  y?: [number, number]
  hview?: ReturnType<typeof axis>
  vview?: ReturnType<typeof axis>
}) {
  const [x1, x2] = x
  const [y1, y2] = y
  return getDotplotTooltipLines({
    rpcData: fakeRpcData({
      p11: new Float64Array([x1]),
      p12: new Float64Array([x2]),
      p21: new Float64Array([y1]),
      p22: new Float64Array([y2]),
      starts: new Uint32Array([0]),
      ends: new Uint32Array([200_000_000]),
      mateStarts: new Uint32Array([0]),
      mateEnds: new Uint32Array([200_000_000]),
    }),
    featureIdx: 0,
    hview,
    vview,
    segment: { x1, x2, y1, y2, openEnds: 0 },
  })
}

test('names both axes and their spans', () => {
  expect(lines().slice(0, 3)).toEqual([
    'hg38 chr1:101-200 (100bp)',
    'mm10 chr5:301-450 (150bp)',
    'Identity: 98.8%',
  ])
})

test('reports reverse strand as inverted', () => {
  const data = fakeRpcData({ strands: new Int8Array([-1]) })
  expect(lines(data)).toContain('Inverted')
  // The worker swaps the h endpoints on a reverse-strand feature, so the span
  // still has to read low-to-high.
  expect(stretchLines({ x: [200, 100] })[0]).toBe('hg38 chr1:101-200 (100bp)')
})

// The dictionary holds the ADAPTER's names — the PAF here calls the contigs `1`
// and `5` — while the axis holds the assembly's canonical `chr1`/`chr5`. Reading
// the dictionary would print the file's spelling at the user on every aliased
// track.
test('the refName comes off the axis, not the fetch dictionary', () => {
  expect(lines()[0]).toContain('chr1')
  expect(lines()[0]).not.toContain('hg38 1:')
})

// pxToBp applies the reflection; both dotplot axes routinely carry reversed
// regions, since auto-diagonalize flips query regions on the v axis.
test('a reversed region reports the mirrored coordinates', () => {
  const vview = axis({
    assemblyName: 'mm10',
    refName: 'chr5',
    reversed: true,
  })
  // cumBp 300..450 measured leftward from the right-hand edge of a 0..1000
  // region
  expect(stretchLines({ vview })[1]).toBe('mm10 chr5:551-700 (150bp)')
})

// The span is where it is on the axis, not where the axis is scrolled to.
test('a pan does not move the reported span', () => {
  const hview = axis({ assemblyName: 'hg38', refName: 'chr1', offsetPx: 137 })
  expect(stretchLines({ hview })[0]).toBe('hg38 chr1:101-200 (100bp)')
})

// An alignment reaching its chromosome's end has an endpoint exactly on the
// region boundary, which pxToBp alone assigns to the next region.
test.each([false, true])(
  'a span ending on a region boundary stays in its region (reversed: %s)',
  reversed => {
    const hview = Dotplot1DView.create({
      bpPerPx: 1,
      offsetPx: 0,
      displayedRegions: [
        {
          assemblyName: 'hg38',
          refName: 'chr1',
          start: 0,
          end: 1000,
          reversed,
        },
        { assemblyName: 'hg38', refName: 'chr2', start: 0, end: 500 },
      ],
    })
    hview.setVolatileWidth(500)
    expect(stretchLines({ x: [900, 1000], hview })[0]).toBe(
      reversed ? 'hg38 chr1:1-100 (100bp)' : 'hg38 chr1:901-1,000 (100bp)',
    )
  },
)

// A feature endpoint is an exact integer bp, and the round trip out to px and
// back cancels `offsetPx` against itself, landing a hair either side of the
// integer. A floor takes the low side, so on a panned axis some endpoints came
// back one bp short — and WHICH ones depended on the zoom, so the same alignment reported two
// different lengths at two zoom levels (the probe caught 593 vs 592). Every
// zoom/pan pair must read it identically.
//
// The four pairs are not arbitrary: each is one that reproduced the off-by-one,
// found by scanning the round trip. offsetPx=0 never does — the cancellation is
// the mechanism — which is why the first spelling of this test passed on the
// broken code.
test.each([
  [137, 1_234_567],
  [3971, 99_999],
  [3971, 1_234_567],
  [40_000, 4321],
])('the span is exact at %s bp/px panned to %s px', (bpPerPx, offsetPx) => {
  const hview = axis({
    assemblyName: 'hg38',
    refName: 'chr1',
    end: 200_000_000,
    bpPerPx,
    offsetPx,
  })
  expect(stretchLines({ x: [10_182_444, 10_182_970], hview })[0]).toBe(
    'hg38 chr1:10,182,445-10,182,970 (526bp)',
  )
})

describe('the lines a track may not have', () => {
  test('names the feature when the track gives names', () => {
    const data = fakeRpcData({
      nameDict: ['BRCA1'],
      nameIds: new Uint32Array([0]),
    })
    expect(lines(data)[0]).toBe('hg38 BRCA1 chr1:101-200 (100bp)')
  })

  // A PAF sets no name on any feature, so the dictionary the worker ships holds
  // one empty string — which is not a name and gets no line.
  test('says nothing when the name is empty', () => {
    expect(lines()[0]).toBe('hg38 chr1:101-200 (100bp)')
  })

  test('names the CIGAR operator under the cursor', () => {
    const withOp = getDotplotTooltipLines({
      rpcData: fakeRpcData(),
      featureIdx: 0,
      hview: axis({ assemblyName: 'hg38', refName: 'chr1' }),
      vview: axis({ assemblyName: 'mm10', refName: 'chr5' }),
      cigarOp: { op: 'D', length: 1200 },
    })
    expect(withOp).toContain('CIGAR operator: 1,200D')
  })

  test('says nothing about CIGAR when the segment is not an indel', () => {
    expect(lines().join(',')).not.toContain('CIGAR')
  })
})

describe('attributes', () => {
  // Labelled the way the legend labels the mode that paints each channel, not
  // by the wire name — `mappingQual: 60` was the tooltip reading out a buffer.
  test('lists every channel that has a value', () => {
    expect(lines().slice(2)).toEqual(['Identity: 98.8%', 'Mapping quality: 60'])
  })

  // NaN is the worker's missing sentinel, so meanIdentity and dnds above are
  // absent rather than reported.
  test('omits the missing sentinel', () => {
    expect(lines().join(',')).not.toContain('Mean query identity')
    expect(lines().join(',')).not.toContain('dN/dS')
  })

  test('keeps a declared column under its own name', () => {
    const data = fakeRpcData()
    data.attributes.ka_ks = new Float32Array([1.5])
    expect(lines(data)).toContain('ka_ks: 1.5')
  })
})

// Gene A pairs with B on the hovered link and with C on a link holding A on
// the y side: one gene's partners on a self-comparison, but on a cross-species
// one the y side's A is the other genome's gene
describe('the genes sharing an ortholog', () => {
  const data = fakeRpcData({
    p11: new Float64Array([100, 500]),
    p12: new Float64Array([200, 600]),
    p21: new Float64Array([300, 100]),
    p22: new Float64Array([400, 200]),
    strands: new Int8Array([1, 1]),
    attributes: { syntenicDepth: new Float32Array([3, 3]) },
    refNameDict: ['1'],
    refNameIds: new Uint32Array([0, 0]),
    mateRefNameDict: ['1'],
    mateRefNameIds: new Uint32Array([0, 0]),
    starts: new Uint32Array([100, 500]),
    mateStarts: new Uint32Array([300, 100]),
    nameDict: ['A', 'C'],
    nameIds: new Uint32Array([0, 1]),
    mateNameDict: ['B', 'A'],
    mateNameIds: new Uint32Array([0, 1]),
  })
  const sharedLine = (vAssembly: string) =>
    lines(
      data,
      axis({ assemblyName: 'grape', refName: 'chr1' }),
      axis({ assemblyName: vAssembly, refName: 'chr1' }),
    ).at(-1)

  test('a self-comparison reads the gene off both axes', () => {
    expect(sharedLine('grape')).toBe('Shared by 3 genes: B, C and 1 more')
  })

  test('a cross-species comparison reads it off its own axis only', () => {
    expect(sharedLine('peach')).toBe('Shared by 3 genes: B and 2 more')
  })
})

test('a stretch shorter than the block takes the place of its spans', () => {
  expect(
    getDotplotTooltipLines({
      rpcData: fakeRpcData(),
      featureIdx: 0,
      hview: axis({ assemblyName: 'hg38', refName: 'chr1' }),
      vview: axis({ assemblyName: 'mm10', refName: 'chr5' }),
      segment: { x1: 100, x2: 140, y1: 300, y2: 340, openEnds: 1 },
    }).slice(0, 3),
  ).toEqual([
    'hg38 chr1:101-140 (40bp)',
    'mm10 chr5:301-340 (40bp)',
    'Part of an alignment spanning 100bp and 150bp',
  ])
})

test('a stretch that is the whole block reads as the block', () => {
  expect(
    getDotplotTooltipLines({
      rpcData: fakeRpcData(),
      featureIdx: 0,
      hview: axis({ assemblyName: 'hg38', refName: 'chr1' }),
      vview: axis({ assemblyName: 'mm10', refName: 'chr5' }),
      segment: { x1: 100, x2: 200, y1: 300, y2: 450, openEnds: 2 },
    }).slice(0, 2),
  ).toEqual(['hg38 chr1:101-200 (100bp)', 'mm10 chr5:301-450 (150bp)'])
})

// a chain drawn only as far as the fetch window or a displayed region reaches
test('a stretch cut short reads as the whole block', () => {
  const rpcData = fakeRpcData({
    ends: new Uint32Array([100_000]),
    mateEnds: new Uint32Array([100_200]),
  })
  expect(
    getDotplotTooltipLines({
      rpcData,
      featureIdx: 0,
      hview: axis({ assemblyName: 'hg38', refName: 'chr1' }),
      vview: axis({ assemblyName: 'mm10', refName: 'chr5' }),
      segment: { x1: 150, x2: 200, y1: 350, y2: 400, openEnds: 1 },
    }).slice(0, 2),
  ).toEqual([
    'hg38 chr1:101-100,000 (99.9Kbp)',
    'mm10 chr5:301-100,200 (99.9Kbp)',
  ])
})
