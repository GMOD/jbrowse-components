import { culledRibbonMateData } from './culledRibbonMates.ts'

import type { SyntenyGeometry } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'

// Instances as the geometry stage emits them: window-relative bp per axis,
// several per feature once a CIGAR is drawn, and the feature each belongs to.
function geometry(
  instances: [
    feature: number,
    q1: number,
    q2: number,
    m1: number,
    m2: number,
  ][],
  { base0 = 0, base1 = 0 } = {},
): SyntenyGeometry {
  return {
    bp1: Float32Array.from(instances.map(i => i[1])),
    bp2: Float32Array.from(instances.map(i => i[2])),
    bp3: Float32Array.from(instances.map(i => i[3])),
    bp4: Float32Array.from(instances.map(i => i[4])),
    base0,
    base1,
    kinds: new Uint8Array(instances.length),
    instanceFeatureIdx: Uint32Array.from(instances.map(i => i[0])),
    instanceCount: instances.length,
  }
}

// Both sides of the fetch's per-feature lanes: `names` are the contigs on the
// facing axis, `own` the ones this row is anchored on, `lengths` each block's
// own span.
function features(
  names: string[],
  own = names.map(() => 'ctgA'),
  lengths = names.map(() => 50),
) {
  const dict = [...new Set(names)]
  const ownDict = [...new Set(own)]
  return {
    refNameDict: ownDict,
    refNameIds: Uint32Array.from(own, n => ownDict.indexOf(n)),
    starts: Uint32Array.from(names, (_, i) => i * 100),
    ends: Uint32Array.from(names, (_, i) => i * 100 + lengths[i]!),
    mateRefNameDict: dict,
    mateRefNameIds: Uint32Array.from(names, n => dict.indexOf(n)),
    mateStarts: Uint32Array.from(names, (_, i) => i * 10),
    mateEnds: Uint32Array.from(names, (_, i) => i * 10 + 5),
  }
}

// The corners the RENDERER projects, not the adapter's coordinates: a
// CIGAR-clipped block draws from endpoints the projection loop moved, so a mark
// reprojected from the feature lanes would sit beside its own ribbon.
test('a feature is placed on both axes, in absolute cumBp', () => {
  const { onQueryAxis: out } = culledRibbonMateData(
    geometry([[0, 100, 400, 7000, 7300]], { base0: 1_000_000, base1: 5_000 }),
    features(['ctgB']),
  )
  expect([...out.starts]).toEqual([1_000_100])
  expect([...out.ends]).toEqual([1_000_400])
  expect([...out.mateAxis.starts]).toEqual([12_000])
  expect([...out.mateAxis.ends]).toEqual([12_300])
})

// Transparent-CIGAR mode replaces the full-span trapezoid with one tile per
// match segment, so no single instance spans the block. Reading one of them
// would mark a fragment of the alignment and label the gaps as drawn.
test('a feature spread over several instances takes their union', () => {
  const { onQueryAxis: out } = culledRibbonMateData(
    geometry([
      [0, 300, 400, 7200, 7300],
      [0, 100, 200, 7000, 7100],
    ]),
    features(['ctgB']),
  )
  expect([...out.starts]).toEqual([100])
  expect([...out.ends]).toEqual([400])
  expect([...out.mateAxis.starts]).toEqual([7000])
  expect([...out.mateAxis.ends]).toEqual([7300])
})

// A reversed alignment's corners arrive high-to-low, and a span read in that
// order is outside every band there is.
test('corner order does not decide the span', () => {
  const { onQueryAxis: out } = culledRibbonMateData(
    geometry([[0, 400, 100, 7300, 7000]]),
    features(['ctgB']),
  )
  expect([...out.starts]).toEqual([100])
  expect([...out.mateAxis.ends]).toEqual([7300])
})

// What lets a lane drop out of the strip on two comparisons rather than a walk:
// a facing row whose band already spans every mate this fetch holds is hiding
// none of them, which is what two rows zoomed out over each other are.
test('the extent is the whole fetch, so a covering band can skip it', () => {
  const { onQueryAxis: out } = culledRibbonMateData(
    geometry([
      [0, 100, 200, 7000, 7100],
      [1, 300, 400, 90_000, 90_100],
    ]),
    features(['ctgB', 'ctgC']),
  )
  expect(out.mateAxis.lo).toBe(7000)
  expect(out.mateAxis.hi).toBe(90_100)
})

// The tooltip's numbers, and the same question the worker's tally answers for
// the other class: how much of this band goes to that contig, in how many
// alignments.
test('tallies are per contig over the whole fetch', () => {
  const { onQueryAxis: out } = culledRibbonMateData(
    geometry([
      [0, 100, 200, 7000, 7100],
      [1, 300, 400, 8000, 8100],
      [2, 500, 600, 9000, 9100],
    ]),
    features(['ctgB', 'ctgC', 'ctgB'], undefined, [100, 250, 400]),
  )
  expect(out.mateRefNameDict).toEqual(['ctgB', 'ctgC'])
  expect([...out.counts]).toEqual([2, 1])
  expect([...out.alignedBp]).toEqual([500, 250])
})

// The other axis tallies the row's OWN contigs, which is the lane a mark on the
// lower edge is named from.
test('...and on the facing axis, over the contigs this row is anchored on', () => {
  const { onTargetAxis: out } = culledRibbonMateData(
    geometry([
      [0, 100, 200, 7000, 7100],
      [1, 300, 400, 8000, 8100],
    ]),
    features(['ctgB', 'ctgC'], ['ctgA', 'ctgD'], [100, 250]),
  )
  expect(out.mateRefNameDict).toEqual(['ctgA', 'ctgD'])
  expect([...out.counts]).toEqual([1, 1])
  expect([...out.alignedBp]).toEqual([100, 250])
})

// A feature whose instances were all emitted off-screen keeps a span that reads
// as empty, which the layout's own x test drops — rather than a zero-width one
// at cumBp 0, which is a mark at the far left of the axis.
test('a feature with no instances keeps an empty span', () => {
  const { onQueryAxis: out } = culledRibbonMateData(
    geometry([[1, 100, 200, 7000, 7100]]),
    features(['ctgB', 'ctgC']),
  )
  expect(out.starts[0]! > out.ends[0]!).toBe(true)
})

// The transpose, and the whole of what the second row was missing: culling drops
// a ribbon when EITHER end leaves its row's band, so the undrawable alignment
// whose target end is in plain sight has to be marked down there. Placed on the
// target axis, band-tested against the query one, and named with the contig the
// row above has scrolled off.
test('the target perspective swaps the two axes over', () => {
  const { onQueryAxis, onTargetAxis } = culledRibbonMateData(
    geometry([[0, 100, 400, 7000, 7300]], { base0: 1_000_000, base1: 5_000 }),
    features(['ctgB'], ['ctgA']),
  )
  expect([...onTargetAxis.starts]).toEqual([12_000])
  expect([...onTargetAxis.ends]).toEqual([12_300])
  expect([...onTargetAxis.mateAxis.starts]).toEqual([1_000_100])
  expect([...onTargetAxis.mateAxis.ends]).toEqual([1_000_400])
  expect(onTargetAxis.mateAxis.lo).toBe(onQueryAxis.starts[0])
  expect(onTargetAxis.mateAxis.hi).toBe(onQueryAxis.ends[0])
})

// A bottom mark names a contig of the QUERY assembly — the one the row above is
// not showing right now — where a top mark names the target's. Sharing one
// dictionary would label the second row's marks with the first row's contigs,
// which on two haplotypes of one genome is a picture nothing disagrees with.
test('each perspective names the contigs on the far side of the band', () => {
  const { onQueryAxis, onTargetAxis } = culledRibbonMateData(
    geometry([
      [0, 100, 200, 7000, 7100],
      [1, 300, 400, 8000, 8100],
    ]),
    features(['ctgB', 'ctgC'], ['ctgA', 'ctgA']),
  )
  expect(onQueryAxis.mateRefNameDict).toEqual(['ctgB', 'ctgC'])
  expect(onTargetAxis.mateRefNameDict).toEqual(['ctgA'])
  expect([...onTargetAxis.counts]).toEqual([2])
})

// The click's locus, in the named contig's own bp: the query lanes for the
// target strip and the mate lanes for the query strip. Reading the cumBp
// placements instead would navigate the row above to an offset in a whole-genome
// ruler nothing on that row is measured against.
test('the locus a mark navigates to comes from the lane that names it', () => {
  const { onQueryAxis, onTargetAxis } = culledRibbonMateData(
    geometry([[0, 100, 200, 7000, 7100]]),
    features(['ctgB']),
  )
  expect(Array.from(onQueryAxis.mateStarts)).toEqual([0])
  expect(Array.from(onQueryAxis.mateEnds)).toEqual([5])
  expect(Array.from(onTargetAxis.mateStarts)).toEqual([0])
  expect(Array.from(onTargetAxis.mateEnds)).toEqual([50])
})

// Both perspectives read the same sentinel, so a feature drawn nowhere is a mark
// nowhere rather than a mark at cumBp 0 on the axis that was not tested.
test('a feature with no instances is empty on both axes', () => {
  const { onQueryAxis, onTargetAxis } = culledRibbonMateData(
    geometry([[1, 100, 200, 7000, 7100]]),
    features(['ctgB', 'ctgC']),
  )
  expect(onQueryAxis.starts[0]! > onQueryAxis.ends[0]!).toBe(true)
  expect(onTargetAxis.starts[0]! > onTargetAxis.ends[0]!).toBe(true)
})

// "Hide unlabelled" takes the ribbon off the band, so a mark and a tally for it
// would stand for an alignment the reader asked not to see.
test('a feature whose ribbon is painted transparent is neither marked nor counted', () => {
  const { onQueryAxis, onTargetAxis } = culledRibbonMateData(
    geometry([
      [0, 100, 200, 7000, 7100],
      [1, 300, 400, 8000, 8100],
    ]),
    features(['ctgB', 'ctgB']),
    Uint32Array.from([0xff0000ff, 0x000000ff]),
  )
  expect(onQueryAxis.starts[1]! > onQueryAxis.ends[1]!).toBe(true)
  expect(onTargetAxis.starts[1]! > onTargetAxis.ends[1]!).toBe(true)
  expect([...onQueryAxis.counts]).toEqual([1])
  expect([...onQueryAxis.alignedBp]).toEqual([50])
  expect(onQueryAxis.starts[0]).toBe(100)
})

// A chain crossing two displayed slices has a ribbon in each, and either can be
// the one whose mate scrolled off
test('an alignment drawn in two places is marked in both and tallied once', () => {
  const { onQueryAxis } = culledRibbonMateData(
    {
      ...geometry([
        [0, 100, 200, 7000, 7100],
        [0, 300, 400, 9000, 9100],
        [1, 500, 600, 8000, 8100],
      ]),
      instancePlacementIdx: Uint32Array.from([0, 1, 2]),
      placementFeatureIdx: Uint32Array.from([0, 0, 1]),
    },
    features(['ctgB', 'ctgC']),
  )
  expect([...onQueryAxis.starts]).toEqual([100, 300, 500])
  expect([...onQueryAxis.mateAxis.starts]).toEqual([7000, 9000, 8000])
  expect([...onQueryAxis.mateRefNameIds]).toEqual([0, 0, 1])
  expect(Array.from(onQueryAxis.mateStarts)).toEqual([0, 0, 10])
  expect([...onQueryAxis.counts]).toEqual([1, 1])
  expect([...onQueryAxis.alignedBp]).toEqual([50, 50])
})
