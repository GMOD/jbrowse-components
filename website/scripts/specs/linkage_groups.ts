import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const ODP_CONFIG = 'https://jbrowse.org/demos/odp_linkage_groups/config.json'

const HIDE_LEGEND = {
  type: 'click',
  selector: '[aria-label="Hide legend"]',
} as const

const A1A_BLOCK = { hLoc: 'RES2', vLoc: 'EMU19' }

export const linkageGroupsSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'linkage_groups/alg_dotplot_res_emu',
    url: sessionSpec(ODP_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          displayName: 'Rhopilema (jellyfish) vs Ephydatia (sponge)',
          views: [{ assembly: 'RES' }, { assembly: 'EMU', regions: ['EMU*'] }],
          tracks: ['RES_EMU'],
          encoding: { color: 'gene_group' },
          autoDiagonalize: true,
          lineWidth: 4,
          height: 860,
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 120000,
    viewportWidth: 900,
    viewportHeight: 1030,
    clicksChange: 'close the legend',
    actions: [HIDE_LEGEND],
    annotations: [
      { type: 'box', anchor: A1A_BLOCK },
      {
        type: 'text',
        text: 'One group, one chromosome in each animal',
        fontSize: 18,
        leader: true,
        // right of the diagonal, over the grey dots of the EMU7 row
        anchor: { ...A1A_BLOCK, alignY: 'top' },
        dx: 230,
        dy: -70,
      },
    ],
  },
  {
    mode: 'url',
    name: 'linkage_groups/alg_fusions',
    url: sessionSpec(ODP_CONFIG, {
      views: [
        {
          type: 'DotplotView',
          displayName: 'Two fusions, one in each genome',
          views: [
            {
              assembly: 'RES',
              regions: ['RES10', 'RES11', 'RES15'],
            },
            {
              assembly: 'EMU',
              regions: ['EMU5', 'EMU2', 'EMU23'],
            },
          ],
          tracks: ['RES_EMU'],
          encoding: { color: 'gene_group' },
          filter: [{ field: 'gene_group', valid: true }],
          lineWidth: 6,
          height: 700,
        },
      ],
    }),
    readySelector: displayPainted('dotplot_webgl_canvas'),
    readyTimeout: 120000,
    viewportWidth: 900,
    viewportHeight: 870,
    // Both pills sit in the empty cells right of RES10.
    annotations: [
      {
        type: 'text',
        text: 'RES10: J1 and Qa, fused in the jellyfish',
        fontSize: 17,
        leader: true,
        // the corner where RES10's J1 (EMU5) and Qa (EMU2) dots meet
        anchor: {
          hLoc: 'RES10',
          vLoc: 'EMU2',
          alignX: 'right',
          alignY: 'bottom',
        },
        dx: 60,
        dy: 80,
      },
      {
        type: 'text',
        text: 'EMU23: J2 and K, fused in the sponge',
        fontSize: 17,
        leader: true,
        anchor: { vLoc: 'EMU23', alignY: 'bottom' },
        dx: 0,
        dy: 70,
      },
    ],
  },
  {
    mode: 'url',
    name: 'linkage_groups/alg_stack',
    url: sessionSpec(ODP_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          displayName: 'Comb jellies, jellyfish, amphioxus, sponges',
          views: [
            { assembly: 'BIN', regions: ['BIN*'] },
            { assembly: 'HCA', regions: ['HCA*'] },
            { assembly: 'RES', regions: ['RES*'] },
            { assembly: 'BFL', regions: ['BFL*'] },
            { assembly: 'EMU', regions: ['EMU*'] },
            { assembly: 'CLAa', regions: ['CLA*_hapA'] },
          ],
          tracks: [
            ['BIN_HCA'],
            ['RES_HCA'],
            ['RES_BFL'],
            ['BFL_EMU'],
            ['EMU_CLAa'],
          ],
          encoding: {
            color: 'gene_group',
            opacity: {
              field: 'break_FET',
              scale: { type: 'threshold', domain: [0.05], range: [0.8, 0.15] },
            },
          },
          filter: [{ field: 'gene_group', valid: true }],
          autoDiagonalize: true,
          // the jellyfish row, whose chromosomes are the linkage groups; any
          // other anchor orders the jellyfish off its neighbour
          diagonalizeAnchorRow: 2,
          mark: { interpolate: 'bump' },
          render: { antialias: false },
          levelHeights: [130, 130, 130, 130, 130],
          collapseEmptyRows: true,
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 944,
    clicksChange: 'close the legend',
    actions: [HIDE_LEGEND],
    // One callout per side of the contrast: the comb-jelly band, where every
    // bundle carries many groups, and the solid blue group running from
    // jellyfish RES14 into amphioxus BFL4. By refLabel testid: a collapsed
    // row has no tracks area for a `loc` anchor.
    annotations: [
      {
        type: 'text',
        text: 'Comb jellies: each chromosome mixes many groups',
        fontSize: 17,
        maxWidth: 600,
        leader: true,
        anchor: {
          selector: '[data-testid="refLabel-HCA9"]',
          alignY: 'top',
          dy: -55,
        },
        dx: 60,
        dy: -20,
      },
      {
        type: 'text',
        text: 'Jellyfish down: one group, one chromosome',
        fontSize: 17,
        maxWidth: 600,
        leader: true,
        anchor: {
          selector: '[data-testid="refLabel-BFL4"]',
          alignX: 'left',
          alignY: 'top',
          dx: 25,
          dy: -60,
        },
        dx: -60,
        dy: -10,
      },
    ],
  },
]
