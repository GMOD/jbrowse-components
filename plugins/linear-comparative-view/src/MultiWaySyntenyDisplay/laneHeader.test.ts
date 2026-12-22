import { SimpleFeature, parseLocString } from '@jbrowse/core/util'

import {
  LABEL_FONT_SIZE,
  changesTitle,
  headerText,
  labelBoxTop,
  laneHeaderRows,
  laneRegion,
} from './laneHeader.ts'

import type { Lane } from './laneStack.ts'
import type { LaneChange, RowFrame } from './layoutMultiWay.ts'

// where a change sits on the anchor; no header reads it
const ON = { refName: 'chr1', start: 0, end: 1 }

const VIEW = { bp: 2000, px: 1000 }

const frame: RowFrame = {
  refName: 'Pp1',
  min: -40,
  max: 1960,
  flipped: false,
  fitMin: 0,
  fitMax: 1000,
  alsoOn: [],
  alsoOnMore: 0,
  alsoAt: [],
}

const laneDefaults = {
  canon: (ref: string) => ref,
  placements: new Map(),
  spanOf: () => undefined,
  spansOf: () => [],
  segmentsOf: () => [],
  bpPerPx: 1,
  baseline: [],
  holes: [],
  bandTop: 0,
  bandStart: 0,
  bandEnd: 80,
}

function mateLane(
  overrides: Omit<Partial<Lane>, 'frame'> & { frame?: Partial<RowFrame> },
): Lane {
  const { frame: frameOverrides, ...rest } = overrides
  return {
    ...laneDefaults,
    assemblyName: 'peach',
    label: 'peach',
    isAnchor: false,
    glyphTop: 40,
    layerTop: 40,
    frame:
      'frame' in overrides && frameOverrides === undefined
        ? undefined
        : { ...frame, ...frameOverrides },
    ...rest,
  }
}

/**
 * A lane drawing one group per entry, each holding a placement on Pp1 of
 * every orientation listed, overlapping and each half as long as the one
 * before, and one run signed by their length-weighted sum
 */
function placedOf(groups: number[][]): Lane['placements'] {
  return new Map(
    groups.map((orientations, i) => {
      const feature = new SimpleFeature({
        uniqueId: `g${i}`,
        refName: 'chr1',
        start: 0,
        end: 1,
      })
      const mates = orientations.map((orientation, k) => ({
        refName: 'Pp1',
        start: 100 * i,
        end: 100 * i + 100 / 2 ** k,
        orientation,
        feature,
      }))
      return [
        `g${i}`,
        {
          group: {
            key: `g${i}`,
            anchor: { refName: 'chr1', start: 100 * i, end: 100 * i + 100 },
            mates: new Map([['peach', mates]]),
            feature,
          },
          spans: [],
          orientations: [
            Math.sign(
              mates.reduce(
                (sum, m) => sum + m.orientation * (m.end - m.start),
                0,
              ),
            ),
          ],
          intervals: [],
          features: [],
        },
      ]
    }),
  )
}

const runsOf = (orientations: number[]) =>
  placedOf(orientations.map(orientation => [orientation]))

const anchorLane: Lane = {
  ...laneDefaults,
  assemblyName: 'grape',
  label: 'grape',
  isAnchor: true,
  glyphTop: 12,
  layerTop: 12,
  frame: undefined,
}

// the whole frame matched to the window, unless a test says what is
const rowOf = (
  lane: Lane,
  visibleBpSpan = 2000,
  matchedOf: (
    lane: Lane,
  ) => { start: number; end: number } | undefined = laneRegion,
  drawnFlipped = false,
) =>
  laneHeaderRows({
    lanes: [anchorLane, lane],
    shown: { bp: visibleBpSpan, px: VIEW.px },
    anchorWhere: 'chr1:1..2,000',
    matchedOf,
    drawnFlippedOf: () => drawnFlipped,
  }).at(-1)!

test('the header never prints a negative coordinate', () => {
  const row = rowOf(mateLane({}))
  expect(row.label).toContain('Pp1:1..1,960')
  expect(row.label).not.toContain('-40')
})

test('the interval is the stretch matched to the window, not the frame drawn around it', () => {
  const row = rowOf(mateLane({}), 2000, () => ({ start: 300, end: 900 }))
  expect(row.label).toBe('peach  Pp1:301..900')
})

test('a lane with a frame and nothing matched to the window names no interval', () => {
  expect(rowOf(mateLane({}), 2000, () => undefined).label).toBe('peach')
})

// HPRC's lanes read `HG00128#2 · 1 of 104 alike
// JBHIKT010000001.1:16,525,835..16,655,641`, a third of every header digits
// nobody reads across lanes
test("a mate lane's stretch reads in Mbp where that is shorter, the unit once, with its exact coordinates a hover on the name; a shorter stretch stays exact with no hover", () => {
  const wide = rowOf(mateLane({}), 2000, () => ({
    start: 16_525_834,
    end: 16_655_641,
  }))
  expect(wide.label).toBe('peach  Pp1:16.53-16.66 Mbp')
  expect(wide.where).toBe('Pp1:16,525,835..16,655,641')
  expect(headerText(wide)).toBe('peach  Pp1:16.53-16.66 Mbp')
  expect(
    parseLocString(wide.label.split('  ')[1]!, name => name === 'Pp1'),
  ).toMatchObject({ refName: 'Pp1', start: 16_529_999, end: 16_660_000 })

  const narrow = rowOf(mateLane({}), 2000, () => ({ start: 300, end: 900 }))
  expect(narrow.label).toBe('peach  Pp1:301..900')
  expect(narrow.where).toBeUndefined()
})

describe('the label', () => {
  test('names the anchor lane by where the view is', () => {
    const row = laneHeaderRows({
      lanes: [anchorLane],
      shown: VIEW,
      anchorWhere: 'chr1:1..2,000',
    })[0]!
    expect(row.label).toBe('grape  chr1:1..2,000')
    expect(row.isAnchor).toBe(true)
  })

  test('names a mate lane by its contig and range, through the alias table', () => {
    const row = rowOf(
      mateLane({
        canon: ref => (ref === 'Pp1' ? 'chr1' : ref),
        frame: { min: 1_234_567, max: 1_236_567 },
      }),
    )
    expect(row.label).toBe('peach  chr1:1,234,568..1,236,567')
    expect(row.isAnchor).toBe(false)
  })

  test('names the genome the way the session does', () => {
    expect(rowOf(mateLane({ label: 'Peach (prunus)' })).label).toBe(
      'Peach (prunus)  Pp1:1..1,960',
    )
  })

  test('says a lane is reversed against the anchor where every run it draws is, apart from its name', () => {
    const row = rowOf(mateLane({ placements: runsOf([-1, -1]) }))
    expect(row.label).toBe('peach  Pp1:1..1,960')
    expect(row.strand).toEqual({
      text: 'reversed vs grape',
      title: 'Every run this lane draws reads on the other strand from grape.',
    })
  })

  // an inverted duplication: a forward copy inside a longer reversed one
  test('says nothing of strand where two overlapping placements of one run disagree', () => {
    expect(
      rowOf(mateLane({ placements: placedOf([[-1, 1]]) })).strand,
    ).toBeUndefined()
  })

  test('says nothing of strand where the runs disagree, however the lane is drawn', () => {
    expect(
      rowOf(mateLane({ placements: runsOf([-1, 1]), frame: { flipped: true } }))
        .strand,
    ).toBeUndefined()
  })

  test('names a lane drawn against the anchor as drawn opposite to it, which says nothing of its sequence', () => {
    expect(
      rowOf(mateLane({ placements: runsOf([1]) }), 2000, laneRegion, true)
        .strand?.text,
    ).toBe('drawn opposite to grape')
  })

  test('names both in one chip for a reversed lane drawn opposite to the anchor', () => {
    const row = rowOf(
      mateLane({ placements: runsOf([-1, -1]) }),
      2000,
      laneRegion,
      true,
    )
    expect(row.label).toBe('peach  Pp1:1..1,960')
    expect(row.strand).toEqual({
      text: 'reversed vs grape, drawn opposite',
      title:
        'Every run this lane draws reads on the other strand from grape, and the lane is drawn opposite to it, so its ribbons run straight.',
    })
  })

  test('names the contigs the lane is not showing', () => {
    const row = rowOf(mateLane({ frame: { alsoOn: ['Pp2', 'Pp5'] } }))
    expect(row.label).toBe('peach  Pp1:1..1,960')
    expect(row.alsoOn).toBe('· also on Pp2, Pp5')
    expect(headerText(row)).toBe('peach  Pp1:1..1,960  · also on Pp2, Pp5')
  })

  test('counts the contigs the cap left out rather than dropping them', () => {
    expect(
      rowOf(mateLane({ frame: { alsoOn: ['Pp2', 'Pp5'], alsoOnMore: 6 } }))
        .alsoOn,
    ).toBe('· also on Pp2, Pp5 and 6 more')
  })

  test('names the blocks of its contig the lane is not showing', () => {
    expect(
      rowOf(
        mateLane({
          frame: { alsoAt: [{ start: 35_000_000, end: 35_600_000 }] },
        }),
      ).label,
    ).toBe('peach  Pp1:1..1,960  · also at Pp1:35,000,001..35,600,000')
  })

  test('is the bare name for a mate lane the window places nothing on', () => {
    expect(rowOf(mateLane({ frame: undefined })).label).toBe('peach')
  })
})

describe('the scale', () => {
  test('is the visible span on the anchor lane, with the ruler in bp per pixel', () => {
    const anchorRow = (bp: number) =>
      laneHeaderRows({
        lanes: [anchorLane],
        shown: { bp, px: 1000 },
        anchorWhere: '',
      })[0]!
    expect(anchorRow(2000).scale).toBe('2Kbp')
    expect(anchorRow(0).scale).toBe('')
    expect(anchorRow(2000).scaleTitle).toBe(
      "The span of the window, drawn at 2 bp per pixel. Hover another lane's name for the scale it is drawn at.",
    )
  })

  test('prints no tag on a mate lane at any scale', () => {
    for (const max of [2000, 2040, 3000, 40_000]) {
      expect(rowOf(mateLane({ frame: { min: 0, max } })).scale).toBe('')
    }
  })

  test("states the lane's bp per pixel beside the ruler's in its hover", () => {
    expect(rowOf(mateLane({ frame: { min: 0, max: 3000 } })).scaleTitle).toBe(
      'Drawn at 3 bp per pixel; the ruler is 2 bp per pixel.',
    )
    expect(
      rowOf(mateLane({ frame: { min: 0, max: 140_000 } }), 70_000).scaleTitle,
    ).toBe('Drawn at 140 bp per pixel; the ruler is 70 bp per pixel.')
    expect(
      rowOf(mateLane({ frame: { min: 0, max: 2_500_000 } }), 1_234_000)
        .scaleTitle,
    ).toBe('Drawn at 2,500 bp per pixel; the ruler is 1,234 bp per pixel.')
  })

  test('reads the scale off the axis, holes and all', () => {
    const holed = mateLane({
      frame: { min: 0, max: 3000, openings: [{ at: 1000, bp: 500 }] },
    })
    expect(rowOf(holed).scaleTitle).toBe(
      'Drawn at 3 bp per pixel; the ruler is 2 bp per pixel.',
    )
  })

  test('is nothing for a lane without a frame', () => {
    const row = rowOf(mateLane({ frame: undefined }))
    expect(row.scale).toBe('')
    expect(row.scaleTitle).toBeUndefined()
  })
})

test('each baseline sits just above its own layer bands, or its glyph row with none', () => {
  const lanes = [anchorLane, mateLane({})]
  const rows = laneHeaderRows({ lanes, shown: VIEW, anchorWhere: '' })
  for (const [i, row] of rows.entries()) {
    expect(row.y).toBeLessThan(lanes[i]!.layerTop)
    expect(row.y).toBeGreaterThan(lanes[i]!.layerTop - 12)
  }
})

describe('a name on the gene row', () => {
  const inlineRow = (lane: Lane, glyphHeight: number, drawnFlipped = false) =>
    laneHeaderRows({
      lanes: [lane],
      shown: VIEW,
      anchorWhere: 'chr1:1..2,000',
      inlineGlyphHeight: glyphHeight,
      drawnFlippedOf: () => drawnFlipped,
    })[0]!

  test('prints the genome and its strand, without coordinates', () => {
    expect(inlineRow(mateLane({}), 10).label).toBe('peach')
    expect(inlineRow(mateLane({ frame: { flipped: true } }), 10).label).toBe(
      'peach',
    )
    const reversed = inlineRow(mateLane({ placements: runsOf([-1]) }), 10)
    expect(reversed.label).toBe('peach')
    expect(reversed.strand?.text).toBe('reversed')
    expect(inlineRow(anchorLane, 10).label).toBe('grape')
  })

  test('marks a lane drawn opposite [rev], short of the genes, and says the rest in its hover', () => {
    const opposite = inlineRow(mateLane({}), 10, true)
    expect(opposite.strand).toMatchObject({
      text: '[rev]',
      title: expect.stringContaining('drawn against'),
    })
    const both = inlineRow(mateLane({ placements: runsOf([-1]) }), 10, true)
    expect(both.strand).toMatchObject({
      text: '[rev]',
      title: expect.stringContaining('other strand'),
    })
  })

  test('is centred on a row taller than the text', () => {
    const lane = mateLane({})
    const top = labelBoxTop(inlineRow(lane, 18).y)
    expect(top).toBeCloseTo(lane.glyphTop + 4)
  })

  test('ends a pixel under a row shorter than the text', () => {
    const lane = mateLane({})
    const top = labelBoxTop(inlineRow(lane, 5).y)
    expect(top + LABEL_FONT_SIZE).toBeCloseTo(lane.glyphTop + 5 + 1)
  })
})

describe('the changes chip', () => {
  // in opened bp, so the frame shows lane bp 0..152,000 around two holes
  const lane = mateLane({
    frame: {
      min: 0,
      max: 200_000,
      openings: [
        { at: 10_000, bp: 18_000 },
        { at: 50_000, bp: 30_000 },
        { at: 400_000, bp: 1_234_567 },
      ],
    },
  })
  const deletions: LaneChange[] = [
    {
      at: 10_000,
      laneEnd: 10_000,
      laneBp: 0,
      anchorBp: 18_000,
      kind: 'deletion',
      anchor: ON,
    },
    {
      at: 50_000,
      laneEnd: 50_000,
      laneBp: 0,
      anchorBp: 30_000,
      kind: 'deletion',
      anchor: ON,
    },
    {
      at: 400_000,
      laneEnd: 400_000,
      laneBp: 0,
      anchorBp: 1_234_567,
      kind: 'deletion',
      anchor: ON,
    },
  ]
  const changesOf = (changes: LaneChange[]) =>
    laneHeaderRows({
      lanes: [anchorLane, lane],
      shown: VIEW,
      anchorWhere: '',
      changesOf: (assemblyName, refName) =>
        assemblyName === 'peach' && refName === 'Pp1' ? changes : [],
    }).map(row => row.changes)

  test('lists what the shown frame meets, largest first, two then a count', () => {
    expect(
      changesOf([
        ...deletions,
        {
          at: 20_000,
          laneEnd: 74_000,
          laneBp: 54_000,
          anchorBp: 0,
          kind: 'insertion',
          anchor: ON,
        },
        {
          at: 140_000,
          laneEnd: 151_000,
          laneBp: 11_000,
          anchorBp: 0,
          kind: 'insertion',
          anchor: ON,
        },
        {
          at: 300_000,
          laneEnd: 390_000,
          laneBp: 90_000,
          anchorBp: 0,
          kind: 'insertion',
          anchor: ON,
        },
      ]),
    ).toEqual([
      undefined,
      { text: '54 kb insertion, 30 kb deletion, 2 more', anchor: 'grape' },
    ])
  })

  test('names two changes without a count, in the portal’s units', () => {
    expect(changesOf(deletions)[1]?.text).toBe('30 kb deletion, 18 kb deletion')
    const wide = mateLane({
      frame: {
        min: 0,
        max: 2_000_000,
        openings: [{ at: 1000, bp: 1_234_567 }],
      },
    })
    expect(
      laneHeaderRows({
        lanes: [anchorLane, wide],
        shown: VIEW,
        anchorWhere: '',
        changesOf: () => [
          {
            at: 1000,
            laneEnd: 1000,
            laneBp: 0,
            anchorBp: 1_234_567,
            kind: 'deletion',
            anchor: ON,
          },
        ],
      })[1]!.changes,
    ).toEqual({
      text: '1.23 Mb deletion',
      anchor: 'grape',
    })
  })

  test('names a stretch with bases on both sides as one replaced by the other', () => {
    expect(
      changesOf([
        {
          at: 20_000,
          laneEnd: 69_051,
          laneBp: 49_051,
          anchorBp: 121_555,
          kind: 'replacement',
          anchor: ON,
        },
        {
          at: 60_000,
          laneEnd: 154_146,
          laneBp: 94_146,
          anchorBp: 17,
          kind: 'replacement',
          anchor: ON,
        },
      ])[1]?.text,
    ).toBe('122 kb replaced by 49 kb, 17 bp replaced by 94 kb')
  })

  test('names an inversion the shown frame meets by its anchor span', () => {
    expect(
      changesOf([
        {
          at: 100_000,
          laneEnd: 1_000_000,
          laneBp: 900_000,
          anchorBp: 900_000,
          kind: 'inversion',
          anchor: ON,
        },
      ])[1]?.text,
    ).toBe('900 kb inversion')
  })

  test('says in its hover what it leaves out: changes under 10 kb, gaps reaching past the window, gaps holding a piece of the other strand, and step backs', () => {
    expect(changesTitle('hg38')).toBe(
      "Changes against hg38 of 10 kb or more. Not listed: smaller ones, any gap reaching past the window, any gap holding a piece of the other strand, such as an inversion's breakpoints, and any step back to anchor an earlier piece holds, as a copy's.",
    )
  })

  test('is absent from the anchor and from a lane whose frame meets no change', () => {
    expect(
      laneHeaderRows({
        lanes: [anchorLane, mateLane({})],
        shown: VIEW,
        anchorWhere: '',
      }).map(row => row.changes),
    ).toEqual([undefined, undefined])
  })
})

test('a copy lane labelled in place of its contig names the contig beside it', () => {
  const headerOf = (label: string, written: boolean) =>
    laneHeaderRows({
      lanes: [mateLane({ assemblyName: '{peach}Pp1', label })],
      labelWrittenOf: () => written,
      shown: VIEW,
      anchorWhere: '',
      matchedOf: () => ({ start: 100, end: 300 }),
    })[0]!.label
  expect(headerOf('peach Pp1', false)).toBe('peach Pp1  101..300')
  expect(headerOf('Subgenome A', true)).toBe('Subgenome A  Pp1:101..300')
})
