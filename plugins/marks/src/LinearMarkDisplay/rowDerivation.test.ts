import { setConf } from '@jbrowse/core/configuration'
import { colorAt } from '@jbrowse/core/util/markEncoding'
import {
  clickMenuItem,
  findMenuItem,
  menuSubItems,
} from '@jbrowse/display-test-utils'
import { rowSlot } from '@jbrowse/render-core/marks'
import { SCALE_TYPE_LOG } from '@jbrowse/wiggle-core/normalize'
import { waitFor } from '@testing-library/react'

import { markRowMatrixArgs, runMarkClustering } from './runMarkClustering.ts'
import {
  REGION,
  createLoadedDisplay,
  createTestEnvironment,
  features,
  workerResult,
} from './testEnv.ts'

import type { LinearMarkDisplayModel } from './model.ts'

const BARS = [
  {
    mark: 'bar',
    encoding: {
      y: 'score',
      color: { field: 'source', scale: { type: 'ordinal' } },
    },
  },
]

const FAMILY = features([
  { source: 's10', start: 500, end: 900, score: 4 },
  { source: 'mom', start: 0, end: 400, score: 7 },
  { source: 's2', start: 100, end: 300, score: 2 },
  { source: 'dad', start: 200, end: 800, score: 9 },
  { source: 'mom', start: 600, end: 700, score: 3 },
])

function loaded(display: Record<string, unknown>, feats = FAMILY) {
  const { display: model } = createTestEnvironment({
    marks: BARS,
    ...display,
  }).createDisplay()
  model.setRpcData(0, workerResult(model, feats), REGION)
  return model
}

// Each instance the plot draws, on the band it is drawn in: a row the table
// hides draws nothing, and a key draws on its slot.
function drawnLayers(display: LinearMarkDisplayModel) {
  const { rowTable } = display.renderState
  return [...display.rpcDataMap.values()].map(region =>
    region.layers.map(l => {
      const shown = Array.from(l.x.keys()).flatMap(i => {
        const slot = rowSlot(l.row, i, rowTable)
        return slot === undefined ? [] : [{ i, slot }]
      })
      return {
        count: shown.length,
        x: shown.map(({ i }) => l.x[i]!),
        x2: shown.map(({ i }) => l.x2[i]!),
        y: l.y ? shown.map(({ i }) => l.y![i]!) : [],
        row: l.row ? shown.map(({ slot }) => slot) : [],
        color:
          l.color === undefined ? [] : shown.map(({ i }) => colorAt(l, i)!),
      }
    }),
  )
}

function drawn(display: LinearMarkDisplayModel) {
  return {
    request: display.rpcProps().facet,
    rowCount: display.rowCount,
    renderRowHeight: display.renderState.rowHeight,
    domain: display.domain,
    layers: drawnLayers(display),
    valueScales: display.valueScales.map(
      ({ domain, height, offset, bandTops }) => ({
        domain,
        height,
        offset,
        bandTops,
      }),
    ),
    legend: display.colorScales.map(scale =>
      scale.kind === 'categorical'
        ? scale.entries.map(({ value, label, color }) => ({
            value,
            label,
            color,
          }))
        : scale,
    ),
  }
}

test('bars faceted by source draw a band per source under its chip', () => {
  const display = loaded({ facet: 'source' })
  expect(drawn(display)).toMatchSnapshot()
  const { sections, rowCount } = display.facetLayout
  expect({ sections, rowCount }).toMatchSnapshot()
})

test('a facet domain leads the bands and the key', () => {
  const display = loaded({ facet: { field: 'source', sort: ['s10', 'mom'] } })
  expect(drawn(display)).toMatchSnapshot()
})

function sidebar(display: LinearMarkDisplayModel) {
  return {
    arrangedRows: display.arrangedRows.map(({ name, label, rowColor }) => ({
      name,
      label,
      rowColor,
    })),
    drawnRows: display.drawnRows.map(row => row.name),
    rowTree: display.rowTree,
    treeDrawn: display.hierarchy !== undefined,
    rowArrangementIsCustom: display.rowArrangementIsCustom,
    bands: display.facetLayout.sections.map(({ label, firstRow }) => ({
      label,
      firstRow,
    })),
    chips: !display.facetLayout.rows,
  }
}

function rowOfEach(display: LinearMarkDisplayModel, region = 0) {
  const { y, row } = drawnLayers(display)[region]![0]!
  return row.map((slot, i) => `${y[i]}@${slot}`)
}

// What the worker's clustering hands back: its leaves in the order it names
// them, indexed into the rows it was given.
async function clusterRun(display: LinearMarkDisplayModel, tree: string) {
  const leaves = tree.match(/\w+/g)!
  await runMarkClustering({
    model: display,
    regions: [REGION],
    rpcManager: {
      call: (_sessionId, _method, args) =>
        Promise.resolve({
          order: leaves.map(name => args.rows.indexOf(name)),
          tree,
        }),
    },
    sessionId: 'test',
    signal: new AbortController().signal,
    statusCallback: () => {},
  })
}

test('rows draw what the facet drew, one labelled row per source and no chips', () => {
  const rows = loaded({ rows: 'source' })
  expect(drawn(rows)).toEqual(drawn(loaded({ facet: 'source' })))
  expect(sidebar(rows)).toMatchSnapshot()
})

test('a rows domain leads the rows as a facet domain leads the bands', () => {
  const domain = ['s10', 'mom']
  expect(drawn(loaded({ rows: { field: 'source', sort: domain } }))).toEqual(
    drawn(loaded({ facet: { field: 'source', sort: domain } })),
  )
})

test('a reorder moves the drawn rows and the key with them', () => {
  const display = loaded({ rows: 'source' })
  const [dad, mom, s2, s10] = display.arrangedRows
  display.setRowOrder([s10!, s2!, dad!, mom!])
  expect(display.rowSort).toEqual(['s10', 's2', 'dad', 'mom'])
  expect(drawn(display)).toEqual(
    drawn(
      loaded({
        facet: { field: 'source', sort: ['s10', 's2', 'dad', 'mom'] },
      }),
    ),
  )
})

test('a cluster run lands its tree turned towards the seed, and orders the rows', async () => {
  const display = loaded({ rows: { field: 'source', sort: ['s10'] } })
  await clusterRun(display, '((dad,s2),(mom,s10));')
  expect(sidebar(display)).toMatchSnapshot()
  expect(rowOfEach(display)).toEqual(['9@2', '7@1', '3@1', '2@3', '4@0'])
  expect(display.rowTreeProvenance).toMatchSnapshot()
})

test('a cluster run landing after a reorder still names the rows it clustered', async () => {
  const display = loaded({ rows: 'source' })
  const [dad, mom, s2, s10] = display.arrangedRows
  const wanted = ['s2', 'dad', 's10', 'mom']
  const run = runMarkClustering({
    model: display,
    regions: [REGION],
    rpcManager: {
      call: (_sessionId, _method, { rows }) =>
        Promise.resolve({
          order: wanted.map(name => rows.indexOf(name)),
          tree: '',
        }),
    },
    sessionId: 'test',
    signal: new AbortController().signal,
    statusCallback: () => {},
  })
  display.setRowOrder([s10!, s2!, mom!, dad!])
  await run
  expect(display.rowSort).toEqual(wanted)
})

test('a log axis goes with the values a cluster run compares', async () => {
  const display = loaded({ rows: 'source' })
  const { signal } = new AbortController()
  expect((await markRowMatrixArgs(display, [REGION], signal)).scale).toBe(
    undefined,
  )
  display.setScaleType('log')
  const { scale } = await markRowMatrixArgs(display, [REGION], signal)
  expect(scale).toMatchObject({
    scaleType: SCALE_TYPE_LOG,
    domain: display.domain,
  })
})

test('an empty column clusters as 0 only where the compared field counts features', () => {
  const zero = (mark: Record<string, unknown>, ...transform: unknown[]) =>
    loaded({ rows: 'source', transform, marks: [mark] }).emptyColumnIsZero
  const bar = (y: string) => ({ mark: 'bar', encoding: { y } })
  const rect = (field: string) => ({
    mark: 'rect',
    encoding: { color: { field, scale: { type: 'linear' } } },
  })
  const both = {
    type: 'aggregate',
    ops: [
      { op: 'count' },
      { op: 'count', as: 'n' },
      { op: 'mean', field: 'score' },
    ],
  }
  expect(zero(bar('score'))).toBe(false)
  expect(zero(bar('coverage'), { type: 'coverage' })).toBe(true)
  expect(
    zero({ mark: 'bar' }, { type: 'aggregate', ops: [{ op: 'count' }] }),
  ).toBe(true)
  for (const mark of [bar, rect]) {
    expect(zero(mark('count'), both)).toBe(true)
    expect(zero(mark('n'), both)).toBe(true)
    expect(zero(mark('mean_score'), both)).toBe(false)
  }
})

test('a cluster run landing after rows.field moved on writes nothing over the new rows', async () => {
  const display = loaded({ rows: 'source' })
  const run = clusterRun(display, '((dad,s2),(mom,s10));')
  setConf(display, ['rows', 'field'], 'name')
  await expect(run).rejects.toThrow(/aborted/)
  expect(display.rowSort).toEqual([])
  expect(display.rowTree).toBeUndefined()
})

// a ring draws no sidebar, so its rows answer the pointer from the strip's start
test('a clustered ring reserves no sidebar', async () => {
  const display = loaded({ rows: 'source' })
  await clusterRun(display, '((dad,s2),(mom,s10));')
  expect(display.sidebarBounds.right).toBeGreaterThan(0)
  display.setHostHeight(60)
  expect(display.sidebarBounds.right).toBe(0)
})

// The tree outlives a switch to a facet, but with no rows drawn there are no
// rows to position it against, so no sidebar is reserved at the left.
test('a facet in the rows place keeps the tree but reserves no sidebar for it', async () => {
  const display = loaded({ rows: 'source' })
  await clusterRun(display, '((dad,s2),(mom,s10));')
  expect(display.sidebarBounds.right).toBeGreaterThan(0)

  setConf(display, 'facet', 'source')
  display.setRpcData(0, workerResult(display, FAMILY), REGION)
  expect(display.drawsRows).toBe(false)
  expect(display.rowTree).toBe('((dad,s2),(mom,s10));')
  expect(display.sidebarBounds.right).toBe(0)
})

test('a focus draws the rows it keeps and leaves the rest out of the plot', () => {
  const display = loaded({ rows: 'source' })
  display.setRowFocus(['mom', 's10'])
  expect(sidebar(display)).toMatchSnapshot()
  expect(display.rowCount).toBe(2)
  expect(rowOfEach(display)).toEqual(['7@0', '3@0', '4@1'])
  display.setRowFocus(undefined)
  expect(drawn(display)).toEqual(drawn(loaded({ facet: 'source' })))
})

test('sort at a column orders the rows by the value each stands at there', () => {
  const display = loaded({ rows: 'source' })
  expect(display.sortRowsByValueAt('ctgA', 250)).toBe(true)
  expect(display.rowSort).toEqual(['dad', 'mom', 's2', 's10'])
  expect(drawn(display)).toEqual(
    drawn(loaded({ facet: { field: 'source', sort: display.rowSort } })),
  )
  expect(display.sortRowsByValueAt('ctgA', 650)).toBe(true)
  expect(display.rowSort).toEqual(['dad', 's10', 'mom', 's2'])
  expect(drawn(display)).toEqual(
    drawn(loaded({ facet: { field: 'source', sort: display.rowSort } })),
  )
})

test('Sort rows by value here sorts at the base right-clicked, not at the start of the bar under it', () => {
  const display = loaded({ rows: 'source' })
  display.openContextMenu({
    clientX: 0,
    clientY: 0,
    hit: {
      markIndex: 0,
      regionIndex: 0,
      instance: 3,
      featureIndex: 3,
      refName: 'ctgA',
      start: 200,
      end: 800,
      bp: 650,
      y: 9,
      color: undefined,
      colorValue: undefined,
      glyph: undefined,
      row: 0,
      screenX: 0,
      screenY: 0,
    },
  })
  clickMenuItem(display.contextMenuItems(), 'Sort rows by value here')
  expect(display.rowSort).toEqual(['dad', 's10', 'mom', 's2'])
})

test('Sort rows by value here is disabled where only a link draws', () => {
  const display = loaded({
    marks: [{ mark: 'link', encoding: { x2: 'end' } }],
    rows: 'source',
  })
  expect(display.arrangedRows.length).toBeGreaterThan(1)
  expect(display.rowCompare).toBeUndefined()
  display.openContextMenu({
    clientX: 0,
    clientY: 0,
    hit: {
      markIndex: 0,
      regionIndex: 0,
      instance: 0,
      featureIndex: 0,
      refName: 'ctgA',
      start: 500,
      end: 900,
      bp: 500,
      y: undefined,
      color: undefined,
      colorValue: undefined,
      glyph: undefined,
      row: 0,
      screenX: 0,
      screenY: 0,
    },
  })
  expect(
    findMenuItem(display.contextMenuItems(), 'Sort rows by value here'),
  ).toMatchObject({
    disabled: true,
    disabledHelpText:
      'No bar, point, line, rule or rect mark draws at this zoom',
  })
})

test('a region arriving with a new value adds its row, and the arranged rows keep their places', () => {
  const nextRegion = { ...REGION, refName: 'ctgB' }
  const { display } = createLoadedDisplay({
    config: { marks: BARS, rows: 'source' },
    regions: [REGION, nextRegion],
  })
  display.setRpcData(0, workerResult(display, FAMILY), REGION)
  const [dad, mom, s2, s10] = display.arrangedRows
  display.setRowLabels({ [mom!.name]: 'Mother' })
  display.setRowOrder([s10!, mom!, dad!, s2!])
  const before = display.discoveredRows
  display.setRpcData(0, workerResult(display, FAMILY), REGION)
  expect(display.discoveredRows).toBe(before)

  display.setRpcData(
    1,
    workerResult(
      display,
      features([
        { source: 'mom', start: 0, end: 100, score: 1 },
        { source: 'aunt', start: 0, end: 100, score: 6 },
      ]),
    ),
    nextRegion,
  )
  expect(display.arrangedRows.map(({ name, label }) => label ?? name)).toEqual([
    's10',
    'Mother',
    'dad',
    's2',
    'aunt',
  ])
  expect(rowOfEach(display, 1)).toEqual(['6@4', '1@1'])
})

const LISTED = [
  { name: 'dad' },
  { name: 'mom', label: 'Mother', color: '#aa0000' },
  { name: 's2' },
  { name: 's10' },
  { name: 's99', label: 'Unsequenced' },
]

async function listingSources(
  display: Record<string, unknown>,
  listed: { name: string; label?: string; color?: string }[] = LISTED,
) {
  const env = createTestEnvironment({ marks: BARS, ...display })
  env.mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'MarkGetRowSources'
      ? Promise.resolve({ field: 'source', sources: listed })
      : new Promise(() => {}),
  )
  const { display: model } = env.createDisplay()
  model.setRpcData(0, workerResult(model, FAMILY), REGION)
  await waitFor(() => {
    expect(model.adapterSources).toBe(listed)
  })
  return model
}

const BLOCKS = features([
  { start: 500, end: 900, score: 4, alignments: { s10: { seq: 'A' }, s2: {} } },
  { start: 0, end: 400, score: 7, alignments: { mom: { seq: 'G' }, dad: {} } },
])
const SPECIES_ROWS = {
  transform: [{ type: 'flatten', field: 'alignments', key: 'species' }],
  rows: 'species',
}
const SPECIES_TREE = '((s10,mom),(dad,s99));'
const SPECIES_LISTING = {
  field: 'alignments',
  sources: [{ name: 's10' }, { name: 'mom' }, { name: 'dad' }, { name: 's99' }],
  tree: SPECIES_TREE,
}

async function listingOf(
  display: Record<string, unknown>,
  listing: {
    field?: string
    sources: { name: string; attributes?: object }[]
    tree?: string
  },
  feats = FAMILY,
  adapterSlots?: Record<string, unknown>,
) {
  const env = createTestEnvironment(
    { marks: BARS, ...display },
    undefined,
    undefined,
    adapterSlots,
  )
  env.mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'MarkGetRowSources'
      ? Promise.resolve(listing)
      : new Promise(() => {}),
  )
  const { display: model } = env.createDisplay()
  model.setRpcData(0, workerResult(model, feats), REGION)
  await waitFor(() => {
    expect(model.sourceListing?.value).toBe(listing)
  })
  return model
}

test('a listing over the field a flatten keyed the rows by names them, in its order, and its tree draws', async () => {
  const display = await listingOf(SPECIES_ROWS, SPECIES_LISTING, BLOCKS)
  expect(display.drawnRows.map(row => row.name)).toEqual([
    's10',
    'mom',
    'dad',
    's99',
    's2',
  ])
  expect(display.guideTreeNewick).toBe(SPECIES_TREE)
  expect(display.rowTree).toBe(SPECIES_TREE)
  display.setRowOrder(['dad', 's99', 's10', 'mom'].map(name => ({ name })))
  expect(display.rowTree).toBe(SPECIES_TREE)
  display.setRowOrder(['s10', 'dad', 'mom', 's99'].map(name => ({ name })))
  expect(display.hierarchy).toBeUndefined()
  expect(display.staleTreeHint?.text).toMatch(/order splits its clades/)
})

// A samples table's columns and a subtrack's `group` reach the rows, where
// rows.filter, rows.color and the annotations read them; no attribute can
// rename a row.
test("a listed row carries the listing's attributes, and the listing's warnings show", async () => {
  const listing = {
    field: 'source',
    sources: [
      { name: 'mom', attributes: { tissue: 'liver' } },
      { name: 'dad', attributes: { tissue: 'liver', name: 'x' } },
      { name: 's10', attributes: { tissue: 'brain' } },
    ],
    warnings: [
      '1 of the 4 samples in the subtrack list are not in the metadata file',
    ],
  }
  const display = await listingOf(
    {
      rows: {
        field: 'source',
        filter: [{ field: 'tissue', equal: 'liver' }],
      },
    },
    listing,
  )
  expect(display.drawnRows.map(row => row.name)).toEqual(['mom', 'dad'])
  expect(display.rowColorFields).toContain('tissue')
  expect(display.liveNotices).toContain(listing.warnings[0])
  expect(display.cornerNotices).toContain(listing.warnings[0])
})

// Known from the config, so nothing splits by the facet and flips to bands
// when the table arrives
test('a facet beside rows bands them by a samples table column, from before the table loads', async () => {
  const display = { rows: 'source', facet: { field: 'cell', sort: ['B'] } }
  const samplesTsvLocation = { uri: 'cells.tsv' }
  const { display: unlisted } = createTestEnvironment(
    { marks: BARS, ...display },
    undefined,
    undefined,
    { samplesTsvLocation },
  ).createDisplay()
  unlisted.setRpcData(0, workerResult(unlisted, FAMILY), REGION)
  expect(unlisted.notices).toEqual([])
  expect(unlisted.bandsRows).toBe(true)
  expect(unlisted.rpcProps().facet).toEqual({ field: 'source' })
  const listed = await listingOf(
    display,
    {
      sources: [
        { name: 'mom', attributes: { cell: 'NK', batch: '1' } },
        { name: 'dad', attributes: { cell: 'B' } },
        { name: 's2', attributes: { cell: 'B' } },
      ],
    },
    FAMILY,
    { samplesTsvLocation },
  )
  expect(listed.rowBands.map(b => b.label).slice(0, 2)).toEqual(['B', 'NK'])
  expect(listed.drawnRows.map(row => row.name)).toEqual([
    'dad',
    's2',
    'mom',
    's10',
  ])
  expect(listed.configProblems).toEqual([])
  const groupBy = (label: string) => {
    clickMenuItem(menuSubItems(listed.trackMenuItems(), 'Group by'), label)
  }
  groupBy('None')
  expect(listed.bandsRows).toBe(false)
  groupBy('Batch')
  expect(listed.rowBands.map(b => b.label)[0]).toBe('1')
})

test('a samples table column deals over the whole table, whatever rows are on screen', async () => {
  const dealtOver = async (feats: typeof FAMILY) => {
    const display = await listingOf(
      { rows: { field: 'source', color: 'cell', annotations: ['batch'] } },
      {
        sources: [
          { name: 'absent', attributes: { cell: 'T', batch: 'x' } },
          { name: 'mom', attributes: { cell: 'NK', batch: 'y' } },
          { name: 'dad', attributes: { cell: 'B', batch: 'z' } },
        ],
      },
      feats,
      { samplesTsvLocation: { uri: 'cells.tsv' } },
    )
    return {
      row: [...display.dealtValueColors],
      annotation: display.rowAnnotationDeals.map(d => [...d.dealt]),
    }
  }
  const all = await dealtOver(FAMILY)
  expect(all.row.map(([value]) => value)).toEqual(['T', 'NK', 'B'])
  const panned = features([{ source: 'dad', start: 200, end: 800, score: 9 }])
  expect(await dealtOver(panned)).toEqual(all)
})

test('rows.groups groups deal in the order declared, on screen or not', () => {
  const display = loaded({
    rows: {
      field: 'source',
      color: 'group',
      groups: [
        { match: '^x', group: 'absent' },
        { match: '^s', group: 'children' },
        { match: 'om|ad', group: 'parents' },
      ],
    },
  })
  expect([...display.dealtValueColors.keys()]).toEqual([
    'absent',
    'children',
    'parents',
  ])
})

// A table's `group` column and a `rows.groups` entry blend: the entry wins on
// the rows it matches, and the rest keep the table's.
test('rows.groups wins over a listed group on the rows it matches', async () => {
  const listing = {
    field: 'source',
    sources: [
      { name: 'mom', attributes: { group: 'parents' } },
      { name: 'dad', attributes: { group: 'parents' } },
    ],
  }
  const display = await listingOf(
    {
      rows: { field: 'source', groups: [{ match: '^mom$', group: 'mother' }] },
    },
    listing,
  )
  const groupOf = (name: string) =>
    display.expandedRows.find(row => row.name === name)?.group
  expect(groupOf('mom')).toBe('mother')
  expect(groupOf('dad')).toBe('parents')
})

test('a listing over a field the rows are not on, directly or through a flatten, is ignored', async () => {
  const bySource = await listingOf({ rows: 'source' }, SPECIES_LISTING)
  expect(bySource.adapterSources).toBeUndefined()
  expect(bySource.guideTreeNewick).toBeUndefined()
  expect(bySource.drawnRows.map(row => row.name)).toEqual([
    'dad',
    'mom',
    's2',
    's10',
  ])
  const byOtherKey = await listingOf(
    { ...SPECIES_ROWS, rows: 'seq' },
    SPECIES_LISTING,
    BLOCKS,
  )
  expect(byOtherKey.adapterSources).toBeUndefined()
})

test("under rows: 'source' every source the adapter lists has a row, with its label and color", async () => {
  const display = await listingSources({ rows: 'source' })
  expect(
    display.arrangedRows.map(({ name, label, rowColor }) => ({
      name,
      label,
      rowColor,
    })),
  ).toEqual([
    { name: 'dad', label: undefined, rowColor: undefined },
    { name: 'mom', label: 'Mother', rowColor: '#aa0000' },
    { name: 's2', label: undefined, rowColor: undefined },
    { name: 's10', label: undefined, rowColor: undefined },
    { name: 's99', label: 'Unsequenced', rowColor: undefined },
  ])
  expect(display.rowCount).toBe(5)
})

test('a window where one source is empty keeps its row and the tree', async () => {
  const display = await listingSources({ rows: 'source' })
  await clusterRun(display, '(((dad,s2),(mom,s10)),s99);')
  const rows = display.discoveredRows
  const order = display.drawnRows.map(row => row.name)
  expect(display.hierarchy).toBeDefined()

  display.setRpcData(
    0,
    workerResult(
      display,
      FAMILY.filter(f => f.get('source') !== 's2'),
    ),
    REGION,
  )
  expect(display.discoveredRows).toBe(rows)
  expect(display.drawnRows.map(row => row.name)).toEqual(order)
  expect(display.hierarchy).toBeDefined()
})

test('a list is asked for only under rows on source', () => {
  const env = createTestEnvironment({ marks: BARS, rows: 'strand' })
  env.createDisplay()
  expect(
    env.mockRpcCall.mock.calls.filter(
      ([, method]) => method === 'MarkGetRowSources',
    ),
  ).toEqual([])
})

test('a reset returns the order, labels, tree and focus to the config', async () => {
  const seed = { rows: { field: 'source', sort: ['s10'] } }
  const display = loaded(seed)
  await clusterRun(display, '((dad,s2),(mom,s10));')
  const [first, ...rest] = display.arrangedRows
  display.setRowColorPins(new Map([[first!.name, '#0000ff']]))
  display.setRowLabels({ [first!.name]: 'Last' })
  display.setRowOrder([...rest, first!])
  display.setRowFocus(['mom'])
  expect(display.rowArrangementIsCustom).toBe(true)
  display.resetRowArrangement()
  expect(sidebar(display)).toEqual(sidebar(loaded(seed)))
  expect(drawn(display)).toEqual(drawn(loaded(seed)))
})

test('rows beside a facet leave the facet drawing, and say so on another field', () => {
  const same = loaded({ facet: 'source', rows: 'source' })
  expect(drawn(same)).toEqual(drawn(loaded({ facet: 'source' })))
  expect(same.drawnRows).toEqual([])
  expect(same.notices).toEqual([])
  const other = loaded({ facet: 'tissue', rows: 'source' })
  expect(drawn(other)).toEqual(drawn(loaded({ facet: 'tissue' })))
  expect(other.notices).toEqual([
    'rows.field: facet splits the features into a labelled section per value and rows one row per value; a facet bands the rows only on a row attribute, the group rows.groups writes or a samplesTsvLocation column, so this one draws alone',
  ])
})

// The default plot writes `rows` behind the reader where the adapter lists
// several sources — right for a display that declared nothing, and the reason
// it stays on that path alone now that the marks are editable.
test('the default plot draws a row per source, and leaves a facet or rows alone', () => {
  const plot = { marks: [], rows: 'source' }
  const bare = loaded({})
  bare.applyDefaultPlot(plot)
  expect(bare.facet).toBeUndefined()
  expect(bare.drawsRows).toBe(true)
  expect(bare.rowsField).toBe('source')

  const faceted = loaded({ facet: 'tissue' })
  faceted.applyDefaultPlot(plot)
  expect(faceted.facet?.field).toBe('tissue')
  expect(faceted.rowsField).toBe('')

  const rows = loaded({ rows: 'source' })
  rows.applyDefaultPlot(plot)
  expect(rows.facet).toBeUndefined()
  expect(rows.drawsRows).toBe(true)
  expect(rows.drawnRows.map(row => row.name)).toEqual([
    'dad',
    'mom',
    's2',
    's10',
  ])
})

test("under rows: 'source' the listed sources keep the adapter's order, and values it does not list follow", async () => {
  const display = await listingSources({ rows: 'source' }, [
    { name: 's10' },
    { name: 'mom' },
    { name: 'dad' },
  ])
  expect(display.drawnRows.map(row => row.name)).toEqual([
    's10',
    'mom',
    'dad',
    's2',
  ])
})

test("rows on a field with a vocabulary stack in the order the facet's sections do", () => {
  const stranded = features([
    { strand: -1, start: 0, end: 100, score: 1 },
    { strand: 0, start: 100, end: 200, score: 2 },
    { strand: 1, start: 200, end: 300, score: 3 },
  ])
  const rows = loaded({ rows: 'strand' }, stranded)
  const facet = loaded({ facet: 'strand' }, stranded)
  expect(rows.drawnRows.map(row => row.name)).toEqual(
    facet.facetLayout.sections.map(section => section.key),
  )
})

test('a listing that answers another adapter config lists no rows', async () => {
  const display = await listingSources({ rows: 'source' })
  expect(display.drawnRows.map(row => row.name)).toContain('s99')
  display.setSourceListing({
    adapterConfig: { type: 'BedAdapter', uri: 'another.bed' },
    value: { field: 'source', sources: LISTED },
  })
  expect(display.adapterSources).toBeUndefined()
  expect(display.drawnRows.map(row => row.name)).toEqual([
    'dad',
    'mom',
    's2',
    's10',
  ])
})

test('a value the fetch met only past the screen takes no row', () => {
  const { display, view } = createTestEnvironment({
    marks: BARS,
    rows: 'source',
  }).createDisplay()
  view.setNewView(1, 0)
  display.setRpcData(
    0,
    workerResult(
      display,
      features([
        { source: 'mom', start: 0, end: 400, score: 1 },
        { source: 'far', start: 9000, end: 9500, score: 2 },
      ]),
    ),
    REGION,
  )
  expect(display.drawnRows.map(row => row.name)).toEqual(['mom'])
  view.setNewView(1, 8800)
  expect(display.drawnRows.map(row => row.name)).toEqual(['far'])
})

test('rows fill the plot, a fraction of a px each where the count does not divide it', () => {
  const display = loaded({ rows: 'source', height: 151 })
  const { plotHeight } = display.plotBox
  expect(display.rowCount).toBe(4)
  expect(plotHeight % 4).not.toBe(0)
  expect(display.effectiveRowHeight * display.rowCount).toBeCloseTo(plotHeight)
})

test('a supplied tree orders the rows by its leaves, and a sort turns it', () => {
  const tree = '((dad,s2),(mom,s10));'
  const supplied = loaded({ rows: { field: 'source', tree } })
  expect(supplied.drawnRows.map(row => row.name)).toEqual([
    'dad',
    's2',
    'mom',
    's10',
  ])
  expect(supplied.hierarchy).toBeDefined()
  expect(supplied.rpcProps()).toEqual(loaded({ rows: 'source' }).rpcProps())

  const turned = loaded({ rows: { field: 'source', tree, sort: ['s10'] } })
  expect(turned.drawnRows.map(row => row.name)).toEqual([
    's10',
    'mom',
    'dad',
    's2',
  ])
  expect(turned.hierarchy).toBeDefined()
})
