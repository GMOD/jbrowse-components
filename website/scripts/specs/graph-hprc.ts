// Figures for the pangenome_hprc tutorial: the HPRC release 2
// minigraph-cactus graph over GRCh38.
import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import {
  PORTAL_CONFIG,
  fewLanesSession,
  portalGraphLaunch,
  portalLaunchSession,
} from './genomes_pangenome.ts'
import {
  GRAPH_DRAWN,
  cutNear,
  graphAndLanesDrawn,
  graphTrack,
  lanesTrack,
  local,
  referencePositionColor,
} from './graph-fixtures.ts'
import { pageTrack } from './pageTrack.ts'

import type {
  ScreenshotAction,
  ScreenshotSpec,
} from '../screenshot-spec-types.ts'

const HPRC_CONFIG = local('test_data/graphgenomeview/hprc.json')
const SEGMENTS_TRACK = 'hprc_minigraph_segments'

// The walk file's folded allele that replaces the 12,021 bp of GRCh38 that is
// HLA-DRB5 with about 1.8 kb, which NA20809 hap 2 carries. The position ramp
// paints it black, having no reference position. `node
// scripts/probe-graph-nodes.ts pangenome/hprc_haplotype_launch` prints the
// cut's ids.
const HPRC_ALLELE = 'ins:163319511:1769:163324573+'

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

// three lanes of each orientation, so a lane's text reads at page width
const INV_LAUNCH = fewLanesSession('flna', 3)

// C4. FMMM lays a near-path graph out as one thread, so a wider cut only
// shrinks every bubble; the force figures pass `data.limits.bp` a little over
// their window.
const C4_WINDOW = 'chr6:31,980,000-32,050,000'

// HPRC's SV-resolution graph through its segment index, as the page's fence
// adds it
const SV_GFA_TRACK = {
  type: 'GraphTrack',
  trackId: 'hprc_sv_gfa',
  name: 'HPRC release 2 sv.gfa, the SV-resolution graph',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'GfaTabixAdapter',
    uri: 'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.anchored',
    format: 2,
    assemblyNameToPanSN: { hg38: 'GRCh38' },
  },
}

// Starts left of LPA (160,531,482): a window inside one gene draws its label
// off the left edge.
const LPA_WINDOW = 'chr6:160,525,000-160,655,000'
const MHC_CLASSII_REGION = {
  refName: 'chr6',
  assemblyName: 'hg38',
  start: 32510000,
  end: 32600000,
}

// The 12,014 bp REF of the four pgbi records whose ALTs are HPRC_ALLELE.
const MHC_MARKED_DELETION = '6:32,517,422-32,529,435'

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

// What website/scripts/video-specs.ts films on this dataset

// `runClustering` stays absent: the tour clicks it.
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

// The graph track's `coarse` slot as a track of its own: variants under 10 kb
// folded into the reference.
const HPRC_TIER_SESSION_TRACK = {
  type: 'GraphTrack',
  trackId: 'hprc_tier',
  name: 'HPRC release 2 graph: variants under 10 kb folded (coarse tier)',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'GfaTabixAdapter',
    uri: 'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.joined.fold10000',
    format: 2,
    assemblyNameToPanSN: { hg38: 'GRCh38' },
  },
}

// MinigraphBubbleAdapter's `score` is the bubble's segment count. A
// FeatureTrack offers no wiggle display, hence the QuantitativeTrack.
const HPRC_BUBBLE_SCORE_SESSION_TRACK = {
  type: 'QuantitativeTrack',
  trackId: 'hprc_bubble_score',
  name: 'HPRC release 2 graph: variability (segments per bubble)',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'MinigraphBubbleAdapter',
    uri: 'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.bubbles.bed.gz',
    assemblyNameToPanSN: { hg38: 'GRCh38' },
  },
}

// Uncolored, the lane is one gold bar; the stain is column 5 of the cytoBand
// BED, read as `gieStain`.
function cytobandLane() {
  return {
    trackId: 'hg38_cytobands_ucsc',
    collapsed: true,
    labels: { name: { show: false }, description: { show: false } },
    encoding: {
      color: {
        value:
          "jexl:get(feature,'gieStain')=='acen' ? 'rgb(190,50,50)' : " +
          "get(feature,'gieStain')=='gvar' ? 'rgb(120,120,200)' : " +
          "get(feature,'gieStain')=='stalk' ? 'rgb(100,160,100)' : " +
          "get(feature,'gieStain')=='gneg' ? 'rgb(235,235,235)' : " +
          "get(feature,'gieStain')=='gpos25' ? 'rgb(190,190,190)' : " +
          "get(feature,'gieStain')=='gpos50' ? 'rgb(150,150,150)' : " +
          "get(feature,'gieStain')=='gpos75' ? 'rgb(110,110,110)' : 'rgb(70,70,70)'",
      },
    },
    height: 30,
  }
}

// NA20809 hap 2, HPRC_ALLELE's donor. The portal config aliases every
// haplotype by PanSN, so the node menu offers `Open in NA20809.2`.
const HAPLOTYPE = 'NA20809.2'
// its entry in the allele's Open in submenu, which lists every carrier
const HAPLOTYPE_ITEM = `${HAPLOTYPE} — CM094351.1:`
// HPRC_ALLELE's own span on the haplotype
const HAPLOTYPE_ALLELE_LOCUS = 'CM094351.1:32,495,297-32,497,076'
const HAPLOTYPE_GENES_TRACK = 'NA20809.2_cat_genes'
const HAPLOTYPE_GENES_DISPLAY = `${HAPLOTYPE_GENES_TRACK}-LinearBasicDisplay`
const HAPLOTYPE_GENES_READY = `[data-display-id="${HAPLOTYPE_GENES_DISPLAY}"][data-display-phase="ready"]`
// The launched view is the one holding the haplotype's genes.
const LAUNCHED_ZOOM_OUT = `[data-testid^="view-container-"]:has([data-display-id="${HAPLOTYPE_GENES_DISPLAY}"]) [data-testid="zoom_out"]`
const launchedZoomOut = (clicks: number): ScreenshotAction[] =>
  Array.from({ length: clicks }, () => [
    { type: 'click' as const, selector: LAUNCHED_ZOOM_OUT },
    { type: 'waitForAppSettled' as const, timeout: 120000 },
  ]).flat()
// The HLA / MHC launch at the class II window, in the force layout, drawn by
// the stress engine as its figure is.
const MHC_FORCE_LAUNCH = portalGraphLaunch({
  loc: 'chr6:32,500,000-32,560,000',
  mode: 'force',
  engine: 'stress',
})

// The CFH / CFHR graph launch as the HPRC page builds it. Its figure holds the
// reference straight, so the graph track names the stress engine.
const CFH_GRAPH_LAUNCH = portalLaunchSession('cfh', 'graph')
// a sample with the CFHR3-CFHR1 deletion on both haplotypes, by the phased VCF
const CFH_READS_TRACK = pageTrack(
  'tutorials/pangenome_hprc.md',
  'HG01960_1kg_cram',
)
// Tracks the CFH figure's caption does not use: the GWAS Catalog, the two
// population SV callsets, and UCSC's HPRC inversions and duplications, which
// the prose says are empty here. The page lists them all; the figure keeps
// the graph, the matrix and the reads.
const CFH_UNSHOWN_TRACKS = new Set([
  'hprc-gwas-catalog',
  'hg38-1KGP_3202.Illumina_ensemble_callset.freeze_V1',
  'hg38-HGSVC3-sv-insdel',
  'hg38-hprcArrInvBedV1',
  'hg38-hprcArrDupBedV1',
])
function trackIdOf(track: unknown) {
  return typeof track === 'string'
    ? track
    : typeof track === 'object' && track !== null && 'trackId' in track
      ? String(track.trackId)
      : undefined
}
function isGraphTrack(track: unknown): track is { type: string } {
  return (
    typeof track === 'object' &&
    track !== null &&
    'type' in track &&
    track.type === 'LinearGraphDisplay'
  )
}

const HOSTED_HPRC_CONFIG = 'https://jbrowse.org/demos/hprc/config.json'

export const hprcGraphSpecs: ScreenshotSpec[] = [
  // At this span the fine segments track refuses with "Too many features" and
  // the tier draws.
  {
    mode: 'url',
    name: 'pangenome/hprc_whole_chromosome',
    url: sessionSpec(HPRC_CONFIG, {
      sessionTracks: [
        // Three chr1 loci with large structural variants, as landmarks. They
        // rank in the top 2% of bubbles, not the tallest. A FeatureTrack, since
        // a highlight is a 0.7 px hairline at this span.
        {
          type: 'FeatureTrack',
          trackId: 'hprc_chr1_loci',
          name: 'Landmark loci on chr1',
          assemblyNames: ['hg38'],
          adapter: {
            type: 'FromConfigAdapter',
            adapterId: 'hprc_chr1_loci',
            features: [
              {
                uniqueId: 'amylase',
                refName: 'chr1',
                start: 103_611_080,
                end: 103_732_636,
                name: 'amylase',
                type: 'region',
              },
              {
                uniqueId: 'inv_1q21',
                refName: 'chr1',
                start: 144_419_292,
                end: 144_572_458,
                name: '1q21.1 inversion',
                type: 'region',
              },
              {
                uniqueId: 'cfhr',
                refName: 'chr1',
                start: 196_753_088,
                end: 196_837_771,
                name: 'CFHR3/CFHR1 deletion',
                type: 'region',
              },
            ],
          },
        },
        HPRC_TIER_SESSION_TRACK,
        HPRC_BUBBLE_SCORE_SESSION_TRACK,
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr1',
          tracks: [
            // puts 1q12 on the bubbles' axis; 63 band names would be a mat
            cytobandLane(),
            {
              trackId: 'hprc_chr1_loci',
              // Not collapsed: collapsed drops the labels, which are the lane's
              // content.
              height: 50,
            },
            {
              trackId: 'hprc_bubble_score',
              type: 'LinearWiggleDisplay',
              // chr1's bubble rows are 5.5 MB, past the 5 MB budget
              forceLoad: true,
              height: 110,
            },
            {
              trackId: 'hprc_tier',
              type: 'LinearBasicDisplay',
              labels: { name: { show: false }, description: { show: false } },
              // Packed: collapsed lets one long bubble fill the 1q gap, and the
              // gap is the point.
              height: 60,
            },
          ],
        },
      ],
    }),
    readyTimeout: 300000,
    viewportWidth: 1400,
    // No graph pane: the tier is a path, so its drawing restates the lanes.
    viewportHeight: 580,
    tooltip: 'hide',
    // The blank is 1q12, not the centromere: bubbles are called across the
    // centromere (21 in the 124th Mb, 40 in the 125th). The pill sits in the
    // blank, the only spot it covers no data. At 178 kb per px an arrow to the
    // centromere draws as a smudge, so a box marks it.
    annotations: [
      // fontSize 14 and maxWidth 100 keep the pill inside the ~97 px blank; at
      // 17 it ran over the curve.
      {
        type: 'text',
        text: 'pericentromere (1q12)',
        fontSize: 14,
        maxWidth: 100,
        anchor: {
          trackId: 'hprc_bubble_score',
          loc: 'chr1:126,000,000',
          fracY: 0.08,
        },
      },
      {
        type: 'box',
        strokeWidth: 3,
        anchor: {
          trackId: 'hprc_tier',
          loc: 'chr1:121,700,000-125,100,000',
        },
      },
      {
        type: 'text',
        text: 'centromere',
        leader: true,
        fontSize: 14,
        maxWidth: 100,
        anchor: {
          trackId: 'hprc_tier',
          loc: 'chr1:123,400,000',
          fracY: 0.3,
        },
        dx: 90,
        dy: -25,
      },
    ],
  },
  // Anchors come from `node scripts/probe-graph-nodes.ts
  // pangenome/hprc_graph_anatomy`.
  {
    mode: 'url',
    name: 'pangenome/hprc_graph_anatomy',
    url: sessionSpec(PORTAL_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: C4_WINDOW,
          tracks: [
            hg38GeneLane(70),
            graphTrack(SEGMENTS_TRACK, {
              layout: { mode: 'force' },
              height: 560,
              heightMode: 'fit',
              frame: 'cut',
              nodes: { encoding: { color: { field: 'position' } } },
              data: { limits: { bp: cutNear(70_000) } },
              // a route chip sat over the C4A junction
              bubbles: { show: false },
            }),
          ],
        },
      ],
    }),
    // No callout on the dashed link: the key names it.
    // Each leader meets its node near a right angle, so none reads as an edge.
    annotations: [
      // the 21.7 kb reference node CYP21A2 and TNXB sit on
      {
        type: 'text',
        text: 'backbone',
        leader: true,
        fontSize: 20,
        anchor: { graphNode: '163284855~163285921+' },
        dx: 60,
        dy: 90,
      },
      // the thick charcoal loop off the reference before C4A: 32,738 bp,
      // the distance from the start of GRCh38's first C4-CYP21-TNX module to
      // its second (31,984,685 to 32,017,423), so one more module
      {
        type: 'text',
        text: 'allele',
        leader: true,
        fontSize: 20,
        anchor: { graphNode: 'ins:163281770:32738+' },
        // right of the loop's apex, which its midpoint lands on
        dx: 120,
        dy: 25,
      },
      // the 6.3 kb HERV-K in C4B, which the haplotypes that skip it make a
      // bubble of
      {
        type: 'text',
        text: 'bubble',
        leader: true,
        fontSize: 20,
        anchor: { graphNode: '163284570~163284645+' },
        dx: -170,
        dy: 70,
      },
    ],
    readySelector: GRAPH_DRAWN,
    readyTimeout: 120000,
    allowUnsettled: true,
    viewportWidth: 1000,
    viewportHeight: 900,
    tooltip: 'hide',
  },
  // The launch's graph, read from the base-level graph's walk file, over the
  // SV-resolution sv.gfa HPRC also publishes, which the page adds as a track
  {
    mode: 'url',
    name: 'pangenome/hprc_graph_sources',
    url: sessionSpec(PORTAL_CONFIG, {
      sessionTracks: [SV_GFA_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: C4_WINDOW,
          tracks: [
            hg38GeneLane(70),
            graphTrack(SEGMENTS_TRACK, {
              layout: { mode: 'force' },
              height: 400,
              bubbles: { show: false },
            }),
            graphTrack(SV_GFA_TRACK.trackId, {
              layout: { mode: 'force' },
              height: 400,
              bubbles: { show: false },
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 180000,
    allowUnsettled: true,
    viewportWidth: 1000,
    viewportHeight: 1160,
    tooltip: 'hide',
    // the 25 kb reference node CYP21A2 and TNXB sit on, in each graph
    annotations: [
      {
        type: 'text',
        text: 'width = haplotypes',
        leader: true,
        fontSize: 16,
        anchor: { trackId: SEGMENTS_TRACK, graphNode: '163284855~163286213+' },
        // up and left of the node, in the pane's empty top middle
        dx: -150,
        dy: -75,
      },
      {
        type: 'text',
        text: 'every node one width',
        leader: true,
        fontSize: 18,
        anchor: { trackId: SV_GFA_TRACK.trackId, graphNode: 's329770+' },
        dx: 120,
        dy: 120,
      },
    ],
  },
  // No graph pane: nothing draws a node's orientation yet, so the force layout
  // drew the inverted block as straight backbone.
  {
    mode: 'url',
    name: 'pangenome/hprc_inversion',
    url: sessionSpec(PORTAL_CONFIG, {
      ...INV_LAUNCH,
      views: INV_LAUNCH.views.map(view => ({
        ...view,
        tracks: [
          ...view.tracks.slice(0, -1),
          {
            trackId: 'hprc_minigraph_bubbles',
            type: 'LinearBasicDisplay',
            filter: ['jexl:feature.inversion'],
            height: 60,
          },
          ...view.tracks.slice(-1),
        ],
      })),
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 900,
    tooltip: 'hide',
    // where the last lane in GRCh38's orientation meets the first inverted one
    annotations: [
      {
        type: 'text',
        text: 'Inverted lanes below: the band crosses',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: 'hprc_v2_1_walk_lanes',
          loc: 'chrX:154,366,000',
          fracY: 0.6,
        },
        dx: 330,
        dy: 0,
      },
    ],
  },
  {
    mode: 'url',
    name: 'pangenome/hprc_cfh_graph_launch',
    url: sessionSpec(PORTAL_CONFIG, {
      ...CFH_GRAPH_LAUNCH,
      sessionTracks: [
        ...(CFH_GRAPH_LAUNCH.sessionTracks ?? []),
        CFH_READS_TRACK,
      ],
      views: CFH_GRAPH_LAUNCH.views.map(view => ({
        ...view,
        tracks: [
          ...view.tracks
            .filter(track => !CFH_UNSHOWN_TRACKS.has(trackIdOf(track) ?? ''))
            .map(track =>
              isGraphTrack(track)
                ? { ...track, layout: { engine: 'stress' } }
                : trackIdOf(track) === 'hprc-v2.1-mc-grch38-pangenome-vcf'
                  ? // the SV type key sat on the deletion's red bars; the
                    // callouts name them
                    { trackId: trackIdOf(track), legend: { show: false } }
                  : track,
            ),
          {
            trackId: CFH_READS_TRACK.trackId,
            coverage: { height: 60 },
            height: 200,
            forceLoad: true,
          },
        ],
      })),
    }),
    readySelector: `body:has(${displaySettled('variant-display')}):has(${displayPainted('pileup-display')}) ${GRAPH_DRAWN}`,
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 1326,
    tooltip: 'hide',
    annotations: [
      // the arc's apex, which its "84.7 kb" label sits on
      {
        type: 'text',
        text: 'The deletion: CFHR3 and CFHR1 skipped',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: SEGMENTS_TRACK,
          loc: 'chr1:196,779,000',
          fracY: 0.25,
        },
        dx: 90,
        dy: -10,
      },
      {
        type: 'text',
        text: 'Haplotypes with it',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: 'hprc-v2.1-mc-grch38-pangenome-vcf',
          loc: 'chr1:196,762,000',
          fracY: 0.9,
        },
        dx: -60,
        dy: 0,
      },
      {
        type: 'text',
        text: 'HG01960: almost no reads across it',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: CFH_READS_TRACK.trackId,
          loc: 'chr1:196,800,000',
          fracY: 0.5,
        },
        dx: 60,
        dy: 0,
      },
    ],
  },
  // pangenome/hprc_repeat_classes is retired. A synteny view of its two windows
  // fails: the liftOver chain paints one flat block across the band.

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
  // The graph names one source assembly per allele and the VCF every haplotype,
  // so the rows cannot line up with the graph; the band and arrow mark one
  // allele in both instead. No ring: the node's own gene labels sit where
  // one would go. The launch's genes move down over the lanes, so
  // the two rows of gene glyphs line up. By their CAT genes, HG00097#1
  // carries HLA-DRB5 as GRCh38 does, HG00099#1 HLA-DRB3 in its place,
  // HG01960#1 HLA-DRB4, and NA20809#2, the allele's donor, none of the three.
  {
    mode: 'url',
    name: 'pangenome/hprc_graph_vs_callset',
    url: sessionSpec(PORTAL_CONFIG, {
      sessionTracks: [pageTrack('tutorials/pangenome_hprc.md', PGBI_TRACK)],
      views: [
        {
          type: 'LinearGenomeView',
          displayName: 'HLA / MHC graph',
          assembly: 'hg38',
          loc: 'chr6:32,500,000-32,560,000',
          // grey, so the tint does not turn the matrix's blue or the lanes'
          // pink into another hue
          highlight: [
            {
              refName: 'chr6',
              start: 32_517_421,
              end: 32_529_435,
              color: 'rgba(60,65,72,0.10)',
              label: 'HLA-DRB5 allele',
            },
          ],
          tracks: [
            graphTrack(SEGMENTS_TRACK, {
              layout: { mode: 'force', engine: 'stress' },
              nodes: { encoding: { color: { field: 'position' } } },
              height: 360,
              data: { limits: { bp: cutNear(60_000) } },
            }),
            {
              trackId: PGBI_TRACK,
              // 462 rows are a texture at any affordable height
              height: 300,
              runClustering: true,
            },
            hg38GeneLane(60),
            lanesTrack(
              'hprc_v2_1_walk_lanes',
              ['HG00097#1', 'HG00099#1', 'HG01960#1', 'NA20809#2'],
              80,
            ),
          ],
        },
      ],
    }),
    // ANDed with :has(); a comma list is a CSS OR and fires on whichever lands
    // first. First paint alone flips on an empty canvas.
    readySelector: graphAndLanesDrawn('hprc_v2_1_walk_lanes', [
      '[data-testid="tree_sidebar_dendrogram"]',
      `${displayPainted('variant-display')}[data-display-phase="ready"]`,
    ]),
    readyTimeout: 360000,
    viewportWidth: 1400,
    viewportHeight: 1500,
    tooltip: 'hide',
    annotations: [
      {
        type: 'text',
        text: 'Haplotypes with the allele',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: PGBI_TRACK,
          row: 'NA20809 HP2',
          loc: MHC_MARKED_DELETION,
        },
        dx: 60,
        dy: 0,
      },
      {
        type: 'text',
        text: 'NA20809 haplotype 2: no DRB gene',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: 'hprc_v2_1_walk_lanes',
          loc: MHC_MARKED_DELETION,
          fracY: 0.74,
        },
        dx: 60,
        dy: 0,
      },
    ],
  },
  {
    mode: 'url',
    name: 'pangenome/hprc_haplotype_launch',
    url: MHC_FORCE_LAUNCH,
    readySelector: GRAPH_DRAWN,
    readyTimeout: 180000,
    viewportWidth: 1100,
    viewportHeight: 930,
    tooltip: 'hide',
    stages: [
      {
        url: MHC_FORCE_LAUNCH,
        viewportHeight: 930,
        actions: [
          { type: 'delay', ms: 2000 },
          { type: 'rightclick', anchor: { graphNode: HPRC_ALLELE } },
          { type: 'waitForText', text: 'Open in' },
          { type: 'hover', text: 'Open in' },
          { type: 'waitForText', text: HAPLOTYPE_ITEM },
          { type: 'click', text: HAPLOTYPE_ITEM },
          {
            type: 'waitForSelector',
            selector: HAPLOTYPE_GENES_READY,
            timeout: 180000,
          },
          ...launchedZoomOut(6),
        ],
        annotations: [
          {
            type: 'circle',
            anchor: { graphNode: HPRC_ALLELE },
            radius: 20,
            strokeWidth: 3,
          },
          {
            type: 'box',
            anchor: {
              view: 1,
              trackId: HAPLOTYPE_GENES_TRACK,
              loc: HAPLOTYPE_ALLELE_LOCUS,
            },
            pad: 4,
          },
          {
            type: 'text',
            text: 'The allele on NA20809.2: no HLA-DRB5',
            leader: true,
            fontSize: 20,
            anchor: {
              view: 1,
              trackId: HAPLOTYPE_GENES_TRACK,
              loc: HAPLOTYPE_ALLELE_LOCUS,
              fracY: 0.5,
            },
            dx: -120,
            dy: 0,
          },
        ],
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
