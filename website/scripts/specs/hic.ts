import { displayPainted } from '@jbrowse/browser-test-utils'

import { DEMO_CONFIG, lgvSession } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// NCBI RefSeq hg38 spans of the two fusion partners
const ABL1 = { refName: 'chr9', start: 130_713_881, end: 130_887_675 }
const BCR = { refName: 'chr22', start: 23_180_509, end: 23_318_037 }

// scripts/rank_hic_translocations.mjs ranks the chr9 x chr22 block in both files.
// Two traps:
//  1. Normalization stays `NONE`: balancing divides out per-bin coverage, and
//     the amplified fusion is exactly such a difference. The spec repeats the
//     config_demo.json default so the figure survives a change to it.
//  2. `hic_gm12878_encode` (ENCSR730CER) is too shallow to serve as a control;
//     `hic_gm12878_insitu` (ENCSR410MDC) is the depth-matched one.
const JUNCTION_LOC = 'chr9:129,730,000-131,730,000 chr22:22,285,000-24,285,000'

// A log scale pushes every bin of these dense files to the top of the ramp and
// paints the matrix solid red.
function matrix(trackId: string, height: number) {
  return {
    trackId,
    height,
    encoding: { color: { scale: { type: 'linear', domainQuantile: 0.95 } } },
    data: { normalization: 'NONE' },
    // 'fit' squashes the whole ~990px wedge and spends half the frame on the
    // empty corner below the data; the fusion apex sits ~280px down unsquashed.
    heightMode: 'fixed',
  }
}

// videos/hic.ts opens this view too; moving `loc` within it changes the
// figure's url.
const junctionView = {
  assembly: 'hg38',
  loc: JUNCTION_LOC,
  trackLabels: 'offset',
  highlight: [
    { ...ABL1, label: 'ABL1', color: 'rgba(30,110,190,0.16)' },
    { ...BCR, label: 'BCR', color: 'rgba(30,110,190,0.16)' },
  ],
  tracks: [
    // The RefSeq GFF buries ABL1 and BCR under LOC*/RN7SL* entries.
    {
      trackId: 'mane_hg38',
      labels: { description: { show: false } },
      height: 68,
    },
    matrix('hic_gm12878_insitu', 380),
    matrix('hic_k562_insitu', 380),
  ],
}

// The tour's matrices are 310px rather than the figure's 380, which keeps its
// frame under 1080; videos/hic.ts says what that cuts.
export const hicVideoFixtures = {
  junctionLoc: JUNCTION_LOC,
  chr9Only: lgvSession(DEMO_CONFIG, {
    ...junctionView,
    loc: JUNCTION_LOC.split(' ')[0]!,
    tracks: [
      junctionView.tracks[0]!,
      matrix('hic_gm12878_insitu', 310),
      matrix('hic_k562_insitu', 310),
    ],
  }),
}

export const hicSpecs: ScreenshotSpec[] = [
  // chr9 comes first so the der(22) quadrant sits at the top of the cross
  // wedge; reversing the order buries it at the wedge's deepest corner.
  // Widening past breakpoints +/-1Mb merges the block into the diagonals and
  // pulls in a mappability hotspot present in both cell lines.
  {
    mode: 'url',
    name: 'hic/bcr_abl1_translocation',
    url: lgvSession(DEMO_CONFIG, junctionView),
    viewportHeight: 1120,
    readySelector: displayPainted('hic-display'),
    // three region pairs per track from a 55GB and a 20GB file: ~50s measured
    readyTimeout: 240000,
    // The display draws a contact at the midpoint of its two positions, so
    // the fusion block's apex sits at the chr22 region's start, not under
    // either breakpoint. Both labels hang in the white lower left of their
    // panel and point at the same spot of the wedge.
    annotations: [
      {
        type: 'text',
        text: 'No chr9–chr22 contact',
        leader: true,
        anchor: {
          trackId: 'hic_gm12878_insitu',
          loc: 'chr22:22,300,000',
          fracY: 0.7,
        },
        dx: -300,
        dy: 60,
      },
      {
        type: 'text',
        text: 't(9;22): chr9 touches chr22',
        leader: true,
        anchor: {
          trackId: 'hic_k562_insitu',
          loc: 'chr22:22,300,000',
          fracY: 0.7,
        },
        dx: -300,
        dy: 60,
      },
    ],
  },

  // chr22 left of BCR's break, then chr9 right of ABL1's: the order K562 joined
  // them in. chr9 stops at 131.28 Mb, where the amplified copies end and the
  // contacts with chr22 fall to GM12878's level.
  {
    mode: 'url',
    name: 'hic/bcr_abl1_join',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: 'chr22:22,290,000-23,290,000 chr9:130,731,000-131,280,000',
      trackLabels: 'offset',
      tracks: [
        junctionView.tracks[0]!,
        matrix('hic_gm12878_insitu', 380),
        matrix('hic_k562_insitu', 380),
      ],
    }),
    viewportHeight: 1120,
    readySelector: displayPainted('hic-display'),
    readyTimeout: 240000,
  },

  // Both chromosomes kept the side left of the break, so chr3 is reversed. Log,
  // unlike the junction figures: at 50 kb bins a linear scale leaves the
  // contacts 10 Mb across the seam white.
  {
    mode: 'url',
    name: 'hic/t3_10_join',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: 'chr10:56,090,000-86,090,000 chr3:18,190,000-48,190,000[rev]',
      trackLabels: 'offset',
      tracks: ['hic_gm12878_insitu', 'hic_k562_insitu'].map(trackId => ({
        ...matrix(trackId, 380),
        encoding: { color: { scale: { type: 'log' } } },
      })),
    }),
    viewportHeight: 1020,
    readySelector: displayPainted('hic-display'),
    readyTimeout: 240000,
  },

  // The same junction as one ratio track: K562 over GM12878, so the fusion
  // block is a gain and the two cell lines' shared structure cancels to white.
  {
    mode: 'url',
    name: 'hic/observed_control',
    url: lgvSession(DEMO_CONFIG, {
      ...junctionView,
      tracks: [
        junctionView.tracks[0]!,
        {
          trackId: 'hic_k562_over_gm12878',
          height: 380,
          heightMode: 'fixed',
          legend: { show: true },
        },
      ],
    }),
    viewportHeight: 700,
    readySelector: displayPainted('hic-display'),
    // both files' three region pairs, the same reads the two-track figure makes
    readyTimeout: 360000,
  },

  // Rao 2017's cohesin loss: the treated map over its own control, one cell
  // line, where the K562 over GM12878 figure compares two genomes.
  {
    mode: 'url',
    name: 'hic/cohesin_loss',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: 'chr8:125,500,000-129,500,000',
      trackLabels: 'offset',
      tracks: [
        {
          trackId: 'mane_hg38',
          labels: { description: { show: false } },
          height: 50,
        },
        ...[
          'hic_hct116_untreated',
          'hic_hct116_auxin',
          'hic_hct116_auxin_over_untreated',
        ].map(trackId => ({
          trackId,
          height: 300,
          heightMode: 'fixed',
          legend: { show: true },
        })),
      ],
    }),
    viewportHeight: 1250,
    readySelector: displayPainted('hic-display'),
    readyTimeout: 240000,
  },

  // The same two maps read from one locus, above the matrix that draws each of
  // its loops as a dot midway to it. The y scale stops at 25 per billion, since the promoter's own bins
  // reach 200.
  {
    mode: 'url',
    name: 'hic/myc_viewpoint',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: 'chr8:126,900,000-128,500,000',
      trackLabels: 'offset',
      highlight: [
        {
          refName: 'chr8',
          start: 127_730_000,
          end: 127_740_000,
          label: 'Viewpoint',
          color: 'rgba(30,110,190,0.25)',
        },
      ],
      tracks: [
        {
          trackId: 'mane_hg38',
          labels: { description: { show: false } },
          height: 50,
        },
        { trackId: 'hic_hct116_myc_viewpoint', height: 180 },
        {
          trackId: 'hic_hct116_untreated',
          height: 330,
          heightMode: 'fixed',
          data: { resolution: -1 },
        },
      ],
    }),
    viewportHeight: 860,
    readySelector: displayPainted('hic-display'),
    readyTimeout: 240000,
  },

  // An eigenvector fixes A only up to a sign per chromosome. On chr5 both files
  // are positive over gene-dense 5q31/5q35 and negative over the 5p14 desert,
  // so positive is A in both. From 157 Mb K562 turns B again, so the frame
  // starts after it.
  {
    mode: 'url',
    name: 'hic/compartment_switch',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg38',
      loc: 'chr5:157,150,000-159,950,000',
      trackLabels: 'offset',
      highlight: [
        {
          refName: 'chr5',
          start: 158_100_000,
          end: 159_000_000,
          label: 'EBF1, a B-cell identity gene',
          color: 'rgba(30,110,190,0.14)',
        },
      ],
      tracks: [
        {
          trackId: 'mane_hg38',
          labels: { description: { show: false } },
          height: 62,
        },
        // without one pinned scale each lane autoscales and they stop comparing
        {
          trackId: 'hic_gm12878_compartments',
          height: 84,
          encoding: { y: { scale: { domainMin: -0.012, domainMax: 0.012 } } },
        },
        {
          trackId: 'hic_k562_compartments',
          height: 84,
          encoding: { y: { scale: { domainMin: -0.012, domainMax: 0.012 } } },
        },
      ],
    }),
    // each callout sits on the half of its lane the curve leaves empty
    annotations: [
      {
        type: 'text',
        text: 'GM12878, B-cell line: A, open',
        fontSize: 16,
        anchor: {
          trackId: 'hic_gm12878_compartments',
          loc: 'chr5:158,160,000',
          fracY: 0.85,
        },
      },
      {
        type: 'text',
        text: 'K562, erythroleukemia: B, closed',
        fontSize: 16,
        anchor: {
          trackId: 'hic_k562_compartments',
          loc: 'chr5:158,160,000',
          fracY: 0.4,
        },
      },
    ],
    viewportHeight: 573,
    readySelector: displayPainted('wiggle-display'),
    readyTimeout: 240000,
  },
]
