import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { lgvSession } from '../screenshot-spec-helpers.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

// built by scripts/build_tomato_fw32_depth.sh and build_tomato_fw32_lanes.sh
const CONFIG = 'https://jbrowse.org/demos/tomato/config.json'

const DUPLICATION = {
  refName: 'SL4.0ch03',
  start: 59_206_417,
  end: 59_256_861,
  assemblyName: 'SL4.0',
}

const depthCallout = (row: string, text: string): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: 'SL4.0-fw32_depth', row, loc: 'SL4.0ch03:59,250,000' },
  dx: 260,
  dy: 0,
})

const laneCallout = (lane: string, loc: string, text: string): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: 'tomato_fw32_lanes', lane, loc },
  dx: 230,
  dy: 0,
})

export const tomatoFw32Specs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'pangenome/tomato_fw32_lanes',
    url: lgvSession(CONFIG, {
      assembly: 'SL4.0',
      loc: 'SL4.0ch03:59,150,001-59,315,000',
      tracks: [
        { trackId: 'SL4.0-ITAG4.0', height: 130 },
        { trackId: 'tomato_fw32_lanes', height: 760 },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 180000,
    viewportWidth: 1400,
    viewportHeight: 1150,
    // one lane per copy count, each on the lane's last copy; a lane's `loc`
    // is the SL4.0 column its box sits under
    annotations: [
      laneCallout(
        'pimpinellifolium_LA2093',
        'SL4.0ch03:59,245,000',
        'one copy',
      ),
      laneCallout('TS-60', 'SL4.0ch03:59,245,000', 'two copies'),
      laneCallout('M82_GCA_057925105', 'SL4.0ch03:59,268,000', 'three copies'),
    ],
  },
  {
    mode: 'url',
    name: 'pangenome/tomato_fw32_depth_rows',
    url: lgvSession(CONFIG, {
      assembly: 'SL4.0',
      loc: 'SL4.0ch03:59,150,001-59,315,000',
      tracks: [{ trackId: 'SL4.0-ITAG4.0', height: 130 }, 'SL4.0-fw32_depth'],
    }),
    readySelector: displayPainted('wiggle-display'),
    readyTimeout: 180000,
    viewportWidth: 1400,
    viewportHeight: 1600,
    // the rows' own shade says copies, so the callouts name the two ends of it
    // over the duplication, from the right flank
    annotations: [
      depthCallout('AilsaCraig', 'darkest: three copies'),
      depthCallout('BGV006454', 'palest: one copy'),
    ],
  },
  {
    mode: 'url',
    name: 'pangenome/tomato_fw32_ch03_sweeps',
    url: lgvSession(CONFIG, {
      assembly: 'SL4.0',
      loc: 'SL4.0ch03',
      highlight: [
        {
          ...DUPLICATION,
          color: 'rgba(35,112,205,0.25)',
          label: 'fw3.2',
        },
      ],
      tracks: ['SL4.0-lin360_sweeps', 'SL4.0-lin360_pi_ratio_100000'],
    }),
    readySelector: displayPainted('wiggle-display'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 460,
    annotations: [
      {
        type: 'text',
        text: 'fw3.2, inside sweep IS054',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'SL4.0-lin360_sweeps',
          loc: `${DUPLICATION.refName}:${DUPLICATION.start + 1}-${DUPLICATION.end}`,
          fracY: 0.22,
        },
        dx: -250,
        dy: 80,
      },
    ],
  },
]
