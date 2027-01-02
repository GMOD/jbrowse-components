import { getConf, setConf } from '@jbrowse/core/configuration'

import { emptyMafWireRegionData } from './components/coverage.fixture.ts'
import { createMafTestEnvironment, stageDetailRegion } from './testEnv.ts'

const TREE = '((hg38,panTro4),mm10);'

function sample(id: string) {
  return { name: id, label: id }
}

function rowNames(display: { drawnRows?: { name: string }[] }) {
  return display.drawnRows?.map(s => s.name)
}

describe('a discovered row set widens under a custom arrangement', () => {
  // A sample-discovery track learns of a genome only from the region whose
  // blocks contain it, so the row set grows as the user scrolls. `rows.sort`
  // is an ordering hint, never the row set, so a species revealed by a later
  // region still gets a row.
  it('gives a newly discovered species a row after a reorder', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: [sample('hg38'), sample('panTro4')],
      treeNewick: undefined,
      samplesCanonical: false,
    })
    display.setRowOrder([{ name: 'panTro4' }, { name: 'hg38' }])

    display.setSamples({
      samples: [sample('mm10')],
      treeNewick: undefined,
      samplesCanonical: false,
    })

    expect(rowNames(display)).toEqual(['panTro4', 'hg38', 'mm10'])
  })

  // The other half of the union: a region that re-reports a species the display
  // already knows supplies the newer label/color without moving the row. Adapter
  // configs carry a per-sample color, and a discovery track can meet the same
  // species again in a later region — first-seen order is what keeps the rows
  // from reshuffling under the user while that happens.
  it('takes the newer label and color without reordering', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: [sample('hg38'), sample('panTro4')],
      treeNewick: undefined,
      samplesCanonical: false,
    })
    display.setSamples({
      samples: [{ name: 'panTro4', label: 'Chimp', color: 'red' }],
      treeNewick: undefined,
      samplesCanonical: false,
    })

    expect(rowNames(display)).toEqual(['hg38', 'panTro4'])
    expect(display.drawnRows[1]).toMatchObject({
      name: 'panTro4',
      label: 'Chimp',
      rowColor: 'red',
    })
  })

  it('drops an ordered row the data no longer has', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: [sample('hg38'), sample('panTro4')],
      treeNewick: undefined,
      // config/tree-derived sets are authoritative, so they replace
      samplesCanonical: true,
    })
    display.setRowOrder([
      { name: 'panTro4' },
      { name: 'hg38' },
      { name: 'gone' },
    ])

    expect(rowNames(display)).toEqual(['panTro4', 'hg38'])
  })
})

describe('a copy row sits under its sample however the regions reported it', () => {
  // A batch unions its regions' samples in first-seen order, so a copy found
  // only in a later region arrives after every sample.
  it.each([true, false])('samplesCanonical %s', samplesCanonical => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: ['A', 'B', 'C', 'A~2'].map(sample),
      treeNewick: undefined,
      samplesCanonical,
    })

    expect(rowNames(display)).toEqual(['A', 'A~2', 'B', 'C'])
  })
})

// `((hg38,panTro4),mm10)` has four of the six orders of its leaves as
// rotations; hg38, mm10, panTro4 parts the sister pair, so no rotation lists
// it.
describe('the guide tree draws while a rotation of it lists `rows.sort`', () => {
  function treedDisplay() {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      // getSamples orders the sample list by the tree's leaves, which is what
      // lets leaf i land on row i
      samples: [sample('hg38'), sample('panTro4'), sample('mm10')],
      treeNewick: TREE,
      samplesCanonical: true,
    })
    return display
  }

  const named = (names: string[]) => names.map(name => ({ name }))

  function reorder(display: ReturnType<typeof treedDisplay>, names: string[]) {
    display.setRowOrder(named(names))
  }

  it('positions against the worker tree with no arrangement', () => {
    const display = treedDisplay()
    expect(display.rowTree).toBe(TREE)
    expect(display.hierarchy).toBeDefined()
  })

  // the tree still holds the reference leaf, and nothing was ever clustered
  it('says nothing of a hidden tree while the alignments are hidden', () => {
    const { display } = createMafTestEnvironment({
      assemblyAliases: { hg38: 'volvox' },
    }).createDisplay()
    display.setSamples({
      samples: [sample('hg38'), sample('panTro4'), sample('mm10')],
      treeNewick: TREE,
      samplesCanonical: true,
    })
    display.setShowReferenceRow(false)
    expect(rowNames(display)).toEqual(['panTro4', 'mm10'])
    expect(display.hierarchy).toBeDefined()
    display.setShowAlignments(false)
    expect(display.hierarchy).toBeUndefined()
    expect(display.staleTreeHint).toBeUndefined()
  })

  it('keeps the tree of a run that parts a copy from its species', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: ['mm10', 'hg38', 'mm10~2', 'rn6'].map(sample),
      treeNewick: undefined,
      samplesCanonical: true,
    })
    const order = ['mm10', 'hg38', 'mm10~2', 'rn6']
    display.setRowOrder(named(order), {
      tree: '((mm10,hg38),(mm10~2,rn6));',
      provenance: { regions: [], settings: [] },
    })
    expect(rowNames(display)).toEqual(order)
    expect(display.hierarchy).toBeDefined()
  })

  it('takes a copy not loaded along when its species is reordered', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    const load = (samples: string[]) => {
      display.setSamples({
        samples: samples.map(sample),
        treeNewick: TREE,
        samplesCanonical: true,
      })
    }
    load(['hg38', 'panTro4', 'mm10'])
    reorder(display, ['hg38', 'hg38~2', 'panTro4', 'mm10'])
    reorder(display, ['mm10', 'hg38', 'panTro4'])
    load(['hg38', 'hg38~2', 'panTro4', 'mm10'])
    expect(rowNames(display)).toEqual(['mm10', 'hg38', 'hg38~2', 'panTro4'])
    expect(display.hierarchy).toBeDefined()
  })

  // Cactus writes a second copy where a block aligns a species twice
  it('forks a species over the copy a block aligns beside it', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: ['hg38', 'panTro4', 'mm10', 'mm10~2'].map(sample),
      treeNewick: TREE,
      samplesCanonical: true,
    })
    expect(rowNames(display)).toEqual(['hg38', 'panTro4', 'mm10', 'mm10~2'])
    expect(display.hierarchy).toBeDefined()
    expect(display.staleTreeHint).toBeUndefined()
  })

  it('keeps drawing after a reorder a rotation produces', () => {
    const display = treedDisplay()
    reorder(display, ['mm10', 'hg38', 'panTro4'])

    expect(display.rowTree).toBe(TREE)
    expect(display.hierarchy).toBeDefined()
    expect(rowNames(display)).toEqual(['mm10', 'hg38', 'panTro4'])
  })

  it('rotates towards a partial order written in the session', () => {
    const display = treedDisplay()
    reorder(display, ['panTro4'])

    expect(display.rowSort).toEqual(['panTro4'])
    expect(display.hierarchy).toBeDefined()
    expect(rowNames(display)).toEqual(['panTro4', 'hg38', 'mm10'])
  })

  it('stops positioning after a reorder no rotation produces', () => {
    const display = treedDisplay()
    reorder(display, ['hg38', 'mm10', 'panTro4'])

    expect(display.staleTreeHint?.text).toMatch(/order splits its clades/)
    expect(display.hierarchy).toBeUndefined()
    expect(rowNames(display)).toEqual(['hg38', 'mm10', 'panTro4'])
  })

  // A submit that moves no row writes no order, so the relabel is all it
  // leaves behind.
  it('keeps drawing after a relabel', () => {
    const display = treedDisplay()
    display.setRowLabels({ hg38: 'Human' })

    expect(display.rowSort).toEqual([])
    expect(display.rowLabels).toEqual({ hg38: 'Human' })
    expect(display.rowTree).toBe(TREE)
    expect(display.hierarchy).toBeDefined()
  })

  it('draws a run tree over the guide tree, and a reset returns to it', () => {
    const display = treedDisplay()
    const runTree = '((hg38,mm10),panTro4);'
    display.setRowOrder(named(['hg38', 'mm10', 'panTro4']), {
      tree: runTree,
      provenance: { regions: [{ refName: 'ctgA', start: 0, end: 100 }] },
    })

    expect(display.rowTree).toBe(runTree)
    expect(display.hierarchy).toBeDefined()
    expect(rowNames(display)).toEqual(['hg38', 'mm10', 'panTro4'])
    expect(display.orderDropsRowTree(['mm10', 'hg38', 'panTro4'])).toBe(true)

    display.resetRowArrangement()

    expect(display.rowTree).toBe(TREE)
    expect(display.hierarchy).toBeDefined()
    expect(rowNames(display)).toEqual(['hg38', 'panTro4', 'mm10'])
  })

  it('restores the worker tree when the arrangement is cleared', () => {
    const display = treedDisplay()
    reorder(display, ['hg38', 'mm10', 'panTro4'])

    display.resetRowArrangement()

    expect(display.rowTree).toBe(TREE)
    expect(display.hierarchy).toBeDefined()
    expect(rowNames(display)).toEqual(['hg38', 'panTro4', 'mm10'])
  })

  // The filter is a set of row names, valid with or without a tree, and its
  // "Show all rows" track-menu item is not gated on one.
  it('keeps a subtree filter across a reorder that hides the tree', () => {
    const display = treedDisplay()
    display.setRowFocus(['hg38', 'panTro4'])
    expect(rowNames(display)).toEqual(['hg38', 'panTro4'])

    reorder(display, ['panTro4', 'mm10', 'hg38'])

    expect(display.staleTreeHint?.text).toMatch(/order splits its clades/)
    expect(display.rowFocus).toEqual(['hg38', 'panTro4'])
    expect(rowNames(display)).toEqual(['panTro4', 'hg38'])
  })
})

describe('the declared `rows.sort` seeds the row order', () => {
  function domainDisplay(domain: string[]) {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows: { sort: domain } },
    }).createDisplay()
    display.setSamples({
      samples: [sample('hg38'), sample('panTro4'), sample('mm10')],
      treeNewick: TREE,
      samplesCanonical: true,
    })
    return display
  }

  it('leads with the species it names and leaves the rest in tree order', () => {
    expect(rowNames(domainDisplay(['mm10']))).toEqual([
      'mm10',
      'hg38',
      'panTro4',
    ])
  })

  it('ignores a species the data does not have', () => {
    expect(rowNames(domainDisplay(['rn6', 'panTro4']))).toEqual([
      'panTro4',
      'hg38',
      'mm10',
    ])
  })

  // The domain turns the guide tree rather than overruling it: mouse's branch
  // comes to the top and the dendrogram keeps drawing, because it is the same
  // tree. The rows follow its leaves, so `treeDescribesRows` holds by
  // construction rather than by luck.
  it('rotates the guide tree it leads with, and still draws it', () => {
    const display = domainDisplay(['mm10'])
    expect(display.rowTree).toBe(TREE)
    expect(display.hierarchy).toBeDefined()
    expect(rowNames(display)).toEqual(['mm10', 'hg38', 'panTro4'])
  })

  it('leaves the guide tree drawing when it agrees with the leaf order', () => {
    const display = domainDisplay(['hg38', 'panTro4'])
    expect(rowNames(display)).toEqual(['hg38', 'panTro4', 'mm10'])
    expect(display.hierarchy).toBeDefined()
  })

  // A species brings its clade with it, which is the whole difference from
  // placing each named row outright: that would read panTro4, mm10, hg38 and
  // leave the dendrogram describing nobody.
  it('keeps a clade together rather than placing each species outright', () => {
    const display = domainDisplay(['panTro4', 'mm10'])
    expect(rowNames(display)).toEqual(['panTro4', 'hg38', 'mm10'])
    expect(display.hierarchy).toBeDefined()
  })

  // Who wrote the domain does not matter: one written in the session rotates
  // the tree as a declared one does.
  it('rotates towards a session domain a rotation lists', () => {
    const display = domainDisplay(['mm10'])
    setConf(display, ['rows', 'sort'], ['panTro4', 'mm10'])
    expect(rowNames(display)).toEqual(['panTro4', 'hg38', 'mm10'])
    expect(display.rowTree).toBe(TREE)
    expect(display.hierarchy).toBeDefined()
  })

  // A declared domain too: the rows follow it, and the guide tree, which
  // cannot describe them, hides.
  it('orders by a domain no rotation lists and hides the guide tree', () => {
    const display = domainDisplay(['hg38', 'mm10', 'panTro4'])
    expect(rowNames(display)).toEqual(['hg38', 'mm10', 'panTro4'])
    expect(display.hierarchy).toBeUndefined()
  })

  // The filter runs over the rotated tree, so focusing the clade keeps the
  // order the domain turned it into.
  it('focuses a clade of the rotated tree in its rotated order', () => {
    const display = domainDisplay(['panTro4'])
    expect(rowNames(display)).toEqual(['panTro4', 'hg38', 'mm10'])

    display.setRowFocus(['hg38', 'panTro4'])

    expect(rowNames(display)).toEqual(['panTro4', 'hg38'])
    expect(display.hierarchy).toBeDefined()
  })

  // A drag, a clustering run or the arrangement drawer writes over the
  // declared order, and "Reset row order" returns to it rather than to the
  // adapter order.
  it('gives way to a reorder and comes back on a reset', () => {
    const display = domainDisplay(['mm10'])
    display.setRowOrder([
      { name: 'panTro4' },
      { name: 'hg38' },
      { name: 'mm10' },
    ])
    expect(rowNames(display)).toEqual(['panTro4', 'hg38', 'mm10'])

    display.resetRowArrangement()

    expect(rowNames(display)).toEqual(['mm10', 'hg38', 'panTro4'])
  })
})

// The adapter schemas advertise a per-sample `color` and the track guide calls
// it "the row's color". It is the row's own `color`, and so its resolved
// `rowColor`, which the label bar draws on screen and in the SVG export.
describe('the configured per-sample color reaches the sidebar', () => {
  it('lands as the row color, and so on the label bar', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    display.setSamples({
      samples: [
        { name: 'hg38', label: 'Human', color: 'red' },
        { name: 'mm10', label: 'Mouse' },
      ],
      treeNewick: undefined,
      samplesCanonical: true,
    })
    expect(display.drawnRows).toEqual([
      { name: 'hg38', label: 'Human', color: 'red', rowColor: 'red' },
      { name: 'mm10', label: 'Mouse', color: undefined },
    ])
  })

  // Resolved, like `drawnRows` it is derived from — an empty row list, not an
  // absent one. "Has the species list arrived" is `rowsReported`, and the
  // label components take an array either way.
  it('is empty before any fetch, like `drawnRows`', () => {
    const { display } = createMafTestEnvironment().createDisplay()
    expect(display.drawnRows).toEqual([])
    expect(display.rowsReported).toBe(false)
  })
})

describe('rows.colors tints a row over the adapter color', () => {
  const SAMPLES = [
    { name: 'hg38', label: 'Human', color: 'red' },
    { name: 'mm10', label: 'Mouse' },
  ]

  function tinted(colors?: Record<string, string>) {
    const { display } = createMafTestEnvironment({
      displayConfig: colors ? { rows: { colors } } : {},
    }).createDisplay()
    display.setSamples({
      samples: SAMPLES,
      treeNewick: undefined,
      samplesCanonical: true,
    })
    return display
  }

  const tints = (display: { drawnRows: { rowColor?: string }[] }) =>
    display.drawnRows.map(s => s.rowColor)

  it('paints a declared entry ahead of the adapter color', () => {
    const display = tinted({ hg38: '#00ff00' })
    expect(tints(display)).toEqual(['#00ff00', undefined])
    expect(display.rowArrangementIsCustom).toBe(false)
  })

  it('writes the colors submitted over the declared ones, and a reset returns', () => {
    const display = tinted({ hg38: '#00ff00' })
    display.setRowColorPins(
      new Map([
        ['hg38', 'red'],
        ['mm10', '#0000ff'],
      ]),
    )
    expect(getConf(display, ['rows', 'colors'])).toEqual({
      hg38: 'red',
      mm10: '#0000ff',
    })
    expect(tints(display)).toEqual(['red', '#0000ff'])
    expect(display.rowArrangementIsCustom).toBe(true)

    display.resetRowArrangement()
    expect(tints(display)).toEqual(['#00ff00', undefined])
    expect(display.rowArrangementIsCustom).toBe(false)
  })

  it('offers a reset for a recolor alone', () => {
    const display = tinted()
    setConf(display, ['rows', 'colors'], { mm10: '#0000ff' })
    expect(display.rowArrangementIsCustom).toBe(true)
  })
})

// The rows agree with what the worker ships for the focus (`visibleRowTest`),
// which no longer falls back to every species.
describe('a focus naming no current species', () => {
  function focused(samplesCanonical: boolean) {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows: { kept: ['rn6'] } },
    }).createDisplay()
    display.setSamples({
      samples: [sample('hg38'), sample('mm10')],
      treeNewick: undefined,
      samplesCanonical,
    })
    return display
  }

  // Saved against rows that have since gone, by a renamed species or another
  // adapter: the list draws what it names, which is nothing, and the notice
  // names the species it missed where the config lists them.
  it('shows no row on a track that lists its species, and names the miss', () => {
    const display = focused(true)
    expect(rowNames(display)).toEqual([])
    expect(display.rowNarrowingKey?.kept).toEqual(['rn6'])
    expect(display.liveNotices).toEqual([
      'rows.kept names no row (rn6), so no row shows',
    ])
    expect(display.rowNarrowingHint?.text).toBe(
      'Showing 0 of 2 rows · Show all',
    )
  })

  it('shows no row on a track that discovers its species, naming none', () => {
    const display = focused(false)
    expect(rowNames(display)).toEqual([])
    expect(display.rowNarrowingKey?.kept).toEqual(['rn6'])
    expect(display.liveNotices).toEqual([
      'rows.kept names no row here, so no row shows',
    ])
  })

  // A copy row exists only where a block aligns the species twice.
  it('names no copy row it missed', () => {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows: { kept: ['hg38', 'mm10~2'] } },
    }).createDisplay()
    display.setSamples({
      samples: [sample('hg38'), sample('mm10')],
      treeNewick: undefined,
      samplesCanonical: true,
    })
    expect(rowNames(display)).toEqual(['hg38'])
    expect(display.liveNotices).toEqual([])
  })
})

// The worker ships a row when the focus names it or the sample it copies
// (`visibleRowTest`), so a focus on a copy alone leaves its sample's row out.
describe('a focus naming a copy row', () => {
  it.each([true, false])('draws the rows the worker ships (listed: %s)', l => {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows: { kept: ['hg38~2', 'mm10'] } },
    }).createDisplay()
    display.setSamples({
      samples: ['hg38', 'hg38~2', 'mm10', 'rn6'].map(sample),
      treeNewick: undefined,
      samplesCanonical: l,
    })
    expect(rowNames(display)).toEqual(['hg38~2', 'mm10'])
  })

  it('naming a copy no block here holds shows no row, and says so', () => {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows: { kept: ['hg38~9'] } },
    }).createDisplay()
    display.setSamples({
      samples: ['hg38', 'hg38~2', 'mm10'].map(sample),
      treeNewick: undefined,
      samplesCanonical: true,
    })
    expect(rowNames(display)).toEqual([])
    expect(display.liveNotices).toEqual([
      'rows.kept names no row here, so no row shows',
    ])
  })

  it('narrows under another narrowing by the same rule, as the drawer asks', () => {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows: { kept: ['hg38~2'], hidden: ['hg38~2'] } },
    }).createDisplay()
    display.setSamples({
      samples: ['hg38', 'hg38~2', 'mm10'].map(sample),
      treeNewick: undefined,
      samplesCanonical: true,
    })
    expect(rowNames(display)).toEqual([])
    expect(
      display
        .narrowRows(display.arrangedRows, {
          ...display.rowNarrowing,
          hidden: [],
        })
        .map(row => row.name),
    ).toEqual(['hg38~2'])
  })

  it('a focus on the sample keeps its copies', () => {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows: { kept: ['hg38'] } },
    }).createDisplay()
    display.setSamples({
      samples: ['hg38', 'hg38~2', 'mm10'].map(sample),
      treeNewick: undefined,
      samplesCanonical: true,
    })
    expect(rowNames(display)).toEqual(['hg38', 'hg38~2'])
  })
})

describe('rows.filter and rows.hidden narrow the species by the worker rule', () => {
  function cladeDisplay(rows: Record<string, unknown>) {
    const { display } = createMafTestEnvironment({
      displayConfig: { rows },
    }).createDisplay()
    display.setSamples({
      samples: [
        { ...sample('hg38'), clade: 'Primates' },
        { ...sample('hg38~2'), clade: 'Primates' },
        { ...sample('panTro4'), clade: 'Primates' },
        { ...sample('mm10'), clade: 'Glires' },
      ],
      treeNewick: TREE,
      samplesCanonical: true,
    })
    return display
  }

  it('a filter leaves the rows whose attribute passes, and says so', () => {
    const display = cladeDisplay({
      filter: [{ field: 'clade', noneOf: ['Glires'] }],
    })
    expect(rowNames(display)).toEqual(['hg38', 'hg38~2', 'panTro4'])
    expect(display.rowNarrowingHint?.text).toBe('Showing 3 of 4 rows')
    expect(display.liveNotices).toEqual([])
  })

  it('a filtered or hidden species is pruned from the tree, which still draws', () => {
    const display = cladeDisplay({})
    display.setRowHidden(['hg38'])
    expect(rowNames(display)).toEqual(['panTro4', 'mm10'])
    expect(display.hierarchy).toBeDefined()
    display.setRowFilter([{ field: 'clade', equal: 'Primates' }])
    expect(rowNames(display)).toEqual(['panTro4'])
    display.showAllRows()
    expect(rowNames(display)).toEqual(['hg38', 'hg38~2', 'panTro4', 'mm10'])
  })

  it('a filter on an attribute no species has names it', () => {
    const display = cladeDisplay({ filter: [{ field: 'order', equal: 'x' }] })
    expect(rowNames(display)).toEqual([])
    expect(display.liveNotices).toEqual([
      'rows.filter tests "order", which no row carries, so it filters out every row',
    ])
  })
})

// The worker's console is where these went before, and nobody reads it.
test("the samples table's warnings show as the display's notices", () => {
  const { display } = createMafTestEnvironment().createDisplay()
  const warning =
    '1 of the 3 samples in the guide tree are not in the metadata file species.tsv'
  display.setSamples({
    samples: [sample('hg38'), sample('mm10')],
    treeNewick: undefined,
    samplesCanonical: true,
    sampleWarnings: [warning],
  })
  expect(display.liveNotices).toContain(warning)
})

test('listed species that align in no region on screen are a notice', () => {
  const { display } = createMafTestEnvironment().createDisplay({
    regions: [0, 1000].map(start => ({
      assemblyName: 'volvox',
      refName: 'ctgA',
      start,
      end: start + 500,
    })),
  })
  const land = (index: number, unmatchedSources?: string) => {
    stageDetailRegion(display, index, {
      ...emptyMafWireRegionData(),
      unmatchedSources,
    })
  }
  land(0, 'none align here')
  land(1, 'none align here either')
  expect(display.liveNotices).toEqual(['none align here'])
  land(1)
  expect(display.liveNotices).toEqual([])
})

// "Show all" empties a config's own `rows.kept`, which has nothing left to
// clear but is still not what the config says.
it("reads the narrowing as custom once Show all empties the config's kept", () => {
  const { display } = createMafTestEnvironment({
    displayConfig: { rows: { kept: ['mm10'] } },
  }).createDisplay()
  display.setSamples({
    samples: [sample('hg38'), sample('mm10')],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  expect(display.rowNarrowingIsCustom).toBe(false)
  display.showAllRows()
  expect(rowNames(display)).toEqual(['hg38', 'mm10'])
  expect(display.rowNarrowingClears).toBe(false)
  expect(display.rowNarrowingIsCustom).toBe(true)
  display.resetRowDefaults()
  expect(rowNames(display)).toEqual(['mm10'])
  expect(display.rowNarrowingIsCustom).toBe(false)
})
