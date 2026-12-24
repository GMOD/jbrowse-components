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

function saveRow(configPath: string) {
  const { sessions, metadata, db } = makeTestSessionDB()
  sessions.set(saved.id, saved)
  metadata.set(saved.id, {
    ...saved,
    configPath,
    favorite: false,
    createdAt: new Date(),
  })
  jest.mocked(getSessionDB).mockResolvedValue(db)
}

function mirrorInThisTab() {
  sessionStorage.setItem('current', JSON.stringify({ session: saved }))
}

async function openLocalLink(configPath?: string) {
  const { sessionSource } = await loadBoot(
    {
      configPath,
      configSnapshot: {},
      link: { type: 'local', id: saved.id },
    },
    async () => true,
  )
  return sessionSource.type === 'snapshot' ? sessionSource.snapshot : undefined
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
      const opened = await openLocalLink(configPath)
      expect(opened?.name).toBe('Mine')
      expect(opened?.id).not.toBe('abc')
    }
    expect(claimSessionId).not.toHaveBeenCalled()
  },
)

test('a reload before the first autosave landed keeps the id', async () => {
  mirrorInThisTab()
  expect(await openLocalLink()).toEqual(saved)
})
