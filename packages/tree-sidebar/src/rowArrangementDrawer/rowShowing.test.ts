import { hiddenValues, toggledValue, valueShows } from './rowShowing.ts'

test('unticking a value writes one noneOf on its field, and ticking it back removes the entry', () => {
  const hidden = toggledValue([], 'group', 'y')
  expect(hidden).toEqual([{ field: 'group', noneOf: ['y'] }])
  expect(toggledValue(hidden, 'group', 'y')).toEqual([])
})

test('unticking (no value) adds valid: true beside the values', () => {
  const both = toggledValue([{ field: 'group', noneOf: ['y'] }], 'group', '')
  expect(both).toEqual([{ field: 'group', noneOf: ['y'], valid: true }])
  expect(hiddenValues(both, 'group')).toEqual(['y', ''])
  expect(toggledValue(both, 'group', 'y')).toEqual([
    { field: 'group', valid: true },
  ])
})

test("a header menu leaves another field's entries and a config's oneOf on its own field alone", () => {
  const config = [
    { field: 'group', oneOf: ['x', 'y'] },
    { field: 'age', gte: 3 },
  ]
  const next = toggledValue(config, 'group', 'y')
  expect(next).toEqual([...config, { field: 'group', noneOf: ['y'] }])
  expect(valueShows(next, 'group', 'x')).toBe(true)
  expect(valueShows(next, 'group', 'y')).toBe(false)
  expect(valueShows(next, 'group', 'z')).toBe(false)
})

test('a row with no value shows under a value exclusion', () => {
  expect(valueShows([{ field: 'group', noneOf: ['y'] }], 'group', '')).toBe(
    true,
  )
})
