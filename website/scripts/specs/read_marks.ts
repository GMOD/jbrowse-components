import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type {
  ScreenshotSpec,
  SessionUrlSpec,
} from '../screenshot-spec-types.ts'

// The demo config serves its own hg38 sequence for the CRAM; the UCSC hub's
// 2bit stalls captures. A mark display draws one y axis, so each measure is a
// track of its own.
const CONFIG = 'https://jbrowse.org/demos/read_marks/config.json'
// HGSV_90315 in the 1000 Genomes high-coverage SV callset spans
// 32,937,680-32,941,583. Depth inside it is about half the flanks' (273 reads
// against 565 per 2 kb), so it is heterozygous.
const DELETION = 'chr20:32,934,000-32,945,000'
const READS = 'na12878_reads'
const READS_TRACK = {
  type: 'AlignmentsTrack',
  trackId: READS,
  name: 'NA12878 reads (1000 Genomes, 30x)',
  uri: 'https://jbrowse.org/demos/1000g_slices/NA12878.tutorial_windows.cram',
  assemblyNames: ['hg38'],
  displayDefaults: {
    unit: 'chain',
    encoding: { color: 'insertSizeAndOrientation' },
  },
}

const geneTrack = {
  trackId: 'ncbi_refseq_hg38',
  height: 50,
  filter: ['geneLike'],
  transcripts: { mode: 'representative' },
}

// one row per pair, 30x at 2 px a row
const readsTrack = (height: number) => ({
  trackId: READS,
  height,
  coverage: { show: false },
  pileup: { mark: { height: 2 } },
})

function readsSpec(
  name: string,
  marks: [string, number][],
  readsHeight: number,
): SessionUrlSpec {
  const tracks = marks.map(([trackId, height]) => ({
    trackId,
    height,
  }))
  return {
    mode: 'url',
    name,
    url: sessionSpec(CONFIG, {
      sessionTracks: [READS_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: DELETION,
          tracks: [geneTrack, ...tracks, readsTrack(readsHeight)],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 120000,
    hideSelectors: ['.MuiChip-root'],
    tooltip: 'hide',
    viewportHeight: marks.reduce((a, [, h]) => a + h, 0) + readsHeight + 330,
  }
}

export const readMarksSpecs: ScreenshotSpec[] = [
  {
    ...readsSpec('read_marks/depth', [['na12878_read_depth', 130]], 300),
    annotations: [
      {
        type: 'text',
        text: 'depth halves: one copy lost',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'na12878_read_depth',
          loc: 'chr20:32,939,600',
          fracY: 0.75,
        },
        dx: 300,
        dy: -60,
      },
      {
        type: 'text',
        text: 'pairs spanning the deletion',
        fontSize: 18,
        leader: true,
        anchor: { trackId: READS, loc: 'chr20:32,939,600', fracY: 0.38 },
        dx: 330,
        dy: -20,
      },
    ],
  },
  {
    ...readsSpec('read_marks/insert_size', [['na12878_read_marks', 180]], 260),
    annotations: [
      {
        type: 'text',
        text: 'pairs spanning the deletion: about 4.4 kb apart',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'na12878_read_marks',
          loc: 'chr20:32,937,400',
          fracY: 0.25,
        },
        dx: 60,
        dy: -10,
      },
    ],
  },
]
