import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

export const HG38_NCBI_GENE_TRACK = {
  type: 'FeatureTrack',
  trackId: 'ncbi_genes_hg38_ucsc',
  name: 'NCBI RefSeq (UCSC)',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'Gff3TabixAdapter',
    gffGzLocation: {
      uri: 'https://jbrowse.org/ucsc/hg38/hg38.gff.gz',
      locationType: 'UriLocation',
    },
    index: {
      location: {
        uri: 'https://jbrowse.org/ucsc/hg38/hg38.gff.gz.csi',
        locationType: 'UriLocation',
      },
      indexType: 'CSI',
    },
  },
}

// A local config: the jbrowse.org/demos/ce config loads the external
// mafviewer plugin, which shadows the built-in MAF display.
export const CE_MAF = 'test_data/ce_maf.json'

// Adds a `framesAdapter` built from UCSC multiz26wayFrames, which
// drives the CDS reading-frame overlay and codon view.
export const CE_MAF_FRAMES = 'test_data/ce_maf_frames.json'

export const HG38_470WAY = 'test_data/hg38_multiz470way.json'

// About 30 species across the mammalian clades, for `rows.kept`. Many
// leaf names in hg38.470way.nh carry an `HL` prefix.
export const HG38_470WAY_30 = [
  'hg38', // human
  'panTro6', // chimp
  'gorGor6', // gorilla
  'ponAbe3', // orangutan
  'rheMac10', // rhesus macaque
  'HLcalJac4', // marmoset
  'otoGar3', // bushbaby
  'mm39', // mouse
  'rn6', // rat
  'cavPor3', // guinea pig
  'hetGla2', // naked mole-rat
  'oryCun2', // rabbit
  'tupBel1', // tree shrew
  'bosTau9', // cow
  'HLoviAri5', // sheep
  'susScr11', // pig
  'vicPac2', // alpaca
  'turTru2', // dolphin
  'equCab3', // horse
  'cerSim1', // white rhino
  'felCat9', // cat
  'canFam4', // dog
  'ursMar1', // polar bear
  'myoLuc2', // little brown bat
  'eriEur2', // hedgehog
  'HLloxAfr4', // elephant
  'echTel2', // tenrec
  'oryAfe1', // aardvark
  'dasNov3', // armadillo
  'monDom5', // opossum
  'HLornAna3', // platypus
]

// The 470way config's refNameAliases map this chr-named bigBed onto the
// MAF's numeric refnames.
const HG38_MANE_TRACK = {
  type: 'FeatureTrack',
  trackId: 'mane_hg38',
  name: 'MANE Select 1.4 (NCBI RefSeq)',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BigBedAdapter',
    bigBedLocation: {
      uri: 'https://jbrowse.org/genomes/GRCh38/mane/MANE.GRCh38.v1.4.refseq.bb',
      locationType: 'UriLocation',
    },
  },
}

export const CE11_GENE_TRACK = {
  type: 'FeatureTrack',
  trackId: 'ce11_ncbi_refseq',
  name: 'NCBI RefSeq genes (ce11)',
  assemblyNames: ['ce11'],
  adapter: {
    type: 'Gff3TabixAdapter',
    gffGzLocation: {
      uri: 'https://jbrowse.org/ucsc/ce11/ncbiRefSeqCurated.gff.gz',
      locationType: 'UriLocation',
    },
    index: {
      indexType: 'CSI',
      location: {
        uri: 'https://jbrowse.org/ucsc/ce11/ncbiRefSeqCurated.gff.gz.csi',
        locationType: 'UriLocation',
      },
    },
  },
}

export const mafSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'maf_track',
    url: sessionSpec(CE_MAF, {
      sessionTracks: [CE11_GENE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'ce11',
          loc: 'chrI:2,997,000-3,003,000',
          tracks: [
            {
              trackId: 'ce11_ncbi_refseq',
              heightMode: 'grow',
            },
            {
              trackId: 'ce11.26way',
              // The reference row draws one constant color under this color.
              alignments: {
                mark: { height: { band: 0.9 } },
                reference: { show: false },
              },
            },
          ],
        },
      ],
    }),
    readyText: 'chrI',
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 640,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
  },
  {
    mode: 'url',
    name: 'maf_codon_tooltip',
    tooltip: 'expect',
    url: sessionSpec(CE_MAF_FRAMES, {
      sessionTracks: [CE11_GENE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'ce11',
          loc: 'chrI:2,999,200-2,999,370',
          trackLabels: 'offset',
          translation: { frame: true },
          tracks: [
            {
              trackId: 'ce11_ncbi_refseq',
              compactness: 'compact',
              transcripts: { mode: 'representative' },
            },
            {
              trackId: 'ce11.26way',
              height: 470,
              alignments: {
                bases: { show: true, encoding: { color: 'codon' } },
              },
            },
          ],
        },
      ],
    }),
    readyText: 'chrI',
    readyTimeout: 90000,
    viewportWidth: 1250,
    // Below 822 the frame clips the last species row.
    viewportHeight: 822,
    actions: [
      // caePb3's S -> L codon; the ce11 row is the reference, whose tooltip
      // reads "Change: none"
      {
        type: 'hover',
        anchor: { trackId: 'ce11.26way', row: 'caePb3', loc: 'chrI:2,999,247' },
      },
      { type: 'delay', ms: 2000 },
    ],
  },
  {
    mode: 'url',
    name: 'maf_color_by_chromosome',
    url: sessionSpec(CE_MAF_FRAMES, {
      sessionTracks: [CE11_GENE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'ce11',
          loc: 'chrI:2,995,000-3,003,000',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'ce11_ncbi_refseq',
              heightMode: 'grow',
            },
            {
              trackId: 'ce11.26way',
              // The reference row draws one constant color under this color,
              // and the mismatches would bury the fill at this zoom.
              alignments: {
                mark: { height: { band: 0.9 } },
                reference: { show: false },
                mismatches: { show: false },
              },
              encoding: { color: 'refNameRank' },
            },
          ],
        },
      ],
    }),
    readyText: 'chrI',
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 640,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
  },
  {
    mode: 'url',
    name: 'maf_470way',
    url: sessionSpec(HG38_470WAY, {
      sessionTracks: [HG38_NCBI_GENE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          // At 470 rows a whole-gene window reads as a wall; keep it to a few
          // exons, wide enough that a base is under a pixel and identity
          // draws rather than yielding to the bases.
          loc: '12:6,536,350-6,537,750',
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'ncbi_genes_hg38_ucsc',
              transcripts: { mode: 'representative' },
              filter: ['geneLike'],
            },
            {
              trackId: 'hg38.multiz470way',
              // every row fits into this height
              height: 600,
              encoding: { color: 'identity' },
            },
          ],
        },
      ],
    }),
    readyText: '6,53',
    readyTimeout: 120000,
    viewportWidth: 1100,
    viewportHeight: 940,
    tooltip: 'hide',
  },
  {
    mode: 'url',
    name: 'maf_470way_codon',
    url: sessionSpec(HG38_470WAY, {
      sessionTracks: [HG38_MANE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          trackLabels: 'offset',
          translation: { frame: true },
          // Stays inside one GAPDH coding exon: past its 3' end, rows with no
          // aligned block draw empty bridge lines.
          loc: '12:6,536,485-6,536,590',
          tracks: [
            {
              trackId: 'mane_hg38',
              compactness: 'compact',
              height: 40,
            },
            {
              trackId: 'hg38.multiz470way',
              height: 460,
              alignments: {
                bases: { show: true, encoding: { color: 'codon' } },
              },
              conservation: { show: true, unit: 'codon' },
              rows: { kept: HG38_470WAY_30 },
            },
          ],
        },
      ],
    }),
    readyText: '6,536,5',
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 765,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
  },

  // One display spec at two zooms, so only the summary tier differs. A
  // compose has no annotation layer, so each part carries its own label.
  ...(
    [
      [
        'maf_summary_zoomed_out',
        // Must stay past the 20kb force-load floor, where `showSummary` takes
        // over.
        '12:6,450,000-6,630,000',
        'Zoomed out (180 kb): one bar per species, from the summary file',
      ],
      [
        'maf_summary_zoomed_in',
        '12:6,537,000-6,537,200',
        'Zoomed in (200 bp): the alignment itself, one cell per base',
      ],
    ] as const
  ).map(([name, loc, label]): ScreenshotSpec => ({
    mode: 'url' as const,
    name,
    url: sessionSpec(HG38_470WAY, {
      sessionTracks: [HG38_NCBI_GENE_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc,
          trackLabels: 'offset',
          tracks: [
            {
              trackId: 'ncbi_genes_hg38_ucsc',
              transcripts: { mode: 'representative' },
              filter: ['geneLike'],
            },
            {
              trackId: 'hg38.multiz470way',
              height: 380,
              rows: { kept: HG38_470WAY_30 },
              // Both halves exceed the byte gate: the alignment at 200bp, the
              // summary file at 180kb. The gate banner would replace the figure.
              forceLoad: true,
            },
          ],
        },
      ],
    }),
    readyText: '12',
    readyTimeout: 120000,
    viewportWidth: 780,
    viewportHeight: 745,
    tooltip: 'hide',
    annotations: [
      {
        type: 'text' as const,
        text: label,
        fontSize: 20,
        anchor: {
          trackId: 'hg38.multiz470way',
          alignX: 'left' as const,
          alignY: 'bottom' as const,
        },
        dx: 220,
        dy: -26,
      },
    ],
  })),
  {
    mode: 'compose',
    name: 'maf_summary_tier',
    columns: 2,
    parts: ['maf_summary_zoomed_out', 'maf_summary_zoomed_in'],
  },
]
