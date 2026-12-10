import { sessionSpec } from '../screenshot-spec-helpers.ts'
import {
  cutNear,
  graphAndLanesDrawn,
  graphCutDrawn,
  graphTrack,
  local,
} from './graph-fixtures.ts'

import type {
  ScreenshotSpec,
  SessionUrlSpec,
} from '../screenshot-spec-types.ts'

const CONFIG = local('test_data/graphgenomeview/pangenome_nonhuman.json')

const bovineVariants = (height: number) => ({
  trackId: 'bovine_pangenome_vcf',
  height,
})

const bovineGenes = (height: number) => ({
  trackId: 'bosTau9_ncbiRefSeq_ucsc',
  height,
})

// Each locus's assemblies, each aligned to the one above by minimap2, built by
// scripts/build_bovine_lanes.sh; the track's rows.sort keeps that order.
const bovineLanes = (locus: string, lanes: number) => ({
  trackId: `bovine_lanes_${locus}`,
  type: 'MultiWaySyntenyDisplay',
  height: 90 * (lanes + 1),
})

const bovineGraph = (height: number, window: number) =>
  graphTrack('bovine_minigraph_walks', {
    layout: { mode: 'force', spread: 'compress' },
    nodes: { encoding: { color: { field: 'position' } } },
    height,
    data: { limits: { bp: cutNear(window) } },
  })

function bovineLocusSpec(
  name: string,
  loc: string,
  tracks: Record<string, unknown>[],
  viewportHeight: number,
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
  // Graph, then genes directly over the lanes, so the two rows of gene glyphs
  // line up. Every assembly but yak has the 11 kb insertion Hereford lacks.
  {
    ...bovineLocusSpec(
      'pangenome/bovine_bola',
      'chr23:27,508,000-27,536,000',
      [bovineGraph(420, 28_000), bovineGenes(90), bovineLanes('hspa1a', 4)],
      1400,
    ),
    readySelector: graphAndLanesDrawn('bovine_lanes_hspa1a'),
  },
  // Simmental's lane holds the 37.5 kb allele, Hereford's (the anchor) 20.6 kb,
  // and Angus's, as every color-headed assembly's, part of one copy.
  {
    ...bovineLocusSpec(
      'pangenome/bovine_kit',
      'chr6:70,050,000-70,260,000',
      [bovineGraph(300, 210_000), bovineGenes(50), bovineLanes('kit', 2)],
      1000,
    ),
    readySelector: graphAndLanesDrawn('bovine_lanes_kit'),
  },
  // Highland keeps Hereford's 17 kb, Angus adds 955 bp to it, and gaur's
  // deletion takes TAS2R46. The callset's matrix says which of all eleven
  // assemblies share each allele.
  {
    ...bovineLocusSpec(
      'pangenome/bovine_tas2r46',
      'chr5:98,575,000-98,615,000',
      [
        bovineGraph(320, 40_000),
        bovineVariants(220),
        bovineGenes(50),
        bovineLanes('tas2r46', 3),
      ],
      1300,
    ),
    readySelector: graphAndLanesDrawn('bovine_lanes_tas2r46'),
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
            graphTrack('bovine_minigraph_walks', { height: 260 }),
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
