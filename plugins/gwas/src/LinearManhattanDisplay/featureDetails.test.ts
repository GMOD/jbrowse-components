import { SimpleFeature, getSession } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { colorAt, featureIndexAt } from '@jbrowse/core/util/markEncoding'
import {
  GLYPH_DIAMOND,
  GLYPH_DISC,
} from '@jbrowse/render-core/shaders/pointMarkConsts'
import { waitFor } from '@testing-library/react'

import {
  SLE_ADAPTER,
  SLE_INDEX_START,
  SLE_REGION,
  slePluginManager,
} from '../GWASAdapter/sle.fixture.ts'
import { LD_INDEX_COLOR, LD_MARKS } from './ldPlot.ts'
import { manhattanFixture } from './manhattan.fixture.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type {
  CoreGetEncodedLayersArgs,
  EncodedLayersResult,
} from '@jbrowse/core/util/markEncoding'

const DISPLAY_REGION = {
  refName: 'ctgA',
  start: 0,
  end: 10_000,
  assemblyName: 'volvox',
}

// The worker half, run as the worker runs it: the core methods out of the
// plugin manager's registry, over the SLE summary statistics and their `.ld`,
// asked for the layer the LD plot's display sends.
describe('a point reads back as its whole GWAS record', () => {
  const pluginManager = slePluginManager()
  const invoke = (method: string, args: object) =>
    pluginManager.getRpcMethodType(method).invoke({ sessionId: 's', ...args })
  const { display } = createTestEnvironment({
    marks: LD_MARKS,
  }).createDisplay()
  const request: Omit<CoreGetEncodedLayersArgs, 'byteLimit'> = {
    adapterConfig: SLE_ADAPTER,
    region: SLE_REGION,
    layers: display.layerRequests,
    opts: { ld: { start: SLE_INDEX_START, refName: '2' } },
  }

  async function drawnAt(mark: number, start: number) {
    const encoded = (await invoke('CoreGetEncodedLayers', request)) as {
      value: EncodedLayersResult
    }
    const layer = encoded.value.layers[mark]!
    const i = layer.x.indexOf(start)
    const feature =
      i === -1
        ? undefined
        : ((await invoke('CoreGetEncodedFeature', {
            ...request,
            layer: mark,
            featureIndex: featureIndexAt(layer, i),
          })) as SimpleFeatureSerialized)
    // the color resolves on the main thread, off what the worker read
    display.setRpcData(0, encoded.value, DISPLAY_REGION)
    const drawn = display.rpcDataMap.get(0)!.layers[mark]!
    return { glyph: layer.glyph![i], color: colorAt(drawn, i), feature }
  }

  it("carries the file's own columns and the r² to the index", async () => {
    const { glyph, feature } = await drawnAt(0, 191_794_579)
    expect(glyph).toBe(GLYPH_DISC)
    expect(feature).toMatchObject({
      name: 'rs193239665',
      ref: 'A',
      alt: 'T',
      beta: '0.3293',
      ld_role: 'partner',
    })
    expect(feature?.r2).toBeCloseTo(0.037)
  })

  it('draws the index SNP alone in the second mark, a pink diamond at r² 1', async () => {
    expect((await drawnAt(0, SLE_INDEX_START)).feature).toBeUndefined()
    const { glyph, color, feature } = await drawnAt(1, SLE_INDEX_START)
    expect(glyph).toBe(GLYPH_DIAMOND)
    expect(color).toBe(cssColorToABGR(LD_INDEX_COLOR))
    expect(feature).toMatchObject({ name: 'rs4274624', r2: 1 })
  })
})

const REGION = {
  refName: 'ctgA',
  start: 0,
  end: 10_000,
  assemblyName: 'volvox',
}

// A click on one of the fixture's points on the first region, as the hit test
// resolves it.
function hitOn(instance: number) {
  return {
    markIndex: 0,
    regionIndex: 0,
    instance,
    featureIndex: instance,
    refName: 'ctgA',
    start: 100 * (instance + 1),
    end: 100 * (instance + 1) + 1,
    bp: 100 * (instance + 1),
    y: undefined,
    color: undefined,
    colorValue: undefined,
    glyph: undefined,
    row: undefined,
    screenX: 0,
    screenY: 0,
  }
}

function callsOf(mock: jest.Mock, method: string) {
  return mock.mock.calls.filter(call => call[1] === method)
}

function answerFetches(mock: jest.Mock, readBack?: object) {
  mock.mockImplementation((_sessionId: string, method: string) =>
    method === 'CoreGetEncodedLayers'
      ? Promise.resolve({
          layers: [manhattanFixture({ x: [100, 200], y: [3, 8] })],
        })
      : method === 'CoreGetEncodedFeature'
        ? Promise.resolve(readBack)
        : new Promise(() => {}),
  )
}

test('a click asks the worker for the feature under the request its region came back by', async () => {
  const { createDisplay, mockRpcCall } = createTestEnvironment()
  const record = {
    uniqueId: 'r1',
    refName: 'ctgA',
    start: 200,
    end: 201,
    name: 'rs1',
    beta: '0.1',
  }
  answerFetches(mockRpcCall, record)
  const { display, session } = createDisplay()
  await waitFor(() => {
    expect(display.rpcDataMap.get(0)?.request).toBeDefined()
  })
  const [, , fetched] = callsOf(mockRpcCall, 'CoreGetEncodedLayers').find(
    ([, , args]) => args.region.refName === 'ctgA',
  )!
  display.selectFeature(hitOn(1))
  await waitFor(() => {
    expect(session.openedWidgets).toHaveLength(1)
  })
  expect(session.openedWidgets[0]!.featureData).toEqual(record)
  const [, , asked] = callsOf(mockRpcCall, 'CoreGetEncodedFeature')[0]!
  const { region, layers, adapterConfig } = fetched
  expect(asked).toMatchObject({
    region,
    layers,
    adapterConfig,
    layer: 0,
    featureIndex: 1,
  })
  expect(asked).not.toHaveProperty('byteLimit')
})

test('a region no worker fetch produced holds no request, and a click on it asks nothing', () => {
  const { display, mockRpcCall } = createTestEnvironment().createDisplay()
  display.setLoadedRegion(0, REGION, {
    layers: [manhattanFixture({ x: [100], y: [3] })],
  })
  mockRpcCall.mockClear()
  display.selectFeature(hitOn(0))
  expect(callsOf(mockRpcCall, 'CoreGetEncodedFeature')).toHaveLength(0)
})

// The LD file may spell a contig otherwise than the view and the GWAS file,
// and the worker has no aliases to find out, so each region's fetch carries
// the LD file's name for its contig, resolved here. The harness shows ctgA
// and ctgB.
describe('the LD join a fetch asks for', () => {
  async function fetchedOpts(
    indexSnp: string,
    marks?: Record<string, unknown>[],
  ) {
    const { createDisplay, mockRpcCall } = createTestEnvironment({ marks })
    answerFetches(mockRpcCall)
    const { display } = createDisplay({
      displaySnapshot: { indexSnp },
    })
    const names = jest
      .spyOn(getSession(display).assemblyManager, 'getRefNameMapForAdapter')
      .mockResolvedValue({ ctgA: 'LD_ctgA', ctgB: 'LD_ctgB' })
    await waitFor(() => {
      expect(display.rpcDataMap.size).toBe(2)
    })
    const optsOn = (refName: string) =>
      callsOf(mockRpcCall, 'CoreGetEncodedLayers').find(
        ([, , args]) => args.region.refName === refName,
      )![2].opts
    return { opts: [optsOn('ctgA'), optsOn('ctgB')], names }
  }

  it("names a placed index by its start and the region's contig in the LD file's spelling", async () => {
    const { opts } = await fetchedOpts('chrA:501', LD_MARKS)
    expect(opts).toEqual([
      { ld: { start: 500, refName: 'LD_ctgA' } },
      undefined,
    ])
  })

  it('is asked for again by Save track data, whose filter on r² then reads it', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment({
      marks: [
        {
          mark: 'point',
          encoding: { y: 'score', color: 'r2' },
          filter: [{ field: 'r2', gte: 0.5 }],
        },
      ],
      regions: [REGION],
    })
    const snps = (joined: boolean) =>
      [0.9, 0.1].map(
        (r2, i) =>
          new SimpleFeature({
            uniqueId: `rs${i}`,
            refName: 'ctgA',
            start: i * 100,
            end: i * 100 + 1,
            score: 5,
            ...(joined ? { r2 } : {}),
          }),
      )
    mockRpcCall.mockImplementation((_sessionId, method, { opts }) =>
      method === 'CoreGetFeatures'
        ? Promise.resolve(snps(opts.ld !== undefined))
        : new Promise(() => {}),
    )
    const { display } = createDisplay({
      displaySnapshot: { indexSnp: 'ctgA:501' },
    })
    jest
      .spyOn(getSession(display).assemblyManager, 'getRefNameMapForAdapter')
      .mockResolvedValue({ ctgA: 'LD_ctgA' })

    const exported = await display.exportedFeatures(snps(false))

    // written as the file holds it, without the joined field
    expect(exported.map(f => [f.id(), f.get('r2')])).toEqual([
      ['rs0', undefined],
    ])
    expect(callsOf(mockRpcCall, 'CoreGetFeatures')[0]![2].opts.ld).toEqual({
      start: 500,
      refName: 'LD_ctgA',
    })
  })

  it('joins nothing to an index that is no chr:bp', async () => {
    const { opts, names } = await fetchedOpts('rs1', LD_MARKS)
    expect(opts).toEqual([undefined, undefined])
    expect(names).not.toHaveBeenCalled()
  })

  // Resolving the LD file's names reads its refNames, which for the in-memory
  // PLINK adapter parses the whole `.ld` file: a download a plot reading no LD
  // field must not pay.
  it('resolves nothing for a plot that reads no LD field', async () => {
    const { opts, names } = await fetchedOpts('ctgA:501')
    expect(opts).toEqual([undefined, undefined])
    expect(names).not.toHaveBeenCalled()
  })
})
