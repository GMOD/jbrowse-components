import './svgExportMocks.ts'

import { getEnv, saveAs } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { featureIndexAt } from '@jbrowse/core/util/markEncoding'
import { fireEvent, waitFor } from '@testing-library/react'

import {
  createView,
  doBeforeEach,
  findDisplayPainted,
  getSavedSvg,
  hts,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

import type { LinearDisplayModel } from '@jbrowse/display-kit/types'
import type { LinearMarkDisplayModel } from '@jbrowse/plugin-marks/LinearMarkDisplay/stateModel'

jest.mock('@jbrowse/core/util/FileSaver', () => ({ saveAs: jest.fn() }))

setup()

// One of the volvox config's own tracks, re-declared with a mark display: the
// track type and its adapter are the config's, and only the `displays` entry
// is this suite's. `over` is which track — the BED12 FeatureTrack by default,
// the BAM and the VCF for the pileup and the variant strip.
function markTrackConfig(
  trackId: string,
  marks: unknown[],
  over = 'bedtabix_genes',
) {
  const base = volvoxConfigWithTracks([over])
  return {
    ...base,
    tracks: base.tracks.map(t => ({
      ...t,
      trackId,
      name: trackId,
      displays: [
        { type: 'LinearMarkDisplay', displayId: `${trackId}-marks`, marks },
      ],
    })),
  }
}

interface MarkDisplayProbe {
  rowCount: number
  domain?: [number, number]
  axes: { side?: string }[]
  rpcDataMap: ReadonlyMap<
    number,
    {
      layers: {
        count: number
        x: Uint32Array
        x2: Uint32Array
        row?: Uint32Array
        y?: Float32Array
      }[]
    }
  >
}

function probe(view: { tracks: { displays: unknown[] }[] }) {
  return view.tracks[0]!.displays[0] as MarkDisplayProbe
}

beforeEach(() => {
  jest.clearAllMocks()
  doBeforeEach()
})

const timeout = 20000

test('bars from a BED score column, colored by name, with the key on screen', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig('mark_bars', [
      {
        mark: 'bar',
        encoding: {
          y: 'score',
          color: { field: 'name', scale: { type: 'ordinal' } },
        },
      },
    ]),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_bars'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayId).toBe('mark_bars-marks')
  // by name, not strand: every volvox-bed12 feature is on +, and a one-color
  // key is one legendDistinguishesColors drops
  const legend = await findByTestId('floating-legend', {}, { timeout })
  await waitFor(() => {
    expect(legend.textContent).toContain('EDEN.3')
  })
  expect(legend.textContent).toContain('EDEN.1')
}, 30000)

test('the SVG export paints the same bars and carries the key under its title', async () => {
  const { view, findByTestId, findByText } = await createView(
    markTrackConfig('mark_bars', [
      {
        mark: 'bar',
        encoding: {
          y: 'score',
          color: {
            field: 'name',
            scale: {
              type: 'ordinal',
              domain: ['EDEN.1', 'EDEN.2'],
              range: ['red', 'blue'],
            },
            legend: { title: 'Feature name' },
          },
        },
      },
    ]),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_bars'), {}, { timeout }))
  await findDisplayPainted('mark-display', { timeout })

  fireEvent.click(await findByTestId('view_menu_icon', {}, { timeout }))
  fireEvent.click(await findByText('Export image...', {}, { timeout }))
  fireEvent.click(await findByText('Submit', {}, { timeout }))
  await waitFor(
    () => {
      expect(saveAs).toHaveBeenCalled()
    },
    { timeout },
  )
  const svg = getSavedSvg()
  // the painter's bars: score 1000 tops the domain, so each is the full plot height, in the palette color the worker packed
  expect(svg).toContain('height="140" fill="rgb(255,0,0)"')
  // the key, off the same table
  expect(svg).toContain('data-testid="color-legend"')
  expect(svg).toContain('>Feature name<')
  expect(svg).toContain('>EDEN.2<')
}, 40000)

test('points over the same file with a jexl color', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig('mark_points', [
      {
        mark: 'point',
        encoding: {
          y: 'score',
          color: { value: "jexl:get(feature,'name')=='EDEN.1'?'red':'blue'" },
        },
      },
    ]),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_points'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayId).toBe('mark_points-marks')
  expect(el.dataset.displayDrawn).toBe('true')
}, 30000)

test('points with the shape a scale over a field, and the key drawing each shape', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig('mark_glyphs', [
      {
        mark: 'point',
        encoding: {
          y: 'score',
          shape: {
            field: 'name',
            scale: {
              type: 'ordinal',
              domain: ['EDEN.1', 'EDEN.2'],
              range: ['triangle-down', 'diamond'],
            },
          },
        },
      },
    ]),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_glyphs'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayDrawn).toBe('true')
  // the pinned domain's rows lead the key, and the region's other name takes a
  // shape no listed value holds; every swatch is the shape itself
  const legend = await findByTestId('floating-legend', {}, { timeout })
  await waitFor(() => {
    expect(legend.textContent).toContain('EDEN.3')
  })
  expect(legend.textContent).not.toContain('(no value)')
  const paths = [...legend.querySelectorAll('path')].map(p =>
    p.getAttribute('d'),
  )
  expect(paths).toEqual([
    'M0 0L10 0L5 10Z',
    'M5 0L10 5L5 10L0 5Z',
    'M10 5A5 5 0 1 0 0 5A5 5 0 1 0 10 5Z',
  ])
}, 30000)

test('a y field naming no column is a skipped count in the corner, not an empty track', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig('mark_typo', [{ mark: 'bar', encoding: { y: 'scroe' } }]),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_typo'), {}, { timeout }))

  const chip = await findByTestId('track-control-filter', {}, { timeout })
  expect(chip.getAttribute('aria-label')).toMatch(
    /^\d+ of \d+ features skipped: `scroe` missing or not a number$/,
  )
}, 30000)

test('spans stacked by a row channel band the plot by the highest row', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig('mark_rows', [
      {
        mark: 'rect',
        encoding: {
          row: "jexl:get(feature,'name')=='EDEN.1'?0:1",
          color: { field: 'name', scale: { type: 'ordinal' } },
        },
      },
    ]),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_rows'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayDrawn).toBe('true')
  const display = view.tracks[0]!.displays[0] as LinearMarkDisplayModel
  await waitFor(() => {
    expect(display.rowCount).toBe(2)
  })
}, 30000)

test('a binned count and the raw features share one fetch, and each draws in its own zoom range', async () => {
  const { view, session, findByTestId } = await createView(
    markTrackConfig('mark_density', [
      { mark: 'bar', encoding: { y: 'score' }, maxBpPerPx: 20 },
      {
        mark: 'bar',
        transform: [
          { type: 'bin', step: 2000 },
          {
            type: 'aggregate',
            groupby: ['start', 'end'],
            ops: [{ op: 'count' }],
          },
        ],
        encoding: { y: 'count' },
        minBpPerPx: 20,
      },
    ]),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_density'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayDrawn).toBe('true')
  const display = view.tracks[0]!.displays[0] as {
    markView: { visible: boolean[] }
    domain?: [number, number]
    rpcDataMap: ReadonlyMap<
      number,
      {
        layers: {
          count: number
          featureIndex: Uint32Array
          x?: Uint32Array
          x2?: Uint32Array
          y?: Float32Array
        }[]
      }
    >
    selectFeature: (hit: Record<string, unknown>) => void
  } & LinearDisplayModel
  expect(display.markView.visible).toEqual([true, false])
  await waitFor(() => {
    expect(display.domain).toEqual([0, 1000])
  })
  // the same fetch carried the density layer: every bin counts at least one feature
  const density = [...display.rpcDataMap.values()].flatMap(d => [
    ...(d.layers[1]!.y ?? []),
  ])
  expect(density.length).toBeGreaterThan(0)
  expect(Math.min(...density)).toBeGreaterThanOrEqual(1)

  view.zoomTo(40)
  expect(display.markView.visible).toEqual([false, true])
  await waitFor(() => {
    expect(display.domain![1]).toBe(Math.max(...density))
  })

  // a click on a density bar opens that bin, which the worker names by index
  const layer = display.rpcDataMap.get(0)!.layers[1]!
  const at = layer.y!.indexOf(Math.max(...density))
  display.selectFeature({
    markIndex: 1,
    regionIndex: 0,
    instance: at,
    featureIndex: featureIndexAt(layer, at),
    refName: 'ctgA',
    start: layer.x![at]!,
    end: layer.x2![at]!,
    y: undefined,
    color: undefined,
    screenX: 0,
    screenY: 0,
  })
  await waitFor(() => {
    expect(session.visibleWidget).toBeDefined()
  })
  const widget = session.visibleWidget as { featureData?: unknown }
  expect(widget.featureData).toMatchObject({
    start: layer.x![at],
    end: layer.x2![at],
    count: Math.max(...density),
  })
}, 30000)

test('the mark display is offered on every track type whose adapters it reads', async () => {
  const { session } = await createView(volvoxConfigWithTracks(['volvox_bam']))
  const { pluginManager } = getEnv(session)
  for (const trackType of ['FeatureTrack', 'AlignmentsTrack', 'VariantTrack']) {
    expect(
      pluginManager.getTrackType(trackType).displayTypes.map(d => d.name),
    ).toContain('LinearMarkDisplay')
  }
}, 30000)

test('a stack over the volvox BAM is a declared pileup, its rows packed in the worker', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig(
      'mark_pileup',
      [
        {
          mark: 'rect',
          transform: [{ type: 'pileup' }],
          encoding: { row: 'row', color: { value: 'red' } },
        },
      ],
      'volvox_bam',
    ),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_pileup'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayDrawn).toBe('true')
  const display = probe(view)
  await waitFor(() => {
    expect(display.rowCount).toBeGreaterThan(1)
  })
  // the packing is the claim: no two reads the worker put on one row overlap
  for (const { layers } of display.rpcDataMap.values()) {
    const { x, x2, row, count } = layers[0]!
    expect(count).toBeGreaterThan(0)
    const lastEnd = new Map<number, number>()
    const order = [...x.keys()].sort((a, b) => x[a]! - x[b]!)
    for (const i of order) {
      const r = row![i]!
      expect(x[i]!).toBeGreaterThanOrEqual(lastEnd.get(r) ?? 0)
      lastEnd.set(r, x2[i]!)
    }
  }
}, 40000)

test('a coverage run and the raw reads fold into the one axis', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig(
      'mark_two_axes',
      [
        { mark: 'bar', encoding: { y: 'score' } },
        {
          mark: 'bar',
          transform: [{ type: 'coverage' }],
          encoding: { y: 'coverage', color: { value: 'blue' } },
        },
      ],
      'volvox_bam',
    ),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_two_axes'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayDrawn).toBe('true')
  const display = probe(view)
  await waitFor(() => {
    expect(display.domain).toBeDefined()
  })
  const plotted = [...display.rpcDataMap.values()].flatMap(d =>
    d.layers.flatMap(l => [...(l.y ?? [])]),
  )
  // one domain over both layers, and one axis to read it on
  expect(display.domain![1]).toBeGreaterThanOrEqual(Math.max(...plotted))
  expect(display.axes.map(a => a.side)).toEqual([undefined])
}, 40000)

test('spans over a VCF stack the variants the worker packed', async () => {
  const { view, findByTestId } = await createView(
    markTrackConfig(
      'mark_variants',
      [
        {
          mark: 'rect',
          transform: [{ type: 'pileup', padding: 10000 }],
          encoding: { row: 'row', color: { value: 'green' } },
        },
      ],
      'volvox_filtered_vcf',
    ),
  )
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('mark_variants'), {}, { timeout }))

  const el = await findDisplayPainted('mark-display', { timeout })
  expect(el.dataset.displayId).toBe('mark_variants-marks')
  const display = probe(view)
  await waitFor(() => {
    expect(display.rowCount).toBeGreaterThan(1)
  })
}, 40000)

test('reads colored by one tag as a pileup and as marks each paint every value a color', async () => {
  const base = volvoxConfigWithTracks(['volvox-long-reads-sv-bam'])
  const color = { field: 'tags.NM', scale: { type: 'ordinal' } }
  const track = (trackId: string, display: Record<string, unknown>) => ({
    ...base.tracks[0]!,
    trackId,
    name: trackId,
    displays: [{ displayId: `${trackId}-display`, ...display }],
  })
  const { view, findByTestId } = await createView({
    ...base,
    tracks: [
      track('nm_pileup', {
        type: 'LinearAlignmentsDisplay',
        encoding: { color },
      }),
      track('nm_marks', {
        type: 'LinearMarkDisplay',
        marks: [
          {
            mark: 'rect',
            transform: [{ type: 'pileup' }],
            encoding: { row: 'row', color },
          },
        ],
      }),
    ],
  })
  view.setNewView(60, 0)
  fireEvent.click(await findByTestId(hts('nm_pileup'), {}, { timeout }))
  await findDisplayPainted('pileup-display', { timeout })
  fireEvent.click(await findByTestId(hts('nm_marks'), {}, { timeout }))
  await findDisplayPainted('mark-display', { timeout })

  const marks = view.tracks.find(t => t.configuration.trackId === 'nm_marks')!
    .displays[0] as unknown as LinearMarkDisplayModel
  const colors = [...marks.rpcDataMap.values()].flatMap(d =>
    d.layers.flatMap(l =>
      l.scale?.kind === 'categorical' ? l.scale.entries.map(e => e.color) : [],
    ),
  )
  expect(colors.length).toBeGreaterThan(20)
  expect(colors).not.toContain(cssColorToABGR('magenta'))
}, 40000)
