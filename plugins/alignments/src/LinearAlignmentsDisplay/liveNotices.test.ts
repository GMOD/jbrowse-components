import { createTestAlignmentsDisplay } from './testUtils.ts'

const NO_VALUE_NOTICE =
  'facet: no read here carries a value for insertSizeAndOrientation, so every read is in one section'

function facetedDisplay(keys: string[]) {
  return createTestAlignmentsDisplay({
    config: { facet: { field: 'insertSizeAndOrientation' } },
    regions: [{ groups: keys.map(key => ({ key, label: key, data: {} })) }],
  }).display
}

test('a facet no fetched read answers puts every read in one section', () => {
  expect(facetedDisplay(['']).liveNotices).toEqual([NO_VALUE_NOTICE])
})

test('hiding every valued lane does not claim no read carries a value', () => {
  const display = facetedDisplay(['', 'LR'])
  display.hideGroup('LR')
  expect(display.groupOrder.map(g => g.key)).toEqual([''])
  expect(display.liveNotices).toEqual([])
})

function coloredDisplay(field: string, ...columns: string[][]) {
  return createTestAlignmentsDisplay({
    config: { encoding: { color: field } },
    regions: columns.map(readTagValues => ({
      groups: [{ key: '', label: '', data: { readTagValues } }],
    })),
  }).display
}

test('a color field no fetched read answers says so', () => {
  expect(coloredDisplay('nonsense', ['', ''], ['']).liveNotices).toEqual([
    'encoding.color.field: no read here carries a value for nonsense, so every read takes the no-value color',
  ])
})

test.each(['insertSize', 'tlen'])(
  'color by %s points at the paired-end coloring',
  field => {
    expect(coloredDisplay(field, ['']).liveNotices).toEqual([
      expect.stringContaining(
        '"insertSizeAndOrientation" colors by insert size',
      ),
    ])
  },
)

test('a value in any region, no reads, or a field where missing has a meaning, raises nothing', () => {
  expect(coloredDisplay('template_length', [''], ['300']).liveNotices).toEqual(
    [],
  )
  expect(coloredDisplay('insertSize', []).liveNotices).toEqual([])
  for (const field of ['tags.HP', 'mateRefName', 'alignedRefNames', 'strand']) {
    expect(coloredDisplay(field, ['']).liveNotices).toEqual([])
  }
})
