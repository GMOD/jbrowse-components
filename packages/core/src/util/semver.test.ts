import { compareVersions, satisfies } from './semver.ts'

test.each([
  ['1.0.0', '1.0.0', 0],
  ['1.0.1', '1.0.0', 1],
  ['1.0', '1.0.0', 0],
  ['1', '1.0.1', -1],
  ['10.0.0', '9.9.9', 1],
  ['v2.1.0', '2.1.0', 0],
  ['5.0.0-beta.1', '5.0.0', -1],
  ['5.0.0-rc.2', '5.0.0-rc.10', -1],
  ['5.0.0-rc.1', '5.0.0-beta.9', 1],
  ['1.0.0+build5', '1.0.0', 0],
  ['1.2.3.4', '1.2.3.5', -1],
] as const)('compareVersions(%s, %s) is %i', (a, b, expected) => {
  expect(compareVersions(a, b)).toBe(expected)
  expect(compareVersions(b, a)).toBe(-expected || 0)
})

test.each(['', 'latest', '1.2.3.4.5', '1..2'])(
  'compareVersions throws on %j',
  v => {
    expect(() => compareVersions(v, '1.0.0')).toThrow(/not valid semver/)
  },
)

test.each([
  ['5.0.0', '>=5.0.0', true],
  ['4.3.1', '>=5.0.0', false],
  ['2.5.0', '>=2.0.0 <3.0.0', true],
  ['3.0.0', '>=2.0.0 <3.0.0', false],
  ['3.0.0', '>= 2.0.0  <= 3.0.0', true],
  ['5.1.0', '<3.0.0 || >=5.0.0', true],
  ['4.0.0', '<3.0.0 || >=5.0.0', false],
  ['2.4.0', '2.0.0 - 2.5.0', true],
  ['2.6.0', '2.0.0 - 2.5.0', false],
  ['5.2.0', '5.2.0', true],
  ['5.2.1', '5.2.0', false],
  ['5.9.9', '^5.1.0', true],
  ['5.0.9', '^5.1.0', false],
  ['6.0.0', '^5.1.0', false],
  ['0.2.9', '^0.2.3', true],
  ['0.3.0', '^0.2.3', false],
  ['0.0.4', '^0.0.3', false],
  ['5.1.9', '~5.1.2', true],
  ['5.2.0', '~5.1.2', false],
  ['5.4.0', '^5', true],
  ['5.4.0', '5.x', true],
  ['5.0.0-rc.2', '^5.0.0-rc.1', true],
  ['5.0.0', '^5.0.0-rc.1', false],
] as const)('satisfies(%s, %s) is %s', (version, range, expected) => {
  expect(satisfies(version, range)).toBe(expected)
})

test.each(['*', '', 'banana', '=>5.0.0', '!=5.2.0'])(
  'satisfies throws on %j',
  range => {
    expect(() => satisfies('5.0.0', range)).toThrow()
  },
)
