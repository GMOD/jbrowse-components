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

// Each block's median gene on Arabidopsis chr4, in Mb, from
// arabidopsis_brapa.blocks: O 1.0, P 6.7, T 8.5, U 14.1. A collapsed row has
// no tracks area for a `loc` anchor, so each letter measures off the chr4
// label, which sits at ~1.56 Mb, on the 1400 px frame's ~74.7 px per Mb.
const BLOCK_LETTERS = [
  ['O', 1],
  ['P', 6.7],
  ['T', 8.5],
  ['U', 14.1],
] as const
const CHR4_PX_PER_MB = 74.7
const CHR4_LABEL_MB = 1.56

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
              regions: ARABIDOPSIS_CHROMOSOMES,
            },
            { assembly: BRAPA, regions: BRAPA_CHROMOSOMES },
          ],
          tracks: ['arabidopsis_brapa_ack'],
          // the page's fence: block U alone in color
          encoding: {
            color: {
              field: 'ack_block',
              scale: {
                domain: ['U'],
                range: ['#d62728'],
                unknown: 'lightgrey',
              },
            },
          },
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
    // arabidopsis_brapa.blocks: block U spans chr4 9.2-18.6 Mb and pairs 1,476
    // genes with chrA01, 895 with chrA03 and 698 with chrA08
    annotations: [
      ...['chrA01', 'chrA03', 'chrA08'].map(vLoc => ({
        type: 'box' as const,
        strokeWidth: 3,
        anchor: { hLoc: 'chr4:9,200,000-18,585,000', vLoc },
      })),
      {
        type: 'text',
        text: 'Block U: three copies in B. rapa',
        fontSize: 18,
        leader: true,
        anchor: {
          hLoc: 'chr4:9,200,000-18,585,000',
          vLoc: 'chrA08',
          alignX: 'left',
        },
        dx: -60,
      },
    ],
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
            { assembly: ARABIDOPSIS, regions: ['chr4'] },
            {
              assembly: BRAPA,
              regions: ['chrA01', 'chrA03', 'chrA08'],
            },
          ],
          tracks: [['arabidopsis_brapa_ack']],
          // at the default the blocks' ribbons read faint
          encoding: { ...BY_BLOCK, opacity: 0.5 },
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
    annotations: BLOCK_LETTERS.map(([letter, mb]) => ({
      type: 'text' as const,
      text: letter,
      fontSize: 18,
      leader: true,
      anchor: {
        selector: '[data-testid="refLabel-chr4"]',
        alignX: 'left' as const,
        alignY: 'bottom' as const,
        dx: Math.round(CHR4_PX_PER_MB * (mb - CHR4_LABEL_MB)),
        dy: 20,
      },
      dx: 25,
      dy: 60,
    })),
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
          // no RefSeq track: the lanes' top row draws the same genes
          tracks: [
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
    viewportHeight: 840,
    // T ends at ~9.04 Mb and U starts at ~9.2 Mb (arabidopsis_brapa.blocks);
    // each arrow lands on its block's ribbons just under the Arabidopsis row
    annotations: [
      ['Block T', 'chr4:8,960,000'],
      ['Block U', 'chr4:9,330,000'],
    ].map(([text, loc]) => ({
      type: 'text' as const,
      text,
      fontSize: 18,
      leader: true,
      anchor: { trackId: 'arabidopsis_brapa_ack', loc, fracY: 0.13 },
      dx: 40,
      dy: 60,
    })),
    // opening the isoform chip to shrink it selects the view, which marks its
    // title; the chip is hidden instead
    hideSelectors: [FLOATING_LEGEND, '[data-testid="track-control-isoform"]'],
  },
]
