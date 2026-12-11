import { coverageChanges } from './docCoverage.ts'

const baseline = { 'configs with no #example': 10, 'model members': 1236 }

test('a count that grows is a regression and one that falls is a win', () => {
  expect(
    coverageChanges(
      { 'configs with no #example': 11, 'model members': 1200 },
      baseline,
    ),
  ).toEqual({
    grew: [['configs with no #example', 11]],
    fell: [['model members', 1200]],
    missing: [],
  })
})

test('a baseline section the gap list no longer has is missing, not a pass', () => {
  expect(
    coverageChanges({ 'configs with no #example': 10 }, baseline).missing,
  ).toEqual(['model members'])
})

test('a section at zero is present', () => {
  expect(
    coverageChanges(
      { 'configs with no #example': 0, 'model members': 0 },
      baseline,
    ).missing,
  ).toEqual([])
})
