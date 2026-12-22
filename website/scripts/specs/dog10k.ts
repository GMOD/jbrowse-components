import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession, sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// Figures for the four Dog10K tutorials. test_data/dog10k/config.json reads
// data built by the scripts/build_dog10k_* scripts.

const DOG_CONFIG = 'test_data/dog10k/config.json'

interface SampleRow {
  name: string
  label: string
  color?: string
}

function arrangedSamples(rows: SampleRow[]) {
  const tinted = rows.filter(r => r.color)
  return {
    rows: {
      sort: rows.map(r => r.name),
      labels: Object.fromEntries(rows.map(r => [r.name, r.label])),
      ...(tinted.length
        ? { colors: Object.fromEntries(tinted.map(r => [r.name, r.color!])) }
        : {}),
    },
  }
}

// IDs in the VCF's own order. The track facets them on the samples table's
// `clade`.
const CEA_GROUPS = [
  {
    label: 'Collie',
    ids: Array.from(
      { length: 13 },
      (_, i) => `COLL0000${String(i + 1).padStart(2, '0')}`,
    ),
  },
  {
    label: 'Shetland Sheepdog',
    ids: ['SSHP000001', 'SSHP000002', 'SSHP000003', 'SSHP000004'],
  },
  {
    label: 'Lancashire Heeler',
    ids: ['LANC000001', 'LANC000002', 'LANC000003', 'LANC000004'],
  },
  {
    label: 'Silken Windhound',
    ids: ['SKWH000001', 'SKWH000002'],
  },
  {
    label: 'Australian Shepherd',
    ids: ['AUSS000001', 'AUSS000002', 'AUSS000003'],
  },
  {
    label: 'German Shepherd',
    ids: ['GRSD000002', 'GRSD000003'],
  },
  {
    label: 'Labrador Retriever',
    ids: ['LABR000001', 'LABR000002', 'LABR000003', 'LABR000004'],
  },
  {
    label: 'Wolf',
    ids: ['CLUPGR000001', 'CLUPGR000002', 'CLUPGR000003', 'CLUPGR000004'],
  },
]

// Carrier breeds first, then two non-carriers, then the wolves as the control.
const CYP_GROUPS = [
  { label: 'German Hound', color: '#0072B2', n: 6, prefix: 'GHND' },
  { label: 'Bohemian Shepherd', color: '#0072B2', n: 6, prefix: 'BHSP' },
  { label: 'Shetland Sheepdog', color: '#0072B2', n: 4, prefix: 'SSHP' },
  { label: 'Black Russian Terrier', color: '#0072B2', n: 5, prefix: 'BRTR' },
  { label: 'Keeshond', color: '#0072B2', n: 5, prefix: 'KEES', from: 2 },
  { label: 'Labrador Retriever', color: '#999999', n: 5, prefix: 'LABR' },
  { label: 'Boxer', color: '#999999', n: 4, prefix: 'BOXR' },
  { label: 'Wolf', color: '#E69F00', n: 4, prefix: 'CLUPGR' },
]

const CYP_ROWS = arrangedSamples(
  CYP_GROUPS.flatMap(({ label, color, n, prefix, from = 1 }) =>
    Array.from({ length: n }, (_, i) => ({
      name: `${prefix}${String(from + i).padStart(6, '0')}`,
      label: `${label} ${i + 1}`,
      color,
    })),
  ),
)

// Ids are spelled out because two runs have holes: no CLUPCN000008, and the
// Tajikistan wolves are 3 and 5. The swatch is the track's own `rows.color:
// 'group'`.

const AMY2B_GROUPS: [string, string[]][] = [
  [
    'Labrador Retriever',
    [
      'LABR000001',
      'LABR000002',
      'LABR000003',
      'LABR000004',
      'LABR000005',
      'LABR000006',
    ],
  ],
  [
    'Boxer',
    ['BOXR000001', 'BOXR000002', 'BOXR000003', 'BOXR000004', 'BOXR000005'],
  ],
  ['Greenland Dog', ['GREE000001', 'GREE000002', 'GREE000003']],
  ['Alaskan Malamute', ['AMAL000001', 'AMAL000002', 'AMAL000003']],
  ['Samoyed', ['SAMO000001', 'SAMO000002', 'SAMO000003', 'SAMO000004']],
  ['English Springer Spaniel', ['ESSP000001', 'ESSP000002', 'ESSP000003']],
  [
    'Czechoslovakian Wolfdog',
    ['CZEC000001', 'CZEC000002', 'CZEC000003', 'CZEC000004'],
  ],
  ['Alaska village dog', ['VILLAK000001', 'VILLAK000002', 'VILLAK000003']],
  [
    'Greece wolf',
    [
      'CLUPGR000001',
      'CLUPGR000002',
      'CLUPGR000003',
      'CLUPGR000004',
      'CLUPGR000005',
      'CLUPGR000006',
      'CLUPGR000007',
      'CLUPGR000008',
      'CLUPGR000009',
      'CLUPGR000010',
      'CLUPGR000011',
      'CLUPGR000012',
    ],
  ],
  [
    'Sweden wolf',
    [
      'CLUPSE000001',
      'CLUPSE000002',
      'CLUPSE000003',
      'CLUPSE000004',
      'CLUPSE000005',
      'CLUPSE000006',
    ],
  ],
  ['Portugal wolf', ['CLUPPT000001', 'CLUPPT000002']],
  [
    'Russia wolf',
    [
      'CLUPRU000001',
      'CLUPRU000002',
      'CLUPRU000003',
      'CLUPRU000004',
      'CLUPRU000005',
      'CLUPRU000006',
      'CLUPRU000007',
      'CLUPRU000008',
      'CLUPRU000009',
      'CLUPRU000010',
      'CLUPRU000011',
      'CLUPRU000012',
      'CLUPRU000013',
      'CLUPRU000014',
    ],
  ],
  [
    'China wolf',
    [
      'CLUPCN000001',
      'CLUPCN000002',
      'CLUPCN000003',
      'CLUPCN000004',
      'CLUPCN000005',
      'CLUPCN000006',
      'CLUPCN000007',
      'CLUPCN000009',
      'CLUPCN000010',
    ],
  ],
  [
    'Iran wolf',
    [
      'CLUPIR000001',
      'CLUPIR000002',
      'CLUPIR000003',
      'CLUPIR000004',
      'CLUPIR000005',
      'CLUPIR000006',
    ],
  ],
  ['Tajikistan wolf', ['CLUPTJ000003', 'CLUPTJ000005']],
  ['Azerbaijan wolf', ['CLUPAZ000001']],
  ['Eurasia wolf', ['CLUPEA000001']],
  ['Europe wolf', ['CLUPEU000002']],
  ['Kazakhstan wolf', ['CLUPKZ000002']],
]

const AMY2B_ROWS = arrangedSamples(
  AMY2B_GROUPS.flatMap(([label, ids]) =>
    ids.map((name, i) => ({
      name,
      label: ids.length === 1 ? label : `${label} ${i + 1}`,
    })),
  ),
)

const CEA_ROWS = arrangedSamples(
  CEA_GROUPS.flatMap(({ label, ids }) =>
    ids.map((name, i) => ({
      name,
      label: ids.length > 1 ? `${label} ${i + 1}` : label,
    })),
  ),
)

// One domain for both halves of dog10k-size-fst-scan, so the zoom's peak is the
// same height as the point it comes from. Autoscaling only one half parts the
// axes.
const FST_DOMAIN_MAX = 0.8
const FST_AXIS = {
  encoding: {
    y: {
      scale: { domainMin: 0, domainMax: FST_DOMAIN_MAX },
      axis: { title: 'Hudson Fst' },
    },
  },
}

const FST_LANE_H = 240

// Px below the track's top edge where a score lands, so a callout sits at a
// peak. wiggle-core's `axisPlotBox` insets the plot 5px at each end, and the
// track element starts 6px above the display.
const fstY = (fst: number, h = FST_LANE_H) =>
  Math.round(6 + (h - 5) - (fst / FST_DOMAIN_MAX) * (h - 10))

// A peak is named from the side at its own height: HMGA2 sits within ~40px of
// the axis top at any lane height, so a pill above it clips. `side` is which
// way the pill hangs.
const fstCallout = (
  trackId: string,
  locus: string,
  text: string,
  fst: number,
  side: 1 | -1 = 1,
) => [
  {
    type: 'text' as const,
    text,
    fontSize: 20,
    leader: true,
    anchor: { trackId, loc: locus, fracY: 0, dy: fstY(fst) },
    dx: side * 150,
  },
]

// The 99.9th percentile of the scan's 11,158 windows, which
// build_dog10k_size_fst.sh prints. Only the 200 kb lane gets it: a quantile
// belongs to its window size, and the 20 kb and per-site lanes are other
// distributions.
const FST_AXIS_RULED = {
  encoding: {
    y: {
      ...FST_AXIS.encoding.y,
      // A rule naming no color draws in the chrome's grey.
      rules: [
        { value: 0.295, color: 'rgb(200,60,60)', label: '99.9th percentile' },
      ],
    },
  },
}

const IGF1_PEAK_WINDOW = 'chr15:41,400,000-41,600,000'

// The 140 kb core the row order is clustered over, and the drawn window.
// dog10k-igf1-haplotype and the video tour both read these.
const IGF1_CLUSTER_CORE = 'chr15:41,440,000-41,580,000'
const IGF1_DRAWN_WINDOW = 'chr15:41,348,000-41,752,000'
// The figure's frame: the stretch where per-site Fst clears 0.5
// (dog10k_igf1_fst.bed.gz has 66 such sites, 41,455,349-41,603,412, 60 of
// them inside this window). 107 columns at ~13 px each; the 606 across the
// drawn window were sub-pixel.
const IGF1_HIGH_FST = 'chr15:41,478,000-41,572,000'

// Purple, orange and red swatches: the default steel blue for toy/small read
// as one more genotype blue.
const IGF1_SIZE_COLORS = {
  field: 'size',
  scale: {
    domain: ['Toy/small', 'Giant', 'Gray wolf'],
    range: ['#7B3294', '#E69F00', '#D62728'],
  },
}

// The clustering tour's start: the figure's matrix with no row order yet. The
// Fst lane is left out, since nothing in it moves during the route.
export const dog10kVideoFixtures = {
  config: DOG_CONFIG,
  clusterCore: IGF1_CLUSTER_CORE,
  drawnWindow: IGF1_DRAWN_WINDOW,
  matrixTrackId: 'dog10k_igf1_haplotype',
  unclusteredSession: (loc: string) =>
    lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc,
      tracks: [
        {
          trackId: 'canFam4_ncbi_refseq',
          transcripts: { mode: 'representative' },
          height: 80,
        },
        {
          trackId: 'dog10k_igf1_haplotype',
          variantLayout: 'columns',
          height: 620,
          connectors: { height: 34 },
          rows: { color: 'size' },
        },
      ],
    }),
}

// The submitters' GenBank CDS for each retrocopy; build_dog10k_fgf4_synteny.sh
// fails if either is a `join(...)`.

const RETRO_TRACKS = (genesTrackId: string) => [
  {
    trackId: genesTrackId,
    height: 55,
  },
]

// `parent` and `retro` must be derived together: a retrocopy is 1,066 bp
// shorter than the reference span it covers, so the rows never share a scale.
function fgf4SyntenySession(parent: string, retro: Record<string, string>) {
  return sessionSpec(DOG_CONFIG, {
    views: [
      {
        type: 'LinearSyntenyView',
        // Linear: a bezier bows away from the block edges the figure is about.
        mark: { interpolate: 'linear' },
        encoding: { opacity: 0.45 },
        // Level 0 is retro-CFA18 against the parent, level 1 the parent against
        // retro-CFA12.
        tracks: [['dog10k_fgf4_retro_cfa18'], ['dog10k_fgf4_retro_cfa12']],
        views: [
          {
            assembly: 'FGF4retro-CFA18',
            loc: retro['FGF4retro-CFA18']!,
            tracks: RETRO_TRACKS('dog10k_fgf4_retro_cfa18_genes'),
          },
          {
            assembly: 'UU_Cfam_GSD_1.0',
            loc: parent,
            tracks: [
              {
                trackId: 'canFam4_ncbi_refseq',
                height: 60,
              },
              // 330 = 55 rows x 6 px, in fit-to-height mode. Below 6 px a row
              // draws a bare swatch with no name (MIN_TEXT_ROW_HEIGHT).
              // No body-shape swatches: the spaniels carry both calls but sit
              // in the standard-proportioned group with the Labradors, so the
              // carrier block ran past its swatch. The callouts name the groups.
              {
                trackId: 'dog10k_fgf4_svs',
                height: 330,
                // The caption names the carriers; the key sat on the rows.
                legend: { show: false },
              },
            ],
          },
          {
            assembly: 'FGF4retro-CFA12',
            loc: retro['FGF4retro-CFA12']!,
            tracks: RETRO_TRACKS('dog10k_fgf4_retro_cfa12_genes'),
          },
        ],
      },
    ],
  })
}

export const dog10kSpecs: ScreenshotSpec[] = [
  // Wolfdog local ancestry on chr1, painted by FLARE. The build script removes
  // the eight gray wolves from the reference panel so FLARE paints them as a
  // positive control.
  //
  // Genome-wide needs a FLARE run and a re-upload per chromosome
  // (build_dog10k_wolfdog_ancestry.sh takes one); a `loc` change cannot do it.
  {
    mode: 'url',
    name: 'dog10k-wolfdog-ancestry',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr1:1-123,556,469',
      tracks: [
        {
          trackId: 'dog10k_wolfdog_named',
          // 64 rows, above the 6px a row label needs.
          height: 700,
          // Rows are haplotype pairs; without separators the row count cannot
          // be read.
          rows: { axis: { grid: true } },
        },
      ],
    }),
    readyText: 'chr1',
    // The legend renders only once features are binned; canvasDrawn can flip on
    // an empty first paint.
    readySelector: '[data-testid="floating-legend"]',
    readyTimeout: 60000,
    viewportHeight: 905,
    // Every pill sits on painted rows, so each points at the rows it names.
    // Gray wolves 5 and 6 are CLUPSE000001-2, the two Swedish wolves
    // (build_dog10k_wolfdog_ancestry.sh's target table).
    annotations: [
      {
        type: 'text',
        text: 'Gray wolves, held out of the panel',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_wolfdog_named',
          row: 'Gray wolf 3 hap1',
          loc: 'chr1:30,000,000',
        },
        dx: 420,
      },
      {
        type: 'text',
        text: 'Two Swedish wolves: partly painted dog',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_wolfdog_named',
          row: 'Gray wolf 5 hap2',
          loc: 'chr1:30,000,000',
        },
        dx: 420,
      },
      {
        type: 'text',
        text: 'Saarloos Wolfdogs: long wolf blocks',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_wolfdog_named',
          // Inside its 30.88-44.61 Mb wolf block (dog10k_wolfdog_named.chr1.bed.gz).
          row: 'Saarloos 3 hap1',
          loc: 'chr1:38,000,000',
        },
        dx: 440,
        dy: 10,
      },
      {
        type: 'text',
        text: 'Czechoslovakian Wolfdogs too',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_wolfdog_named',
          row: 'Czechoslovakian 3 hap1',
          loc: 'chr1:100,000,000',
        },
        dx: -380,
        dy: 30,
      },
    ],
  },

  // Runs of homozygosity on chr38 (build_dog10k_roh.sh).
  {
    mode: 'url',
    name: 'dog10k-roh',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr38:1-24,803,098',
      tracks: [{ trackId: 'dog10k_roh', height: 700 }],
    }),
    readyText: 'chr38',
    readySelector: '[data-testid="floating-legend"]',
    readyTimeout: 60000,
    viewportHeight: 905,
  },

  // The right edge of Collie 3's 15.1 Mb run, chr38:20,701,280, over the
  // Collies alone: with all 51 rows the edge is lost.
  {
    mode: 'url',
    name: 'dog10k-roh-edge',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr38:20,650,000-20,750,000',
      tracks: [
        {
          trackId: 'dog10k_roh',
          height: 130,
          rows: { kept: ['Collie 2', 'Collie 3', 'Collie 4'] },
        },
        { trackId: 'dog10k_roh_genotypes', height: 280 },
      ],
    }),
    readySelector: displayPainted('variant-display'),
    readyTimeout: 120000,
    viewportHeight: 665,
  },

  // dog10k-wolfdog-block-genotypes and its tutorial section were deleted on
  // review. build_dog10k_wolfdog_ancestry.sh still prints the per-edge marker
  // check; do not re-add a figure for it.

  {
    mode: 'url',
    name: 'dog10k-nhej1-cea-deletion',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      // The 7.8 kb deletion takes a quarter of the frame, with NHEJ1's last
      // exons to its right. A right edge past 25,596,000 adds a fourth packed
      // gene row the 110px track cannot fit.
      loc: 'chr37:25,560,000-25,592,000',
      // No highlight: the tint washes the het/hom blues against an untinted
      // legend.
      tracks: [
        {
          trackId: 'canFam4_ncbi_refseq',
          height: 110,
        },
        // OMIA's record, lifted from CanFam3.1, spans the same deletion the
        // Dog10K genotypes are of.
        {
          trackId: 'omia_dog_variants',
          height: 60,
        },
        {
          trackId: 'dog10k_nhej1_svs',
          height: 560,
          ...CEA_ROWS,
          facet: {
            field: 'clade',
            sort: ['Collie clade', 'Other breeds', 'Gray wolf'],
          },
          // The 3,432 bp deletion 4 kb downstream is no-call in the four
          // homozygous Collies and paints a yellow stripe against them. `start`
          // is POS-1.
          filter: [{ field: 'start', equal: 25574004 }],
          // The caption decodes the two blues; the key sat on the Collie rows.
          legend: { show: false },
        },
      ],
    }),
    readyText: 'chr37',
    readyTimeout: 90000,
    viewportHeight: 1044,
    // Carriers: 11 of 13 Collies, 2 of 4 Shetland Sheepdogs, 1 of 2 Silken
    // Windhounds; no other row (bcftools query on dog10k_nhej1_svs.vcf.gz).
    annotations: [
      {
        type: 'text',
        text: 'Only Collie-clade dogs carry it',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_nhej1_svs',
          row: 'Collie clade',
          loc: 'chr37:25,574,005-25,581,807',
          alignX: 'left',
        },
        dx: -260,
      },
    ],
  },

  // AMY2B and RNASE1 as two columns of one matrix: dog10k_diet_svs.vcf.gz is
  // the two slices concatenated (build_dog10k_amy2b_sv.sh), so every animal is
  // one row across both. The duplication is carried by 27 of the 31 dogs and 5
  // of the 55 wolves, the insertion by 26 wolves (all heterozygous) and no dog.
  // Stacked as two app screenshots, the 3000x5112 composite drew its row labels
  // at ~3 px in the page column.
  //
  // RefSeq names the genes LOC607460 (AMY2B) and LOC475395 (RNASE1); the pills
  // supply the names. Each points at its record's column, in the facet band
  // that carries it: the duplication in the breed dogs, the insertion in the
  // wolves.
  {
    mode: 'url',
    name: 'dog10k-diet-genes',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr6:47,370,000-47,395,000 chr15:18,160,000-18,169,000',
      tracks: [
        {
          trackId: 'canFam4_ncbi_refseq',
          height: 90,
        },
        {
          trackId: 'dog10k_diet_svs',
          height: 860,
          ...AMY2B_ROWS,
          // The caption decodes the blues and the facet labels name the
          // groups.
          legend: { show: false },
        },
      ],
    }),
    readyText: 'chr6',
    readyTimeout: 90000,
    // The matrix is two columns wide whatever the width, so a narrower frame
    // only trims blank track either side of it.
    viewportWidth: 1000,
    viewportHeight: 1210,
    annotations: [
      {
        type: 'text',
        text: 'AMY2B duplication',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'dog10k_diet_svs',
          row: 'Breed dog',
          loc: 'chr6:47,375,677',
        },
        dx: 260,
        dy: 0,
      },
      {
        type: 'text',
        text: 'RNASE1 insertion',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'dog10k_diet_svs',
          row: 'Gray wolf',
          loc: 'chr15:18,164,072',
        },
        dx: 220,
        dy: 0,
      },
    ],
  },

  // Hudson Fst per 200 kb window between toy/small and giant animals, as a
  // GWASTrack whose score column is Fst (`scoreTransform: 'none'`).
  {
    mode: 'url',
    name: 'dog10k-size-fst-scan-genome',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      // The scan is autosomal, so chrX would be an empty lane.
      regions: Array.from({ length: 38 }, (_, i) => `chr${i + 1}`),
      tracks: [
        {
          trackId: 'dog10k_size_fst',
          height: FST_LANE_H,
          ...FST_AXIS_RULED,
        },
      ],
    }),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 120000,
    viewportHeight: 460,
    // chr10 takes thirteen of the top fourteen windows, so each label sits on
    // the highest window overlapping its gene. The scores are the drawn
    // points', read off the capture; fstCallout turns them into heights.
    annotations: [
      ...fstCallout(
        'dog10k_size_fst',
        'chr10:8,600,000-8,800,000',
        'HMGA2',
        0.738,
      ),
      ...fstCallout('dog10k_size_fst', IGF1_PEAK_WINDOW, 'IGF1', 0.367),
      // chr34 sits against the view's right edge.
      ...fstCallout(
        'dog10k_size_fst',
        'chr34:18,600,000-18,800,000',
        'IGF2BP2',
        0.287,
        -1,
      ),
    ],
  },

  // The IGF1 zoom, on the same axis as the whole-genome half.
  {
    mode: 'url',
    name: 'dog10k-size-fst-scan-igf1',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr15:40,600,000-42,600,000',
      highlight: [IGF1_PEAK_WINDOW],
      tracks: [
        {
          trackId: 'canFam4_ncbi_refseq',
          transcripts: { mode: 'representative' },
          compactness: 'compact',
          height: 90,
        },
        {
          // A 20 kb rebin over this window (build_dog10k_size_fst.sh
          // WINDOW=20000). At 10 kb the peak windows fall to the MIN_SITES=20
          // floor and a quarter of the windows drop out.
          trackId: 'dog10k_size_fst_igf1_20kb',
          height: FST_LANE_H,
          // At 9 px the rules merge into a band.
          marks: [{ mark: 'rule', encoding: { y: 'score', strokeWidth: 6 } }],
          ...FST_AXIS,
        },
      ],
    }),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 120000,
    viewportHeight: 576,
    annotations: [
      {
        type: 'text',
        text: 'IGF1',
        fontSize: 20,
        anchor: {
          trackId: 'dog10k_size_fst_igf1_20kb',
          loc: IGF1_PEAK_WINDOW,
          fracY: 0,
          dy: 30,
        },
      },
    ],
  },

  // The trapezoid's narrow end is solved for: chr15 is under 3 px of the
  // whole-genome row, so 0.5% off lands on another chromosome. L and W come
  // from a least-squares fit over the row's own region dividers:
  //
  //   x = L + f * W  ->  L = 12.5, W = 2975.8  (3000 px wide)
  //
  // popgen/in2lt_inversion's independent fit agrees. Re-derive by fitting the
  // columns dark across the score band against the cumulative shares in
  // UU_Cfam_GSD_1.0.chrom.sizes.
  {
    mode: 'compose',
    name: 'dog10k-size-fst-scan',
    parts: ['dog10k-size-fst-scan-genome', 'dog10k-size-fst-scan-igf1'],
    gutter: 120,
    annotations: [
      {
        type: 'trapezoid',
        fromAnchor: {
          selector: '[data-part="0"]',
          fracX: [0.52108, 0.52198],
        },
        anchor: { selector: '[data-part="1"]' },
      },
    ],
  },

  // The FGF4 retrogene. A retrocopy's reads pile onto the parent's exons, so
  // Manta calls a deletion of each intron; build_dog10k_fgf4_retrogene.sh
  // asserts both records' spans against the RefSeq introns. The ribbons align
  // the two deposited retrocopies (MF040222, MF040221) back to the parent, and
  // build_dog10k_fgf4_synteny.sh asserts their gaps are the introns.
  //
  // Positional, not a matrix: the claim is that the two blocks land in the gene
  // model's two gaps. Row labels and swatches come from the adapter's
  // `samplesTsvLocation`; the swatch is body shape, never genotype.
  //
  // Three levels with the parent in the middle, since as two regions of one row
  // the retrocopies' ribbons would cross.
  {
    mode: 'url',
    name: 'dog10k-fgf4-retrogene-synteny',
    // 48,872,890 is where the CFA18 alignment ends. The retrocopy ranges come
    // from walking each PAF's CIGAR; a row showing more trails ribbon-free
    // sequence.
    url: fgf4SyntenySession('chr18:48,869,100-48,872,900', {
      'FGF4retro-CFA18': 'FGF4retro-CFA18:1-2625',
      'FGF4retro-CFA12': 'FGF4retro-CFA12:2-2639',
    }),
    readyText: 'chr18',
    readyTimeout: 90000,
    // 5:3 below the app bar, so the tutorial card shows all three levels
    viewportWidth: 1800,
    viewportHeight: 1128,
    // The three labels sit under each gene line over its 3' UTR, which is
    // empty track; at the CDS start they covered the exons.
    annotations: [
      {
        type: 'text' as const,
        fontSize: 18,
        text: 'CFA18 retrocopy: no introns',
        anchor: {
          view: [0, 0],
          trackId: 'dog10k_fgf4_retro_cfa18_genes',
          loc: 'FGF4retro-CFA18:1,900',
          fracY: 1,
          dy: -26,
        },
      },
      {
        type: 'text' as const,
        fontSize: 18,
        text: 'Parent FGF4: two introns',
        anchor: {
          view: [0, 1],
          trackId: 'canFam4_ncbi_refseq',
          loc: 'chr18:48,872,200',
          fracY: 1,
          dy: -26,
        },
      },
      {
        type: 'text' as const,
        fontSize: 18,
        text: 'CFA12 retrocopy: no introns',
        anchor: {
          view: [0, 2],
          trackId: 'dog10k_fgf4_retro_cfa12_genes',
          loc: 'FGF4retro-CFA12:1,900',
          fracY: 1,
          dy: -26,
        },
      },
      // The two DEL records' bars, above the genotype rows.
      {
        type: 'text' as const,
        fontSize: 18,
        text: 'Each intron called as a deletion',
        leader: true,
        anchor: {
          view: [0, 1],
          trackId: 'dog10k_fgf4_svs',
          loc: 'chr18:48,870,419-48,870,952',
          fracY: 0,
          dy: 20,
        },
        dx: 420,
        dy: 20,
      },
      // 55 rows at 6 px draw no names, so the two groups are named here:
      // every Dachshund, Basset, Corgi and spaniel is 0/1 at both records,
      // every Labrador, German Shepherd and Greek wolf 0/0.
      {
        type: 'text' as const,
        fontSize: 18,
        text: 'Short-legged breeds and spaniels: all carry both',
        leader: true,
        anchor: {
          view: [0, 1],
          trackId: 'dog10k_fgf4_svs',
          row: 'Basset Hound 4',
          loc: 'chr18:48,870,600',
        },
        dx: 620,
      },
      {
        type: 'text' as const,
        fontSize: 18,
        text: 'Labradors, Shepherds, wolves: none',
        leader: true,
        anchor: {
          view: [0, 1],
          trackId: 'dog10k_fgf4_svs',
          row: 'Greek wolf 6',
          loc: 'chr18:48,870,600',
        },
        dx: 620,
      },
    ],
  },

  // The reads behind the FGF4 intron calls, sliced from the Dog10K CRAMs by
  // build_dog10k_sv_reads.sh. CHIH000005 is 0/1 at both records; GREE000003
  // 0/0. The carrier's 75 split reads cluster at exon 1's end, around exon 2
  // and at exon 3's start; the non-carrier's 11 sit only at the gene's far 3'
  // end, past this frame.
  {
    mode: 'url',
    name: 'dog10k-fgf4-reads',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr18:48,869,000-48,871,300',
      tracks: [
        { trackId: 'canFam4_ncbi_refseq', height: 60 },
        {
          trackId: 'dog10k_fgf4_reads_chih',
          facet: 'split',
          height: 360,
        },
        { trackId: 'dog10k_fgf4_reads_gree', height: 220 },
      ],
    }),
    readyText: 'chr18',
    readyTimeout: 120000,
    viewportHeight: 940,
    annotations: [
      {
        type: 'text',
        text: 'Carrier: reads split at the exon ends',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'dog10k_fgf4_reads_chih',
          loc: 'chr18:48,869,782',
          fracY: 0.3,
        },
        dx: 330,
        dy: 0,
      },
      {
        type: 'text',
        text: 'Non-carrier: none split here',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'dog10k_fgf4_reads_gree',
          loc: 'chr18:48,869,782',
          fracY: 0.5,
        },
        dx: 330,
        dy: 0,
      },
    ],
  },

  // No whole-collection figure for `dog10k_fgf4_cohort_svs`: 1,879 rows in 520
  // px alias, so stripe density misstates the carrier rate.

  // CYP1A2's nonsense variant (Meadows et al. 2023, Fig 10), position derived
  // by translating the reference CDS. No wolf or coyote in the collection
  // carries it.
  {
    mode: 'url',
    name: 'dog10k-cyp1a2-nonsense',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      // 31 bp: the stop's column is ~48 px wide, and the reference
      // translation's own stop codons (38,261,603 and 38,261,673) stay out of
      // frame, where they read as "the stop".
      loc: 'chr30:38,261,620-38,261,650',
      // translation.frame paints the translation rows in the gene track's CDS
      // palette, so the coding frame matches the gene's pink. A view prop, not
      // a display one.
      translation: { frame: true },
      // No highlight: the tint washes the het/hom blues against an untinted
      // legend.
      tracks: [
        {
          trackId: 'UU_Cfam_GSD_1.0-ReferenceSequenceTrack',
          forward: { show: true },
          reverse: { show: false },
          translation: { show: true },
          height: 80,
        },
        {
          trackId: 'canFam4_ncbi_refseq',
          height: 60,
        },
        {
          trackId: 'dog10k_cyp1a2_snvs',
          height: 500,
          ...CYP_ROWS,
          // Only the stop-gained site: every wolf here carries 38,261,650, and
          // an unfiltered column would put a full wolf row beside the claim.
          // `start` is POS-1.
          filter: [{ field: 'start', equal: 38261634 }],
          // The caption decodes the two blues; the key sat under the pill.
          legend: { show: false },
        },
      ],
    }),
    readyText: 'chr30',
    readyTimeout: 90000,
    viewportHeight: 971,
    annotations: [
      {
        type: 'text',
        text: 'CGA → TGA: Arg373 becomes a stop',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'UU_Cfam_GSD_1.0-ReferenceSequenceTrack',
          loc: 'chr30:38,261,635',
          fracY: 1,
        },
        dx: 300,
        dy: 150,
      },
      // A homozygous carrier (build_dog10k_cyp1a2.sh prints the genotypes).
      {
        type: 'text',
        text: 'Two copies: no working CYP1A2',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_cyp1a2_snvs',
          row: 'Bohemian Shepherd 5',
          loc: 'chr30:38,261,635',
        },
        dx: 320,
        dy: 0,
      },
    ],
  },

  // `dog10k_cyp1a2_cn` has no figure: its fifteen CRAMs are an arbitrary set of
  // dogs, and the cohort painting below covers every canid.

  // CYP1A2 copy number across the collection, from SNV-callset DP against each
  // dog's own flank depth, rounded per window. 5 kb windows stepped by 1 kb:
  // narrower windows speckle the flat baseline (build_dog10k_cyp1a2_cn.sh).
  // Clustered on the whole profile, so bands are element extents.
  {
    mode: 'url',
    name: 'dog10k-cyp1a2-cohort-copy-number',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr30:38,210,000-38,395,000',
      tracks: [
        {
          trackId: 'canFam4_ncbi_refseq',
          height: 90,
        },
        {
          // The CpG island explains the white stripe through every row at
          // chr30:38,289,000-38,293,000: a dropped window paints nothing. See
          // MINUNIQUE in scripts/build_dog10k_cyp1a2_cn.sh.
          trackId: 'dog10k_cyp1a2_cpg',
          // Two rows: the labels collide before the islands do.
          height: 62,
        },
        // The caption decodes the colors; the key sat over the wolves' rows.
        {
          trackId: 'dog10k_cyp1a2_breed_cn',
          height: 380,
          legend: { show: false },
        },
        {
          trackId: 'dog10k_cyp1a2_cohort_cn',
          height: 300,
          runClustering: true,
          legend: { show: false },
          // No breed swatch: the four named groups are ~10 px of this lane, and
          // `facet: 'group'` pulls them out of the clustered order.
        },
      ],
    }),
    readyText: 'chr30',
    // The dendrogram lands last; the row labels appear while rows are still in
    // file order.
    readySelector:
      'body:has([data-testid="tree_sidebar_dendrogram"]) [data-testid="mark-row-labels"]',
    readyTimeout: 180000,
    viewportHeight: 1162,
    // 1,604 of 1,987 canids call three or more copies at 38,262,000
    // (dog10k_cyp1a2_cohort_cn.bed.gz); the pill hangs over the flat right half.
    annotations: [
      {
        type: 'text',
        text: 'Extra copies over CYP1A2',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_cyp1a2_cohort_cn',
          loc: 'chr30:38,262,000',
          fracY: 0.3,
        },
        dx: 420,
        dy: 0,
      },
    ],
  },

  // The IGF1 haplotype as a clustered genotype matrix over 167 canids. The
  // matrix gives every SNV one column, so shared alleles form a solid band.
  //
  // `clusterRegion` orders rows on the 140 kb differentiated core whatever is
  // drawn. The build's VCF and Fst BED stop at chr15:41,350,031-41,749,214, so
  // a wider frame paints flank with no data.
  //
  // Stays clustered: grouping by size assumes what clustering shows.
  {
    mode: 'url',
    name: 'dog10k-igf1-haplotype',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: IGF1_HIGH_FST,
      tracks: [
        {
          trackId: 'canFam4_ncbi_refseq',
          // The same glyph mode as dog10k-size-fst-scan-igf1 above it on the
          // page.
          transcripts: { mode: 'representative' },
          height: 80,
        },
        // Per-site Hudson Fst over the matrix's own VCF: each point is one
        // column.
        {
          trackId: 'dog10k_igf1_fst',
          height: 150,
          ...FST_AXIS,
        },
        {
          trackId: 'dog10k_igf1_haplotype',
          variantLayout: 'columns',
          height: 620,
          connectors: { height: 34 },
          runClustering: true,
          clusterRegion: IGF1_CLUSTER_CORE,
          rows: { color: IGF1_SIZE_COLORS },
          // The caption decodes the swatches and blues; the key sat on the
          // top rows.
          legend: { show: false },
        },
      ],
    }),
    readyText: 'chr15',
    readySelector: '[data-testid="tree_sidebar_dendrogram"]',
    readyTimeout: 120000,
    // Below ~2px a matrix row becomes a hairline; 620 is 3.7px a row.
    viewportHeight: 1135,
    // Over the 66 sites with Fst > 0.5, toy/small dogs carry the alternate
    // allele on 80% of their copies (49 of 76 above 80%), giants on 15% (55 of
    // 79 below 20%). SHIH000002 is alternate at every one of those sites,
    // BRMD000002 at none.
    annotations: [
      {
        type: 'text',
        text: 'Toy and small dogs: alternate allele',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_igf1_haplotype',
          row: 'SHIH000002',
          loc: 'chr15:41,500,000',
        },
        dx: 330,
        dy: 0,
      },
      {
        type: 'text',
        text: 'Giants: mostly reference',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: 'dog10k_igf1_haplotype',
          row: 'BRMD000002',
          loc: 'chr15:41,500,000',
        },
        dx: 330,
        dy: 0,
      },
    ],
  },
  // GREE000003's reads over the AMY2B duplication (1/1), sliced by
  // build_dog10k_sv_reads.sh: ~124x depth inside against ~20x in the flanks,
  // and split reads at both breakpoints (81 near 47,375,500, 79 near
  // 47,390,000). Every CRAM dog carries the duplication, so no read panel here
  // runs straight through it.
  //
  // At 26 kb a split read is an 8 px stub, so the lower panel is the right
  // junction at base scale: the split reads end at 47,390,531 (samtools: 120M30S
  // from 47,390,412 and the rest), where the unsplit reads run on at flank depth.
  {
    mode: 'url',
    name: 'dog10k-amy2b-reads',
    url: sessionSpec(DOG_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'UU_Cfam_GSD_1.0',
          loc: 'chr6:47,370,000-47,396,000',
          tracks: [
            { trackId: 'canFam4_ncbi_refseq', height: 70 },
            // The split band is mostly empty; the unsplit band's coverage
            // carries the depth claim, so it gets the height.
            {
              trackId: 'dog10k_amy2b_reads_gree',
              facet: 'split',
              coverage: { height: 90 },
              height: 330,
            },
          ],
        },
        {
          type: 'LinearGenomeView',
          assembly: 'UU_Cfam_GSD_1.0',
          loc: 'chr6:47,390,150-47,390,910',
          tracks: [
            // 5 px rows: the 43 split reads and the unsplit band both fit
            {
              trackId: 'dog10k_amy2b_reads_gree',
              facet: 'split',
              coverage: { height: 60 },
              pileup: { mark: { height: 5 } },
              height: 500,
            },
          ],
        },
      ],
    }),
    readyText: 'chr6',
    readyTimeout: 120000,
    viewportHeight: 1170,
    annotations: [
      {
        type: 'text',
        text: 'Depth about six times the flanks',
        fontSize: 18,
        leader: true,
        anchor: {
          view: 0,
          trackId: 'dog10k_amy2b_reads_gree',
          loc: 'chr6:47,383,000',
          fracY: 0.66,
        },
        // left of its anchor, clear of the split-reads pill
        dx: -20,
        dy: -100,
      },
      {
        type: 'text',
        text: 'Split reads at both ends',
        fontSize: 18,
        leader: true,
        anchor: {
          view: 0,
          trackId: 'dog10k_amy2b_reads_gree',
          // The right breakpoint; the pill hangs left of it, above and right
          // of the depth pill.
          loc: 'chr6:47,390,529',
          fracY: 0.35,
        },
        dx: -150,
        dy: -40,
        maxWidth: 400,
      },
      {
        type: 'text',
        text: 'Split reads end at the junction',
        fontSize: 18,
        leader: true,
        anchor: {
          view: 1,
          trackId: 'dog10k_amy2b_reads_gree',
          loc: 'chr6:47,390,531',
          fracY: 0.3,
        },
        dx: 230,
        dy: 0,
      },
    ],
  },

  // CHIH000005 (5 copies in the cohort painting) against GREE000003 (2 copies)
  // over the CYP1A2 element, sliced by build_dog10k_sv_reads.sh: depth 40
  // against 19-20 in the Chihuahua's flanks, flat in the Greenland Dog.
  {
    mode: 'url',
    name: 'dog10k-cyp1a2-reads',
    url: lgvSession(DOG_CONFIG, {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr30:38,236,000-38,289,000',
      tracks: [
        { trackId: 'canFam4_ncbi_refseq', height: 60 },
        // A tall coverage band: the claim is the depth step, which at the
        // default height is a few px against an axis twice its size.
        {
          trackId: 'dog10k_cyp1a2_reads_chih',
          // One axis for both dogs: autoscaled, the two-copy dog's 0-40
          // matched the carrier's 0-80 and the step vanished.
          coverage: {
            height: 130,
            encoding: { y: { scale: { domainMax: 80 } } },
          },
          height: 330,
        },
        {
          trackId: 'dog10k_cyp1a2_reads_gree',
          // One axis for both dogs: autoscaled, the two-copy dog's 0-40
          // matched the carrier's 0-80 and the step vanished.
          coverage: {
            height: 130,
            encoding: { y: { scale: { domainMax: 80 } } },
          },
          height: 330,
        },
      ],
    }),
    readyText: 'chr30',
    readyTimeout: 120000,
    viewportHeight: 1010,
    annotations: [
      {
        type: 'text',
        text: 'Extra copies: depth doubles over CYP1A2',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'dog10k_cyp1a2_reads_chih',
          loc: 'chr30:38,262,000',
          fracY: 0.4,
        },
        dx: 380,
        dy: 40,
      },
      {
        type: 'text',
        text: 'Two copies: flat depth',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'dog10k_cyp1a2_reads_gree',
          loc: 'chr30:38,262,000',
          fracY: 0.4,
        },
        dx: 380,
        dy: 40,
      },
    ],
  },
]
