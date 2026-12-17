import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { pageTrack } from './pageTrack.ts'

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
// The tallest pair-count bar off the centromere: HGSV_90402 in the same
// callset, a 3,287 bp deletion (34,228,132-34,231,419) genotyped 1/1 in
// NA12878. About 45 pairs of 3.6-4.1 kb span it. Inside the gap 4 reads have
// MAPQ 20 or more against 519 in a flank of the same length, and 327 map there
// at MAPQ 0 from repeat copies elsewhere; the panel filters those, as the BED
// cut did, and hides the coverage, whose MAPQ-0 spike at 34,228.1 kb (6,500
// reads) flattens the rest.
const HOM_DELETION = 'chr20:34,226,000-34,233,500'

const READS = 'na12878_reads'
const READS_TRACK = pageTrack('tutorials/read_marks.md', READS)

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
  {
    mode: 'url',
    name: 'read_marks/chromosome',
    url: sessionSpec(CONFIG, {
      sessionTracks: [READS_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr20',
          tracks: [
            {
              trackId: 'na12878_chr20_pairs',
              height: 160,
            },
            {
              trackId: 'na12878_chr20_pair_counts',
              height: 110,
            },
          ],
        },
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: HOM_DELETION,
          tracks: [
            {
              trackId: READS,
              height: 200,
              coverage: { show: false },
              filter: [{ field: 'mapq', gte: 20 }],
              pileup: { mark: { height: 2 } },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 120000,
    tooltip: 'hide',
    viewportHeight: 900,
    annotations: [
      {
        type: 'text',
        text: 'centromere: pairs mis-mapped in repeats',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'na12878_chr20_pairs',
          loc: 'chr20:26,300,000',
          fracY: 0.5,
        },
        dx: -80,
      },
      // on EFCAB8's bar in the counts track, the "short bar" the caption names;
      // the label sits between the two tracks, right of the centromere's bars
      {
        type: 'text',
        text: 'EFCAB8: one copy deleted',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'na12878_chr20_pair_counts',
          loc: 'chr20:32,937,600',
          fracY: 0.7,
        },
        dx: 60,
        dy: -75,
      },
      {
        type: 'text',
        text: '34.2 Mb: over twice the pairs',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'na12878_chr20_pair_counts',
          loc: 'chr20:34,229,000',
          fracY: 0.3,
        },
        dx: 200,
        dy: -5,
      },
      {
        type: 'text',
        text: 'only multi-mapped reads inside, filtered here',
        fontSize: 18,
        leader: true,
        anchor: {
          view: 1,
          trackId: READS,
          loc: 'chr20:34,229,700',
          fracY: 0.58,
        },
        dx: 150,
      },
    ],
  },
]
