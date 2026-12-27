import { getSession } from '@jbrowse/core/util'

import { runDiagonalize } from './runDiagonalize.ts'

import type { LinearSyntenyViewModel } from '../model.ts'
import type { Region, RpcStatus } from '@jbrowse/core/util'

// jest hoists these mocks above the imports. prepareDiagonalizeAdapters only
// does refName reconciliation and routing, irrelevant to the sweep order, so
// stub it to passthrough specs.
jest.mock('@jbrowse/synteny-core', () => ({
  prepareDiagonalizeAdapters: async ({
    displays,
    referenceRegions,
  }: {
    displays: { adapterConfig: Record<string, unknown> }[]
    referenceRegions: Region[]
  }) => ({
    sessionId: 'test-session',
    adapters: displays.map(({ adapterConfig }) => ({
      adapterConfig,
      fetchRegions: referenceRegions,
      refRefNameMap: {},
      queryRefNameMap: {},
    })),
  }),
}))
jest.mock('@jbrowse/core/util', () => ({
  getSession: jest.fn(),
}))

function region(refName: string, assemblyName = 'asm'): Region {
  return { refName, start: 0, end: 100, assemblyName }
}

function makeView(regions: Region[]) {
  return {
    displayedRegions: regions,
    editDisplayedRegions({ regions }: { regions: Region[] }) {
      this.displayedRegions = regions
    },
  }
}

// A level with one display, whose adapterConfig is a placeholder
function makeLevel() {
  return { linearSyntenyDisplays: [{ adapterConfig: {} }] }
}

// The DiagonalizeSynteny RPC returns a reordering; we record the
// referenceRegions each level was called with, then reverse currentRegions so
// the applied order is observably different from the input.
function setupRpc() {
  const seenReferenceRegions: Region[][] = []
  const seenTargets: (string | undefined)[] = []
  const call = jest.fn(
    async (
      _sessionId: string,
      _method: string,
      args: {
        referenceRegions: Region[]
        currentRegions: Region[]
        statusCallback?: (status: RpcStatus) => void
      },
    ) => {
      seenReferenceRegions.push(args.referenceRegions)
      // the worker derives the fetch target from currentRegions' assembly
      // (executeDiagonalize), so that is what the caller must get right
      seenTargets.push(args.currentRegions[0]?.assemblyName)
      return {
        newRegions: [...args.currentRegions].reverse(),
        stats: {
          regionsReordered: args.currentRegions.length,
          regionsReversed: 0,
        },
      }
    },
  )
  ;(getSession as jest.Mock).mockReturnValue({
    assemblyManager: {},
    rpcManager: { call },
  })
  return { seenReferenceRegions, seenTargets, call }
}

describe('runDiagonalize cascade', () => {
  test('level i+1 diagonalizes against the row level i just reordered', async () => {
    const { seenReferenceRegions, seenTargets, call } = setupRpc()
    const peach = makeView([region('p1', 'peach'), region('p2', 'peach')])
    const cacao = makeView([region('c1', 'cacao'), region('c2', 'cacao')])
    const grape = makeView([region('g1', 'grape'), region('g2', 'grape')])
    const model = {
      diagonalizeAnchorRow: 0,
      views: [peach, cacao, grape],
      levels: [makeLevel(), makeLevel()],
    }

    await runDiagonalize(model as unknown as LinearSyntenyViewModel)

    // both levels ran
    expect(call).toHaveBeenCalledTimes(2)

    // level 0 saw peach's original order as its reference
    expect(seenReferenceRegions[0]!.map(r => r.refName)).toEqual(['p1', 'p2'])
    // level 0 reordered cacao (reversed)
    expect(cacao.displayedRegions.map(r => r.refName)).toEqual(['c2', 'c1'])

    // the cascade: level 1's reference is the *reordered* cacao, not its
    // original order — this is what the concurrent Promise.all version got
    // wrong (it would see ['c1','c2'])
    expect(seenReferenceRegions[1]!.map(r => r.refName)).toEqual(['c2', 'c1'])
    // level 1 reordered grape
    expect(grape.displayedRegions.map(r => r.refName)).toEqual(['g2', 'g1'])

    // each level hands the row it is reordering as currentRegions, which is what
    // the worker derives the fetch target from — so a multi-genome adapter draws
    // the right pair (level 0 reorders cacao, level 1 reorders grape). Get this
    // wrong and the adapter defaults the mate to the first other assembly, and
    // the reordered row's alignments match nothing.
    expect(seenTargets).toEqual(['cacao', 'grape'])
  })

  // The anchor row is the one row the sweep leaves alone, and the rows above it
  // are ordered against the row BELOW them — same level, axes the other way
  // round. Anchored on the top row (the default) every row below a comb jelly
  // is ordered off it, which is what linkage_groups/alg_stack came back from
  // review for.
  test('an anchor row sweeps outward, ordering the rows above it too', async () => {
    const { seenReferenceRegions, seenTargets, call } = setupRpc()
    const comb = makeView([region('b1', 'comb'), region('b2', 'comb')])
    const jelly = makeView([region('j1', 'jelly'), region('j2', 'jelly')])
    const sponge = makeView([region('s1', 'sponge'), region('s2', 'sponge')])
    const model = {
      views: [comb, jelly, sponge],
      levels: [makeLevel(), makeLevel()],
      diagonalizeAnchorRow: 1,
    }

    await runDiagonalize(model as unknown as LinearSyntenyViewModel)

    expect(call).toHaveBeenCalledTimes(2)
    // downward first: level 1 orders sponge against the untouched jellyfish row
    expect(seenReferenceRegions[0]!.map(r => r.refName)).toEqual(['j1', 'j2'])
    // then upward: level 0 orders the comb jelly against that same row
    expect(seenReferenceRegions[1]!.map(r => r.refName)).toEqual(['j1', 'j2'])
    expect(seenTargets).toEqual(['sponge', 'comb'])
    // the anchor keeps its order; both neighbours are reordered
    expect(jelly.displayedRegions.map(r => r.refName)).toEqual(['j1', 'j2'])
    expect(sponge.displayedRegions.map(r => r.refName)).toEqual(['s2', 's1'])
    expect(comb.displayedRegions.map(r => r.refName)).toEqual(['b2', 'b1'])
  })

  // Only a stacked view prefixes at all, so this is where the sentinel goes
  // through the rewrite. `statusMessageText` reads `''` as "no phase" and every
  // other spelling as one that is running, so a prefixed sentinel is a status
  // that never ends.
  test('labels each level, and leaves the phase-over sentinel alone', async () => {
    const { call } = setupRpc()
    const seen: RpcStatus[] = []
    const model = {
      diagonalizeAnchorRow: 0,
      views: [
        makeView([region('p1', 'peach')]),
        makeView([region('c1', 'cacao')]),
        makeView([region('g1', 'grape')]),
      ],
      levels: [makeLevel(), makeLevel()],
    }

    await runDiagonalize(model as unknown as LinearSyntenyViewModel, {
      statusCallback: s => {
        seen.push(s)
      },
    })

    for (const [i] of model.levels.entries()) {
      const cb = call.mock.calls[i]![2].statusCallback!
      cb('Fetching features')
      cb({ message: 'Grouping alignments', current: 1, total: 4 })
      // both spellings of the sentinel: the plain one, and the retire of a phase
      // that threw. Prefixing either makes a phase that never ends.
      cb('')
      cb({ message: '', failed: true })
    }
    expect(seen).toEqual([
      'Level 1/2: Fetching features',
      { message: 'Level 1/2: Grouping alignments', current: 1, total: 4 },
      '',
      { message: '', failed: true },
      'Level 2/2: Fetching features',
      { message: 'Level 2/2: Grouping alignments', current: 1, total: 4 },
      '',
      { message: '', failed: true },
    ])
  })

  test('returns undefined for a single-view stack', async () => {
    setupRpc()
    const model = {
      diagonalizeAnchorRow: 0,
      views: [makeView([region('a1')])],
      levels: [],
    }
    expect(
      await runDiagonalize(model as unknown as LinearSyntenyViewModel),
    ).toBeUndefined()
  })
})
