import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { runMafClustering } from './runMafClustering.ts'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

// The MAF's own name for its reference, deliberately not the view's assembly
// (`volvox`) — the case `refSample` exists for, and the one where the two
// possible answers differ.
const REF = 'hg38'

function sample(id: string) {
  return { name: id, label: id }
}

function makeDisplay(samples: string[], showReferenceRow = true) {
  const { display } = createMafTestEnvironment().createDisplay()
  display.setShowReferenceRow(showReferenceRow)
  display.setSamples({
    samples: samples.map(sample),
    treeNewick: `((${samples[0]},${samples[1]}),${samples[2]});`,
    samplesCanonical: true,
  })
  return display
}

// One landed region whose blocks name `refSampleId`, which is the only thing
// that tells the display which row the reference is.
function landRegion(
  display: ReturnType<typeof makeDisplay>,
  refSampleId = REF,
) {
  stageDetailRegion(
    display,
    0,
    testWireRegionData(
      [
        {
          startBp: 100,
          refSeq: 'AAAA',
          rows: [{ sampleId: refSampleId, seq: 'AAAA', srcRefName: 'chr1' }],
        },
      ],
      { coverage: emptyMafCoverage(0), refSampleId },
    ),
  )
}

function rowNames(d: ReturnType<typeof makeDisplay>) {
  return d.drawnRows.map(s => s.name)
}

// Names of the positioned dendrogram's leaves, in draw order. `leaves` is
// internal to tree-sidebar, and this only has to walk three nodes.
function leafNames(node: {
  data?: { name?: string }
  children?: unknown[] | null
}): string[] {
  const children = node.children as (typeof node)[] | null | undefined
  return children?.length
    ? children.flatMap(c => leafNames(c))
    : [node.data?.name ?? '']
}

// The summary tier carries no reference: until a detail region names it, the
// row is the one naming the view's assembly, here by an alias (the HPRC
// summary file's `GRCh38` under an `hg38` view).
test('a hidden reference drops its row before any detail region lands', () => {
  const { display } = createMafTestEnvironment({
    assemblyAliases: { GRCh38: 'volvox' },
  }).createDisplay()
  display.setShowReferenceRow(false)
  display.setSamples({
    samples: ['GRCh38', 'HG002.1', 'HG002.2'].map(sample),
    treeNewick: undefined,
    samplesCanonical: false,
  })
  expect(display.drawnRows.map(s => s.name)).toEqual(['HG002.1', 'HG002.2'])
})

// The view shows `mm10` first, and the track is on `volvox`.
test('the reference is the track’s genome where the view shows another first', () => {
  const makeTwoGenome = (samples: string[]) => {
    const { display } = createMafTestEnvironment({
      extraAssemblyNames: ['mm10'],
    }).createDisplay({
      regions: ['mm10', 'volvox'].map(assemblyName => ({
        assemblyName,
        refName: 'ctgA',
        start: 0,
        end: 100,
      })),
    })
    display.setShowReferenceRow(false)
    display.setSamples({
      samples: samples.map(sample),
      treeNewick: undefined,
      samplesCanonical: true,
    })
    return display
  }
  expect(rowNames(makeTwoGenome(['volvox', 'mm10', 'rn6']))).toEqual([
    'mm10',
    'rn6',
  ])
  expect(makeTwoGenome(['mm10', 'rn6']).defaultCodonSpecies).toBe('volvox')
})

// Under the default mismatch coloring the reference's own row matches at every
// column, so it draws as a solid match-colored bar carrying no information.
// UCSC omits it. The FASTA export keeps it.
test('a hidden reference stays in the export', () => {
  const display = makeDisplay([REF, 'panTro4', 'mm10'], false)
  landRegion(display)
  expect(rowNames(display)).toEqual(['panTro4', 'mm10'])
  expect(display.shownRows.map(s => s.name)).toEqual([REF, 'panTro4', 'mm10'])
})

test('hiding the reference drops its row and leaves the others in order', () => {
  const display = makeDisplay([REF, 'panTro4', 'mm10'])
  landRegion(display)
  expect(rowNames(display)).toEqual([REF, 'panTro4', 'mm10'])

  display.setShowReferenceRow(false)
  expect(rowNames(display)).toEqual(['panTro4', 'mm10'])
})

// The region store is where the worker's answer arrives and it is emptied under
// the display — `clearAllRpcData` on chromosome navigation. Read back out of
// that store, the reference id would revert to the view's assembly name, which
// is a different string exactly here — and the row the user hid would reappear
// until the next region landed.
test('the hidden row stays hidden once the alignment data is dropped', () => {
  const display = makeDisplay([REF, 'panTro4', 'mm10'])
  landRegion(display)
  display.setShowReferenceRow(false)

  display.clearAllRpcData()
  expect(display.rpcDataMap.size).toBe(0)
  expect(rowNames(display)).toEqual(['panTro4', 'mm10'])
})

// A track can be re-pointed at another adapter, or have `refSample`
// edited, without the display being torn down — `invalidateSettings` keeps the
// instance. A latched id would go on hiding the row the old config named.
test('a later region naming a different reference moves the hidden row', () => {
  const display = makeDisplay([REF, 'panTro4', 'mm10'])
  landRegion(display)
  display.setShowReferenceRow(false)
  expect(rowNames(display)).toEqual(['panTro4', 'mm10'])

  landRegion(display, 'panTro4')
  expect(rowNames(display)).toEqual([REF, 'mm10'])
})

// The guide tree still carries the reference's leaf, and
// `computeClusterHierarchy` declines to position a tree that no longer
// describes the rows — so without pruning it too, hiding one row would take the
// whole dendrogram with it.
test('the dendrogram survives the hidden row', () => {
  const display = makeDisplay([REF, 'panTro4', 'mm10'])
  landRegion(display)
  expect(display.hierarchy && leafNames(display.hierarchy)).toEqual([
    REF,
    'panTro4',
    'mm10',
  ])

  display.setShowReferenceRow(false)
  expect(display.hierarchy && leafNames(display.hierarchy)).toEqual([
    'panTro4',
    'mm10',
  ])
})

test('a run clustered with the reference hidden keeps its tree once the row shows', async () => {
  const display = makeDisplay([REF, 'panTro4', 'mm10'])
  landRegion(display)
  display.setShowReferenceRow(false)
  const call = jest.fn((_session: string, _method: string, args: unknown) => {
    const { sources } = args as { sources: string[] }
    expect(sources).toEqual([REF, 'panTro4', 'mm10'])
    return Promise.resolve({
      order: [2, 1, 0],
      tree: `((mm10,panTro4),${REF});`,
    })
  })
  await runMafClustering({
    model: display,
    rpcManager: { call },
    sessionId: 'test',
    regions: [{ assemblyName: REF, refName: 'chr1', start: 100, end: 104 }],
    signal: new AbortController().signal,
    statusCallback: () => {},
  })
  expect(display.hierarchy && leafNames(display.hierarchy)).toEqual([
    'mm10',
    'panTro4',
  ])

  display.setShowReferenceRow(true)
  expect(display.hierarchy && leafNames(display.hierarchy)).toEqual([
    'mm10',
    'panTro4',
    REF,
  ])
})
