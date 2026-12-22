import {
  DEMO_CONFIG,
  lgvSession,
  menuCascade,
  sessionSpec,
} from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type {
  Annotation,
  AnnotationAnchor,
  ScreenshotSpec,
} from '../screenshot-spec-types.ts'

// Trio crossover callouts (analyze_trio.md). A trackId that does not match
// fails the spec, so the figures and the helper share these.
export const TRIO_PAINT_TRACK = 'HG02024_VN049_KHVTrio.chr1.hapibd'
export const TRIO_VCF_TRACK = 'HG02024_VN049_KHVTrio.chr1.vcf'

// The six VCF haplotype rows, top to bottom, labelled with the hap-ibd
// painting's own names, which name each row's relationship, so the
// relationship subtitle is off, as analyze_trio.md writes it.
export const TRIO_HAPLOTYPES = [
  { sample: 'HG02024', hp: 1, label: 'Child hap1' },
  { sample: 'HG02024', hp: 2, label: 'Child hap2' },
  { sample: 'HG02025', hp: 1, label: 'Mother hap1' },
  { sample: 'HG02025', hp: 2, label: 'Mother hap2' },
  { sample: 'HG02026', hp: 1, label: 'Father hap1' },
  { sample: 'HG02026', hp: 2, label: 'Father hap2' },
]
export const trioVcfRows = {
  sort: TRIO_HAPLOTYPES.map(h => `${h.sample} HP${h.hp}`),
  labels: Object.fromEntries(
    TRIO_HAPLOTYPES.map(h => [`${h.sample} HP${h.hp}`, h.label]),
  ),
  subtitle: '',
}
export const TRIO_VCF_DISPLAY_H = 260

export const TRIO_MATERNAL_COLORS = { left: '#15a01a', right: '#ff6f00' }
export const TRIO_PATERNAL_COLORS = { left: '#caa200', right: '#8e44ad' }

function crossoverHalves(loc: string, crossover: string) {
  const win = /^(.+):([\d,]+)-([\d,]+)$/.exec(loc)
  const cut = /^(.+):([\d,]+)$/.exec(crossover)
  if (!win || !cut) {
    throw new Error(`trio crossover: "${loc}" / "${crossover}" don't parse`)
  }
  if (win[1] !== cut[1]) {
    throw new Error(`trio crossover: ${cut[1]} is not on ${win[1]}`)
  }
  return {
    left: `${win[1]}:${win[2]}-${cut[2]}`,
    right: `${win[1]}:${cut[2]}-${win[3]}`,
  }
}

// Frames each side of a crossover in the color of the parental copy matched
// there, on both the parent's row and the child's.
export interface TrioCrossover {
  loc: string
  crossover: string
  child: string
  leftSource: string
  rightSource: string
  palette: { left: string; right: string }
  // the painting's two rows, top to bottom, which the step box spans
  paintingRows: readonly [string, string]
  leftText: string
  rightText: string
}

export function crossoverHighlights(opts: TrioCrossover): Annotation[] {
  const { child, crossover, leftSource, rightSource, palette } = opts
  const half = crossoverHalves(opts.loc, crossover)
  const [topRow, bottomRow] = opts.paintingRows
  const step = {
    type: 'box',
    color: '#333',
    fromAnchor: { trackId: TRIO_PAINT_TRACK, row: topRow, loc: crossover },
    anchor: { trackId: TRIO_PAINT_TRACK, row: bottomRow, loc: crossover },
    // An anchored box is inset by `pad`; these frames must meet the rows
    // exactly.
    pad: 0,
    dx: -28,
    width: 56,
  } satisfies Annotation
  const frame = (color: string, locus: string, row: string) =>
    ({
      type: 'box',
      color,
      anchor: { trackId: TRIO_VCF_TRACK, loc: locus, row },
      pad: 0,
    }) satisfies Annotation
  // The captions keep the callout red; the frames' outline colour, never a
  // fill, pairs each half (a tint shifted the genotype blues and greys).
  const caption = (anchor: AnnotationAnchor, text: string) =>
    ({
      type: 'text',
      anchor: { trackId: TRIO_VCF_TRACK, fracY: 1, dy: 27, ...anchor },
      text,
      maxWidth: 600,
    }) satisfies Annotation
  return [
    step,
    {
      type: 'arrow',
      strokeWidth: 2,
      fromAnchor: {
        trackId: TRIO_PAINT_TRACK,
        row: bottomRow,
        loc: crossover,
        fracY: 1,
      },
      anchor: {
        trackId: TRIO_VCF_TRACK,
        loc: crossover,
        row: child,
        fracY: 0,
      },
    },
    frame(palette.left, half.left, leftSource),
    frame(palette.left, half.left, child),
    frame(palette.right, half.right, rightSource),
    frame(palette.right, half.right, child),
    caption({ alignX: 'left', dx: 60 }, opts.leftText),
    caption({ loc: crossover, dx: 50 }, opts.rightText),
  ]
}

// Genes above the matrix for scale: the matrix spaces one column per variant,
// so its x axis shows no distance. Shared with the tour in
// videos/variants.ts.
const TRIO_GENE_LANE = {
  trackId: 'ncbi_refseq_109_hg38_latest',
  compactness: 'compact',
  filter: ['geneLike'],
  height: 80,
}

const TRIO_MATRIX_LOC = 'chr1:62,174,000-65,097,304'

// 74 variants, few enough that each column and its connector resolve. Over it
// the phased calls have child hap1 = father hap2 and child hap2 = mother hap2
// at every site, while the parents' other copies differ at 73 and 71 of them,
// as the hap-ibd painting also has it (Father hap2 and Mother hap2 at 54 Mb).
const TRIO_MATRIX_ZOOM_LOC = 'chr1:53,997,000-54,022,500'

// Each child haplotype beside the parental copy it carries here.
const TRIO_PAIRED_ORDER = [
  'HG02026 HP1',
  'HG02026 HP2',
  'HG02024 HP1',
  'HG02024 HP2',
  'HG02025 HP2',
  'HG02025 HP1',
]

const pairFrame = (top: string, bottom: string, color: string) =>
  ({
    type: 'box',
    color,
    fromAnchor: { trackId: TRIO_VCF_TRACK, row: top },
    anchor: { trackId: TRIO_VCF_TRACK, row: bottom },
    pad: 0,
  }) satisfies Annotation

// The tour opens 1/128th as wide, so seven zoom-outs land on the matrix window.
// Over 2.9 Mb the default display gates at "Too many features".
const TRIO_DENSE_LOC = 'chr1:63,624,200-63,647,100'

export const trioVideoFixtures = {
  vcfTrackId: TRIO_VCF_TRACK,
  zoomOutsToMatrix: 7,
  defaultDisplay: lgvSession(DEMO_CONFIG, {
    assembly: 'hg38',
    loc: TRIO_DENSE_LOC,
    tracks: [TRIO_GENE_LANE, { trackId: TRIO_VCF_TRACK }],
  }),
}

// The child's 30x CRAM from the page, and the father's loaded the same way.
// samtools counts per 10 kb, every primary read: the father reads ~950 over
// 196.80-196.84 Mb against ~1,950 in both flanks, the child ~1,000 against
// ~2,130, and the mother ~2,050 throughout. That is the CFHR3-CFHR1 deletion
// (about 196.76-196.845 Mb) on one copy: a hemizygous call reads as homozygous, so the trio's
// genotypes there break Mendel's rules without a de novo event.
const CHILD_READS = pageTrack('tutorials/analyze_trio.md', 'hg02024_cram')
const FATHER_READS = {
  ...CHILD_READS,
  trackId: 'hg02026_cram',
  name: 'HG02026 high coverage',
  // sliced to this window by scripts/build_cnv_trio_1000g_slices.sh
  uri: 'https://jbrowse.org/demos/kgp-trio/HG02026.chr1_CFHR.cram',
}

// where the child's and the father's 30x depth halves
const DELETION_SPAN = 'chr1:196,766,000-196,844,000'

export const trioSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'trio-basic',
    viewportHeight: 460,
    // Hom-ref, het and hom-alt calls in every row, with sites where the child
    // is het between a hom-ref and a hom-alt parent (236,136,627 and 815).
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: 'chr1:236,136,400-236,137,400',
      tracks: [{ trackId: TRIO_VCF_TRACK, height: 240 }],
    }),
    readyText: 'chr1',
    readyTimeout: 60000,
    // 236,136,627 T>C: child 1|0, mother 0|0, father 1|1
    annotations: [
      {
        type: 'text',
        text: 'Het child: one allele from each parent',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: TRIO_VCF_TRACK,
          row: 'HG02024',
          loc: 'chr1:236,136,627',
        },
        dx: 330,
        dy: 0,
      },
    ],
  },

  {
    mode: 'url',
    name: 'trio-merr',
    viewportHeight: 960,
    // The cells colored by bcftools +mendelian2's INFO/MERR, one cut at 1:
    // de novo candidates near 196.76 Mb, where the 30x CRAMs show the child's
    // alt allele in a parent the low-coverage calls made hom-ref, and a run of
    // errors across CFHR1, inside the deletion the father and child carry.
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [CHILD_READS, FATHER_READS],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          // past the deletion's ends (about 196.76-196.87 Mb), so each read
          // lane's depth has a full-depth flank to step down from
          loc: 'chr1:196,720,000-196,890,000',
          tracks: [
            TRIO_GENE_LANE,
            {
              trackId: TRIO_VCF_TRACK,
              height: 160,
              encoding: {
                color: {
                  field: 'INFO.MERR',
                  scale: {
                    type: 'threshold',
                    domain: [1],
                    range: ['#90a4ae', '#c2185b'],
                    names: ['No Mendelian error', 'Mendelian error'],
                  },
                  legend: { title: 'MERR' },
                },
              },
              // the caption names the pink; the key covered the child's row
              legend: { show: false },
              records: { show: false },
            },
            ...[CHILD_READS, FATHER_READS].map(t => ({
              trackId: t.trackId,
              height: 170,
              // 170 kb of 30x is past the byte budget
              forceLoad: true,
              // a tall depth band, so the step down to half depth over the
              // deletion reads; no pair spans it to arc
              coverage: { height: 80 },
              readConnections: { show: false },
            })),
          ],
        },
      ],
    }),
    readyText: 'chr1',
    readyTimeout: 180000,
    annotations: [
      {
        type: 'text',
        text: 'de novo candidates',
        leader: true,
        anchor: {
          trackId: TRIO_VCF_TRACK,
          row: 'HG02024',
          loc: 'chr1:196,762,987',
        },
        dx: 90,
        dy: -6,
      },
      {
        type: 'text',
        text: 'errors over the deletion',
        leader: true,
        anchor: {
          trackId: TRIO_VCF_TRACK,
          row: 'HG02026',
          loc: 'chr1:196,815,000',
        },
        dx: -260,
        dy: 0,
      },
      // The low-depth span, from samtools counts in 2 kb bins: both the
      // father and the child sit at about half from ~196,766,000 to
      // ~196,844,000. The father's drops from ~196,758,000, the child's not
      // until past the de novo candidates.
      ...[CHILD_READS, FATHER_READS].map(t => ({
        type: 'box' as const,
        anchor: { trackId: t.trackId, loc: DELETION_SPAN },
      })),
      {
        type: 'text',
        text: 'Half depth: one copy deleted',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: FATHER_READS.trackId,
          loc: 'chr1:196,844,000',
          fracY: 0.3,
        },
        // right of the box, in the lane's empty arc band
        dx: 40,
        dy: -30,
      },
    ],
  },

  {
    mode: 'url',
    name: 'trio-matrix',
    viewportHeight: 560,
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: TRIO_MATRIX_ZOOM_LOC,
      tracks: [
        TRIO_GENE_LANE,
        {
          trackId: TRIO_VCF_TRACK,
          variantLayout: 'columns',
          connectors: { height: 60 },
          height: 220,
          // the caption decodes the three colors; the key sat on the
          // connectors
          legend: { show: false },
        },
      ],
    }),
    readyText: 'chr1',
    readyTimeout: 60000,
    // Over the window both parents are 0|1 at all but a few of the 74 sites;
    // the child is 0|0 at the first 40 (bar 53,999,944) and 1|1 at most of
    // the rest.
    annotations: [
      {
        type: 'text',
        text: 'Child hom-ref, parents het',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: TRIO_VCF_TRACK,
          row: 'HG02024',
          loc: 'chr1:54,002,094',
        },
        // up in the gene lane's empty lower corners, clear of LDLRAD1 and
        // the ruler
        dx: -20,
        dy: -140,
      },
      {
        type: 'text',
        text: 'Child hom-alt, parents het',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: TRIO_VCF_TRACK,
          row: 'HG02024',
          loc: 'chr1:54,021,452',
        },
        dx: -10,
        dy: -140,
      },
    ],
  },

  {
    mode: 'url',
    name: 'trio-matrix-phased',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: TRIO_MATRIX_LOC,
      tracks: [
        {
          trackId: 'HG02024_VN049_KHVTrio.chr1.vcf',
          variantLayout: 'columns',
          height: 250,
          rows: 'haplotype',
        },
      ],
    }),
    readyText: 'chr1',
    readyTimeout: 60000,
    actions: [
      { type: 'click', selector: '[data-testid="track_menu_icon"]' },
      ...menuCascade(['Rows', 'Per haplotype']),
    ],
    annotations: [{ type: 'box', anchor: { text: 'Per haplotype' } }],
  },

  {
    mode: 'url',
    name: 'trio-matrix-phased-clean',
    viewportHeight: 640,
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: TRIO_MATRIX_ZOOM_LOC,
      tracks: [
        TRIO_GENE_LANE,
        {
          trackId: TRIO_VCF_TRACK,
          variantLayout: 'columns',
          connectors: { height: 60 },
          height: 300,
          rows: {
            field: 'haplotype',
            ...trioVcfRows,
            sort: TRIO_PAIRED_ORDER,
          },
        },
      ],
    }),
    readyText: 'chr1',
    readyTimeout: 60000,
    annotations: [
      pairFrame('Father hap2', 'Child hap1', TRIO_PATERNAL_COLORS.left),
      pairFrame('Child hap2', 'Mother hap2', TRIO_MATERNAL_COLORS.left),
    ],
  },

  {
    mode: 'url',
    name: 'trio-hapibd-painting',
    // No legend (the row labels are the key), so the gate is the canvas.
    // the painting plus a blank band under its last row for the two labels
    viewportHeight: 410,
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: 'chr1:1-248,956,422',
      tracks: [
        {
          trackId: 'HG02024_VN049_KHVTrio.chr1.hapibd',
          height: 120,
        },
      ],
    }),
    readyText: 'chr1',
    readySelector: '[data-testid="mark-display"] canvas',
    readyTimeout: 60000,
    // The two candidates the figures below zoom into, each pointed at the
    // seam between its parent's two rows. The labels sit in the blank band
    // under the painting, so neither covers a block; the leaders rise to the
    // seams.
    annotations: [
      {
        type: 'text',
        text: 'paternal candidate',
        leader: true,
        anchor: {
          trackId: TRIO_PAINT_TRACK,
          row: 'Father hap1',
          loc: 'chr1:29,697,418',
          fracY: 1,
        },
        dx: 20,
        dy: 135,
      },
      {
        type: 'text',
        text: 'maternal candidate',
        leader: true,
        anchor: {
          trackId: TRIO_PAINT_TRACK,
          row: 'Mother hap1',
          loc: 'chr1:55,753,613',
          fracY: 1,
        },
        dx: 90,
        dy: 80,
      },
    ],
  },

  // Two crossovers the raw genotype transmission corroborates; most hap-ibd
  // boundaries are smoothing artifacts the genotypes cross without switching.
  // The maternal one is the only corroborated maternal boundary on chr1. Each
  // sits at its window's centre.
  ...(
    [
      {
        name: 'trio-crossover-paternal',
        loc: 'chr1:29,497,418-29,897,418',
        crossover: 'chr1:29,697,418',
        paintingFilter: ['Father hap1', 'Father hap2'],
        highlights: {
          child: 'Child hap1',
          leftSource: 'Father hap2',
          rightSource: 'Father hap1',
          palette: TRIO_PATERNAL_COLORS,
          // Name the frame color: the painting's blue clashes with the variant
          // track.
          leftText: 'Child hap1 = Father hap2',
          rightText: 'Child hap1 = Father hap1',
        },
      },
      {
        name: 'trio-crossover-maternal',
        loc: 'chr1:55,553,613-55,953,613',
        crossover: 'chr1:55,753,613',
        paintingFilter: ['Mother hap1', 'Mother hap2'],
        highlights: {
          child: 'Child hap2',
          leftSource: 'Mother hap2',
          rightSource: 'Mother hap1',
          palette: TRIO_MATERNAL_COLORS,
          leftText: 'Child hap2 = Mother hap2',
          rightText: 'Child hap2 = Mother hap1',
        },
      },
    ] satisfies {
      name: string
      loc: string
      crossover: string
      paintingFilter: [string, string]
      highlights: Omit<TrioCrossover, 'loc' | 'crossover' | 'paintingRows'>
    }[]
  ).map(({ name, loc, crossover, paintingFilter, highlights }) => ({
    mode: 'url' as const,
    name,
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc,
      tracks: [
        {
          trackId: TRIO_PAINT_TRACK,
          rows: { field: 'parenthap', kept: paintingFilter },
        },
        {
          trackId: TRIO_VCF_TRACK,
          height: TRIO_VCF_DISPLAY_H,
          rows: { field: 'haplotype', ...trioVcfRows },
          records: { show: false },
        },
      ],
    }),
    annotations: crossoverHighlights({
      loc,
      crossover,
      paintingRows: paintingFilter,
      ...highlights,
    }),
    readyText: 'chr1',
    readyTimeout: 60000,
    viewportHeight: 650,
  })),
]
