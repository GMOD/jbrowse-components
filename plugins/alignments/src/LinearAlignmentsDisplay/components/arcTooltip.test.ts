import {
  formatBandLocation,
  formatLocationRange,
  namesToBlock,
} from '@jbrowse/alignments-core'
import {
  getClip,
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_MATE_REVERSE,
  SAM_FLAG_PAIRED,
  SAM_FLAG_REVERSE,
} from '@jbrowse/cigar-utils'

import {
  ARC_COLOR_SPLIT_INSERTION,
  ARC_COLOR_SPLIT_INV_LL,
} from '../../features/arcs/arcColors.ts'
import {
  ARC_SHAPE_ARC,
  ARC_SHAPE_FLAT,
  ARC_SHAPE_FLAT_SPLIT,
} from '../../features/arcs/shapes.ts'
import { computeJunctions } from '../../features/junctions/compute.ts'
import { mergeJunctions } from '../../features/junctions/junctions.ts'
import {
  computeSplitJunctions,
  fetchedSplitSegments,
} from '../../features/junctions/splitJunctions.ts'
import { nextRefsToTable } from '../../shared/readNextRefs.ts'
import { pileupDataFromSamRecords } from '../samRecord.fixture.ts'
import {
  createTestAlignmentsDisplay,
  oneReadWithInterchromMate,
  oneReadWithMate,
} from '../testUtils.ts'
import {
  formatArcLineTooltip,
  formatArcTooltip,
  formatJunctionTooltip,
  skippedPartsText,
  supportLabel,
} from './tooltipUtils.ts'

import type { WorkerPileupData } from '../../RenderAlignmentDataRPC/types.ts'
import type { ArcHit, TickHit } from '../../features/arcs/bandFeed.ts'

function hit(
  support: number,
  {
    x1 = 1000,
    x2 = 2000,
    spanBp = 500,
    shapeType = ARC_SHAPE_ARC,
    bases = [x1, x2] as const,
    endRefName,
  }: {
    x1?: number
    x2?: number
    spanBp?: number
    shapeType?: number
    bases?: readonly [number, number]
    endRefName?: string
  } = {},
): ArcHit {
  return {
    kind: 'arc',
    x1,
    x2,
    support,
    colorType: 0,
    shapeType,
    spanBp,
    bases,
    ...(endRefName === undefined ? {} : { endRefName }),
  }
}

describe('formatArcTooltip', () => {
  test('reports the arc, ordered left to right whichever mate came first', () => {
    const payload = formatArcTooltip(
      hit(12, { x1: 2000, x2: 1000, bases: [1999, 1000] }),
      'chr1',
      'Long insert',
    )
    expect(payload.support).toBe(12)
    expect(payload.category).toBe('Long insert')
    expect([payload.start, payload.end]).toEqual([1000, 2000])
  })

  test('the flat read-cloud line reports the insert size it plots', () => {
    // A curve's Y is the genomic radius, which just restates the span above it.
    expect(
      formatArcTooltip(hit(2, { shapeType: ARC_SHAPE_FLAT }), 'chr1', undefined)
        .insertSize,
    ).toBe(500)
    expect(
      formatArcTooltip(hit(2), 'chr1', undefined).insertSize,
    ).toBeUndefined()
  })

  // The shape the old `isFlatArcShape` gate got wrong. Both flat variants DRAW
  // as a bar, which is what that predicate is for, but only the mate link has a
  // template length: `computeArcShape` gives a split junction
  // `spanBp = |p2Bp - p1Bp|`, which is the span already on the Location and
  // Distance lines. So the row was the same number twice, the second time under
  // a name a split read cannot carry.
  test('a split junction has no insert size — its span is the breakpoint gap', () => {
    const split = {
      ...hit(4, {
        x1: 1000,
        x2: 2700,
        spanBp: 1700,
        shapeType: ARC_SHAPE_FLAT_SPLIT,
      }),
      colorType: ARC_COLOR_SPLIT_INV_LL,
    }
    const payload = formatArcTooltip(split, 'chr1', 'Split inversion')
    expect(payload.insertSize).toBeUndefined()
    // And the thing it would have reported is precisely the span it already
    // shows, which is why the duplicate row read as a real second measurement.
    expect(payload.end - payload.start).toBe(1700)
  })

  test('an insertion split arc omits the distance, which is no insertion size', () => {
    const insertion = {
      ...hit(4, {
        x1: 10001201,
        x2: 10001215,
        shapeType: ARC_SHAPE_FLAT_SPLIT,
      }),
      colorType: ARC_COLOR_SPLIT_INSERTION,
    }
    const inversion = {
      ...hit(4, { shapeType: ARC_SHAPE_FLAT_SPLIT }),
      colorType: ARC_COLOR_SPLIT_INV_LL,
    }
    expect(
      formatArcTooltip(insertion, 'chr20', 'Split read (insertion)')
        .omitDistance,
    ).toBe(true)
    expect(
      formatArcTooltip(inversion, 'chr1', 'Split inversion').omitDistance,
    ).toBeUndefined()
  })

  test('reports the true insert size, not the jittered Y it draws at', () => {
    // Read cloud scales a line's Y by a deterministic factor in [0.92, 1.08] so
    // coincident pairs separate on screen. Reading that position back reported
    // a 10,000bp template as 9,270bp — reproducibly, since the factor hashes
    // the endpoints, so it looked like a real number rather than a drawing
    // artifact. The hit no longer carries the drawn position at all, so this
    // now pins that `spanBp` is what survives to the tooltip.
    const jittered = hit(1, { spanBp: 10000, shapeType: ARC_SHAPE_FLAT })
    expect(formatArcTooltip(jittered, 'chr1', undefined).insertSize).toBe(10000)
  })

  // The two feet of an interchromosomal arc are not on one number line, so the
  // ordering the first test pins is exactly wrong here: `min`/`max` over the two
  // bp is a locstring naming one chromosome and a coordinate from the other. It
  // only became reachable when such a connection started drawing as an arc
  // rather than as two ticks, and a tick's hover carried the partner refName as
  // the one fact it was worth more than an arc's for.
  test('an interchromosomal arc reports two positions, in their own order', () => {
    const payload = formatArcTooltip(
      hit(26, { x1: 23290313, x2: 130853964, endRefName: 'chr9' }),
      'chr22',
      'Interchromosomal',
    )
    expect(payload.endRefName).toBe('chr9')
    // NOT swapped to ascending: `start` belongs to chr22 and `end` to chr9, so
    // ordering them would file each coordinate under the other's chromosome.
    expect([payload.start, payload.end]).toEqual([23290313, 130853964])
    // And no distance, which across two chromosomes is a subtraction of two
    // unrelated number lines.
    expect(payload.insertSize).toBeUndefined()
  })

  test('a same-chromosome arc is unaffected by an equal endRefName', () => {
    // The overlay hands the far foot's refName through for every cross-region
    // arc, most of which are on ONE chromosome — two windows either side of a
    // breakpoint. Those must keep reading as a range.
    const payload = formatArcTooltip(
      hit(3, { x1: 2000, x2: 1000, bases: [1999, 1000], endRefName: 'chr1' }),
      'chr1',
      undefined,
    )
    expect(payload.endRefName).toBeUndefined()
    expect([payload.start, payload.end]).toEqual([1000, 2000])
  })

  test("a path arc names the pieces it skips, as the pileup connector's hover does", () => {
    const skippedPieces = [
      { refName: 'chr12', start: 5000, end: 5100 },
      { refName: 'chr10', start: 7000, end: 7100 },
    ]
    expect(
      formatArcTooltip({ ...hit(2), skippedPieces }, 'chr3', undefined)
        .skippedParts,
    ).toBe(
      skippedPieces
        .map(p => formatLocationRange(p.refName, p.start, p.end))
        .join(', '),
    )
    expect(
      formatArcTooltip(hit(2), 'chr3', undefined).skippedParts,
    ).toBeUndefined()
  })
})

describe('skippedPartsText', () => {
  test('names the first three pieces and counts the rest', () => {
    const pieces = [1, 2, 3, 4, 5].map(i => ({
      refName: `chr${i}`,
      start: 0,
      end: 100,
    }))
    const loci = pieces.map(p => formatLocationRange(p.refName, 0, 100))
    expect(skippedPartsText(pieces)).toBe(
      `${loci.slice(0, 3).join(', ')} and 2 more`,
    )
    expect(skippedPartsText(pieces.slice(0, 3))).toBe(
      loci.slice(0, 3).join(', '),
    )
  })
})

// The tick's own hover, and the half of it that is not the mark's content.
// Naming the mate chromosome is what a tick exists to say, and it stops being
// enough the moment that chromosome is ON SCREEN: the reader looks across, sees
// arcs landing in the partner window, and has nothing telling them these reads
// land outside it. That is the ordinary case now — one donor reaching an
// acceptor the frame shows and others it does not.
describe('formatArcLineTooltip', () => {
  const hit = {
    kind: 'tick' as const,
    index: 0,
    bp: 23290412,
    support: 37,
    partnerRefNames: ['chr9'],
    partnerLoci: [
      {
        refName: 'chr9',
        support: 37,
        base: 130_780_368,
        nearBase: 23290412,
        split: false,
      },
    ],
  }

  test('says the partner is off view in arc mode', () => {
    const payload = formatArcLineTooltip(hit, 'chr22', true)
    expect(payload.partnerOffView).toBe(true)
    expect(payload.partnerRefNames).toEqual(['chr9'])
    expect(payload.partnerLoci).toEqual(hit.partnerLoci)
    expect(payload.support).toBe(37)
  })

  // Read cloud ticks EVERY interchromosomal connection, displayed partner or
  // not, because the cloud's Y axis is insert size and a translocation has
  // none. So the claim that is safe in arc mode is false here, and the caller
  // reads the same setting `resolveArcs` branches on rather than assuming.
  test('makes no such claim in read-cloud mode', () => {
    expect(formatArcLineTooltip(hit, 'chr22', false).partnerOffView).toBe(false)
  })

  test('a single-family tick prints one unlabelled base', () => {
    const second = { ...hit.partnerLoci[0]!, base: 130_790_000, support: 2 }
    expect(
      formatArcLineTooltip(
        { ...hit, partnerLoci: [...hit.partnerLoci, second] },
        'chr22',
        true,
      ).locations,
    ).toEqual([{ base: 23290412 }])
  })
})

// One region's per-read band, hovered: every arc and tick it draws, printed as
// its tooltip prints the two ends. ctgA is fetched; ctgB is displayed beside it
// when `withCtgB`, fetched only if `ctgB` holds reads.
function perReadHovers({
  ctgA,
  ctgB,
  withCtgB = true,
}: {
  ctgA: WorkerPileupData
  ctgB?: WorkerPileupData
  withCtgB?: boolean
}) {
  const { display } = createTestAlignmentsDisplay({
    config: {
      readConnections: { show: true },
      filter: [{ field: 'breakpoint.reads', gte: 1 }],
    },
    view: { bpPerPx: 40, offsetPx: 0 },
    regions: [
      { refName: 'ctgA', groups: [{ data: ctgA }] },
      ...(withCtgB
        ? [{ refName: 'ctgB', groups: [{ data: ctgB ?? {} }] }]
        : []),
    ],
  })
  return [...display.themed.sourceSections[0]!.arcFeeds.values()].flatMap(
    feed =>
      [...feed.tickHits, ...feed.crossLinkHits].map(hit =>
        hit.kind === 'tick' ? tickEnds(hit) : arcEnds(hit),
      ),
  )
}

function tickEnds(hit: TickHit) {
  const tick = formatArcLineTooltip(hit, 'ctgA', true)
  const far = tick.partnerLoci[0]!
  const [near] = tick.locations
  return `${formatBandLocation('ctgA', near!.base)} ↔ ${formatBandLocation(far.refName, far.base)}`
}

function arcEnds(hit: ArcHit) {
  const arc = formatArcTooltip(hit, 'ctgA', undefined)
  return `${formatBandLocation('ctgA', arc.start)} ↔ ${formatBandLocation(arc.endRefName ?? 'ctgA', arc.end)}`
}

// One split read leaving ctgA and entering ctgB, as each family's producer
// places its ends: the junctions band through `computeSplitJunctions` and
// `mergeJunctions`, the per-read arc and tick through the arc pass.
describe('a join between two chromosomes', () => {
  function record(s1: number, s2: number) {
    const trailing = s2 === 1 ? '200S200M' : '200M200S'
    return {
      name: 'splitRead',
      flag: s1 === 1 ? 0 : SAM_FLAG_REVERSE,
      strand: s1,
      pos: 4001,
      CIGAR: s1 === 1 ? '200M200S' : '200S200M',
      SA: `ctgB,6001,${s2 === 1 ? '+' : '-'},${trailing},60,0;`,
    }
  }

  function splitRead(s1: number, s2: number) {
    return pileupDataFromSamRecords([record(s1, s2)])
  }

  function aggregate(s1: number, s2: number) {
    const { name, flag, strand, CIGAR, SA } = record(s1, s2)
    const records = {
      features: [
        {
          id: 0,
          start: 4000,
          end: 4200,
          flags: flag,
          mapq: 60,
          insertSize: 0,
          pairOrientation: 0,
          strand,
        },
      ],
      suppAlignments: [SA],
      clipAtStart: [getClip(CIGAR, strand)],
      alignedBases: [200],
      readNames: namesToBlock([name]),
    }
    const splitJunctions = computeSplitJunctions({
      refName: 'ctgA',
      ...records,
      fetched: fetchedSplitSegments([records]),
    })
    const merged = mergeJunctions(
      [
        {
          refName: 'ctgA',
          data: computeJunctions([], undefined, splitJunctions),
        },
      ],
      { minReads: 0 },
    )
    return [...merged.values()].map(junction => {
      const { start, end, endRefName } = formatJunctionTooltip(junction, [])
      return `${formatBandLocation('ctgA', start)} ↔ ${formatBandLocation(endRefName ?? 'ctgA', end)}`
    })
  }

  test.each([
    [1, 1, 'ctgA:4,200 ↔ ctgB:6,001'],
    [1, -1, 'ctgA:4,200 ↔ ctgB:6,200'],
    [-1, 1, 'ctgA:4,001 ↔ ctgB:6,001'],
    [-1, -1, 'ctgA:4,001 ↔ ctgB:6,200'],
  ])(
    'the aggregate arc, the per-read arc and its tick print one base at each end, strands %i %i',
    (s1, s2, location) => {
      expect(aggregate(s1, s2)).toEqual([location])
      expect(perReadHovers({ ctgA: splitRead(s1, s2) })).toEqual([location])
      expect(
        perReadHovers({ ctgA: splitRead(s1, s2), withCtgB: false }),
      ).toEqual([location])
    },
  )
})

// A pair's end is its read's outermost base. A fetched mate's is known; an
// unfetched mate is known only by PNEXT, its leftmost base, which is the one
// base it is sure to hold whichever strand it reads.
describe('a mate link between two chromosomes', () => {
  // ctgA:1,001-1,100 forward, its mate at ctgB:2,001-2,100.
  const read = (mateReverse: boolean) => ({
    ...oneReadWithInterchromMate({
      mateRefName: 'ctgB',
      mateBp: 2000,
      mateReverse,
    }),
    readFlags: new Uint16Array([
      SAM_FLAG_PAIRED |
        SAM_FLAG_FIRST_IN_PAIR |
        (mateReverse ? SAM_FLAG_MATE_REVERSE : 0),
    ]),
  })
  const mate = (mateReverse: boolean) => ({
    ...oneReadWithInterchromMate({
      mateRefName: 'ctgA',
      mateBp: 1000,
      strand: mateReverse ? -1 : 1,
    }),
    readKeys: ['r1'],
    readPositions: new Uint32Array([2000, 2100]),
    readFlags: new Uint16Array([
      SAM_FLAG_PAIRED | (mateReverse ? SAM_FLAG_REVERSE : 0),
    ]),
  })

  test.each([
    [false, 'ctgA:1,001 ↔ ctgB:2,001'],
    [true, 'ctgA:1,001 ↔ ctgB:2,100'],
  ])('a fetched mate, reverse %s, prints its outermost base', (rev, where) => {
    expect(perReadHovers({ ctgA: read(rev), ctgB: mate(rev) })).toEqual([where])
  })

  test.each([false, true])(
    'an unfetched mate, reverse %s, prints PNEXT on the arc and the tick',
    rev => {
      const where = 'ctgA:1,001 ↔ ctgB:2,001'
      expect(perReadHovers({ ctgA: read(rev) })).toEqual([where])
      expect(perReadHovers({ ctgA: read(rev), withCtgB: false })).toEqual([
        where,
      ])
    },
  )
})

// A pair within one reference prints a range, from the base its read holds to
// the base its mate holds: a fetched mate's outermost, an unfetched one's PNEXT.
describe('a mate link within one reference', () => {
  // ctgA:1,001-1,100, forward unless `readReverse`, its mate at
  // ctgA:3,001-3,100, fetched or not.
  const reads = (
    mateReverse: boolean,
    fetched: boolean,
    readReverse = false,
  ) => {
    const read = oneReadWithMate(3000)
    const readFlag =
      SAM_FLAG_PAIRED |
      SAM_FLAG_FIRST_IN_PAIR |
      (readReverse ? SAM_FLAG_REVERSE : 0) |
      (mateReverse ? SAM_FLAG_MATE_REVERSE : 0)
    return fetched
      ? {
          ...read,
          readKeys: ['r0', 'r1'],
          ...namesToBlock(['readA', 'readA']),
          readPositions: new Uint32Array([1000, 1100, 3000, 3100]),
          readFlags: new Uint16Array([
            readFlag,
            SAM_FLAG_PAIRED |
              (mateReverse ? SAM_FLAG_REVERSE : 0) |
              (readReverse ? SAM_FLAG_MATE_REVERSE : 0),
          ]),
          readMapqs: new Uint8Array([60, 60]),
          readStrands: new Int8Array([
            readReverse ? -1 : 1,
            mateReverse ? -1 : 1,
          ]),
          readInsertSizes: new Float32Array([2100, -2100]),
          readPairOrientations: new Uint8Array([1, 1]),
          ...nextRefsToTable(['ctgA', 'ctgA']),
          readNextPositions: new Uint32Array([3000, 1000]),
        }
      : { ...read, readFlags: new Uint16Array([readFlag]) }
  }

  function arcHovers(ctgA: WorkerPileupData) {
    const { display } = createTestAlignmentsDisplay({
      config: { readConnections: { show: true } },
      view: { bpPerPx: 40, offsetPx: 0 },
      regions: [{ refName: 'ctgA', groups: [{ data: ctgA }] }],
    })
    return [...display.themed.sourceSections[0]!.arcFeeds.values()].flatMap(
      feed =>
        feed.linkHits.flatMap(hit =>
          hit.kind === 'arc' ? [formatArcTooltip(hit, 'ctgA', undefined)] : [],
        ),
    )
  }

  const hovers = (ctgA: WorkerPileupData) =>
    arcHovers(ctgA).map(arc => formatLocationRange('ctgA', arc.start, arc.end))

  // The Distance row, the inclusive length of the printed range: TLEN for FR.
  test.each([
    [false, false, 2001],
    [false, true, 2100],
    [true, false, 1902],
    [true, true, 2001],
  ])(
    'a read reverse %s and its mate reverse %s are %d bp apart',
    (readReverse, mateReverse, distance) => {
      expect(
        arcHovers(reads(mateReverse, true, readReverse)).map(
          arc => arc.end - arc.start,
        ),
      ).toEqual([distance])
    },
  )

  test.each([
    [false, 'ctgA:1,001-3,001'],
    [true, 'ctgA:1,001-3,100'],
  ])('a fetched mate, reverse %s, prints its outermost base', (rev, where) => {
    expect(hovers(reads(rev, true))).toEqual([where])
  })

  test.each([false, true])(
    'an unfetched mate, reverse %s, prints PNEXT',
    rev => {
      expect(hovers(reads(rev, false))).toEqual(['ctgA:1,001-3,001'])
    },
  )
})

describe('supportLabel', () => {
  test('is singular at one read and plural above it', () => {
    expect(supportLabel(1)).toBe('Supported by 1 read')
    expect(supportLabel(2)).toBe('Supported by 2 reads')
    expect(supportLabel(1234)).toBe('Supported by 1,234 reads')
  })
})
