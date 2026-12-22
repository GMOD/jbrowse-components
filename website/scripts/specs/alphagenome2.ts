import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The hosted output of scripts/build_alphagenome2_singlecell.sh. Every track is
// a static file, so unlike specs/alphagenome.ts nothing calls the API.
const CONFIG = 'https://jbrowse.org/demos/alphagenome2_singlecell/config.json'

// rs2836882, 0-based half-open, from ets2_ibd_credible_set
const RS2836882 = {
  assemblyName: 'hg38',
  refName: 'chr21',
  start: 39_094_643,
  end: 39_094_644,
  label: 'rs2836882',
}

export const alphagenome2Specs: ScreenshotSpec[] = [
  // ETS2 to BRWD1, so the two nearer genes are in frame as the genes with no
  // effect, starting far enough left that ETS2 clears the section chips. At
  // build time rs2836882 scored -0.23 in macrophages and -0.28 in monocytes on
  // ETS2, and every lymphoid section stayed within 0.008.
  {
    mode: 'url',
    name: 'alphagenome2/ets2_expression_effects',
    url: sessionSpec(CONFIG, {
      views: [
        {
          assembly: 'hg38',
          loc: 'chr21:38,700,000-39,330,000',
          type: 'LinearGenomeView',
          highlight: [RS2836882],
          tracks: [
            {
              trackId: 'hg38-ncbiRefSeqCurated',
              compactness: 'compact',
              height: 70,
            },
            { trackId: 'ets2_ibd_credible_set', height: 50 },
            { trackId: 'ag2_ets2_expression_by_cell_type', height: 270 },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    viewportHeight: 690,
    annotations: [
      {
        type: 'text',
        text: 'ETS2 lowered in macrophages and monocytes',
        leader: true,
        anchor: {
          trackId: 'ag2_ets2_expression_by_cell_type',
          // facet panels are not anchorable rows; 0.2 is the Monocyte panel,
          // the second of seven
          loc: 'chr21:38,805,500-38,824,500',
          fracY: 0.2,
          alignX: 'right',
        },
        dx: 60,
        dy: 60,
      },
    ],
  },
  // The 64 bases scored, with ten either side; TGCGTCA at 39,094,641-647
  // carried the largest effects at build time
  {
    mode: 'url',
    name: 'alphagenome2/ets2_enhancer_ism',
    url: sessionSpec(CONFIG, {
      views: [
        {
          assembly: 'hg38',
          loc: 'chr21:39,094,602-39,094,686',
          type: 'LinearGenomeView',
          tracks: [
            {
              trackId: 'hg38-refseq',
              forward: { show: true },
              reverse: { show: false },
              translation: { show: false },
              height: 30,
            },
            { trackId: 'ets2_ibd_credible_set', height: 40 },
            { trackId: 'ag2_ets2_ism', height: 80 },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    viewportHeight: 460,
    // TGCGTCA is 39,094,641-647 on hg38 (samtools faidx); the pill sits in
    // the credible-set lane's empty left half
    annotations: [
      {
        type: 'text',
        text: 'TGCGTCA: most changes lower ETS2',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'ag2_ets2_ism',
          loc: 'chr21:39,094,641-39,094,647',
          fracY: 0,
        },
        dx: -330,
        dy: -60,
      },
    ],
  },
]
