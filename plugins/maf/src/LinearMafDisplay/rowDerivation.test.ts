import { leafNames } from '@jbrowse/tree-sidebar'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { runMafClustering } from './runMafClustering.ts'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

import type { MafRow } from '../types.ts'
import type { LinearMafDisplayModel } from './stateModel.ts'

type Display = LinearMafDisplayModel

// Adapter samples as a `samples` config supplies them: a label and a color
// are the row's own. Canonical order is the guide tree's leaf order.
const SAMPLES = [
  { name: 'hg38', label: 'Human', color: '#aa0000' },
  { name: 'panTro4', label: 'Chimp' },
  { name: 'mm10', label: 'Mouse', color: '#0000aa' },
]

const TREE = '((hg38,panTro4),mm10);'

interface Arrangement {
  domain?: string[]
}

// The arrangement settings, spelled once: the derivation pinned below is what
// has to survive their move into the `rows` object, so this helper is all of
// the file that move may change.
function arrangementConfig({ domain }: Arrangement) {
  return domain ? { rows: { sort: domain } } : {}
}

function loaded({
  tree,
  ...arrangement
}: Arrangement & { tree?: boolean } = {}) {
  const { display } = createMafTestEnvironment({
    displayConfig: arrangementConfig(arrangement),
  }).createDisplay()
  display.setSamples({
    samples: SAMPLES,
    treeNewick: tree ? TREE : undefined,
    samplesCanonical: true,
  })
  return display
}

// At bp 102 hg38 carries G and the other two T, so a sort there puts the T
// block first.
function landRegion(display: Display) {
  stageDetailRegion(
    display,
    0,
    testWireRegionData(
      [
        {
          startBp: 100,
          refSeq: 'ACGT',
          rows: [
            { sampleId: 'hg38', seq: 'ACGT' },
            { sampleId: 'panTro4', seq: 'ACTT' },
            { sampleId: 'mm10', seq: 'ACTT' },
          ],
        },
      ],
      { coverage: emptyMafCoverage(100), refSampleId: 'hg38' },
    ),
  )
}

async function cluster(display: Display, order: number[], tree: string) {
  await runMafClustering({
    model: display,
    rpcManager: { call: async () => ({ order, tree }) },
    sessionId: 'session',
    regions: [{ assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 }],
    signal: new AbortController().signal,
    statusCallback: () => {},
  })
}

function row({ name, label, rowColor }: MafRow) {
  return { name, label, rowColor }
}

function derived(display: Display) {
  return {
    drawnRows: display.drawnRows.map(row),
    arrangedRows: display.arrangedRows.map(row),
    rowTree: display.rowTree,
    treeLeaves: display.root && leafNames(display.root),
    treeDrawn: display.hierarchy !== undefined,
    rowNarrowingKey: display.rowNarrowingKey,
    rpcProps: display.rpcProps(),
    rowArrangementIsCustom: display.rowArrangementIsCustom,
  }
}

test('adapter labels and colors are the rows own', () => {
  expect(derived(loaded())).toMatchSnapshot()
})

test('a supplied guide tree leads the rows', () => {
  expect(derived(loaded({ tree: true }))).toMatchSnapshot()
})

test('a declared order rotates a supplied tree', () => {
  expect(derived(loaded({ tree: true, domain: ['mm10'] }))).toMatchSnapshot()
  expect(
    derived(loaded({ tree: true, domain: ['panTro4', 'mm10'] })),
  ).toMatchSnapshot()
})

test('a declared order leads with no tree', () => {
  expect(derived(loaded({ domain: ['mm10', 'panTro4'] }))).toMatchSnapshot()
})

test('a reorder no rotation of the supplied tree produces hides it, and a reset restores it', () => {
  const display = loaded({ tree: true, domain: ['mm10'] })
  const [mm10, hg38, panTro4] = display.arrangedRows
  display.setRowOrder([hg38!, mm10!, panTro4!])
  expect(derived(display)).toMatchSnapshot()
  display.resetRowArrangement()
  expect(derived(display)).toMatchSnapshot()
})

test('a discovered row joins after a reorder', () => {
  const display = loaded()
  display.setRowOrder([{ name: 'mm10' }, { name: 'hg38' }])
  display.setSamples({
    samples: [{ name: 'rn6', label: 'Rat' }],
    treeNewick: undefined,
    samplesCanonical: false,
  })
  expect(derived(display)).toMatchSnapshot()
})

test('a cluster run lands its tree with provenance, and a reset restores the supplied one', async () => {
  const display = loaded({ tree: true })
  await cluster(display, [2, 0, 1], '(mm10,(hg38,panTro4));')
  expect(derived(display)).toMatchSnapshot()
  expect(display.rowTreeProvenance).toMatchSnapshot()
  display.resetRowArrangement()
  expect(derived(display)).toMatchSnapshot()
})

test('a cluster run rotates towards the declared order', async () => {
  const display = loaded({ domain: ['panTro4'] })
  await cluster(display, [2, 0, 1], '(mm10,(hg38,panTro4));')
  expect(derived(display)).toMatchSnapshot()
})

test('a focus narrows the rows and the fetch key', () => {
  const display = loaded({ tree: true })
  display.setRowFocus(['panTro4', 'hg38'])
  expect(derived(display)).toMatchSnapshot()
  display.setRowFocus(['mm10', 'hg38'])
  expect(derived(display)).toMatchSnapshot()
  display.setRowFocus(undefined)
  expect(derived(display)).toMatchSnapshot()
})

test('a focused cluster run keeps the hidden row after the clade', async () => {
  const display = loaded({ tree: true, domain: ['mm10'] })
  display.setRowFocus(['hg38', 'panTro4'])
  await cluster(display, [1, 0], '(panTro4,hg38);')
  expect(derived(display)).toMatchSnapshot()
  display.setRowFocus(undefined)
  expect(derived(display)).toMatchSnapshot()
})

test('hiding the reference row prunes it from the rows and the tree', () => {
  const display = loaded({ tree: true })
  landRegion(display)
  display.setShowReferenceRow(false)
  expect(derived(display)).toMatchSnapshot()
  display.setRowFocus(['hg38', 'panTro4'])
  expect(derived(display)).toMatchSnapshot()
})

test('a reorder to a rotation keeps the supplied tree beside a relabel and a recolor, and a reset returns', () => {
  const display = loaded({ tree: true })
  const [hg38, panTro4, mm10] = display.arrangedRows
  display.setRowColorPins(new Map([['panTro4', '#123456']]))
  display.setRowLabels({ [mm10!.name]: 'House mouse' })
  display.setRowOrder([mm10!, hg38!, panTro4!])
  expect(derived(display)).toMatchSnapshot()
  display.resetRowArrangement()
  expect(derived(display)).toMatchSnapshot()
})

test('a recolor over an adapter color, in place', () => {
  const display = loaded()
  display.setRowColorPins(new Map([['hg38', '#00ff00']]))
  expect(derived(display)).toMatchSnapshot()
})

test('sort at a column keeps the supplied tree a hidden row would part', () => {
  const display = loaded({ tree: true })
  landRegion(display)
  display.setRowHidden(['panTro4'])
  expect(display.sortRowsByBaseAt('ctgA', 102)).toBe(true)
  expect(display.hierarchy).toBeDefined()
  display.setRowHidden([])
  expect(display.hierarchy).toBeDefined()
})

test('sort at a column orders the rows by base and drops the supplied tree', () => {
  const display = loaded({ tree: true })
  landRegion(display)
  expect(display.sortRowsByBaseAt('ctgA', 102)).toBe(true)
  expect(derived(display)).toMatchSnapshot()
})
