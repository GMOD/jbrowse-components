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

// each block's color comes from the table's color column
const BY_BLOCK = { color: 'ack_block' }
const HAS_BLOCK = [{ field: 'ack_block', valid: true }]

// The floating key sits at the plot's, band's or lane's top right, over
// pairs; the captions name the colors instead
const FLOATING_LEGEND = '[data-testid="floating-legend"]'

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
    hideSelectors: [FLOATING_LEGEND],
  },
  {
    mode: 'url',
    name: 'brassica_ack/stack_chr4',
    url: sessionSpec(BRASSICA_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          displayName: 'Arabidopsis chr4 over three Brassica rapa copies',
          views: [
            { assembly: ARABIDOPSIS, displayedRegionNames: ['chr4'] },
            {
              assembly: BRAPA,
              displayedRegionNames: ['chrA01', 'chrA03', 'chrA08'],
            },
          ],
          tracks: [['arabidopsis_brapa_ack']],
          encoding: BY_BLOCK,
          filter: HAS_BLOCK,
          mark: { interpolate: 'bump' },
          levelHeights: [420],
          collapseEmptyRows: true,
          autoDiagonalize: true,
          offscreen: { show: false },
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 640,
    hideSelectors: [FLOATING_LEGEND],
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
    // opening the isoform chip to shrink it selects the view, which marks its
    // title; the chip is hidden instead
    hideSelectors: [FLOATING_LEGEND, '[data-testid="track-control-isoform"]'],
  },
]
