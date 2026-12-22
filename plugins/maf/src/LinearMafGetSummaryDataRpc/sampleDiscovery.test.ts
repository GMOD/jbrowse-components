import { isRegionRefused } from '@jbrowse/core/rpc/byteBudget'
import { of } from 'rxjs'

import { executeMafSummaryData } from './executeMafSummaryData.ts'

import type { MafSummaryRecord, MafRow } from '../types.ts'
import type { MafRowNarrowing } from '../util/visibleRowTest.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'

// `mock`-prefixed so the jest.mock factory below may close over it (the factory
// is hoisted above the file's other declarations).
const mockLoadMafSamplesAdapter = jest.fn()

jest.mock('../util/loadMafSamplesAdapter.ts', () => ({
  loadMafSamplesAdapter: (...args: unknown[]) =>
    mockLoadMafSamplesAdapter(...args) as unknown,
}))

function record(src: string, start: number): MafSummaryRecord {
  return { refName: 'ctgA', start, end: start + 100, src, score: 1 }
}

// The rows the summary file carries, in file order: `volvox` first because MAF
// lists the reference first, then the two aligned species.
const RECORDS = [
  record('volvox', 0),
  record('simvolvox', 0),
  record('microvolvox', 0),
  record('simvolvox', 200),
]

// This suite never passes a `byteLimit`, so the executor measures nothing and
// the refusal arm of its return is unreachable. Narrowed once here rather than
// at every assertion.
function payload<T>(result: T | RegionTooLargeResult) {
  if (isRegionRefused(result)) {
    throw new Error('unexpected region-too-large result')
  }
  return result
}

function keeping(kept: string[]) {
  return { kept, hidden: [], filter: [] }
}

async function run({
  samples,
  rowNarrowing,
  records = RECORDS,
}: {
  samples: MafRow[]
  rowNarrowing?: MafRowNarrowing
  records?: MafSummaryRecord[]
}) {
  mockLoadMafSamplesAdapter.mockResolvedValue({
    adapter: { getSummaryFeatures: () => of(...records) },
    samples,
    treeNewick: undefined,
  })
  return payload(
    await executeMafSummaryData({
      pluginManager: {} as PluginManager,
      args: {
        adapterConfig: {},
        sessionId: 'test',
        regions: [
          { refName: 'ctgA', start: 0, end: 1000, assemblyName: 'volvox' },
        ],
        rowNarrowing,
      },
    }),
  )
}

// A sample-discovery track has no `samples` and no `treeLocation`, so nothing
// names its rows until a fetch does. Only the alignment path used to, and the
// summary path is exactly where that fetch does not happen: opened already
// zoomed out past the force-load floor, the display resolved zero rows, so
// `rowIndexBySrc` matched no `src` and the summary overlay drew nothing at all —
// a blank track that reported itself fully loaded, until the user zoomed in far
// enough to trigger the detail fetch.
describe('the summary RPC names the species its own records carry', () => {
  it('discovers the row set when none is configured', async () => {
    const out = await run({ samples: [] })
    // first-seen order, deduped
    expect(out.samples).toEqual([
      { name: 'volvox', label: 'volvox' },
      { name: 'simvolvox', label: 'simvolvox' },
      { name: 'microvolvox', label: 'microvolvox' },
    ])
    // ...and non-canonical, so the client unions it into rows the alignment
    // path may already have discovered rather than replacing them
    expect(out.samplesCanonical).toBe(false)
  })

  it('discovers over the whole file, not just the visible subtree', async () => {
    const out = await run({ samples: [], rowNarrowing: keeping(['simvolvox']) })
    // the sidebar tree and "clear filter" need every genome, so discovery runs
    // before the filter — exactly as the alignment path discovers from every
    // block row before narrowing `blocks`
    expect(out.samples.map(s => s.name)).toEqual([
      'volvox',
      'simvolvox',
      'microvolvox',
    ])
    // the records themselves are still narrowed
    expect(out.records.every(r => r.src === 'simvolvox')).toBe(true)
  })

  it('leaves a configured row set alone and reports it canonical', async () => {
    const configured = [
      { name: 'volvox', label: 'Volvox' },
      { name: 'simvolvox', label: 'Sim' },
    ]
    const out = await run({ samples: configured })
    expect(out.samples).toEqual(configured)
    expect(out.samplesCanonical).toBe(true)
  })
})

// The detail tier's `visibleRowTest`: a row is kept by its own name or by the
// sample it copies.
describe('the summary RPC filters rows as the detail tier does', () => {
  const records = [...RECORDS, record('simvolvox~2', 0)]
  const samples = [
    { name: 'volvox', label: 'volvox' },
    { name: 'simvolvox', label: 'simvolvox' },
  ]

  it('a focus on a sample keeps its copy rows', async () => {
    const out = await run({
      samples,
      records,
      rowNarrowing: keeping(['simvolvox']),
    })
    expect(out.records.map(r => r.src)).toEqual([
      'simvolvox',
      'simvolvox',
      'simvolvox~2',
    ])
  })

  it('a focus on a copy row keeps only that row', async () => {
    const out = await run({
      samples,
      records,
      rowNarrowing: keeping(['simvolvox~2']),
    })
    expect(out.records.map(r => r.src)).toEqual(['simvolvox~2'])
  })

  it('a filter ships the species whose attributes pass, less the hidden', async () => {
    const attributed = [
      { name: 'volvox', label: 'volvox', clade: 'A' },
      { name: 'simvolvox', label: 'simvolvox', clade: 'B' },
      { name: 'microvolvox', label: 'microvolvox', clade: 'B' },
    ]
    const out = await run({
      samples: attributed,
      records,
      rowNarrowing: {
        kept: [],
        hidden: ['simvolvox'],
        filter: [{ field: 'clade', equal: 'B' }],
      },
    })
    expect(out.records.map(r => r.src)).toEqual(['microvolvox'])
    expect(out.samples).toEqual(attributed)
  })
})

// `cachedSetup` aborts a shared setup only once every live waiter has, and a
// waiter that joined without a signal never does.
test('the summary RPC hands its signal to every shared setup it awaits', async () => {
  const summaryAdapter = jest.fn(async () => undefined)
  mockLoadMafSamplesAdapter.mockResolvedValue({
    adapter: { summaryAdapter, getSummaryFeatures: () => of() },
    samples: [],
    treeNewick: undefined,
  })
  const { signal } = new AbortController()
  await executeMafSummaryData({
    pluginManager: {} as PluginManager,
    args: {
      adapterConfig: {},
      sessionId: 'test',
      regions: [{ refName: 'ctgA', start: 0, end: 1000, assemblyName: 'v' }],
      byteLimit: 1000,
      signal,
    },
  })
  expect(mockLoadMafSamplesAdapter.mock.lastCall?.[3]).toMatchObject({
    signal,
  })
  expect(summaryAdapter).toHaveBeenCalledWith(
    expect.objectContaining({ signal }),
  )
})
