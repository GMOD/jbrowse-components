import { sessionSpec } from '../screenshot-spec-helpers.ts'
import {
  GRAPH_DRAWN,
  cutNear,
  graphCutDrawn,
  graphTrack,
  local,
} from './graph-fixtures.ts'

import type {
  ScreenshotSpec,
  SessionUrlSpec,
} from '../screenshot-spec-types.ts'

const CONFIG = local('test_data/graphgenomeview/pangenome_nonhuman.json')

// Mouse's densest bubble that fits the cut: one `cn` 524 row over 44 kb,
// inside one Dock2 intron, so the figure claims nothing coding.
const DOCK2_LOC = 'chr11:34,516,044-34,560,497'

// Force: this single 524-segment bubble is the page's counterexample to its
// "check the counts before the force layout" note. The other windows are
// chains.
const dock2Spec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/mouse_dock2',
  url: sessionSpec(CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'mm39',
        loc: DOCK2_LOC,
        tracks: [
          {
            trackId: 'mm39_ncbiRefSeq_ucsc',
            height: 48,
          },
          {
            trackId: 'mouse_minigraph_bubbles',
            type: 'LinearBasicDisplay',
            height: 52,
          },
          graphTrack('mouse_minigraph_walks', {
            layout: { mode: 'force', engine: 'stress' },
            data: { limits: { bp: cutNear(44_453) } },
            height: 600,
            nodes: { encoding: { color: { field: 'position' } } },
            bubbles: { show: true },
          }),
        ],
      },
    ],
  }),
  readySelector: GRAPH_DRAWN,
  readyTimeout: 300000,
  viewportWidth: 1400,
  viewportHeight: 1040,
  tooltip: 'hide',
  annotations: [
    {
      type: 'text',
      text: 'C57BL/6J, the reference',
      fontSize: 18,
      leader: true,
      anchor: { graphNode: '110010677~110010688+' },
      dx: 40,
      dy: 150,
    },
    {
      type: 'text',
      text: 'repeat sequence mm39 lacks',
      fontSize: 18,
      leader: true,
      anchor: { graphNode: 'ins:110010732:2826:110010735+' },
      dx: 260,
      dy: -200,
    },
  ],
}

const bovineVariants = (height: number) => ({
  trackId: 'bovine_pangenome_vcf',
  height,
})

const bovineGenes = {
  trackId: 'bosTau9_ncbiRefSeq_ucsc',
  height: 90,
}

const bovineOmia = {
  trackId: 'omia_cattle_variants',
  height: 60,
}

function bovineLocusSpec(
  name: string,
  loc: string,
  tracks: Record<string, unknown>[],
  viewportHeight: number,
  view: Record<string, unknown> = {},
): SessionUrlSpec {
  return {
    mode: 'url',
    name,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          id: `${name.replace('/', '-')}-lgv`,
          assembly: 'bosTau9',
          loc,
          tracks,
          ...view,
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1400,
    viewportHeight,
    tooltip: 'hide',
  }
}

export const mouseCattleGraphSpecs: ScreenshotSpec[] = [
  dock2Spec,
  // The highlight is the 212 bp OMIA says the allele duplicates.
  bovineLocusSpec(
    'pangenome/bovine_polled',
    'chr1:2,428,800-2,429,800',
    [bovineOmia, bovineVariants(260)],
    600,
    {
      highlight: [
        {
          refName: 'chr1',
          start: 2429108,
          end: 2429320,
          label: 'Duplicated in Celtic polled',
          color: 'rgba(255,193,7,0.30)',
        },
      ],
    },
  ),
  // 300 fits the key's SV type, genotype and lineage rows beside the rows.
  {
    ...bovineLocusSpec(
      'pangenome/bovine_kit',
      'chr6:70,080,000-70,180,000',
      [
        bovineGenes,
        bovineVariants(300),
        graphTrack('bovine_minigraph_segments', {
          layout: { mode: 'force', spread: 'compress' },
          nodes: { encoding: { color: { field: 'position' } } },
          height: 240,
          data: { limits: { bp: cutNear(100_000) } },
        }),
      ],
      1000,
    ),
    readySelector: GRAPH_DRAWN,
  },
  {
    ...bovineLocusSpec(
      'pangenome/bovine_tas2r46',
      'chr5:98,575,000-98,615,000',
      [
        bovineGenes,
        bovineVariants(300),
        graphTrack('bovine_minigraph_segments', {
          layout: { mode: 'force', spread: 'compress' },
          nodes: { encoding: { color: { field: 'position' } } },
          height: 320,
          data: { limits: { bp: cutNear(40_000) } },
        }),
      ],
      1060,
    ),
    readySelector: GRAPH_DRAWN,
    annotations: [
      {
        type: 'text',
        text: 'deleted in gaur',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'bovine_pangenome_vcf',
          loc: 'chr5:98,600,000',
          row: 'Gaur',
        },
        dx: 60,
        dy: -120,
      },
    ],
  },
  {
    ...bovineLocusSpec(
      'pangenome/bovine_bola',
      'chr23:27,508,000-27,536,000',
      [
        bovineGenes,
        bovineVariants(300),
        graphTrack('bovine_minigraph_segments', {
          layout: { mode: 'force', spread: 'compress' },
          nodes: { encoding: { color: { field: 'position' } } },
          height: 600,
          data: { limits: { bp: cutNear(28_000) } },
        }),
      ],
      1330,
    ),
    readySelector: GRAPH_DRAWN,
  },
  {
    mode: 'url',
    name: 'pangenome/bovine_whole_chromosome',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          id: 'bovine-chr23-lgv',
          assembly: 'bosTau9',
          loc: 'chr23',
          tracks: [
            'bosTau9_ncbiRefSeq_ucsc',
            'bovine_bubble_score',
            // Past the adapter's aboveBpPerPx, the graph display cuts the
            // coarse tier; the feature display reads only the fine pair.
            graphTrack('bovine_minigraph_segments', { height: 260 }),
          ],
        },
      ],
    }),
    readySelector: graphCutDrawn('coarse'),
    readyTimeout: 300000,
    viewportWidth: 1400,
    viewportHeight: 760,
    tooltip: 'hide',
    annotations: [
      {
        type: 'text',
        text: 'BoLA',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'bovine_bubble_score',
          loc: 'chr23:25,900,000',
          fracY: 0.15,
        },
        dx: -100,
        dy: -10,
      },
    ],
  },
]
