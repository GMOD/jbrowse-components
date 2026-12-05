import {
  isBlockCovered,
  planRegionFetch,
  regionAssemblyMismatchMessage,
  retryOutcomeForPlan,
} from './planRegionFetch.ts'

import type {
  IndexedRegion,
  RegionFetchIdleReason,
  RegionFetchInputs,
  RegionFetchPlan,
  RegionFetchSources,
  VisibleBlock,
} from './planRegionFetch.ts'
import type { Region } from '@jbrowse/core/util'

function region(start: number, end: number, refName = 'chr1'): Region {
  return { refName, start, end, assemblyName: 'test' }
}

function visible(
  displayedRegionIndex: number,
  start: number,
  end: number,
  refName = 'chr1',
): VisibleBlock {
  return {
    refName,
    start,
    end,
    assemblyName: 'test',
    displayedRegionIndex,
  }
}

/** The buffered twin of a visible block: widened, same index. */
function buffered(block: VisibleBlock, bufferBp = 1000): IndexedRegion {
  return {
    region: {
      refName: block.refName,
      start: Math.max(0, block.start - bufferBp),
      end: block.end + bufferBp,
      assemblyName: block.assemblyName,
    },
    displayedRegionIndex: block.displayedRegionIndex,
  }
}

function loadedMap(...entries: [number, number, number][]) {
  return new Map<number, Region>(
    entries.map(([idx, start, end]) => [idx, region(start, end)]),
  )
}

function sources(over: Partial<RegionFetchSources> = {}): RegionFetchSources {
  const visibleRegionsPx = over.visibleRegionsPx ?? [visible(0, 0, 10000)]
  const trackAssemblyNames = over.trackAssemblyNames ?? ['test']
  return {
    trackAssemblyNames,
    onTrackAssembly: name => trackAssemblyNames.includes(name),
    visibleRegionsPx,
    bufferedVisibleRegions: visibleRegionsPx.map(b => buffered(b)),
    loadedRegion: () => undefined,
    isCacheValid: () => true,
    ...over,
  }
}

function inputs(over: Partial<RegionFetchInputs> = {}): RegionFetchInputs {
  return {
    error: undefined,
    fetchCanceled: false,
    gateSkipsMeasuredViewport: false,
    suspended: false,
    gateBlocked: false,
    isLoading: () => false,
    minimized: () => false,
    sources: () => sources(),
    ...over,
  }
}

/** The plan, with a `fetch` reduced to the indices it would fetch. */
function plan(over: Partial<RegionFetchInputs> = {}) {
  const result = planRegionFetch(inputs(over))
  return result.kind === 'fetch'
    ? {
        kind: result.kind,
        indices: result.needed.map(n => n.displayedRegionIndex),
        needed: result.needed,
      }
    : result
}

describe('idle reasons and their precedence', () => {
  test.each([
    ['a fetch error', { error: new Error('failed') }],
    ['a user cancel', { fetchCanceled: true }],
  ])('%s blocks', (_label, over) => {
    expect(plan(over)).toEqual({ kind: 'idle', reason: 'blocked' })
  })

  test('a display drawing a stand-in fetches nothing', () => {
    expect(plan({ suspended: true })).toEqual({
      kind: 'idle',
      reason: 'suspended',
    })
    expect(retryOutcomeForPlan({ kind: 'idle', reason: 'suspended' })).toBe(
      'gated',
    )
  })

  test('a too-large verdict measured at this viewport stops the fetch', () => {
    expect(plan({ gateSkipsMeasuredViewport: true })).toEqual({
      kind: 'idle',
      reason: 'measured',
    })
  })

  // The rule the whole gate releases through: blocked, but the measurement
  // describes a viewport the user has left, so run the fetch again — it stops
  // at the gate and re-measures. See RegionTooLargeMixin §"Measurement follows
  // the viewport".
  test('a too-large verdict measured elsewhere lets the fetch through', () => {
    expect(plan({ gateSkipsMeasuredViewport: false })).toEqual({
      kind: 'fetch',
      indices: [0],
      needed: [buffered(visible(0, 0, 10000))],
    })
  })

  test('an in-flight fetch stops a second one', () => {
    expect(plan({ isLoading: () => true })).toEqual({
      kind: 'idle',
      reason: 'inFlight',
    })
  })

  test('a minimized track fetches nothing', () => {
    expect(plan({ minimized: () => true })).toEqual({
      kind: 'idle',
      reason: 'minimized',
    })
  })

  test('fully covered and cache-valid is idle, not an empty fetch', () => {
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [visible(0, 1000, 5000)],
            loadedRegion: () => region(0, 20000),
          }),
      }),
    ).toEqual({ kind: 'idle', reason: 'covered' })
  })

  // The order matters because each earlier reason is the one that has a way
  // out: an error clears on a viewport change, the gate re-measures, the
  // in-flight fetch ends. Reporting a later reason over an earlier one would
  // name a state nothing is waiting on.
  test('an error outranks every other reason', () => {
    expect(
      plan({
        error: new Error('failed'),
        gateSkipsMeasuredViewport: true,
        isLoading: () => true,
        minimized: () => true,
      }),
    ).toEqual({ kind: 'idle', reason: 'blocked' })
  })

  test('the settled gate outranks in-flight and minimized', () => {
    expect(
      plan({
        gateSkipsMeasuredViewport: true,
        isLoading: () => true,
        minimized: () => true,
      }),
    ).toEqual({ kind: 'idle', reason: 'measured' })
  })

  test('in-flight outranks minimized', () => {
    expect(plan({ isLoading: () => true, minimized: () => true })).toEqual({
      kind: 'idle',
      reason: 'inFlight',
    })
  })
})

// Which reads MobX tracks is the autorun body's business, and the only part of
// it this function expresses is which inputs are thunks. These pin that: a run
// that bails early must not reach the viewport, or a minimized track wakes on
// every pan and an in-flight fetch re-fires the autorun that started it.
describe('laziness', () => {
  test('an early bail-out never reaches the sources', () => {
    const reached = jest.fn(() => sources())
    for (const over of [
      { error: new Error('x') },
      { fetchCanceled: true },
      { gateSkipsMeasuredViewport: true },
      { isLoading: () => true },
      { minimized: () => true },
    ]) {
      planRegionFetch(inputs({ ...over, sources: reached }))
    }
    expect(reached).not.toHaveBeenCalled()
  })

  test('a blocked run never reads isLoading or minimized', () => {
    const isLoading = jest.fn(() => false)
    const minimized = jest.fn(() => false)
    planRegionFetch(
      inputs({ error: new Error('failed'), isLoading, minimized }),
    )
    expect(isLoading).not.toHaveBeenCalled()
    expect(minimized).not.toHaveBeenCalled()
  })

  test('an in-flight run never reads minimized', () => {
    const minimized = jest.fn(() => false)
    planRegionFetch(inputs({ isLoading: () => true, minimized }))
    expect(minimized).not.toHaveBeenCalled()
  })
})

describe('coverage decides what to fetch', () => {
  test('fetches when nothing is loaded', () => {
    expect(plan()).toMatchObject({ kind: 'fetch', indices: [0] })
  })

  test('skips a block the loaded region fully contains', () => {
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [visible(0, 1000, 15000)],
            loadedRegion: () => region(0, 20000),
          }),
      }),
    ).toEqual({ kind: 'idle', reason: 'covered' })
  })

  test.each([
    ['past the loaded end', visible(0, 0, 15000), region(0, 10000)],
    ['past the loaded start', visible(0, 0, 15000), region(5000, 20000)],
    ['on another refName', visible(0, 0, 10000, 'chr2'), region(0, 20000)],
  ])('fetches a block %s', (_label, block, loaded) => {
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [block],
            loadedRegion: () => loaded,
          }),
      }),
    ).toMatchObject({ kind: 'fetch', indices: [0] })
  })

  test('judges each region independently', () => {
    const loaded = loadedMap([0, 0, 20000])
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [visible(0, 0, 10000), visible(1, 0, 5000)],
            loadedRegion: idx => loaded.get(idx),
          }),
      }),
    ).toMatchObject({ kind: 'fetch', indices: [1] })
  })

  // Fractional bpPerPx puts block edges on non-integer positions; the loaded
  // extent has to contain the rounded-out block, not the raw one.
  test('rounds a fractional block outward before comparing', () => {
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [visible(0, 999.6, 5000.4)],
            loadedRegion: () => region(1000, 5000),
          }),
      }),
    ).toMatchObject({ kind: 'fetch', indices: [0] })
  })
})

describe('isCacheValid', () => {
  test('re-fetches a covered block whose cache went stale', () => {
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [visible(0, 0, 10000)],
            loadedRegion: () => region(0, 20000),
            isCacheValid: () => false,
          }),
      }),
    ).toMatchObject({ kind: 'fetch', indices: [0] })
  })

  // `&&` short-circuits, so an uncovered block leaves `isCacheValid`'s
  // observables untracked. Safe only because an uncovered block always reaches
  // `fetchNeeded` — see the note in planRegionFetch.
  test('is not consulted for an uncovered block', () => {
    const isCacheValid = jest.fn(() => true)
    planRegionFetch(
      inputs({
        sources: () => sources({ loadedRegion: () => undefined, isCacheValid }),
      }),
    )
    expect(isCacheValid).not.toHaveBeenCalled()
  })

  test('is asked per region, by index', () => {
    const loaded = loadedMap([0, 0, 20000], [1, 0, 20000])
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [visible(0, 0, 10000), visible(1, 0, 10000)],
            loadedRegion: idx => loaded.get(idx),
            isCacheValid: idx => idx !== 1,
          }),
      }),
    ).toMatchObject({ kind: 'fetch', indices: [1] })
  })
})

// The half-screen prefetch buffer is why both region lists are inputs: the plan
// judges the visible block and fetches the buffered one. Returning the visible
// block instead compiles and draws correctly — it just blanks the fringe on
// every pan, which is exactly the failure this suite exists to catch.
describe('the fetched region is the buffered one, not the visible one', () => {
  test('fetches the widened region for a visible block', () => {
    const block = visible(0, 5000, 15000)
    const result = plan({
      sources: () =>
        sources({
          visibleRegionsPx: [block],
          bufferedVisibleRegions: [buffered(block, 2500)],
        }),
    })
    expect(result).toMatchObject({
      kind: 'fetch',
      needed: [
        {
          displayedRegionIndex: 0,
          region: expect.objectContaining({ start: 2500, end: 17500 }),
        },
      ],
    })
  })

  test('pairs each region with its own buffered twin, by index', () => {
    const blocks = [visible(0, 0, 1000), visible(1, 0, 1000)]
    const result = plan({
      sources: () =>
        sources({
          visibleRegionsPx: blocks,
          bufferedVisibleRegions: [
            buffered(blocks[1]!, 200),
            buffered(blocks[0]!, 100),
          ],
        }),
    })
    expect(result).toMatchObject({
      kind: 'fetch',
      needed: [
        {
          displayedRegionIndex: 0,
          region: expect.objectContaining({ end: 1100 }),
        },
        {
          displayedRegionIndex: 1,
          region: expect.objectContaining({ end: 1200 }),
        },
      ],
    })
  })

  // A visible block with no buffered twin is dropped rather than fetched raw:
  // the two lists come off the same view getter, so a missing twin means the
  // view moved mid-run, and the next run has both.
  test('drops a visible block with no buffered twin', () => {
    expect(
      plan({
        sources: () =>
          sources({
            visibleRegionsPx: [visible(0, 0, 1000), visible(1, 0, 1000)],
            bufferedVisibleRegions: [buffered(visible(1, 0, 1000))],
          }),
      }),
    ).toMatchObject({ kind: 'fetch', indices: [1] })
  })
})

describe('assembly mismatch', () => {
  test('accepts a region whose assembly the track declares', () => {
    expect(
      plan({
        sources: () => sources({ trackAssemblyNames: ['test', 'other'] }),
      }),
    ).toMatchObject({ kind: 'fetch' })
  })

  // the names only label the banner; an alias is onTrackAssembly's to resolve
  test('judges a region by onTrackAssembly, not by the names', () => {
    expect(
      plan({
        sources: () =>
          sources({
            trackAssemblyNames: ['hg38'],
            onTrackAssembly: name => name === 'test',
          }),
      }),
    ).toMatchObject({ kind: 'fetch' })
  })

  test('reports the region and track assemblies when neither matches', () => {
    expect(
      plan({
        sources: () => sources({ trackAssemblyNames: ['hg38', 'hg19'] }),
      }),
    ).toEqual({
      kind: 'assemblyMismatch',
      regionAssemblyName: 'test',
      trackAssemblyNames: ['hg38', 'hg19'],
    })
  })

  // a two-genome circle shows a single-genome track on its genome's arcs
  test('fetches only the regions of the track assemblies when some match', () => {
    const result = plan({
      sources: () =>
        sources({
          visibleRegionsPx: [
            { ...visible(0, 0, 100), assemblyName: 'mm10' },
            { ...visible(1, 0, 100), assemblyName: 'test' },
          ],
          trackAssemblyNames: ['test'],
        }),
    })
    expect(result.kind).toBe('fetch')
    expect(
      result.kind === 'fetch'
        ? result.needed.map(n => n.displayedRegionIndex)
        : [],
    ).toEqual([1])
  })

  test('the message names both sides', () => {
    expect(
      regionAssemblyMismatchMessage({
        regionAssemblyName: 'mm10',
        trackAssemblyNames: ['hg38', 'hg19'],
      }),
    ).toBe('region assembly (mm10) does not match track assemblies (hg38,hg19)')
  })
})

// The coverage predicate on its own — also what `viewportWithinLoadedData`
// answers per block for the loading overlay.
describe('isBlockCovered', () => {
  test('false with nothing loaded', () => {
    expect(isBlockCovered(undefined, visible(0, 0, 100))).toBe(false)
  })

  test('true when the viewport sits inside loaded data', () => {
    expect(isBlockCovered(region(0, 5000), visible(0, 1000, 2000))).toBe(true)
  })

  test('true on an exact match', () => {
    expect(isBlockCovered(region(0, 5000), visible(0, 0, 5000))).toBe(true)
  })

  test('false after a zoom-out past the loaded region', () => {
    expect(isBlockCovered(region(2000, 8000), visible(0, 0, 10000))).toBe(false)
  })

  test('false on a different refName at the same coordinates', () => {
    expect(isBlockCovered(region(0, 5000), visible(0, 0, 5000, 'chr2'))).toBe(
      false,
    )
  })
})

// One mapping for what used to be seven `noteFetchAutorunRun(...)` calls down
// the autorun body. The distinction that matters is `deferred` vs the rest: a
// deferred run leaves the reload bump outstanding, so the run after the
// in-flight fetch ends is the one judged; every other outcome consumes it.
describe('retryOutcomeForPlan', () => {
  const idle = (reason: RegionFetchIdleReason) =>
    retryOutcomeForPlan({ kind: 'idle', reason })

  test.each([
    ['blocked', 'gated'],
    ['measured', 'gated'],
    ['minimized', 'gated'],
  ] as const)('a %s run answers the retry visibly', (reason, expected) => {
    expect(idle(reason)).toBe(expected)
  })

  test('an in-flight run defers rather than consuming the bump', () => {
    expect(idle('inFlight')).toBe('deferred')
  })

  test('a fully covered run is the dead-button case', () => {
    expect(idle('covered')).toBe('declined')
  })

  test('a new assembly-mismatch error is an answer, and a visible one', () => {
    expect(
      retryOutcomeForPlan({
        kind: 'assemblyMismatch',
        regionAssemblyName: 'mm10',
        trackAssemblyNames: ['hg38'],
      }),
    ).toBe('gated')
  })

  // Reaching `fetchNeeded` is not reaching `fetchRegions` — an override can
  // decline inside it — so the plan alone cannot answer and the installer
  // consults the funnel flag. The parameter type is what says so.
  test('a fetch plan is not a thing this can be asked about', () => {
    const fetchPlan: RegionFetchPlan = {
      kind: 'fetch',
      needed: [buffered(visible(0, 0, 1))],
    }
    // @ts-expect-error a fetch plan is excluded from the parameter type
    expect(() => retryOutcomeForPlan(fetchPlan)).toBeDefined()
  })
})

// While the banner is up, the ordinary fetch is the only thing that re-measures
// — there is no measurement-only path — so `covered` must not answer for it.
// Holding data for a span says nothing about whether the gate would still refuse
// that span, and while the banner is up the display is painting none of that
// data anyway. Zooming back into a region the display had already loaded is
// exactly where the two meet, and there the banner outlived every zoom that
// would have released it.
describe('a blocked gate outranks coverage', () => {
  const blocked = {
    gateBlocked: true,
    sources: () =>
      sources({
        loadedRegion: () => region(0, 100000),
        isCacheValid: () => true,
      }),
  }

  it('fetches a covered block so the gate can re-measure', () => {
    expect(planRegionFetch(inputs(blocked)).kind).toBe('fetch')
  })

  it('still declines once that viewport has been measured', () => {
    expect(
      planRegionFetch(inputs({ ...blocked, gateSkipsMeasuredViewport: true })),
    ).toEqual({ kind: 'idle', reason: 'measured' })
  })

  it('is not what decides an unblocked covered block', () => {
    expect(planRegionFetch(inputs({ ...blocked, gateBlocked: false }))).toEqual(
      { kind: 'idle', reason: 'covered' },
    )
  })
})

// The property both halves of the freeze violated, stated once over the whole
// input space rather than as the two scenarios that happened to be reported.
//
// **If the display owes the viewport something, the plan must ask for it.** The
// only reasons it may decline are the ones that describe a state that will
// change on its own: a terminal flag the viewport clears, a fetch already in
// flight, a minimized track, or a gate that has already measured this very
// viewport. `covered` is not one of those — it is a claim that nothing is owed,
// and it was being made off `loadedRegions` alone, which used to be written from
// the fetch REQUEST. A region the worker refused was then "covered" by data
// nobody received, permanently.
describe('the plan asks for anything the viewport is owed', () => {
  const axes = {
    error: [undefined, new Error('x')],
    fetchCanceled: [false, true],
    gateSkipsMeasuredViewport: [false, true],
    gateBlocked: [false, true],
    loading: [false, true],
    minimizedTrack: [false, true],
    // "does loaded data cover the one visible block", and "is the display's own
    // content rule still satisfied" — the two terms `covered` is built from
    covered: [false, true],
    cacheValid: [false, true],
  }

  const cases = Object.entries(axes).reduce<Record<string, unknown>[]>(
    (acc, [key, values]) =>
      acc.flatMap(row => values.map(value => ({ ...row, [key]: value }))),
    [{}],
  )

  it.each(cases)('%o', c => {
    const owed = !(c.covered && c.cacheValid) || c.gateBlocked
    const mayDecline =
      c.error !== undefined ||
      c.fetchCanceled ||
      c.gateSkipsMeasuredViewport ||
      c.loading ||
      c.minimizedTrack
    const plan = planRegionFetch(
      inputs({
        error: c.error,
        fetchCanceled: c.fetchCanceled as boolean,
        gateSkipsMeasuredViewport: c.gateSkipsMeasuredViewport as boolean,
        gateBlocked: c.gateBlocked as boolean,
        isLoading: () => c.loading as boolean,
        minimized: () => c.minimizedTrack as boolean,
        sources: () =>
          sources({
            loadedRegion: () => (c.covered ? region(0, 100000) : undefined),
            isCacheValid: () => c.cacheValid as boolean,
          }),
      }),
    )
    if (owed && !mayDecline) {
      expect(plan.kind).toBe('fetch')
    }
    // and the converse for the one reason that is a claim rather than a state:
    // nothing may report `covered` while something is owed
    if (owed) {
      expect(plan).not.toEqual({ kind: 'idle', reason: 'covered' })
    }
  })
})
