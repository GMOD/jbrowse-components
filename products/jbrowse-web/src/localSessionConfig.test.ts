import { loadBoot } from './loadBoot.ts'
import { getSessionDB } from './sessionDB.ts'
import { claimSessionId } from './sessionLock.ts'
import { makeTestSessionDB } from './testSessionDB.ts'

jest.mock('./sessionDB.ts', () => ({
  getSessionDB: jest.fn(),
}))
jest.mock('./sessionLock.ts', () => ({
  ...jest.requireActual('./sessionLock.ts'),
  claimSessionId: jest.fn(async () => 'claimed'),
}))

const saved = { id: 'abc', name: 'Mine' }

function saveRow(configPath: string, session = saved, updatedAt?: Date) {
  const { sessions, metadata, db } = makeTestSessionDB()
  sessions.set(session.id, session)
  metadata.set(session.id, {
    ...session,
    configPath,
    favorite: false,
    createdAt: new Date(0),
    updatedAt,
  })
  jest.mocked(getSessionDB).mockResolvedValue(db)
  return { sessions }
}

function mirrorInThisTab(
  session: Record<string, unknown> = saved,
  record: { createdAt?: Date; unsaved?: boolean; configPath?: string } = {},
) {
  sessionStorage.setItem('current', JSON.stringify({ session, ...record }))
}

async function openLocalSource(configPath?: string, id = saved.id) {
  const { sessionSource } = await loadBoot(
    {
      configPath,
      configSnapshot: {},
      link: { type: 'local', id },
    },
    async () => true,
  )
  if (sessionSource.type !== 'snapshot') {
    throw new Error(`opened a ${sessionSource.type} session`)
  }
  return sessionSource
}

async function openLocalLink(configPath?: string) {
  return (await openLocalSource(configPath)).snapshot
}

beforeEach(() => {
  sessionStorage.clear()
  jest.mocked(getSessionDB).mockResolvedValue(undefined)
  jest.mocked(claimSessionId).mockClear()
})

test('a local- link to this config’s session keeps its id', async () => {
  saveRow('http://localhost/data/config.json')
  expect(await openLocalLink('data/config.json')).toEqual(saved)
})

test.each([
  ['http://localhost/other/config.json', 'data/config.json'],
  ['data/config.json', 'data/config.json'],
  ['', undefined],
])(
  'a session recorded under %p opens under a fresh id with the config %p',
  async (recorded, configPath) => {
    saveRow(recorded)
    for (const mirrored of [false, true]) {
      if (mirrored) {
        mirrorInThisTab()
      }
      const { snapshot, notice } = await openLocalSource(configPath)
      expect(snapshot.name).toBe('Mine (copy)')
      expect(snapshot.id).not.toBe('abc')
      expect(notice).toBe(
        'That session may have been saved with another config, so a copy was opened here',
      )
    }
    expect(claimSessionId).not.toHaveBeenCalled()
  },
)

test('a reload before the first autosave landed keeps the id', async () => {
  mirrorInThisTab()
  expect(await openLocalLink()).toEqual(saved)
})

// a full or refused database leaves this tab's copy the only one
test.each([
  ['http://localhost/data/config.json', 'Mine', undefined],
  [
    'http://localhost/other/config.json',
    'Mine (copy)',
    'That session may have been saved with another config, so a copy was opened here',
  ],
])(
  'a session no row was written for, saved with %s, opens as %s',
  async (configPath, name, notice) => {
    mirrorInThisTab(saved, { configPath })
    const source = await openLocalSource('data/config.json')
    expect(source.snapshot.name).toBe(name)
    expect(source.snapshot.id === 'abc').toBe(name === 'Mine')
    expect(source.notice).toBe(notice)
  },
)

test('a copy of a copy is named as one copy', async () => {
  saveRow('', { ...saved, name: 'Mine (copy)' })
  expect((await openLocalLink()).name).toBe('Mine (copy)')
})

test('a reload keeps the copy’s id, before and after its first autosave', async () => {
  saveRow('')
  const { snapshot: copy } = await openLocalSource()
  const id = String(copy.id)
  mirrorInThisTab(copy)
  expect(await openLocalSource(undefined, id)).toEqual({
    type: 'snapshot',
    snapshot: copy,
  })
  saveRow('http://localhost/config.json', { id, name: String(copy.name) })
  expect(await openLocalSource(undefined, id)).toEqual({
    type: 'snapshot',
    snapshot: copy,
  })
})

test('a session open in another tab forks with no notice', async () => {
  saveRow('http://localhost/config.json')
  jest.mocked(claimSessionId).mockResolvedValueOnce('held-elsewhere')
  const { snapshot, notice } = await openLocalSource()
  expect(snapshot.name).toBe('Mine')
  expect(snapshot.id).not.toBe('abc')
  expect(notice).toBeUndefined()
})

describe('a session this tab and the database both hold', () => {
  const config = 'http://localhost/config.json'
  const morning = new Date('2026-01-01T09:00:00Z')
  const afternoon = new Date('2026-01-01T15:00:00Z')
  const inTab = { id: 'abc', name: 'Tab' }
  const inRow = { id: 'abc', name: 'Row' }

  test('opens as the row, where another tab has saved it since', async () => {
    saveRow(config, inRow, afternoon)
    mirrorInThisTab(inTab, { createdAt: morning })
    expect(await openLocalSource()).toEqual({
      type: 'snapshot',
      snapshot: inRow,
    })
  })

  test.each([
    ['later than the row', afternoon, morning],
    ['at the same moment', morning, morning],
    ['at no recorded time', undefined, afternoon],
  ])(
    'opens as the tab’s copy taken %s',
    async (_when, createdAt, updatedAt) => {
      saveRow(config, inRow, updatedAt)
      mirrorInThisTab(inTab, { createdAt, unsaved: true })
      expect(await openLocalSource()).toEqual({
        type: 'snapshot',
        snapshot: inTab,
      })
    },
  )

  test('opens the tab’s copy where the row cannot be read', async () => {
    const { sessions } = saveRow(config, inRow, afternoon)
    sessions.clear()
    mirrorInThisTab(inTab, { createdAt: morning })
    expect(await openLocalLink()).toEqual(inTab)
  })

  test('opens changes the newer row never got beside it, saying so', async () => {
    const { sessions } = saveRow(config, inRow, afternoon)
    mirrorInThisTab(inTab, { createdAt: morning, unsaved: true })
    const { snapshot, notice } = await openLocalSource()
    expect(snapshot.name).toBe('Tab (copy)')
    expect(snapshot.id).not.toBe('abc')
    expect(notice).toBe(
      'That session has since been saved from another tab, so a copy was opened here',
    )
    expect(sessions.get('abc')).toEqual(inRow)
  })

  test.each([
    [false, ['Row']],
    [true, ['Row', 'Tab (copy)']],
  ])(
    'starting over from a crash leaves the newer row alone, with unsaved changes: %p',
    async (unsaved, names) => {
      const { sessions } = saveRow(config, inRow, afternoon)
      mirrorInThisTab(inTab, { createdAt: morning, unsaved })
      sessionStorage.setItem(
        'crashedSession',
        JSON.stringify({ id: 'abc', message: 'boom', at: '' }),
      )
      const { sessionSource } = await loadBoot(
        { configSnapshot: {}, link: { type: 'local', id: 'abc' } },
        async () => false,
      )
      expect(sessionSource).toEqual({ type: 'default' })
      expect(sessions.get('abc')).toEqual(inRow)
      expect([...sessions.values()].map(s => s.name)).toEqual(names)
    },
  )
})
