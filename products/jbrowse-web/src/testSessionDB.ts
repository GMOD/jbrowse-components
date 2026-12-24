import type { SessionDBHandle } from './sessionDbOps.ts'
import type { Session, SessionMetadata } from './types.ts'

/** An in-memory autosave database for tests, since jsdom has no IndexedDB */
export function makeTestSessionDB() {
  const sessions = new Map<string, Session>()
  const metadata = new Map<string, SessionMetadata>()
  const stores = { sessions, metadata }
  const db = {
    get: async (name: keyof typeof stores, id: string) => stores[name].get(id),
    getAll: async (name: keyof typeof stores) => [...stores[name].values()],
    transaction: () => ({
      done: Promise.resolve(),
      objectStore: (name: keyof typeof stores) => ({
        get: async (id: string) => stores[name].get(id),
        put: async (value: Session & SessionMetadata, id: string) => {
          stores[name].set(id, value)
        },
        delete: async (id: string) => {
          stores[name].delete(id)
        },
      }),
    }),
  }
  return { sessions, metadata, db: db as unknown as SessionDBHandle }
}
