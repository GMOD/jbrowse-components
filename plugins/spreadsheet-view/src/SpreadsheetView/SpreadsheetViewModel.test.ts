import { setFileInCache } from '@jbrowse/core/util/tracks'
import {
  applySnapshot,
  getSnapshot,
  onAction,
  types,
} from '@jbrowse/mobx-state-tree'

import stateModelFactory from './SpreadsheetViewModel.ts'

import type { FileLocation } from '@jbrowse/core/util'

// minimal session stub: getSession walks up for a node with rpcManager +
// configuration, and applyInit routes load errors to notifyError
function makeSession() {
  const SpreadsheetView = stateModelFactory()
  const Session = types
    .model({
      rpcManager: types.frozen(),
      configuration: types.frozen(),
      view: types.maybe(SpreadsheetView),
    })
    .volatile(() => ({
      assemblyManager: { getCanonicalAssemblyName: (name: string) => name },
    }))
    .actions(self => ({
      setView(view: ReturnType<typeof SpreadsheetView.create>) {
        self.view = view
        return self.view
      },
      closeView() {
        self.view = undefined
      },
      notifyError() {},
    }))
  return { Session, SpreadsheetView }
}

// the apply awaits the (stubbed, failing) load before the launcher clears the
// blob, and a 404 stat falls through to a 404 download, so the chain runs to
// as many microtasks as its requests take; a timer runs after all of them
async function settled() {
  await new Promise(resolve => setTimeout(resolve, 0))
}

beforeEach(() => {
  // the stubbed file load fails (no real fetch); silence its diagnostics
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

test('a failed launch shows its error and keeps the file for a reload', async () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )

  model.setLaunch({ assembly: 'volvox', uri: 'test.vcf' })
  expect(model.importWizard.fileSource).toMatchObject({ uri: 'test.vcf' })
  expect(model.fileName).toBe('test.vcf')

  await settled()
  expect(model.fileName).toBeUndefined()
  expect(model.importWizard.loading).toBe(false)
  expect(model.importWizard.error).toBeDefined()
  expect(model.importWizard.cachedFileLocation).toMatchObject({
    uri: 'test.vcf',
  })
  expect(model.spreadsheet).toBeUndefined()
})

// Regression: a launch that named an assembly but no file dropped the assembly
// on the floor, and the import form fell back to assemblyNames[0]
test('an init with no uri seeds the import form instead of loading', () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )

  model.setLaunch({ assembly: 'volvox', fileType: 'BEDPE' })

  expect(model.importWizard.selectedAssemblyName).toBe('volvox')
  expect(model.importWizard.fileType).toBe('BEDPE')
  // nothing to open, so no source, no cache, and we stay on the import form
  expect(model.importWizard.fileSource).toBeUndefined()
  expect(model.importWizard.cachedFileLocation).toBeUndefined()
  expect(model.spreadsheet).toBeUndefined()
})

// an explicit fileType is the caller overriding what the filename implies
test('an explicit fileType wins over the type inferred from the uri', () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )

  model.setLaunch({ assembly: 'volvox', uri: 'test.vcf', fileType: 'BEDPE' })
  expect(model.importWizard.fileType).toBe('BEDPE')
})

test('a reloaded session keeps the File Type it was saved with', () => {
  const { Session } = makeSession()
  const session = Session.create({
    rpcManager: {},
    configuration: {},
    view: {
      type: 'SpreadsheetView',
      importWizard: {
        fileType: 'BEDPE',
        selectedAssemblyName: 'volvox',
        cachedFileLocation: { uri: 'calls.bed', locationType: 'UriLocation' },
      },
    },
  })
  expect(session.view!.importWizard.fileSource).toMatchObject({
    uri: 'calls.bed',
  })
  expect(session.view!.importWizard.fileType).toBe('BEDPE')
})

test('reloading the same file preserves column visibility and SV-type filter', () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )

  const columns = [{ name: 'CHROM' }, { name: 'INFO.SVTYPE' }]
  model.displaySpreadsheet({ columns, rowSet: { rows: [] } })
  model.spreadsheet!.setColumnVisible('INFO.SVTYPE', false)
  model.spreadsheet!.setGridFacet('sv-type-filter', ['DEL'])

  // a re-fetch supplies only columns/rowSet (no view state); same columns ⇒
  // carry over the user's choices
  model.displaySpreadsheet({ columns, rowSet: { rows: [] } })
  expect(model.spreadsheet!.visibleColumns).toEqual({ 'INFO.SVTYPE': false })
  expect([...model.spreadsheet!.svTypeFilter]).toEqual(['DEL'])

  // a genuinely different file (different columns) starts clean
  model.spreadsheet!.setColumnVisible('CHROM', false)
  model.displaySpreadsheet({
    columns: [{ name: 'other' }],
    rowSet: { rows: [] },
  })
  expect(model.spreadsheet!.visibleColumns).toEqual({})
  expect([...model.spreadsheet!.svTypeFilter]).toEqual([])
})

test('returning to the import form drops the cached location', () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )

  const file = { uri: 'test.vcf', locationType: 'UriLocation' } as const
  model.importWizard.setCachedFileLocation(file)
  model.displaySpreadsheet(
    {
      columns: [{ name: 'CHROM' }],
      rowSet: { rows: [] },
    },
    file,
  )

  expect(model.fileName).toBe('test.vcf')

  // leaving the cache behind makes afterAttach re-fetch the dismissed file on
  // the next session load
  model.returnToImportForm()
  expect(model.fileName).toBeUndefined()
  expect(model.spreadsheet).toBeUndefined()
  expect(model.importWizard.cachedFileLocation).toBeUndefined()
})

test('a failed second launch is reported, and leaves the sheet and its file', async () => {
  const { Session, SpreadsheetView } = makeSession()
  const reported: string[] = []
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )
  onAction(session, ({ name, args }) => {
    if (name === 'notifyError') {
      reported.push(`${args?.[0]}`)
    }
  })
  const file = { uri: 'A.bed', locationType: 'UriLocation' as const }
  model.importWizard.setFileSource(file)
  model.importWizard.setCachedFileLocation(file)
  model.displaySpreadsheet(
    { columns: [{ name: 'CHROM' }], rowSet: { rows: [] } },
    file,
  )
  model.spreadsheet!.setFilterText('kept')

  model.setLaunch({ assembly: 'volvox', uri: 'B.vcf' })
  expect(model.importWizard.loading).toBe(true)
  expect(model.fileName).toBe('A.bed')

  await settled()
  expect(reported).toHaveLength(1)
  expect(model.pendingLaunch).toBeUndefined()
  expect(model.fileName).toBe('A.bed')
  expect(model.spreadsheet!.filterText).toBe('kept')
  // what a reload reads
  expect(model.importWizard.cachedFileLocation).toEqual(file)
  expect(model.importWizard.fileType).toBe('BED')
  expect(model.importWizard.error).toBeUndefined()
})

test('a reloaded session whose file is gone is not titled by it', async () => {
  const { Session } = makeSession()
  const session = Session.create({
    rpcManager: {},
    configuration: {},
    view: {
      type: 'SpreadsheetView',
      importWizard: {
        selectedAssemblyName: 'volvox',
        cachedFileLocation: { uri: 'gone.vcf', locationType: 'UriLocation' },
      },
      spreadsheet: { columns: [{ name: 'CHROM' }], assemblyName: 'volvox' },
    },
  })
  const model = session.view!
  expect(model.fileName).toBe('gone.vcf')

  await settled()
  expect(model.importWizard.error).toBeDefined()
  expect(model.fileName).toBeUndefined()
})

// MST's default liveliness checking is "warn", so writing to a view the user
// closed mid-load does not throw — it logs three of these per write and drops
// the write, which is how this went unnoticed. The file is fetched and parsed
// in full either way, for a view that is gone
test('closing the view mid-load stops writing to the dead node', async () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )
  model.importWizard.setFileSource({
    uri: 'test.vcf',
    locationType: 'UriLocation',
  })

  const warn = jest.spyOn(console, 'warn')
  const load = model.loadSpreadsheet('volvox')
  session.closeView()
  await load

  const liveliness = warn.mock.calls
    .map(c => String(c[0]))
    .filter(m => m.includes('no longer part of a state tree'))
  expect(liveliness).toEqual([])
})

test('width churn does not re-trigger the load (reaction tracks init, not width)', () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )

  model.setLaunch({ assembly: 'volvox', uri: 'test.vcf' })
  // each applyInit run calls setFileSource with a fresh object, so fileSource
  // identity is a proxy for "the load re-ran". Under the old width-reactive
  // autorun this changed on every resize (duplicate import); the reaction
  // tracks only `init`, so width churn leaves it untouched.
  const applied = model.importWizard.fileSource
  model.setWidth(801)
  model.setWidth(802)
  model.setWidth(803)
  expect(model.importWizard.fileSource).toBe(applied)
})

// The imported file becomes a session track so the views a row drills down into
// hold the records the row came from — before this they opened empty.
describe('the imported file as a track', () => {
  // the adapter registry, stubbed: what is under test is which adapter and
  // track type each format asks for, not what key that adapter declares — so
  // the stub answers with a distinctive one and the assertions read the
  // location back out of it
  const pluginManager = {
    getAdapterType: (name: string) => ({ locationKey: `${name}Location` }),
  }

  function sessionWithTracks() {
    const SpreadsheetView = stateModelFactory()
    const added: Record<string, unknown>[] = []
    const Session = types
      .model({
        rpcManager: types.frozen(),
        configuration: types.frozen(),
        // `existingTrackId` sweeps these looking for a track already showing
        // the file; nothing here has one
        tracks: types.frozen<unknown[]>(),
        view: types.maybe(SpreadsheetView),
      })
      .actions(self => ({
        setView(view: ReturnType<typeof SpreadsheetView.create>) {
          self.view = view
          return self.view
        },
        addSessionTrackConf(conf: Record<string, unknown>) {
          added.push(conf)
          self.tracks = [...self.tracks, conf]
          return conf
        },
        notifyError() {},
      }))
    const session = Session.create(
      { rpcManager: {}, configuration: {}, tracks: [] },
      { pluginManager },
    )
    const model = session.setView(
      SpreadsheetView.create({ type: 'SpreadsheetView' }),
    )
    return { model, added }
  }

  function importedTrack(uri: string) {
    const { model, added } = sessionWithTracks()
    model.importWizard.setFileSource({ uri, locationType: 'UriLocation' })
    model.registerImportedTrack('hg38')
    return added
  }

  test('a VCF import registers a VariantTrack on the plain adapter', () => {
    const added = importedTrack('https://example.com/calls.vcf.gz')
    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({
      type: 'VariantTrack',
      // the basename, which is what a track selector row has room for
      name: 'calls.vcf.gz',
      assemblyNames: ['hg38'],
      // NOT VcfTabixAdapter, which is what guessing off the filename gives: it
      // needs an index the sheet never used, and the C-GIAB benchmark VCF the
      // SV tutorial is built on has none
      adapter: {
        type: 'VcfAdapter',
        VcfAdapterLocation: { uri: 'https://example.com/calls.vcf.gz' },
      },
    })
  })

  test('each format asks for the adapter and track type it needs', () => {
    expect(importedTrack('https://example.com/pairs.bedpe')[0]).toMatchObject({
      type: 'VariantTrack',
      adapter: { type: 'BedpeAdapter' },
    })
    expect(importedTrack('https://example.com/regions.bed')[0]).toMatchObject({
      type: 'FeatureTrack',
      adapter: { type: 'BedAdapter' },
    })
  })

  test('a second local file with the same name gets its own track', () => {
    const { model, added } = sessionWithTracks()
    const blob = (blobId: string) =>
      ({ locationType: 'BlobLocation', name: 'calls.vcf', blobId }) as const
    model.importWizard.setFileSource(blob('b1'))
    model.registerImportedTrack('hg38')
    model.importWizard.setFileSource(blob('b2'))
    expect(model.importWizard.existingTrackId).toBeUndefined()
    model.registerImportedTrack('hg38')
    expect(added).toHaveLength(2)
    expect(model.drilldownTrackIds).toEqual([added[1]!.trackId])
  })

  test("undo to an earlier file's rows opens that file's track", () => {
    const { model, added } = sessionWithTracks()
    const load = (uri: string) => {
      const file = { uri, locationType: 'UriLocation' as const }
      model.importWizard.setFileSource(file)
      model.importWizard.setCachedFileLocation(file)
      model.displaySpreadsheet(
        { columns: [], rowSet: { rows: [{ cellData: {} }] } },
        file,
      )
      model.registerImportedTrack('hg38')
      return getSnapshot(model)
    }
    const first = load('https://x.test/a.vcf')
    expect(model.drilldownTrackIds).toEqual([added[0]!.trackId])
    load('https://x.test/b.vcf')
    expect(model.drilldownTrackIds).toEqual([added[1]!.trackId])
    applySnapshot(model, first)
    expect(model.drilldownTrackIds).toEqual([added[0]!.trackId])
  })

  test('re-importing one file reuses its track', () => {
    const { model, added } = sessionWithTracks()
    const loc = {
      uri: 'https://x.test/calls.vcf',
      locationType: 'UriLocation',
    } as const
    model.importWizard.setFileSource(loc)
    model.registerImportedTrack('hg38')
    model.importWizard.setFileSource({ ...loc })
    model.registerImportedTrack('hg38')
    expect(added).toHaveLength(1)
  })
})

function wizardOver(tracks: unknown[]) {
  const SpreadsheetView = stateModelFactory()
  const Session = types
    .model({
      rpcManager: types.frozen(),
      configuration: types.frozen(),
      tracks: types.frozen<unknown[]>(),
      assemblies: types.frozen<unknown[]>(),
      view: types.maybe(SpreadsheetView),
    })
    .volatile(() => ({
      assemblyManager: {
        getCanonicalAssemblyName: (name: string) =>
          name === 'hg38' ? 'GRCh38' : name,
      },
    }))
  const session = Session.create(
    {
      rpcManager: {},
      configuration: {},
      assemblies: [],
      tracks,
      view: { type: 'SpreadsheetView' },
    },
    {
      pluginManager: {
        getAdapterType: () => ({ locationKey: 'vcfLocation' }),
      },
    },
  )
  return session.view!.importWizard
}

test('"open from track" lists a track configured under an alias of the assembly', () => {
  const importWizard = wizardOver([
    {
      type: 'VariantTrack',
      trackId: 'calls',
      name: 'calls',
      assemblyNames: ['hg38'],
      adapter: {
        type: 'VcfAdapter',
        vcfLocation: { uri: 'calls.vcf', locationType: 'UriLocation' },
      },
    },
  ])
  expect(importWizard.tracksForAssembly('GRCh38').map(t => t.label)).toEqual([
    'calls',
  ])
})

// a UCSC table dump leads with a bin column
test('"open from track" leaves out a BED track whose locus is in other columns', () => {
  const bed = (name: string, columns: Record<string, number>) => ({
    type: 'FeatureTrack',
    trackId: name,
    name,
    assemblyNames: ['hg38'],
    adapter: {
      type: 'BedAdapter',
      vcfLocation: { uri: `${name}.bed`, locationType: 'UriLocation' },
      ...columns,
    },
  })
  expect(
    wizardOver([
      bed('plain', {}),
      bed('stated', { refNameColumn: 0, startColumn: 1, endColumn: 2 }),
      bed('dump', { refNameColumn: 1, startColumn: 2, endColumn: 3 }),
      bed('older', { colRef: 1, colStart: 2, colEnd: 3 }),
    ]).importableTracks.map(t => t.label),
  ).toEqual(['plain', 'stated'])
})

test('changing the file type clears the error a wrong-type import left', () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )
  model.importWizard.setError(new Error('not a VCF'))
  model.importWizard.setFileType('BED')
  expect(model.importWizard.error).toBeUndefined()
})

test('a file picked through the browser file system API can be opened', () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )
  model.importWizard.setFileSource({
    locationType: 'FileHandleLocation',
    name: 'calls.bedpe',
    handleId: 'h1',
  })
  expect(model.importWizard.isReadyToOpen).toBe(true)
  expect(model.importWizard.fileType).toBe('BEDPE')
})

describe('which imports a reloaded session reads again', () => {
  async function importFrom(loc: FileLocation) {
    const { Session, SpreadsheetView } = makeSession()
    const session = Session.create({ rpcManager: {}, configuration: {} })
    const model = session.setView(
      SpreadsheetView.create({ type: 'SpreadsheetView' }),
    )
    model.importWizard.setFileSource(loc)
    await model.loadSpreadsheet('volvox')
    return model.importWizard.cachedFileLocation
  }

  test('a local path, which desktop can read again', async () => {
    const loc = {
      localPath: '/data/calls.vcf',
      locationType: 'LocalPathLocation',
    } as const
    expect(await importFrom(loc)).toEqual(loc)
  })

  // the browser keeps a handle over a reload and not a blob, which the form
  // then names
  const handle = {
    locationType: 'FileHandleLocation',
    name: 'calls.bed',
    handleId: 'h1',
  } as const
  const blob = {
    locationType: 'BlobLocation',
    name: 'calls.bed',
    blobId: 'gone',
  } as const

  async function reloaded(
    cachedFileLocation: FileLocation,
    spreadsheet: Record<string, unknown>,
  ) {
    const { Session } = makeSession()
    const session = Session.create({
      rpcManager: {},
      configuration: {},
      view: {
        type: 'SpreadsheetView',
        importWizard: {
          fileType: 'BED',
          selectedAssemblyName: 'volvox',
          cachedFileLocation,
        },
        spreadsheet,
      },
    })
    const view = session.view!
    // the view tree attaches lazily
    expect(view.type).toBe('SpreadsheetView')
    await new Promise(resolve => setTimeout(resolve, 50))
    return view
  }

  const bed = { columns: [{ name: 'refName' }], assemblyName: 'volvox' }
  const rowSet = { rows: [{ cellData: { refName: 'saved' } }] }

  test('a file handle whose rows were too many to save', async () => {
    setFileInCache('h1', new File(['ctgA\t1\t2\n'], 'calls.bed'))
    const view = await reloaded(handle, bed)
    expect(view.importWizard.error).toBeUndefined()
    expect(view.spreadsheet?.rows?.[0]?.cellData.refName).toBe('ctgA')
  })

  test("not a local file's rows that the session holds", async () => {
    const view = await reloaded(blob, { ...bed, rowSet })
    expect(view.importWizard.error).toBeUndefined()
    expect(view.spreadsheet?.rows?.[0]?.cellData.refName).toBe('saved')
    expect(JSON.stringify(getSnapshot(view))).toContain('saved')
    // its session track could only open on an error
    expect(view.drilldownTrackIds).toEqual([])
  })

  test('a blob the page no longer holds is asked for by name', async () => {
    const view = await reloaded(blob, bed)
    expect(`${view.importWizard.error}`).toContain(
      'calls.bed was opened from this computer',
    )
  })
})

test('undo keeps the rows that a saved session leaves out, and their file', () => {
  const { Session } = makeSession()
  const session = Session.create({
    rpcManager: {},
    configuration: {},
    view: { type: 'SpreadsheetView' },
  })
  const view = session.view!
  const load = (uri: string, ids: string[]) => {
    const file = { uri, locationType: 'UriLocation' as const }
    view.importWizard.setFileSource(file)
    view.importWizard.setCachedFileLocation(file)
    view.displaySpreadsheet(
      {
        columns: [{ name: 'ID' }],
        rowSet: { rows: ids.map(ID => ({ cellData: { ID } })) },
      },
      file,
    )
  }
  load('a.vcf', ['a1', 'a2'])
  const before = getSnapshot(session)
  expect(JSON.stringify(before)).not.toContain('rowSet')

  view.spreadsheet!.setFilterText('a1')
  applySnapshot(session, before)
  expect(view.spreadsheet!.visibleRows).toHaveLength(2)

  view.returnToImportForm()
  load('b.vcf', ['b1'])
  expect(view.fileName).toBe('b.vcf')
  applySnapshot(session, before)
  expect(view.spreadsheet!.visibleRows).toHaveLength(2)
  expect(view.fileName).toBe('a.vcf')
})

// A reload starts reading the saved file as the view attaches, outside the
// launch queue, so a launch arriving meanwhile has a read beside its own
test('a saved file that finishes loading after a newer launch does not replace it', async () => {
  const release: Record<string, () => void> = {}
  const fetchMock = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async input => {
      const name = `${input instanceof Request ? input.url : input}`.includes(
        'saved.bed',
      )
        ? 'saved'
        : 'launched'
      await new Promise<void>(resolve => {
        const before = release[name]
        release[name] = () => {
          before?.()
          resolve()
        }
      })
      return new Response(`chr1\t1\t2\t${name}\n`)
    })
  const { Session } = makeSession()
  const session = Session.create({
    rpcManager: {},
    configuration: {},
    view: {
      type: 'SpreadsheetView',
      importWizard: {
        fileType: 'BED',
        selectedAssemblyName: 'volvox',
        cachedFileLocation: {
          uri: 'http://localhost/saved.bed',
          locationType: 'UriLocation',
        },
      },
    },
  })
  const model = session.view!
  const land = async (name: string, done: () => boolean) => {
    while (!done()) {
      release[name]?.()
      await settled()
    }
  }
  model.setLaunch({ assembly: 'volvox', uri: 'http://localhost/launched.bed' })
  await land('launched', () => !!model.spreadsheet?.rowSet)
  expect(model.fileName).toBe('launched.bed')
  expect(model.importWizard.loading).toBe(false)

  for (let i = 0; i < 20; i++) {
    release.saved?.()
    await settled()
  }
  expect(model.fileName).toBe('launched.bed')
  expect(model.spreadsheet!.rowSet!.rows[0]!.cellData!.name).toBe('launched')
  fetchMock.mockRestore()
})
