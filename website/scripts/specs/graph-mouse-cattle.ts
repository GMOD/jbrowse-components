import { sessionSpec } from '../screenshot-spec-helpers.ts'
import {
  cutNear,
  graphAndLanesDrawn,
  graphCutDrawn,
  graphTrack,
  local,
} from './graph-fixtures.ts'

import type {
  Annotation,
  ScreenshotSpec,
  SessionUrlSpec,
} from '../screenshot-spec-types.ts'

const CONFIG = local('test_data/graphgenomeview/pangenome_cattle.json')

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
  }
}

// A red callout with an arrow at a lane, named by its assembly, under a locus
// of the view; `alignY: 'top'` lands it where the band above the lane meets
// the lane's genes.
const callout = (
  text: string,
  trackId: string,
  loc: string,
  lane: string,
  dx: number,
  dy: number,
  alignY?: 'top',
): Annotation => ({
  type: 'text',
  text,
  leader: true,
  fontSize: 18,
  anchor: { trackId, lane, loc, ...(alignY ? { alignY } : {}) },
  dx,
  dy,
})

export const mouseCattleGraphSpecs: ScreenshotSpec[] = [
  // Graph, then genes directly over the lanes, so the two rows of gene glyphs
  // line up. Every assembly but yak has the 11 kb insertion Hereford lacks.
  {
    ...bovineLocusSpec(
      'pangenome/bovine_bola',
      'chr23:27,508,000-27,536,000',
      [bovineGraph(420, 28_000), bovineGenes(90), bovineLanes('hspa1a', 4)],
      1260,
    ),
    readySelector: graphAndLanesDrawn('bovine_lanes_hspa1a'),
    // Angus's lane, the first under the anchor's: its HSPA1A and HSPA1L sit
    // 11 kb further apart than ARS-UCD1.2's.
    annotations: [
      callout(
        'Extra 11 kb, in every lane',
        'bovine_lanes_hspa1a',
        'chr23:27,521,000',
        'ANG',
        130,
        -50,
      ),
    ],
  },
  // Simmental's lane holds the 37.5 kb allele, Hereford's (the anchor) 20.6 kb,
  // and Angus's, as every color-headed assembly's, part of one copy.
  {
    ...bovineLocusSpec(
      'pangenome/bovine_kit',
      'chr6:70,050,000-70,260,000',
      [bovineGraph(300, 210_000), bovineGenes(50), bovineLanes('kit', 2)],
      960,
    ),
    readySelector: graphAndLanesDrawn('bovine_lanes_kit'),
    // The white wedge between Simmental's lane and Angus's is the stretch
    // Angus lacks.
    annotations: [
      callout(
        'Angus lacks this stretch',
        'bovine_lanes_kit',
        'chr6:70,108,000',
        'ANG',
        100,
        5,
        'top',
      ),
    ],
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
    annotations: [
      {
        type: 'text',
        text: 'Gaur alone: 17 kb deletion',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: 'bovine_pangenome_vcf',
          row: 'Gaur',
          loc: 'chr5:98,600,000',
          // the 17 kb deletion; allele 1 is Angus's insertion
          genotype: '2',
        },
        dx: 260,
        dy: 80,
      },
      callout(
        "Gaur's lane skips both genes",
        'bovine_lanes_tas2r46',
        'chr5:98,596,000',
        'GAU',
        250,
        -30,
        'top',
      ),
    ],
  },
  // The curve finds BoLA on the whole chromosome, where no assembly has a change
  // large enough for the graph to draw; the graph is of the curve's peak.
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
          tracks: [{ trackId: 'bovine_bubble_score', height: 130 }],
        },
        {
          type: 'LinearGenomeView',
          id: 'bovine-chr23-bola-lgv',
          assembly: 'bosTau9',
          loc: 'chr23:25,500,000-27,000,000',
          // Drawn from the events file: this wide, the graph display goes to
          // the coarse tier only where it can't fold the assemblies' paths,
          // which `graphCutDrawn('fine')` waits past.
          tracks: [graphTrack('bovine_minigraph_walks', { height: 420 })],
        },
      ],
    }),
    readySelector: graphCutDrawn('fine'),
    readyTimeout: 300000,
    viewportWidth: 1400,
    viewportHeight: 930,
    annotations: [
      {
        type: 'text',
        text: 'BoLA',
        fontSize: 18,
        leader: true,
        anchor: {
          view: 0,
          trackId: 'bovine_bubble_score',
          loc: 'chr23:25,900,000',
          score: 203,
        },
        dx: -100,
        dy: 20,
      },
    ],
  },
]
