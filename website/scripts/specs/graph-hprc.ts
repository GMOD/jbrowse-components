// Figures over HPRC release 2's minigraph-cactus graph, for the user guides and
// pangenome_prepare_graph.
import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { PORTAL_CONFIG } from './genomes_pangenome.ts'
import {
  GRAPH_DRAWN,
  cutNear,
  graphTrack,
  local,
  notInReference,
  referencePositionColor,
} from './graph-fixtures.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const HPRC_CONFIG = local('test_data/graphgenomeview/hprc.json')
const SEGMENTS_TRACK = 'hprc_minigraph_segments'

// A tandem-repeat record's 6px bar at the top of the records band, with the
// genotype rows hidden so no chip row heads the band. Its label lists every
// allele, so `{ feature }` has no name to match.
const RECORDS_ONLY = {
  genotypes: { show: false },
  height: 40,
}
const RECORD_BAR = {
  band: '[data-testid="records_band"]',
  fracY: 0,
  dy: 4,
}

// C4. FMMM lays a near-path graph out as one thread, so a wider cut only
// shrinks every bubble; the force figures pass `data.limits.bp` a little over
// their window.

// Starts left of LPA (160,531,482): a window inside one gene draws its label
// off the left edge.
const LPA_WINDOW = 'chr6:160,525,000-160,655,000'
const MHC_CLASSII_REGION = {
  refName: 'chr6',
  assemblyName: 'hg38',
  start: 32510000,
  end: 32600000,
}

// The lane packs 2-4 rows, and a pinned height clipped the last one at MHC and
// LPA.
function hprcSegmentsLane(domain: { start: number; end: number }) {
  return {
    trackId: SEGMENTS_TRACK,
    type: 'LinearBasicDisplay',
    labels: { name: { show: false }, description: { show: false } },
    heightMode: 'grow',
    encoding: { color: { value: referencePositionColor(domain) } },
  }
}

function hg38GeneLane(height: number) {
  return {
    trackId: 'hg38_ncbiRefSeq_ucsc',
    transcripts: { mode: 'representative' },
    compactness: 'compact',
    height,
  }
}

// A cut of UCSC's unipDomain.bb: hgdownload stalled past the app's 30 s limit
// during capture.
const HG38_UNIPROT_DOMAINS_TRACK = {
  trackId: 'hg38_uniprot_domains_lpa',
  name: 'UniProt domains (Swiss-Prot)',
  assemblyNames: ['hg38'],
  uri: 'https://jbrowse.org/demos/hprc/lpa_uniprot_domains.bed.gz',
}

// `alleleLength`: an insertion consumes no reference. One pgbi record is one
// whole allele, so size alone matches the graph's 50 bp minimum.
const ALLELE_FILTER = ['jexl:alleleLength(feature)>=50']
const PGBI_TRACK = 'hprc2_pgbi_grch38'

const RPS5_RED = "jexl:feature.gene=='RPS5'?'#d62728':'#9a9a9a'"

// What website/scripts/video-specs.ts films. `runClustering` stays absent: the tour clicks it.
export const hprcClusterFixtures = {
  session: sessionSpec(HPRC_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: 'chr6:32,510,000-32,600,000',
        tracks: [
          hg38GeneLane(60),
          hprcSegmentsLane(MHC_CLASSII_REGION),
          {
            trackId: PGBI_TRACK,
            height: 340,
            filter: ALLELE_FILTER,
          },
        ],
      },
    ],
  }),
  trackId: PGBI_TRACK,
  // the callset's fetch finished; first paint flips on an empty canvas
  ready: `${displayPainted('variant-display')}[data-display-phase="ready"]`,
  clustered: '[data-testid="tree_sidebar_dendrogram"]',
}

const HOSTED_HPRC_CONFIG = 'https://jbrowse.org/demos/hprc/config.json'

export const hprcGraphSpecs: ScreenshotSpec[] = [
  // The KIV-2 bubble, picked from the bubble index. Force, since sample rows
  // drew its segments as stubs hanging off a lane.
  {
    mode: 'url',
    name: 'pangenome/hprc_lpa_kiv2',
    url: sessionSpec(PORTAL_CONFIG, {
      sessionTracks: [HG38_UNIPROT_DOMAINS_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: LPA_WINDOW,
          tracks: [
            hg38GeneLane(70),
            {
              trackId: HG38_UNIPROT_DOMAINS_TRACK.trackId,
              height: 75,
            },
            {
              trackId: 'hprc_minigraph_bubbles',
              type: 'LinearBasicDisplay',
              // pinned: growing only adds whitespace under the last two-line
              // label
              height: 80,
            },
            graphTrack(SEGMENTS_TRACK, {
              layout: { mode: 'force' },
              height: 600,
              nodes: { encoding: { color: { field: 'position' } } },
              bubbles: { show: true },
              data: { limits: { bp: cutNear(130_000) } },
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 180000,
    viewportWidth: 1000,
    viewportHeight: 1170,
    tooltip: 'hide',
    annotations: [
      // the walk file's widest folded loop, 110.9 kb; the leader comes in
      // level, under the array's chip
      {
        type: 'text',
        text: 'kringle copies absent from GRCh38',
        fontSize: 18,
        maxWidth: 340,
        leader: true,
        anchor: { graphNode: 'ins:165804416:5545+' },
        textAlign: 'end',
        dx: -137,
        dy: 50,
      },
      // No pill: every spot beside the box covered another bubble's label.
      {
        type: 'box',
        anchor: {
          trackId: 'hprc_minigraph_bubbles',
          loc: 'chr6:160,616,002-160,646,753',
        },
        pad: 3,
      },
    ],
  },
  {
    mode: 'url',
    name: 'pangenome/hprc_kiv2_copies',
    url: sessionSpec(HOSTED_HPRC_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr6:160,596,000-160,666,000',
          tracks: [
            {
              trackId: 'hprc_kiv2_copies_all',
              ...RECORDS_ONLY,
            },
          ],
        },
      ],
    }),
    viewportWidth: 1400,
    viewportHeight: 1010,
    // the card alone, as hprc_abca7_tandem_repeat_alleles crops it
    crop: { x: 1016, y: 48, width: 384, height: 884 },
    tooltip: 'hide',
    clicksChange: "open the record's Tandem repeat card, by haplotype",
    actions: [
      { type: 'waitForAppSettled', timeout: 120000 },
      {
        type: 'click',
        anchor: {
          loc: 'chr6:160,631,000',
          trackId: 'hprc_kiv2_copies_all',
          ...RECORD_BAR,
        },
      },
      {
        type: 'waitForSelector',
        selector: '[data-testid="tandem-repeat-view"]',
      },
      { type: 'click', text: 'By haplotype' },
      { type: 'delay', ms: 500 },
    ],
  },
  // TRGT's ABCA7 alleles as <CNV:TR> records, from scripts/trgt-to-cnv-tr.mjs
  {
    mode: 'url',
    name: 'pangenome/hprc_abca7_tandem_repeat_alleles',
    url: sessionSpec(HOSTED_HPRC_CONFIG, {
      sessionTracks: [
        {
          type: 'VariantTrack',
          trackId: 'hprc_abca7_cnvtr',
          name: 'TRGT alleles at ABCA7 as repeat records, 94 HPRC samples',
          assemblyNames: ['hg38'],
          adapter: {
            type: 'VcfTabixAdapter',
            uri: 'https://jbrowse.org/demos/hprc/hprc_abca7_cnvtr.vcf.gz',
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr19:1,049,000-1,050,500',
          tracks: [
            {
              trackId: 'hprc_abca7_cnvtr',
              ...RECORDS_ONLY,
            },
          ],
        },
      ],
    }),
    viewportWidth: 1400,
    viewportHeight: 1010,
    // the card alone: the record's view was one 40px row over a blank frame
    crop: { x: 1016, y: 48, width: 384, height: 862 },
    tooltip: 'hide',
    clicksChange: "open the record's Tandem repeat card",
    actions: [
      { type: 'waitForAppSettled', timeout: 120000 },
      {
        type: 'click',
        anchor: {
          loc: 'chr19:1,049,750',
          trackId: 'hprc_abca7_cnvtr',
          ...RECORD_BAR,
        },
      },
      {
        type: 'waitForSelector',
        selector: '[data-testid="tandem-repeat-view"]',
      },
      { type: 'delay', ms: 500 },
    ],
    // TRGT's record: 167 alleles over 188 called haplotypes, 383 bp to
    // 8,614 bp past the padding base, 158 longer than the 689 bp REF
    annotations: [
      {
        type: 'text',
        text: 'GRCh38: 689 bp',
        fontSize: 16,
        leader: true,
        anchor: {
          // the plot's line, not the key's swatch of it
          selector:
            '[data-testid="tandem-repeat-view"] [data-testid="tandem-repeat-reference"]',
          alignY: 'bottom',
        },
        dx: 120,
        dy: -50,
      },
      {
        type: 'text',
        text: 'longest: 8.6 kb',
        fontSize: 16,
        leader: true,
        anchor: {
          selector: '[data-testid="tandem-repeat-row"]',
          alignX: 'right',
        },
        // down into the white right of the shorter alleles
        dx: -70,
        dy: 115,
      },
    ],
  },
  // The page's lead: what gfa-to-tabix writes for a graph, at RPS5. The 13
  // accessions with the deletion are the 13 whose own assembly has no match to
  // RPS5's coding sequence (demos/gene_rows/arabidopsis/rps5.fa.gz).
  {
    mode: 'url',
    name: 'pangenome/prepare_graph_rps5',
    url: sessionSpec(
      'https://jbrowse.org/demos/arabidopsis_pangenome/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'TAIR10',
            // between two small bubbles, one under the row names and one
            // under the key
            loc: 'Chr1:4,134,600-4,153,000',
            trackLabels: 'offset',
            tracks: [
              {
                trackId: 'TAIR10_genes',
                height: 84,
                transcripts: { mode: 'representative' },
                encoding: { color: { value: RPS5_RED } },
                utrs: { encoding: { color: { value: '#9a9a9a' } } },
                labels: { description: { show: false } },
              },
              { trackId: 'arabidopsis_minigraph_bubbles', height: 50 },
              {
                trackId: 'arabidopsis_minigraph_paths',
                height: 440,
                sortRowsBy: { refName: 'Chr1', pos: 4_146_000 },
                encoding: {
                  color: {
                    field: 'class',
                    scale: {
                      domain: ['ref', 'del', 'ins', 'sub'],
                      range: ['#dcdcdc', '#333333', '#1f77b4', '#1b9e77'],
                      names: [
                        'Same as TAIR10',
                        'Deletion',
                        'Insertion',
                        'Substitution',
                      ],
                    },
                    legend: { title: 'Allele' },
                  },
                },
              },
            ],
          },
        ],
      },
    ),
    readyText: 'Tnz-1',
    readySelector: displayPainted('mark-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 880,
    annotations: [
      {
        type: 'text',
        text: 'These accessions lack RPS5',
        fontSize: 18,
        maxWidth: 180,
        leader: true,
        anchor: {
          trackId: 'arabidopsis_minigraph_paths',
          row: 'IP-Pva-1',
          loc: 'Chr1:4,147,600',
        },
        dx: 70,
        dy: 0,
      },
    ],
  },
  // gfa-to-tabix paths over FLC: one lane per accession, each block its
  // allele at a bubble, colored by class from the file's itemRgb.
  {
    mode: 'url',
    name: 'pangenome/prepare_graph_paths',
    url: sessionSpec(
      'https://jbrowse.org/demos/arabidopsis_pangenome/config.json',
      {
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'TAIR10',
            // FLC and the bubbles beside it; wider, the 1 bp blocks were
            // sub-pixel slivers
            loc: 'Chr5:3,173,000-3,182,000',
            tracks: [
              { trackId: 'TAIR10_genes', height: 70 },
              { trackId: 'arabidopsis_minigraph_paths', height: 560 },
            ],
          },
        ],
      },
    ),
    readyText: 'Tnz-1',
    readySelector: displayPainted('mark-display'),
    readyTimeout: 120000,
    viewportHeight: 890,
    // ET-86.4 and Tnz-1 are the two dark rows across the big bubble in FLC's
    // first intron
    annotations: [
      {
        type: 'text',
        text: 'Deleted in ET-86.4 and Tnz-1',
        leader: true,
        anchor: {
          trackId: 'arabidopsis_minigraph_paths',
          row: 'ET-86.4',
          loc: 'Chr5:3,177,200',
        },
        dx: 0,
        dy: -110,
      },
    ],
  },
  // The CFHR3-CFHR1 deletion, where HPRC's graph has the deletion right: one
  // bubble over both genes and one arc past them. The genotypes are the calls
  // made from the assemblies (scripts/hprc_cfhr_deletions.py), since HPRC's
  // record counts 11 haplotypes with the other deletion in with this one.
  {
    mode: 'url',
    name: 'pangenome/prepare_graph_bubbles',
    url: sessionSpec(PORTAL_CONFIG, {
      sessionTracks: [
        {
          type: 'VariantTrack',
          trackId: 'cfhr_deletions',
          name: 'CFHR deletions in 464 haplotypes, called from the assemblies',
          assemblyNames: ['hg38'],
          adapter: {
            type: 'VcfAdapter',
            uri: 'https://jbrowse.org/demos/hprc_haplotypes/cfhr_deletions.vcf',
          },
          displayDefaults: { rows: 'haplotype' },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr1:196,740,001-196,900,000',
          tracks: [
            { trackId: 'hprc_minigraph_bubbles', height: 90 },
            { trackId: 'hprc_bubble_score', height: 80 },
            {
              trackId: 'cfhr_deletions',
              height: 230,
              sortRowsBy: { refName: 'chr1', pos: 196_800_000 },
            },
            graphTrack(SEGMENTS_TRACK, {
              height: 330,
              data: { limits: { bp: cutNear(160_000) } },
              nodes: { encoding: { color: notInReference('hg38') } },
              genes: {
                encoding: {
                  color: {
                    field: 'gene',
                    scale: {
                      domain: ['CFHR3', 'CFHR1'],
                      range: ['#1f77b4', '#d62728'],
                      unknown: '#9a9a9a',
                    },
                  },
                },
              },
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 180000,
    viewportWidth: 1000,
    viewportHeight: 1065,
    tooltip: 'hide',
  },
]
