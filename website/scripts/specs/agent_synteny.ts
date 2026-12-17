import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The config's repo copy is demos/fly_agent_synteny/config.json. Point
// FLY_DEMO_BASE at a local `npx serve` of it to render before the upload.
const FLY_DEMO_BASE =
  process.env.FLY_DEMO_BASE ?? 'https://jbrowse.org/demos/fly_agent_synteny'

const FLY_CONFIG = `${FLY_DEMO_BASE}/config.json`

const SIM = 'GCF_016746395.2'
const MAU = 'GCF_004382145.1'
const SIM_GENES = `${SIM}-ncbiRefSeq`
const MAU_GENES = `${MAU}-ncbiRefSeq`
const PIF = 'sim_vs_mau'

const ARMS = ['chr2L', 'chr2R', 'chr3L', 'chr3R', 'chr4', 'chrX']

function flySynteny(
  sim: string,
  mau: string,
  {
    genes = false,
    ...extra
  }: { genes?: boolean } & Record<string, unknown> = {},
) {
  return {
    type: 'LinearSyntenyView',
    views: [
      { assembly: SIM, loc: sim, ...(genes ? { tracks: [SIM_GENES] } : {}) },
      { assembly: MAU, loc: mau, ...(genes ? { tracks: [MAU_GENES] } : {}) },
    ],
    tracks: [[PIF]],
    collapseEmptyRows: !genes,
    levelHeights: [360],
    mark: { interpolate: 'linear' },
    encoding: { color: 'strand' },
    // Shown, a few hundred chrUn_NW_ mate marks cover the band.
    offscreen: { show: false },
    ...extra,
  }
}

const SYNTENY_FRAME = {
  readySelector: displayPainted('synteny_canvas'),
  readyTimeout: 120000,
  viewportWidth: 1400,
  viewportHeight: 560,
} as const

export const agentSyntenySpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'agent_synteny/comparison_built',
    url: sessionSpec(FLY_CONFIG, {
      views: [
        flySynteny(
          'chr3R:16,090,000-16,120,000',
          'chr3R:16,826,000-16,856,000',
          // the caption decodes the one color; the key sat on the band
          { genes: true, levelHeights: [140], legend: { show: false } },
        ),
      ],
    }),
    ...SYNTENY_FRAME,
    viewportHeight: 604,
    // Each RefSeq annotation numbers its own genes, so the one gene is
    // LOC6728701 on simulans and LOC117143226 on mauritiana.
    annotations: [
      {
        type: 'text',
        text: 'Same gene, another RefSeq ID',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 1],
          trackId: MAU_GENES,
          loc: 'chr3R:16,838,000',
          fracY: 0.25,
        },
        // up into the alignment band, which is one flat color here
        dx: 0,
        dy: -120,
      },
    ],
  },

  // Unrestricted to the arms, unplaced scaffolds break the diagonal apart.
  {
    mode: 'url',
    name: 'agent_synteny/dotplot_arms',
    url: sessionSpec(FLY_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          displayName: 'D. simulans vs D. mauritiana',
          views: [
            { assembly: SIM, regions: ARMS },
            { assembly: MAU, regions: ARMS },
          ],
          tracks: [PIF],
          encoding: { color: 'strand' },
          axis: { labels: false },
          height: 760,
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 900,
    // The reversed runs themselves (sim_vs_mau.pif, MAPQ 30, blocks of 5 kb
    // or more): simulans 2R 0-1.71 Mb on mauritiana 1.75-3.65 Mb, and
    // simulans X 8.30-8.75 Mb on mauritiana 8.53-8.98 Mb. Each arrow lands on
    // its cell's centre, on the blue.
    annotations: [
      {
        type: 'text',
        text: 'Reversed on 2R',
        fontSize: 18,
        leader: true,
        anchor: {
          hLoc: 'chr2R:1-1,710,000',
          vLoc: 'chr2R:1,750,000-3,650,000',
        },
        dx: 80,
        dy: -60,
      },
      {
        type: 'text',
        text: 'Reversed on X',
        fontSize: 18,
        leader: true,
        anchor: {
          hLoc: 'chrX:8,303,553-8,752,357',
          vLoc: 'chrX:8,530,265-8,980,862',
        },
        dx: -80,
        dy: 20,
      },
    ],
  },

  {
    mode: 'url',
    name: 'agent_synteny/inversion_2r',
    url: sessionSpec(FLY_CONFIG, {
      views: [
        flySynteny('chr2R:1-1,800,000', 'chr2R:1,600,000-3,700,000', {
          filter: [
            { field: 'length', gte: 5000 },
            { field: 'mapq', gte: 30 },
          ],
          indels: { show: false },
          // the caption and callout decode blue; the key sat on the ribbons
          legend: { show: false },
        }),
      ],
    }),
    ...SYNTENY_FRAME,
    // sim_vs_mau.pif (MAPQ 30, blocks of 5 kb or more): simulans 2R
    // 0.06-1.80 Mb aligns reversed to mauritiana 1.62-3.65 Mb, so its blue
    // ribbons fill the band as an X. The forward blocks around it (simulans
    // past 1.83 Mb, on mauritiana 0.2-1.35 Mb) fall outside both windows.
    annotations: [
      {
        type: 'text',
        text: 'Reversed in D. mauritiana',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: 'chr2R:250,000',
          alignY: 'bottom',
          dy: 12,
        },
        // down into the empty left wedge of the X
        dx: 60,
        dy: 170,
      },
    ],
  },

  {
    mode: 'url',
    name: 'agent_synteny/inversion_x',
    url: sessionSpec(FLY_CONFIG, {
      views: [
        flySynteny('chrX:8,100,000-8,950,000', 'chrX:8,330,000-9,180,000', {
          filter: [{ field: 'mapq', gte: 30 }],
          indels: { show: false },
          // the caption decodes blue; the key sat on the forward ribbons
          legend: { show: false },
        }),
      ],
    }),
    ...SYNTENY_FRAME,
    // simulans X 8.30-8.75 Mb on mauritiana 8.53-8.98 Mb, reversed
    annotations: [
      {
        type: 'text',
        text: 'Reversed in D. mauritiana',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: 'chrX:8,380,000',
          alignY: 'bottom',
          dy: 12,
        },
        // down into the empty wedge left of the X
        dx: -60,
        dy: 150,
      },
    ],
  },
]
