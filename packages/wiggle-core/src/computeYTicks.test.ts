import { computeYTicks } from './computeYTicks.ts'

test('a log axis over allele frequencies ticks at powers of ten, labelled in plain decimals', () => {
  const t = computeYTicks({
    height: 200,
    domain: [2 ** -20, 1],
    scaleType: 'log',
  })
  expect(t?.items.map(i => i.value)).toEqual([1e-6, 1e-4, 0.01, 1])
  expect(t?.items.map(i => i.label)).toEqual([
    '0.000001',
    '0.0001',
    '0.01',
    '1',
  ])
})

test('a log axis over a single decade still ticks', () => {
  const t = computeYTicks({ height: 200, domain: [1, 8], scaleType: 'log' })
  expect(t?.items.length).toBeGreaterThan(1)
})

test.each([
  [16384, '16384'],
  [1e5, '100000'],
  [2 ** 20, '1048576'],
])('a log axis spells out a large endpoint of %d', (max, label) => {
  const t = computeYTicks({ height: 60, domain: [1, max], scaleType: 'log' })
  expect(t?.items.map(i => i.label)).toEqual(['1', label])
})

test('a log axis spells out a small endpoint', () => {
  const t = computeYTicks({ height: 60, domain: [1e-7, 1], scaleType: 'log' })
  expect(t?.items.map(i => i.label)).toEqual(['0.0000001', '1'])
})
