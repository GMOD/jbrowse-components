import { buildReadNameBlock } from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECOND_IN_PAIR,
} from '@jbrowse/cigar-utils'
import { SimpleFeature, adapterRefNameText } from '@jbrowse/core/util'

import { makePileupDataResult } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { buildBaseFeatureData } from '../../shared/buildBaseFeatureData.ts'
import { buildBaseReadArrays } from '../../shared/buildBaseReadArrays.ts'
import { extractFeatureArrays } from '../../shared/extractFeatureArrays.ts'
import { collectPendingArcs, groupLaneReadsByName } from './arcChains.ts'
import { computeArcsByGroup } from './arcs.fixture.ts'

import type { WorkerPileupData } from '../../RenderAlignmentDataRPC/types.ts'
import type { RegionInfo } from './arcTypes.ts'
import type { Feature, Region } from '@jbrowse/core/util'

// Real extraction feeding the real arc path: whether a fetch produces the SA
// tags a split junction is made of is the seam hand-built entries never test.

const region: Region = {
  refName: 'chr1',
  start: 0,
  end: 10_000,
  assemblyName: 'test',
}
const regions = [
  { refName: 'chr1', start: 0, end: 10_000, displayedRegionIndex: 0 },
]

function splitArcs(
  lanes: ReadonlyMap<number, WorkerPileupData>[],
  regions: RegionInfo[],
) {
  return collectPendingArcs(
    groupLaneReadsByName(
      lanes.map(lane => ['', lane] as const),
      regions,
    ),
    { filter: {}, canonicalRefName: adapterRefNameText },
  ).filter(arc => arc.isSplit)
}

// 100 aligned bases on chr1; the other 50 are on chr7, which only the SA tag
// names.
function splitRead(name: string, start: number) {
  return new SimpleFeature({
    uniqueId: name,
    name,
    refName: 'chr1',
    start,
    end: start + 100,
    strand: 1,
    CIGAR: '100M50S',
    flags: 0,
    tags: { SA: 'chr7,5000,+,100S50M,60,0;' },
  })
}

function fetchResult(features: Feature[]) {
  const extracted = extractFeatureArrays(
    features,
    (f: Feature) => buildBaseFeatureData(f, false),
    { showSoftClips: false, region, perBaseBinBp: 1 },
  )
  const { readArrays } = buildBaseReadArrays(extracted.features, false)
  return makePileupDataResult({
    ...readArrays,
    ...buildReadNameBlock(features),
    readSuppAlignments: extracted.suppAlignments,
    readClipAtStart: new Uint32Array(extracted.clipAtStart),
    readAlignedBases: new Uint32Array(extracted.alignedBases),
  })
}

test('a fetch carries the SA tags a split junction needs', () => {
  const data = fetchResult([splitRead('r1', 1000), splitRead('r2', 1003)])
  expect(data.readSuppAlignments).toBeDefined()

  const arcs = splitArcs([new Map([[0, data]])], regions)
  expect(arcs.map(a => [a.p1Ref, a.p2Ref])).toEqual([
    ['chr1', 'chr7'],
    ['chr1', 'chr7'],
  ])
})

// Two passes of a circular amplicon at one locus, told apart only by where
// each sits in the read. Keyed on the locus alone, the dedup that folds a
// fetched record into its SA-tag twin collapsed them into one segment.
function circlePassRead(name: string, pass: number) {
  const firstPass = pass === 0
  return new SimpleFeature({
    uniqueId: `${name}/${pass}`,
    name,
    refName: 'chr1',
    start: 1000,
    end: 1100,
    strand: 1,
    CIGAR: firstPass ? '100M100S' : '100S100M',
    flags: firstPass ? 0 : 2048,
    tags: {
      SA: firstPass
        ? 'chr1,1001,+,100S100M,60,0;'
        : 'chr1,1001,+,100M100S,60,0;',
    },
  })
}

test('a read circling one locus keeps the junction between its passes', () => {
  const data = fetchResult([
    circlePassRead('r1', 0),
    circlePassRead('r1', 1),
    circlePassRead('r2', 0),
    circlePassRead('r2', 1),
  ])
  const arcs = splitArcs([new Map([[0, data]])], regions)
  expect(arcs.map(a => [a.p1Ref, a.p2Ref])).toEqual([
    ['chr1', 'chr1'],
    ['chr1', 'chr1'],
  ])
})

// A read that folds back on chr1: forward over 1000-1100, then reverse over
// 1150-1250. Its forward record is fetched cut to its last 50 bases, as a clip
// trimmed to a window leaves it, while the reverse record's SA tag still names
// it whole. Unmatched, the two descriptions became two pieces, and the read
// joined itself in a duplication-type junction to the cut edge.
function foldBackRead(name: string, trimmed: boolean) {
  return [
    new SimpleFeature({
      uniqueId: `${name}/fwd`,
      name,
      refName: 'chr1',
      start: trimmed ? 1050 : 1000,
      end: 1100,
      strand: 1,
      CIGAR: trimmed ? '50H50M100H' : '100M100S',
      flags: 0,
      tags: { SA: 'chr1,1151,-,100M100S,60,0;' },
    }),
    new SimpleFeature({
      uniqueId: `${name}/rev`,
      name,
      refName: 'chr1',
      start: 1150,
      end: 1250,
      strand: -1,
      CIGAR: '100M100S',
      flags: 2048 | 16,
      tags: { SA: 'chr1,1001,+,100M100S,60,0;' },
    }),
  ]
}

test('a record trimmed after alignment chains as the piece its SA twin names', () => {
  const arcsOf = (trimmed: boolean) =>
    splitArcs(
      [new Map([[0, fetchResult(foldBackRead('r1', trimmed))]])],
      regions,
    ).map(a => [a.p1Bp, a.p2Bp])
  expect(arcsOf(true)).toEqual([[1100, 1250]])
  expect(arcsOf(true)).toEqual(arcsOf(false))
})

// COLO829's der(3) fold-back: forward on chr1 to 1100, through pieces of chr12
// and chr10, then reverse on chr1 from 1250. Neither join is on chr1, so each
// draws a tick there, and the read's path between them draws one arc of its
// own, which no junction count includes.
function detourRead(name: string, insert: string, insertAt = 5001) {
  const pieces = [
    `chr1,1001,+,100M300S,60,0`,
    `${insert},${insertAt},+,100S100M200S,60,0`,
    `chr10,7001,-,200S100M100S,60,0`,
    `chr1,1151,-,100M300S,60,0`,
  ]
  const sa = (own: number) => `${pieces.filter((_, i) => i !== own).join(';')};`
  return [
    new SimpleFeature({
      uniqueId: `${name}/fwd`,
      name,
      refName: 'chr1',
      start: 1000,
      end: 1100,
      strand: 1,
      CIGAR: '100M300S',
      flags: 0,
      tags: { SA: sa(0) },
    }),
    new SimpleFeature({
      uniqueId: `${name}/rev`,
      name,
      refName: 'chr1',
      start: 1150,
      end: 1250,
      strand: -1,
      CIGAR: '100M300S',
      flags: 2048 | 16,
      tags: { SA: sa(3) },
    }),
  ]
}

test('a read leaving for other chromosomes and coming back draws one arc for its path', () => {
  const pathArcs = (insert: string, interchrom?: 'exclude') =>
    collectPendingArcs(
      groupLaneReadsByName(
        [['', new Map([[0, fetchResult(detourRead('r1', insert))]])] as const],
        regions,
      ),
      { filter: { interchrom }, canonicalRefName: adapterRefNameText },
    )
      .filter(a => a.isSplit && a.skippedPieces)
      .map(a => [a.p1Bp, a.p2Bp])
  expect(pathArcs('chr12')).toEqual([[1100, 1250]])
  // naming the pieces it skips, in read order
  expect(
    collectPendingArcs(
      groupLaneReadsByName(
        [['', new Map([[0, fetchResult(detourRead('r1', 'chr12'))]])] as const],
        regions,
      ),
      { filter: {}, canonicalRefName: adapterRefNameText },
    ).flatMap(a => (a.isSplit && a.skippedPieces) || []),
  ).toEqual([
    { refName: 'chr12', start: 5000, end: 5100 },
    { refName: 'chr10', start: 7000, end: 7100 },
  ])
  // with the joins to other chromosomes filtered out, so is the path
  expect(pathArcs('chr12', 'exclude')).toEqual([])
  // a hidden piece on chr1 itself draws its own arcs out and back
  expect(pathArcs('chr1')).toEqual([])
})

test('reads taking one path fold into one arc naming the pieces they all skip', () => {
  const { byGroup } = computeArcsByGroup(
    new Map([
      [
        '',
        new Map([
          [
            0,
            fetchResult([
              ...detourRead('r1', 'chr12'),
              ...detourRead('r2', 'chr12', 5031),
            ]),
          ],
        ]),
      ],
    ]),
    { displayed: regions, loaded: regions },
    {},
  )
  const data = byGroup.get('')!.get(0)!
  const paths = data.arcSkippedPieces.flatMap((pieces, i) =>
    pieces ? [{ support: data.arcSupport[i], pieces }] : [],
  )
  expect(paths).toEqual([
    {
      support: 2,
      pieces: [
        { refName: 'chr12', start: 5000, end: 5130 },
        { refName: 'chr10', start: 7000, end: 7100 },
      ],
    },
  ])
})

// Both mates share a QNAME, so they land in one bucket; chained together, read2
// would join read1's chain through a split junction no molecule has.
function pairedSplitFragment(name: string, start: number) {
  return [
    new SimpleFeature({
      uniqueId: `${name}/1`,
      name,
      refName: 'chr1',
      start,
      end: start + 100,
      strand: 1,
      CIGAR: '100M50S',
      flags: SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
      tags: { SA: 'chr7,5000,+,100S50M,60,0;' },
    }),
    new SimpleFeature({
      uniqueId: `${name}/2`,
      name,
      refName: 'chr1',
      start: start + 200,
      end: start + 300,
      strand: -1,
      CIGAR: '100M',
      flags: SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
      tags: {},
    }),
  ]
}

test('a paired read chains each mate on its own', () => {
  const data = fetchResult([
    ...pairedSplitFragment('f1', 1000),
    ...pairedSplitFragment('f2', 1003),
  ])
  const arcs = splitArcs([new Map([[0, data]])], regions)
  expect(arcs.map(a => [a.p1Ref, a.p2Ref])).toEqual([
    ['chr1', 'chr7'],
    ['chr1', 'chr7'],
  ])
})
