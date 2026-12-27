import { createTestAlignmentsDisplay, oneReadWithMate } from './testUtils.ts'

// A view of two genomes, the track on the second. Both name a contig ctgA, as
// two builds of one organism do.
const beside = { assemblyName: 'other', refName: 'ctgA', start: 0, end: 5000 }

test('an arc ends in its own genome, not where the other holds that position', () => {
  const { display } = createTestAlignmentsDisplay({
    config: { readConnections: { show: true } },
    view: { bpPerPx: 10, offsetPx: 0 },
    regions: [
      beside,
      { end: 1500, groups: [{ data: oneReadWithMate(2000) }] },
      { start: 1500, end: 3000, groups: [{ data: {} }] },
    ],
  })
  const [arc] = display.crossRegionArcsByGroup.get('')!
  expect([arc!.p1RegionIndex, arc!.p2RegionIndex]).toEqual([1, 2])
})

test('a sort at a clicked base keeps the name its own genome gives the contig', () => {
  const { display, session } = createTestAlignmentsDisplay({
    regions: [{ ...beside, refName: 'chr1' }, {}],
  })
  // the first genome lists ctgA as an alias, as hg38 lists `1` for chr1
  const { assemblyManager } = session
  const own = assemblyManager.get
  assemblyManager.get = (name: string) =>
    name === 'other'
      ? { ...own('volvox')!, getCanonicalRefName2: () => 'chr1' }
      : own(name)
  display.setSort({ field: 'strand', pos: 1000, refName: 'ctgA' })
  expect(display.sortColumn?.refName).toBe('ctgA')
})
