import {
  legendEntries,
  legendGradientCss,
  legendLabelsWidth,
  legendSummary,
  legendSwatchColumns,
  legendWedgeHeight,
  legendWedgePoints,
} from './legendSpec.ts'

const READS = { id: 'reads', title: 'Read colors', items: [{ label: 'A' }] }
const ARCS = { id: 'arcs', title: 'Arc colors', items: [{ label: 'B' }] }

test('a lone section is untitled, like the live legend', () => {
  expect(legendEntries({ sections: [READS] })).toEqual([
    { key: 'reads-0', label: 'A', color: undefined },
  ])
})

test('more than one surviving section brings the headings back', () => {
  expect(legendEntries({ sections: [READS, ARCS] }).map(e => e.label)).toEqual([
    'Read colors',
    'A',
    'Arc colors',
    'B',
  ])
})

test('a heading never appears over an empty section', () => {
  const empty = { id: 'connections', title: 'Read connections', items: [] }
  expect(legendEntries({ sections: [READS, empty] }).map(e => e.label)).toEqual(
    ['A'],
  )
})

test('a box title shows even as the only section', () => {
  expect(
    legendEntries({
      title: 'r² to index SNP',
      sections: [{ id: 'r2', items: [{ label: '1.0', color: 'red' }] }],
    }),
  ).toEqual([
    { key: 'legend-title', label: 'r² to index SNP', role: 'heading' },
    { key: 'r2-0', label: '1.0', color: 'red' },
  ])
})

// A color object's `title: ""` is how a key asks for no heading, and the live
// legend draws none for it, so the export draws no blank row either.
test('an empty box or section title draws no heading row', () => {
  expect(
    legendEntries({
      title: '',
      sections: [{ ...READS, title: '' }, ARCS],
    }).map(e => e.label),
  ).toEqual(['A', 'Arc colors', 'B'])
})

test('an empty note draws no row, as the live legend draws none', () => {
  expect(
    legendEntries({ sections: [{ ...READS, note: '' }] }).map(e => e.key),
  ).toEqual(['reads-0'])
})

test('heading rows carry no color, so they read as headings not swatches', () => {
  const [heading] = legendEntries({ sections: [READS, ARCS] })
  expect(heading!.color).toBeUndefined()
})

test('a row keeps the swatches or the flat color it was given', () => {
  const [one, both] = legendEntries({
    sections: [
      {
        id: 'reads',
        items: [
          { label: 'A', color: 'red' },
          { label: 'B', swatches: [{ color: 'pink' }, { color: 'red' }] },
        ],
      },
    ],
  })
  expect(one!.swatches).toBeUndefined()
  expect(both!.swatches).toEqual([{ color: 'pink' }, { color: 'red' }])
})

// A point key's row is one swatch carrying its shape and no flat color, so
// dropping a one-swatch list left the exported row with no swatch at all.
test('a lone shaped swatch reaches the export', () => {
  const [row] = legendEntries({
    sections: [
      {
        id: 'shape',
        items: [
          { label: 'INS', swatches: [{ color: 'red', shape: 'diamond' }] },
        ],
      },
    ],
  })
  expect(row!.swatches).toEqual([{ color: 'red', shape: 'diamond' }])
})

// A display with two vocabularies usually has only one that toggles. Carrying
// `hidden` per item is what keeps the strike-through off the other section's
// rows and off the section titles when a label appears in both.
test('hidden travels with the item, not with the label', () => {
  const entries = legendEntries({
    sections: [
      {
        id: 'features',
        title: 'Feature colors',
        items: [{ label: 'Wolf', color: 'red', hidden: true }],
      },
      {
        id: 'rows.color',
        title: 'Group',
        items: [{ label: 'Wolf', color: 'blue' }],
      },
    ],
  })
  expect(entries.map(e => [e.label, e.hidden])).toEqual([
    ['Feature colors', undefined],
    ['Wolf', true],
    ['Group', undefined],
    ['Wolf', undefined],
  ])
})

test('a summary counts values, as a floor where a worker may have stopped', () => {
  expect(legendSummary('Pfam family', 34)).toBe('Pfam family · 34 values')
  expect(legendSummary(undefined, 1)).toBe('1 value')
  expect(legendSummary('Name', 1024, 1024)).toBe('Name · 1024+ values')
})

function boxes(n: number) {
  return { swatches: Array.from({ length: n }, () => ({ color: 'red' })) }
}

test('a strip of several hues leaves the single-box column alone', () => {
  expect(
    legendSwatchColumns([{ color: 'grey' }, { color: 'blue' }, boxes(7), {}]),
  ).toBe(1)
  expect(legendSwatchColumns([{ color: 'grey' }, {}, boxes(3)])).toBe(1)
})

test('a key of het/hom pairs keeps a two-box column beside its single rows', () => {
  expect(
    legendSwatchColumns([boxes(2), boxes(2), boxes(2), { color: 'grey' }]),
  ).toBe(2)
})

// The wedge a width ramp draws in place of a color band: both renderers take
// its outline from here, so a figure and the screen agree.
test('a wedge tapers from the thin end to the thick one, centred in its box', () => {
  const wedge = { minPx: 1, maxPx: 9 }
  expect(legendWedgeHeight(wedge)).toBe(9)
  const points = legendWedgePoints(wedge, 60)
    .split(' ')
    .map(pair => pair.split(',').map(Number))
  expect(points).toEqual([
    [0, 4],
    [60, 0],
    [60, 9],
    [0, 5],
  ])
})

test('a wedge is never thinner than a hairline, however small the range', () => {
  expect(legendWedgeHeight({ minPx: 0, maxPx: 0 })).toBe(1)
  const [first] = legendWedgePoints({ minPx: 0, maxPx: 0 }, 10).split(' ')
  expect(first).toBe('0,0')
})

// A key's height budget is a running sum compared against the space it has,
// and every comparison against NaN is false: one NaN row height and the budget
// stops holding at all, so the key draws every row it has and runs off the
// figure. `range` is a stringArray slot whose rule is only a warning, so a
// typo reaches here.
test('a wedge end that is not a number reads as a hairline, never NaN', () => {
  expect(legendWedgeHeight({ minPx: 1, maxPx: Number.NaN })).toBe(1)
  expect(legendWedgeHeight({ minPx: Number.NaN, maxPx: 8 })).toBe(8)
  expect(legendWedgeHeight({ minPx: Number.NaN, maxPx: Number.NaN })).toBe(1)
  expect(
    legendWedgePoints({ minPx: Number.NaN, maxPx: Number.NaN }, 10),
  ).not.toContain('NaN')
})

// The wedge is narrow on purpose; its labels are not, and two wide numbers
// printed at its ends would meet in the middle.
test('a ramp row is as wide as its two labels need, past the bar', () => {
  expect(legendLabelsWidth(60, 10, 12)).toBe(60)
  expect(legendLabelsWidth(60, 31, 37)).toBe(74)
})

// An empty ramp is a blank bar said on purpose: `linear-gradient(to right, )`
// is not CSS, so the declaration is dropped and the box shows whatever is
// behind it.
test('a ramp with no stops asks for no gradient rather than a broken one', () => {
  expect(
    legendGradientCss({ stops: [], minLabel: '', maxLabel: '' }, '#fff'),
  ).toBe('none')
})
