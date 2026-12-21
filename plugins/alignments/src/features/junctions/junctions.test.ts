import { junctionData } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { junctionFilterOf, mergeFilter } from '../../shared/alignmentsFilter.ts'
import {
  joinEnds,
  junctionKey,
  mergeJunctions,
  stripJunctionKeys,
} from './junctions.ts'
import { SPLICE_MOTIF_NON_CANONICAL } from './motif.ts'

import type { JunctionsPlacement } from '../../LinearAlignmentsDisplay/constants.ts'
import type { JunctionRecord } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import type { CategoryFilter, JunctionFilter } from '../../shared/types.ts'
import type { RegionJunctions } from './junctions.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

// [start, end, count] per junction, plus whatever this test cares about of the
// raw strand votes and the two motif halves. An absent dinucleotide is an end
// this region's sequence window did not cover.
type JunctionDetail = Omit<JunctionRecord, 'start' | 'end' | 'count'>
type Spec = [number, number, number] | [number, number, number, JunctionDetail]

const keep = (minReads = 0, nonCanonical?: CategoryFilter): JunctionFilter => ({
  minReads,
  nonCanonical,
})

function region(refName: string, junctions: Spec[]): RegionJunctions {
  return {
    refName,
    data: junctionData(
      junctions.map(([start, end, count, detail]) => ({
        start,
        end,
        count,
        ...detail,
      })),
    ),
  }
}

function down(regions: RegionJunctions[], mode: JunctionsPlacement, min = 0) {
  return stripJunctionKeys(mergeJunctions(regions, keep(min)).values(), mode)
}

// Two interleaving junctions, the second thinly supported.
const CROSSING: Spec[] = [
  [100, 500, 20],
  [300, 700, 2],
]

// A split read leaving chrA at 20,000 over the arm to its left and entering
// chrB at 3,000 over the arm to its right, as the region on each end ships it:
// from its own breakend, the partner's refName as the SA tag spells it.
function joinFrom(
  here: 'chrA' | 'chrB',
  count: number,
  depth: number,
  feet: [number, number] = [-1, 1],
  partnerSpelling: (refName: string) => string = name => name,
) {
  return here === 'chrA'
    ? region('chrA', [
        [
          20_000,
          3000,
          count,
          {
            kind: 'splitInterchrom',
            endRefName: partnerSpelling('chrB'),
            feet,
            depth,
          },
        ],
      ])
    : region('chrB', [
        [
          3000,
          20_000,
          count,
          {
            kind: 'splitInterchrom',
            endRefName: partnerSpelling('chrA'),
            feet: [feet[1], feet[0]],
            depth,
          },
        ],
      ])
}

describe('a split read joining two chromosomes', () => {
  test('merges the copy from each end into one junction, the lesser refName first, each foot with its end', () => {
    const merged = [
      ...mergeJunctions(
        [joinFrom('chrB', 4, 12), joinFrom('chrA', 6, 30)],
        keep(),
      ).values(),
    ]
    expect(merged).toEqual([
      expect.objectContaining({
        refName: 'chrA',
        start: 20_000,
        endRefName: 'chrB',
        end: 3000,
        feet: [-1, 1],
        count: 6,
        kind: 'splitInterchrom',
        splitFraction: 6 / 30,
      }),
    ])
    expect(merged[0]!.key).toBe(junctionKey(merged[0]!))
    expect(merged[0]!.key).toBe('chrA:20000:chrB:3000:splitInterchrom:-1:1')
  })

  test('names the partner as the assembly names it, so both copies meet', () => {
    const merged = mergeJunctions(
      [
        joinFrom('chrA', 6, 30, [-1, 1], name => name.replace('chr', '')),
        joinFrom('chrB', 6, 30, [-1, 1], name => name.replace('chr', '')),
      ],
      keep(),
      name => `chr${name}`,
    )
    expect([...merged.keys()]).toEqual([
      'chrA:20000:chrB:3000:splitInterchrom:-1:1',
    ])
  })

  test('keeps the joins of two orientations at one pair of breakends apart', () => {
    const merged = mergeJunctions(
      [joinFrom('chrA', 6, 30, [-1, 1]), joinFrom('chrA', 3, 30, [-1, -1])],
      keep(),
    )
    expect([...merged.values()].map(j => j.feet)).toEqual([
      [-1, 1],
      [-1, -1],
    ])
  })

  test('takes the 1% split floor on the deepest of its feet', () => {
    const filter = junctionFilterOf(mergeFilter([]))
    expect(
      mergeJunctions(
        [joinFrom('chrA', 2, 150), joinFrom('chrB', 2, 250)],
        filter,
      ).size,
    ).toBe(0)
    expect(
      mergeJunctions(
        [joinFrom('chrA', 2, 150), joinFrom('chrB', 2, 190)],
        filter,
      ).size,
    ).toBe(1)
  })

  test("counts it from the copy at its start, the end lending its foot's depth", () => {
    expect(
      [
        ...mergeJunctions(
          [joinFrom('chrA', 4, 30), joinFrom('chrB', 6, 300)],
          keep(),
        ).values(),
      ].map(j => [j.count, j.splitFraction]),
    ).toEqual([[4, 4 / 300]])
  })

  test('counts it from the copy at its end where no region holds the start', () => {
    expect(
      [...mergeJunctions([joinFrom('chrB', 6, 300)], keep()).values()].map(
        j => [j.refName, j.start, j.endRefName, j.end, j.count],
      ),
    ).toEqual([['chrA', 20_000, 'chrB', 3000, 6]])
  })

  test('files it in the lane holding its start, on the deeper foot of either lane', () => {
    const forward = [joinFrom('chrA', 4, 30)]
    const reverse = [joinFrom('chrB', 4, 300)]
    const joins = joinEnds([...forward, ...reverse])
    expect(
      [...mergeJunctions(forward, keep(), undefined, joins).values()].map(j => [
        j.count,
        j.splitFraction,
      ]),
    ).toEqual([[4, 4 / 300]])
    expect(mergeJunctions(reverse, keep(), undefined, joins).size).toBe(0)
  })

  test('stands up under auto, crossing nothing, and hangs under below', () => {
    // as bare numbers 100 < 400 < 500 < 600 interleave, but 600 is on chrB
    const regions = [
      region('chrA', [
        [100, 500, 20],
        [
          400,
          600,
          6,
          { kind: 'splitInterchrom', endRefName: 'chrB', feet: [-1, 1] },
        ],
      ]),
    ]
    expect(down(regions, 'auto').size).toBe(0)
    expect(down(regions, 'below').size).toBe(2)
  })
})

describe('mergeJunctions', () => {
  test('collapses the copies each region re-emits of one junction', () => {
    // A read carrying a junction spans it, so a BAM overlap query returns that
    // read for EVERY region intersecting its span — collapsed introns hit this
    // on every gene. Counts are the region's own view of the junction, so the
    // max is the best available estimate and the heavier copy wins the tint.
    const merged = mergeJunctions(
      [
        region('chr1', [[100, 1100, 5, { rev: 5 }]]),
        region('chr1', [[100, 1100, 8, { fwd: 8 }]]),
        region('chr1', [[100, 1100, 3, { rev: 3 }]]),
      ],
      keep(),
    )
    expect([...merged.values()]).toEqual([
      {
        key: 'chr1:100:1100',
        refName: 'chr1',
        start: 100,
        endRefName: 'chr1',
        end: 1100,
        feet: [0, 0],
        mapq0: [0, 0],
        count: 8,
        fwd: 8,
        rev: 0,
        strand: 1,
        motif: 0,
        kind: 'splice',
        split: undefined,
      },
    ])
  })

  test('keeps same-coordinate junctions on different chromosomes apart', () => {
    const merged = mergeJunctions(
      [region('chr1', [[100, 500, 4]]), region('chr2', [[100, 500, 9]])],
      keep(),
    )
    expect([...merged.keys()]).toEqual(['chr1:100:500', 'chr2:100:500'])
  })

  test('drops junctions under the score floor', () => {
    const merged = mergeJunctions(
      [
        region('chr1', [
          [100, 500, 1],
          [200, 900, 2],
        ]),
      ],
      keep(2),
    )
    expect([...merged.keys()]).toEqual(['chr1:200:900'])
  })

  test('filters a non-canonical junction only when asked, never an unread one', () => {
    const regions = [
      region('chr1', [
        [100, 500, 9, { donor: 'AA', acceptor: 'CC' }],
        [200, 900, 9, { donor: 'GT', acceptor: 'AG' }],
        [300, 700, 9],
      ]),
    ]
    expect([...mergeJunctions(regions, keep(0)).keys()]).toEqual([
      'chr1:100:500',
      'chr1:200:900',
      'chr1:300:700',
    ])
    expect([...mergeJunctions(regions, keep(0, 'exclude')).keys()]).toEqual([
      'chr1:200:900',
      'chr1:300:700',
    ])
    // 'only' keeps the junction KNOWN to be non-canonical; an unread motif is
    // no evidence either way, so it counts as canonical here too.
    expect([...mergeJunctions(regions, keep(0, 'only')).keys()]).toEqual([
      'chr1:100:500',
    ])
  })

  // The hide filter tests a property of the JUNCTION, so it has to run on the
  // merged motif. Applied per copy it dropped the copy that read the motif
  // before that answer reached the merge, and the junction survived as the
  // untinted low-count copy of a junction one region had classified
  // non-canonical.
  test('hiding non-canonical uses the merged motif, not one region s view', () => {
    const classified = region('chr1', [
      [100, 1100, 40, { donor: 'AA', acceptor: 'CC' }],
    ])
    const unread = region('chr1', [[100, 1100, 3]])
    for (const regions of [
      [classified, unread],
      [unread, classified],
    ]) {
      expect([...mergeJunctions(regions, keep(0, 'exclude')).keys()]).toEqual(
        [],
      )
      // And with the filter off it is one junction carrying both answers.
      expect([...mergeJunctions(regions, keep(0)).values()]).toEqual([
        {
          key: 'chr1:100:1100',
          refName: 'chr1',
          start: 100,
          endRefName: 'chr1',
          end: 1100,
          feet: [0, 0],
          mapq0: [0, 0],
          count: 40,
          fwd: 0,
          rev: 0,
          strand: 0,
          motif: SPLICE_MOTIF_NON_CANONICAL,
          kind: 'splice',
          split: undefined,
        },
      ])
    }
  })

  test('a copy that read the motif fills in one that could not', () => {
    // A region whose sequence stops short of the far end reports unknown; the
    // region holding that end reports the motif. Either order.
    const read = region('chr1', [
      [100, 1100, 30, { donor: 'GC', acceptor: 'AG' }],
    ])
    const unread = region('chr1', [[100, 1100, 1]])
    for (const regions of [
      [read, unread],
      [unread, read],
    ]) {
      expect([...mergeJunctions(regions, keep()).values()][0]!.motif).toBe(3)
    }
  })

  // The collapsed-intron layout (one padded exon per displayed region) puts a
  // junction's two ends in DIFFERENT regions by construction, so neither copy
  // can classify the pair and a per-junction motif left every arc in the view
  // unlabelled. The halves merge separately for exactly this.
  test('two regions holding one end each still classify the junction', () => {
    const donorSide = region('chr1', [[100, 1100, 30, { donor: 'GT' }]])
    const acceptorSide = region('chr1', [[100, 1100, 12, { acceptor: 'AG' }]])
    for (const regions of [
      [donorSide, acceptorSide],
      [acceptorSide, donorSide],
    ]) {
      const merged = [...mergeJunctions(regions, keep()).values()][0]!
      expect(merged.motif).toBe(1)
      // and the motif the merge resolved is what tints an untagged junction
      expect(merged.strand).toBe(1)
    }
  })

  test('the heavier copy s strand votes win, the motif only breaking a tie', () => {
    const tagged = region('chr1', [
      [100, 1100, 30, { rev: 30, donor: 'GT', acceptor: 'AG' }],
    ])
    const untagged = region('chr1', [[100, 1100, 4]])
    expect(
      [...mergeJunctions([tagged, untagged], keep()).values()][0]!.strand,
    ).toBe(-1)
  })

  // The motif is a fact about the reference: CT-AC is GT-AG on the minus
  // strand whatever the tags say, as on data whose tags run against the
  // sequence (minimap2 -uf on unstranded cDNA).
  test('a motif canonical on the strand the tags contradict stays canonical', () => {
    const regions = [
      region('chr1', [[100, 1100, 5, { fwd: 5, donor: 'CT', acceptor: 'AC' }]]),
    ]
    expect(
      [...mergeJunctions(regions, keep(0, 'exclude')).values()].map(j => [
        j.key,
        j.strand,
        j.motif,
      ]),
    ).toEqual([['chr1:100:1100', 1, 2]])
  })

  test('a region reporting only a clipped count cannot lower the merged one', () => {
    // A region spanning the junction sees every read carrying it; one merely
    // abutting an end sees a strict subset. Order must not matter.
    const spanning = region('chr1', [[100, 1100, 30]])
    const clipping = region('chr1', [[100, 1100, 1]])
    for (const regions of [
      [spanning, clipping],
      [clipping, spanning],
    ]) {
      expect([...mergeJunctions(regions, keep()).values()][0]!.count).toBe(30)
    }
  })

  test('the MAPQ 0 counts and the read gap are the heaviest copy’s, as its count is', () => {
    const full = {
      mapq0: [0, 19],
      readGap: { bp: -4, reads: 17 },
    } as const
    const clipped = { mapq0: [0, 2], readGap: { bp: 1, reads: 2 } } as const
    const spanning = region('chr1', [
      [100, 1100, 19, { kind: 'splitInvLL', ...full }],
    ])
    const clipping = region('chr1', [
      [100, 1100, 2, { kind: 'splitInvLL', ...clipped }],
    ])
    for (const regions of [
      [spanning, clipping],
      [clipping, spanning],
    ]) {
      expect([...mergeJunctions(regions, keep()).values()]).toMatchObject([
        { count: 19, ...full },
      ])
    }
  })
})

describe('split junctions', () => {
  test('an N gap and a split read over one span stay two junctions', () => {
    const merged = mergeJunctions(
      [
        region('chr1', [
          [100, 500, 6, { fwd: 6 }],
          [100, 500, 3, { kind: 'splitForward' }],
        ]),
      ],
      keep(),
    )
    expect(
      [...merged.values()].map(j => [j.key, j.count, j.strand, j.split]),
    ).toEqual([
      ['chr1:100:500', 6, 1, undefined],
      ['chr1:100:500:splitForward', 3, 0, 'splitForward'],
    ])
  })

  test('each split class keys its own junction', () => {
    const merged = mergeJunctions(
      [
        region('chr1', [
          [100, 500, 2, { kind: 'splitInvLL' }],
          [100, 500, 4, { kind: 'splitInvRR' }],
        ]),
      ],
      keep(),
    )
    expect([...merged.keys()]).toEqual([
      junctionKey({
        refName: 'chr1',
        start: 100,
        end: 500,
        kind: 'splitInvLL',
      }),
      junctionKey({
        refName: 'chr1',
        start: 100,
        end: 500,
        kind: 'splitInvRR',
      }),
    ])
  })

  test('the class filter keeps the classes it names', () => {
    const regions = [
      region('chr1', [
        [100, 500, 6],
        [200, 900, 3, { kind: 'splitBack' }],
        [300, 400, 3, { kind: 'splitForward' }],
      ]),
    ]
    const drawn = (classes?: JunctionFilter['classes']) => [
      ...mergeJunctions(regions, { minReads: 0, classes }).keys(),
    ]
    expect(drawn()).toHaveLength(3)
    expect(drawn(['splice', 'duplication'])).toEqual([
      'chr1:100:500',
      'chr1:200:900:splitBack',
    ])
    expect(drawn([])).toEqual([])
  })

  test('the filter tests each junction by its own class and source', () => {
    const regions = [
      region('chr1', [
        [100, 500, 6],
        [200, 300, 3, { kind: 'gapDeletion' }],
        [200, 300, 3, { kind: 'splitForward' }],
        [200, 900, 3, { kind: 'splitBack' }],
      ]),
    ]
    const drawn = (filter: Omit<JunctionFilter, 'minReads'>) => [
      ...mergeJunctions(regions, { minReads: 0, ...filter }).keys(),
    ]
    expect(drawn({ sources: ['gap'] })).toEqual([
      'chr1:100:500',
      'chr1:200:300:gapDeletion',
    ])
    expect(drawn({ classes: ['deletion'] })).toEqual([
      'chr1:200:300:gapDeletion',
      'chr1:200:300:splitForward',
    ])
    expect(drawn({ classes: ['deletion'], sources: ['gap'] })).toEqual([
      'chr1:200:300:gapDeletion',
    ])
    expect(drawn({ sources: ['split'] })).toEqual([
      'chr1:200:300:splitForward',
      'chr1:200:900:splitBack',
    ])
  })

  test('a gap deletion two regions report counts once, at the larger count', () => {
    const merged = mergeJunctions(
      [
        region('chr1', [[200, 300, 3, { kind: 'gapDeletion' }]]),
        region('chr1', [[200, 300, 5, { kind: 'gapDeletion' }]]),
      ],
      keep(),
    )
    expect(
      [...merged.values()].map(j => [j.key, j.count, j.strand, j.split]),
    ).toEqual([['chr1:200:300:gapDeletion', 5, 0, undefined]])
  })

  test('a split junction follows the placement like any other', () => {
    const regions = [
      region('chr1', [
        [100, 500, 20],
        [300, 700, 2, { kind: 'splitBack' }],
      ]),
    ]
    expect(down(regions, 'overlay').size).toBe(0)
    expect([...down(regions, 'auto')]).toEqual(['chr1:300:700:splitBack'])
    expect(down(regions, 'below').size).toBe(2)
  })
})

describe('the split-fraction floor', () => {
  const drawnBy = (
    regions: RegionJunctions[],
    written: readonly FieldPredicate[] = [],
  ) => [
    ...mergeJunctions(regions, junctionFilterOf(mergeFilter(written))).keys(),
  ]

  test('by default drops a split junction under 1% of the depth at its feet and keeps one over it', () => {
    expect(
      drawnBy([
        region('chr12', [
          [100, 900, 32, { kind: 'splitInvLL', depth: 22000 }],
          [200, 800, 31, { kind: 'splitBack', depth: 100 }],
        ]),
      ]),
    ).toEqual(['chr12:200:800:splitBack'])
  })

  test('asks nothing of a splice or a gap deletion', () => {
    expect(
      drawnBy([
        region('chr12', [
          [100, 900, 3, { depth: 22000 }],
          [300, 600, 2, { kind: 'gapDeletion', depth: 139 }],
        ]),
      ]),
    ).toEqual(['chr12:100:900', 'chr12:300:600:gapDeletion'])
  })

  test('a written floor replaces the default, and a bare field removes it', () => {
    const regions = [
      region('chrX', [[100, 900, 15, { kind: 'splitInvRR', depth: 2000 }]]),
    ]
    expect(drawnBy(regions)).toEqual([])
    expect(
      drawnBy(regions, [{ field: 'junction.splitFraction', gte: 0.005 }]),
    ).toEqual(['chrX:100:900:splitInvRR'])
    expect(drawnBy(regions, [{ field: 'junction.splitFraction' }])).toEqual([
      'chrX:100:900:splitInvRR',
    ])
  })

  test('divides by the deepest foot any region held, and passes with none held', () => {
    const merged = mergeJunctions(
      [
        region('chr1', [[100, 9000, 4, { kind: 'splitForward', depth: 50 }]]),
        region('chr1', [[100, 9000, 4, { kind: 'splitForward', depth: 800 }]]),
        region('chr1', [[300, 9000, 4, { kind: 'splitForward' }]]),
      ],
      junctionFilterOf(mergeFilter([])),
    )
    expect([...merged.values()].map(j => [j.key, j.splitFraction])).toEqual([
      ['chr1:300:9000:splitForward', undefined],
    ])
  })
})

describe('stripJunctionKeys', () => {
  test('up sends nothing down, down sends everything', () => {
    const regions = [region('chr1', CROSSING)]
    expect(down(regions, 'overlay').size).toBe(0)
    expect([...down(regions, 'below')]).toEqual([
      'chr1:100:500',
      'chr1:300:700',
    ])
  })

  test('auto splits a crossing pair, dropping the lighter one', () => {
    // Heaviest-first, so the 20-read junction claims the upper band and the
    // 2-read one is the one pushed into the strip below coverage.
    expect([...down([region('chr1', CROSSING)], 'auto')]).toEqual([
      'chr1:300:700',
    ])
  })

  test('auto leaves nested and disjoint junctions alone', () => {
    // Nested/disjoint pairs never visually collide once heights are span-scaled,
    // and a shared donor (100-700 vs 100-200) nests rather than interleaves — so
    // none of these is worth splitting across bands.
    const junctions: Spec[] = [
      [100, 700, 9],
      [200, 400, 9],
      [100, 200, 9],
      [800, 900, 9],
    ]
    expect(down([region('chr1', junctions)], 'auto').size).toBe(0)
  })

  test('auto pools a junction across the regions that re-emitted it', () => {
    // Collapsed introns report one gene's junctions in each of its exon regions.
    // The crossing pair is the same pair however many regions repeat it, so the
    // greedy must see two junctions, not six.
    const repeated = [
      region('chr1', CROSSING),
      region('chr1', CROSSING),
      region('chr1', CROSSING),
    ]
    expect([...down(repeated, 'auto')]).toEqual(['chr1:300:700'])
  })

  test('auto sees a pair that interleaves across two regions of one gene', () => {
    const split = [
      region('chr1', [CROSSING[0]!]),
      region('chr1', [CROSSING[1]!]),
    ]
    expect(down(split, 'auto').size).toBe(1)
  })

  test('auto never crosses chromosomes', () => {
    // Each refName's displayed regions occupy their own screen range, so
    // junctions on different ones cannot visually collide. Pooling them onto one
    // bp number line read chr1:10k-50k and chr2:30k-70k as interleaving and
    // reserved a strip below coverage that no arc was ever bound for.
    const perChrom = [
      region('chr1', [[10_000, 50_000, 20]]),
      region('chr2', [[30_000, 70_000, 20]]),
    ]
    expect(down(perChrom, 'auto').size).toBe(0)
    // the same two spans on ONE chromosome do interleave
    const oneChrom = [
      region('chr1', [
        [10_000, 50_000, 20],
        [30_000, 70_000, 20],
      ]),
    ]
    expect(down(oneChrom, 'auto').size).toBe(1)
  })

  test('the score filter frees the strip when it leaves nothing to cross', () => {
    const regions = [region('chr1', CROSSING)]
    expect(down(regions, 'auto', 2).size).toBe(1)
    // filtering the 2-read junction leaves a single junction => no crossing
    expect(down(regions, 'auto', 5).size).toBe(0)
  })

  test('every emitted key is one junctionKey builds', () => {
    // The geometry looks its arcs up by this key, so the two spellings agreeing
    // is what makes the reserved strip and the arcs drawn into it one decision.
    expect(
      down([region('chr1', CROSSING)], 'auto').has(
        junctionKey({ refName: 'chr1', start: 300, end: 700 }),
      ),
    ).toBe(true)
  })
})
