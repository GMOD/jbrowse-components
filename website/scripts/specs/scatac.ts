import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

const PBMC5K = 'pbmc5k_scatac_pseudobulk_hg38'
const MEASURED = 'pbmc_multiome_scatac_measured'
const PREDICTED = 'pbmc_multiome_scatac_predicted'

const DEMO_DIR = 'https://jbrowse.org/demos/alphagenome2_singlecell'
const DEMO = `${DEMO_DIR}/config.json`
// The CD4 T and CD8 T colors of LINEAGE in scripts/pbmc_marker_labels.py
const CD4_T = '#1f77b4'
const CD8_T = '#279e68'

const atacCallout = (
  trackId: string,
  row: string,
  loc: string,
  text: string,
  dx: number,
  dy: number,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId, row, loc },
  dx,
  dy,
})

export const scatacSpecs: ScreenshotSpec[] = [
  // The hosted output of scripts/build_scatac_pseudobulk.sh. The figure needs
  // both loci: the tutorial's check is that the peak moves to the rows the
  // labels predict. NK carries CD8A too, as a CD8A-expressing lineage.
  {
    mode: 'url',
    name: 'scatac/pbmc5k_marker_swap',
    url: sessionSpec('test_data/config_demo.json', {
      views: [
        {
          assembly: 'hg38',
          // equal 40 kb windows keep peak heights comparable across columns
          loc: 'chr2:86,780,000-86,820,000 chr11:60,450,000-60,490,000',
          type: 'LinearGenomeView',
          tracks: [
            {
              trackId: 'ncbi_refseq_109_hg38_latest',
              compactness: 'compact',
              filter: ['geneLike'],
              height: 80,
            },
            {
              trackId: 'pbmc5k_scatac_pseudobulk_hg38',
              height: 300,
            },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    // the app sizes to its content, so a taller viewport only adds slack
    viewportHeight: 680,
    // CD8A's 3' end (86,786 kb, left: it is minus-strand), its promoter peak
    // (86,808 kb) and the MS4A1 promoter (60,455.7 kb); each label sits over
    // rows that are flat there
    annotations: [
      atacCallout(
        PBMC5K,
        'MAIT',
        'chr2:86,786,000',
        "CD8A's 3' end: CD8, MAIT, NK",
        120,
        95,
      ),
      atacCallout(
        PBMC5K,
        'CD4 Naive',
        'chr2:86,808,400',
        'promoter: most rows',
        190,
        0,
      ),
      atacCallout(
        PBMC5K,
        'Naive B',
        'chr11:60,455,750',
        'MS4A1: B rows only',
        210,
        -60,
      ),
    ],
  },
  // The same two loci in one 10x Multiome experiment: the measured ATAC of each
  // RNA label above AlphaGenome 2's scATAC conditioned on that label's own RNA
  // counts, from scripts/build_alphagenome2_singlecell.sh. At CD8A the predicted
  // CD8 T row has the intronic peaks toward CD8A's 3' end (it is minus-strand)
  // that the measured row has; at MS4A1 the predicted CD8 T and NK rows open the
  // promoter, which only the measured B row does.
  {
    mode: 'url',
    name: 'scatac/pbmc_multiome_predicted_vs_measured',
    url: sessionSpec(DEMO, {
      views: [
        {
          assembly: 'hg38',
          loc: 'chr2:86,780,000-86,820,000 chr11:60,450,000-60,490,000',
          type: 'LinearGenomeView',
          // Grey bands, so the rows keep their own hues under them, and no
          // labels: a band's label chip sits on the gene track's name. The
          // caption names the two bands.
          highlight: [
            {
              assemblyName: 'hg38',
              refName: 'chr2',
              start: 86_784_000,
              end: 86_792_000,
              color: 'rgba(0,0,0,0.13)',
            },
            {
              assemblyName: 'hg38',
              refName: 'chr11',
              start: 60_454_800,
              end: 60_456_600,
              color: 'rgba(0,0,0,0.13)',
            },
          ],
          tracks: [
            {
              trackId: 'hg38-ncbiRefSeqCurated',
              compactness: 'compact',
              height: 70,
            },
            { trackId: 'pbmc_multiome_scatac_measured', height: 300 },
            { trackId: 'pbmc_multiome_scatac_predicted', height: 300 },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    viewportHeight: 960,
    annotations: [
      atacCallout(
        MEASURED,
        'CD8 T',
        'chr2:86,786,000',
        'CD8 T and NK, both tracks',
        // under the two rows, left of CD8A's promoter peaks at 86.808 Mb
        85,
        150,
      ),
      atacCallout(
        MEASURED,
        'B',
        'chr11:60,455,700',
        'measured: only B opens it',
        200,
        -50,
      ),
      atacCallout(
        PREDICTED,
        'CD8 T',
        'chr11:60,455,700',
        'predicted: T, NK and pDC too',
        200,
        0,
      ),
    ],
  },
  // The fragments behind the measured rows above, a row per cell, banded by RNA
  // label, then the T cell clusters in the colors a CD4 T panel with IL7R, TCF7
  // and CCR7 gives them: it takes cluster 10, naive CD8 T cells, for CD4 T.
  // Cells with a fragment in chr2:86,785,500-86,792,000: 211 of cluster 10's
  // 327, 106 of 4's 179, 24 of 5's 377, 40 of 6's 455. The second copy is a
  // session track, since a track shows once in a view.
  {
    mode: 'url',
    name: 'scatac/pbmc_multiome_fragments',
    url: sessionSpec(DEMO, {
      sessionTracks: [
        {
          type: 'FeatureTrack',
          trackId: 'pbmc_multiome_fragments_by_cluster',
          name: 'T cell clusters, colored by a CD4 T panel with IL7R, TCF7 and CCR7',
          assemblyNames: ['hg38'],
          adapter: {
            type: 'BedTabixAdapter',
            uri: `${DEMO_DIR}/pbmc_multiome/fragments.bed.gz`,
            samplesTsvLocation: { uri: `${DEMO_DIR}/pbmc_multiome/cells.tsv` },
          },
          displays: [
            {
              type: 'LinearMultiRowFeatureDisplay',
              displayId: 'pbmc_multiome_fragments_by_cluster-display',
              height: 400,
              facet: { field: 'cluster', sort: ['5', '6', '10', '4'] },
              // the key lists the filtered-out clusters too
              legend: { show: false },
              rows: {
                field: 'barcode',
                filter: [{ field: 'cluster', oneOf: ['5', '6', '10', '4'] }],
                color: {
                  field: 'cluster',
                  scale: {
                    domain: ['5', '6', '10', '4'],
                    range: [CD4_T, CD4_T, CD4_T, CD8_T],
                  },
                },
                axis: { labels: false },
              },
            },
          ],
        },
      ],
      views: [
        {
          assembly: 'hg38',
          loc: 'chr2:86,780,000-86,820,000',
          type: 'LinearGenomeView',
          tracks: [
            {
              trackId: 'hg38-ncbiRefSeqCurated',
              compactness: 'compact',
              height: 70,
            },
            { trackId: MEASURED, height: 200 },
            { trackId: 'pbmc_multiome_fragments', height: 300 },
            { trackId: 'pbmc_multiome_fragments_by_cluster', height: 300 },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    viewportHeight: 1240,
  },
]
