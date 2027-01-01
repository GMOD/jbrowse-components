import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature, isObject } from '@jbrowse/core/util'
import { reaction, when } from 'mobx'

import { laneFetchAwaits } from './laneFetch.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { RpcCall } from './testEnv.ts'
import type { installFetch as InstallFetch } from '@jbrowse/core/util/installFetch'

const mockRuns = new Map<string, number>()
jest.mock('@jbrowse/core/util/installFetch', () => {
  const actual = jest.requireActual<{ installFetch: typeof InstallFetch }>(
    '@jbrowse/core/util/installFetch',
  )
  return {
    ...actual,
    installFetch: (...[self, opts]: Parameters<typeof InstallFetch>) => {
      actual.installFetch(self, {
        ...opts,
        run: (args, ctx) => {
          mockRuns.set(opts.name, (mockRuns.get(opts.name) ?? 0) + 1)
          return opts.run(args, ctx)
        },
      })
    },
  }
})

const geneRuns = () =>
  (mockRuns.get('MultiWayAnchorGenes') ?? 0) +
  (mockRuns.get('MultiWayLaneGenes') ?? 0)
const mateGeneRuns = () => mockRuns.get('MultiWayLaneGenes') ?? 0

const MATE = 'volvox_random'

const orthologs = [0, 1, 2, 3].map(
  i =>
    new SimpleFeature({
      uniqueId: `g${i}`,
      name: `g${i}`,
      refName: 'ctgA',
      start: 50 + 100 * i,
      end: 110 + 100 * i,
      strand: 1,
      mate: {
        assemblyName: MATE,
        refName: 'ctgA',
        start: 1600 + 100 * i,
        end: 1660 + 100 * i,
      },
    }),
)

function gcLayer(name: string) {
  return {
    name,
    fromSequence: { type: 'TestSequenceScoreAdapter' },
    tracks: [],
    marks: [{ mark: 'bar', encoding: { y: 'score' } }],
  }
}

async function templateDisplay(rpc: RpcCall) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', MATE],
    rpc,
  })
  setConf(display, 'laneTracks', [gcLayer('GC')])
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(orthologs)
  await when(() => display.rowFrames.get(MATE) !== undefined, {
    timeout: 5000,
  })
  return display
}

const pastDebounce = () => new Promise(r => setTimeout(r, 800))

async function until(done: () => boolean) {
  const deadline = Date.now() + 5000
  while (!done() && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 10))
  }
  expect(done()).toBe(true)
}

async function stalledDisplay() {
  const signals: AbortSignal[] = []
  const pending: (() => void)[] = []
  const display = await templateDisplay(async (name, { signal }) => {
    if (name === 'CoreGetEncodedLayers') {
      if (signal instanceof AbortSignal) {
        signals.push(signal)
      }
      await new Promise<void>(resolve => {
        pending.push(resolve)
      })
      return { layers: [] }
    }
    return orthologs
  })
  await pastDebounce()
  const live = signals.filter(signal => !signal.aborted)
  expect(live).toHaveLength(display.laneTracksFetchSpecs.length)
  return { display, signals, live, pending }
}

test('a lane fetch in flight survives its specs being rebuilt unchanged, and lands', async () => {
  const { display, signals, live, pending } = await stalledDisplay()
  const issued = signals.length
  const keys = display.laneTracksFetchSpecs.map(spec => spec.key)
  let rebuilt = 0
  const stop = reaction(
    () => display.laneTracksFetchSpecs,
    () => {
      rebuilt += 1
    },
  )
  display.lgv.zoomTo(display.lgv.bpPerPx * 0.99)
  stop()
  expect(rebuilt).toBe(1)
  expect(display.laneTracksFetchSpecs.map(spec => spec.key)).toEqual(keys)
  await pastDebounce()
  expect(signals).toHaveLength(issued)
  expect(live.some(signal => signal.aborted)).toBe(false)
  for (const resolve of pending) {
    resolve()
  }
  await when(() => display.laneTrackData.held.size === keys.length, {
    timeout: 5000,
  })
})

test('a lane fetch in flight is superseded once a lane asks for something else', async () => {
  const { display, signals, live } = await stalledDisplay()
  const issued = signals.length
  const keys = display.laneTracksFetchSpecs.map(spec => spec.key)
  display.lgv.zoomTo(display.lgv.bpPerPx / 4)
  expect(display.laneTracksFetchSpecs.map(spec => spec.key)).not.toEqual(keys)
  await until(() => signals.length > issued)
  expect(live.every(signal => signal.aborted)).toBe(true)
})

test('a lane fetch in flight survives a lane leaving the list, and lands without it', async () => {
  const { display, signals, live, pending } = await stalledDisplay()
  const issued = signals.length
  const asked = display.laneTracksFetchSpecs.length
  display.hideLane(MATE)
  const kept = display.laneTracksFetchSpecs.map(spec => spec.lane)
  expect(kept.length).toBeGreaterThan(0)
  expect(kept.length).toBeLessThan(asked)
  await pastDebounce()
  expect(signals).toHaveLength(issued)
  expect(live.some(signal => signal.aborted)).toBe(false)
  for (const resolve of pending) {
    resolve()
  }
  await when(() => display.laneTrackData.landed, { timeout: 5000 })
  expect([...display.laneTrackData.held.keys()].sort()).toEqual(kept.sort())
})

test('an anchor-only gene run landing after the mate lanes are placed leaves them awaited', async () => {
  const anchorGenes: (() => void)[] = []
  const mateGenes: (() => void)[] = []
  let releaseRecords = () => {}
  const records = new Promise<void>(resolve => {
    releaseRecords = resolve
  })
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', MATE],
    geneTracks: [
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
      { trackId: 'random_genes', assemblyNames: [MATE] },
    ],
    rpc: async (name, args) => {
      const asked = JSON.stringify(args.regions)
      if (name === 'MultiWayGetFeatures') {
        await records
        return orthologs
      }
      if (name === 'MultiWayGetLaneGenes') {
        await new Promise<void>(resolve => {
          ;(asked.includes(`"${MATE}"`) ? mateGenes : anchorGenes).push(resolve)
        })
      }
      return []
    },
  })
  await until(() => anchorGenes.length > 0)
  releaseRecords()
  await until(() =>
    display.laneGenesFetchSpecs.some(spec => spec.lane === MATE),
  )
  for (const resolve of anchorGenes) {
    resolve()
  }
  await until(() => display.laneGenes.landed)
  expect(display.laneGenes.held.has(MATE)).toBe(false)
  expect(display.awaitingDependentData).toBe(true)

  await until(() => mateGenes.length > 0)
  for (const resolve of mateGenes) {
    resolve()
  }
  await until(() => display.laneGenes.held.has(MATE))
  expect(display.awaitingDependentData).toBe(false)
})

const INS = 'volvox_ins'

const twoLanes = () =>
  [MATE, INS].map(
    mate =>
      new SimpleFeature({
        uniqueId: mate,
        refName: 'ctgA',
        start: 100,
        end: 300,
        strand: 1,
        mate: { assemblyName: mate, refName: 'ctgA', start: 1600, end: 1800 },
      }),
  )

function stalledRibbonsDisplay(withGenes = ['volvox', MATE, INS]) {
  const records = twoLanes()
  const anchorGenes: string[] = []
  const mateGenes: string[] = []
  const ribbonCalls: unknown[] = []
  let ribbons = Promise.withResolvers<void>()
  let recordsFail = false
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', MATE, INS],
    geneTracks: withGenes.map(assemblyName => ({
      trackId: `${assemblyName}_genes`,
      assemblyNames: [assemblyName],
    })),
    rpc: async (name, args) => {
      const asked = JSON.stringify(args.regions)
      if (name === 'MultiWayGetFeatures') {
        if (isObject(args.opts) && args.opts.targetAssemblyName) {
          ribbonCalls.push(args.opts)
          await ribbons.promise
          return []
        }
        if (recordsFail) {
          throw new Error('records failed')
        }
        return records
      }
      if (name === 'MultiWayGetLaneGenes') {
        ;(asked.includes('"volvox"') ? anchorGenes : mateGenes).push(asked)
      }
      return []
    },
  })
  return {
    display,
    anchorGenes,
    mateGenes,
    ribbonCalls,
    releaseRibbons: () => {
      ribbons.resolve()
    },
    stallRibbons: () => {
      ribbons = Promise.withResolvers<void>()
    },
    failRecords: () => {
      recordsFail = true
    },
  }
}

test.each([
  ['each pair in its own call', 'MCScanBlocksAdapter'],
  ['every pair in one call', 'BatchingGraphAdapter'],
])(
  'the gaps two lower lanes’ alignments state are held with their records, %s',
  async (_how, type) => {
    const gapsBeside = new Map([
      ['pair', { after: { own: 1800, mate: 1800, ops: [(12_000 << 4) | 2] } }],
    ])
    const { display } = createDisplayWithSession({
      syntenyAdapter: { type },
      trackAssemblyNames: ['volvox', MATE, INS],
      geneTracks: [],
      rpc: async (name, { opts }) =>
        name !== 'MultiWayGetFeatures'
          ? []
          : isObject(opts) && (opts.targetAssemblyName ?? opts.lanePairs)
            ? { features: [], ops: new Map(), gapsBeside }
            : twoLanes(),
    })
    await until(() => display.laneLinks.held.size > 0)
    expect(
      [...display.laneLinks.held.values()].map(pair => pair.gapsBeside),
    ).toEqual([gapsBeside])
  },
)

test('mate lane genes wait for the lane pair ribbons', async () => {
  const { display, mateGenes, ribbonCalls, releaseRibbons } =
    stalledRibbonsDisplay()
  await until(() => ribbonCalls.length > 0)
  await pastDebounce()
  expect(display.laneLinksFetchSpecs.length).toBeGreaterThan(0)
  expect(mateGenes).toHaveLength(0)

  releaseRibbons()
  await until(
    () => display.laneGenes.held.has(MATE) && display.laneGenes.held.has(INS),
  )
  expect(mateGenes).toHaveLength(2)
})

test('anchor lane genes do not wait for the lane pair ribbons', async () => {
  const {
    display,
    anchorGenes,
    mateGenes,
    ribbonCalls,
    releaseRibbons,
    stallRibbons,
  } = stalledRibbonsDisplay()
  await until(() => ribbonCalls.length > 0)
  releaseRibbons()
  await until(
    () => display.laneGenes.held.has(MATE) && display.laneGenes.held.has(INS),
  )
  const askedAnchor = anchorGenes.length
  const askedMates = mateGenes.length
  const askedRibbons = ribbonCalls.length
  stallRibbons()
  display.lgv.zoomTo(display.lgv.bpPerPx / 2)
  await until(() => ribbonCalls.length > askedRibbons)
  await until(() => anchorGenes.length > askedAnchor)
  await pastDebounce()
  expect(mateGenes).toHaveLength(askedMates)
})

test('mate lane genes follow the lanes when the anchor fetch fails', async () => {
  const { display, mateGenes, ribbonCalls, releaseRibbons, failRecords } =
    stalledRibbonsDisplay()
  await until(() => ribbonCalls.length > 0)
  releaseRibbons()
  await until(
    () => display.laneGenes.held.has(MATE) && display.laneGenes.held.has(INS),
  )
  const askedMates = mateGenes.length
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  failRecords()
  display.lgv.zoomTo(display.lgv.bpPerPx / 2)
  await until(() => display.error !== undefined)
  expect(display.laneLinksFetchSpecs.length).toBeGreaterThan(0)
  await until(() => mateGenes.length === askedMates + 2)
  await until(() =>
    display.laneGenesFetchSpecs.every(
      spec => display.laneGenes.held.get(spec.lane)?.key === spec.key,
    ),
  )
  expect(error).toHaveBeenCalled()
  error.mockRestore()
})

test.each([
  ['the anchor', 'volvox'],
  ['a mate', MATE],
])(
  'held lane genes settle when only %s lane has a gene track',
  async (_side, assemblyName) => {
    const { display } = createDisplayWithSession({
      trackAssemblyNames: ['volvox', MATE],
      geneTracks: [{ trackId: 'genes', assemblyNames: [assemblyName] }],
      rpc: async name => (name === 'MultiWayGetFeatures' ? orthologs : []),
    })
    await until(() => display.laneGenes.held.has(assemblyName))
    await pastDebounce()
    const settled = display.laneGenes
    const ran = geneRuns()
    await pastDebounce()
    await pastDebounce()
    expect(geneRuns()).toBe(ran)
    expect(display.laneGenes).toBe(settled)
  },
)

test('the mate gene run sits out while the anchor lane alone refetches its genes', async () => {
  const anchorGenes: (() => void)[] = []
  let stallGenes = false
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', MATE],
    rpc: async name => {
      if (name === 'MultiWayGetLaneGenes' && stallGenes) {
        await new Promise<void>(resolve => {
          anchorGenes.push(resolve)
        })
      }
      return name === 'MultiWayGetFeatures' ? orthologs : []
    },
  })
  await until(() => display.laneGenes.held.has('volvox'))
  await pastDebounce()
  const ran = mateGeneRuns()
  stallGenes = true
  display.lgv.zoomTo(display.lgv.bpPerPx / 2)
  await until(() => anchorGenes.length > 0)
  await pastDebounce()
  expect(mateGeneRuns()).toBe(ran)
  for (const resolve of anchorGenes) {
    resolve()
  }
})

test('a pan away and straight back keeps the genes held, and asks for them once', async () => {
  const release: (() => void)[] = []
  let asked = 0
  let stallGenes = false
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', MATE],
    rpc: async name => {
      if (name === 'MultiWayGetLaneGenes') {
        asked += 1
        if (stallGenes) {
          await new Promise<void>(resolve => {
            release.push(resolve)
          })
        }
      }
      return name === 'MultiWayGetFeatures' ? orthologs : []
    },
  })
  await until(() => display.laneGenes.held.has('volvox'))
  await pastDebounce()
  const held = display.laneGenes.held.get('volvox')
  const { bpPerPx, offsetPx } = display.lgv
  stallGenes = true
  display.lgv.setNewView(bpPerPx / 2, offsetPx)
  await until(() => release.length > 0)
  const issued = asked
  display.lgv.setNewView(bpPerPx, offsetPx)
  await until(() => display.laneGenesFetchSpecs[0]?.key === held!.key)
  await pastDebounce()
  for (const resolve of release) {
    resolve()
  }
  await pastDebounce()
  expect(display.laneGenes.held.get('volvox')).toBe(held)
  expect(asked).toBe(issued)
})

test('a mate lane scrolled off with its genes kept wakes no gene run', async () => {
  const { display, ribbonCalls, releaseRibbons } = stalledRibbonsDisplay([
    'volvox',
    MATE,
  ])
  display.setDomain([INS, MATE])
  await until(() => ribbonCalls.length > 0)
  releaseRibbons()
  await until(() => display.laneGenes.held.has(MATE))
  display.setHeight(20)
  display.setScrollTop(0)
  expect(display.laneGenesFetchSpecs.map(spec => spec.lane)).not.toContain(MATE)
  await pastDebounce()
  const held = display.laneGenes.held.get(MATE)
  expect(held).toBeDefined()
  const ran = mateGeneRuns()
  const [anchorSpec] = display.laneGenesFetchSpecs
  for (const _ of [1, 2, 3]) {
    display.setLaneGenes(
      new Map([[anchorSpec!.lane, { key: anchorSpec!.key, genes: [] }]]),
      display.laneGenesFetchSpecs,
      display.anchorAssemblyName,
      display.laneGenesWindowSpecs,
    )
    await pastDebounce()
  }
  expect(mateGeneRuns()).toBe(ran)
  expect(display.laneGenes.held.get(MATE)).toBe(held)
})

test('a lane fetch in flight is superseded once a new lane is stale', async () => {
  const { display, signals, live } = await stalledDisplay()
  const issued = signals.length
  const keys = display.laneTracksFetchSpecs.map(spec => spec.key)
  setConf(display, 'laneTracks', [gcLayer('GC'), gcLayer('GC2')])
  const specs = display.laneTracksFetchSpecs
  expect(specs.length).toBeGreaterThan(keys.length)
  expect(keys.every(key => specs.some(spec => spec.key === key))).toBe(true)
  await until(() => signals.length > issued)
  expect(live.every(signal => signal.aborted)).toBe(true)
})

test('a retry re-issues a lane fetch still in flight', async () => {
  let issued = 0
  const display = await templateDisplay(async name => {
    if (name === 'CoreGetEncodedLayers') {
      issued += 1
      await new Promise(() => {})
    }
    return orthologs
  })
  await pastDebounce()
  const before = issued
  display.reload()
  await until(() => issued > before)
})

test('a strip the byte gate refuses drops the bars it held, says why, and answers the run', async () => {
  let refuse = false
  const display = await templateDisplay(async name =>
    name === 'CoreGetEncodedLayers'
      ? refuse
        ? { regionTooLarge: true, bytes: 6_000_000 }
        : { layers: [] }
      : orthologs,
  )
  await when(() => display.laneTrackData.held.size > 0, { timeout: 5000 })
  expect(display.laneStripNotes).toEqual([])
  refuse = true
  setConf(display.configuration.laneTracks[0]!, 'fetchSizeLimit', 1000)
  await when(() => display.laneStripNotes.length > 0, { timeout: 5000 })
  expect(display.laneStripNotes[0]!.text).toMatch(/too much data/)
  expect(display.notices.join(',')).toMatch(
    /laneTracks\.0 .*zoom in, or set forceLoad/,
  )
  expect(
    laneFetchAwaits(
      display.laneTrackData,
      display.laneTracksFetchSpecs,
      display.anchorAssemblyName,
      false,
    ),
  ).toBe(false)
  refuse = false
  setConf(display.configuration.laneTracks[0]!, 'forceLoad', true)
  expect(
    display.laneTracksFetchSpecs.every(spec => spec.byteLimit === undefined),
  ).toBe(true)
  await when(() => display.laneStripNotes.length === 0, { timeout: 5000 })
})

test('pointing the synteny track at another file refetches the ribbons between two mate lanes', async () => {
  const pafOf = (uri: string) => ({ uri, locationType: 'UriLocation' })
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', MATE, INS],
    geneTracks: [],
    syntenyAdapter: {
      type: 'PAFAdapter',
      pafLocation: pafOf('v1.paf'),
      assemblyNames: ['volvox', MATE, INS],
    },
    rpc: async (name, { adapterConfig, opts }) => {
      if (name !== 'MultiWayGetFeatures') {
        return []
      }
      const file = JSON.stringify(adapterConfig).includes('v2.paf')
        ? 'v2'
        : 'v1'
      const record = (
        assemblyName: string,
        mate: string,
        [start, end]: [number, number],
      ) =>
        new SimpleFeature({
          uniqueId: `${file}-${mate}`,
          assemblyName,
          refName: 'ctgA',
          start,
          end,
          strand: 1,
          mate: {
            assemblyName: mate,
            refName: 'ctgA',
            start: 1600,
            end: 1800,
          },
        })
      return isObject(opts) && opts.targetAssemblyName
        ? [record(MATE, INS, [1600, 1800])]
        : [MATE, INS].map(mate => record('volvox', mate, [100, 300]))
    },
  })
  const linkIds = () =>
    [...display.pairLinks.values()].flatMap(({ links }) =>
      links.map(link => link.id()),
    )
  await until(() => linkIds().length > 0)
  expect(linkIds()).toEqual([`v1-${INS}`])
  setConf(
    display.parentTrack.configuration.adapter,
    'pafLocation',
    pafOf('v2.paf'),
  )
  await until(() => linkIds()[0] === `v2-${INS}`)
  expect(display.features.map(f => f.id())).toEqual([`v2-${MATE}`, `v2-${INS}`])
})
