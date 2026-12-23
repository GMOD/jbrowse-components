import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// demos/rnaseq/config.json is the source of the hosted config. Point
// RNASEQ_DEMO_BASE at a local server of the build output to render before the
// upload.
const DEMO_BASE =
  process.env.RNASEQ_DEMO_BASE ?? 'https://jbrowse.org/demos/rnaseq'
const CONFIG = `${DEMO_BASE}/config.json`

// The 37 bp exon muscle skips, and the window from the exon before it to the
// gene's last exon.
const EXON = 'chr10:7,806,974-7,807,010'
const EXON_WINDOW = 'chr10:7,802,200..7,808,100'
const GENE_WINDOW = 'chr10:7,787,000..7,809,000'

const GENES = {
  trackId: 'ncbi_refseq_genes',
  labels: { description: { show: false } },
}

// Coverage and arcs alone, both tissues on one axis.
const bands = (trackId: string) => ({
  trackId,
  height: 190,
  pileup: { show: false },
  junctions: { labels: { show: true } },
  coverage: { encoding: { y: { scale: { share: 'coverage' } } } },
})

// The arcs are off because at this zoom an arc's far end is outside the loaded
// sequence, so its splice motif, and with it the strand color, is unknown.
const reads = (trackId: string) => ({
  trackId,
  height: 230,
  junctions: { show: false },
  coverage: { encoding: { y: { scale: { share: 'coverage' } } } },
})

const EXON_BOX = {
  type: 'box' as const,
  anchor: { loc: EXON },
  pad: 9,
  strokeWidth: 3,
}

// Ends just left of the box, in the empty intron below the arcs.
const exonLabel = (trackId: string, text: string) => ({
  type: 'text' as const,
  text,
  anchor: { loc: EXON, trackId, fracY: 0.7, alignX: 'left' as const },
  textAlign: 'end' as const,
  dx: -14,
})

// What tour-specs.ts opens: the exon window as the page's prose reaches it, the
// pileups still drawn and each track on its own axis.
const unshared = (trackId: string) => ({
  trackId,
  height: 190,
  junctions: { labels: { show: true } },
})

export const rnaseqTourFixtures = {
  muscleTrackId: 'muscle_reads',
  liverTrackId: 'liver_reads',
  liverName: 'Liver RNA-seq',
  start: lgvSession(CONFIG, {
    assembly: 'hg38',
    loc: EXON_WINDOW,
    tracks: [GENES, unshared('muscle_reads'), unshared('liver_reads')],
  }),
}

export const rnaseqSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'rnaseq/atp5f1c_muscle_vs_liver',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: EXON_WINDOW,
      tracks: [GENES, bands('muscle_reads'), bands('liver_reads')],
    }),
    readySelector: displayPainted('pileup-display'),
    viewportHeight: 775,
    annotations: [
      EXON_BOX,
      exonLabel('muscle_reads', 'exon skipped'),
      exonLabel('liver_reads', 'exon included'),
    ],
  },
  {
    mode: 'url',
    name: 'rnaseq/atp5f1c_gene',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: GENE_WINDOW,
      tracks: [
        GENES,
        {
          trackId: 'muscle_reads',
          height: 420,
          junctions: { labels: { show: true } },
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    viewportHeight: 800,
  },
  {
    mode: 'url',
    name: 'rnaseq/atp5f1c_exon_reads',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr10:7,806,700..7,807,900',
      tracks: [GENES, reads('muscle_reads'), reads('liver_reads')],
    }),
    readySelector: displayPainted('pileup-display'),
    viewportHeight: 855,
    annotations: [EXON_BOX],
  },
  {
    mode: 'url',
    name: 'rnaseq/atp5f1c_junction_table',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: GENE_WINDOW,
      tracks: [GENES, 'muscle_junctions', 'liver_junctions'],
    }),
    readySelector: displayPainted('mark-display'),
    viewportHeight: 700,
    annotations: [EXON_BOX],
  },
]
