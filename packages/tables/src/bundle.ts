import './hostGlobals.ts'

import { TablesLimitError } from '@jbrowse/core/data_adapters/tables'

import { alignmentColors, createTablesEngine } from './index.ts'
import { toWire } from './wire.ts'

// The bundle's interface to a bare host: `jbrowse.<table>(argsJson)` resolves
// to the tables' JSON as `toWire` writes it, and leaves their bytes in
// `jbrowseBytes`, a Uint8Array, until the next call. JSON has no Infinity, so
// a cache limit of null means none, both ways. A call refused past a limit
// leaves why in `jbrowseRefusal` (`TablesRefusal`), and any other call null.

const send = (value: unknown) => {
  const { json, bytes } = toWire(value)
  Object.assign(globalThis, { jbrowseBytes: bytes })
  return json
}

const { sequence, cache, clearCache, ...tables } = createTablesEngine()

const cacheArgs = ({ limit }: { limit?: number | null }) =>
  limit === undefined ? {} : { limit: limit ?? Infinity }

Object.assign(globalThis, {
  jbrowse: {
    ...Object.fromEntries(
      Object.entries(tables).map(([name, table]) => [
        name,
        async (args: string) => {
          Object.assign(globalThis, { jbrowseRefusal: null })
          try {
            return send(
              await (table as (args: unknown) => unknown)(JSON.parse(args)),
            )
          } catch (error) {
            if (error instanceof TablesLimitError) {
              Object.assign(globalThis, { jbrowseRefusal: error.refusal })
            }
            throw error
          }
        },
      ]),
    ),
    sequence: async (args: string) => sequence(JSON.parse(args)),
    alignmentColors: () => send(alignmentColors()),
    cache: async (args: string) =>
      JSON.stringify(await cache(cacheArgs(JSON.parse(args)))),
    clearCache: async () => JSON.stringify(await clearCache()),
  },
})
