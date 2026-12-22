import {
  formatBandLocation,
  formatLocationRange,
} from '@jbrowse/alignments-core'

import {
  JUNCTION_KINDS,
  kindFootDirections,
  splitClassOf,
} from '../../features/junctions/junctionClass.ts'
import {
  SPLICE_MOTIF_NON_CANONICAL,
  SPLICE_MOTIF_UNKNOWN,
} from '../../features/junctions/motif.ts'
import { junctionWidgetFeature } from './detailWidgets.ts'
import { formatJunctionTooltip } from './tooltipUtils.ts'

import type { JunctionKind } from '../../features/junctions/junctionClass.ts'
import type { MergedJunction } from '../../features/junctions/junctions.ts'

describe('formatLocationRange', () => {
  // The junction start is stored 0-based half-open; the tooltip must render it
  // 1-based (start + 1) to agree with formatCigarTooltip/formatLocation and the
  // detail widget (openJunctionWidget stores the raw start, shown as start + 1).
  it('renders the start 1-based and the end as-is', () => {
    expect(formatLocationRange('chr1', 1000, 2000)).toBe('chr1:1,001-2,000')
  })

  it('handles a junction at the very start of a contig', () => {
    expect(formatLocationRange('chr1', 0, 100)).toBe('chr1:1-100')
  })
})

function junction(kind: JunctionKind): Omit<MergedJunction, 'key'> {
  return {
    refName: 'chr3',
    start: 100,
    endRefName: 'chr3',
    end: 185,
    feet: kindFootDirections(kind),
    count: 5,
    fwd: 0,
    rev: 0,
    strand: 0,
    motif: 0,
    kind,
    split: splitClassOf(kind),
    splitFraction: undefined,
    mapq0: [0, 0],
    readGap: undefined,
  }
}

describe('a gap deletion', () => {
  it('names itself and counts the reads carrying its gap in the tooltip', () => {
    expect(formatJunctionTooltip(junction('gapDeletion'), [])).toMatchObject({
      name: 'Deletion (gapped reads)',
      score: 5,
      countLabel: 'Reads with exactly this gap',
    })
    expect(formatJunctionTooltip(junction('splitForward'), [])).toMatchObject({
      name: 'Split junction (deletion-type)',
      countLabel: 'Reads supporting junction',
    })
  })

  it('names itself and counts the reads carrying its gap in the widget', () => {
    expect(junctionWidgetFeature(junction('gapDeletion'), 'g')).toMatchObject({
      name: 'Deletion (gapped reads)',
      type: 'deletion',
      score: 5,
      description: 'Reads with exactly this gap: 5',
    })
    expect(junctionWidgetFeature(junction('splitForward'), 'g')).toMatchObject({
      name: 'Split junction (deletion-type)',
      type: 'split_deletion',
      score: 5,
    })
  })
})

test('a split junction states its share of the depth at its feet', () => {
  expect(
    formatJunctionTooltip(
      {
        ...junction('splitInvLL'),
        count: 15,
        splitFraction: 15 / 1447,
      },
      [{ refName: 'chr3', start: 0, end: 1000, displayedRegionIndex: 0 }],
    ).depthShare,
  ).toBe('1%')
  expect(
    formatJunctionTooltip(junction('splice'), []).depthShare,
  ).toBeUndefined()
})

// No loaded region holds either foot of a split junction within one
// reference, so its count is the reads whose pieces reach the window.
test('a split junction counted with neither breakpoint loaded says so, and no other junction does', () => {
  const noted = JUNCTION_KINDS.filter(
    kind => formatJunctionTooltip(junction(kind), []).countNote !== undefined,
  )
  expect(noted).toEqual([
    'splitForward',
    'splitBack',
    'splitInvLL',
    'splitInvRR',
  ])
  expect(formatJunctionTooltip(junction('splitInvLL'), []).countNote).toBe(
    'Counted without either breakpoint loaded; zoom out to a breakpoint for every read',
  )
})

// The note follows the fetch, not the depth. The splitInvLL junction's feet
// both run back, so its arms keep chr3:100 and chr3:185.
describe('the count note asks the loaded regions, not the depth', () => {
  const region = (start: number, end: number) => [
    { refName: 'chr3', start, end, displayedRegionIndex: 0 },
  ]

  // Under a strand facet a lane's depth at a loaded foot can be 0, its pieces
  // in the other lane, so the split fraction is undefined.
  it('stays off where a region holds a foot and there is no depth share', () => {
    expect(
      formatJunctionTooltip(junction('splitInvLL'), region(0, 100)).countNote,
    ).toBeUndefined()
  })

  it('shows where only another chromosome is loaded at the feet’s coordinates', () => {
    expect(
      formatJunctionTooltip(junction('splitInvLL'), [
        { refName: 'chr4', start: 0, end: 1000, displayedRegionIndex: 0 },
      ]).countNote,
    ).toBe(
      'Counted without either breakpoint loaded; zoom out to a breakpoint for every read',
    )
  })

  // A region starting at a back-running foot's bp holds depth there from other
  // reads, but not the base the arm keeps, so the share of it is no share.
  it('shows where a region starts at a back-running foot, in place of a depth share', () => {
    const tooltip = formatJunctionTooltip(
      { ...junction('splitInvLL'), splitFraction: 0.5 },
      region(100, 150),
    )
    expect(tooltip.countNote).toBe(
      'Counted without either breakpoint loaded; zoom out to a breakpoint for every read',
    )
    expect(tooltip.depthShare).toBeUndefined()
  })

  it('stays off where a region holds only the far foot', () => {
    expect(
      formatJunctionTooltip(junction('splitInvLL'), region(184, 185)).countNote,
    ).toBeUndefined()
  })
})

describe('a split read joining two chromosomes', () => {
  // chr3's piece ends at 25,359,000 exclusive and runs back over the arm to
  // its left, so its last kept base is 25,359,000 1-based; chr10's piece
  // starts at 58,717,500 and runs forward, its first base 58,717,501.
  const join = {
    ...junction('splitInterchrom'),
    refName: 'chr3',
    start: 25_359_000,
    endRefName: 'chr10',
    end: 58_717_500,
    feet: [-1, 1] as const,
  }
  const flipped = { ...join, feet: [1, -1] as const }

  it('names both breakends in the tooltip, and no length', () => {
    const tooltip = formatJunctionTooltip(join, [])
    expect(tooltip).toMatchObject({
      name: 'Split junction (inter-chromosomal)',
      refName: 'chr3',
      endRefName: 'chr10',
    })
    expect(formatJunctionTooltip(junction('splitForward'), []).endRefName).toBe(
      undefined,
    )
  })

  it('prints each breakend at the last base its arm keeps', () => {
    for (const [j, location] of [
      [join, 'chr3:25,359,000 ↔ chr10:58,717,501'],
      [flipped, 'chr3:25,359,001 ↔ chr10:58,717,500'],
    ] as const) {
      const {
        refName,
        start,
        endRefName = '',
        end,
      } = formatJunctionTooltip(j, [])
      expect(
        `${formatBandLocation(refName, start)} ↔ ${formatBandLocation(endRefName, end)}`,
      ).toBe(location)
    }
  })

  it('opens as a breakend and its mate, each at the last base its arm keeps', () => {
    expect(junctionWidgetFeature(join, 'g')).toMatchObject({
      name: 'Split junction (inter-chromosomal)',
      type: 'split_translocation',
      refName: 'chr3',
      start: 25_358_999,
      end: 25_359_000,
      mate: { refName: 'chr10', start: 58_717_500, end: 58_717_501 },
    })
    expect(junctionWidgetFeature(flipped, 'g')).toMatchObject({
      start: 25_359_000,
      end: 25_359_001,
      mate: { refName: 'chr10', start: 58_717_499, end: 58_717_500 },
    })
  })
})

describe('a splice motif the tagged strand contradicts or ties', () => {
  // CT...AC on the reference is GT-AG read on the minus strand (code 2). A
  // strand of 0 on a canonical motif is a tie: no votes fall back to the motif.
  const cases = [
    [2, 1, 'GT-AG on the - strand (canonical); reads tagged +'],
    [1, -1, 'GT-AG on the + strand (canonical); reads tagged -'],
    [2, 0, 'GT-AG on the - strand (canonical)'],
    [1, 0, 'GT-AG on the + strand (canonical)'],
    [2, -1, 'GT-AG (canonical)'],
    [1, 1, 'GT-AG (canonical)'],
    [SPLICE_MOTIF_NON_CANONICAL, 1, 'non-canonical'],
    [SPLICE_MOTIF_UNKNOWN, 1, undefined],
  ] as const

  it('names the motif on its own strand and the reads on theirs in the tooltip', () => {
    for (const [motif, strand, label] of cases) {
      expect(
        formatJunctionTooltip({ ...junction('splice'), motif, strand }, [])
          .motif,
      ).toBe(label)
    }
  })

  it('names the motif on its own strand and the reads on theirs in the widget', () => {
    for (const [motif, strand, label] of cases) {
      const feature = junctionWidgetFeature(
        { ...junction('splice'), motif, strand },
        'g',
      )
      expect('splice_motif' in feature ? feature.splice_motif : undefined).toBe(
        label,
      )
    }
  })
})

describe('a strand vote', () => {
  // fwd, rev, count, the strand they resolve to, the tooltip's strand line
  // and the widget's strand_votes
  const votes = [
    [4, 1, 5, 1, '+ (4 +, 1 -)', '4 +, 1 -'],
    [3, 3, 6, 0, 'unknown (3 +, 3 -)', '3 +, 3 -'],
    [5, 0, 5, 1, '+', undefined],
    [1, 0, 10, 1, '+ (1 +, 0 -, 9 untagged)', '1 +, 0 -, 9 untagged'],
    [0, 0, 5, 0, 'unknown', undefined],
    [0, 0, 5, -1, '- (from the splice motif)', 'from the splice motif'],
  ] as const

  it('states the counts beside the strand in the tooltip, the untagged reads too', () => {
    for (const [fwd, rev, count, strand, printed] of votes) {
      expect(
        formatJunctionTooltip(
          {
            ...junction('splice'),
            fwd,
            rev,
            count,
            strand,
          },
          [],
        ).strand,
      ).toBe(printed)
    }
  })

  it('states the counts in the widget, the untagged reads too', () => {
    for (const [fwd, rev, count, strand, , stated] of votes) {
      const feature = junctionWidgetFeature(
        { ...junction('splice'), fwd, rev, count, strand },
        'g',
      )
      expect('strand_votes' in feature ? feature.strand_votes : undefined).toBe(
        stated,
      )
    }
  })
})

describe('what a junction rests on', () => {
  const evidence = (over: Partial<ReturnType<typeof junction>>) =>
    formatJunctionTooltip({ ...junction('splitInvLL'), ...over }, []).evidence

  // splitInvLL keeps the arm to the left of both its ends, whose last bases
  // are 100 and 185, 1-based.
  it('names the end whose pieces are at MAPQ 0, and neither where none is', () => {
    expect(evidence({ mapq0: [0, 5] })).toEqual([
      { label: 'MAPQ 0 at chr3:185', value: '5 of 5 reads' },
    ])
    expect(evidence({ mapq0: [1, 2] }).map(r => r.label)).toEqual([
      'MAPQ 0 at chr3:100',
      'MAPQ 0 at chr3:185',
    ])
    expect(evidence({})).toEqual([])
  })

  it('states both pieces of a fold-back on one base in one row', () => {
    expect(evidence({ start: 100, end: 100, mapq0: [1, 3] })).toEqual([
      {
        label: 'MAPQ 0 at chr3:100',
        value: 'one piece 1 of 5 reads, the other 3 of 5 reads',
      },
    ])
  })

  it('states a gap inside one record once', () => {
    expect(
      formatJunctionTooltip({ ...junction('gapDeletion'), mapq0: [3, 3] }, [])
        .evidence,
    ).toEqual([{ label: 'MAPQ 0', value: '3 of 5 reads' }])
  })

  it('says how many read bases the pieces share or leave between them', () => {
    expect(evidence({ readGap: { bp: -3, reads: 5 } })).toEqual([
      { label: 'Read bases aligned in both pieces', value: '3 bp' },
    ])
    expect(evidence({ readGap: { bp: 12, reads: 4 } })).toEqual([
      {
        label: 'Read bases between the two pieces',
        value: '12 bp (4 of 5 reads)',
      },
    ])
  })

  it('says nothing of the read bases where no two reads agree', () => {
    expect(evidence({ readGap: { bp: 12, reads: 1 } })).toEqual([])
    expect(evidence({ count: 1, readGap: { bp: 12, reads: 1 } })).toHaveLength(
      1,
    )
  })

  it('carries the same rows to the details panel', () => {
    expect(
      junctionWidgetFeature(
        {
          ...junction('splitInvLL'),
          mapq0: [0, 5],
          readGap: { bp: -3, reads: 5 },
        },
        'g',
      ),
    ).toMatchObject({
      'MAPQ 0 at chr3:185': '5 of 5 reads',
      'Read bases aligned in both pieces': '3 bp',
    })
  })
})
