import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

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
    url: sessionSpec(
      'https://jbrowse.org/demos/alphagenome2_singlecell/config.json',
      {
        views: [
          {
            assembly: 'hg38',
            loc: 'chr2:86,780,000-86,820,000 chr11:60,450,000-60,490,000',
            type: 'LinearGenomeView',
            // the band labels otherwise sit on the gene track's name
            trackLabels: 'offset',
            // grey bands, so the rows keep their own hues under them
            highlight: [
              {
                assemblyName: 'hg38',
                refName: 'chr2',
                start: 86_784_000,
                end: 86_792_000,
                color: 'rgba(0,0,0,0.07)',
                label: "CD8A 3' end",
              },
              {
                assemblyName: 'hg38',
                refName: 'chr11',
                start: 60_454_800,
                end: 60_456_600,
                color: 'rgba(0,0,0,0.07)',
                label: 'MS4A1 promoter',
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
      },
    ),
    readyTimeout: 120000,
    viewportHeight: 960,
  },
]
