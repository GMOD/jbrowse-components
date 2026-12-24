import { formatScore } from './numericUtils.ts'

test.each([
  [1e-10, '1e-10'],
  [1.5e-20, '1.5e-20'],
  [-2e-100, '-2e-100'],
  [1.234e-7, '1.23e-7'],
  [0.00001, '0.00001'],
  [0.05, '0.05'],
  [2.5, '2.5'],
  [10, '10'],
  [99.95, '100'],
  [1500.4, '1500'],
  [0, '0'],
])('formatScore(%d) reads %s', (value, expected) => {
  expect(formatScore(value)).toBe(expected)
})
