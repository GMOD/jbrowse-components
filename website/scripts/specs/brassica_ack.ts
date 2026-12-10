import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const BRASSICA_CONFIG = 'https://jbrowse.org/demos/brassica_ack/config.json'
const ARABIDOPSIS = 'GCF_000001735.4'
const BRAPA = 'GCF_000309985.3'

export const brassicaAckSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'brassica_ack/stack',
    url: sessionSpec(BRASSICA_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          displayName: 'Arabidopsis thaliana over Brassica rapa',
          views: [
            {
              assembly: ARABIDOPSIS,
              displayedRegionNames: ['chr1', 'chr2', 'chr3', 'chr4', 'chr5'],
            },
            {
              assembly: BRAPA,
              displayedRegionNames: [
                'chrA01',
                'chrA02',
                'chrA03',
                'chrA04',
                'chrA05',
                'chrA06',
                'chrA07',
                'chrA08',
                'chrA09',
                'chrA10',
              ],
            },
          ],
          tracks: [['arabidopsis_brapa_ack']],
          encoding: { color: 'ack_block' },
          filter: [{ field: 'ack_block', valid: true }],
          mark: { interpolate: 'bump' },
          render: { antialias: false },
          levelHeights: [420],
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 800,
  },
  {
    mode: 'url',
    name: 'brassica_ack/lanes',
    url: sessionSpec(BRASSICA_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: ARABIDOPSIS,
          loc: 'chr4:7,400,000-11,000,000',
          tracks: [
            `${ARABIDOPSIS}-ncbiRefSeq`,
            {
              trackId: 'arabidopsis_brapa_ack',
              type: 'MultiWaySyntenyDisplay',
              ribbons: {
                encoding: { color: 'ack_block' },
                filter: [{ field: 'ack_block', valid: true }],
              },
              height: 600,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 900,
  },
]
