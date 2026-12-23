import {
  SHOW_BOTH_BREAKENDS,
  STACKED_PANELS,
} from '../../../packages/sv-core/src/labels.ts'
import { lgvSession, sessionSpec } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// Figures for cancer_sv.md (COLO829) and k562_fusions.md (k562_*). To render
// before the demo data is uploaded, serve the build output and point
// CANCER_SV_BASE at it:
//
//   npx --yes serve -l 8099 --cors cancer_sv_build/demo
//   CANCER_SV_BASE=http://localhost:8099 node scripts/generate-screenshots.ts \
//     --filter cancer_sv
export const CANCER_SV_BASE =
  process.env.CANCER_SV_BASE ?? 'https://jbrowse.org/demos/cancer_sv'

const CONFIG = `${CANCER_SV_BASE}/config.json`

const GENES = 'ncbi_refseq_hg38'
const TUMOUR = 'COLO829_tumor_ont'
const NORMAL = 'COLO829BL_normal_ont'
const SV = 'COLO829_somatic_sv'

// One row per pixel fits the whole 200x ONT pileup in frame.
const SUPER_COMPACT = { mark: { height: 1 } }

// Both COLO829 ONT pileups exceed the byte gate at every window here, since an
// ONT read is 20 kb of fetch; without forceLoad each figure captures the
// "Requested too much data" banner.
const DEEP_ONT = { forceLoad: true }

const TRUTH_SET_TRACK = pageTrack('tutorials/cancer_sv.md', 'COLO829_truth_set')
const TRUTH_SET = TRUTH_SET_TRACK.trackId

// Each measured from the run's size report.
const MULTIHOP_HEIGHT = 1126
const MULTIHOP_CHAIN_HEIGHT = 1188
const MULTIHOP_WIDTH = 1000

// Per panel. Below 70 the chr12 panel's second gene row clips its label.
const MULTIHOP_GENE_HEIGHT = 70

// K562 Iso-Seq leaves ~250 split-read rows over BCR, and a 2px row is a
// hairline a reader cannot follow across the join. Raising this needs a taller
// lane, or the rows go behind the track's own scrollbar, which no size report
// sees.
const SPLIT_READS = { mark: { height: 4 } }

// Split reads drawn, and a coverage band that counts them alone: the filter
// picks the reads drawn and leaves coverage counting every read, so the
// unsplit chains take a section of their own, hidden.
const SPLIT_READS_ONLY = {
  filter: [{ field: 'split', equal: true }],
  facet: { field: 'split', hidden: ['unsplit'] },
  unit: 'chain',
} as const

// Every COLO829 window sits inside an intron. With all isoforms stacked, the
// gene name's floating label falls below the fixed track height and clips.
const GENE_TRACK = {
  trackId: GENES,
  transcripts: { mode: 'representative' },
  height: 60,
}

// videos/sv.ts films the launch multihop_split_view shows the end of. The
// panels copy these tracks, so each height is paid three times over in the end
// frame, and the gene track is left out to stay under the 1080px cap.
export const breakendChainFixtures = {
  callsetTrackId: SV,
  readsTrackId: TUMOUR,
  breakend: 'chr3:25,359,568',
  // multihop_tumour_vs_normal's window: closer in, the clipped ends of both
  // chr3 junctions fill the frame and no read is seen to stop. The unsplit
  // reads are hidden, since a second section would double each panel's height.
  start: lgvSession(CONFIG, {
    assembly: 'hg38',
    loc: 'chr3:25,357,600-25,361,000',
    tracks: [
      { trackId: SV, height: 60 },
      {
        trackId: TUMOUR,
        ...DEEP_ONT,
        pileup: { mark: { height: 2 }, softclips: { show: true } },
        filter: SPLIT_READS_ONLY.filter,
        facet: SPLIT_READS_ONLY.facet,
        height: 130,
      },
    ],
  }),
}

// What tour-specs.ts opens for the circular guide: hg38 and the COLO829 callset
// alone, since a config with a synteny track opens the form on a pair of
// genomes.
const CALLSET_NAME = 'COLO829 somatic SVs (nanomonsv)'
export const circularTourFixtures = {
  empty: sessionSpec('test_data/hg38_only.json', {
    sessionTracks: [
      {
        type: 'VariantTrack',
        trackId: SV,
        name: CALLSET_NAME,
        assemblyNames: ['hg38'],
        uri: `${CANCER_SV_BASE}/COLO829.somatic-sv.vcf.gz`,
      },
    ],
    views: [],
  }),
  callsetName: CALLSET_NAME,
}

const BCR_ABL_WINDOWS =
  'chr22:23,286,000-23,293,000 chr9:130,778,000-130,785,000 chr9:130,851,000-130,858,000'

// What tour-specs.ts opens: k562_bcr_abl_split's windows with one read per row
// and every read drawn.
export const bcrAblTourFixtures = {
  trackId: 'K562_isoseq',
  unlinked: lgvSession(CONFIG, {
    assembly: 'hg38',
    loc: BCR_ABL_WINDOWS,
    tracks: [
      GENE_TRACK,
      {
        trackId: 'K562_isoseq',
        height: 460,
        junctions: { show: false },
        pileup: SPLIT_READS,
      },
    ],
  }),
}

export const cancerSvSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'cancer_sv/multihop_tumour_vs_normal',
    viewportHeight: MULTIHOP_HEIGHT,
    viewportWidth: MULTIHOP_WIDTH,
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr3:25,357,600-25,361,000',
      tracks: [
        // No gene track: this window is deep inside RARB's first intron. Below
        // 130 the second breakend's record clips behind the track's scrollbar.
        { trackId: SV, height: 130 },
        // Each height is its 2px-row pileup plus coverage, measured; a miss
        // leaves blank inside the track, which no size report sees.
        // The split reads take a labelled section of their own, so the reads
        // that stop at a junction read apart from the ones that run through.
        {
          trackId: TUMOUR,
          ...DEEP_ONT,
          pileup: { softclips: { show: true }, mark: { height: 2 } },
          facet: 'split',
          height: 470,
        },
        {
          trackId: NORMAL,
          ...DEEP_ONT,
          pileup: { softclips: { show: true }, mark: { height: 2 } },
          height: 215,
        },
      ],
    }),
    // Both pills sit over the left half, where no read is clipped, and point
    // at the chr3-chr10 junction (r_12_1).
    annotations: [
      {
        type: 'text',
        text: 'Tumor reads stop here; the clipped rest is colored',
        fontSize: 17,
        maxWidth: 300,
        leader: true,
        anchor: { trackId: TUMOUR, loc: 'chr3:25,359,568', fracY: 0.3 },
        dx: -230,
        dy: 0,
      },
      {
        type: 'text',
        text: 'Normal reads run straight through',
        fontSize: 17,
        maxWidth: 300,
        leader: true,
        anchor: { trackId: NORMAL, loc: 'chr3:25,359,568', fracY: 0.6 },
        dx: -230,
        dy: 0,
      },
    ],
  },

  // The three loci are walkBreakendChain's answer from the chr3 record, as
  // walkBreakendChain.test.ts asserts.
  {
    mode: 'url',
    name: 'cancer_sv/multihop_split_view',
    viewportWidth: MULTIHOP_WIDTH,
    viewportHeight: MULTIHOP_CHAIN_HEIGHT,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'BreakpointSplitView',
          displayName: 'RARB (chr3) - BICC1 (chr10) - TRHDE (chr12)',
          views: [
            'chr3:25,354,568-25,364,568',
            'chr10:58,712,464-58,722,464',
            'chr12:72,268,294-72,278,294',
          ].map(loc => ({
            assembly: 'hg38',
            loc,
            tracks: [
              { ...GENE_TRACK, height: MULTIHOP_GENE_HEIGHT },
              {
                trackId: TUMOUR,
                ...DEEP_ONT,
                pileup: { ...SUPER_COMPACT, softclips: { show: true } },
                facet: 'split',
                height: 160,
              },
            ],
          })),
        },
      ],
    }),
    readySelector: `[data-testid="${TUMOUR}-loaded"]`,
    readyTimeout: 300000,
    tooltip: 'hide',
    // The chr10 split band: the curves from chr3 arrive at its left junction
    // and leave for chr12 from its right, ~200 bp on. The pill sits right of
    // them, over the band's empty end.
    annotations: [
      {
        type: 'text',
        text: 'Split reads link all three panels',
        fontSize: 16,
        leader: true,
        anchor: {
          view: [0, 1],
          trackId: TUMOUR,
          loc: 'chr10:58,717,800',
          fracY: 0.2,
        },
        dx: 120,
        dy: 0,
      },
    ],
  },

  // The same chain as Show both breakends lays it out with One row picked.
  {
    mode: 'url',
    name: 'cancer_sv/one_row_chain',
    viewportWidth: MULTIHOP_WIDTH,
    viewportHeight: 642,
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr3:25,354,568-25,364,568 chr10:58,712,464-58,722,464 chr12:72,268,294-72,278,294[rev]',
      tracks: [
        {
          trackId: SV,
          type: 'LinearMarkDisplay',
          height: 130,
          marks: [
            { mark: 'link', transform: [{ type: 'mate' }] },
            { mark: 'text', transform: [{ type: 'mate' }] },
          ],
        },
        {
          trackId: TUMOUR,
          ...DEEP_ONT,
          ...SPLIT_READS_ONLY,
          pileup: { mark: { height: 3 } },
          height: 260,
        },
      ],
    }),
    readyTimeout: 300000,
  },

  // The kilobase holding the junctions, against hg38 above and against the
  // allele below; it stands for the whole derivative section, so the 17 kb
  // overview and the side-by-side realigned pair were cut as repeats of it.
  {
    mode: 'url',
    name: 'cancer_sv/derivative_inserts',
    viewportHeight: 1575,
    viewportWidth: 1600,
    url: sessionSpec(CONFIG, {
      sessionTracks: [TRUTH_SET_TRACK],
      views: [
        {
          type: 'LinearSyntenyView',
          displayName: 'Two templated inserts join the chr3 arms',
          views: [
            {
              assembly: 'hg38',
              // Each window extends past its junction so a tear does not read
              // as a crop. Wider than this closes up the chr3 window's two
              // junctions, 457 bp apart.
              loc: 'chr3:25358500-25360100 chr10:58717200-58717920 chr12:72272880-72273520',
              tracks: [
                { ...GENE_TRACK, compactness: 'compact', height: 55 },
                {
                  trackId: TRUTH_SET,
                  records: { collapsed: true },
                  height: 30,
                },
                // No soft clipping: clipped ONT tails fill the chr3 window with
                // mismatch hash.
                {
                  trackId: TUMOUR,
                  ...DEEP_ONT,
                  ...SPLIT_READS_ONLY,
                  pileup: { mark: { height: 5 } },
                  coverage: {
                    // The split section's band counts the split subset, not
                    // tumour depth; the caption says so.
                    show: true,
                    height: 40,
                  },
                  readConnections: {
                    show: true,
                  },
                  // 5px rows: at 1px the 28 connectors merge into one purple
                  // smear. 'grow' because a fixed height ignores featureHeight
                  // while fitting.
                  heightMode: 'grow',
                  height: 170,
                },
              ],
            },
            {
              assembly: 'der3_RARB_BICC1_TRHDE',
              loc: 'der3_RARB_BICC1_TRHDE:32,300-33,400',
              tracks: [
                'der3_segments',
                // 15 of the 46 records here are secondary. flagExclude drops
                // them and `unit: 'chain'` merges split segments, leaving 28
                // rows at a pitch of 9. A quality fade on the mismatches
                // changes nothing on this Q30-Q50 R10 BAM.
                {
                  trackId: 'reads_vs_der3',
                  // The same pitch as the hg38 lane, since the figure compares
                  // the two.
                  heightMode: 'grow',
                  height: 175,
                  coverage: {
                    // The flat realigned depth that the tutorial's prose cites.
                    height: 40,
                  },
                  unit: 'chain',
                  filter: [{ field: 'flags.SECONDARY', equal: false }],
                  // No arc band for the realigned chains' own splits, which the
                  // figure's claim does not use. The chain connectors of the
                  // reads that split at the fold-back still draw over the
                  // bottom rows; `pileup.connectors` does not hide them.
                  junctions: { show: false },
                  readConnections: { show: false },
                  pileup: { mark: { height: 5 } },
                },
              ],
            },
          ],
          tracks: [['der3_vs_hg38']],
          mark: { interpolate: 'bump' },
          // One color per source chromosome, as the page's list says.
          encoding: { color: 'reference' },
          // Below 140 the two insert ribbons meet inside the crossings.
          levelHeights: [140],
        },
      ],
    }),
    annotations: [
      // Each pill sits in the empty gene lane above its pileup.
      {
        type: 'text',
        text: 'Reads stop at the junctions',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 0],
          trackId: TUMOUR,
          loc: 'chr3:25,359,568',
          fracY: 0.3,
        },
        dx: -40,
        dy: -305,
      },
      {
        type: 'text',
        text: 'The same reads run straight through',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 1],
          trackId: 'reads_vs_der3',
          loc: 'der3_RARB_BICC1_TRHDE:32,732',
          fracY: 0.5,
        },
        dx: 150,
        dy: -230,
      },
    ],
  },

  // The route is the BND record's right-click menu. An SA tag holds each
  // COLO829 ONT read's partner, so the read menu has no mate item. r_12_1 is
  // the chr3 junction at 25,359,568.
  {
    mode: 'url',
    name: 'cancer_sv/split_view_from_breakend',
    viewportWidth: 900,
    viewportHeight: 600,
    // The menu above the dialog it opens. The result is
    // cancer_sv/multihop_split_view, the page's next figure.
    columns: 1,
    gutter: 24,
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr3:25,359,318-25,359,818',
      tracks: [
        { trackId: SV, height: 130 },
        { trackId: TUMOUR, height: 150, pileup: SUPER_COMPACT, ...DEEP_ONT },
      ],
    }),
    readyText: '25,359',
    // The COLO829 CRAM failed every CI sweep at 90000.
    readyTimeout: 300000,
    stages: [
      {
        actions: [
          { type: 'rightclick', anchor: { trackId: SV, feature: 'r_12_1' } },
          { type: 'waitForText', text: SHOW_BOTH_BREAKENDS },
        ],
        annotations: [{ type: 'box', anchor: { text: SHOW_BOTH_BREAKENDS } }],
        // The view ends here; the dialog needs the spec's full 600.
        viewportHeight: 545,
      },
      {
        actions: [
          { type: 'click', text: SHOW_BOTH_BREAKENDS },
          { type: 'waitForText', text: 'Window size (bp)' },
          { type: 'click', text: STACKED_PANELS },
        ],
        annotations: [
          {
            type: 'box',
            anchor: { text: 'Follow further breakends at each end' },
          },
        ],
      },
    ],
  },

  // K562's STAR-Fusion calls in the SV inspector. A search for "chr9" leaves
  // BCR--ABL1 and NUP214--XKR3, the only calls naming chr9. The inspector's
  // chord track has no color slot, so support shows only in JunctionReadCount.
  {
    mode: 'url' as const,
    name: 'cancer_sv/k562_fusion_inspector_form',
    viewportHeight: 390,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'SvInspectorView',
          displayName: 'Add → SV inspector, File Type → STAR-Fusion',
          assembly: 'hg38',
          fileType: 'STAR-Fusion',
          height: 620,
        },
      ],
    }),
    formAssembly: true,
    readyText: 'Open from track',
    readyTimeout: 60000,
  },
  ...(
    [
      [
        'cancer_sv/k562_fusion_inspector_all',
        undefined,
        'All 44 STAR-Fusion calls',
      ],
      [
        'cancer_sv/k562_fusion_inspector_pair',
        'chr9',
        'Search "chr9": two chr9-chr22 junctions',
      ],
    ] as const
  ).map(([name, filterText, displayName]) => ({
    mode: 'url' as const,
    name,
    viewportHeight: 700,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'SvInspectorView',
          displayName,
          assembly: 'hg38',
          uri: `${CANCER_SV_BASE}/K562.star-fusion.tsv`,
          // The wizard cannot infer the parser from `.tsv`.
          fileType: 'STAR-Fusion',
          filterText,
          height: 620,
        },
      ],
    }),
    readyText: 'JunctionReadCount',
    readyTimeout: 60000,
  })),
  // `unit: 'chain'` puts each NUP214--XKR3 molecule's two alignments on one
  // row. The call joins chr9 + to chr22 -, so chr22 is `[rev]` and a molecule
  // reads straight across the join.
  {
    mode: 'url' as const,
    name: 'cancer_sv/k562_fusion_inspector_reads',
    viewportHeight: 880,
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      // Each window ends on its breakpoint at the seam and grows outward only;
      // growing an inner side pushes the read piles apart into a diagonal fan.
      // The panels share one bp/px, so every kb added costs fan resolution, and
      // unequal windows put the seam off-centre. 5 kb each holds every read;
      // at 16.5 kb the NUP214 window was 40% empty.
      loc: 'chr9:131,194,515-131,199,515 chr22:16,803,583-16,808,583[rev]',
      highlight: [
        { refName: 'chr9', start: 131_198_915, end: 131_199_115 },
        { refName: 'chr22', start: 16_807_983, end: 16_808_183 },
      ],
      tracks: [
        GENE_TRACK,
        {
          trackId: 'K562_star_fusion',
          // Collapsed drops labels: both records read `NUP214--XKR3` and
          // overprint at this zoom.
          records: { collapsed: true },
          height: 30,
        },
        {
          trackId: 'K562_isoseq',
          height: 450,
          coverage: { height: 90 },
          junctions: {
            // Junction arcs read as read connections joining the wrong places.
            show: false,
          },
          pileup: SPLIT_READS,
          readConnections: {
            show: true,
            height: 90,
          },
          ...SPLIT_READS_ONLY,
          // keeps the molecules with alignments on both chromosomes of the
          // fusion
          filter: [
            ...SPLIT_READS_ONLY.filter,
            { field: 'connection.offscreen', equal: false },
            { field: 'alignedRefNames', equal: 'chr9' },
            { field: 'alignedRefNames', equal: 'chr22' },
          ],
        },
      ],
    }),
    readyText: 'K562 PacBio Iso-Seq (ENCODE)',
    readyTimeout: 120000,
    annotations: [
      // The pill sits in the empty chr22 rows past the reads' ends.
      {
        type: 'text' as const,
        text: 'Each row is one molecule, NUP214 read into XKR3',
        fontSize: 18,
        maxWidth: 260,
        leader: true,
        anchor: {
          trackId: 'K562_isoseq',
          loc: 'chr22:16,807,600',
          fracY: 0.7,
        },
        dx: 300,
        dy: 0,
      },
      {
        type: 'text' as const,
        text: 'chr22 drawn reversed',
        fontSize: 17,
        leader: true,
        // The ruler sits just above the gene track's top edge.
        anchor: {
          trackId: GENES,
          loc: 'chr22:16,806,000',
          fracY: 0,
          dy: -12,
        },
        dx: 130,
        dy: 10,
      },
    ],
  },
  // The k562_fusion_inspector_* specs appear only as the tutorial Figure's
  // `links=`; keep them.

  // The middle window is the acceptor most BCR--ABL1 molecules reach; without
  // it they draw as one opaque tick at the BCR donor. The windows are 7 kb each
  // because an LGV shares one bp/px across regions, and a wide ABL1 window
  // shrinks BCR to a smear. `unit: 'chain'` links the SA chain (Iso-Seq is
  // single-end).
  {
    mode: 'url',
    name: 'cancer_sv/k562_bcr_abl_split',
    viewportHeight: 860,
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: BCR_ABL_WINDOWS,
      // No band on the middle panel: no caller reported that acceptor.
      highlight: [
        { refName: 'chr22', start: 23_290_313, end: 23_290_513 },
        { refName: 'chr9', start: 130_853_964, end: 130_854_164 },
      ],
      tracks: [
        // Every isoform, so ABL1's exon-1b transcript (NM_007313) draws its
        // intron 1 line under the middle panel.
        { ...GENE_TRACK, transcripts: { mode: 'all' }, height: 130 },
        {
          trackId: 'K562_isoseq',
          // The pileup is the evidence but not the claim: a short lane keeps
          // the arcs and coverage, which count the reads, in the eye.
          height: 480,
          coverage: { height: 110 },
          junctions: { show: false },
          pileup: SPLIT_READS,
          readConnections: {
            // The donor tick for the remaining reads keeps its width:
            // `arcStrokeScale` caps at ~44 reads.
            show: true,
            // At 35 the two arcs read as one mark.
            height: 120,
          },
          ...SPLIT_READS_ONLY,
          // Only the connections between chromosomes, BCR to ABL1: the
          // same-chromosome split arcs are not the fusion.
          filter: [
            ...SPLIT_READS_ONLY.filter,
            { field: 'connection.interchrom', equal: true },
          ],
        },
      ],
    }),
    // No ABL1 transcript has an exon under the middle panel's coverage
    // (ncbiRefSeq checked); the lncRNA XR_007061823.1 (LOC124902288) has one at
    // 130,782,668-130,782,794 inside it. Whether the coverage is an acceptor or
    // an artefact is not established; the pill stops at the annotation.
    // Each pill sits in the empty gene lane above the mark it points at.
    annotations: [
      {
        type: 'text',
        text: 'Coverage in ABL1 intron 1, no ABL1 exon',
        fontSize: 18,
        // One line, in the strip under the gene labels, clear of ABL1's name.
        maxWidth: 480,
        leader: true,
        anchor: {
          trackId: 'K562_isoseq',
          loc: 'chr9:130,780,500',
          fracY: 0,
          dy: 75,
        },
        dx: 20,
        dy: -125,
      },
      {
        type: 'text',
        text: 'Joins ABL1 exon 2',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'K562_isoseq',
          loc: 'chr9:130,854,064',
          fracY: 0,
          dy: 140,
        },
        dx: 40,
        dy: -260,
      },
    ],
  },

  // Paired-arc displays: at 400 bp/px a 1 bp variant box is under a pixel. The
  // bands are the three DNA breaks, 4 kb wide to survive the scale.
  {
    mode: 'url',
    name: 'cancer_sv/k562_amplicon_dna',
    viewportHeight: 620,
    viewportWidth: 1600,
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      // Starts far enough left that the first band's link chip clears the
      // gene track's label.
      loc: 'chr9:130,630,000-131,320,000',
      highlight: [
        { refName: 'chr9', start: 130_729_760, end: 130_733_760 },
        { refName: 'chr9', start: 131_197_198, end: 131_201_198 },
        { refName: 'chr9', start: 131_278_138, end: 131_282_138 },
      ],
      tracks: [
        GENE_TRACK,
        {
          trackId: 'K562_star_fusion',
          type: 'LinearMarkDisplay',
          height: 50,
          marks: [
            {
              mark: 'link',
              encoding: {
                x2: { refName: 'mate.refName', pos: 'mate.start' },
                color: { value: '#a65628' },
                strokeWidth: 2,
              },
              transform: [{ type: 'mate' }],
            },
          ],
        },
        {
          trackId: 'K562_10x_sv',
          type: 'LinearMarkDisplay',
          height: 50,
          marks: [
            {
              mark: 'link',
              encoding: {
                x2: { refName: 'mate.refName', pos: 'mate.start' },
                color: { value: '#a65628' },
                strokeWidth: 2,
              },
              transform: [{ type: 'mate' }],
            },
          ],
        },
        {
          trackId: 'K562_cn',
          height: 130,
          encoding: {
            y: {
              scale: { domainMin: 0, domainMax: 8 },
              axis: { title: 'copy ratio (DepMap)' },
            },
          },
        },
      ],
    }),
    readyText: 'K562 copy-number segments (DepMap WGS)',
    readyTimeout: 120000,
    annotations: [
      {
        type: 'text',
        text: 'BCR-ABL1, called from RNA-seq',
        maxWidth: 600,
        fontSize: 17,
        leader: true,
        anchor: {
          trackId: 'K562_star_fusion',
          loc: 'chr9:130,854,064',
          fracY: 0.3,
        },
        dx: 60,
        dy: 12,
      },
      {
        type: 'text',
        text: 'DNA break to BCR, copy number steps up',
        fontSize: 17,
        leader: true,
        anchor: {
          trackId: 'K562_10x_sv',
          loc: 'chr9:130,731,760',
          fracY: 0.3,
        },
        dx: 60,
        dy: 12,
      },
      {
        type: 'text',
        text: 'Break to chr13, no fusion call',
        fontSize: 17,
        leader: true,
        anchor: {
          trackId: 'K562_10x_sv',
          loc: 'chr9:131,280,138',
          fracY: 0.3,
        },
        dx: -330,
        dy: 0,
      },
      // STAR-Fusion's NUP214--XKR3 at 131,199,015; the 10X break at 131,199,198
      // joins chr22:16,819,350, inside XKR3.
      {
        type: 'text',
        text: 'NUP214-XKR3 fusion',
        fontSize: 17,
        leader: true,
        anchor: {
          trackId: 'K562_star_fusion',
          loc: 'chr9:131,199,015',
          fracY: 0.3,
        },
        dx: 80,
        dy: 12,
      },
      // K562_cn.bw steps 6.8 -> 4.6 at 131,152,326 with no 10X breakend
      // within 40 kb; the pill says only what the picture shows.
      {
        type: 'text',
        text: 'Steps down with no break called',
        fontSize: 17,
        leader: true,
        anchor: {
          trackId: 'K562_cn',
          loc: 'chr9:131,152,326',
          fracY: 0.35,
        },
        dx: -200,
        dy: 70,
      },
    ],
  },

  // A k562_cn_amplicon figure was deleted after four review rounds: no K562
  // long-read DNA or DepMap SV table exists to validate the arcs against.
]
