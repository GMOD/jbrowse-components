import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { lgvSession } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// built by scripts/build_tomato_fw32_depth.sh and build_tomato_fw32_lanes.sh
const CONFIG = 'https://jbrowse.org/demos/tomato/config.json'

const DUPLICATION = {
  refName: 'SL4.0ch03',
  start: 59_206_417,
  end: 59_256_861,
  assemblyName: 'SL4.0',
}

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
  },
  {
    mode: 'url',
    name: 'pangenome/tomato_fw32_depth_rows',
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
  },
]
