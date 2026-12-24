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

function saveRow(configPath: string, session = saved) {
  const { sessions, metadata, db } = makeTestSessionDB()
  sessions.set(session.id, session)
  metadata.set(session.id, {
    ...session,
    configPath,
    favorite: false,
    createdAt: new Date(),
  })
  jest.mocked(getSessionDB).mockResolvedValue(db)
}

function mirrorInThisTab(session: Record<string, unknown> = saved) {
  sessionStorage.setItem('current', JSON.stringify({ session }))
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
