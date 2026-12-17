import { displayPainted } from '@jbrowse/browser-test-utils'

import {
  DEMO_CONFIG,
  HG002_NANOPORE_HP_TRACK,
  PARK_CURSOR,
  VOLVOX,
  lgvSession,
  sessionSpec,
  CGIAB_CONFIG,
  KG_CONFIG,
  HG00151_ONT_1000G_BAM,
} from '../screenshot-spec-helpers.ts'
import { READS, junctionReads } from './cgiab-junction.ts'
import { pageTrack } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const HG00151_ONT_1000G_ADAPTER = {
  type: 'BamAdapter',
  bamLocation: { uri: HG00151_ONT_1000G_BAM, locationType: 'UriLocation' },
  index: {
    location: {
      uri: `${HG00151_ONT_1000G_BAM}.bai`,
      locationType: 'UriLocation',
    },
    indexType: 'BAI',
  },
}

// A track as the C-GIAB SV page (or its copy-number part 2) prints it, with its
// bare filenames read from where the demo hosts them.
const cgiabPageTrack = (trackId: string, page: 'sv' | 'cnv' = 'sv') =>
  pageTrack(
    page === 'sv'
      ? 'tutorials/sv_visualization_cgiab.md'
      : 'tutorials/cnv_cgiab.md',
    trackId,
    { base: 'https://jbrowse.org/demos/cgiab' },
  )

// A rehosted slice of the 118 GB NCBI BAM, covering the SV_20 windows (chr3 /
// chr13) and CDKN2A (chr9) only. build_demo_slices.sh cuts each wider than the
// widest window that draws it; a narrower cut shows depth falling off.
export const HG008_T_PACBIO_BAM =
  'https://jbrowse.org/demos/cgiab/HG008-T_PacBio-HiFi-Revio_116x.demo_slices.bam'

// The tumour Illumina BAM's slices around its SV read evidence, CDKN2A among
// them (paper-sv-reads.ts reads the same file).
const HG008_T_ILLUMINA_SV_BAM =
  'https://jbrowse.org/demos/cgiab/HG008-T_Illumina_195x.sv_read_evidence_slices.bam'

const CGIAB_FTP_READS =
  'https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/PacBio_Revio_20240125'

// BAF is unfolded over germline het sites (baf_bcftools.sh). HiFiCNV's own
// maf.bw folds to min(AF, 1-AF), collapsing an LOH arm onto one band near 0.
//
// data.resolution 1000 keeps the fetch on raw per-site values out to
// ~1.28 Mbp/px; a bigWig zoom summary over an LOH arm is min 0, max 1 and
// paints a full-height wash. Whole-genome views still summarize.
export const HG008_DEPTH_TRACK = {
  type: 'QuantitativeTrack',
  trackId: 'hg008_depth',
  name: 'HG008-T HiFiCNV depth',
  assemblyNames: ['GRCh38_GIABv3'],
  adapter: {
    type: 'BigWigAdapter',
    bigWigLocation: {
      uri: 'https://jbrowse.org/demos/cgiab/HG008-T.hificnv.depth.bw',
      locationType: 'UriLocation',
    },
  },
}
// BIC-seq2's published tumour-vs-normal log2 copy ratio. The baseline sits at
// +0.44 because HG008-T is hypodiploid and BIC-seq2 normalizes on total read
// count; the figures read the steps.
const HG008_BICSEQ2_TRACK = cgiabPageTrack('hg008t_bicseq2', 'cnv')

export const HG008_BAF_TRACK = {
  type: 'QuantitativeTrack',
  trackId: 'hg008_baf',
  name: 'HG008-T B-allele frequency (BAF)',
  assemblyNames: ['GRCh38_GIABv3'],
  adapter: {
    type: 'BigWigAdapter',
    bigWigLocation: {
      uri: 'https://jbrowse.org/demos/cgiab/HG008-T_baf.bcftools.bw',
      locationType: 'UriLocation',
    },
  },
  displayDefaults: { data: { resolution: 1000 } },
}

// goleft indexcov normalizes each sample to its own median, so the normal sits
// at 1.0 and tumour levels read as ratios against it. Shared so every figure
// mounts the same two files.
export const HG008_INDEXCOV_TRACK = {
  type: 'MultiQuantitativeTrack',
  trackId: 'hg008_cnv_indexcov',
  name: 'HG008 normal vs tumor coverage (indexcov)',
  assemblyNames: ['GRCh38_GIABv3'],
  adapter: {
    type: 'MultiWiggleAdapter',
    subadapters: [
      {
        name: 'HG008-N (normal)',
        type: 'BigWigAdapter',
        bigWigLocation: {
          uri: 'https://jbrowse.org/demos/cgiab/HG008-N_indexcov.bw',
          locationType: 'UriLocation',
        },
      },
      {
        name: 'HG008-T (tumor)',
        type: 'BigWigAdapter',
        bigWigLocation: {
          uri: 'https://jbrowse.org/demos/cgiab/HG008-T_indexcov.bw',
          locationType: 'UriLocation',
        },
      },
    ],
  },
}

// A one-gene lane from MANE Select 1.4. The config's RefSeq track is too heavy
// to fetch whole-chromosome inside a capture.
//
// The filter matches the transcript accession in `name`; filtering on the
// symbol leaves the lane empty. `forceLoad` because the density gate runs
// before any filter. Read accessions out of the hosted bigBed:
//   bigBedToBed MANE.GRCh38.v1.4.refseq.bb -chrom=chr12 -start=25200000 \
//     -end=25260000 stdout   ->   NM_004985.5  chr12:25,205,245-25,250,929
function maneGeneLane({
  symbol,
  accession,
  height = 50,
  // The gene's own span; resolveFeatureHighlights matches within +/-1 bp.
  featureHighlights,
}: {
  symbol: string
  accession: string
  height?: number
  featureHighlights?: {
    refName: string
    start: number
    end: number
    name: string
  }[]
}) {
  const trackId = 'mane_hg38'
  return {
    track: {
      type: 'FeatureTrack',
      trackId,
      name: `${symbol} (MANE Select, NCBI RefSeq 1.4)`,
      assemblyNames: ['GRCh38_GIABv3'],
      adapter: {
        type: 'BigBedAdapter',
        bigBedLocation: {
          uri: 'https://jbrowse.org/genomes/GRCh38/mane/MANE.GRCh38.v1.4.refseq.bb',
          locationType: 'UriLocation',
        },
      },
      // `name` is the accession; the symbol is the bigBed's `geneSymbol`
      // column.
      displays: [
        {
          type: 'LinearBasicDisplay',
          displayId: `${trackId}-LinearBasicDisplay`,
          labels: { name: "jexl:get(feature,'geneSymbol')" },
        },
      ],
    },
    lane: {
      trackId,
      filter: [{ field: 'name', equal: accession }],
      forceLoad: true,
      height,
      ...(featureHighlights ? { featureHighlights } : {}),
    },
  }
}

const TP53_MANE = maneGeneLane({ symbol: 'TP53', accession: 'NM_000546.6' })

const KRAS_MANE = maneGeneLane({
  symbol: 'KRAS',
  accession: 'NM_004985.5',
  featureHighlights: [
    { refName: 'chr12', start: 25205245, end: 25250929, name: 'KRAS' },
  ],
})

// Boxed because this figure is the whole of chr18 and SMAD4 is 55 kb of it.
const SMAD4_MANE = maneGeneLane({
  symbol: 'SMAD4',
  accession: 'NM_005359.6',
  featureHighlights: [
    { refName: 'chr18', start: 51030212, end: 51085042, name: 'SMAD4' },
  ],
})

// SV_85's span as the SV inspector's location column prints it, so one string
// finds the spreadsheet cell and (parseAnnotationLocus accepts `..`) the glyph.
const SV_85_DEL = 'chr10:122,835,344..122,837,142'
const SV_85_RECORD = {
  view: 1,
  trackId: 'hg008t_benchmark_sv',
  feature: 'SV_85',
}

// The origin for inverted_duplication's callouts: the pileup's top edge at the
// view's left. The arc band is 2000px, so a fraction of the track height means
// nothing here.
const INVDUP_PILEUP = {
  trackId: 'HG02768.final',
  loc: '1:39,658,200',
  fracY: 0,
}

// hg19 main chromosomes; whole-genome showAllRegionsInAssembly also appends the
// _hap / _random / Un contigs as a cluttered final block.
const HG19_MAIN_CHROMS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
  '17',
  '18',
  '19',
  '20',
  '21',
  '22',
  'X',
  'Y',
]
// At 90 px the axis draws only its two extremes.
const HG008_BICSEQ2_LANE = {
  trackId: HG008_BICSEQ2_TRACK.trackId,
  height: 130,
}

// The subclonal lane's palette, so the page's two copy-number lanes read alike.
const BENCHMARK_CNV_COLOR = {
  field: 'total_copy_number',
  scale: {
    type: 'threshold',
    domain: [1, 2, 3, 4],
    range: ['#2166ac', '#92c5de', '#e0e0e0', '#f4a582', '#b2182b'],
    names: ['CN 0', 'CN 1', 'CN 2', 'CN 3', 'CN 4+'],
  },
  legend: { title: 'Copy number' },
}
// No key: every bar carries its `CN n (a|b)` label, and the key covered the
// bars at the window's right edge.
const benchmarkCnvLane = (trackId = 'hg008t_somatic_cnv') => ({
  trackId,
  encoding: { color: BENCHMARK_CNV_COLOR },
  legend: { show: false },
  height: 120,
})

// BAF as points on a domain padded past 0 and 1, so an LOH arm's two bands
// clear the track's top and bottom edges. Points, since a line averages the
// two LOH bands into 0.5.
const BAF_DOMAIN = { domainMin: -0.05, domainMax: 1.05 }
const bafLane = (size = 1, height = 140) => ({
  trackId: 'hg008_baf',
  mark: 'point',
  encoding: { size, y: { scale: BAF_DOMAIN } },
  height,
})

// The tumour HiFi slice over CDKN2A, as cnv_cgiab.md's fence declares it,
// re-declared to raise fetchSizeLimit past the default 5 MB.
const HG008_T_READS_CDKN2A_TRACK = {
  type: 'AlignmentsTrack',
  trackId: 'hg008_t_reads_cdkn2a',
  name: 'HG008-T PacBio HiFi reads',
  assemblyNames: ['GRCh38_GIABv3'],
  adapter: {
    type: 'BamAdapter',
    fetchSizeLimit: 30_000_000,
    bamLocation: { uri: HG008_T_PACBIO_BAM, locationType: 'UriLocation' },
    index: {
      indexType: 'BAI',
      location: {
        uri: `${HG008_T_PACBIO_BAM}.bai`,
        locationType: 'UriLocation',
      },
    },
  },
}

// Split reads in a section of their own, each read's two pieces joined by a
// connector across the deletion, above the reads that end at it. No coverage
// or arcs: each section would draw its own, and the figure's depth lane
// already shows the gap.
const splitReadsLane = (trackId: string, height: number, rowHeight = 4) => ({
  trackId,
  unit: 'chain',
  facet: 'split',
  coverage: { show: false },
  junctions: { show: false },
  readConnections: { show: false },
  heightMode: 'fixed',
  pileup: { mark: { height: rowHeight } },
  height,
  forceLoad: true,
})

// The file user_guides/sv_inspector_view.md tells the reader to paste.
export const SKBR3_SNIFFLES_VCF =
  'https://jbrowse.org/genomes/hg19/skbr3/reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.bam.sniffles1kb_auto_l8_s5_noalt.new.vcf'

export const svVideoFixtures = {
  emptySession: sessionSpec(DEMO_CONFIG, { views: [] }),
  callsetUrl: SKBR3_SNIFFLES_VCF,
  assembly: 'hg19',
}

// videos/sv.ts films the indexcov lane with no display settings, as a reader
// first loads it; the cgiab figures already apply the walkthrough's settings.
// chr5 carries three allelic states, so the payoff frame has levels to read.
export const cgiabVideoFixtures = {
  coverageTrackId: 'hg008_cnv_indexcov',
  coverageAsLoaded: sessionSpec(CGIAB_CONFIG, {
    sessionTracks: [HG008_INDEXCOV_TRACK],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'GRCh38_GIABv3',
        loc: 'chr5',
        tracks: [
          {
            trackId: 'hg008_cnv_indexcov',
            height: 200,
          },
        ],
      },
    ],
  }),
}

// The chord track arrives last; the 'CHROM' column header paints before the
// sheet has rows.
const CHORDS_DRAWN =
  '[data-testid="structuralVariantChordRenderer"]:not([data-chord-count="0"])'

export const svSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'sv_inspector_importform_loaded',
    url: sessionSpec(DEMO_CONFIG, {
      views: [
        {
          type: 'SvInspectorView',
          assembly: 'hg19',
          uri: SKBR3_SNIFFLES_VCF,
        },
      ],
    }),
    readySelector: CHORDS_DRAWN,
    readyTimeout: 60000,
    viewportHeight: 615,
  },

  // "X" matches the Mate column too, so the filter keeps calls touching chrX at
  // either end.
  {
    mode: 'url',
    name: 'sv_inspector_importform_filtered',
    url: sessionSpec(DEMO_CONFIG, {
      views: [
        {
          type: 'SvInspectorView',
          assembly: 'hg19',
          uri: SKBR3_SNIFFLES_VCF,
        },
      ],
    }),
    readySelector: CHORDS_DRAWN,
    readyTimeout: 60000,
    actions: [
      {
        type: 'type',
        selector: '[data-testid="spreadsheet-search"]',
        value: 'X',
        clear: true,
      },
      { type: 'delay', ms: 4000 },
    ],
    viewportHeight: 615,
  },

  {
    mode: 'url',
    name: 'horizontally_flip_before',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg19',
      loc: 'chr7:5,562,000-5,575,000',
      tracks: [
        {
          trackId: 'ncbi_gff_hg19',
          transcripts: { mode: 'representative' },
        },
      ],
    }),
    readyText: 'ACTB',
    readyTimeout: 60000,
    crop: { x: 0, y: 0, width: 1500, height: 300 },
    annotations: [
      { type: 'text', x: 20, y: 30, fontSize: 22, text: 'Normal orientation' },
    ],
  },
  {
    mode: 'url',
    name: 'horizontally_flip_after',
    url: lgvSession(DEMO_CONFIG, {
      assembly: 'hg19',
      loc: 'chr7:5,562,000-5,575,000[rev]',
      tracks: [
        {
          trackId: 'ncbi_gff_hg19',
          transcripts: { mode: 'representative' },
        },
      ],
    }),
    readyText: 'ACTB',
    readyTimeout: 60000,
    crop: { x: 0, y: 0, width: 1500, height: 300 },
    annotations: [
      {
        type: 'text',
        x: 20,
        y: 30,
        fontSize: 22,
        text: 'Horizontally flipped ([rev] locstring)',
      },
    ],
  },
  {
    mode: 'compose',
    name: 'horizontally_flip',
    parts: ['horizontally_flip_before', 'horizontally_flip_after'],
  },

  {
    mode: 'url',
    name: 'cnv',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [
        {
          type: 'MultiQuantitativeTrack',
          trackId: 'colo829_cnv_coverage',
          name: 'COLO829 tumor/normal coverage',
          assemblyNames: ['hg19'],
          adapter: {
            type: 'MultiWiggleAdapter',
            subadapters: [
              {
                type: 'BigWigAdapter',
                source: 'COLO829 tumor',
                // Pinned colors: multiwig source colors follow post-filter
                // index.
                color: '#e41a1c',
                bigWigLocation: {
                  uri: 'https://jbrowse.org/genomes/hg19/COLO829/colo_tumor.bw',
                  locationType: 'UriLocation',
                },
              },
              {
                type: 'BigWigAdapter',
                source: 'COLO829 normal',
                color: '#377eb8',
                bigWigLocation: {
                  uri: 'https://jbrowse.org/genomes/hg19/COLO829/colo_normal.bw',
                  locationType: 'UriLocation',
                },
              },
            ],
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg19',
          regions: HG19_MAIN_CHROMS,
          tracks: [
            {
              trackId: 'colo829_cnv_coverage',
              mark: 'point',
              rows: '',
              // BigWig zoom levels are discrete, so a lower resolution may not
              // add detail.
              data: { resolution: 50 },
              // Pinned: the outlier fence leaves a spike half the axis and
              // flattens the steps.
              encoding: {
                size: 1,
                y: { scale: { domainMin: 0, domainMax: 100 } },
              },
            },
          ],
        },
      ],
    }),
    readyText: 'COLO829',
    // The heaviest fetch in the corpus; at 60s the app marker had not flipped.
    readyTimeout: 180000,
    crop: { x: 0, y: 0, width: 1500, height: 390 },
    // The dense scatter drifts a fraction of a percent between identical runs.
    diffThreshold: 0.03,
  },

  // HG002's 27bp heterozygous deletion sits in one haplotype, so faceting on HP
  // shows it in one group. The HP colors come from TAG_COLOR_PALETTE
  // (colorTagUtils.ts).
  {
    mode: 'url',
    name: 'smalldel',
    url: sessionSpec(DEMO_CONFIG, {
      sessionTracks: [HG002_NANOPORE_HP_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg19',
          loc: '1:63,005,675-63,007,432',
          highlight: [
            {
              refName: '1',
              start: 63_006_803,
              end: 63_006_830,
              label: 'Deletion',
            },
          ],
          tracks: [
            {
              trackId: 'variants_hg002',
              height: 70,
            },
            {
              trackId: 'hg002_nanopore_hp',
              height: 270,
              forceLoad: true,
              facet: 'tags.HP',
              encoding: { color: 'tags.HP' },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 90000,
    viewportHeight: 618,
    annotations: [
      {
        type: 'text',
        text: 'Haplotype 1',
        anchor: { text: 'HP: 1', alignX: 'right', dx: 110, dy: 18 },
      },
      {
        type: 'text',
        text: 'Haplotype 2',
        anchor: { text: 'HP: 2', alignX: 'right', dx: 110, dy: 18 },
      },
    ],
  },

  // A breakpoint where the reads clip hard at one column, so the clip-indicator
  // stack is tall.
  {
    mode: 'url',
    name: 'alignment_clipping_indicators',
    viewportHeight: 497,
    url: lgvSession(VOLVOX, {
      assembly: 'volvox',
      loc: 'ctgA:2,560-2,760',
      tracks: [
        {
          trackId: 'volvox-long-reads-sv-bam',
          coverage: {
            height: 120,
          },
          junctions: { show: false },
        },
      ],
    }),
    readyText: 'ctgA',
    readyTimeout: 60000,
  },

  {
    mode: 'url',
    name: 'inverted_duplication',
    url: sessionSpec(KG_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: '1:39,658,200-39,661,800',
          trackLabels: 'offset',
          // No highlight: the 228 bp dup half is what the read orientations say
          // nothing about. The tutorial points at INFO.CPX_INTERVALS for it.
          tracks: [
            {
              trackId: '1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf',
              // one carrier in the cohort: the rows would be a grey block
              genotypes: { show: false },
            },
            {
              trackId: 'HG02768.final',
              unit: 'chain',
              readConnections: {
                show: true,
                placement: 'below',
                // An arc's apex height is its genomic span in px, clamped to
                // the band. At 40 every concordant arc hit the ceiling and the
                // band was one solid mass.
                height: 200,
              },
              coverage: { height: 120 },
              pileup: { mark: { height: 3 } },
              // At 1px the discordant cluster loses its color. 'grow' because
              // the discordant reads land at the bottom of the layout, where a
              // short track scrolls them away.
              heightMode: 'grow',
              legend: { show: true },
            },
          ],
        },
      ],
    }),
    readyText: 'HG02768',
    readyTimeout: 60000,
    // The feature-details drawer runs to the bottom of any frame, so neither
    // size report can set this; 1075 is where the app frame ends.
    viewportHeight: 1075,
    // PARK_CURSOR clears the hover wash the display draws; `tooltip: 'hide'`
    // cannot reach it.
    actions: [
      {
        type: 'click',
        anchor: {
          trackId: '1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf',
          feature: 'HGSV_2721 <CPX> 1.29Kbp',
        },
      },
      { type: 'waitForText', text: 'CPX_TYPE' },
      PARK_CURSOR,
    ],
    // A newline in `text` is a hard break and a wrapped bullet does not
    // hang-indent, so each bullet must fit `maxWidth` on one line.
    annotations: [
      {
        type: 'text',
        // In off the track's left edge, so the app frame does not clip the
        // border.
        anchor: { ...INVDUP_PILEUP, dx: 50, dy: 440 },
        // LL/RR are the palette's own labels (colorPairLL / colorPairRR);
        // a split read takes the pale tint of its pair's color (ADR-294).
        text: 'INVdup\n\n• Green = LL pair: both mates on the forward strand\n• Navy = RR pair: both mates on the reverse strand\n• Pale green or blue = a split read in an LL or RR pair',
        fontSize: 24,
        maxWidth: 920,
      },
    ],
  },

  // The same INVdup with one band per kind of SV evidence. The settings are
  // SV_CHANNELS_SETTINGS (svChannelsPreset.ts) verbatim; `readConnectionsDown` and
  // the heights are this figure's own.
  {
    mode: 'url',
    name: 'sv_channels',
    url: sessionSpec(KG_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: '1:39,658,200-39,661,800',
          trackLabels: 'offset',
          tracks: [
            // The record only: every row of the genotype matrix is grey
            // reference at this call.
            {
              trackId: '1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf',
              genotypes: { show: false },
              legend: { show: false },
              height: 60,
            },
            {
              trackId: 'HG02768.final',
              pileup: { show: true },
              filter: [{ field: 'svSignal', equal: true }],
              readConnections: {
                show: true,
                mark: 'link',
                placement: 'below',
                ordinaryPairs: { show: false },
                height: 90,
              },
              coverage: { height: 60 },
              facet: 'svKind',
              junctions: { show: false },
              legend: { show: true },
              // Taller than the four bands' stack; the frame below cuts it
              // under the "No SV evidence" band.
              height: 800,
            },
          ],
        },
      ],
    }),
    readyText: 'HG02768',
    readyTimeout: 60000,
    // Ends under the "No SV evidence" band; a shorter frame cuts it.
    viewportHeight: 950,
    annotations: [
      {
        type: 'text',
        text: 'inversion: same-strand pairs',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'HG02768.final',
          loc: '1:39,659,900',
          fracY: 0.17,
        },
        dx: 220,
        dy: 0,
      },
    ],
  },

  // SV channels on long and short reads of one event: HG008-T's homozygous
  // CDKN2A deletion, PacBio HiFi above Illumina, each in SV_CHANNELS_SETTINGS. The
  // HiFi split reads and the Illumina long-insert pairs fill the same
  // deletion-type band.
  {
    mode: 'url',
    name: 'sv_channels_long_reads',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'hg008_t_hifi_sv_channels',
          name: 'HG008-T PacBio HiFi',
          assemblyNames: ['GRCh38_GIABv3'],
          adapter: {
            type: 'BamAdapter',
            bamLocation: {
              uri: HG008_T_PACBIO_BAM,
              locationType: 'UriLocation',
            },
            index: {
              indexType: 'BAI',
              location: {
                uri: `${HG008_T_PACBIO_BAM}.bai`,
                locationType: 'UriLocation',
              },
            },
          },
        },
        {
          type: 'AlignmentsTrack',
          trackId: 'hg008_t_illumina_sv_channels',
          name: 'HG008-T Illumina',
          assemblyNames: ['GRCh38_GIABv3'],
          adapter: {
            type: 'BamAdapter',
            fetchSizeLimit: 30_000_000,
            bamLocation: {
              uri: HG008_T_ILLUMINA_SV_BAM,
              locationType: 'UriLocation',
            },
            index: {
              indexType: 'BAI',
              location: {
                uri: `${HG008_T_ILLUMINA_SV_BAM}.bai`,
                locationType: 'UriLocation',
              },
            },
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr9:21,930,000-21,990,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'hg008_t_hifi_sv_channels',
              pileup: { show: true },
              filter: [{ field: 'svSignal', equal: true }],
              readConnections: {
                show: true,
                mark: 'link',
                ordinaryPairs: { show: false },
              },
              facet: 'svKind',
              junctions: { show: false },
              legend: { show: true },
              height: 190,
            },
            {
              trackId: 'hg008_t_illumina_sv_channels',
              pileup: { show: true },
              filter: [{ field: 'svSignal', equal: true }],
              readConnections: {
                show: true,
                mark: 'link',
                ordinaryPairs: { show: false },
              },
              facet: 'svKind',
              junctions: { show: false },
              legend: { show: true },
              height: 460,
            },
          ],
        },
      ],
    }),
    readyText: 'HG008-T Illumina',
    readyTimeout: 120000,
    viewportHeight: 1000,
  },

  // The long-read half of inversion pair evidence: HG00151 ONT reads span the
  // whole ~1.2 kb HGSV_10047 inversion and split into forward + reverse
  // segments. HG00151_ONT_1000G_ADAPTER keeps the supplementary alignments.
  {
    mode: 'url',
    name: 'inversion_long_read',
    url: sessionSpec(KG_CONFIG, {
      sessionTracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'HG00151_ONT_1000g',
          name: 'HG00151 Nanopore (1000G ONT, minimap2)',
          assemblyNames: ['hg38'],
          adapter: HG00151_ONT_1000G_ADAPTER,
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: '1:197,785,500-197,791,000',
          tracks: [
            {
              trackId: '1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf',
              // Mid-HGSV_10047, so the inversion's carriers sort together.
              sortRowsBy: { refName: '1', pos: 197_788_259 },
            },
            {
              trackId: 'HG00151_ONT_1000g',
              unit: 'chain',
              readConnections: {
                show: true,
                // One ~1.2 kb dome; at 130 the arc dwarfed the reads.
                height: 60,
              },
              // Drops these reads' cross-chromosome and far-flank
              // supplementaries, leaving the local inversion arc.
              filter: [
                { field: 'connection.interchrom', equal: false },
                { field: 'connection.offscreen', equal: false },
              ],
              coverage: { height: 70 },
              // Tall enough for the "Not split" section's reads, not just its
              // coverage lane.
              height: 860,
              legend: { show: true },
              // `facet: 'split'` works in chain mode because split defines a
              // chain key.
              facet: 'split',
            },
          ],
        },
      ],
    }),
    readyText: 'HG00151 Nanopore',
    readyTimeout: 90000,
    // One frame: the session already sets `facet: split`, so a menu frame
    // would show the same picture.
    viewportWidth: 1400,
    // Holds the whole grouped track, the "Not split" reads included.
    viewportHeight: 1206,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
    // The section pills anchor on the divider labels with `alignX: 'right'`;
    // `dy` drops each onto its 70 px coverage lane, since a pill centred on the
    // divider covers the track header.
    annotations: [
      {
        type: 'text',
        text: 'Group by → Split reads',
        fontSize: 18,
        anchor: { text: 'HG00151 Nanopore', alignX: 'right', dx: 16 },
      },
      {
        type: 'text',
        text: 'Split reads with SA tag — most showing INV',
        fontSize: 18,
        maxWidth: 560,
        anchor: { text: 'Split (SA)', alignX: 'right', dx: 14, dy: 45 },
      },
      {
        type: 'text',
        text: 'Reads without SA tag',
        fontSize: 18,
        maxWidth: 560,
        anchor: { text: 'Not split', alignX: 'right', dx: 14, dy: 45 },
      },
    ],
  },

  {
    mode: 'url',
    name: 'sv_cgiab/translocation_sv_inspector_start',
    url: sessionSpec(CGIAB_CONFIG, { views: [] }),
    readyText: 'Select a view to launch',
    readyTimeout: 60000,
    crop: { x: 0, y: 0, width: 1500, height: 460 },
    actions: [
      { type: 'click', text: 'Add' },
      { type: 'waitForText', text: 'SV inspector' },
    ],
    annotations: [
      { type: 'box', anchor: { text: 'Add' } },
      { type: 'box', anchor: { text: 'SV inspector' } },
    ],
  },

  {
    mode: 'url',
    name: 'sv_cgiab/translocation_sv_inspector_view',
    url: sessionSpec(CGIAB_CONFIG, {
      views: [
        {
          type: 'SvInspectorView',
          assembly: 'GRCh38_GIABv3',
          uri: 'https://jbrowse.org/genomes/GRCh38/cgiab/GRCh38_HG008-T-V0.5_somatic-stvar_PASS.draftbenchmark.vcf.gz',
          // SV_20 is row 27, which a virtualized table this short may not
          // draw, so the hover below cannot find it without this.
          height: 1000,
        },
      ],
    }),
    readyText: 'chr1',
    readyTimeout: 60000,
    // Holds the whole 1000px view; a shorter frame lets the hover scroll the
    // page.
    viewportHeight: 1095,
    clicksChange: 'scroll the table to SV_20',
    // The hover scrolls SV_20 into the grid's viewport before the box is
    // measured. The anchor is the grid row: SV_190 draws the same junction's
    // chord over SV_20's end to end (`node scripts/probe-chords.ts <spec>
    // --click=SV_20`).
    actions: [{ type: 'hover', text: 'SV_20' }],
    annotations: [
      { type: 'box', anchor: { text: 'SV_20' } },
      {
        // Right of the table, under the circle: the space above SV_20 is rows.
        type: 'text',
        text: 'SV_20: the chr3–chr13 translocation',
        fontSize: 20,
        leader: true,
        // along the grid line under SV_20's row, so neither the shaft nor the
        // head lands on a cell's text
        anchor: { text: 'SV_20', alignX: 'right', alignY: 'bottom' },
        strokeWidth: 3,
        dx: 270,
        dy: 0,
      },
    ],
  },

  // The split reads in a section of their own on each panel, so the junction
  // reads as reads that stop at it, not grey bars ending at a hairline. One red
  // callout: the record tracks already name both breakends.
  {
    ...junctionReads(
      'sv_cgiab/translocation_breakpoint_split',
      {},
      { facet: 'split', height: 300 },
    ),
    // the helper's 790 px stack plus the two taller read tracks
    viewportHeight: 1040,
    annotations: [
      {
        type: 'text',
        text: 'split reads: one piece on chr3, one on chr13',
        fontSize: 19,
        leader: true,
        anchor: {
          view: [0, 0],
          trackId: READS,
          loc: 'chr3:139,976,350',
          fracY: 0.35,
        },
        // up into the empty calls band, clear of the reads it names
        dx: -60,
        dy: -150,
      },
    ],
  },

  // Five somatic SV callsets over the two cluster_3 breakends (SV_20, SV_21),
  // the tumour reads split at both, and the HiFiCNV depth halving between
  // them. The benchmark CNV lane's CN 2 across the window does not segment
  // that dip, and is left out.
  //
  // Labels stay on the benchmark lane alone: the caller lanes' ids overlap at
  // this width. No keys: they covered the inversion bars at the right edge,
  // and the claim is position, not class.
  {
    mode: 'url',
    name: 'sv_cgiab/sv_callset_comparison',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        HG008_DEPTH_TRACK,
        cgiabPageTrack('hg008t_severus_sv'),
        cgiabPageTrack('hg008t_minda_sv'),
        cgiabPageTrack('hg008t_dragen_sv'),
        cgiabPageTrack('hg008t_nygc_sv'),
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          // SV_20 clear of the track-name column, so its box strikes no label;
          // the slice runs 139,930,000-140,010,000
          loc: 'chr3:139,962,000-140,004,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'hg008t_benchmark_sv',
              legend: { show: false },
              height: 50,
            },
            {
              trackId: 'hg008t_severus_sv',
              records: {
                labels: { name: { show: false }, description: { show: false } },
              },
              legend: { show: false },
              height: 35,
            },
            {
              trackId: 'hg008t_minda_sv',
              records: {
                labels: { name: { show: false }, description: { show: false } },
              },
              legend: { show: false },
              height: 35,
            },
            {
              trackId: 'hg008t_dragen_sv',
              genotypes: { show: false },
              records: {
                labels: { name: { show: false }, description: { show: false } },
              },
              legend: { show: false },
              height: 35,
            },
            {
              trackId: 'hg008t_nygc_sv',
              legend: { show: false },
              height: 45,
            },
            {
              // Bars on a fixed axis: 2 kb bins put ~17 points across this
              // window.
              trackId: 'hg008_depth',
              mark: { type: 'bar', extent: 'none' },
              encoding: {
                y: {
                  scale: { domainMin: 0, domainMax: 140 },
                  axis: { grid: true },
                },
                color: { value: '#0068d1' },
              },
              height: 110,
            },
            splitReadsLane(READS, 250, 1),
          ],
        },
      ],
    }),
    readyText: 'chr3',
    readyTimeout: 180000,
    viewportWidth: 1500,
    viewportHeight: 1000,
    // One box per breakend, from the benchmark record down to the NYGC stem,
    // so the five calls read as one column.
    annotations: [
      ...['chr3:139,976,250-139,976,580', 'chr3:139,998,530-139,998,860'].map(
        loc => ({
          type: 'box' as const,
          strokeWidth: 3,
          anchor: { trackId: 'hg008t_benchmark_sv', loc },
          fromAnchor: { trackId: 'hg008t_nygc_sv', loc },
        }),
      ),
      {
        type: 'text',
        text: 'every callset: same two breakends',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008t_minda_sv',
          loc: 'chr3:139,976,580',
          fracY: 0.5,
        },
        dx: 150,
        dy: 0,
      },
      {
        type: 'text',
        text: 'depth halves between them',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008_depth',
          loc: 'chr3:139,988,000',
          fracY: 0.62,
        },
        dx: 0,
        dy: -65,
      },
    ],
  },

  {
    mode: 'url',
    name: 'sv_cgiab/deletion_sv_inspector_search',
    viewportHeight: 895,
    url: sessionSpec(CGIAB_CONFIG, {
      views: [
        {
          type: 'SvInspectorView',
          assembly: 'GRCh38_GIABv3',
          height: 420,
          uri: 'https://jbrowse.org/genomes/GRCh38/cgiab/GRCh38_HG008-T-V0.5_somatic-stvar_PASS.draftbenchmark.vcf.gz',
          filterText: 'SV_85',
        },
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr10:122,823,828-122,852,611',
          // SV_85's span, until the variant display boxes a record of its own
          highlight: [
            { refName: 'chr10', start: 122_835_343, end: 122_837_142 },
          ],
          tracks: [
            // No ClinVar CNV lane: under the page's `_varLen < 50000` filter it
            // holds nothing here, and an empty lane read as a broken one.
            'hg38_ncbiRefSeq_ucsc',
            { trackId: 'hg008t_benchmark_sv', legend: { show: false } },
          ],
        },
      ],
    }),
    // The LGV location is an input value, not matchable text.
    readyText: 'chr1',
    // The ClinVar bigBed and the inspector's VCF are both remote.
    readyTimeout: 120000,
    annotations: [
      {
        type: 'text',
        text: 'search SV_85',
        fontSize: 18,
        leader: true,
        // dx 45 runs the leader down the gap between the Mate and CHROM
        // columns, clear of the row's text, to the empty sheet below
        anchor: { selector: '[data-testid="spreadsheet-search"]', dx: 45 },
        dx: 0,
        dy: 120,
      },
      { type: 'box', anchor: { text: SV_85_DEL } },
      {
        type: 'arrow',
        fromAnchor: { text: SV_85_DEL, dy: 30 },
        anchor: { ...SV_85_RECORD, alignY: 'top' },
      },
    ],
  },

  {
    mode: 'url',
    name: 'sv_cgiab/deletion_linear_view',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        // A 2.8 MB slice of the 116x tumour BAM; the full BAM trips the
        // force-load gate over this window.
        {
          type: 'AlignmentsTrack',
          trackId: 'hg008t_pacbio_chr10_deletion_slice',
          name: 'HG008-T PacBio HiFi (116x, chr10 slice)',
          assemblyNames: ['GRCh38_GIABv3'],
          adapter: {
            type: 'BamAdapter',
            bamLocation: {
              uri: 'https://jbrowse.org/demos/cgiab/HG008-T_chr10_CUZD1_deletion.bam',
              locationType: 'UriLocation',
            },
            index: {
              location: {
                uri: 'https://jbrowse.org/demos/cgiab/HG008-T_chr10_CUZD1_deletion.bam.bai',
                locationType: 'UriLocation',
              },
              indexType: 'BAI',
            },
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr10:122,822,042-122,850,825',
          showCenterLine: true,
          tracks: [
            'hg38_ncbiRefSeq_ucsc',
            { trackId: 'hg008t_benchmark_sv', legend: { show: false } },
            {
              trackId: 'hg008t_pacbio_chr10_deletion_slice',
              height: 300,
              pileup: { mark: { height: 3 } },
              sort: {
                field: 'base',
                pos: 122836434,
                refName: 'chr10',
              },
            },
          ],
        },
      ],
    }),
    readyText: 'chr10',
    readyTimeout: 60000,
    // the page's prose turns the center line on; its position chip sat on the
    // pileup
    hideSelectors: ['[data-testid="centerline_text"]'],
    // Sorted by base at the deletion, so the reads carrying it stack on top
    // and the reads running through it sit under them.
    annotations: [
      {
        type: 'text',
        text: 'reads with the deletion',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008t_pacbio_chr10_deletion_slice',
          loc: 'chr10:122,836,950',
          fracY: 0.5,
        },
        dx: 120,
        dy: 0,
      },
      {
        type: 'text',
        text: 'reads without it',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008t_pacbio_chr10_deletion_slice',
          loc: 'chr10:122,836,950',
          fracY: 0.86,
        },
        dx: 120,
        dy: 0,
      },
    ],
  },

  // SV_223, the V0.5 README's worked tandem-repeat example: an insertion in the
  // normal and a deletion in the tumour against GRCh38.
  //
  // The published BAMs: the HG008_T_PACBIO_BAM slice has no reads here.
  {
    mode: 'url',
    name: 'sv_cgiab/vntr_tumor_normal',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'hg008t_pacbio_full',
          name: 'HG008-T PacBio HiFi (116x, published BAM)',
          assemblyNames: ['GRCh38_GIABv3'],
          adapter: {
            type: 'BamAdapter',
            bamLocation: {
              uri: `${CGIAB_FTP_READS}/HG008-T_PacBio-HiFi-Revio_20240125_116x_GRCh38-GIABv3.bam`,
              locationType: 'UriLocation',
            },
            index: {
              location: {
                uri: `${CGIAB_FTP_READS}/HG008-T_PacBio-HiFi-Revio_20240125_116x_GRCh38-GIABv3.bam.bai`,
                locationType: 'UriLocation',
              },
              indexType: 'BAI',
            },
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr5:165,755,030-165,755,270',
          // No center line: its coordinate chip draws over the normal's pileup.
          tracks: [
            'GRCh38_GIABv3-ReferenceSequenceTrack',
            {
              trackId: 'hg008t_benchmark_sv',
              height: 60,
            },
            // Both sorted at a column inside the deleted span.
            {
              trackId: 'hg008t_pacbio_full',
              height: 260,
              pileup: { mark: { height: 5 } },
              forceLoad: true,
              sort: {
                field: 'base',
                pos: 165755150,
                refName: 'chr5',
              },
            },
            {
              trackId: 'HG008-N-P_PacBio-HiFi-Revio_20240125_35x_GRCh38-GIABv3',
              height: 260,
              pileup: { mark: { height: 5 } },
              forceLoad: true,
              sort: {
                field: 'base',
                pos: 165755150,
                refName: 'chr5',
              },
            },
          ],
        },
      ],
    }),
    readyText: 'chr5',
    readyTimeout: 180000,
    viewportHeight: 1020,
  },

  {
    mode: 'url',
    name: 'sv_cgiab/cnv_with_bed_track',
    // The indexcov lane reads as copy number (median 1). chr5 carries three
    // allelic states, so the BAF lane shows one band, a gain's pair and LOH's
    // two. Callouts name the two samples' colours in place of the key, which
    // sat on the scatter.
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        HG008_BICSEQ2_TRACK,
        HG008_BAF_TRACK,
        HG008_INDEXCOV_TRACK,
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr5',
          trackLabels: 'offset',
          tracks: [
            HG008_BICSEQ2_LANE,
            {
              trackId: 'hg008_cnv_indexcov',
              mark: 'point',
              rows: '',
              // indexcov's centromere and repeat spikes run to 497; an
              // autoscaled axis merges the three tumour levels into one cloud.
              encoding: {
                y: {
                  scale: { domainMin: 0, domainMax: 3 },
                  axis: { grid: true },
                },
              },
              legend: { show: false },
              data: { resolution: 8 },
              height: 200,
            },
            bafLane(),
            benchmarkCnvLane(),
          ],
        },
      ],
    }),
    readyText: 'chr5',
    readyTimeout: 60000,
    viewportWidth: 1500,
    viewportHeight: 922,
    annotations: [
      {
        type: 'text',
        text: 'gain',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008t_bicseq2',
          loc: 'chr5:38,000,000',
          fracY: 0.3,
        },
        dx: 60,
        dy: -12,
      },
      {
        type: 'text',
        text: 'one copy lost',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008t_bicseq2',
          loc: 'chr5:100,000,000',
          fracY: 0.55,
        },
        dx: 0,
        dy: -60,
      },
      {
        type: 'text',
        text: 'normal',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008_cnv_indexcov',
          loc: 'chr5:130,000,000',
          fracY: 0.62,
        },
        dx: 0,
        dy: -70,
      },
      {
        type: 'text',
        text: 'tumor',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg008_cnv_indexcov',
          loc: 'chr5:150,000,000',
          fracY: 0.8,
        },
        dx: 0,
        dy: -120,
      },
    ],
  },

  // chr9p21.3 is where the four CNV callsets differ: the benchmark and NYGC
  // call the CDKN2A homozygous deletion, DRAGEN drops the 20 kb deletion (its
  // run sets --cnv-filter-length=50000), and Wakhan's 50 kb segmentation holds
  // the arm state. DRAGEN's label is split() off the record ID.
  //
  // No reads: driver_cdkn2a_deletion shows them over the same window, and this
  // figure's claim is which callsets call the deletion.
  {
    mode: 'url',
    name: 'sv_cgiab/cnv_callset_comparison',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        HG008_DEPTH_TRACK,
        cgiabPageTrack('hg008t_nygc_cnv', 'cnv'),
        cgiabPageTrack('hg008t_dragen_cnv', 'cnv'),
        cgiabPageTrack('hg008t_wakhan_hifi_hic', 'cnv'),
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr9:21,925,000-21,995,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'hg38_ncbiRefSeq_ucsc',
              transcripts: { mode: 'representative' },
              compactness: 'compact',
              height: 70,
            },
            {
              trackId: 'hg008_depth',
              mark: { type: 'bar', extent: 'none' },
              encoding: {
                y: { scale: { domainMin: 0, domainMax: 140 } },
                color: { value: '#0068d1' },
              },
              height: 90,
            },
            { ...benchmarkCnvLane(), height: 70 },
            {
              trackId: 'hg008t_nygc_cnv',
              legend: { show: false },
              height: 60,
            },
            {
              trackId: 'hg008t_dragen_cnv',
              records: { labels: { description: { show: false } } },
              legend: { show: false },
              height: 60,
            },
            {
              // Pinned so the two haplotype bands are equal; the fold report
              // cannot see this display's own height.
              trackId: 'hg008t_wakhan_hifi_hic',
              legend: { show: false },
              height: 80,
            },
          ],
        },
      ],
    }),
    readyText: 'chr9',
    readyTimeout: 180000,
    viewportWidth: 1500,
    viewportHeight: 885,
    annotations: [
      {
        type: 'text',
        text: 'benchmark: CN 0',
        fontSize: 18,
        leader: true,
        dx: -60,
        anchor: {
          trackId: 'hg008t_somatic_cnv',
          feature: 'CN 0 (0|0)',
          alignX: 'left',
        },
      },
      {
        type: 'text',
        text: 'NYGC: deletion called',
        fontSize: 18,
        leader: true,
        dx: -60,
        anchor: {
          trackId: 'hg008t_nygc_cnv',
          loc: 'chr9:21,953,500',
          fracY: 0.45,
        },
      },
      {
        type: 'text',
        text: 'DRAGEN: no focal call',
        fontSize: 18,
        leader: true,
        dx: -60,
        anchor: {
          trackId: 'hg008t_dragen_cnv',
          loc: 'chr9:21,953,500',
          fracY: 0.17,
        },
      },
      {
        type: 'text',
        text: 'Wakhan: no focal call',
        fontSize: 18,
        leader: true,
        dx: -60,
        anchor: {
          trackId: 'hg008t_wakhan_hifi_hic',
          loc: 'chr9:21,953,500',
          fracY: 0.5,
        },
      },
    ],
  },

  // chr3: the p-arm is a one-copy loss with LOH, the q-arm balanced.
  {
    mode: 'url',
    name: 'sv_cgiab/cnv_depth_baf',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [HG008_BICSEQ2_TRACK, HG008_DEPTH_TRACK, HG008_BAF_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr3',
          tracks: [
            {
              trackId: 'grch38_cytobands',
              collapsed: true,
              height: 30,
            },
            HG008_BICSEQ2_LANE,
            {
              trackId: 'hg008_depth',
              // Pinned: the outlier fence's spike room flattens the arm step.
              mark: { type: 'point', extent: 'none' },
              encoding: {
                size: 1,
                y: {
                  scale: { domainMin: 0, domainMax: 150 },
                  axis: { grid: true },
                },
                color: { value: '#0068d1' },
              },
              data: { resolution: 10 },
              height: 180,
            },
            bafLane(),
            benchmarkCnvLane(),
          ],
        },
      ],
    }),
    readyText: 'chr3',
    readyTimeout: 90000,
    viewportWidth: 1500,
    viewportHeight: 972,
    // The benchmark: CN 1 (0|1) to 90.7 Mb, CN 2 (1|1) from 93.7 Mb.
    annotations: [
      {
        type: 'text',
        text: 'p-arm: one copy left',
        fontSize: 18,
        leader: true,
        dx: 0,
        dy: -70,
        anchor: { trackId: 'hg008_depth', loc: 'chr3:40,000,000', fracY: 0.62 },
      },
      {
        type: 'text',
        text: 'BAF at 0 and 1: heterozygosity lost',
        fontSize: 18,
        leader: true,
        dx: 0,
        dy: 70,
        anchor: { trackId: 'hg008_baf', loc: 'chr3:25,000,000', fracY: 0.06 },
      },
      {
        type: 'text',
        text: 'q-arm: two copies, BAF at 0.5',
        fontSize: 18,
        leader: true,
        dx: 0,
        dy: 70,
        anchor: {
          trackId: 'hg008_depth',
          loc: 'chr3:140,000,000',
          fracY: 0.3,
        },
      },
    ],
  },

  // CDKN2A's homozygous deletion (SV_75, CN 0) inside a CN 1 arm. The two
  // per-base coverage rows share one fixed 0..80 axis; autoscaling each row
  // would make them incomparable.
  {
    mode: 'url',
    name: 'sv_cgiab/driver_cdkn2a_deletion',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        {
          type: 'MultiQuantitativeTrack',
          trackId: 'hg008_tn_perbase',
          name: 'HG008 tumor vs matched normal coverage (per-base)',
          assemblyNames: ['GRCh38_GIABv3'],
          adapter: {
            type: 'MultiWiggleAdapter',
            subadapters: [
              {
                type: 'BigWigAdapter',
                name: 'HG008-T (tumor)',
                color: '#e41a1c',
                bigWigLocation: {
                  uri: 'https://jbrowse.org/demos/cgiab/HG008-T_coverage_perbase.bw',
                  locationType: 'UriLocation',
                },
              },
              {
                type: 'BigWigAdapter',
                name: 'HG008-N (normal)',
                color: '#377eb8',
                bigWigLocation: {
                  uri: 'https://jbrowse.org/demos/cgiab/HG008-N-P_PacBio-HiFi-Revio_20240125_35x_GRCh38-GIABv3.cram.all.bw',
                  locationType: 'UriLocation',
                },
              },
            ],
          },
        },
        HG008_T_READS_CDKN2A_TRACK,
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          // Narrow enough for the ~116x pileup to load.
          loc: 'chr9:21,930,000-21,990,000',
          // No highlight: a band over the p16INK4a transcript runs 3 kb past
          // the deletion's right breakpoint and tints recovered coverage.
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'hg38_ncbiRefSeq_ucsc',
              transcripts: { mode: 'representative' },
            },
            {
              trackId: 'hg008_tn_perbase',
              mark: { type: 'bar', extent: 'none' },
              encoding: {
                y: {
                  scale: { domainMin: 0, domainMax: 80 },
                  axis: { grid: false },
                },
              },
              data: { resolution: 10 },
              height: 220,
            },
            splitReadsLane('hg008_t_reads_cdkn2a', 260),
            { ...benchmarkCnvLane(), height: 75 },
          ],
        },
      ],
    }),
    readyText: 'chr9',
    readyTimeout: 120000,
    viewportWidth: 1500,
    viewportHeight: 1005,
  },

  // KRAS: a CN 3 (2+1) gain, where BAF splits into bands near 1/3 and 2/3.
  {
    mode: 'url',
    name: 'sv_cgiab/driver_kras_gain',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        KRAS_MANE.track,
        HG008_BICSEQ2_TRACK,
        HG008_DEPTH_TRACK,
        HG008_BAF_TRACK,
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr12:23,000,000-27,500,000',
          tracks: [
            // Boxed: 45 kb of a 4.5 Mb frame is about 15 px.
            KRAS_MANE.lane,
            HG008_BICSEQ2_LANE,
            {
              trackId: 'hg008_depth',
              mark: { type: 'point', extent: 'none' },
              encoding: { size: 3, color: { value: '#0068d1' } },
              height: 140,
              data: { resolution: 10 },
            },
            bafLane(2),
            benchmarkCnvLane(),
          ],
        },
      ],
    }),
    readyText: 'chr12',
    readyTimeout: 90000,
    viewportWidth: 1500,
    viewportHeight: 952,
  },

  // chr17: the benchmark calls CN 1 (1|0) to 39.9 Mb (past the centromere, so
  // not "the p-arm") and CN 2 (2|0), copy-neutral LOH, from there to the end.
  // Depth alone cannot see the second event; BAF splits off 0.5 on both.
  {
    mode: 'url',
    name: 'sv_cgiab/cnv_chr17_loh',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        TP53_MANE.track,
        HG008_BICSEQ2_TRACK,
        HG008_DEPTH_TRACK,
        HG008_BAF_TRACK,
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          loc: 'chr17:1-83,257,441',
          // Labels on their own row: `offset` boxes cover the first 10 Mb, and
          // TP53 sits at 7.7 Mb.
          tracks: [
            TP53_MANE.lane,
            HG008_BICSEQ2_LANE,
            {
              trackId: 'hg008_depth',
              mark: { type: 'point', extent: 'none' },
              encoding: {
                size: 1,
                y: { scale: { domainMin: 0, domainMax: 140 } },
                color: { value: '#0068d1' },
              },
              height: 140,
              data: { resolution: 10 },
            },
            bafLane(),
            benchmarkCnvLane(),
          ],
        },
      ],
    }),
    readyText: 'chr17',
    readyTimeout: 90000,
    viewportWidth: 1500,
    viewportHeight: 952,
    annotations: [
      {
        type: 'text',
        text: 'one copy left',
        fontSize: 18,
        leader: true,
        dx: 0,
        dy: -60,
        anchor: {
          trackId: 'hg008_depth',
          loc: 'chr17:18,000,000',
          fracY: 0.62,
        },
      },
      {
        type: 'text',
        text: 'two copies of one allele',
        fontSize: 18,
        leader: true,
        dx: 0,
        dy: 65,
        anchor: {
          trackId: 'hg008_depth',
          loc: 'chr17:62,000,000',
          fracY: 0.3,
        },
      },
    ],
  },

  {
    mode: 'url',
    name: 'sv_cgiab/driver_smad4_loh',
    url: sessionSpec(CGIAB_CONFIG, {
      sessionTracks: [
        SMAD4_MANE.track,
        HG008_BICSEQ2_TRACK,
        HG008_INDEXCOV_TRACK,
        HG008_BAF_TRACK,
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'GRCh38_GIABv3',
          // 18q from past the centromere, whose satellite paints a wall of
          // BAF; the benchmark's CN 2 stretch to 28.4 Mb is the contrast for
          // the CN 1 (0|1) loss from there to the end. `offset` is safe:
          // SMAD4 sits at 51 Mb, clear of the name boxes.
          loc: 'chr18:21,500,000-80,373,285',
          trackLabels: 'offset',
          tracks: [
            SMAD4_MANE.lane,
            HG008_BICSEQ2_LANE,
            {
              trackId: 'hg008_cnv_indexcov',
              mark: 'point',
              rows: '',
              encoding: {
                y: {
                  scale: { domainMin: 0, domainMax: 3 },
                  axis: { grid: true },
                },
              },
              legend: { show: false },
              data: { resolution: 8 },
              height: 200,
            },
            bafLane(),
            benchmarkCnvLane(),
          ],
        },
      ],
    }),
    readyText: 'chr18',
    readyTimeout: 90000,
    viewportWidth: 1500,
    viewportHeight: 1012,
    annotations: [
      {
        type: 'text',
        text: 'SMAD4',
        fontSize: 18,
        leader: true,
        dx: -60,
        anchor: { trackId: 'mane_hg38', feature: 'SMAD4' },
      },
      {
        type: 'text',
        text: 'normal',
        fontSize: 18,
        leader: true,
        dx: 0,
        dy: -70,
        anchor: {
          trackId: 'hg008_cnv_indexcov',
          loc: 'chr18:62,000,000',
          fracY: 0.62,
        },
      },
      {
        type: 'text',
        text: 'tumor',
        fontSize: 18,
        leader: true,
        dx: 0,
        dy: -120,
        anchor: {
          trackId: 'hg008_cnv_indexcov',
          loc: 'chr18:72,000,000',
          fracY: 0.8,
        },
      },
    ],
  },

  {
    mode: 'url',
    name: 'sv_inspector_importform_after',
    url: sessionSpec(DEMO_CONFIG, {
      views: [{ type: 'SvInspectorView' }],
    }),
    readyText: 'Open file from URL or local computer',
    viewportWidth: 1150,
    viewportHeight: 380,
    actions: [
      { type: 'click', text: 'VCF' },
      {
        type: 'type',
        selector: '[data-testid="urlInput"]',
        value: SKBR3_SNIFFLES_VCF,
      },
      { type: 'delay', ms: 1500 },
    ],
  },
]
