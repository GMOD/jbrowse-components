import { findMenuItem, menuSubItems } from '@jbrowse/display-test-utils'

import { RECORDS_BAND_OFF, createTestEnvironment } from './testEnv.ts'

// What decides whether clustering may run, and the menu row that reports it.
// `autoClusterReady` is two or more rows on screen AND `clusterInputsReady` (the
// fetched inputs are here); the dialog's button and the declarative
// `runClustering: true` autorun both gate on it. The run itself is pinned in
// LinearVariantDisplay/clusterAutorunGate.test.ts.
//
// Driven off a real display because the gates read `sources`, a getter over
// `adapterSamples`, `layout` and `subtreeFilter` that a stub would have to
// restate.
function display(sources?: { name: string }[]) {
  const { display } = createTestEnvironment({
    displayConfig: { ...RECORDS_BAND_OFF, genotypes: { show: true } },
  }).createDisplay()
  if (sources) {
    display.setSources(sources)
  }
  return display
}

const one = [{ name: 'HG001' }]
const two = [{ name: 'HG001' }, { name: 'HG002' }]

// `clusterInputsReady` is "have the fetched inputs landed", and in allele-count
// mode the sample list alone satisfies it — so these rows also fix which half
// of the conjunction each case is failing on.
test('the auto path needs the inputs AND the rows', () => {
  expect(display().clusterInputsReady).toBe(false)
  expect(display().autoClusterReady).toBe(false)

  // inputs, no rows
  expect(display([]).autoClusterReady).toBe(false)
  expect(display(one).clusterInputsReady).toBe(true)
  expect(display(one).autoClusterReady).toBe(false)

  // both
  expect(display(two).clusterInputsReady).toBe(true)
  expect(display(two).autoClusterReady).toBe(true)
})

// Phased clustering clusters haplotypes, which needs the per-sample ploidy that
// rides with cellData — so rows alone are not enough there, and the conjunction
// has to keep failing on the other half.
// The run clusters the rows on screen, so a clade focused down to one row has
// nothing to order — and `clusterMatrix` refuses below two rows, so an ungated
// run is an error dialog rather than a no-op.
test('a subtree filter down to one row closes the gate', () => {
  const d = display(two)
  expect(d.autoClusterReady).toBe(true)

  d.setRowFocus(['HG001'])
  expect(d.autoClusterReady).toBe(false)

  d.setRowFocus(undefined)
  expect(d.autoClusterReady).toBe(true)
})

test('phased mode holds the auto path back until the ploidy lands', () => {
  const d = display(two)
  d.setRowsField('haplotype')

  expect(d.clusterInputsReady).toBe(false)
  expect(d.autoClusterReady).toBe(false)
})

// The menu row those two getters surface, which is the only place a user is
// told any of this.
function clusterRow(sources?: { name: string }[]) {
  const row = findMenuItem(
    menuSubItems(display(sources).trackMenuItems(), 'Clustering'),
    'Cluster rows by genotype...',
  )
  if (!row) {
    throw new Error('no "Cluster rows by genotype..." row')
  }
  return row
}

test('offers clustering once there are two samples to cluster', () => {
  expect(clusterRow([{ name: 'HG001' }, { name: 'HG002' }]).disabled).toBe(
    false,
  )
})

test('refuses to cluster a single sample, and says which is missing', () => {
  const row = clusterRow([{ name: 'HG001' }])

  expect(row.disabled).toBe(true)
  expect(row.disabledHelpText).toBe('Needs at least two rows to cluster')
})

// Before the adapter reports its samples the count is not "one", it is unknown
// — `adapterSamples` is undefined — and a row that blamed the cohort would be
// wrong about why it is off.
test('says it is still loading before the samples arrive', () => {
  const row = clusterRow()

  expect(row.disabled).toBe(true)
  expect(row.disabledHelpText).toBe('Loading samples...')
})

// Before `samplePloidy` the phased rows are still samples, and a submit would
// write a sample order over the haplotype rows the display is about to draw.
test('the phased arrangement dialog waits for the haplotype rows', () => {
  const d = display(two)
  d.setRowsField('haplotype')
  const arrangement = () =>
    findMenuItem(d.trackMenuItems(), 'Edit colors/arrangement...')
  expect(arrangement()).toMatchObject({ disabled: true })

  d.setCellData({
    samplePloidy: { HG001: 2, HG002: 2 },
    rowNames: [],
    perRegionCellData: {},
  } as unknown as Parameters<typeof d.setCellData>[0])
  expect(arrangement()).toMatchObject({ disabled: false })
})
