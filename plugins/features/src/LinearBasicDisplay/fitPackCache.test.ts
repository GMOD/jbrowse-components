import v8 from 'node:v8'
import vm from 'node:vm'

import { autorun } from 'mobx'

import {
  makeFeatureData,
  makeFlatbushItem,
  packStackedGenes,
} from '../RenderFeatureDataRPC/testUtils.ts'
import {
  createIncrementalLayout,
  createPackHeightCache,
  createPackHeightProbe,
} from './layout.ts'
import {
  PILE_FIRST,
  PILE_LAST,
  pileAndLoneData,
} from './pileAndLone.fixture.ts'
import { createLoadedDisplay, createTestEnvironment } from './testEnv.ts'
import { WHOLE_REF, packedContentHeight } from './testUtils.ts'

import type { FeatureDataResult } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { FitStage } from './fitLadder.ts'
import type * as Layout from './layout.ts'
import type {
  LayoutInputs,
  LayoutRegionData,
  PackKnobFreeInputs,
  PackKnobs,
} from './layoutInputs.ts'
import type * as PackRef from './packRef.ts'

v8.setFlagsFromString('--expose-gc')
const runGc: () => void = vm.runInNewContext('gc')

// One pass can miss an object a stale stack slot or a background compile still
// holds. A leak outlives every pass.
const isFreed = async (ref: WeakRef<object>) => {
  for (let i = 0; i < 20 && ref.deref(); i++) {
    await new Promise(resolve => setTimeout(resolve, i))
    runGc()
  }
  return ref.deref() === undefined
}

const mockPackCount = { value: 0 }
const mockPrepCount = { value: 0 }
// A display built while this is set holds caches that never hand a pack
// back: the answer the cached solve must reproduce.
const mockUncached = { value: false }

jest.mock('./packRef.ts', () => {
  const actual = jest.requireActual<typeof PackRef>('./packRef.ts')
  return {
    ...actual,
    packGroups: (...args: Parameters<typeof actual.packGroups>) => {
      mockPackCount.value++
      return actual.packGroups(...args)
    },
    prepareRunPack: (...args: Parameters<typeof actual.prepareRunPack>) => {
      mockPrepCount.value++
      return actual.prepareRunPack(...args)
    },
  }
})

jest.mock('./layout.ts', () => {
  const actual = jest.requireActual<typeof Layout>('./layout.ts')
  return {
    ...actual,
    createPackHeightCache: () =>
      mockUncached.value
        ? Object.assign(
            (
              rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
              inputs: PackKnobFreeInputs,
            ) => ({ rpcDataMap, inputs, packs: new Map() }),
            { clear: () => {}, prune: () => {} },
          )
        : actual.createPackHeightCache(),
  }
})

const ctgA = {
  assemblyName: 'volvox',
  refName: 'ctgA',
  start: 0,
  end: 10_000,
}

function labelled(
  starts: number[],
  length: number,
  heightAt: (i: number) => number,
) {
  const features = starts.map((startBp, i) => ({
    featureId: `f${i}`,
    startBp,
    endBp: startBp + length,
    height: heightAt(i),
  }))
  return makeFeatureData({
    flatbushItems: features.map(f =>
      makeFlatbushItem({
        featureId: f.featureId,
        type: 'feature',
        startBp: f.startBp,
        endBp: f.endBp,
        bottomPx: f.height,
        featureHeightPx: f.height,
      }),
    ),
    rectPositions: new Uint32Array(features.flatMap(f => [f.startBp, f.endBp])),
    rectYs: new Float32Array(features.length),
    rectHeights: new Float32Array(features.map(f => f.height)),
    rectColors: new Uint32Array(features.length),
    rectStrands: new Float32Array(features.length),
    rectDensityFade: new Uint32Array(features.length),
    rectFeatureIndices: new Uint32Array(features.map((_, i) => i)),
    floatingLabelsData: new Map(
      features.map(f => [
        f.featureId,
        {
          featureId: f.featureId,
          minX: f.startBp,
          maxX: f.endBp,
          topY: 0,
          featureHeight: f.height,
          nameLabel: { text: f.featureId, textWidth: 40 },
        },
      ]),
    ),
  })
}

const spaced = (n: number, spacing: number) =>
  Array.from({ length: n }, (_, i) => i * spacing)

// Gaps that vary, so the decimation keeps some names and drops others.
function unevenlySpaced(n: number) {
  const starts: number[] = []
  let pos = 0
  for (let i = 0; i < n; i++) {
    starts.push(pos)
    pos += 6 + ((i * 7) % 23)
  }
  return starts
}

// Bodies grow taller to the right, so a pan moves the labelled body floor and
// with it the body scale every labelled rung packs at.
const taller = (per: number) => (i: number) => 8 + 2 * Math.floor(i / per)

function fitDisplay(data: FeatureDataResult, height?: number) {
  const { display, view } = createLoadedDisplay({
    config: height === undefined ? undefined : { height },
    regions: [{ data }],
  })
  const dispose = autorun(() => void display.renderDataMap)
  return { display, view, dispose }
}

function uncachedFitDisplay(data: FeatureDataResult, height?: number) {
  mockUncached.value = true
  try {
    return fitDisplay(data, height)
  } finally {
    mockUncached.value = false
  }
}

function settle(view: ReturnType<typeof fitDisplay>['view'], px: number) {
  view.scrollTo(view.offsetPx + px)
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
}

const answer = ({
  level,
  scale,
  bodyScale,
  maxIsoforms,
  contentHeight,
}: FitStage) => ({ level, scale, bodyScale, maxIsoforms, contentHeight })

describe('the fit solve across settles of the view', () => {
  for (const [level, data, height] of [
    ['bodies', () => labelled(spaced(1500, 6), 60, () => 10), undefined],
    ['decimated', () => labelled(unevenlySpaced(400), 5, () => 10), 60],
  ] as const) {
    it(`packs nothing at the ${level} rung on a settle that moves only the on-screen set`, () => {
      const cached = fitDisplay(data(), height)
      const uncached = uncachedFitDisplay(data(), height)
      const before = cached.display.onScreenFeatureIds!

      const packsOnSettle = (d: typeof cached) => {
        mockPackCount.value = 0
        settle(d.view, 30)
        void d.display.fitStage
        return mockPackCount.value
      }
      const cachedPacks = packsOnSettle(cached)
      const uncachedPacks = packsOnSettle(uncached)

      const after = cached.display.onScreenFeatureIds!
      expect([...after].some(id => !before.has(id))).toBe(true)
      expect(cached.display.fitStage.level).toBe(level)
      expect(uncachedPacks).toBeGreaterThan(0)
      expect(cachedPacks).toBe(0)
      expect(answer(cached.display.fitStage)).toEqual(
        answer(uncached.display.fitStage),
      )
      cached.dispose()
      uncached.dispose()
    })
  }

  for (const [where, layout] of [
    ['first', PILE_FIRST],
    ['last', PILE_LAST],
  ] as const) {
    it(`commits no decimated layout on a settle that keeps the same names past the factor, the pile ${where}`, () => {
      const { createDisplay } = createTestEnvironment()
      const { display, view } = createDisplay()
      display.setRpcData(
        0,
        pileAndLoneData(display.layoutInputs.bpPerPx, layout),
        ctgA,
      )
      const namelessAtFloor = packedContentHeight(display.rpcDataMap, {
        ...display.decimatedInputsAt(display.fitLabeledBodyFloor),
        labelRoomFactor: Infinity,
      })
      display.setHeight(Math.ceil(namelessAtFloor) + 2)
      const dispose = autorun(() => void display.renderDataMap)
      const namesKept = () =>
        [...display.fitStage.layout.get(0)!.floatingLabelsData.values()]
          .filter(l => l.nameLabel)
          .map(l => l.featureId)
      expect(display.fitStage.level).toBe('decimated')
      expect(namesKept()).toEqual(['lone'])
      const before = display.onScreenFeatureIds!
      const committed = display.fitStage.layout.get(0)

      mockPackCount.value = 0
      settle(view, 30)
      void display.fitStage

      expect(display.onScreenFeatureIds).not.toBe(before)
      expect(namesKept()).toEqual(['lone'])
      expect(mockPackCount.value).toBe(0)
      expect(display.fitStage.layout.get(0)).toBe(committed)
      dispose()
    })
  }

  it('hands back the same on-screen set while its membership holds', () => {
    const { display, view, dispose } = fitDisplay(
      labelled(
        spaced(100, 100).map(x => x + 50),
        10,
        () => 10,
      ),
    )
    const before = display.onScreenFeatureIds!
    settle(view, 1)
    expect(display.onScreenFeatureIds).toBe(before)
    settle(view, 50)
    expect(display.onScreenFeatureIds).not.toBe(before)
    expect(before.size).toBeGreaterThan(0)
    dispose()
  })

  for (const [level, data, height] of [
    ['thinned', () => labelled(spaced(500, 20), 60, taller(25)), 108],
    ['decimated', () => labelled(unevenlySpaced(400), 5, taller(40)), 60],
    ['bodies', () => labelled(spaced(1500, 6), 60, taller(70)), undefined],
  ] as const) {
    it(`resolves the ${level} rung as an uncached solve does`, () => {
      const cached = fitDisplay(data(), height)
      const uncached = uncachedFitDisplay(data(), height)
      const levels = new Set<string>()
      const floors = new Set<number>()
      for (let i = 0; i < 8; i++) {
        settle(cached.view, 150)
        settle(uncached.view, 150)
        expect(answer(cached.display.fitStage)).toEqual(
          answer(uncached.display.fitStage),
        )
        levels.add(cached.display.fitStage.level)
        floors.add(cached.display.fitLabeledBodyFloor)
      }
      expect(levels).toContain(level)
      expect(floors.size).toBeGreaterThan(1)
      cached.dispose()
      uncached.dispose()
    })
  }
})

describe('the pack cache', () => {
  // Crowded genes and non-genes with three isoforms each, so every knob moves
  // the stack's height.
  function crowdedGenes(n: number): ReadonlyMap<number, LayoutRegionData> {
    const genes = packStackedGenes(
      spaced(n, 12).map((startBp, i) => ({
        featureId: `g${i}`,
        name: `gene${i}`,
        startBp,
        endBp: startBp + 8,
        isoforms: 3,
      })),
    )
    return new Map([
      [
        0,
        {
          ...genes,
          regionKey: 'volvox:ctgA',
          ...WHOLE_REF,
          flatbushItems: genes.flatbushItems.map((item, i) => ({
            ...item,
            gene: i % 2 === 0,
          })),
        },
      ],
    ])
  }
  const rpcDataMap = crowdedGenes(24)
  const inputs: LayoutInputs = {
    bpPerPx: 1,
    showLabels: true,
    showDescriptions: false,
    compactness: 'normal',
    collapsed: false,
    pinnedFeatureIds: new Set<string>(),
    labelDecimation: 'fitWidth',
  }
  const start: PackKnobs = {
    bodyScale: 1,
    maxIsoformsPerGene: undefined,
    labelRoomFactor: 0,
    geneLabelRoomFactor: undefined,
    keptNameIds: undefined,
    descriptionRoomFactor: undefined,
  }
  const uncachedHeight = (
    knobs: PackKnobs,
    data = rpcDataMap,
    config: LayoutInputs = inputs,
  ) => createPackHeightProbe(data, config, undefined)(knobs)

  for (const [knob, value] of [
    ['bodyScale', 0.5],
    ['maxIsoformsPerGene', 1],
    ['labelRoomFactor', 8],
    ['geneLabelRoomFactor', 8],
  ] as const) {
    it(`keys a pack on ${knob}`, () => {
      const moved = { ...start, [knob]: value }
      expect(uncachedHeight(moved)).not.toBe(uncachedHeight(start))

      const cache = createPackHeightCache()
      createPackHeightProbe(rpcDataMap, inputs, undefined, cache)(start)
      expect(
        createPackHeightProbe(rpcDataMap, inputs, undefined, cache)(moved),
      ).toBe(uncachedHeight(moved))
    })
  }

  it('preps once for every body scale its probes turn', () => {
    const cache = createPackHeightCache()
    mockPrepCount.value = 0
    for (const bodyScale of [1, 0.8, 0.6]) {
      createPackHeightProbe(
        rpcDataMap,
        inputs,
        undefined,
        cache,
      )({ ...start, bodyScale })
    }
    expect(mockPrepCount.value).toBe(1)
  })

  it('measures a cached pack against the set each probe names', () => {
    const cache = createPackHeightCache()
    const heightOver = (measureIds?: ReadonlySet<string>) =>
      createPackHeightProbe(rpcDataMap, inputs, measureIds, cache)(start)
    const whole = heightOver()
    const firstGene = heightOver(new Set(['g0']))
    expect(firstGene).toBeGreaterThan(0)
    expect(firstGene).toBeLessThan(whole)
    expect(heightOver()).toBe(whole)
  })

  for (const [change, data, config] of [
    ['the data', crowdedGenes(2), inputs],
    ['showLabels', rpcDataMap, { ...inputs, showLabels: false }],
    ['compactness', rpcDataMap, { ...inputs, compactness: 'compact' }],
    ['collapsed', rpcDataMap, { ...inputs, collapsed: true }],
    ['bpPerPx', rpcDataMap, { ...inputs, bpPerPx: 4 }],
  ] as const) {
    it(`drops its packs when ${change} changes`, () => {
      expect(uncachedHeight(start, data, config)).not.toBe(
        uncachedHeight(start),
      )

      const cache = createPackHeightCache()
      createPackHeightProbe(rpcDataMap, inputs, undefined, cache)(start)
      expect(createPackHeightProbe(data, config, undefined, cache)(start)).toBe(
        uncachedHeight(start, data, config),
      )
    })
  }
})

describe('the fit-only memos', () => {
  const packsToEnterFit = (d: ReturnType<typeof fitDisplay>) => {
    mockPackCount.value = 0
    d.display.setHeightMode('fit')
    void d.display.fitStage
    return mockPackCount.value
  }

  it('hold their packs while the display stays in fit mode', () => {
    const d = fitDisplay(labelled(spaced(500, 20), 60, taller(25)), 108)
    expect(d.display.fitStage.level).toBe('thinned')
    expect(packsToEnterFit(d)).toBe(0)
    d.dispose()
  })

  it('are emptied on leaving fit mode, so returning repacks', () => {
    const d = fitDisplay(labelled(spaced(500, 20), 60, taller(25)), 108)
    expect(d.display.fitStage.level).toBe('thinned')
    d.display.setHeightMode('fixed')
    expect(d.display.fitStage.level).not.toBe('thinned')
    expect(packsToEnterFit(d)).toBeGreaterThan(0)
    expect(d.display.fitStage.level).toBe('thinned')
    d.dispose()
  })

  it('free a region the store evicted from a rung the solve no longer reaches', async () => {
    const d = fitDisplay(labelled(spaced(500, 20), 60, taller(25)), 108)
    expect(d.display.fitStage.level).toBe('thinned')
    const evicted = new WeakRef(d.display.rpcDataMap.get(0)!)
    d.display.setRpcData(
      0,
      labelled(spaced(3, 500), 60, () => 10),
      ctgA,
    )
    expect(d.display.fitStage.level).toBe('full')
    expect(await isFreed(evicted)).toBe(true)
    d.dispose()
  })

  it('empty a layout memo and a pack cache on clear', () => {
    const memo = createIncrementalLayout()
    const regions = new Map<number, LayoutRegionData>([
      [
        0,
        {
          ...labelled(spaced(10, 20), 10, () => 10),
          regionKey: 'k',
          ...WHOLE_REF,
        },
      ],
    ])
    const inputs: LayoutInputs = {
      bpPerPx: 1,
      showLabels: true,
      showDescriptions: false,
      compactness: 'normal',
      collapsed: false,
      pinnedFeatureIds: new Set<string>(),
    }
    const first = memo(regions, inputs)
    expect(memo(regions, inputs).get(0)).toBe(first.get(0))
    memo.clear()
    expect(memo(regions, inputs).get(0)).not.toBe(first.get(0))

    const cache = createPackHeightCache()
    const entry = cache(regions, inputs)
    entry.packs.set('k', { ids: [], bottoms: [] })
    expect(cache(regions, inputs)).toBe(entry)
    cache.clear()
    expect(cache(regions, inputs)).not.toBe(entry)
  })

  it('packs a contig afresh once the neighbour whose name pushed it down is evicted, then hands it back', () => {
    const memo = createIncrementalLayout()
    const contig = (
      n: number,
      id: string,
      startBp: number,
    ): LayoutRegionData => {
      const { flatbushItems, floatingLabelsData, ...data } = labelled(
        [startBp],
        10,
        () => 10,
      )
      return {
        ...data,
        flatbushItems: flatbushItems.map(item => ({ ...item, featureId: id })),
        floatingLabelsData: new Map(
          [...floatingLabelsData.values()].map(label => [
            id,
            { ...label, featureId: id },
          ]),
        ),
        regionKey: `k${n}`,
        regionStart: 0,
        regionEnd: 100,
        reversed: false,
        drawnFromBp: n * 100,
        atLeftEnd: true,
        atRightEnd: true,
      }
    }
    const [a, b] = [contig(0, 'a', 80), contig(1, 'b', 5)]
    const inputs: LayoutInputs = {
      bpPerPx: 1,
      showLabels: true,
      showDescriptions: false,
      compactness: 'normal',
      collapsed: false,
      pinnedFeatureIds: new Set<string>(),
    }
    const topOf = (out: ReadonlyMap<number, FeatureDataResult>) =>
      out.get(1)!.flatbushItems[0]!.topPx
    const both = new Map([
      [0, a],
      [1, b],
    ])
    expect(topOf(memo(both, inputs))).toBeGreaterThan(0)
    const live = new Map([[1, b]])
    memo.prune(live)
    const settled = memo(live, inputs)
    expect(topOf(settled)).toBe(0)
    memo.prune(live)
    expect(memo(live, inputs).get(1)).toBe(settled.get(1))
  })

  it('drops a pack cache built from a map other than the live one', () => {
    const cache = createPackHeightCache()
    const region: LayoutRegionData = {
      ...labelled(spaced(10, 20), 10, () => 10),
      regionKey: 'k',
      ...WHOLE_REF,
    }
    const live = new Map([[0, region]])
    const inputs: LayoutInputs = {
      bpPerPx: 1,
      showLabels: true,
      showDescriptions: false,
      compactness: 'normal',
      collapsed: false,
      pinnedFeatureIds: new Set<string>(),
    }
    const packs = cache(live, inputs)
    cache.prune(live)
    expect(cache(live, inputs)).toBe(packs)
    cache.prune(new Map(live))
    expect(cache(live, inputs)).not.toBe(packs)
  })
})
