/* eslint-disable no-console */
// What does one multi-way frame's lane tracks cost to draw, 40 lanes by 3
// entries, on the GPU path (the backend's whole frame over a recording HAL:
// the main-thread half of a GPU frame) and on Canvas2D (a real raster)?
//
//   pnpm exec esbuild --bundle --platform=node --format=esm --target=node22 \
//     --external:@napi-rs/canvas --outfile=/tmp/lanetrackframe.mjs \
//     plugins/linear-comparative-view/benches/multiwayLaneTrackFrame.bench.ts
//   node /tmp/lanetrackframe.mjs --marks=bar,bar,bar --rounds=9
//
// Bundled, since node's type stripping stops at a parameter property. Rounds
// time `frames` frames per arm, min across rounds
// (agent-docs/reference/BENCHMARKING.md). `--marks` names each entry's one
// mark; the draw count printed first is the fixture check.
import { performance } from 'node:perf_hooks'

import { MockHal } from '@jbrowse/render-core/hal'
import { paintMarkBlocks } from '@jbrowse/render-core/marks'
import { GpuMarkBackend } from '@jbrowse/render-core/marks/backend'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'
import { createCanvas } from '@napi-rs/canvas'

import { laneTrackCellsOf } from '../src/MultiWaySyntenyDisplay/laneTracks.ts'
import {
  multiwayBlockBand,
  multiwayBlocks,
  multiwayMarkList,
} from '../src/MultiWaySyntenyDisplay/multiwayMarks.ts'

import type { HeldLaneTrack } from '../src/MultiWaySyntenyDisplay/laneTracks.ts'
import type {
  MultiWayCell,
  MultiWayLayer,
  MultiWayRenderState,
} from '../src/MultiWaySyntenyDisplay/multiwayRenderTypes.ts'
import type { MarkEntry } from '@jbrowse/plugin-marks'
import type { MarkContext2D } from '@jbrowse/render-core/marks'

const arg = (name: string, fallback: string) =>
  process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback
const rounds = Number(arg('rounds', '9'))
const frames = Number(arg('frames', '30'))
const LANES = Number(arg('lanes', '40'))
const BINS = Number(arg('bins', '800'))
const TYPES = arg('marks', 'bar,bar,bar').split(',')
const WIDTH = 1600
const STRIP = 24
const LANE_PX = 120
const HEIGHT = LANES * LANE_PX

const LANE_MARK_TYPES = ['bar', 'line', 'point', 'rule', 'rect'] as const
const entries: MarkEntry[] = TYPES.map(name => {
  const type = LANE_MARK_TYPES.find(t => t === name) ?? 'bar'
  return {
    type,
    minBpPerPx: 0,
    maxBpPerPx: 0,
    placed: true,
    valued: type !== 'rect',
    linkShape: 'dome',
    interpolate: 'step',
  }
})

function channels(seed: number) {
  const x = new Uint32Array(BINS)
  const x2 = new Uint32Array(BINS)
  const y = new Float32Array(BINS)
  for (let i = 0; i < BINS; i++) {
    x[i] = 1_000_000 + i * 1000
    x2[i] = x[i]! + 1000
    y[i] = 40 + 20 * Math.sin(i / 7 + seed)
  }
  return {
    x,
    x2,
    y,
    row: new Uint32Array(BINS),
    glyph: new Uint8Array(BINS),
    color: 0xff3366cc,
    count: BINS,
    skipped: 0,
    yMin: 20,
    yMax: 60,
  }
}

const placements = Array.from({ length: LANES }, (_, row) =>
  entries.map((_, layer) => {
    const held: HeldLaneTrack = {
      key: `k${row}:${layer}`,
      assemblyName: `g${row}`,
      layer,
      region: {
        assemblyName: `g${row}`,
        refName: 'chr1',
        start: 1_000_000,
        end: 1_000_000 + BINS * 1000,
      },
      channels: [channels(row * 3 + layer)],
    }
    return {
      specLane: `g${row}\u0000${layer}\u00000`,
      held,
      row,
      top: row * LANE_PX + layer * (STRIP + 2),
      height: STRIP,
      segments: [
        {
          start: 1_000_000,
          end: 1_000_000 + BINS * 1000,
          px: [0, WIDTH] as const,
        },
      ],
    }
  }),
).flat()

const { cells: named, layers: stripLayers } = laneTrackCellsOf({
  placements,
  marks: { entries, offsets: entries.map((_, i) => i) },
  coloredLayersOf: held => held.channels,
  bpPerPxOf: () => 1000 / (WIDTH / BINS),
})
const cells = new Map<number, MultiWayCell>(
  [...named].map(([k, c]) => [sharedBackendKey(k), c]),
)
const layers = new Map<number, MultiWayLayer>(
  stripLayers.map(l => [sharedBackendKey(l.key), l]),
)
const state: MultiWayRenderState = {
  canvasWidth: WIDTH,
  canvasHeight: HEIGHT,
  viewMap: { scale: 1, offset: 0 },
  scrollTopPx: 0,
  hoveredFeatureId: 0,
  clickedFeatureId: 0,
  laneMaps: new Map(),
  groundColor: '#fff',
  layers,
  laneTracks: {
    scales: entries.map(() => ({
      domainY: [20, 60],
      scaleTypeY: 'linear',
      symlogConstantY: 1,
      origin: 0,
      rowCount: 1,
      valueInsetPx: 0,
    })),
    colorScales: entries.map(() => undefined),
    colorsFromY: entries.map(() => false),
    markSizes: entries.map(() => 2),
    rowProportions: entries.map(() => 0.8),
  },
}

const marks = multiwayMarkList(entries)
const hal = new MockHal(marks.map(m => m.pass))
const backend = new GpuMarkBackend(hal, marks, undefined, multiwayBlockBand)
for (const [key, cell] of cells) {
  backend.upload(key, cell)
}
// the painters never draw an image, whose signature is the one napi spells
// apart from the DOM's
function painterContext<T extends { drawImage: unknown }>(
  context: T,
): Omit<T, 'drawImage'> {
  return context
}
const raw = createCanvas(WIDTH, HEIGHT).getContext('2d')
const ctx: MarkContext2D = painterContext(raw)

function gpuFrame() {
  hal.calls = []
  backend.renderBlocks(multiwayBlocks(state), cells, state)
}
function canvasFrame() {
  raw.clearRect(0, 0, WIDTH, HEIGHT)
  paintMarkBlocks(
    ctx,
    marks,
    cells,
    multiwayBlocks(state),
    state,
    multiwayBlockBand,
  )
}

gpuFrame()
const draws = hal.draws()
console.log(
  `after: ${draws.length} drawPass calls, ${new Set(draws.map(d => d.passId)).size} distinct passes, ${cells.size} cells`,
)
const best = { gpu: Infinity, canvas: Infinity }
for (let r = 0; r < rounds; r++) {
  let t = performance.now()
  for (let f = 0; f < frames; f++) {
    gpuFrame()
  }
  best.gpu = Math.min(best.gpu, (performance.now() - t) / frames)
  t = performance.now()
  for (let f = 0; f < frames; f++) {
    canvasFrame()
  }
  best.canvas = Math.min(best.canvas, (performance.now() - t) / frames)
}
console.log(
  JSON.stringify({
    arm: `after ${TYPES.join(',')}`,
    gpuMs: best.gpu,
    canvasMs: best.canvas,
  }),
)
