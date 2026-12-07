// Spike: the graph track beside multi-way synteny lanes of a few haplotypes,
// in place of the multi-sample genotype matrix, at three SV loci. Each is
// the lanes arm of a before/after pair; the before arm is the published
// figure named in its comment.
import { displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { PORTAL_CONFIG } from './genomes_pangenome.ts'
import { GRAPH_DRAWN, cutNear, graphTrack, local } from './graph-fixtures.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const NONHUMAN_CONFIG = local(
  'test_data/graphgenomeview/pangenome_nonhuman.json',
)

const lanesSettled = (trackId: string) =>
  `body:has(${GRAPH_DRAWN}) [data-testid$="-${trackId}"] ${displaySettled('multiway-synteny-display')}`

// pangenome/worm_peel1. ce11 holds N2's 19,114 bp element (zeel-1 and
// peel-1); CB4856, DL238 and QX1211 each carry their own allele of 1.3 to
// 2.6 kb in its place, and each has Liftoff genes on its lane.
const WORM_LANES = ['CB4856', 'DL238', 'QX1211']
const wormPeel1Lanes: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/spike_worm_peel1_lanes',
  url: sessionSpec(NONHUMAN_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        id: 'spike-worm-peel1-lanes',
        assembly: 'ce11',
        loc: 'chrI:2,336,001-2,360,000',
        highlight: [
          {
            assemblyName: 'ce11',
            refName: 'chrI',
            start: 2_338_603,
            end: 2_357_717,
            label: "N2's 19 kb element",
          },
        ],
        tracks: [
          { trackId: 'ce11_ncbiRefSeq_ucsc', height: 90 },
          graphTrack('celegans_minigraph_graph', {
            layout: { mode: 'force', spread: 'compress' },
            nodes: { encoding: { color: { field: 'position' } } },
            height: 330,
            data: { limits: { bp: cutNear(24_000) } },
          }),
          {
            trackId: 'celegans_minigraph_walks',
            type: 'MultiWaySyntenyDisplay',
            rows: { sort: WORM_LANES, kept: WORM_LANES },
            height: 90 * (WORM_LANES.length + 1),
          },
        ],
      },
    ],
  }),
  readySelector: lanesSettled('celegans_minigraph_walks'),
  readyTimeout: 300000,
  viewportWidth: 1400,
  viewportHeight: 1200,
  tooltip: 'hide',
}

// pangenome/hprc_graph_vs_callset. GRCh38 is a DR15 haplotype carrying
// HLA-DRB5. By their CAT genes: HG00097#1 carries DRB5 too, HG00099#1 DRB3
// instead, HG01960#1 DRB4, and NA20809#2 (the page's launch haplotype)
// none of the three. DRB1 to the right is in every lane.
const DRB_LANES = ['HG00097#1', 'HG00099#1', 'HG01960#1', 'NA20809#2']
const DRB_LOC = 'chr6:32,480,001-32,600,000'
const hprcDrb5Lanes: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/spike_hprc_drb5_lanes',
  url: sessionSpec(PORTAL_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        id: 'spike-hprc-drb5-lanes',
        assembly: 'hg38',
        loc: DRB_LOC,
        highlight: [
          {
            assemblyName: 'hg38',
            refName: 'chr6',
            start: 32_517_353,
            end: 32_530_287,
            label: 'HLA-DRB5',
          },
        ],
        tracks: [
          {
            trackId: 'hg38_ncbiRefSeq_ucsc',
            geneGlyphMode: 'representative',
            displayMode: 'compact',
            height: 60,
          },
          graphTrack('hprc_minigraph_segments', {
            layout: { mode: 'force', engine: 'stress' },
            nodes: { encoding: { color: { field: 'position' } } },
            height: 420,
            data: { limits: { bp: cutNear(120_000) } },
          }),
          {
            trackId: 'hprc_v2_1_walk_lanes',
            type: 'MultiWaySyntenyDisplay',
            rows: { sort: DRB_LANES, kept: DRB_LANES },
            height: 90 * (DRB_LANES.length + 1),
          },
        ],
      },
    ],
  }),
  readySelector: lanesSettled('hprc_v2_1_walk_lanes'),
  readyTimeout: 360000,
  viewportWidth: 1400,
  viewportHeight: 1340,
  tooltip: 'hide',
}

// pangenome/bovine_tas2r46. The bovine walk file read as lanes: Hereford
// (bosTau9) and Highland keep the 17 kb between the two TAS2R46 copies,
// Angus and Brahman take the 955 bp path the matrix colours blue, and Gaur
// lacks it. These assemblies have no gene annotations, so the lanes draw no
// genes.
const BOVINE_WALK_LANES = {
  type: 'GraphTrack',
  trackId: 'spike_bovine_walk_lanes',
  name: 'Bovine assemblies as haplotype lanes, read from the walk file',
  assemblyNames: ['bosTau9'],
  adapter: {
    type: 'GfaWalksSyntenyAdapter',
    walksUri:
      'https://jbrowse.org/demos/bovine_pangenome/bovine-arsucd12-minigraph.bosTau9',
    assemblyNames: ['bosTau9'],
    assemblyNameToPanSN: { bosTau9: 'bosTau9#0' },
  },
  displays: [
    {
      type: 'MultiWaySyntenyDisplay',
      displayId: 'spike_bovine_walk_lanes-MultiWaySyntenyDisplay',
    },
  ],
}
const BOVINE_LANES = ['HIG#0', 'ANG#0', 'BRA#0', 'GAU#0']
const bovineTas2r46Lanes: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/spike_bovine_tas2r46_lanes',
  url: sessionSpec(NONHUMAN_CONFIG, {
    sessionTracks: [BOVINE_WALK_LANES],
    views: [
      {
        type: 'LinearGenomeView',
        id: 'spike-bovine-tas2r46-lanes',
        assembly: 'bosTau9',
        loc: 'chr5:98,575,000-98,615,000',
        tracks: [
          { trackId: 'bosTau9_ncbiRefSeq_ucsc', height: 90 },
          graphTrack('bovine_minigraph_walks', {
            layout: { mode: 'force', spread: 'compress' },
            nodes: { encoding: { color: { field: 'position' } } },
            height: 320,
            data: { limits: { bp: cutNear(40_000) } },
          }),
          {
            trackId: BOVINE_WALK_LANES.trackId,
            type: 'MultiWaySyntenyDisplay',
            rows: { sort: BOVINE_LANES, kept: BOVINE_LANES },
            height: 80 * (BOVINE_LANES.length + 1),
          },
        ],
      },
    ],
  }),
  readySelector: lanesSettled(BOVINE_WALK_LANES.trackId),
  readyTimeout: 300000,
  viewportWidth: 1400,
  viewportHeight: 1060,
  tooltip: 'hide',
}

export const spikeSvLanesSpecs: ScreenshotSpec[] = [
  wormPeel1Lanes,
  hprcDrb5Lanes,
  bovineTas2r46Lanes,
]
