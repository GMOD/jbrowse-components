import { onAction, types } from '@jbrowse/mobx-state-tree'

import stateModelFactory from './SpreadsheetViewModel.ts'

// Each uri's fetch is released by hand, so the slow-then-fast ordering the race
// needs is stated rather than timed.
const mockGates = new Map<string, () => void>()
const mockBodies = new Map<string, string>()

jest.mock('@jbrowse/core/util/io', () => ({
  openLocation: (loc: { uri: string }) => ({
    uri: loc.uri,
    stat: () => Promise.resolve({ size: 10 }),
  }),
}))

jest.mock('@jbrowse/core/util', () => {
  const actual = jest.requireActual('@jbrowse/core/util')
  return {
    ...actual,
    fetchAndMaybeUnzip: (fh: { uri: string }) =>
      new Promise((resolve, reject) => {
        mockGates.set(fh.uri, () => {
          const body = mockBodies.get(fh.uri)
          if (body === undefined) {
            reject(new Error(`HTTP 404 fetching ${fh.uri}`))
          } else {
            resolve(Buffer.from(body))
          }
        })
      }),
  }
})

function makeSession() {
  const SpreadsheetView = stateModelFactory()
  const Session = types
    .model({
      rpcManager: types.frozen(),
      configuration: types.frozen(),
      view: types.maybe(SpreadsheetView),
    })
    .volatile(() => ({
      assemblyManager: {
        getCanonicalAssemblyName: (name: string) =>
          name === 'vvx' ? 'volvox' : undefined,
        get: () => undefined,
      },
    }))
    .actions(self => ({
      setView(view: ReturnType<typeof SpreadsheetView.create>) {
        self.view = view
        return self.view
      },
      notifyError() {},
      notify() {},
    }))
  return { Session, SpreadsheetView }
}

const bed = (name: string) => `chr1\t1\t2\t${name}\n`

beforeEach(() => {
  mockGates.clear()
  mockBodies.clear()
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

const flush = async () => {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve()
  }
}

// Two launches of one view, back to back. They shared one import wizard and
// ran at once, so whichever file came back last was the one on screen — the
// older of the two, if it was the slower. The launcher drains them instead.
test('a second launch supersedes the first rather than racing it', async () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )

  mockBodies.set('old.bed', bed('OLD'))
  mockBodies.set('new.bed', bed('NEW'))

  model.setLaunch({ assembly: 'volvox', uri: 'old.bed', fileType: 'BED' })
  await flush()
  model.setLaunch({ assembly: 'volvox', uri: 'new.bed', fileType: 'BED' })
  await flush()

  // one at a time: the second has not been handed to the wizard yet
  expect([...mockGates.keys()]).toEqual(['old.bed'])

  mockGates.get('old.bed')!()
  await flush()
  expect([...mockGates.keys()]).toEqual(['old.bed', 'new.bed'])

  mockGates.get('new.bed')!()
  await flush()

  // the file the user asked for last is the one showing
  expect(JSON.stringify(model.spreadsheet?.rowSet)).toContain('NEW')
  expect(JSON.stringify(model.spreadsheet?.rowSet)).not.toContain('OLD')
  expect(model.importWizard.loading).toBe(false)
  expect(model.fileName).toBe('new.bed')
})

test('launches another replaced leave the file of the sheet, and report nothing', async () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const failures: string[] = []
  onAction(session, ({ name, args }) => {
    // the stub session, with no plugins, cannot register a loaded file's track
    if (name === 'notifyError' && `${args?.[0]}`.includes('404')) {
      failures.push(`${args?.[0]}`)
    }
  })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )
  const launch = async (uri: string) => {
    model.setLaunch({ assembly: 'volvox', uri, fileType: 'BED' })
    await flush()
  }
  const land = async (uri: string) => {
    mockGates.get(uri)!()
    await flush()
  }
  for (const name of ['a', 'x', 'z']) {
    mockBodies.set(`${name}.bed`, bed(name))
  }
  await launch('a.bed')
  await land('a.bed')

  // x loads, replaced; y then fails
  await launch('x.bed')
  await launch('y.bed')
  await land('x.bed')
  await land('y.bed')
  expect(model.fileName).toBe('a.bed')
  expect(model.importWizard.cachedFileLocation).toMatchObject({ uri: 'a.bed' })
  expect(failures).toEqual(['Error: HTTP 404 fetching y.bed'])

  // y fails, replaced; z then loads
  mockGates.clear()
  await launch('y.bed')
  await launch('z.bed')
  await land('y.bed')
  await land('z.bed')
  expect(model.fileName).toBe('z.bed')
  expect(failures).toEqual(['Error: HTTP 404 fetching y.bed'])
})

test('a launch narrows the sheet to the SV types it names', async () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )
  const record = (id: string, alt: string, info: string) =>
    `chr1\t100\t${id}\tN\t${alt}\t.\tPASS\t${info}\n`
  mockBodies.set(
    'a.vcf',
    `##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n${record('t', '<TRA>', 'SVTYPE=TRA;CHR2=chr2;END=500')}${record('d', '<DEL>', 'SVTYPE=DEL;END=900')}`,
  )
  const load = async (svTypeFilter?: string[]) => {
    model.setLaunch({ assembly: 'volvox', uri: 'a.vcf', svTypeFilter })
    await flush()
    mockGates.get('a.vcf')!()
    await flush()
    await new Promise(resolve => setTimeout(resolve, 0))
    await flush()
    return model.spreadsheet?.visibleRows?.map(r => r.cellData.ID)
  }
  expect(await load(['TRA'])).toEqual(['t'])
  expect(await load()).toEqual(['t', 'd'])
})

test('a sheet launched by an assembly alias holds the canonical name', async () => {
  const { Session, SpreadsheetView } = makeSession()
  const session = Session.create({ rpcManager: {}, configuration: {} })
  const model = session.setView(
    SpreadsheetView.create({ type: 'SpreadsheetView' }),
  )
  mockBodies.set('a.bed', bed('A'))
  model.setLaunch({ assembly: 'vvx', uri: 'a.bed', fileType: 'BED' })
  await flush()
  mockGates.get('a.bed')!()
  await flush()
  expect(model.spreadsheet?.assemblyName).toBe('volvox')
})
