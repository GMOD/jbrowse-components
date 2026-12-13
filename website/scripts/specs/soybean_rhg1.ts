import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec, trackMenuIcon } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type {
  ActionAnchor,
  ScreenshotAction,
  ScreenshotSpec,
} from '../screenshot-spec-types.ts'

// The PAG workshop's shared session; these spikes move to a permanent path
// before the page lands.
const CONFIG = 'https://jbrowse.org/demos/soybean/config.json'
const PAGE = 'tutorials/soybean_rhg1.md'
const WM82 = 'GCF_000004515.6'

const DEPTH_TRACK = pageTrack(PAGE, 'rhg1_read_depth')
const DEPTH_ID = DEPTH_TRACK.trackId

// GmSNAP18, inside Williams 82's one copy of the unit
// (chr18:1,630,829-1,662,049); the page names the same base.
const SORT_COLUMN: ActionAnchor = {
  trackId: DEPTH_ID,
  row: 'PI 598124 (Valliyodan 2016)',
  loc: 'chr18:1,645,500',
}

const SORT_ITEM = 'Sort rows by cn here'

const depthSession = sessionSpec(CONFIG, {
  sessionTracks: [DEPTH_TRACK],
  views: [
    {
      type: 'LinearGenomeView',
      assembly: WM82,
      loc: 'chr18:1,628,000-1,665,000',
      tracks: [
        { trackId: 'soybean_rhg1_copies_Wm82', height: 70 },
        { trackId: DEPTH_ID, height: 740 },
      ],
    },
  ],
})

const DEPTH_READY = displayPainted('mark-display')

const openSortMenu: ScreenshotAction[] = [
  { type: 'hover', anchor: SORT_COLUMN },
  { type: 'delay', ms: 800 },
  { type: 'rightclick', anchor: SORT_COLUMN },
  { type: 'waitForText', text: SORT_ITEM },
]

export const soybeanRhg1Specs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'soybean/rhg1_assemblies',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['soybean_rhg1_lanes'],
          levelHeights: [35, 35],
          views: [
            {
              assembly: 'Jack',
              loc: 'CM066140.1:1,629,547-1,757,532',
              tracks: [{ trackId: 'soybean_rhg1_copies_Jack', height: 66 }],
            },
            {
              assembly: 'Peking',
              loc: 'CM101198.1:1,709,059-1,837,044',
              tracks: [{ trackId: 'soybean_rhg1_copies_Peking', height: 82 }],
            },
            {
              assembly: WM82,
              loc: 'chr18:1,628,829-1,664,049',
              tracks: [
                { trackId: 'soybean_rhg1_copies_Wm82', height: 50 },
                { trackId: 'soybean_scn_kasp', height: 30 },
              ],
            },
          ],
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 760,
  },

  {
    mode: 'url',
    name: 'soybean/rhg1_depth_menu',
    url: depthSession,
    readySelector: DEPTH_READY,
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 1070,
    actions: openSortMenu,
    closeMenusAfter: false,
    annotations: [{ type: 'box', anchor: { text: SORT_ITEM } }],
  },

  {
    mode: 'url',
    name: 'soybean/rhg1_depth_sorted',
    url: depthSession,
    readySelector: DEPTH_READY,
    readyTimeout: 300000,
    viewportWidth: 1600,
    viewportHeight: 1000,
    actions: [
      ...openSortMenu,
      { type: 'click', text: SORT_ITEM },
      { type: 'waitForAppSettled' },
      trackMenuIcon(DEPTH_ID),
      { type: 'click', text: 'Edit colors/arrangement...' },
      { type: 'waitForText', text: 'Color by' },
      {
        type: 'click',
        selector: '.MuiSelect-select[role="combobox"][aria-labelledby]',
      },
      { type: 'click', selector: 'li[data-value="type"]' },
      { type: 'waitForAppSettled' },
    ],
  },

  {
    mode: 'url',
    name: 'soybean/rhg1_chip',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: WM82,
          loc: 'chr18:630,829-2,662,049',
          tracks: [
            { trackId: 'soybean_rhg1_chip', height: 480 },
            { trackId: 'soybean_rhg1_chip_fst_typed', height: 100 },
            { trackId: 'soybean_rhg1_chip_ld', height: 300 },
          ],
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 1100,
  },

  {
    mode: 'url',
    name: 'soybean/rhg4',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          tracks: ['soybean_rhg4_lanes'],
          levelHeights: [45],
          views: [
            {
              assembly: 'Peking',
              loc: 'CM101188.1:8,462,408-8,554,246',
              tracks: [{ trackId: 'soybean_rhg4_copies_Peking', height: 40 }],
            },
            {
              assembly: WM82,
              loc: 'chr8:8,345,470-8,385,174',
              tracks: [
                { trackId: 'soybean_rhg4_copies_Wm82', height: 30 },
                { trackId: 'soybean_rhg4_genes', height: 60 },
                { trackId: 'soybean_scn_kasp', height: 30 },
                { trackId: 'soybean_rhg4_depth', height: 740 },
              ],
            },
          ],
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1280,
    viewportHeight: 1350,
  },
]
