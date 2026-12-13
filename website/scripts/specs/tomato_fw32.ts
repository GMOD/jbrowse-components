import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession, sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// built by scripts/build_tomato_fw32_depth.sh
const CONFIG =
  'https://jbrowse.org/demos/pag_spikes/tomato/fw32_round3/config.json'

// Each lane spans 340 kb centred on its copies, as the build's default
// session places it, so a copy is as wide on every lane
const LANES = [
  { assembly: 'SL4.0', loc: 'SL4.0ch03:59061639-59401639' },
  { assembly: 'M82_MAS2.0', loc: 'chr3:58968882-59308882' },
  { assembly: 'SollycM82', loc: 'chr3:60665933-61005933' },
  { assembly: 'M82_GCA_040143505', loc: 'chr3:61301869-61641869' },
  { assembly: 'M82_GCA_057925105', loc: 'chr3:61597288-61937288' },
]

const DUPLICATION = {
  refName: 'SL4.0ch03',
  start: 59_206_417,
  end: 59_256_861,
  assemblyName: 'SL4.0',
}

export const tomatoFw32Specs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'tomato_fw32/m82_lanes',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: LANES.map(({ assembly, loc }) => ({
            assembly,
            loc,
            tracks: [`${assembly}-fw32_copies`],
          })),
          tracks: ['tomato_fw32_m82_lanes'],
          levelHeights: LANES.slice(1).map(() => 70),
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 1000,
  },
  {
    mode: 'url',
    name: 'tomato_fw32/depth_rows',
    url: lgvSession(CONFIG, {
      assembly: 'SL4.0',
      loc: 'SL4.0ch03:59,150,001-59,315,000',
      highlight: [{ ...DUPLICATION, color: 'rgba(35,112,205,0.08)' }],
      tracks: [
        { trackId: 'SL4.0-ITAG4.0', height: 130 },
        'SL4.0-lin360_pi_ratio_10000',
        'SL4.0-fw32_depth',
      ],
    }),
    readySelector: displayPainted('wiggle-display'),
    readyTimeout: 180000,
    viewportWidth: 1400,
    viewportHeight: 1800,
  },
  {
    mode: 'url',
    name: 'tomato_fw32/ch03_sweeps',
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
    viewportHeight: 560,
  },
]
