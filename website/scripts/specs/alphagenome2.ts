import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The hosted output of scripts/build_alphagenome2_singlecell.sh. Every track is
// a static file, so unlike specs/alphagenome.ts nothing calls the API.
const CONFIG = 'https://jbrowse.org/demos/alphagenome2_singlecell/config.json'

// rs2836882, 0-based half-open, from ets2_ibd_credible_set
const RS2836882 = {
  assemblyName: 'hg38',
  refName: 'chr21',
  start: 39_094_635,
  end: 39_094_636,
  label: 'rs2836882',
}

export const alphagenome2Specs: ScreenshotSpec[] = [
  // ETS2 to BRWD1, so the two nearer genes are in frame as the genes with no
  // effect, starting far enough left that ETS2 clears the section chips. At
  // build time rs2836882 scored -0.23 in macrophages and -0.28 in monocytes on
  // ETS2, every lymphoid section stayed within 0.008, and the largest ETS2
  // input gradient in the megabase sat on rs2836882 itself.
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
            { trackId: 'ets2_ibd_credible_set', height: 40 },
            // no colour keys: they sat over BRWD1's rows, and the callout
            // says what red means
            {
              trackId: 'ag2_ets2_expression_by_cell_type',
              height: 240,
              legend: { show: false },
            },
            {
              trackId: 'ag2_ets2_macrophage_by_snp',
              height: 240,
              legend: { show: false },
            },
            { trackId: 'ag2_ets2_gradient', height: 100 },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    viewportHeight: 1060,
    // The gradient's largest value (0.141) sits at 39,094,644, 8 bp from the
    // SNP and the same pixel at this width.
    annotations: [
      {
        type: 'text',
        text: 'ETS2 lowered in macrophages and monocytes',
        leader: true,
        anchor: {
          trackId: 'ag2_ets2_expression_by_cell_type',
          // facet panels are not anchorable rows; 0.2 is the Monocyte panel,
          // the second of seven 30 px panels
          loc: 'chr21:38,805,500-38,824,500',
          fracY: 0.2,
          alignX: 'right',
        },
        dx: 60,
        dy: 60,
      },
      {
        type: 'text',
        text: 'Gradient peaks at the SNP',
        leader: true,
        anchor: {
          trackId: 'ag2_ets2_gradient',
          loc: 'chr21:39,094,636',
          fracY: 0,
        },
        dx: 60,
      },
    ],
  },
  {
    mode: 'url',
    name: 'alphagenome2/ets2_enhancer_atac',
    url: sessionSpec(CONFIG, {
      views: [
        {
          assembly: 'hg38',
          // 300 bp, so the one-base dips at the SNP are bars, not a hairline:
          // at build time the Macrophage change was -14.0 at rs2836882,
          // Monocyte -11.8, and every lymphoid row within 0.5
          loc: 'chr21:39,094,486-39,094,785',
          type: 'LinearGenomeView',
          highlight: [RS2836882],
          tracks: [
            { trackId: 'ets2_ibd_credible_set', height: 60 },
            { trackId: 'ag2_ets2_atac_reference', height: 240 },
            { trackId: 'ag2_ets2_atac_change', height: 240 },
            { trackId: 'pbmc5k_scatac_monocytes_hg38', height: 100 },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    viewportHeight: 980,
    annotations: [
      {
        type: 'text',
        text: 'Protective allele closes the site',
        leader: true,
        anchor: {
          trackId: 'ag2_ets2_atac_change',
          row: 'Macrophage',
          loc: 'chr21:39,094,636',
        },
        // up into the empty NK row above, off the change rows
        dx: 80,
        dy: -45,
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
