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
const C4_WINDOW = 'chr6:31,980,000-32,050,000'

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
  {
    mode: 'url',
    name: 'pangenome/host_your_own',
    url: sessionSpec(PORTAL_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: C4_WINDOW,
          tracks: [
            'hprc_minigraph_bubbles',
            'hprc_bubble_score',
            // The tutorial's config names no layout or engine. The figure was
            // drawn when the track's engine was stress, and names it to stay
            // that picture.
            graphTrack(SEGMENTS_TRACK, {
              layout: { engine: 'stress' },
              nodes: { encoding: { color: { field: 'position' } } },
              data: { limits: { bp: cutNear(70_000) } },
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 180000,
    viewportHeight: 1010,
    tooltip: 'hide',
    // The skip arc has no node to name, so its callout takes the arc's apex
    // over C4's middle by `fracY` of the graph track; the loop beside C4B is
    // the 32.7 kb C4-CYP21-TNX module hprc_graph_anatomy names.
    annotations: [
      {
        type: 'text',
        text: 'one bubble, C4A to C4B',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hprc_minigraph_bubbles',
          loc: 'chr6:32,022,000',
          fracY: 0.25,
        },
        dx: 120,
        dy: 50,
      },
      {
        type: 'text',
        text: 'skips a 32.7 kb C4 copy',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: SEGMENTS_TRACK,
          loc: 'chr6:32,016,000',
          fracY: 0.19,
        },
        dx: 150,
        dy: -40,
      },
      {
        type: 'text',
        text: '32.7 kb copy GRCh38 lacks',
        fontSize: 18,
        leader: true,
        anchor: {
          graphNode: 'ins:163283873:32699:163284646+',
          // up the loop's right side, clear of its length label
          dy: -32,
        },
        dx: 150,
        dy: 0,
      },
    ],
  },
]
