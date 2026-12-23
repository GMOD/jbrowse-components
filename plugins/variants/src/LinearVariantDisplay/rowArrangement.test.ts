import { setConf } from '@jbrowse/core/configuration'
import { leafNames } from '@jbrowse/tree-sidebar'

import { runGenotypeClustering } from '../shared/runGenotypeClustering.ts'
import { RECORDS_BAND_OFF, createTestEnvironment } from './testEnv.ts'

import type { ClusterNodeData } from '@jbrowse/tree-sidebar'

// Sample metadata as samplesTsv supplies it: `population` is what "Color by…"
// and "Group by…" key on.
const SOURCES = [
  { name: 'S0', population: 'AFR' },
  { name: 'S1', population: 'EUR' },
  { name: 'S2', population: 'AFR' },
]

// A clustering run's output: rows in tree-leaf order, plus the newick whose
// leaves are those same names in that same order (hclust's `order` is exactly
// `toNewick`'s leaf order, which is what makes leaf i land on row i).
const CLUSTERED = [{ name: 'S2' }, { name: 'S0' }, { name: 'S1' }]
const CLUSTERED_TREE = '((S2,S0),S1);'
const RUN = {
  provenance: { regions: [{ refName: 'ctgA', start: 0, end: 100 }] },
}

function clusteredDisplay() {
  const { display } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  display.setSources(SOURCES)
  display.setRowOrder(CLUSTERED, { tree: CLUSTERED_TREE, ...RUN })
  return display
}

function rowNames(display: { drawnRows: { name: string }[] }) {
  return display.drawnRows.map(s => s.name)
}

describe('recoloring does not disturb the arrangement', () => {
  it('keeps a clustered order and its tree when coloring by a sample attribute', () => {
    const display = clusteredDisplay()
    display.setRowColorChoice('population')

    expect(rowNames(display)).toEqual(['S2', 'S0', 'S1'])
    expect(display.rowTree).toBe(CLUSTERED_TREE)
    // the dendrogram still positions, i.e. its leaves are still these rows
    expect(display.hierarchy).toBeDefined()
    expect(display.drawnRows.every(s => s.rowColor)).toBe(true)
  })

  it('clearing the coloring strips the palette without resetting the order', () => {
    const display = clusteredDisplay()
    display.setRowColorChoice('population')
    display.setRowColorChoice('')

    expect(rowNames(display)).toEqual(['S2', 'S0', 'S1'])
    expect(display.rowTree).toBe(CLUSTERED_TREE)
    expect(display.drawnRows.some(s => s.rowColor)).toBe(false)
  })

  // Rows are haplotypes after a phased clustering run, while `adapterSamples`
  // is still sample-level — re-deriving from it halved the row count.
  it('keeps the haplotype rows in phased mode', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setRowsField('haplotype')
    display.setSources(SOURCES)
    const haplotypes = ['S2', 'S0', 'S1'].flatMap(sampleName => [
      { name: `${sampleName} HP1`, sampleName, HP: 0 },
      { name: `${sampleName} HP2`, sampleName, HP: 1 },
    ])
    display.setRowOrder(haplotypes, {
      tree: '(((S2 HP1,S2 HP2),(S0 HP1,S0 HP2)),(S1 HP1,S1 HP2));',
    })

    display.setRowColorChoice('population')

    expect(rowNames(display)).toEqual(haplotypes.map(s => s.name))
    expect(display.hierarchy).toBeDefined()
  })
})

describe('the facet bands over the arranged order', () => {
  it('bands the rows a drag left behind', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setSources(SOURCES)
    display.setRowOrder([{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }])
    display.facetByField('population')

    // AFR (S0, S2) leads; within the band the dragged order survives
    expect(rowNames(display)).toEqual(['S0', 'S2', 'S1'])
  })

  // The band is resolved on the read, over whatever `rows.sort` holds, so a drag
  // that moves a sample into another band has nowhere to land.
  it('snaps a cross-band drag back', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setSources(SOURCES)
    display.facetByField('population')
    expect(rowNames(display)).toEqual(['S0', 'S2', 'S1'])

    // drag the EUR sample to the top, across the AFR band
    display.setRowOrder([{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }])

    expect(rowNames(display)).toEqual(['S0', 'S2', 'S1'])
    expect(display.rowSort).toEqual(['S1', 'S0', 'S2'])
  })

  // The bands win over a whole-cohort tree: a band draws only a clade of
  // exactly its rows, and AFR (S0, S2) is none in this one.
  it('wins over a cluster tree that holds no clade of a band', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setSources(SOURCES)
    display.setRowOrder([{ name: 'S0' }, { name: 'S1' }, { name: 'S2' }], {
      tree: '((S0,S1),S2);',
    })

    display.facetByField('population')

    expect(rowNames(display)).toEqual(['S0', 'S2', 'S1'])
    expect(display.rowTree).toBe('((S0,S1),S2);')
    expect(display.hierarchy).toBeUndefined()
    expect(display.treelessBandCount).toBe(1)
  })

  it('keeps the bands when a reorder drops the tree', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setSources(SOURCES)
    display.setRowOrder([{ name: 'S0' }, { name: 'S1' }, { name: 'S2' }], {
      tree: '((S0,S1),S2);',
      ...RUN,
    })
    display.facetByField('population')

    display.setRowOrder([{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }])

    expect(display.rowTree).toBeUndefined()
    expect(rowNames(display)).toEqual(['S0', 'S2', 'S1'])
  })

  // A phased run's order names haplotype rows, and expansion spreads every source
  // field onto each one — so the attribute the band reads is there.
  it('bands the haplotype rows a phased run produced', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setRowsField('haplotype')
    display.setSources(SOURCES)
    display.setCellData({
      samplePloidy: Object.fromEntries(SOURCES.map(s => [s.name, 2])),
    } as unknown as Parameters<typeof display.setCellData>[0])
    display.setRowOrder(
      ['S0', 'S1', 'S2'].flatMap(sampleName => [
        { name: `${sampleName} HP1`, sampleName, HP: 0 },
        { name: `${sampleName} HP2`, sampleName, HP: 1 },
      ]),
    )

    display.facetByField('population')

    expect(rowNames(display)).toEqual([
      'S0 HP1',
      'S0 HP2',
      'S2 HP1',
      'S2 HP2',
      'S1 HP1',
      'S1 HP2',
    ])
  })
})

test("a reorder hides the config's own tree, and Reset row order returns both", () => {
  const { display } = createTestEnvironment({
    displayConfig: { ...RECORDS_BAND_OFF, rows: { tree: '((S0,S1),S2,S9);' } },
  }).createDisplay()
  display.setSources(SOURCES)
  expect(rowNames(display)).toEqual(['S0', 'S1', 'S2'])
  expect(display.hierarchy).toBeDefined()

  display.setRowOrder([{ name: 'S0' }, { name: 'S2' }, { name: 'S1' }])
  expect(rowNames(display)).toEqual(['S0', 'S2', 'S1'])
  expect(display.hierarchy).toBeUndefined()

  display.resetRowArrangement()
  expect(rowNames(display)).toEqual(['S0', 'S1', 'S2'])
  expect(display.hierarchy).toBeDefined()
})

describe('a tree per band', () => {
  const COHORT = [
    { name: 'S0', population: 'AFR' },
    { name: 'S1', population: 'EUR' },
    { name: 'S2', population: 'AFR' },
    { name: 'S3', population: 'EUR' },
  ]

  async function bandedRun() {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setSources(COHORT)
    display.facetByField('population')
    const partitions: unknown[] = []
    await runGenotypeClustering({
      model: display,
      rpcManager: {
        call: async (_sessionId, _method, args) => {
          partitions.push(args.partition)
          return { order: [2, 0, 3, 1], tree: '((S2,S0),(S3,S1));' }
        },
      },
      sessionId: 'session',
      regions: [{ assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 9 }],
      signal: new AbortController().signal,
      statusCallback: () => {},
    })
    return { display, partitions }
  }

  const bandTrees = (display: { hierarchy?: { children: unknown } }) =>
    (display.hierarchy?.children as { data: ClusterNodeData }[]).map(clade =>
      leafNames(clade.data),
    )

  it('clusters each band apart and writes one order and one forest', async () => {
    const { display, partitions } = await bandedRun()

    expect(partitions).toEqual([
      [
        ['S0', 'S2'],
        ['S1', 'S3'],
      ],
    ])
    expect(display.rowSort).toEqual(['S2', 'S0', 'S3', 'S1'])
    expect(display.rowTree).toBe('((S2,S0),(S3,S1));')
    expect(display.hierarchy?.forestRoot).toBe(true)
    expect(bandTrees(display)).toEqual([
      ['S2', 'S0'],
      ['S3', 'S1'],
    ])
  })

  it('a sample added to one band hides that band’s tree alone', async () => {
    const { display } = await bandedRun()
    display.setSources([...COHORT, { name: 'S4', population: 'EUR' }])

    expect(rowNames(display)).toEqual(['S2', 'S0', 'S3', 'S1', 'S4'])
    expect(bandTrees(display)).toEqual([['S2', 'S0']])
    expect(display.treelessBandCount).toBe(1)
  })

  it('moving the bands keeps every tree', async () => {
    const { display } = await bandedRun()
    setConf(display, 'facet', { field: 'population', sort: ['EUR'] })

    expect(rowNames(display)).toEqual(['S3', 'S1', 'S2', 'S0'])
    expect(bandTrees(display)).toEqual([
      ['S3', 'S1'],
      ['S2', 'S0'],
    ])
    expect(display.treelessBandCount).toBe(0)
  })
})

describe('the config `domain` seeds the sample order', () => {
  function domainDisplay(domain: string[]) {
    const { display } = createTestEnvironment({
      displayConfig: { rows: { sort: domain } },
    }).createDisplay()
    display.setSources(SOURCES)
    return display
  }

  it('leads with the samples it names and leaves the rest in file order', () => {
    expect(rowNames(domainDisplay(['S2']))).toEqual(['S2', 'S0', 'S1'])
  })

  it('ignores a sample the file does not have', () => {
    expect(rowNames(domainDisplay(['T9', 'S1']))).toEqual(['S1', 'S0', 'S2'])
  })

  // The facet bands within the seeded order rather than against it: AFR (S0,
  // S2) before EUR (S1), and S2 leads its band because the domain put it there.
  it('bands a facet within it', () => {
    const display = domainDisplay(['S2'])
    display.facetByField('population')

    expect(rowNames(display)).toEqual(['S2', 'S0', 'S1'])
  })

  // The seed is the config's own `rows.sort`, so a track nobody has touched
  // is not offered "Reset row order".
  it('is not a custom row order', () => {
    const display = domainDisplay(['S2'])
    expect(display.rowSort).toEqual(['S2'])
    expect(display.rowArrangementIsCustom).toBe(false)
  })

  it('offers the reset once the rows move off it, and returns to it', () => {
    const display = domainDisplay(['S2'])
    display.setRowOrder([{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }])
    expect(display.rowArrangementIsCustom).toBe(true)

    display.resetRowArrangement()

    expect(rowNames(display)).toEqual(['S2', 'S0', 'S1'])
    expect(display.rowArrangementIsCustom).toBe(false)
  })

  // The seed is applied once, to the adapter order. A recolor or a refacet
  // re-arranges the rows on screen, and re-seeding there would move S2 back
  // to the front over a drag and, over a clustering run, drop the tree.
  it('does not re-seed a dragged order on a recolor', () => {
    const display = domainDisplay(['S2'])
    display.setRowOrder([{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }])
    display.setRowColorChoice('population')

    expect(rowNames(display)).toEqual(['S1', 'S0', 'S2'])
    expect(display.rowArrangementIsCustom).toBe(true)
  })

  it('keeps a clustered order and its tree on a recolor', () => {
    const display = domainDisplay(['S2'])
    const clustered = [{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }]
    const tree = '((S1,S0),S2);'
    display.setRowOrder(clustered, { tree })
    display.setRowColorChoice('population')

    expect(rowNames(display)).toEqual(['S1', 'S0', 'S2'])
    expect(display.rowTree).toBe(tree)
    expect(display.hierarchy).toBeDefined()
  })

  it('bands a facet within a dragged order rather than the seed', () => {
    const display = domainDisplay(['S2'])
    display.setRowOrder([{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }])
    display.facetByField('population')

    expect(rowNames(display)).toEqual(['S0', 'S2', 'S1'])
  })
})

describe('a rows.field switch keeps the arrangement', () => {
  function landPloidy(display: ReturnType<typeof clusteredDisplay>) {
    display.setCellData({
      samplePloidy: { S0: 2, S1: 2, S2: 2 },
    } as unknown as Parameters<typeof display.setCellData>[0])
  }

  // A haplotype row answers to its sample's name, so the focus, the order and
  // the per-sample tree all read across the switch: the tree's sample leaves
  // fork over each sample's haplotype rows.
  it('keeps the focus, the order and the tree, the tree forking per sample', () => {
    const display = clusteredDisplay()
    display.setRowFocus(['S2', 'S0'])

    display.setRowsField('haplotype')
    landPloidy(display)

    expect(display.rowFocus?.slice()).toEqual(['S2', 'S0'])
    expect(display.rowSort).toEqual(['S2', 'S0', 'S1'])
    expect(display.rowTree).toBe(CLUSTERED_TREE)
    expect(rowNames(display)).toEqual(['S2 HP1', 'S2 HP2', 'S0 HP1', 'S0 HP2'])
    expect(display.hierarchy).toBeDefined()
    expect(leafNames(display.root!)).toEqual(rowNames(display))
    expect(display.treeOnFinerRows).toBe(false)
  })

  // A supplied tree, with no provenance, rotates towards `rows.sort`, which
  // names its sample leaves, before they fork over the haplotype rows
  it('rotates a supplied sample tree to the order before forking it', () => {
    const { display } = createTestEnvironment({
      displayConfig: {
        ...RECORDS_BAND_OFF,
        rows: { field: 'haplotype', tree: '((S0,S1),S2);', sort: ['S2', 'S0'] },
      },
    }).createDisplay()
    display.setSources(SOURCES)
    landPloidy(display)

    expect(rowNames(display)).toEqual([
      'S2 HP1',
      'S2 HP2',
      'S0 HP1',
      'S0 HP2',
      'S1 HP1',
      'S1 HP2',
    ])
    expect(display.hierarchy).toBeDefined()
  })

  it.each([
    [
      'Edit plot',
      (d: ReturnType<typeof clusteredDisplay>) => {
        d.applyPlot({ rows: { field: 'haplotype' } })
      },
    ],
    [
      'a settings bag',
      (d: ReturnType<typeof clusteredDisplay>) => {
        d.applyDisplaySettings({ rows: 'haplotype' })
      },
    ],
  ])('keeps them the same way when %s moves rows.field', (_, write) => {
    const display = clusteredDisplay()
    display.setRowFocus(['S2', 'S0'])

    write(display)

    expect(display.rowsField).toBe('haplotype')
    expect(display.rowFocus?.slice()).toEqual(['S2', 'S0'])
    expect(display.rowTree).toBe(CLUSTERED_TREE)
  })

  // A session spec's track entry writes the field and the arrangement in one
  // bag; the trio figures' haplotype labels came through this way.
  it('takes the rows a settings bag states beside the field', () => {
    const display = clusteredDisplay()

    display.applyDisplaySettings({
      rows: {
        field: 'haplotype',
        sort: ['S1 HP2', 'S0 HP1'],
        labels: { 'S1 HP2': 'One hap2', 'S0 HP1': 'Zero hap1' },
        colors: { 'S1 HP2': '#123456' },
      },
    })
    landPloidy(display)

    expect(
      display.drawnRows.slice(0, 3).map(s => [s.name, s.label, s.rowColor]),
    ).toEqual([
      ['S1 HP2', 'One hap2', '#123456'],
      ['S0 HP1', 'Zero hap1', undefined],
      ['S0 HP2', undefined, undefined],
    ])
  })

  // What phased mode arranged waits unseen in sample mode, read as samples
  // there, and comes back as it was.
  it('round-trips a phased order, labels, colors and tree through sample mode', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setSources(SOURCES)
    display.setRowsField('haplotype')
    landPloidy(display)
    const phasedOrder = [
      'S2 HP1',
      'S0 HP2',
      'S1 HP1',
      'S2 HP2',
      'S0 HP1',
      'S1 HP2',
    ]
    display.setRowOrder(
      phasedOrder.map(name => ({ name })),
      {
        tree: `(((('S2 HP1','S0 HP2'),'S1 HP1'),('S2 HP2','S0 HP1')),'S1 HP2');`,
        ...RUN,
      },
    )
    setConf(display, ['rows', 'labels'], {
      'S0 HP1': 'paternal',
      S1: 'Mother',
    })
    setConf(display, ['rows', 'colors'], { 'S2 HP2': '#0000ff' })
    const phased = () =>
      display.drawnRows.map(s => [s.name, s.label, s.rowColor])
    const before = phased()
    expect(rowNames(display)).toEqual(phasedOrder)
    expect(display.hierarchy).toBeDefined()

    display.setRowsField('sample')

    expect(rowNames(display)).toEqual(['S2', 'S0', 'S1'])
    expect(display.drawnRows.map(s => s.label)).toEqual([
      undefined,
      undefined,
      'Mother',
    ])
    expect(display.drawnRows.map(s => s.rowColor)).toEqual([
      undefined,
      undefined,
      undefined,
    ])
    expect(display.hierarchy).toBeUndefined()
    expect(display.treeOnFinerRows).toBe(true)
    expect(display.staleTreeHint?.text).toMatch(/clustered per haplotype/)

    display.setRowsField('haplotype')

    expect(phased()).toEqual(before)
    expect(before.map(([, label]) => label)).toEqual([
      undefined,
      undefined,
      'Mother HP1',
      undefined,
      'paternal',
      'Mother HP2',
    ])
    expect(display.hierarchy).toBeDefined()
  })

  // A hosted config's population order, and one the reader wrote over it,
  // read across the phased toggle, where the toggle used to reset the
  // reader's to the config's.
  it.each([
    ['the hosted order', undefined, ['S1', 'S2', 'S0']],
    ["a reader's order over it", ['S0', 'S1', 'S2'], ['S0', 'S1', 'S2']],
  ])('keeps %s across the phased toggle', (_, reorder, order) => {
    const { display } = createTestEnvironment({
      displayConfig: {
        ...RECORDS_BAND_OFF,
        rows: { sort: ['S1', 'S2', 'S0'] },
      },
    }).createDisplay()
    display.setSources(SOURCES)
    if (reorder) {
      display.setRowOrder(reorder.map(name => ({ name })))
    }
    expect(rowNames(display)).toEqual(order)

    display.setRowsField('haplotype')
    landPloidy(display)

    expect(rowNames(display)).toEqual(
      order.flatMap(name => [`${name} HP1`, `${name} HP2`]),
    )
    display.setRowsField('sample')
    expect(rowNames(display)).toEqual(order)
  })

  it('leaves everything alone when the field does not change', () => {
    const display = clusteredDisplay()
    display.setRowFocus(['S2', 'S0'])

    display.setRowsField(display.rowsField)

    expect(display.rowFocus?.slice()).toEqual(['S2', 'S0'])
    expect(display.rowTree).toBe(CLUSTERED_TREE)
  })

  // A reorder is not a rename: the filter still names rows that exist, so the
  // user's focused clade survives a "Sort by genotype" or a dialog reorder.
  it('survives a reorder that invalidates the tree', () => {
    const display = clusteredDisplay()
    display.setRowFocus(['S2', 'S0'])

    display.setRowOrder([{ name: 'S1' }, { name: 'S0' }, { name: 'S2' }])

    expect(display.rowTree).toBeUndefined()
    expect(display.rowFocus?.slice()).toEqual(['S2', 'S0'])
    expect(rowNames(display)).toEqual(['S0', 'S2'])
  })
})

describe('an adapter swap to a new cohort', () => {
  // An order none of whose names is a current sample is a previous dataset's,
  // and the tree beside it names rows that are gone.
  it('resets a stale arrangement, its tree and its subtree filter', () => {
    const display = clusteredDisplay()
    display.setRowFocus(['S2', 'S0'])
    display.setRowColorChoice('population')

    const cohortB = [
      { name: 'T0', population: 'EAS' },
      { name: 'T1', population: 'SAS' },
    ]
    display.setSources(cohortB)

    expect(display.rowFocus).toBeUndefined()
    expect(display.rowTree).toBeUndefined()
    expect(rowNames(display)).toEqual(['T0', 'T1'])
    // the configured coloring is re-seeded against the new cohort
    expect(display.drawnRows.every(s => s.rowColor)).toBe(true)
  })

  it('keeps the arrangement when the cohorts overlap', () => {
    const display = clusteredDisplay()

    display.setSources([...SOURCES, { name: 'S3', population: 'EUR' }])

    expect(display.rowTree).toBe(CLUSTERED_TREE)
    // the order keeps and the new sample appends
    expect(rowNames(display)).toEqual(['S2', 'S0', 'S1', 'S3'])
  })
})

// The interned payload one variant's worth of genotypes reaches the model as:
// codes are 1-based indices into `genotypeDict`, aligned to `sampleNames`.
const ONE_VARIANT = {
  simplifiedFeatures: [
    { id: 'v1', data: { refName: 'chr1', start: 0, end: 1, name: 'v1' } },
  ],
  perRegionCellData: {
    0: {
      featureInfo: [
        { featureId: 'v1', genotypeCodes: Uint32Array.from([1, 2, 3]) },
      ],
    },
  },
  sampleNames: ['S0', 'S1', 'S2'],
  genotypeDict: ['0/0', '0/1', '1/1'],
}

describe('sorting by genotype keeps what the arrangement put on the rows', () => {
  function sortableDisplay() {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setSources(SOURCES)
    display.setCellData(
      ONE_VARIANT as unknown as Parameters<typeof display.setCellData>[0],
    )
    return display
  }

  // The sort computes a fresh order, and the palette "Color by…" had just
  // written once went with it: the rows reordered correctly and every sidebar
  // swatch went blank, while the menu still showed Population ticked.
  it('keeps the colorBy palette through a sort', () => {
    const display = sortableDisplay()
    display.setRowColorChoice('population')
    const before = new Map(display.drawnRows.map(s => [s.name, s.rowColor]))
    expect([...before.values()].every(Boolean)).toBe(true)

    display.sortByGenotype('v1')

    // hom-alt leads, no-call last — so the order really did change
    expect(rowNames(display)).toEqual(['S2', 'S1', 'S0'])
    expect(display.drawnRows.every(s => s.rowColor)).toBe(true)
    // ...and each row kept ITS color, not merely some color
    for (const s of display.drawnRows) {
      expect(s.rowColor).toBe(before.get(s.name))
    }
  })

  // In phased mode the sorted rows are haplotypes — the same failure as above,
  // in the mode neither test above runs in.
  it('keeps the colorBy palette through a sort in phased mode', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    display.setRowsField('haplotype')
    display.setSources(SOURCES)
    display.setCellData({
      ...ONE_VARIANT,
      samplePloidy: {
        S0: 2,
        S1: 2,
        S2: 2,
      },
    } as unknown as Parameters<typeof display.setCellData>[0])
    display.setRowColorChoice('population')
    const before = new Map(display.drawnRows.map(s => [s.name, s.rowColor]))
    expect(display.drawnRows).toHaveLength(6)
    expect([...before.values()].every(Boolean)).toBe(true)

    display.sortByGenotype('v1')

    expect(display.drawnRows).toHaveLength(6)
    expect(display.drawnRows.every(s => s.rowColor)).toBe(true)
    for (const s of display.drawnRows) {
      expect(s.rowColor).toBe(before.get(s.name))
    }
  })

  // Same rule, for the overrides the arrangement dialog writes rather than a
  // palette: `rows.labels` and `rows.colors` hold them by name, so they follow the
  // row.
  it('keeps a hand-set label and color through a sort', () => {
    const display = sortableDisplay()
    display.setRowColorPins(new Map([['S0', 'red']]))
    display.setRowLabels({ S0: 'first' })

    display.sortByGenotype('v1')

    expect(rowNames(display)).toEqual(['S2', 'S1', 'S0'])
    expect(display.drawnRows.find(s => s.name === 'S0')).toMatchObject({
      label: 'first',
      rowColor: 'red',
    })
  })
})

describe('a sample named as another sample’s haplotype row', () => {
  it('warns once per listing, naming the sample', () => {
    const { display } = createTestEnvironment({
      displayConfig: RECORDS_BAND_OFF,
    }).createDisplay()
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const listing = [{ name: 'X' }, { name: 'X HP1' }, { name: 'Y' }]
    display.setSources(listing)
    display.setSources(listing.map(source => ({ ...source })))
    const collisions = warn.mock.calls
      .map(([message]) => String(message))
      .filter(message => message.includes('haplotype row'))
    warn.mockRestore()
    expect(collisions).toEqual([
      expect.stringMatching(/^Sample "X HP1" is also the name of another/),
    ])
  })
})

describe('the tooltip over a haplotype row', () => {
  it('names the row from 1, by its composed label where the sample has one', () => {
    const { display } = createTestEnvironment({
      displayConfig: {
        ...RECORDS_BAND_OFF,
        rows: { field: 'haplotype', labels: { S1: 'Mother' } },
      },
    }).createDisplay()
    display.setSources(SOURCES)
    display.setCellData({
      samplePloidy: { S0: 2, S1: 2, S2: 2 },
    } as unknown as Parameters<typeof display.setCellData>[0])
    const headings = display.drawnRows.map(
      source =>
        display
          .tooltipTextOf({ name: source.name, genotype: '' })
          ?.split('\n')[0],
    )
    expect(headings).toEqual([
      'S0 HP1',
      'S0 HP2',
      'Mother HP1',
      'Mother HP2',
      'S2 HP1',
      'S2 HP2',
    ])
  })
})

describe('haplotype row labels', () => {
  function phased(
    sources: { name: string; label?: string }[],
    rows: Record<string, unknown>,
    samplePloidy: Record<string, number>,
  ) {
    const { display } = createTestEnvironment({
      displayConfig: {
        ...RECORDS_BAND_OFF,
        rows: { field: 'haplotype', ...rows },
      },
    }).createDisplay()
    display.setSources(sources)
    display.setCellData({
      samplePloidy,
    } as unknown as Parameters<typeof display.setCellData>[0])
    return display
  }
  const labelsOf = (display: ReturnType<typeof phased>) =>
    display.drawnRows.map(s => [s.name, s.label])

  // chrX: haploid here, with a second haplotype the order still names
  it('a haploid sample beside a named second haplotype composes both', () => {
    const display = phased(
      [{ name: 'S0' }, { name: 'S1' }],
      { sort: ['S1 HP2'], labels: { S1: 'Father' } },
      { S0: 2, S1: 1 },
    )
    expect(labelsOf(display)).toEqual([
      ['S1 HP2', 'Father HP2'],
      ['S0 HP1', undefined],
      ['S0 HP2', undefined],
      ['S1 HP1', 'Father HP1'],
    ])
  })

  it('a haploid sample alone reads as the sample', () => {
    const display = phased(
      [{ name: 'S0' }, { name: 'S1' }],
      { labels: { S1: 'Father' } },
      { S0: 2, S1: 1 },
    )
    expect(labelsOf(display).at(-1)).toEqual(['S1 HP1', 'Father'])
  })

  it("the samples file's label composes with each haplotype", () => {
    const display = phased(
      [
        { name: 'S0', label: 'Mom' },
        { name: 'S1', label: 'Dad' },
      ],
      {},
      { S0: 2, S1: 1 },
    )
    expect(labelsOf(display)).toEqual([
      ['S0 HP1', 'Mom HP1'],
      ['S0 HP2', 'Mom HP2'],
      ['S1 HP1', 'Dad'],
    ])
  })
})
