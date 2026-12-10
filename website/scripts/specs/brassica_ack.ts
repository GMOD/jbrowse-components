import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const BRASSICA_CONFIG = 'https://jbrowse.org/demos/brassica_ack/config.json'
const ARABIDOPSIS = 'GCF_000001735.4'
const BRAPA = 'GCF_000309985.3'

const ARABIDOPSIS_CHROMOSOMES = ['chr1', 'chr2', 'chr3', 'chr4', 'chr5']
const BRAPA_CHROMOSOMES = Array.from(
  { length: 10 },
  (_, i) => `chrA${String(i + 1).padStart(2, '0')}`,
)

// the blocks in their published order, so each keeps one color on every figure
const BY_BLOCK = {
  color: {
    field: 'ack_block',
    scale: { domain: 'ABCDEFGHIJKLMNOPQRSTUVWX'.split('') },
  },
}
const HAS_BLOCK = [{ field: 'ack_block', valid: true }]

export const brassicaAckSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'brassica_ack/dotplot',
    url: sessionSpec(BRASSICA_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          displayName: 'Arabidopsis thaliana against Brassica rapa',
          views: [
            {
              assembly: ARABIDOPSIS,
              displayedRegionNames: ARABIDOPSIS_CHROMOSOMES,
            },
            { assembly: BRAPA, displayedRegionNames: BRAPA_CHROMOSOMES },
          ],
          tracks: ['arabidopsis_brapa_ack'],
          encoding: BY_BLOCK,
          filter: HAS_BLOCK,
          lineWidth: 3,
          height: 760,
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 930,
  },
  {
    mode: 'url',
    name: 'brassica_ack/stack_chr4',
    url: sessionSpec(BRASSICA_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          displayName: 'Arabidopsis chr4 over its Brassica rapa copies',
          views: [
            { assembly: ARABIDOPSIS, displayedRegionNames: ['chr4'] },
            {
              assembly: BRAPA,
              displayedRegionNames: [
                'chrA01',
                'chrA03',
                'chrA08',
                'chrA04',
                'chrA02',
                'chrA09',
              ],
            },
          ],
          tracks: [['arabidopsis_brapa_ack']],
          encoding: BY_BLOCK,
          filter: HAS_BLOCK,
          mark: { interpolate: 'bump' },
          levelHeights: [420],
          collapseEmptyRows: true,
          offscreen: { show: false },
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 640,
  },
  {
    mode: 'url',
    name: 'brassica_ack/lanes_t_u',
    url: sessionSpec(BRASSICA_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: ARABIDOPSIS,
          loc: 'chr4:8,700,000-9,800,000',
          tracks: [
            `${ARABIDOPSIS}-ncbiRefSeq`,
            {
              trackId: 'arabidopsis_brapa_ack',
              type: 'MultiWaySyntenyDisplay',
              ribbons: { encoding: BY_BLOCK, filter: HAS_BLOCK },
              height: 640,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 1000,
  },
]
