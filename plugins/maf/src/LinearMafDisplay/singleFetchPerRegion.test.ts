import { setConf } from '@jbrowse/core/configuration'
import { waitFor } from '@testing-library/react'

import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { emptyMafCoverage } from './components/coverage.fixture.ts'
import { createMafTestEnvironment } from './testEnv.ts'

import type { MafAlignedRow } from '../LinearMafRenderer/mafRenderingBackendTypes.ts'
import type { MafRow } from '../types.ts'

// A LinearMafGetAlignmentData result with no blocks; `samples` is what each test
// varies, since that (not the block content) is what drives the cache key here.
// `samplesCanonical` false makes it a sample-discovery result, which the display
// unions rather than replaces.
function makeMafResult(
  samples: MafRow[],
  samplesCanonical = true,
  // Sample ids to emit one aligned row for, in the worker's own order. Left
  // empty except where a test is about placement — the worker names rows and
  // never positions them, so the client's order is the only thing that decides
  // where they land.
  rowSampleIds: string[] = [],
) {
  return {
    samples,
    treeNewick: undefined,
    samplesCanonical,
    regionData: testWireRegionData(
      rowSampleIds.length
        ? [
            {
              startBp: 0,
              refSeq: 'ACGT',
              rows: rowSampleIds.map(sampleId => ({
                sampleId,
                seq: 'ACGT',
                srcRefName: sampleId,
              })),
            },
          ]
        : [],
      { coverage: emptyMafCoverage() },
    ),
  }
}

const HG38_MM10 = [
  { name: 'hg38', label: 'hg38' },
  { name: 'mm10', label: 'mm10' },
]

// Run the fetch autorun to quiescence: each pass advances past the 600 ms
// FetchVisibleRegions debounce and drains the RPC promises, so any refetch
// SettingsInvalidate schedules gets a chance to run and be counted.
async function settle(
  display: { loadedRegions: { size: number } },
  nRegions = 1,
) {
  for (let i = 0; i < 6; i++) {
    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(nRegions)
    })
  }
}

// Every placed row in the loaded regions as [sample, rowIndex], sorted by
// sample so a test states the placement rather than the worker's emit order.
function placedRows(display: {
  rpcDataMap: ReadonlyMap<number, { blocks: { rows: MafAlignedRow[] }[] }>
}) {
  return [...display.rpcDataMap.values()]
    .flatMap(d => d.blocks.flatMap(b => b.rows))
    .map(r => [r.srcRefName, r.rowIndex])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
}

function alignmentCalls(mockRpcCall: jest.Mock) {
  return mockRpcCall.mock.calls.filter(
    c => c[1] === 'LinearMafGetAlignmentData',
  )
}

function keeping(kept: string[]) {
  return { kept, hidden: [], filter: [] }
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('LinearMafDisplay alignment fetch count', () => {
  // Regression: `rpcProps()` used to return `orderedSampleIds`, which is derived
  // from the fetch result — undefined before the first one, defined after. That
  // flipped the settings key the moment the samples landed, so
  // SettingsInvalidate discarded the region that had just arrived and the whole
  // (heaviest-in-the-plugin) payload was downloaded a second time on every single
  // track load.
  it('fetches a region once when the sample set is stable', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(makeMafResult(HG38_MM10)),
    )
    const { display } = createDisplay()
    await settle(display)

    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)
    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'hg38',
      'mm10',
    ])
  })

  // A grown sample set is a re-place, not a refetch: the worker names the rows
  // it discovers, so the placement autorun re-places the rows already in hand
  // against the widened order.
  it('re-places, without refetching, when the sample set grows', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
    })
    mockRpcCall.mockImplementation((_id, method) =>
      Promise.resolve(
        method === 'LinearMafGetAlignmentData'
          ? makeMafResult(HG38_MM10, true, ['hg38', 'mm10'])
          : makeMafResult([]),
      ),
    )
    const { display } = createDisplay()
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)

    // rn6 sorts ahead of the other two in the new canonical set, so every
    // already-fetched row has to move for the re-placement to be right.
    mockRpcCall.mockImplementation((_id, method) =>
      Promise.resolve(
        method === 'LinearMafGetAlignmentData'
          ? makeMafResult([{ name: 'rn6', label: 'rn6' }, ...HG38_MM10], true, [
              'hg38',
              'mm10',
            ])
          : makeMafResult([]),
      ),
    )
    display.reload()
    await settle(display)

    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'rn6',
      'hg38',
      'mm10',
    ])
    expect(placedRows(display)).toEqual([
      ['hg38', 1],
      ['mm10', 2],
    ])
    // the reload's fetch and nothing more: no invalidation round behind it
    expect(alignmentCalls(mockRpcCall)).toHaveLength(2)
  })

  // Regression: a sample-discovery track's regions can align different genomes.
  // One region's set used to stand for the whole batch, so rn6, discovered only
  // in the second region, had no row to be placed at and rendered nothing. The
  // union covers both regions, and being additive it settles on the first pass.
  it('unions genomes discovered in different regions', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
    })
    mockRpcCall.mockImplementation((_id, method, args) =>
      Promise.resolve(
        method === 'LinearMafGetAlignmentData'
          ? makeMafResult(
              args.regions[0].start === 0
                ? HG38_MM10
                : [
                    { name: 'hg38', label: 'hg38' },
                    { name: 'rn6', label: 'rn6' },
                  ],
              false,
            )
          : makeMafResult([], false),
      ),
    )
    // both narrow enough to sit in the 800px viewport at the default bpPerPx, so
    // one batch buffers the pair
    const { display } = createDisplay({
      regions: [
        { assemblyName: 'volvox', start: 0, end: 400, refName: 'ctgA' },
        { assemblyName: 'volvox', start: 1000, end: 1400, refName: 'ctgA' },
      ],
    })
    await settle(display, 2)

    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'hg38',
      'mm10',
      'rn6',
    ])
    expect(alignmentCalls(mockRpcCall)).toHaveLength(2)
  })

  it('drops the species of the file before an adapter edit, and unions within a file', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
    })
    const discover = (...names: string[]) => {
      mockRpcCall.mockImplementation(() =>
        Promise.resolve(
          makeMafResult(
            names.map(name => ({ name, label: name })),
            false,
          ),
        ),
      )
    }
    const { display } = createDisplay()
    const rows = () => display.drawnRows.map((s: { name: string }) => s.name)
    discover('hg38', 'mm10')
    await settle(display)
    discover('hg38', 'rn6')
    display.reload()
    await settle(display)
    expect(rows()).toEqual(['hg38', 'mm10', 'rn6'])

    discover('hg38', 'galGal6')
    display.parentTrack.configuration.adapter.setSlot('framesAdapter', {
      type: 'BigBedAdapter',
    })
    await settle(display)
    expect(rows()).toEqual(['hg38', 'galGal6'])
  })

  it('takes no species from a summary reply read before an adapter edit', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      summaryAdapter: { type: 'BigBedAdapter' },
    })
    const replies: ((names: string[]) => void)[] = []
    mockRpcCall.mockImplementation(
      () =>
        new Promise(resolve => {
          replies.push(names => {
            resolve({
              samples: names.map(name => ({ name, label: name })),
              treeNewick: undefined,
              samplesCanonical: false,
              records: [],
            })
          })
        }),
    )
    const { display, view } = createDisplay()
    view.zoomTo(100)
    await jest.advanceTimersByTimeAsync(1000)
    expect(display.coarseTierActive).toBe(true)
    const issued = replies.length
    expect(issued).toBeGreaterThan(0)

    display.parentTrack.configuration.adapter.setSlot('framesAdapter', {
      type: 'BigBedAdapter',
    })
    for (const reply of replies) {
      reply(['hg38', 'OLD'])
    }
    await jest.advanceTimersByTimeAsync(10)
    expect(replies).toHaveLength(issued)
    expect(display.coarseTierRead).toBeDefined()

    await jest.advanceTimersByTimeAsync(1000)
    for (const reply of replies.slice(issued)) {
      reply(['hg38', 'NEW'])
    }
    await jest.advanceTimersByTimeAsync(1000)
    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'hg38',
      'NEW',
    ])
  })

  // The focus, `rows.kept`, is a fetch argument, but as a SET: the worker turns it into
  // `new Set(...)` and places nothing by it, so order is unobservable to the
  // fetch. The cache key is a JSON string though, so an unsorted array put the
  // order back in — re-picking the same clade after a re-cluster hands
  // `setRowFocus` the same names in the tree's new leaf order and
  // refetched every loaded region for identical data. reference/FETCH_KEYS.md, "Row
  // order is not a fetch input".
  it('keys the subtree filter on the set, not the order it was picked in', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(makeMafResult(HG38_MM10)),
    )
    const { display } = createDisplay()
    await settle(display)

    display.setRowFocus(['mm10', 'hg38'])
    await settle(display)
    const afterFirstPick = alignmentCalls(mockRpcCall).length

    // same clade, opposite leaf order — a re-place at most, never a refetch
    display.setRowFocus(['hg38', 'mm10'])
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(afterFirstPick)

    // ...and the payload itself carries the sorted set, so the bytes sent and
    // the key they are cached under are the one expression
    const last = alignmentCalls(mockRpcCall).at(-1)
    expect(last?.[2].rowNarrowing).toEqual(keeping(['hg38', 'mm10']))

    // a genuine membership change still invalidates
    display.setRowFocus(['hg38'])
    await settle(display)
    expect(alignmentCalls(mockRpcCall).length).toBeGreaterThan(afterFirstPick)
  })
})

describe('LinearMafDisplay row placement', () => {
  // A session that ARRIVES with a row arrangement (share link, screenshot spec)
  // has a `rows.sort` before it has any data, and labels its rows from it. The
  // fetch that DISCOVERS the row set cannot state that set, so it used to send
  // canonical order and the client drew every row under another row's name.
  // Nothing about order is sent now: rows come back named, and the client
  // places them against the list it draws.
  it('sends no row order, whatever the arrangement', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
      displayConfig: { rows: { sort: ['mm10', 'hg38'] } },
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(makeMafResult(HG38_MM10)),
    )
    const { display } = createDisplay()
    await settle(display)

    const calls = alignmentCalls(mockRpcCall)
    expect(calls).toHaveLength(1)
    expect(calls[0]![2]).not.toHaveProperty('orderedSampleIds')
    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'mm10',
      'hg38',
    ])
  })

  // The payoff for taking row order out of the RPC: a reorder is a re-place of
  // data already in hand. Under positional identity this refetched the heaviest
  // payload in the plugin, because `layoutOrder` had to be part of the cache
  // key for the worker to renumber the rows.
  it('re-places cached rows on a reorder, without refetching', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
    })
    mockRpcCall.mockImplementation((_id, method) =>
      Promise.resolve(
        method === 'LinearMafGetAlignmentData'
          ? makeMafResult(HG38_MM10, true, ['hg38', 'mm10'])
          : makeMafResult([]),
      ),
    )
    const { display } = createDisplay()
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)
    expect(placedRows(display)).toEqual([
      ['hg38', 0],
      ['mm10', 1],
    ])

    display.setRowOrder([{ name: 'mm10' }, { name: 'hg38' }])
    await settle(display)

    expect(placedRows(display)).toEqual([
      ['hg38', 1],
      ['mm10', 0],
    ])
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)
  })

  // The bug this all comes from: a session ARRIVES with a saved order naming a
  // genome this region has no alignment for. The reply's rows used to be
  // numbered against a list the display did not draw, so every row below the
  // missing one drew under another row's name.
  it('places correctly when the order names a genome the reply lacks', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
      displayConfig: { rows: { sort: ['mm10', 'rn6', 'hg38'] } },
    })
    mockRpcCall.mockImplementation((_id, method) =>
      Promise.resolve(
        method === 'LinearMafGetAlignmentData'
          ? makeMafResult(HG38_MM10, true, ['hg38', 'mm10'])
          : makeMafResult([]),
      ),
    )
    const { display } = createDisplay()
    await settle(display)

    // rn6 is in the order but not in the sample set, so it is not a drawn row;
    // the two that are drawn keep their ordered positions rather than sliding up
    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'mm10',
      'hg38',
    ])
    expect(placedRows(display)).toEqual([
      ['hg38', 1],
      ['mm10', 0],
    ])
  })

  // The focus still travels, as a row *set* read off the config alone: the
  // worker ships only those genomes and scopes coverage to them.
  it('sends the focus as a set', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
      displayConfig: { rows: { sort: ['mm10', 'hg38'], kept: ['hg38'] } },
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(makeMafResult(HG38_MM10)),
    )
    const { display } = createDisplay()
    await settle(display)

    const [first] = alignmentCalls(mockRpcCall)
    expect(first![2].rowNarrowing).toEqual(keeping(['hg38']))
    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'hg38',
    ])
  })

  // A focus naming no sample the adapter reports keeps its key, since the key
  // reads no fetch result, and the display draws no row, as the worker ships
  // none. One fetch, and no key flip when the samples land.
  it('keys a focus naming no current row without refetching', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
      displayConfig: { rows: { kept: ['rn6'] } },
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(makeMafResult(HG38_MM10)),
    )
    const { display } = createDisplay()
    await settle(display)

    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)
    expect(alignmentCalls(mockRpcCall)[0]![2].rowNarrowing).toEqual(
      keeping(['rn6']),
    )
    expect(display.drawnRows).toEqual([])
  })

  // The worker resolves the filter against the species' attributes, which the
  // display learns only from the reply, so a list resolved here would refetch.
  it('sends rows.filter and rows.hidden as written, in one fetch', async () => {
    const filter = [{ field: 'clade', equal: 'Primates' }]
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
      displayConfig: { rows: { filter, hidden: ['panTro4', 'gorGor6'] } },
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(
        makeMafResult(
          ['hg38', 'panTro4', 'gorGor6', 'mm10'].map(name => ({
            name,
            label: name,
            clade: name === 'mm10' ? 'Glires' : 'Primates',
          })),
        ),
      ),
    )
    const { display } = createDisplay()
    await settle(display)

    const calls = alignmentCalls(mockRpcCall)
    expect(calls).toHaveLength(1)
    expect(calls[0]![2].rowNarrowing).toEqual({
      kept: [],
      hidden: ['gorGor6', 'panTro4'],
      filter,
    })
    expect(display.drawnRows.map((s: { name: string }) => s.name)).toEqual([
      'hg38',
    ])

    display.setRowFilter([...filter, { field: 'diet' }])
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)

    display.setRowHidden([])
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(2)
  })

  it('refetches nothing for a row color, an annotation column or a subtitle', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(
        makeMafResult([
          { name: 'hg38', label: 'hg38', clade: 'Primates', diet: 'omnivore' },
          { name: 'mm10', label: 'mm10', clade: 'Glires', diet: 'omnivore' },
        ]),
      ),
    )
    const { display } = createDisplay()
    await settle(display)

    display.setRowColorChoice('clade')
    setConf(display, ['rows', 'annotations'], ['diet'])
    setConf(display, ['rows', 'subtitle'], 'clade')
    await settle(display)
    expect(display.rowColumnLabels).toEqual(['Clade', 'Diet'])
    expect(display.rowSubtitles.get('mm10')).toBe('Glires')
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)
  })

  // The frames ride the alignment fetch whenever a frames adapter is
  // configured, so turning a frames reader on or off refetches nothing.
  it('keeps the alignment across the frame readers', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
      framesAdapter: { type: 'BigBedAdapter' },
    })
    mockRpcCall.mockImplementation((_id, method) =>
      Promise.resolve(
        method === 'LinearMafGetFramesData'
          ? { records: [] }
          : makeMafResult(HG38_MM10),
      ),
    )
    const { display } = createDisplay()
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)

    display.setShowFrames(true)
    display.setBasesField('codon')
    await settle(display)
    display.setBasesField(undefined)
    display.setShowFrames(false)
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)
  })

  it('keeps the alignment across a conservation domain edit', async () => {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 50_000,
      viewRegionEnd: 10_000,
      displayConfig: { conservation: { show: true } },
    })
    mockRpcCall.mockImplementation(() =>
      Promise.resolve(makeMafResult(HG38_MM10)),
    )
    const { display } = createDisplay()
    await settle(display)
    setConf(
      display,
      ['conservation', 'encoding', 'y', 'scale', 'domainMin'],
      0.9,
    )
    await settle(display)
    expect(alignmentCalls(mockRpcCall)).toHaveLength(1)
  })
})

describe('a refused frames read is asked again once zooming in could fit it', () => {
  const TOO_LARGE = 'CDS frames: too much frame data here, zoom in'

  function framesDisplay(
    frames: () => Promise<unknown>,
    summaryAdapter?: unknown,
  ) {
    const { createDisplay, mockRpcCall } = createMafTestEnvironment({
      assemblyEnd: 400_000,
      framesAdapter: { type: 'BigBedAdapter' },
      summaryAdapter,
    })
    mockRpcCall.mockImplementation((_id, method) =>
      method === 'LinearMafGetFramesData'
        ? frames()
        : Promise.resolve(
            method === 'LinearMafGetSummaryData'
              ? { ...makeMafResult(HG38_MM10), records: [] }
              : makeMafResult(HG38_MM10),
          ),
    )
    const { display, view } = createDisplay()
    display.setShowFrames(true)
    const frameReads = () =>
      mockRpcCall.mock.calls.filter(c => c[1] === 'LinearMafGetFramesData')
        .length
    const zoomAndSettle = async (bpPerPx: number) => {
      view.zoomTo(bpPerPx)
      for (let i = 0; i < 6; i++) {
        await jest.advanceTimersByTimeAsync(700)
      }
    }
    return { display, view, mockRpcCall, frameReads, zoomAndSettle }
  }
  const refuse = () => Promise.resolve({ regionTooLarge: true })

  it('per halving of the zoom while it stays refused, and never in a loop', async () => {
    const { display, frameReads, zoomAndSettle } = framesDisplay(refuse)
    await zoomAndSettle(400)
    expect(frameReads()).toBe(1)
    expect(display.liveNotices).toEqual([TOO_LARGE])

    await zoomAndSettle(250)
    expect(frameReads()).toBe(1)
    await zoomAndSettle(200)
    expect(frameReads()).toBe(2)
    await zoomAndSettle(150)
    expect(frameReads()).toBe(2)
    await zoomAndSettle(0.1)
    expect(frameReads()).toBe(3)
    expect(display.liveNotices).toEqual([TOO_LARGE])
  })

  it('and drops the notice once the read fits', async () => {
    const frames = jest.fn(refuse)
    const { display, frameReads, zoomAndSettle } = framesDisplay(frames)
    await zoomAndSettle(400)
    frames.mockResolvedValue({ records: [] } as never)
    await zoomAndSettle(0.1)
    expect(frameReads()).toBe(2)
    expect(display.framesDataMap.has(0)).toBe(true)
    expect(display.liveNotices).toEqual([])
    expect(display.dataCurrent).toBe(true)
  })

  it('on the summary tier too', async () => {
    const { display, frameReads, zoomAndSettle } = framesDisplay(refuse, {
      type: 'BigBedAdapter',
    })
    await zoomAndSettle(400)
    expect(display.coarseTierActive).toBe(true)
    expect(frameReads()).toBe(1)
    await zoomAndSettle(100)
    expect(display.coarseTierActive).toBe(true)
    expect(frameReads()).toBe(2)
  })

  describe('through a slow read', () => {
    const slowly =
      (answer: () => Promise<unknown> = refuse) =>
      () =>
        new Promise(resolve => {
          setTimeout(resolve, 3000)
        }).then(answer)

    it.each([
      ['summary', { type: 'BigBedAdapter' }],
      ['detail', undefined],
    ])(
      'on the %s tier, once however often the view pans',
      async (_tier, summaryAdapter) => {
        const { view, frameReads, zoomAndSettle } = framesDisplay(
          slowly(),
          summaryAdapter,
        )
        await zoomAndSettle(400)
        expect(frameReads()).toBe(1)
        view.zoomTo(190)
        for (let i = 0; i < 10; i++) {
          view.horizontalScroll(5)
          await jest.advanceTimersByTimeAsync(500)
        }
        await jest.advanceTimersByTimeAsync(5000)
        expect(frameReads()).toBe(2)
      },
    )

    it('and again for a zoom made during it', async () => {
      const { frameReads, view, zoomAndSettle } = framesDisplay(slowly(), {
        type: 'BigBedAdapter',
      })
      await zoomAndSettle(400)
      view.zoomTo(190)
      await jest.advanceTimersByTimeAsync(1500)
      expect(frameReads()).toBe(2)
      await zoomAndSettle(60)
      expect(frameReads()).toBe(3)
    })

    it('and not in a loop once the summary read fails', async () => {
      const { display, view, mockRpcCall, frameReads, zoomAndSettle } =
        framesDisplay(slowly(), { type: 'BigBedAdapter' })
      await zoomAndSettle(400)
      mockRpcCall.mockImplementation(() => Promise.reject(new Error('gone')))
      const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
      view.zoomTo(190)
      await jest.advanceTimersByTimeAsync(10_000)
      expect(display.error).toBeDefined()
      expect(frameReads()).toBe(2)
      logged.mockRestore()
    })
  })

  it('only while something draws frames', async () => {
    const { display, frameReads, zoomAndSettle } = framesDisplay(refuse)
    await zoomAndSettle(400)
    display.setShowFrames(false)
    await zoomAndSettle(0.1)
    expect(frameReads()).toBe(1)
    display.setBasesField('codon')
    await zoomAndSettle(0.1)
    expect(frameReads()).toBe(2)
  })

  it('but a failed read is not', async () => {
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { frameReads, zoomAndSettle } = framesDisplay(() =>
      Promise.reject(new Error('HTTP 404')),
    )
    await zoomAndSettle(400)
    await zoomAndSettle(0.1)
    expect(frameReads()).toBe(1)
    logged.mockRestore()
  })
})
