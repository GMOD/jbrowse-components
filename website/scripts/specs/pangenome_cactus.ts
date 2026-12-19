import { displayPainted } from '@jbrowse/browser-test-utils'

import {
  PARK_CURSOR,
  displayReady,
  sessionSpec,
} from '../screenshot-spec-helpers.ts'
import {
  ECOLI_AVA_STACK_HEIGHT,
  ECOLI_AVA_STACK_WIDTH,
  ECOLI_DEMO_BASE,
  ECOLI_AVA_INVERSION_CALLOUT,
  ecoliAvaStack,
  ecoliPageTrack,
} from './demoBase.ts'
import {
  STRAINS_PER_SEGMENT_DISPLAY,
  GRAPH_DRAWN,
  cutNear,
  graphTrack,
  local,
} from './graph-fixtures.ts'
import { pageFenceText } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// ECOLI_DEMO_BASE lets a rebuilt but not yet uploaded demo render these too.
const CONFIG = `${ECOLI_DEMO_BASE}/config.json`

// The graph figure loads a fixture so a demo config edit cannot change it.
// After a demo redeploy, render it once with CONFIG and no session tracks to
// check the reader's path.
const GRAPH_CONFIG = local('test_data/graphgenomeview/config.json')

const CACTUS_DOC = 'tutorials/pangenome_cactus.md'
const MC_SEGMENTS_TRACK = 'ecoli_cactus_segments'
const MC_SEGMENTS_SESSION_TRACK = ecoliPageTrack(CACTUS_DOC, MC_SEGMENTS_TRACK)

const MC_CARRIAGE_TRACK = 'ecoli_cactus_carriage'
const MC_CARRIAGE_SESSION_TRACK = ecoliPageTrack(CACTUS_DOC, MC_CARRIAGE_TRACK)

const MC_MAF_TRACK = 'ecoli_cactus_maf'
const MC_MAF_SESSION_TRACK = ecoliPageTrack(CACTUS_DOC, MC_MAF_TRACK)

// The graph's own variants (`vg deconstruct`), one row per strain: what says
// which strains take which path through a bubble the graph lane draws. Written
// out rather than read off the page: its fence names the build's
// `mc/ecoli.vcf.gz`, which the hosted demo serves as `ecoli_cactus.vcf.gz`.
const MC_VARIANTS_TRACK = 'ecoli_cactus_variants'
const MC_VARIANTS_SESSION_TRACK = {
  type: 'VariantTrack',
  trackId: MC_VARIANTS_TRACK,
  name: 'MC graph: pangenome variants (vs K12)',
  assemblyNames: ['K12'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: `${ECOLI_DEMO_BASE}/ecoli_cactus.vcf.gz`,
    csi: true,
  },
}
// Four haploid rows; the caption, not the key, decodes the colors.
const MC_GENOTYPE_BAND = {
  trackId: MC_VARIANTS_TRACK,
  type: 'LinearVariantDisplay',
  rows: 'haplotype',
  legend: { show: false },
  height: 100,
}

const K12_GENES_SESSION_TRACK = {
  type: 'FeatureTrack',
  trackId: 'K12_genes',
  name: 'K12 genes',
  assemblyNames: ['K12'],
  adapter: {
    type: 'Gff3TabixAdapter',
    gffGzLocation: { uri: `${ECOLI_DEMO_BASE}/K12.gff.gz` },
    index: {
      location: { uri: `${ECOLI_DEMO_BASE}/K12.gff.gz.csi` },
      indexType: 'CSI',
    },
  },
}

// Segment 258882 (chr:1,978,494-1,979,270) is K12-only, and both its anchors
// sit inside this window, so the bubble closes in frame. A rebuilt graph
// renumbers it; `probe-graph-nodes.ts` prints the cut's ids.
const IS1_WINDOW = 'chr:1,978,100-1,979,700'
const IS1_HIGHLIGHT = {
  refName: 'chr',
  start: 1978494,
  end: 1979270,
  label: 'IS1',
  color: 'rgba(120,120,120,0.10)',
}

export const pangenomeCactusSpecs: ScreenshotSpec[] = [
  // Genes grey: at the default goldenrod they read as graph nodes. An anchored
  // layout draws the private arm flat against the backbone.
  {
    mode: 'url',
    name: 'pangenome_cactus/graph_bubble',
    url: sessionSpec(GRAPH_CONFIG, {
      sessionTracks: [
        K12_GENES_SESSION_TRACK,
        MC_SEGMENTS_SESSION_TRACK,
        MC_CARRIAGE_SESSION_TRACK,
        MC_MAF_SESSION_TRACK,
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: IS1_WINDOW,
          highlight: [IS1_HIGHLIGHT],
          tracks: [
            {
              trackId: 'K12_genes',
              height: 60,
              encoding: { color: { value: 'rgb(130,130,130)' } },
              // Drops the IS1's unnamed record, which draws as the widest box.
              filter: [{ field: 'type', equal: 'gene' }],
            },
            {
              trackId: MC_CARRIAGE_TRACK,
              type: 'LinearBasicDisplay',
              collapsed: true,
              ...STRAINS_PER_SEGMENT_DISPLAY,
              // the caption decodes red; the five-entry key needed 150 px over
              // one strip
              legend: { show: false },
              height: 40,
            },
            { trackId: MC_MAF_TRACK, height: 130 },
            graphTrack(MC_SEGMENTS_TRACK, {
              layout: { mode: 'force' },
              // the drawing and the callout above it fill ~280 px
              height: 310,
              nodes: { encoding: { color: { field: 'position' } } },
              // On, bubbles draw a SNP halo on every backbone joint.
              bubbles: { show: false },
              // Wider braids the drawing.
              data: { limits: { bp: cutNear(1600) } },
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 870,
    tooltip: 'hide',
    // The node's top edge, so the arrowhead clears the insA5 label under it.
    annotations: [
      {
        type: 'text',
        text: 'IS1: K12 alone carries it',
        fontSize: 18,
        leader: true,
        anchor: { graphNode: '258882', alignY: 'top' },
        // further right, the label covers the legend's last lines
        dx: 20,
        dy: -70,
      },
    ],
  },

  {
    mode: 'url',
    name: 'pangenome_cactus/synteny',
    url: sessionSpec(CONFIG, {
      views: [ecoliAvaStack('ecoli_cactus_ava')],
    }),
    viewportWidth: ECOLI_AVA_STACK_WIDTH,
    viewportHeight: ECOLI_AVA_STACK_HEIGHT,
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    annotations: [ECOLI_AVA_INVERSION_CALLOUT],
  },

  // One multiwiggle so both builders share an axis. Session tracks skip the
  // config's baseUri, so their URIs are absolute.
  {
    mode: 'url',
    name: 'pangenome_cactus/builders',
    url: sessionSpec(CONFIG, {
      sessionTracks: [
        {
          type: 'MultiQuantitativeTrack',
          trackId: 'ecoli_depth_by_builder',
          name: 'Pangenome depth over K12, by builder (odgi depth)',
          assemblyNames: ['K12'],
          adapter: {
            type: 'MultiWiggleAdapter',
            subadapters: [
              {
                type: 'BigWigAdapter',
                name: 'pggb',
                bigWigLocation: {
                  uri: `${ECOLI_DEMO_BASE}/ecoli_pggb_depth.bw`,
                  locationType: 'UriLocation',
                },
              },
              {
                type: 'BigWigAdapter',
                name: 'Minigraph-Cactus',
                bigWigLocation: {
                  uri: `${ECOLI_DEMO_BASE}/ecoli_cactus_depth.bw`,
                  locationType: 'UriLocation',
                },
              },
            ],
          },
          displays: [
            {
              type: 'LinearWiggleDisplay',
              displayId: 'ecoli_depth_by_builder-display',
              // Autoscale fits each row to its own max and erases the doubling.
              encoding: { y: { scale: { domainMin: 0, domainMax: 10 } } },
            },
          ],
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:3,935,000-3,955,000',
          highlight: [
            {
              refName: 'chr',
              start: 3941447,
              end: 3946786,
              assemblyName: 'K12',
              label: 'rrnC operon',
              // grey: a yellow tint over the blue rows read slate
              color: 'rgba(120,120,120,0.10)',
            },
          ],
          tracks: [
            { trackId: 'K12_genes' },
            {
              trackId: 'ecoli_depth_by_builder',
              height: 300,
            },
          ],
        },
      ],
    }),
    readySelector: displayReady('wiggle-display'),
    readyTimeout: 90000,
    // At 1000 the callout pills start on top of the plateau.
    viewportWidth: 1200,
    // 640 puts the bottom row's 0 tick on the frame edge.
    viewportHeight: 690,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
    // Both pills sit over the empty upper half of their builder's row, right
    // of the operon, each arrow on its row's level over the operon.
    annotations: [
      {
        type: 'text',
        text: 'pggb: depth doubles',
        maxWidth: 480,
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'ecoli_depth_by_builder',
          row: 'pggb',
          loc: 'chr:3,945,500',
          fracY: 0.05,
        },
        dx: 120,
        dy: 10,
      },
      {
        type: 'text',
        text: 'Minigraph-Cactus: depth unchanged',
        maxWidth: 480,
        fontSize: 16,
        leader: true,
        anchor: {
          trackId: 'ecoli_depth_by_builder',
          row: 'Minigraph-Cactus',
          loc: 'chr:3,945,500',
          fracY: 0.58,
        },
        dx: 120,
        dy: -40,
      },
    ],
  },

  // KTa004's surjected reads across K12's prophage near intD, which KTa004
  // lacks: samtools depth on the hosted BAM is ~0 over 568,000-586,000 in
  // 500 bp bins, but for short patches near 572.5, 578 and 581.5 kb.
  {
    mode: 'url',
    name: 'pangenome_cactus/reads',
    url: sessionSpec(CONFIG, {
      sessionTracks: [ecoliPageTrack(CACTUS_DOC, 'ecoli_cactus_reads')],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:555,000-595,000',
          highlight: [
            {
              refName: 'chr',
              start: 568000,
              end: 586000,
              assemblyName: 'K12',
              label: 'KTa004 lacks this',
              color: 'rgba(120,120,120,0.10)',
            },
          ],
          tracks: [
            { trackId: 'K12_genes' },
            {
              trackId: 'ecoli_cactus_reads',
              height: 260,
              junctions: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 615,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
  },

  // The window needs rows that drop out; on shared backbone every row is solid.
  {
    mode: 'url',
    name: 'pangenome_cactus/maf',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:2,554,007-2,570,007',
          // the prophage's own record drew its raw RefSeq ID as a label
          highlight: [
            {
              refName: 'chr',
              start: 2558690,
              end: 2565480,
              assemblyName: 'K12',
              label: 'Prophage',
              color: 'rgba(120,120,120,0.10)',
            },
          ],
          tracks: [
            {
              trackId: 'K12_genes',
              filter: [{ field: 'type', equal: 'gene' }],
            },
            {
              trackId: 'ecoli_cactus_maf',
              height: 130,
            },
          ],
        },
      ],
    }),
    readyText: '2,570,007',
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 480,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
    // both pills sit in the rows' gap across the prophage
    annotations: [
      {
        type: 'text',
        text: 'rows stop at the prophage',
        fontSize: 14,
        leader: true,
        anchor: {
          trackId: 'ecoli_cactus_maf',
          row: 'Sakai',
          loc: 'chr:2,558,550',
        },
        dx: 160,
        dy: 0,
      },
      {
        type: 'text',
        text: 'NCTC86: nearly identical',
        fontSize: 14,
        leader: true,
        anchor: {
          trackId: 'ecoli_cactus_maf',
          row: 'NCTC86',
          loc: 'chr:2,565,620',
        },
        dx: -160,
        dy: 0,
      },
    ],
  },
]

// What the subgraph tour types into the paste box.
export const CACTUS_SEGMENTS_TRACK_JSON = pageFenceText(
  CACTUS_DOC,
  MC_SEGMENTS_TRACK,
)

const CACTUS_TOUR_WINDOW = 'chr:1,972,900-1,984,900'

// What website/scripts/videos/pangenome.ts films.
export const cactusVideoFixtures = {
  config: GRAPH_CONFIG,
  genesTrack: K12_GENES_SESSION_TRACK,
  variantsTrack: MC_VARIANTS_SESSION_TRACK,
  genotypeBand: MC_GENOTYPE_BAND,
  segmentsTrackId: MC_SEGMENTS_TRACK,
  segmentsTrackJson: CACTUS_SEGMENTS_TRACK_JSON,
  tourWindow: CACTUS_TOUR_WINDOW,
  locusWindow: IS1_WINDOW,
}
