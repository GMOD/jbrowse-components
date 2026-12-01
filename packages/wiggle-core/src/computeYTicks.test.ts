import { computeYTicks } from './computeYTicks.ts'

test('a log axis over allele frequencies ticks at powers of ten, labelled compactly', () => {
  const t = computeYTicks({
    height: 200,
    domain: [2 ** -20, 1],
    scaleType: 'log',
  })
  expect(t?.items.map(i => i.value)).toEqual([1e-6, 1e-4, 0.01, 1])
  expect(t?.items.map(i => i.label)).toEqual(['1e-6', '1e-4', '0.01', '1'])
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

test.each([
  [2 ** -20, '9.54e-7'],
  [1e-7, '1e-7'],
  [1e-3, '0.001'],
  [2 ** -9, '0.00195313'],
])('a log axis shortens an endpoint of %d only below 0.001', (min, label) => {
  const t = computeYTicks({ height: 60, domain: [min, 1], scaleType: 'log' })
  expect(t?.items.map(i => i.label)).toEqual([label, '1'])
})

test('a log axis spells out its 0.001 tick', () => {
  const t = computeYTicks({
    height: 200,
    domain: [1e-4, 1],
    scaleType: 'log',
  })
  expect(t?.items.map(i => i.label)).toEqual([
    '1e-4',
    '0.001',
    '0.01',
    '0.1',
    '1',
  ])
})
