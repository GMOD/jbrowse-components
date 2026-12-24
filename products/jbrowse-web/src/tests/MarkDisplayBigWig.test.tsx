import { getConf, setConf } from '@jbrowse/core/configuration'
import { fireEvent, waitFor } from '@testing-library/react'

import {
  createView,
  doBeforeEach,
  findDisplayPainted,
  hts,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { Feature } from '@jbrowse/core/util'

setup()

// The volvox microarray BigWig twice: the config's own QuantitativeTrack with
// its wiggle display, and the same track re-declared under a mark display.
function config(uri?: string) {
  const base = volvoxConfigWithTracks(['volvox_microarray'])
  const [original] = base.tracks
  const track = uri
    ? {
        ...original,
        adapter: {
          type: 'BigWigAdapter',
          bigWigLocation: { uri, locationType: 'UriLocation' },
        },
      }
    : original
  return {
    ...base,
    tracks: [
      track,
      {
        ...track,
        trackId: 'microarray_marks',
        name: 'microarray_marks',
        displays: [
          {
            type: 'LinearMarkDisplay',
            displayId: 'microarray_marks-marks',
            marks: [{ mark: 'bar', encoding: { y: 'score' } }],
          },
        ],
      },
    ],
  }
}

interface WiggleProbe {
  rpcDataMap: ReadonlyMap<
    number,
    {
      sources: {
        numFeatures: number
        featurePositions: Uint32Array
        featureScores: Float32Array
      }[]
    }
  >
  isCacheValid: (idx: number) => boolean
  viewportWithinLoadedData: boolean
}

interface MarkProbe {
  rpcDataMap: ReadonlyMap<
    number,
    {
      layers: {
        count: number
        x: Uint32Array
        x2: Uint32Array
        y: Float32Array
      }[]
      zoomRange?: { minBpPerPx: number; maxBpPerPx: number }
    }
  >
  isCacheValid: (idx: number) => boolean
  viewportWithinLoadedData: boolean
}

const timeout = 20000

beforeEach(() => {
  doBeforeEach()
})

// Both displays fetch the BigWig at the view's bpPerPx, so they hold the same
// rows of the same tier (ADR-123, ADR-125), and a zoom inside the range the
// adapter declared refetches neither.
test('a mark display over a BigWig holds the rows the wiggle display holds, and neither refetches inside the tier', async () => {
  const { view, session, findByTestId } = await createView(config())
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('volvox_microarray'), {}, { timeout }))
  fireEvent.click(await findByTestId(hts('microarray_marks'), {}, { timeout }))
  await findDisplayPainted('wiggle-display', { timeout })
  await findDisplayPainted('mark-display', { timeout })

  const wiggle = view.tracks[0]!.displays[0] as unknown as WiggleProbe
  const marks = view.tracks[1]!.displays[0] as unknown as MarkProbe
  await waitFor(() => {
    expect(wiggle.rpcDataMap.get(0)).toBeDefined()
    expect(marks.rpcDataMap.get(0)).toBeDefined()
  })
  const source = wiggle.rpcDataMap.get(0)!.sources[0]!
  const layer = marks.rpcDataMap.get(0)!.layers[0]!
  expect(layer.count).toBe(source.numFeatures)
  expect(layer.count).toBeGreaterThan(10)
  for (let i = 0; i < layer.count; i++) {
    expect(layer.x[i]).toBe(source.featurePositions[i * 2])
    expect(layer.x2[i]).toBe(source.featurePositions[i * 2 + 1])
    expect(layer.y[i]).toBe(source.featureScores[i])
  }
  // the raw section of volvox_microarray.bw, under its 256bp synthetic tier
  expect(marks.rpcDataMap.get(0)!.zoomRange).toEqual({
    minBpPerPx: 0,
    maxBpPerPx: 128,
  })

  // A zoom in, so the viewport stays inside the loaded regions and only the
  // zoom rule could refetch
  const call = jest.spyOn(session.rpcManager, 'call')
  view.zoomTo(2.5)
  expect(wiggle.viewportWithinLoadedData).toBe(true)
  expect(marks.viewportWithinLoadedData).toBe(true)
  expect(wiggle.isCacheValid(0)).toBe(true)
  expect(marks.isCacheValid(0)).toBe(true)
  await new Promise(resolve => setTimeout(resolve, 1500))
  expect(
    call.mock.calls.filter(([, method]) =>
      ['RenderMultiWiggleData', 'CoreGetEncodedLayers'].includes(method),
    ),
  ).toHaveLength(0)
}, 40000)

// Between the raw section and the file's first level the adapter bins the raw
// records itself, so both displays hold the same bins. The 1bp coverage file's
// first level is 40bp, so 12 bp/px reads its 16bp synthetic tier.
test('a mark display and a wiggle display hold the same synthetic-tier bins', async () => {
  const { view, findByTestId } = await createView(
    config('volvox-sorted.bam.coverage.bw'),
  )
  view.setNewView(12, 0)
  fireEvent.click(await findByTestId(hts('volvox_microarray'), {}, { timeout }))
  fireEvent.click(await findByTestId(hts('microarray_marks'), {}, { timeout }))
  await findDisplayPainted('wiggle-display', { timeout })
  await findDisplayPainted('mark-display', { timeout })

  const wiggle = view.tracks[0]!.displays[0] as unknown as WiggleProbe
  const marks = view.tracks[1]!.displays[0] as unknown as MarkProbe
  await waitFor(() => {
    expect(wiggle.rpcDataMap.get(0)).toBeDefined()
    expect(marks.rpcDataMap.get(0)).toBeDefined()
  })
  expect(marks.rpcDataMap.get(0)!.zoomRange).toEqual({
    minBpPerPx: 8,
    maxBpPerPx: 20,
  })
  const source = wiggle.rpcDataMap.get(0)!.sources[0]!
  const layer = marks.rpcDataMap.get(0)!.layers[0]!
  expect(layer.count).toBe(source.numFeatures)
  expect(layer.count).toBeGreaterThan(10)
  let onBinEdge = 0
  for (let i = 0; i < layer.count; i++) {
    const start = source.featurePositions[i * 2]!
    expect(layer.x[i]).toBe(start)
    expect(layer.x2[i]).toBe(source.featurePositions[i * 2 + 1])
    expect(layer.y[i]).toBe(source.featureScores[i])
    onBinEdge += start % 16 === 0 ? 1 : 0
  }
  // dense coverage, so a row starts where its bin does
  expect(onBinEdge / layer.count).toBeGreaterThan(0.95)
}, 40000)

// A file's 0.7 reads back as the float32 nearest it, below the 0.7 a filter
// names, so an export testing the double it became dropped the record drawn.
test.each([
  ['a field test', (cut: number) => ({ field: 'score', gte: cut })],
  ['a jexl expression', (cut: number) => `jexl:feature.score >= ${cut}`],
])(
  'a BigWig record on the cut of %s is saved as it is drawn',
  async (_, filterAt) => {
    const { view, session, findByTestId } = await createView(
      config('volvox_microarray_posneg_frac.bw'),
    )
    view.setNewView(5, 0)
    fireEvent.click(
      await findByTestId(hts('microarray_marks'), {}, { timeout }),
    )
    await findDisplayPainted('mark-display', { timeout })
    const track = view.tracks[0]!
    const marks = track.displays[0] as unknown as MarkProbe & {
      configuration: AnyConfigurationModel
      exportedFeatures: (features: Feature[]) => Promise<Feature[]>
    }
    const scores = () => [...marks.rpcDataMap.get(0)!.layers[0]!.y]
    const cutOf = (score: number) => +score.toPrecision(6)
    const all = scores()
    const onCut = all.find(
      score => cutOf(score) > score && Math.fround(cutOf(score)) === score,
    )!
    expect(onCut).toBeDefined()

    setConf(marks.configuration, 'filter', [filterAt(cutOf(onCut))])
    await waitFor(
      () => {
        expect(scores().length).toBeLessThan(all.length)
      },
      { timeout },
    )
    const read = await session.rpcManager.call('test', 'CoreGetFeatures', {
      adapterConfig: getConf(track, ['adapter']),
      regions: view.visibleRegions,
    })
    const saved = await marks.exportedFeatures(read)
    const { start, end } = view.visibleRegions[0]!
    const { x, x2, y } = marks.rpcDataMap.get(0)!.layers[0]!
    const drawn = [...y].filter((_, i) => x2[i]! > start && x[i]! < end)
    expect(saved.map(f => f.get('score'))).toEqual(drawn)
    expect(drawn).toContain(onCut)
  },
  40000,
)
