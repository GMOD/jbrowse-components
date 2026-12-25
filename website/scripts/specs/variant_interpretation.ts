import { UCSC_HG38_CONFIG, sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// starts 70 bp before the exon, so the row labels sit over intron
const LAST_EXON = 'chr13:32,398,090-32,398,790'
const TWO_STOPS = 'chr13:32,398,428-32,398,498'

const GENE = {
  trackId: 'hg38-ncbiRefSeqCurated',
  transcripts: { mode: 'representative' },
  height: 70,
}
const TR2 = { trackId: 'hg38-unipInterest', height: 60 }

const NONSENSE_FILTER = "feature.molConseq == 'nonsense'"
const NONSENSE = `jexl:${NONSENSE_FILTER}`
const CLINVAR = {
  trackId: 'hg38-clinvarMain',
  filter: [NONSENSE],
}
// the page's own fence, over the file the hub's gnomAD track reads
const GNOMAD_AF_TRACK = {
  type: 'FeatureTrack',
  trackId: 'gnomad_exomes_plof_af',
  name: 'gnomAD v4.1.1 exomes, truncating variants by allele frequency',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BigBedAdapter',
    uri: 'https://genome-browser.s3.amazonaws.com/gbdb/hg38/gnomAD/v4.1.1/exomes/exomes.bb',
  },
}
const GNOMAD_AF = {
  trackId: 'gnomad_exomes_plof_af',
  type: 'LinearMarkDisplay',
  filter: ["jexl:feature.annot == 'pLoF'", 'jexl:feature.AC > 0'],
  encoding: {
    y: {
      scale: { type: 'log', domainMin: 1e-7, domainMax: 0.1 },
      axis: { title: 'Allele frequency' },
    },
  },
  marks: [
    {
      mark: 'point',
      encoding: {
        y: 'jexl:feature.AF * 1',
        size: 8,
        color: { value: '#333333' },
      },
    },
  ],
  height: 170,
}
const highlight = (pos: number, color: string, label: string) => ({
  refName: 'chr13',
  start: pos - 1,
  end: pos,
  assemblyName: 'hg38',
  color,
  label,
})
const STOPS = [
  highlight(32_398_437, 'rgba(210,0,0,0.3)', 'p.Tyr3308Ter'),
  highlight(32_398_489, 'rgba(0,150,0,0.3)', 'p.Lys3326Ter'),
]

// Point KG_SLICES at a local build of build_1000g_tutorial_slices.sh to shoot
// before an upload.
const KG_SLICES =
  process.env.KG_SLICES ?? 'https://jbrowse.org/demos/1000g_slices'
const HG00108 = `${KG_SLICES}/HG00108.chr13_BRCA2.cram`

// What tour-specs.ts opens: the last exon with ClinVar as the page left it,
// filtered to the stop codons in its own display.
export const variantInterpretationTourFixtures = {
  clinvarTrackId: CLINVAR.trackId,
  nonsenseFilter: NONSENSE_FILTER,
  lastExon: sessionSpec(UCSC_HG38_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: LAST_EXON,
        highlight: STOPS,
        tracks: [GENE, { ...CLINVAR, height: 200 }],
      },
    ],
  }),
}

export const variantInterpretationSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'variant_interpretation/last_exon',
    url: sessionSpec(UCSC_HG38_CONFIG, {
      sessionTracks: [GNOMAD_AF_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: LAST_EXON,
          highlight: STOPS,
          tracks: [
            GENE,
            TR2,
            {
              ...CLINVAR,
              type: 'LinearMultiRowFeatureDisplay',
              rows: {
                field: 'clinSign',
                sort: [
                  'Pathogenic',
                  'Pathogenic/Likely pathogenic',
                  'Likely pathogenic',
                  'Uncertain significance',
                  'Conflicting classifications of pathogenicity',
                  'Likely benign',
                  'Benign/Likely benign',
                  'Benign',
                ],
              },
              height: 200,
            },
            GNOMAD_AF,
          ],
        },
      ],
    }),
    readyText: 'BRCA2',
    readyTimeout: 180000,
    viewportHeight: 850,
  },
  {
    mode: 'url',
    name: 'variant_interpretation/two_stops',
    url: sessionSpec(UCSC_HG38_CONFIG, {
      sessionTracks: [GNOMAD_AF_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: TWO_STOPS,
          highlight: STOPS,
          tracks: [GENE, { ...CLINVAR, height: 130 }, GNOMAD_AF],
        },
      ],
    }),
    readyText: 'BRCA2',
    readyTimeout: 180000,
    viewportHeight: 670,
  },
  {
    mode: 'url',
    name: 'variant_interpretation/carrier_reads',
    url: sessionSpec(UCSC_HG38_CONFIG, {
      sessionTracks: [
        {
          type: 'AlignmentsTrack',
          trackId: 'hg00108_reads',
          name: 'HG00108, 30x Illumina (1000 Genomes)',
          assemblyNames: ['hg38'],
          adapter: {
            type: 'CramAdapter',
            cramLocation: { uri: HG00108 },
            craiLocation: { uri: `${HG00108}.crai` },
          },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: TWO_STOPS,
          tracks: [
            GENE,
            { ...CLINVAR, height: 130 },
            {
              trackId: 'hg00108_reads',
              encoding: { color: 'strand' },
              height: 420,
            },
          ],
        },
      ],
    }),
    readyTimeout: 180000,
    viewportHeight: 850,
  },
]
