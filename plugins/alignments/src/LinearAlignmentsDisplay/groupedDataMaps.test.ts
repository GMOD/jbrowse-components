import { SimpleFeature } from '@jbrowse/core/util'

import {
  junctionData,
  makePileupDataResult,
} from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import {
  MAX_GROUPS,
  OVERFLOW_GROUP_KEY,
  overflowLabel,
  partitionFeatures,
  sectionOrder,
} from '../shared/groupFeatures.ts'
import {
  buildRawDataByGroup,
  buildReadIdIndex,
  hasNamedGroups,
  loadedJunctionsByGroup,
  orderedGroups,
  splitOverflowKeys,
  stripKeysByGroup,
} from './groupedDataMaps.ts'

import type { JunctionRecord } from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import type {
  GroupedAlignmentsResult,
  PileupDataResult,
} from '../RenderAlignmentDataRPC/types.ts'
import type { Facet } from '../shared/types.ts'
import type { Feature } from '@jbrowse/core/util'

// Minimal PileupDataResult stub: only the fields these scans read.
function data(readKeys: string[]): PileupDataResult {
  return makePileupDataResult({ readKeys })
}

function grouped(
  groups: {
    key: string
    data: PileupDataResult
    label?: string
    mergedKeys?: string[]
    phaseSets?: string[]
  }[],
): GroupedAlignmentsResult {
  return { groups: groups.map(g => ({ label: g.key, ...g })) }
}

test('orderedGroups dedupes group identities across regions, untagged last', () => {
  const order = orderedGroups(
    new Map([
      [
        0,
        grouped([
          { key: '1', data: data(['a']) },
          { key: '-1', data: data(['b']) },
        ]),
      ],
      // '-1' already seen in region 0; '' is new and must still sort last.
      [
        1,
        grouped([
          { key: '-1', data: data(['c']) },
          { key: '', data: data(['d']) },
        ]),
      ],
    ]),
    undefined,
    sectionOrder('strand'),
  )
  expect(order).toEqual([
    { key: '1', label: '1' },
    { key: '-1', label: '-1' },
    { key: '', label: '' },
  ])
})

test('a haplotype lane counts the phase sets of every region it draws', () => {
  const lanes = (phaseSets: string[][]) =>
    orderedGroups(
      new Map(
        phaseSets.map((sets, i) => [
          i,
          grouped([
            { key: '1', label: 'HP: 1', data: data([]), phaseSets: sets },
            { key: '', label: 'HP: none', data: data([]), phaseSets: [] },
          ]),
        ]),
      ),
      undefined,
      sectionOrder('tags.HP'),
    ).map(g => g.label)
  expect(lanes([['chr3:1'], ['chr3:1']])).toEqual(['HP: 1', 'HP: none'])
  expect(lanes([['chr3:1'], ['chr3:1', 'chr3:2']])).toEqual([
    'HP: 1 (2 phase sets)',
    'HP: none',
  ])
})

test('orderedGroups sorts the cross-region union, not by first-seen region', () => {
  // Region 0 has only reverse-strand reads, so '-1' is seen first; region 1
  // adds '1' and untagged. A plain first-seen merge would put reverse ahead of
  // forward, and so would a numeric sort of the keys.
  const order = orderedGroups(
    new Map([
      [0, grouped([{ key: '-1', data: data(['a']) }])],
      [
        1,
        grouped([
          { key: '1', data: data(['b']) },
          { key: '-1', data: data(['c']) },
          { key: '', data: data(['d']) },
        ]),
      ],
    ]),
    undefined,
    sectionOrder('strand'),
  )
  expect(order.map(g => g.key)).toEqual(['1', '-1', ''])
})

// `MAX_GROUPS` is enforced per worker call and one call sees one region, so each
// region merges its own tail and no one of them knows what the DRAWN lane holds.
// First-seen-wins took region 0's label — "2 merged values" over a lane holding
// four distinct ones, since region 1 merged an overlapping but larger set.
test('orderedGroups counts the overflow lane over the cross-region union', () => {
  const order = orderedGroups(
    new Map([
      [
        0,
        grouped([
          { key: 'v1', data: data(['a']) },
          {
            key: OVERFLOW_GROUP_KEY,
            data: data(['b']),
            label: overflowLabel(2),
            mergedKeys: ['v8', 'v9'],
          },
        ]),
      ],
      [
        1,
        grouped([
          { key: 'v1', data: data(['c']) },
          {
            key: OVERFLOW_GROUP_KEY,
            data: data(['d']),
            label: overflowLabel(3),
            mergedKeys: ['v9', 'v10', 'v11'],
          },
        ]),
      ],
    ]),
    undefined,
    sectionOrder('tags.XX'),
  )
  expect(order.map(g => g.key)).toEqual(['v1', OVERFLOW_GROUP_KEY])
  // v8, v9, v10, v11 — the union, not either region's own count
  expect(order.at(-1)!.label).toBe(overflowLabel(4))
})

// The cap runs per region, so one value missing from a region moves where that
// region's cut falls: region 0 keeps v039 as a lane, region 1 merges it.
test('splitOverflowKeys names a value one region merged and another kept', () => {
  const values = Array.from(
    { length: MAX_GROUPS + 5 },
    (_, i) => `v${String(i).padStart(3, '0')}`,
  )
  const facet = { field: 'sample' }
  const regionOf = (present: string[]) =>
    grouped(
      partitionFeatures(
        present.map(
          v =>
            new SimpleFeature({
              id: v,
              data: { refName: 'ctgA', start: 0, end: 10, sample: v },
            }),
        ),
        facet,
      ).map(({ key, label, mergedKeys }) => ({
        key,
        label,
        mergedKeys,
        data: data([key]),
      })),
    )
  const rpcDataMap = new Map([
    [0, regionOf(values.filter(v => v !== 'v010'))],
    [1, regionOf(values)],
  ])
  expect(splitOverflowKeys(rpcDataMap, sectionOrder('sample'))).toEqual([
    'v039',
  ])
  const unsplit = new Map([[0, regionOf(values)]])
  expect(splitOverflowKeys(unsplit, sectionOrder('sample'))).toEqual([])
})

// Nothing to relabel when the cap never fired, and the union must not invent a
// lane out of an absent one.
test('orderedGroups leaves an uncapped fetch alone', () => {
  const order = orderedGroups(
    new Map([[0, grouped([{ key: 'v1', data: data(['a']) }])]]),
    undefined,
    sectionOrder('tags.XX'),
  )
  expect(order).toEqual([{ key: 'v1', label: 'v1' }])
})

test('orderedGroups keeps untagged last even when it is a region’s only group', () => {
  // The untagged group is the only one in the first region, so first-seen would
  // pin it first; sorting restores it to last.
  const order = orderedGroups(
    new Map([
      [0, grouped([{ key: '', data: data(['a']) }])],
      [
        1,
        grouped([
          { key: 'HP1', data: data(['b']) },
          { key: '', data: data(['c']) },
        ]),
      ],
    ]),
    undefined,
    sectionOrder('tags.HP'),
  )
  expect(order.map(g => g.key)).toEqual(['HP1', ''])
})

test('orderedGroups is empty for an empty fetch', () => {
  expect(orderedGroups(new Map(), undefined, sectionOrder(''))).toEqual([])
})

// `groupOrder` IS the filtered order, so the drop belongs here rather than in a
// `.filter` at the one call site — the same rule the other regroupers in this
// file apply to their own walks.
test('orderedGroups drops a hidden lane', () => {
  const rpcDataMap = new Map([
    [
      0,
      grouped([
        { key: '1', data: data(['a']) },
        { key: '-1', data: data(['b']) },
      ]),
    ],
  ])
  const byStrand = sectionOrder('strand')
  expect(orderedGroups(rpcDataMap, new Set(['-1']), byStrand)).toEqual([
    { key: '1', label: '1' },
  ])
  expect(orderedGroups(rpcDataMap, undefined, byStrand)).toHaveLength(2)
})

test('orderedGroups stacks the domain first across regions', () => {
  const rpcDataMap = new Map([
    [0, grouped([{ key: '1', data: data(['a']) }])],
    [
      1,
      grouped([
        { key: '-1', data: data(['b']) },
        { key: '', data: data(['c']) },
      ]),
    ],
  ])
  expect(
    orderedGroups(
      rpcDataMap,
      undefined,
      sectionOrder('strand', ['', '-1']),
    ).map(g => g.key),
  ).toEqual(['', '-1', '1'])
})

// The labels gate reads the sections the worker actually emitted, because the
// `facet` setting can be set while the fetch is ungrouped.
test('hasNamedGroups is false for an ungrouped or degraded fetch', () => {
  // ungrouped: the worker's singleSection, keyed '' with no label
  expect(hasNamedGroups([{ key: '', label: '' }])).toBe(false)
  // chain mode + a per-read dimension: facet stays set, but facetForUnit
  // degrades the partition to that same unnamed single section
  expect(hasNamedGroups([])).toBe(false)
})

test('hasNamedGroups is true whenever a section carries a name', () => {
  expect(hasNamedGroups([{ key: '1', label: 'Forward strand' }])).toBe(true)
  // a catch-all bucket is still a named section — every dimension names its own
  expect(hasNamedGroups([{ key: '', label: 'HP: none' }])).toBe(true)
})

// Closed-loop cross-region proof: run the *real* worker per-region partition
// (`partitionFeatures`) on each region's reads, feed those results through the
// *real* main-thread merge (`orderedGroups`), and check the composed order.
// The isolated `orderedGroups` tests above hand-build the merged input; these
// remove that assumption by proving the worker actually emits the per-region
// order the merge has to repair — the two halves share `sectionOrder`, so a
// group missing from an early region still lands correctly.
function feat(id: string, fields: Record<string, unknown>): Feature {
  return new SimpleFeature({
    id,
    data: { uniqueId: id, refName: 'ctgA', start: 0, end: 100, ...fields },
  })
}

// Worker per-region partition → the RPC's grouped-result shape the merge reads.
function partitionRegion(
  features: Feature[],
  facet: Facet,
): GroupedAlignmentsResult {
  return {
    groups: partitionFeatures(features, facet).map(g => ({
      key: g.key,
      label: g.label,
      data: data(g.features.map(f => f.id())),
    })),
  }
}

test('cross-region strand: reverse-only early region does not stack above forward', () => {
  // Region 0 has only reverse reads, so the worker emits ['-1']; region 1 has
  // both and emits ['1','-1']. A first-seen merge would leave reverse first.
  const region0 = partitionRegion([feat('a', { flags: 16, strand: -1 })], {
    field: 'strand',
  })
  const region1 = partitionRegion(
    [feat('b', { flags: 0, strand: 1 }), feat('c', { flags: 16, strand: -1 })],
    { field: 'strand' },
  )
  expect(region0.groups.map(g => g.key)).toEqual(['-1'])
  expect(region1.groups.map(g => g.key)).toEqual(['1', '-1'])
  const order = orderedGroups(
    new Map([
      [0, region0],
      [1, region1],
    ]),
    undefined,
    sectionOrder('strand'),
  )
  expect(order.map(g => g.key)).toEqual(['1', '-1'])
})

test('cross-region tag: untagged-only early region stays last after merge', () => {
  // Region 0 has only untagged reads (worker emits ['']); region 1 adds HP 1.
  // First-seen would pin '' first; the merge must restore untagged-last.
  const facet: Facet = { field: 'tags.HP' }
  const region0 = partitionRegion([feat('a', {})], facet)
  const region1 = partitionRegion(
    [feat('b', { tags: { HP: 1 } }), feat('c', {})],
    facet,
  )
  expect(region0.groups.map(g => g.key)).toEqual([''])
  expect(region1.groups.map(g => g.key)).toEqual(['1', ''])
  const order = orderedGroups(
    new Map([
      [0, region0],
      [1, region1],
    ]),
    undefined,
    sectionOrder(facet.field),
  )
  expect(order.map(g => g.key)).toEqual(['1', ''])
})

test('buildReadIdIndex locates each read by region + group + row', () => {
  const { byId: map } = buildReadIdIndex(
    new Map([
      [0, grouped([{ key: '+', data: data(['a', 'b']) }])],
      [1, grouped([{ key: '-', data: data(['c']) }])],
    ]),
  )
  expect(map.get('a')).toEqual({
    displayedRegionIndex: 0,
    groupKey: '+',
    idx: 0,
  })
  expect(map.get('b')).toEqual({
    displayedRegionIndex: 0,
    groupKey: '+',
    idx: 1,
  })
  expect(map.get('c')).toEqual({
    displayedRegionIndex: 1,
    groupKey: '-',
    idx: 0,
  })
  expect(map.get('missing')).toBeUndefined()
})

// A hidden lane's entries were unreachable anyway — `findFeatureInRpcData`
// resolves them through `laidOutByGroup`, which is built from the filtered
// `groupOrder` — and each one spelled a `readIdAt` string to get there.
test('buildReadIdIndex drops the reads of a hidden lane', () => {
  const { byId: map } = buildReadIdIndex(
    new Map([
      [
        0,
        grouped([
          { key: 'peach', data: data(['a']) },
          { key: 'self', data: data(['b']) },
        ]),
      ],
    ]),
    new Set(['self']),
  )
  expect(map.get('a')?.groupKey).toBe('peach')
  expect(map.get('b')).toBeUndefined()
})

// This map is what `findFeatureInRpcData` resolves a hover or a click through,
// so it is keyed by the id STRING even though the result ships numeric keys —
// `featureIdUnderMouse` is a string, and MST saves and restores it. Deferred
// until something is hovered, which is what keeps the build off a cold render.
test('buildReadIdIndex spells numeric keys back into ids', () => {
  const { byId: map } = buildReadIdIndex(
    new Map([
      [
        0,
        grouped([
          {
            key: '+',
            data: makePileupDataResult({
              readKeys: new Float64Array([4096, 8192]),
            }),
          },
        ]),
      ],
    ]),
  )
  expect(map.get('4096')).toEqual({
    displayedRegionIndex: 0,
    groupKey: '+',
    idx: 0,
  })
  expect(map.get('8192')?.idx).toBe(1)
})

test('buildRawDataByGroup regroups regions into per-group region maps', () => {
  const a0 = data(['a'])
  const b0 = data(['b'])
  const a1 = data(['c'])
  const byGroup = buildRawDataByGroup(
    new Map([
      [
        0,
        grouped([
          { key: '+', data: a0 },
          { key: '-', data: b0 },
        ]),
      ],
      [1, grouped([{ key: '+', data: a1 }])],
    ]),
  )
  expect([...byGroup.keys()]).toEqual(['+', '-'])
  expect(byGroup.get('+')!.get(0)).toBe(a0)
  expect(byGroup.get('+')!.get(1)).toBe(a1)
  expect(byGroup.get('-')!.get(0)).toBe(b0)
  expect(byGroup.get('-')!.has(1)).toBe(false)
})

// The source-level filter every cross-group walk of this map then inherits —
// the arc scale pooling does not re-apply `hiddenGroups` on its own.
test('buildRawDataByGroup drops hidden group keys entirely', () => {
  const shown = data(['a'])
  const hidden = data(['b'])
  const byGroup = buildRawDataByGroup(
    new Map([
      [
        0,
        grouped([
          { key: '+', data: shown },
          { key: '-', data: hidden },
        ]),
      ],
    ]),
    new Set(['-']),
  )
  expect([...byGroup.keys()]).toEqual(['+'])
  expect(byGroup.has('-')).toBe(false)
})

test('buildRawDataByGroup keeps every group when nothing is hidden', () => {
  const byGroup = buildRawDataByGroup(
    new Map([
      [
        0,
        grouped([
          { key: '+', data: data(['a']) },
          { key: '-', data: data(['b']) },
        ]),
      ],
    ]),
    new Set<string>(),
  )
  expect([...byGroup.keys()]).toEqual(['+', '-'])
})

test('buildRawDataByGroup keeps the single ungrouped group under key ""', () => {
  const d = data(['a', 'b'])
  const byGroup = buildRawDataByGroup(
    new Map([[0, grouped([{ key: '', data: d }])]]),
  )
  expect([...byGroup.keys()]).toEqual([''])
  expect(byGroup.get('')!.get(0)).toBe(d)
})

function junctionResult(junctions: JunctionRecord[]) {
  return makePileupDataResult(junctionData(junctions))
}

// Two interleaving junctions, the second thinly supported.
const crossing: JunctionRecord[] = [
  { start: 100, end: 500, count: 20 },
  { start: 300, end: 700, count: 2 },
]

// Every region of these fixtures is on one chromosome; the per-refName partition
// itself is covered in features/junctions/junctions.test.ts.
function downKeys(
  rpcDataMap: Parameters<typeof loadedJunctionsByGroup>[0],
  minReads: number,
  placement: 'overlay' | 'below' | 'auto',
) {
  return stripKeysByGroup(
    loadedJunctionsByGroup(rpcDataMap, {
      filter: { minReads },
      refNameFor: () => 'chr1',
    }),
    placement,
  )
}

// The lanes the strip is reserved for: the keys whose set is non-empty, which is
// how `model.junctionsStripLanes` reads this for `totalBandOverhead`.
function lanes(...args: Parameters<typeof downKeys>) {
  return [...downKeys(...args)]
    .filter(([, down]) => down.size > 0)
    .map(([key]) => key)
}

test('auto reserves the strip only while a crossing pair survives the score filter', () => {
  const m = new Map([
    [0, grouped([{ key: '', data: junctionResult(crossing) }])],
  ])
  expect(lanes(m, 0, 'auto')).toEqual([''])
  // filtering the 2-read junction leaves nothing to cross => nothing goes down
  expect(lanes(m, 5, 'auto')).toEqual([])
})

test('auto ignores nested + disjoint junctions', () => {
  const m = new Map([
    [
      0,
      grouped([
        {
          key: '',
          data: junctionResult([
            { start: 100, end: 700, count: 9 }, // nests the next two
            { start: 200, end: 400, count: 9 },
            { start: 100, end: 200, count: 9 }, // shares a donor => nested, not crossing
            { start: 800, end: 900, count: 9 }, // disjoint
          ]),
        },
      ]),
    ],
  ])
  expect(lanes(m, 0, 'auto')).toEqual([])
})

test('auto pools a group across regions, but not across groups', () => {
  const split = new Map([
    [0, grouped([{ key: '+', data: junctionResult([crossing[0]!]) }])],
    [1, grouped([{ key: '+', data: junctionResult([crossing[1]!]) }])],
  ])
  expect(lanes(split, 0, 'auto')).toEqual(['+'])
  // same two junctions, but each group assigns sides alone => neither crosses
  const perGroup = new Map([
    [
      0,
      grouped([
        { key: '+', data: junctionResult([crossing[0]!]) },
        { key: '-', data: junctionResult([crossing[1]!]) },
      ]),
    ],
  ])
  expect(lanes(perGroup, 0, 'auto')).toEqual([])
})

// A lane with no junction must be named as not needing the
// strip, so `computeStackedSections` can drop it rather than leaving dead space.
test('stripKeysByGroup: names only the lanes needing the strip', () => {
  const m = new Map([
    [
      0,
      grouped([
        {
          key: 'has',
          data: junctionResult([{ start: 100, end: 700, count: 3 }]),
        },
        { key: 'none', data: junctionResult([]) },
        {
          key: 'filtered',
          data: junctionResult([{ start: 200, end: 400, count: 1 }]),
        },
      ]),
    ],
  ])
  expect(lanes(m, 2, 'below')).toEqual(['has'])
  expect(lanes(m, 0, 'below')).toEqual(['has', 'filtered'])
  expect(lanes(m, 0, 'overlay')).toEqual([])
})

test('stripKeysByGroup: auto names only the lane whose junctions cross', () => {
  const m = new Map([
    [
      0,
      grouped([
        { key: 'crossing', data: junctionResult(crossing) },
        {
          key: 'nested',
          data: junctionResult([
            { start: 100, end: 700, count: 9 },
            { start: 200, end: 400, count: 9 },
          ]),
        },
      ]),
    ],
  ])
  expect(lanes(m, 0, 'auto')).toEqual(['crossing'])
})

test('stripKeysByGroup: the keys name the junctions the overlay will look up', () => {
  // The layout reserves off the set's size and the band feed places each arc
  // off its membership, so a lane names WHICH junction goes down.
  const m = new Map([
    [0, grouped([{ key: '', data: junctionResult(crossing) }])],
  ])
  expect([...downKeys(m, 0, 'auto').get('')!]).toEqual(['chr1:300:700'])
})

test('stripKeysByGroup: a hidden lane is never named', () => {
  const m = new Map([
    [
      0,
      grouped([
        {
          key: 'shown',
          data: junctionResult([{ start: 100, end: 700, count: 3 }]),
        },
        { key: 'self', data: junctionResult(crossing) },
      ]),
    ],
  ])
  const keys = stripKeysByGroup(
    loadedJunctionsByGroup(m, {
      filter: { minReads: 0 },
      refNameFor: () => 'chr1',
      hidden: new Set(['self']),
    }),
    'below',
  )
  expect([...keys.keys()]).toEqual(['shown'])
})

// A read overlapping two displayed regions is fetched in each, under the same
// id, and drawn in each: a hover has to light both, not whichever region came
// last.
test('buildReadIdIndex lists every region a read was fetched in', () => {
  const { byId, copies } = buildReadIdIndex(
    new Map([
      [0, grouped([{ key: '', data: data(['a', 'b']) }])],
      [1, grouped([{ key: '', data: data(['a']) }])],
    ]),
  )
  expect(copies.get('a')).toEqual([
    { displayedRegionIndex: 0, groupKey: '', idx: 0 },
    { displayedRegionIndex: 1, groupKey: '', idx: 0 },
  ])
  expect(copies.has('b')).toBe(false)
  expect(byId.get('b')).toEqual({
    displayedRegionIndex: 0,
    groupKey: '',
    idx: 1,
  })
})
