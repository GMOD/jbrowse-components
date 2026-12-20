import { createTestEnvironment } from './testEnv.ts'

// "Save track data" off a BEDPE or STAR-Fusion file writes every record, so the
// dialog says a filter is not applied, and only where one is set.
test('the export says it is unfiltered only where a filter is set', () => {
  const plain = createTestEnvironment().createDisplay().display
  expect(plain.exportUnfiltered).toBe(false)
  for (const filter of [
    [{ field: 'FILTER', equal: 'PASS' }],
    [{ field: 'minorAlleleFrequency', gte: 0.1 }],
  ]) {
    const { display } = createTestEnvironment({
      displayConfig: { filter },
    }).createDisplay()
    expect(display.exportUnfiltered).toBe(true)
  }
})
