import { runGenotypeClustering } from '../shared/runGenotypeClustering.ts'
import { RECORDS_BAND_OFF, createTestEnvironment } from './testEnv.ts'

// The phased counterpart to clusterTreeLands.test.ts. There the rows the tree
// names are samples; here they are haplotypes, and the display only knows how
// many each sample has once `samplePloidy` has arrived on `cellData`.
const SOURCES = [{ name: 'S0' }, { name: 'S1' }, { name: 'S2' }]

const SAMPLE_PLOIDY = {
  S0: 2,
  S1: 2,
  S2: 2,
}

// Six haplotype rows, reordered so S2's pair leads. hclust's `order` is the leaf
// order of the newick it returns, so leaf i lands on row i.
const HAPLOTYPE_ORDER = [4, 5, 0, 1, 2, 3]
const HAPLOTYPE_TREE = '(((S2 HP1,S2 HP2),(S0 HP1,S0 HP2)),(S1 HP1,S1 HP2));'

const regions = [
  { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 100 },
]

async function clusterPhased() {
  const { display } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  display.setSources(SOURCES)
  display.setRowsField('haplotype')
  // samplePloidy reaches the model only through cellData, which is what
  // `clusterInputsReady` waits for in phased mode
  display.setCellData({
    samplePloidy: SAMPLE_PLOIDY,
    rowNames: ['S0 HP1', 'S0 HP2', 'S1 HP1', 'S1 HP2', 'S2 HP1', 'S2 HP2'],
  } as unknown as Parameters<typeof display.setCellData>[0])

  await runGenotypeClustering({
    model: display,
    rpcManager: {
      call: async () => ({ order: HAPLOTYPE_ORDER, tree: HAPLOTYPE_TREE }),
    },
    sessionId: 'session-1',
    regions,
    signal: new AbortController().signal,
    statusCallback: () => {},
  })
  return display
}

test('phased mode reports itself ready to cluster once samplePloidy lands', () => {
  const { display } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  display.setSources(SOURCES)
  display.setRowsField('haplotype')
  expect(display.clusterInputsReady).toBe(false)

  display.setCellData({
    samplePloidy: SAMPLE_PLOIDY,
    rowNames: [],
  } as unknown as Parameters<typeof display.setCellData>[0])
  expect(display.clusterInputsReady).toBe(true)
})

test('a phased clustering run leaves a drawable dendrogram', async () => {
  const display = await clusterPhased()

  expect(display.rowTree).toBe(HAPLOTYPE_TREE)
  expect(display.drawnRows.map(s => s.name)).toEqual([
    'S2 HP1',
    'S2 HP2',
    'S0 HP1',
    'S0 HP2',
    'S1 HP1',
    'S1 HP2',
  ])
  // the check treeDescribesRows makes before it will position the dendrogram
  expect(display.hierarchy).toBeDefined()
})

test('a phased cluster does not change the sample set the fetch asks for', async () => {
  const display = await clusterPhased()

  // sampleFilter names samples, so a haplotype-level order must not look like
  // a new row set and trigger a refetch
  expect(display.sampleFilter).toEqual(['S0', 'S1', 'S2'])
})
