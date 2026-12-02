import { formatBandLocation } from '@jbrowse/alignments-core'
import { connectionEndpointBps } from '@jbrowse/cigar-utils'

import {
  ARC_COLOR_SPLIT_INSERTION,
  ARC_COLOR_SPLIT_INV_LL,
} from '../../features/arcs/arcColors.ts'
import {
  ARC_SHAPE_ARC,
  ARC_SHAPE_FLAT,
  ARC_SHAPE_FLAT_SPLIT,
} from '../../features/arcs/shapes.ts'
import { crossJoin } from '../../features/junctions/splitJunctions.ts'
import {
  formatArcLineTooltip,
  formatArcTooltip,
  formatJunctionTooltip,
  supportLabel,
} from './tooltipUtils.ts'

import type { ArcHit } from '../../features/arcs/bandFeed.ts'

function hit(
  support: number,
  {
    x1 = 1000,
    x2 = 2000,
    spanBp = 500,
    shapeType = ARC_SHAPE_ARC,
  }: {
    x1?: number
    x2?: number
    spanBp?: number
    shapeType?: number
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
  }
}

describe('formatArcTooltip', () => {
  test('reports the arc, ordered left to right whichever mate came first', () => {
    const payload = formatArcTooltip(
      hit(12, { x1: 2000, x2: 1000 }),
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
    const split = hit(4, {
      x1: 1000,
      x2: 2700,
      spanBp: 1700,
      shapeType: ARC_SHAPE_FLAT_SPLIT,
    })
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
      hit(26, { x1: 23290313, x2: 130853964 }),
      'chr22',
      'Interchromosomal',
      { endRefName: 'chr9', feet: [1, 1], split: true },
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
      hit(3, { x1: 2000, x2: 1000 }),
      'chr1',
      undefined,
      { endRefName: 'chr1', feet: [-1, 1], split: true },
    )
    expect(payload.endRefName).toBeUndefined()
    expect([payload.start, payload.end]).toEqual([1000, 2000])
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
    foot: 1,
    split: true,
    support: 37,
    partnerRefNames: ['chr9'],
    partnerLoci: [
      {
        refName: 'chr9',
        bp: 130_780_368,
        support: 37,
        foot: 1,
        split: true,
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
})

// One split read leaving chr3 and entering chr10, as each family's producer
// places its ends: the junctions band through `crossJoin`, the per-read arc
// through `connectionEndpointBps`.
describe('a join between two chromosomes', () => {
  const pieces = (s1: number, s2: number) =>
    [
      { start: 25_358_800, end: 25_359_000, strand: s1, clip: 0 },
      { start: 58_717_500, end: 58_717_700, strand: s2, clip: 200 },
    ].map(p => ({ ...p, alignedBases: 200 }))

  function printed(s1: number, s2: number) {
    const [a, b] = pieces(s1, s2)
    const { bp1, foot1, bp2, foot2 } = crossJoin(a!, b!)!
    const aggregate = formatJunctionTooltip({
      refName: 'chr3',
      start: bp1,
      endRefName: 'chr10',
      end: bp2,
      feet: [foot1, foot2],
      count: 1,
      fwd: 0,
      rev: 0,
      strand: 0,
      motif: 0,
      kind: 'splitInterchrom',
      split: undefined,
      splitFraction: undefined,
    })
    const ends = connectionEndpointBps({
      s1,
      start1: a!.start,
      end1: a!.end,
      s2,
      start2: b!.start,
      end2: b!.end,
      isSplit: true,
    })
    const arc = formatArcTooltip(
      { ...hit(1), x1: ends.bp1, x2: ends.bp2 },
      'chr3',
      'Interchromosomal',
      { endRefName: 'chr10', feet: [ends.dir1, ends.dir2], split: true },
    )
    const tick = formatArcLineTooltip(
      {
        kind: 'tick',
        bp: ends.bp1,
        foot: ends.dir1,
        split: true,
        support: 1,
        partnerRefNames: ['chr10'],
        partnerLoci: [
          {
            refName: 'chr10',
            bp: ends.bp2,
            foot: ends.dir2,
            split: true,
            support: 1,
          },
        ],
      },
      'chr3',
      true,
    )
    return [
      [aggregate.start, aggregate.end],
      [arc.start, arc.end],
      [tick.position, tick.partnerLoci[0]!.bp],
    ].map(
      ([start, end]) =>
        `${formatBandLocation('chr3', start!)} ↔ ${formatBandLocation('chr10', end!)}`,
    )
  }

  test.each([
    [1, 1, 'chr3:25,359,000 ↔ chr10:58,717,501'],
    [1, -1, 'chr3:25,359,000 ↔ chr10:58,717,700'],
    [-1, 1, 'chr3:25,358,801 ↔ chr10:58,717,501'],
    [-1, -1, 'chr3:25,358,801 ↔ chr10:58,717,700'],
  ])(
    'the aggregate arc, the per-read arc and its tick print one base at each end, strands %i %i',
    (s1, s2, location) => {
      expect(printed(s1, s2)).toEqual([location, location, location])
    },
  )

  // A pair's end is its read's outer edge, its foot pointing away from the
  // read (`pairOuterDir`): a forward read at [1000, 1150) and a reverse mate
  // at [5000, 5150) print their own outermost bases.
  test('a mate link prints the outermost base of each read', () => {
    const arc = formatArcTooltip(
      { ...hit(1), x1: 1000, x2: 5150 },
      'chr3',
      'Interchromosomal',
      { endRefName: 'chr10', feet: [-1, 1], split: false },
    )
    expect(
      `${formatBandLocation('chr3', arc.start)} ↔ ${formatBandLocation('chr10', arc.end)}`,
    ).toBe('chr3:1,001 ↔ chr10:5,150')
  })
})

describe('supportLabel', () => {
  test('is singular at one read and plural above it', () => {
    expect(supportLabel(1)).toBe('Supported by 1 read')
    expect(supportLabel(2)).toBe('Supported by 2 reads')
    expect(supportLabel(1234)).toBe('Supported by 1,234 reads')
  })
})
