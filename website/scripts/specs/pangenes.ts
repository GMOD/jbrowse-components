import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// built by scripts/build_arabidopsis_pangenes.sh
const PANGENES_CONFIG =
  'https://jbrowse.org/demos/arabidopsis_pangenes/config.json'

// RPS5 (AT1G12220) and its core neighbours on Col-0, starting in the
// intergenic gap at 4,112,656-4,118,278 so the row labels cover no gene, and
// ending in the one at 4,167,833-4,174,503 so the keys cover no label
const RPS5_LOC = 'Chr1:4,114,500-4,174,000'

// ends in the gap at 4,167,833-4,174,503, so both keys sit over no gene and
// no ribbon
const RPS5_LANES_LOC = 'Chr1:4,128,000-4,174,000'

// carriers first, then the accessions lacking RPS5, so like lanes sit together
const RPS5_LANES = [
  'Sq-1',
  'Fly2-2',
  'Qar-8a',
  'Tnz-1',
  'KBS-Mac-74',
  'Nyl-7',
  'IP-Gra-0',
  'Taz-0',
]

const RPS5_CARRIERS = [
  'Col-0.6909',
  'Sq-1',
  'TueWa1-2',
  'HSm',
  'Fly2-2',
  'T690',
  'IP-Ven-0',
  'Qar-8a',
  'Noveg-3',
  'Areeiro-1',
  'ET-86.4',
  'Rabacal-1',
  'Tnz-1',
  '10015',
]

const RPS5_LACKING = [
  'KBS-Mac-74',
  'Stiav-1',
  'Nyl-7',
  'TRA-01',
  'Angit-1',
  'Lerik1-4',
  'IP-Cum-1',
  'IP-Pva-1',
  'IP-Gra-0',
  '35-1',
  '85-3',
  'Elh-2',
  'Taz-0',
]

const STACK = ['Col-0.6909', 'Sq-1', 'Nyl-7', 'Tnz-1']

export const pangenesSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'pangenes/rps5_lanes',
    url: sessionSpec(PANGENES_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'Col-0.6909',
          loc: RPS5_LANES_LOC,
          tracks: [
            'Col-0.6909_pangenes',
            {
              trackId: 'pangenes_1001g',
              rows: { kept: RPS5_LANES, sort: RPS5_LANES },
              // the gene track's key above decodes the same colours; this
              // one sat on the Sq-1 and Fly2-2 lanes
              legend: { show: false },
              height: 560,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 920,
    annotations: [
      {
        type: 'text',
        text: 'no RPS5 from here down',
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'pangenes_1001g',
          lane: 'KBS-Mac-74',
          // where KBS-Mac-74's AT1G12210 meets its AT1G12230, closed up
          // over the missing RPS5
          loc: 'Chr1:4,148,800',
          fracY: 0,
        },
        dx: 200,
        dy: -20,
      },
    ],
  },

  {
    mode: 'url',
    name: 'pangenes/rps5_matrix',
    url: sessionSpec(PANGENES_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'Col-0.6909',
          loc: RPS5_LOC,
          tracks: [
            'Col-0.6909_pangenes',
            {
              trackId: 'pangenes_pav',
              rows: {
                field: 'sample',
                sort: [...RPS5_CARRIERS, ...RPS5_LACKING],
              },
              height: 420,
            },
          ],
        },
      ],
    }),
    readyText: 'Taz-0',
    readySelector: displayPainted('mark-display'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 780,
    // RPS5's column, in the RPS5_LACKING block; the pill sits right of the
    // last gene column, where the matrix is empty
    annotations: [
      {
        type: 'text',
        text: 'these 13 lack RPS5',
        fontSize: 15,
        leader: true,
        anchor: {
          trackId: 'pangenes_pav',
          row: 'Angit-1',
          loc: 'Chr1:4,150,500',
        },
        dx: 380,
        dy: 0,
      },
    ],
  },

  {
    mode: 'url',
    name: 'pangenes/chr5_stack',
    url: sessionSpec(PANGENES_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: STACK.map(assembly => ({ assembly, loc: 'Chr5' })),
          tracks: ['pangenes_1001g'],
          encoding: {
            color: {
              field: 'pangene',
              scale: { domain: ['dispensable'], range: ['#e6550d'] },
            },
            opacity: 0.9,
          },
          filter: [{ field: 'pangene', equal: 'dispensable' }],
          // one color, which the caption names; the key would also list the
          // core genes the filter hides
          legend: { show: false },
          collapseEmptyRows: true,
          levelHeights: STACK.slice(1).map(() => 170),
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 180000,
    viewportWidth: 1400,
    viewportHeight: 760,
    // a box over the span on Col-0's ruler, and the pill pointing at it
    annotations: [
      {
        type: 'box',
        strokeWidth: 3,
        anchor: { view: [0, 0], loc: 'Chr5:10,000,000-16,000,000' },
      },
      {
        type: 'text',
        text: 'densest from 10 to 16 Mb',
        fontSize: 16,
        leader: true,
        anchor: {
          view: [0, 0],
          loc: 'Chr5:16,000,000',
          alignY: 'bottom',
        },
        dx: 250,
        dy: 80,
      },
    ],
  },
]
