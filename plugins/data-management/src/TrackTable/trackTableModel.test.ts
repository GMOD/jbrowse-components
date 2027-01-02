import { setConf } from '@jbrowse/core/configuration'
import { getSession } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'
import { autorun } from 'mobx'

import { trackTableModelFactory } from './trackTableModel.ts'

import type { HierarchicalTrackSelectorModel } from '../HierarchicalTrackSelectorWidget/model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

afterEach(() => {
  localStorage.clear()
})

const REFSEQ = 'Reference sequence (volMyt1)'

function setup() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          { refName: 'ctgA', uniqueId: 'firstId', start: 0, end: 10, seq: 'c' },
        ],
      },
    },
  })
  // names chosen so insertion order (charlie, alpha, bravo) differs from sorted
  for (const name of ['charlie', 'alpha', 'bravo']) {
    session.addSessionTrackConf({
      trackId: name,
      name,
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
  }
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )
  // the reference sequence track only joins allTrackConfigurations once
  // assemblyManager.get has resolved the assembly, so warm it here to keep row
  // counts the same no matter how many times a test reads them
  void model.allTrackConfigurations.length
  return { session, view, model, table }
}

test('a track whose category is one string is listed, grouped and opens', async () => {
  const { session, view, model, table } = setup()
  const conf = (trackId: string) => ({
    trackId,
    name: trackId,
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: 'Genes',
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.addTrackConf(conf('inConfig'))
  session.addSessionTrackConf(conf('inSession'))

  const categories = Object.fromEntries(
    model.allTracks.flatMap(g =>
      g.tracks.map(t => [t.conf.trackId, t.categories]),
    ),
  )
  expect(categories.inConfig?.at(-1)).toBe('Genes')
  expect(categories.inSession?.at(-1)).toBe('Genes')
  expect(table.rows.find(r => r.id === 'inConfig')?.category).toBe('Genes')
  for (const trackId of ['inConfig', 'inSession']) {
    const track = await view.launchTrack(trackId)
    expect(getSnapshot(track!.configuration)).toMatchObject({
      category: ['Genes'],
    })
  }
})

function setColumns(
  session: ReturnType<typeof setup>['session'],
  columns: string[],
) {
  setConf(
    session.jbrowse.configuration,
    ['hierarchical', 'table', 'columns'],
    columns,
  )
}

describe('sorting', () => {
  test('sortedRows preserves natural order with no sort field', () => {
    const { table } = setup()
    expect(table.sortedRows.map(r => r.name)).toEqual([
      REFSEQ,
      'charlie',
      'alpha',
      'bravo',
    ])
  })

  test('with no sort field, tracks of one category list together, as in the tree', () => {
    const { session, table } = setup()
    for (const [trackId, category] of [
      ['gene1', 'Genes'],
      ['reads1', 'Reads'],
      ['gene2', 'Genes'],
    ] as const) {
      session.addSessionTrackConf({
        trackId,
        name: trackId,
        category: [category],
        assemblyNames: ['volMyt1'],
        type: 'FeatureTrack',
        adapter: { type: 'FromConfigAdapter', features: [] },
      })
    }
    expect(table.sortedRows.map(r => r.name)).toEqual([
      REFSEQ,
      'charlie',
      'alpha',
      'bravo',
      'gene1',
      'gene2',
      'reads1',
    ])
  })

  test('ascending name sort', () => {
    const { table } = setup()
    table.setSort('name', true)
    expect(table.sortedRows.map(r => r.name)).toEqual([
      'alpha',
      'bravo',
      'charlie',
      REFSEQ,
    ])
  })

  test('descending name sort', () => {
    const { table } = setup()
    table.setSort('name', false)
    expect(table.sortedRows.map(r => r.name)).toEqual([
      REFSEQ,
      'charlie',
      'bravo',
      'alpha',
    ])
  })

  test('a sparse metadata column sorts decimals by value, blanks last both ways', () => {
    const { session, table } = setup()
    for (const [trackId, score] of [
      ['charlie', '0.5'],
      ['alpha', '0.25'],
    ] as const) {
      session.sessionTracks
        .find(t => t.trackId === trackId)!
        .setSlot('metadata', { score })
    }
    table.setColumnVisible('metadata.score', true)
    table.setSort('metadata.score', true)
    expect(table.sortedRows.map(r => r.name).slice(0, 2)).toEqual([
      'alpha',
      'charlie',
    ])
    table.setSort('metadata.score', false)
    expect(table.sortedRows.map(r => r.name).slice(0, 2)).toEqual([
      'charlie',
      'alpha',
    ])
  })

  test('sorting does not mutate filteredRows order', () => {
    const { table } = setup()
    table.setSort('name', true)
    expect(table.filteredRows.map(r => r.name)).toEqual([
      REFSEQ,
      'charlie',
      'alpha',
      'bravo',
    ])
  })

  test('hiding the sorted column drops the sort', () => {
    const { table } = setup()
    table.setSort('kind', true)
    table.setColumnVisible('kind', false)
    expect(table.sortField).toBe('')
    expect(table.sortedRows.map(r => r.name)).toEqual([
      REFSEQ,
      'charlie',
      'alpha',
      'bravo',
    ])
  })
})

describe('html-valued metadata', () => {
  // metadata cells render through SanitizedHTML, so searching and sorting have
  // to work on the displayed text rather than the raw slot
  function setupWithMarkup() {
    const { session, table } = setup()
    for (const [trackId, note] of [
      ['charlie', '<i>zebra</i>'],
      ['alpha', '<b>aardvark</b>'],
    ]) {
      session.sessionTracks
        .find(t => t.trackId === trackId)!
        .setSlot('metadata', { note })
    }
    return table
  }

  test('a query matches the text, not the markup around it', () => {
    const table = setupWithMarkup()
    table.setFilterText('zebra')
    expect(table.rows.map(r => r.name)).toEqual(['charlie'])
    // 'i' would match the <i> tag if the raw slot were searched
    table.setFilterText('<i>')
    expect(table.rows).toHaveLength(0)
  })

  test('sorting orders by the text, not by the leading angle bracket', () => {
    const table = setupWithMarkup()
    table.setColumnVisible('metadata.note', true)
    table.setSort('metadata.note', true)
    expect(
      table.sortedRows.filter(r => r.metadata.note).map(r => r.name),
    ).toEqual(['alpha', 'charlie'])
  })
})

describe('live track source', () => {
  test('a track deleted while the selector is open drops out of the rows', () => {
    const { session, table } = setup()
    // observed, as in the app: an unobserved computed recomputes on every read
    const dispose = autorun(() => table.rows.length)
    expect(table.rows.map(r => r.name)).toContain('alpha')

    session.deleteTrackConf(
      session.sessionTracks.find(t => t.trackId === 'alpha')!,
    )

    expect(table.rows.map(r => r.name)).not.toContain('alpha')
    dispose()
  })

  test('a track added while the selector is open appears in the rows', () => {
    const { session, table } = setup()
    const dispose = autorun(() => table.rows.length)
    const before = table.rows.length

    session.addSessionTrackConf({
      trackId: 'delta',
      name: 'delta',
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })

    expect(table.rows.map(r => r.name)).toContain('delta')
    expect(table.rows.length).toBe(before + 1)
    dispose()
  })
})

describe('column choices', () => {
  test('persist under a config+assembly scoped key', () => {
    const { table } = setup()
    table.setColumnVisible('adapter', true)
    table.setColumnVisible('kind', false)
    const scopedKey = Object.keys(localStorage).find(k =>
      k.startsWith('facet-columnChoices'),
    )
    expect(scopedKey).toContain('volMyt1')
    expect(JSON.parse(localStorage.getItem(scopedKey!)!)).toEqual([
      { field: 'adapter', show: true },
      { field: 'kind', show: false },
    ])
  })

  test('restore from the scoped key on load, skipping malformed entries', () => {
    setup().table.setColumnVisible('adapter', true)
    const scopedKey = Object.keys(localStorage).find(k =>
      k.startsWith('facet-columnChoices'),
    )!
    localStorage.setItem(
      scopedKey,
      JSON.stringify([{ field: 'adapter', show: true }, 'kind', { field: 1 }]),
    )
    const { table } = setup()
    expect(table.columnChoices).toEqual([{ field: 'adapter', show: true }])
    expect(table.shownColumns(0)).toEqual(['name', 'adapter'])
  })
})

describe('columns and facets', () => {
  function addAssayTracks(
    session: ReturnType<typeof setup>['session'],
    assays: string[],
  ) {
    for (const [i, assay] of assays.entries()) {
      session.addSessionTrackConf({
        trackId: `a${i}`,
        name: `a${i}`,
        description: `a${i} signal`,
        category: [i % 2 ? 'Signal' : 'Peaks'],
        metadata: {
          assay,
          url: `https://example.com/a${i}`,
          flag: true,
          format: assay === 'DNase' ? 'bigWig' : 'bigBed',
          lab: i === 0 || i === 3 ? 'X' : 'Y',
        },
        assemblyNames: ['volMyt1'],
        type: 'FeatureTrack',
        adapter: { type: 'FromConfigAdapter', features: [] },
      })
    }
  }

  test('the default columns are the fields that group tracks, category first', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP', 'ChIP', 'ChIP'])
    expect(table.fields).toEqual([
      'name',
      'description',
      'category',
      'kind',
      'metadata.assay',
      'metadata.url',
      'metadata.flag',
      'metadata.format',
      'metadata.lab',
      'adapter',
    ])
    // every track but the reference sequence is a Feature, so kind groups
    // nothing; nor does a unique url, a constant flag or a per-track
    // description; format says what assay says
    expect(table.groupingFields).toEqual([
      'category',
      'metadata.assay',
      'metadata.lab',
    ])
    expect(table.shownColumns(1)).toEqual(['name', 'category'])
    expect(table.shownColumns(9)).toEqual([
      'name',
      'category',
      'metadata.assay',
      'metadata.lab',
    ])
  })

  test('category leads the columns, however many tracks the others cover', () => {
    const { session, table } = setup()
    const tracks = [
      ['Clinical', 'X', 'Variant'],
      ['Research', 'X', 'Variant'],
      ['Clinical', 'X', 'Alignments'],
      ['Research', 'Y', 'Alignments'],
      ['Clinical', 'Y', 'Variant'],
      ['Research', 'Y', 'Alignments'],
    ] as const
    for (const [i, [category, lab, kind]] of tracks.entries()) {
      session.addSessionTrackConf({
        trackId: `t${i}`,
        name: `t${i}`,
        category: [category],
        metadata: { lab, kind },
        assemblyNames: ['volMyt1'],
        type: 'FeatureTrack',
        adapter: { type: 'FromConfigAdapter', features: [] },
      })
    }
    expect(table.defaultColumns).toEqual(['category', 'kind', 'metadata.lab'])
    expect(table.shownColumns(1)).toEqual(['name', 'category'])
  })

  test('category and kind fill in as columns when two tracks differ from the rest, the reference sequence counting as one', () => {
    const { session, table } = setup()
    expect(table.defaultColumns).toEqual([])

    function addTrack(trackId: string, kind: string, category?: string[]) {
      session.addSessionTrackConf({
        trackId,
        name: trackId,
        category,
        metadata: { kind },
        assemblyNames: ['volMyt1'],
        type: 'FeatureTrack',
        adapter: { type: 'FromConfigAdapter', features: [] },
      })
    }
    addTrack('variants', 'Variant', ['Clinical'])
    expect(table.groupingFields).toEqual([])
    expect(table.defaultColumns).toEqual(['kind'])

    addTrack('reads', 'Alignments', ['Clinical'])
    expect(table.groupingFields).toEqual([])
    expect(table.defaultColumns).toEqual(['category', 'kind'])
  })

  test('a field of links groups nothing, even when tracks share one', () => {
    const { session, table } = setup()
    const sources = [
      'https://www.ncbi.nlm.nih.gov/genome/guide/human/',
      'https://www.ncbi.nlm.nih.gov/genome/guide/human/',
      'From sample files listed at https://rseqc.sourceforge.net/',
      'From sample files listed at https://rseqc.sourceforge.net/',
    ]
    for (const [i, source] of sources.entries()) {
      session.addSessionTrackConf({
        trackId: `s${i}`,
        name: `s${i}`,
        metadata: { source, lab: i < 2 ? 'X' : 'Y' },
        assemblyNames: ['volMyt1'],
        type: 'FeatureTrack',
        adapter: { type: 'FromConfigAdapter', features: [] },
      })
    }
    expect(table.groupingFields).toEqual(['metadata.lab'])
  })

  test('the configured columns come first, and the grouping fields fill the room after them', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    setColumns(session, ['name', 'metadata.lab'])
    expect(table.defaultColumns).toEqual([
      'metadata.lab',
      'category',
      'metadata.assay',
    ])
    setColumns(session, ['metadata.nope'])
    expect(table.defaultColumns).toEqual(table.groupingFields)
  })

  test('the drawer’s table follows a config edit to its columns', () => {
    const { session, model } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    const leading: (string | undefined)[] = []
    const dispose = autorun(() => {
      leading.push(model.trackTable.defaultColumns[0])
    })
    setColumns(session, ['metadata.lab'])
    dispose()
    expect(leading).toEqual(['category', 'metadata.lab'])
  })

  test('the config names the columns, and the user’s choices win over both', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    setColumns(session, ['metadata.assay', 'metadata.nope', 'kind'])
    expect(table.shownColumns(1)).toEqual(['name', 'metadata.assay'])

    table.setColumnVisible('metadata.assay', false)
    table.setColumnVisible('metadata.url', true)
    expect(table.shownColumns(1)).toEqual(['name', 'metadata.url'])
    expect(table.shownColumns(2)).toEqual(['name', 'kind', 'metadata.url'])
  })

  test('the sorted column stays shown when the table narrows', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    const [first, second] = table.defaultColumns
    table.setSort(second!, true)
    expect(table.shownColumns(1)).toEqual(['name', second])
    expect(table.shownColumns(2)).toEqual(['name', first, second])
    table.setColumnVisible(second!, false)
    expect(table.sortField).toBe('')
    expect(table.shownColumns(1)).toEqual(['name', first])
  })

  test('a sort on a field no longer offered as a column is dropped', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    setColumns(session, ['adapter'])
    table.setSort('adapter', false)
    expect(table.activeSortField).toBe('adapter')
    expect(table.shownColumns(10)).toContain('adapter')
    setColumns(session, [])
    expect(table.activeSortField).toBe('')
    expect(table.shownColumns(10)).not.toContain('adapter')
  })

  test('slid out wide, the table adds each field at least half the tracks have, a sparse one only when shown, and a sort on one pins it in the drawer', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP', 'ChIP', 'ChIP'])
    session.addSessionTrackConf({
      trackId: 'rare',
      name: 'rare',
      metadata: { rare: 'x' },
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
    expect(table.wideColumns).toEqual([
      'name',
      'category',
      'metadata.assay',
      'metadata.lab',
      'description',
      'kind',
      'metadata.url',
      'metadata.flag',
      'metadata.format',
    ])
    expect(Object.keys(table.wideWidths)).toEqual([
      'description',
      'kind',
      'metadata.url',
      'metadata.flag',
      'metadata.format',
    ])

    table.setColumnVisible('metadata.url', false)
    table.setColumnVisible('metadata.rare', true)
    table.setColumnVisible('adapter', true)
    expect(table.wideColumns).not.toContain('metadata.url')
    expect(table.wideColumns).toContain('metadata.rare')
    expect(table.wideColumns).toContain('adapter')

    table.setSort('metadata.format', true)
    expect(table.activeSortField).toBe('metadata.format')
    expect(table.shownColumns(1)).toContain('metadata.format')
  })

  test('the filter chips keep a facet that is still filtering', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    expect(table.filterFacets).not.toContain('metadata.flag')
    table.setFilter('metadata.flag', ['true'])
    expect(table.filterFacets).toContain('metadata.flag')
    expect(table.facetCounts('metadata.flag').has('true')).toBe(true)
  })

  test('the first three default columns that group tracks, shown grouping columns and active filters get a chip', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    setColumns(session, ['description', 'metadata.assay', 'adapter'])
    expect(table.chipFacets).toEqual([
      'metadata.assay',
      'category',
      'metadata.lab',
    ])
    table.setColumnVisible('metadata.url', true)
    table.setFilter('metadata.flag', ['true'])
    expect(table.chipFacets).toEqual([
      'metadata.assay',
      'category',
      'metadata.lab',
      'metadata.flag',
    ])
  })

  test('a field fewer than half the tracks have waits behind More filters, unless the config names it', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    for (const trackId of ['delta', 'echo']) {
      session.addSessionTrackConf({
        trackId,
        name: trackId,
        assemblyNames: ['volMyt1'],
        type: 'FeatureTrack',
        adapter: { type: 'FromConfigAdapter', features: [] },
      })
    }
    expect(table.chipFacets).toEqual([])
    expect(table.moreFacets).toEqual([
      'category',
      'metadata.assay',
      'metadata.lab',
    ])
    setColumns(session, ['metadata.assay'])
    expect(table.chipFacets).toEqual(['metadata.assay'])
  })

  test('a facet keeps its place when it starts or stops filtering, and a non-grouping column gets none', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase', 'ChIP', 'ChIP'])
    setColumns(session, ['description'])
    const before = table.filterFacets
    expect(before).not.toContain('description')
    const last = before.at(-1)!
    table.setFilter(last, ['x'])
    expect(table.filterFacets).toEqual(before)
    table.setFilter(last, [])
    expect(table.filters.size).toBe(0)
    expect(table.filterFacets).toEqual(before)
  })

  test('a search lists name matches first when no column is sorted', () => {
    const { session, table } = setup()
    addAssayTracks(session, ['DNase', 'DNase'])
    session.addSessionTrackConf({
      trackId: 'named',
      name: 'Peaks a1 rerun',
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
    table.setFilterText('peaks')
    expect(table.sortedRows.map(r => r.name)).toEqual(['Peaks a1 rerun', 'a0'])
    table.setSort('name', true)
    expect(table.sortedRows.map(r => r.name)).toEqual(['a0', 'Peaks a1 rerun'])
  })
})

test("Favorites list All's rows, measuring only their own names so short ones leave room for columns", () => {
  const { model } = setup()
  const table = model.trackTable
  const allWidth = table.initialWidths.name!
  const alpha = table.allRows.find(r => r.id === 'alpha')
  model.addToFavorites('alpha')
  model.setTrackList('favorites')
  expect(table.allRows).toEqual([alpha])
  expect(table.initialWidths.name).toBeLessThan(allWidth)
})
