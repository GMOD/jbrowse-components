import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession, sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// tutorials/organelle_map.md fences this config's `mito_genes`, whose 250 px
// height keeps the ND6 and D-loop names that the 100 px default drops
const CONFIG = 'test_data/human_mito/config.json'

export const organelleMapSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'organelle_map/mito_ring',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'CircularView',
          assembly: 'human_mito',
          height: 780,
          legend: { show: true },
          tracks: ['mito_genes'],
        },
      ],
    }),
    readySelector: displayPainted('circular-ring-canvas'),
    readyTimeout: 60000,
    viewportWidth: 1000,
    viewportHeight: 900,
    // The ring draws its arcs on a canvas, so each callout anchors on the
    // name's leader line: the ring's callouts are in feature order, ND5 the
    // 27th and ND6 the 26th, and a leader's inner end, the corner of its
    // bounds nearest the ring's centre, is on the arc.
    annotations: [
      {
        type: 'text',
        text: 'reverse strand: ND6',
        fontSize: 18,
        leader: true,
        anchor: {
          selector: '[data-testid="ring-callouts"] > g:nth-child(26) polyline',
          alignX: 'right',
          alignY: 'bottom',
        },
        dx: 130,
        dy: 70,
      },
      {
        type: 'text',
        text: 'forward strand: ND5',
        fontSize: 18,
        leader: true,
        anchor: {
          selector: '[data-testid="ring-callouts"] > g:nth-child(27) polyline',
          alignX: 'right',
          alignY: 'bottom',
        },
        dx: 140,
        dy: 150,
      },
    ],
  },
  {
    mode: 'url',
    name: 'organelle_map/nd6_linear',
    url: lgvSession(CONFIG, {
      assembly: 'human_mito',
      loc: 'NC_012920.1:12,000-16,569',
      tracks: [{ trackId: 'mito_genes', height: 215 }],
    }),
    readyText: 'ND6',
    readyTimeout: 60000,
    viewportHeight: 440,
    annotations: [
      {
        type: 'text',
        text: 'The one protein gene on the reverse strand',
        fontSize: 18,
        leader: true,
        anchor: { trackId: 'mito_genes', feature: 'ND6' },
        dx: -330,
        dy: 30,
      },
    ],
  },
]
