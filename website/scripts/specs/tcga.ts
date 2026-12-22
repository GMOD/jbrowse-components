import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { KG_CONFIG, sessionSpec } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

// The 1000 Genomes hg38 assembly names its contigs bare (`1`, `X`); the BED's
// `chr` names resolve through refNameAliases. The BED has no chrY segments.
const HG38_MAIN_CHROMS = [
  ...Array.from({ length: 22 }, (_, i) => String(i + 1)),
  'X',
]

const CNV_DOC = 'tutorials/tcga_cohort_cnv.md'

const TCGA_BRCA_CNV_TRACK = pageTrack(CNV_DOC, 'tcga_brca_cnv')

const TCGA_BRCA_RECURRENCE_TRACK = pageTrack(
  CNV_DOC,
  'tcga_brca_cnv_recurrence',
)

const SUBTYPE_ROWS_HEIGHT = 500
const SUBTYPE_ROW_PITCH = SUBTYPE_ROWS_HEIGHT / 4

// A label pointing at `fracY` of one subtype's row at `locus`, its near edge
// `labelDx` off it and its middle `labelRows` of a row's height off it.
function subtypeCallout({
  trackId,
  text,
  locus,
  row,
  fracY,
  labelRows,
  labelDx,
}: {
  trackId: string
  text: string
  locus: string
  row: string
  fracY: number
  labelRows: number
  labelDx: number
}): Annotation {
  return {
    type: 'text',
    text,
    fontSize: 18,
    maxWidth: 240,
    leader: true,
    anchor: {
      trackId,
      row,
      loc: locus,
      fracY,
    },
    dx: labelDx,
    dy: labelRows * SUBTYPE_ROW_PITCH,
  }
}

const TCGA_BRCA_RECURRENCE_BY_SUBTYPE_TRACK = pageTrack(
  CNV_DOC,
  'tcga_brca_cnv_recurrence_by_subtype',
)

// The chrome publishes `data-clustered` once the clustered frame paints. The
// figures hide the tree: its gutter is drawn over the first locus, which at
// genome scale is chr1p and on chr17 its first 4 Mb.
const CLUSTERED = `${displayPainted('mark-display')}[data-clustered="true"]`

// The clustering tour films the ERBB2 window, since whole-genome is too heavy to
// software-rasterize per frame. `runClustering` stays absent: the tour starts
// unsorted, the state a reader is in.
export const tcgaVideoFixtures = {
  trackId: 'tcga_brca_cnv',
  // The canvas carries no readiness attributes, so a readiness selector on it
  // never matches; the chrome div does.
  painted: displaySettled('mark-display'),
  unclusteredErbb2: sessionSpec(KG_CONFIG, {
    sessionTracks: [TCGA_BRCA_CNV_TRACK],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: '17:39,000,000-40,500,000',
        highlight: ['17:39,688,094-39,728,658'],
        trackLabels: 'offset',
        tracks: [
          {
            trackId: 'tcga_brca_cnv',
            // At the default height the 1104 rows auto-fit into ~100px and the
            // sort has no room to show.
            height: 700,
          },
        ],
      },
    ],
  }),
}

// Each label sits in the recurrence track's empty band beyond the bars and its
// leader names the peak's tip: the axis is pinned to +-100%, so a bar of v%
// ends at fracY 0.5 - v/200. Peaks from tcga_brca_cnv_recurrence.bedGraph.gz:
// 1q gain 58.9% (1:204.7 Mb), 8q gain 49.7% (8:127.6 Mb), 17q12 gain 19.9% at
// ERBB2, 16q loss 46.4% (16:89.2 Mb). CDKN2A's 9p21 loss (~20%) does not stand
// out from its arm, so it gets no label.
const RECURRENCE_HEIGHT = 200
const RECURRENT_PEAKS = [
  { text: '1q gain', loc: '1:204,700,000', pct: 58.9, dx: 70, dy: -24 },
  { text: '8q gain (MYC)', loc: '8:127,700,000', pct: 49.7, dx: -90, dy: -30 },
  // straight down onto the spike: from the right, the head lands on the broad
  // distal 17q gain beside it
  { text: 'ERBB2', loc: '17:39,700,000', pct: 19.9, dx: 0, dy: -60 },
  { text: '16q loss', loc: '16:85,000,000', pct: -46.2, dx: -80, dy: 30 },
]

// The page restates the mutation track in each section that groups it, so a
// figure names the section whose config it draws.
const MUTATIONS_DOC = 'tutorials/tcga_cohort_mutations.md'
const HISTOLOGY_SECTION = "Facet the rows by histology over CDH1's exons"
const SUBTYPE_SECTION = 'Facet rows by receptor subtype'

const MUTATION_RECURRENCE_TRACK_ID = 'tcga_brca_mutation_recurrence_by_subtype'

const MUTATION_RECURRENCE_BY_SUBTYPE_TRACK = pageTrack(
  MUTATIONS_DOC,
  MUTATION_RECURRENCE_TRACK_ID,
)

const MATRIX_DONE = displayPainted('variant-matrix-display')

// About a third of a pixel per tumor, so a band's mutation density reads as
// darkness. One visible row per tumor (1900px) spreads that contrast over two
// screens of grey.
const MATRIX_ROWS_HEIGHT = 320

// The floating legend pins to the display's top right; below this height it
// covers PIK3CA's H1047R hotspot instead of the connector zone.
const LINE_ZONE_HEIGHT = 130

const MATRIX_CHROME_HEIGHT = 330

const COLLAPSE_INTRONS =
  '[data-testid="cascading-menuitem-collapse_introns..."]'

const collapseIntrons = (gene: string) => [
  { type: 'waitForAppSettled' as const },
  {
    type: 'rightclick' as const,
    anchor: { trackId: MANE_TRACK.trackId, feature: gene },
  },
  { type: 'click' as const, selector: COLLAPSE_INTRONS },
  { type: 'waitForText' as const, text: 'Replace current view' },
  {
    type: 'click' as const,
    selector: 'button::-p-text(Replace current view)',
  },
  {
    type: 'waitForText' as const,
    text: 'Replace current view',
    hidden: true,
  },
  {
    type: 'waitForSelector' as const,
    selector: '[data-testid="loading-overlay"]',
    hidden: true,
  },
  { type: 'waitForSelector' as const, selector: MATRIX_DONE, timeout: 180000 },
]

// 84px is two MANE rows: content starts ~4px in and the row pitch is 40px.
const MANE_TRACK = {
  trackId: 'MANE.GRCh38.v1.4.refseq',
  height: 84,
}

const CLINVAR_TRACK = {
  trackId: 'clinvar_ncbi_hg38',
  type: 'LinearVariantDisplay',
  records: { collapsed: true },
  height: 40,
}

// The mutation-rate bedGraph has one interval per gene, so over one gene each
// subtype draws a flat level; a figure of it needs a many-gene window.

function mutationFigure({
  loc,
  section,
  clinvar = false,
  displayOverrides = {},
}: {
  loc: string
  section: string
  clinvar?: boolean
  displayOverrides?: Record<string, unknown>
}) {
  return sessionSpec(KG_CONFIG, {
    sessionTracks: [
      pageTrack(MUTATIONS_DOC, 'tcga_brca_mutations', { section }),
    ],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc,
        trackLabels: 'offset',
        tracks: [
          MANE_TRACK,
          ...(clinvar ? [CLINVAR_TRACK] : []),
          {
            trackId: 'tcga_brca_mutations',
            variantLayout: 'columns',
            ...displayOverrides,
          },
        ],
      },
    ],
  })
}

// PIK3CA's coding exons with a few bases either side: the collapse keeps the 3'
// UTR, which is longer than the coding sequence.
const PIK3CA_CODING_EXONS = [
  '3:179198811-179199192',
  '3:179199675-179199914',
  '3:179201275-179201555',
  '3:179203529-179203804',
  '3:179204488-179204603',
  '3:179209580-179209715',
  '3:179210171-179210353',
  '3:179210416-179210580',
  '3:179218195-179218349',
  '3:179219181-179219292',
  '3:179219556-179219750',
  '3:179219934-179220067',
  '3:179220971-179221172',
  '3:179224066-179224202',
  '3:179224685-179224836',
  '3:179225947-179226055',
  '3:179229257-179229457',
  '3:179229989-179230136',
  '3:179230210-179230391',
  '3:179234079-179234379',
].join(' ')

// The CDH1 figure's session before its `actions` collapse the introns.
export const tcgaMutationVideoFixtures = {
  gene: 'CDH1',
  matrixDone: MATRIX_DONE,
  cdh1WholeTranscript: mutationFigure({
    loc: '16:68,730,000-68,842,000',
    section: HISTOLOGY_SECTION,
  }),
}

export const tcgaSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'tcga/cohort_cnv_genome',
    url: sessionSpec(KG_CONFIG, {
      sessionTracks: [TCGA_BRCA_RECURRENCE_TRACK, TCGA_BRCA_CNV_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          regions: HG38_MAIN_CHROMS,
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'tcga_brca_cnv_recurrence',
              height: RECURRENCE_HEIGHT,
            },
            {
              trackId: 'tcga_brca_cnv',
              height: 760,
              runClustering: true,
              rows: { axis: { tree: false } },
              // the key sat on the top rows over chr21 to X; the caption
              // decodes the colors
              legend: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: CLUSTERED,
    // networkidle0 cannot land within puppeteer's 60s navigation timeout while
    // the 5.7MB BED streams
    waitUntil: 'domcontentloaded',
    // SwiftShader's passes over the 1104-row canvas take minutes;
    // `--headed` uses the real GPU.
    readyTimeout: 900000,
    viewportWidth: 1900,
    // a shorter viewport clips the bottom rows of the 760px stack
    viewportHeight: 1132 + RECURRENCE_HEIGHT - 120,
    // 1104 one-pixel rows jitter at row boundaries between runs
    diffThreshold: 0.02,
    annotations: RECURRENT_PEAKS.map(({ text, loc, pct, dx, dy }) => ({
      type: 'text' as const,
      text,
      fontSize: 18,
      leader: true,
      anchor: {
        trackId: 'tcga_brca_cnv_recurrence',
        loc,
        fracY: 0.5 - pct / 200,
      },
      dx,
      dy,
    })),
  },

  {
    mode: 'url',
    name: 'tcga/cohort_cnv_erbb2',
    url: sessionSpec(KG_CONFIG, {
      sessionTracks: [TCGA_BRCA_CNV_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: '17:1-83,257,441',
          highlight: ['17:39,688,094-39,728,658'],
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'MANE.GRCh38.v1.4.refseq',
              // Height sets how many MANE rows show; 44px is the one row ERBB2
              // is on.
              height: 44,
            },
            {
              trackId: 'tcga_brca_cnv',
              height: 700,
              runClustering: true,
              clusterRegion: '17:39,000,000-40,500,000',
              rows: { axis: { tree: false } },
              // the callouts name the three colors the claim reads; the key
              // sat on the amplified rows' 17q end
              legend: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: CLUSTERED,
    readyTimeout: 180000,
    viewportWidth: 1500,
    viewportHeight: 1024,
    diffThreshold: 0.02,
    // Clustered on the ERBB2 window, the stack runs top down: the amplified
    // group (dark red at ERBB2), a whole-17q gain group (orange), then a loss
    // group (light blue) across 17p and most of 17q.
    annotations: [
      {
        type: 'text',
        text: 'amplified at ERBB2 (dark red)',
        leader: true,
        anchor: {
          trackId: 'tcga_brca_cnv',
          loc: '17:39,700,000',
          fracY: 0.05,
        },
        dx: -190,
        dy: 30,
      },
      {
        type: 'text',
        text: '17q gained (orange)',
        leader: true,
        anchor: {
          trackId: 'tcga_brca_cnv',
          loc: '17:72,000,000',
          fracY: 0.17,
        },
        dx: -60,
        dy: 90,
      },
      {
        type: 'text',
        text: 'lost (blue)',
        leader: true,
        anchor: {
          trackId: 'tcga_brca_cnv',
          loc: '17:12,000,000',
          fracY: 0.27,
        },
        dx: 80,
        dy: 80,
      },
    ],
  },

  {
    mode: 'url',
    name: 'tcga/cohort_cnv_recurrence_subtype',
    url: sessionSpec(KG_CONFIG, {
      sessionTracks: [TCGA_BRCA_RECURRENCE_BY_SUBTYPE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          regions: HG38_MAIN_CHROMS,
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'tcga_brca_cnv_recurrence_by_subtype',
              height: SUBTYPE_ROWS_HEIGHT,
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 180000,
    viewportWidth: 1900,
    viewportHeight: SUBTYPE_ROWS_HEIGHT + 210,
    annotations: [
      // right of the locus, over chr18-22 where the HER2+ row is flat
      subtypeCallout({
        trackId: 'tcga_brca_cnv_recurrence_by_subtype',
        text: 'ERBB2 (17q12)',
        locus: '17:39,688,094',
        row: 'HER2+',
        fracY: 0.35,
        labelRows: -0.23,
        labelDx: 60,
      }),
      subtypeCallout({
        trackId: 'tcga_brca_cnv_recurrence_by_subtype',
        text: '16q loss (CDH1 arm)',
        locus: '16:70,000,000',
        row: 'HR+/HER2-',
        fracY: 0.65,
        labelRows: 0.2,
        // over chr13-14, where this row is flat
        labelDx: -250,
      }),
      // triple-negative's deepest loss (48% at 5:90.9 Mb on the -70..70 axis)
      subtypeCallout({
        trackId: 'tcga_brca_cnv_recurrence_by_subtype',
        text: '5q loss',
        locus: '5:90,900,000',
        row: 'triple-negative',
        fracY: 0.8,
        labelRows: 0.05,
        labelDx: 90,
      }),
    ],
  },

  // A Zarr-store figure drawn here showed the same stripes as cohort_cnv_genome;
  // one belongs here only where the two readers disagree.

  {
    mode: 'url',
    name: 'tcga/mutations_cdh1_histology',
    url: mutationFigure({
      // The actions collapse this transcript to its exons; uncollapsed, private
      // intronic MODIFIER columns spread the coding calls thin.
      loc: '16:68,730,000-68,842,000',
      section: HISTOLOGY_SECTION,
      // No ClinVar lane: over 16 exons it draws as a barcode of touching ticks
      // with no column to line up against the matrix.
    }),
    readySelector: MATRIX_DONE,
    readyTimeout: 180000,
    clicksChange: "collapse CDH1's introns",
    actions: collapseIntrons('CDH1'),
    // the "Introns collapsed / UNDO" toast
    hideSelectors: ['.MuiSnackbar-root'],
    viewportWidth: 1500,
    viewportHeight:
      MATRIX_ROWS_HEIGHT + LINE_ZONE_HEIGHT + MATRIX_CHROME_HEIGHT,
    // Only the lobular band gets a label: one in the empty ductal band names an
    // absence. The pill sits up over the ductal band's empty columns. Lobular
    // tumors carry 104 of the window's 136 calls; ductal, four times as many
    // tumors, 19.
    annotations: [
      {
        type: 'text',
        text: 'lobular: most CDH1 calls',
        leader: true,
        anchor: {
          trackId: 'tcga_brca_mutations',
          row: 'lobular',
          alignX: 'left',
          dx: 400,
        },
        dx: 20,
        dy: -185,
      },
    ],
  },

  // Two siblings of this figure failed. `runClustering: true` squashed the
  // matrix below the tree sidebar's height, and the dendrogram testid appears
  // before the matrix redraws. A `minorAlleleFrequency` floor of 0.01 left four
  // wide columns that read as variants the whole cohort carries.
  {
    mode: 'url' as const,
    name: 'tcga/mutations_pik3ca_grouped',
    url: mutationFigure({
      loc: '3:179,148,000-179,240,500',
      section: SUBTYPE_SECTION,
      // the band strip names the subtypes and the claim reads no impact
      // color; the key covered the end of the connector fan
      displayOverrides: { legend: { show: false } },
    }),
    readySelector: MATRIX_DONE,
    readyTimeout: 180000,
    clicksChange: "collapse PIK3CA's introns",
    actions: collapseIntrons('PIK3CA'),
    hideSelectors: ['.MuiSnackbar-root'],
    viewportWidth: 1500,
    viewportHeight:
      MATRIX_ROWS_HEIGHT + LINE_ZONE_HEIGHT + MATRIX_CHROME_HEIGHT,
    // A `row` with a `loc` lands on the record's matrix column, so each leader
    // names the hotspot's column at the top of the HR+/HER2- band and comes
    // straight down onto it from the connector zone. H1047R has 131 calls (87 HR+/HER2-),
    // E545K 67 (45).
    annotations: [
      {
        type: 'text',
        text: 'H1047R',
        leader: true,
        anchor: {
          trackId: 'tcga_brca_mutations',
          row: 'HR+/HER2-',
          loc: '3:179,234,297',
          fracY: 0,
        },
        // the matrix's last columns: the pill sits left of its leader
        dx: -10,
        dy: -80,
      },
      {
        type: 'text',
        text: 'E545K',
        leader: true,
        anchor: {
          trackId: 'tcga_brca_mutations',
          row: 'HR+/HER2-',
          loc: '3:179,218,303',
          fracY: 0,
        },
        dx: 0,
        dy: -80,
      },
    ],
  },

  {
    mode: 'url',
    name: 'tcga/mutations_pik3ca_lollipop',
    url: sessionSpec(KG_CONFIG, {
      sessionTracks: [
        pageTrack(MUTATIONS_DOC, 'uniprot_domains_pik3ca'),
        pageTrack(MUTATIONS_DOC, 'tcga_brca_lollipop'),
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: PIK3CA_CODING_EXONS,
          trackLabels: 'offset',
          tracks: [
            { ...MANE_TRACK, height: 44 },
            { trackId: 'uniprot_domains_pik3ca', height: 44 },
            { trackId: 'tcga_brca_lollipop', height: 260 },
          ],
        },
      ],
    }),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 180000,
    viewportWidth: 1500,
    viewportHeight: 645,
  },

  // TP53 by subtype at half a pixel per row draws its density difference as a
  // wash; mutations_cdh1_histology carries the grouping.

  // The recurrence rows genome-wide, where one interval per gene draws as a
  // spike per mutated gene and each subtype's tallest spike is a different one.
  {
    mode: 'url',
    name: 'tcga/mutation_recurrence_genome',
    url: sessionSpec(KG_CONFIG, {
      sessionTracks: [MUTATION_RECURRENCE_BY_SUBTYPE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          regions: HG38_MAIN_CHROMS,
          trackLabels: 'offset',
          tracks: [
            {
              trackId: MUTATION_RECURRENCE_TRACK_ID,
              height: SUBTYPE_ROWS_HEIGHT,
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('wiggle-display'),
    readyTimeout: 180000,
    viewportWidth: 1300,
    viewportHeight: SUBTYPE_ROWS_HEIGHT + 210,
    annotations: [
      // Each leader comes down onto its spike's tip from nearly straight
      // above: the head stops 14px short of its target, which along a 1px
      // spike reads as pointing at it and across one reads as a miss.
      subtypeCallout({
        trackId: MUTATION_RECURRENCE_TRACK_ID,
        text: 'TP53',
        locus: '17:7,670,683',
        row: 'triple-negative',
        // 81.8% on the 0..100 axis
        fracY: 0.2,
        // up in the HER2+ row's flat stretch left of chr17, so the leader comes
        // down along the spike
        labelRows: -0.55,
        labelDx: -20,
      }),
      subtypeCallout({
        trackId: MUTATION_RECURRENCE_TRACK_ID,
        text: 'PIK3CA',
        locus: '3:179,199,065',
        row: 'HR+/HER2-',
        // 41.1% on the 0..100 axis
        fracY: 0.6,
        labelRows: -0.5,
        labelDx: 30,
      }),
    ],
  },
]
