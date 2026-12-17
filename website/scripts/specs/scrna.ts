import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const UMAP_EXAMPLE = 'https://jbrowse.org/storybook/lgv/single-cell-umap/'

// the per-cell track needs the Zarr plugin that this config declares
const CONFIG = 'test_data/scrna_pbmc5k/config.json'

const geneLane = {
  trackId: 'ncbi_refseq_hg38',
  compactness: 'compact',
  height: 60,
}

const genes = { ...geneLane, filter: ['geneLike'] }

// a dozen stacked RefSeq isoforms push the marker's label out of the lane
const oneTranscriptPerGene = {
  ...geneLane,
  transcripts: { mode: 'representative' },
  height: 80,
}

// Each gene is the highest in its pseudobulk row and near zero in the others;
// the list follows the track's row order. Each 4 kb window centres on the
// RefSeq Select 3' end, where 10x 3' chemistry piles the reads; LINC02446 has
// no Select transcript.
const MARKER_PANEL = [
  // CD4 T
  ['CD40LG', 'chrX', 136660390],
  // CD8 T
  ['LINC02446', 'chr12', 10558794],
  // NK
  ['SPON2', 'chr4', 1166931],
  // B
  ['CD22', 'chr19', 35347361],
  // CD14 Mono
  ['S100A12', 'chr1', 153373710],
  // CD16 Mono
  ['HES4', 'chr1', 998963],
  // cDC
  ['ENHO', 'chr9', 34521042],
  // pDC
  ['LRRC26', 'chr9', 137168757],
  // Platelet
  ['GNG11', 'chr7', 93928610],
] as const

// The first window reaches 6 kb left of CD40LG's 3' end, not 2 kb: the row-label
// column covers the start of the first region, and over a 4 kb window it hid
// CD40LG's peak in the CD4 T row.
const MARKER_PANEL_LOC = MARKER_PANEL.map(
  ([, refName, threePrime], i) =>
    `${refName}:${threePrime - (i === 0 ? 6000 : 2000)}-${threePrime + 2000}`,
).join(' ')

export const scrnaSpecs: ScreenshotSpec[] = [
  // The nine rows share one axis; on a linear one the monocyte column swamps
  // the rest.
  {
    mode: 'url',
    name: 'scrna/marker_panel',
    url: sessionSpec(CONFIG, {
      views: [
        {
          assembly: 'hg38',
          loc: MARKER_PANEL_LOC,
          type: 'LinearGenomeView',
          tracks: [
            oneTranscriptPerGene,
            {
              trackId: 'pbmc5k_scrna_pseudobulk_hg38',
              height: 405,
            },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    // narrower than the 1900 it was, so the gene names read at page width
    viewportWidth: 1400,
    viewportHeight: 730,
    // The diagonal's two ends: CD40LG in the top row, and GNG11 in the platelet
    // row, a 100 bp bar of 10.5 CPM in a pseudobulk of few cells, drawn in the
    // row's grey.
    annotations: [
      {
        type: 'text',
        text: 'CD4 T: CD40LG',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'pbmc5k_scrna_pseudobulk_hg38',
          row: 'CD4 T',
          loc: 'chrX:136,660,240',
        },
        dx: 150,
        dy: 0,
      },
      {
        type: 'text',
        text: 'Platelet: GNG11, few reads',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'pbmc5k_scrna_pseudobulk_hg38',
          row: 'Platelet',
          loc: 'chr7:93,928,300',
        },
        dx: -260,
        dy: -10,
      },
    ],
  },
  // The window covers LYZ's 3' end only: over the 20 kb the Zarr covers, the
  // signal is a narrow column in white. At domainMax 2 the one-ambient-UMI
  // cells of the non-monocyte blocks stay visible in their own hue.
  {
    mode: 'url',
    name: 'scrna/percell_lyz',
    url: sessionSpec(CONFIG, {
      views: [
        {
          assembly: 'hg38',
          loc: 'chr12:69,353,000-69,354,500',
          type: 'LinearGenomeView',
          tracks: [
            genes,
            {
              trackId: 'pbmc5k_scrna_pseudobulk_hg38',
              height: 330,
            },
            // The key drew a grey Score ramp beside rows painted in cell-type
            // hues; the label bars and the pooled rows above name the types.
            {
              trackId: 'pbmc5k_scrna_percell_hg38',
              type: 'LinearWiggleDisplay',
              encoding: { y: { scale: { domainMin: 0, domainMax: 2 } } },
              legend: { show: false },
              height: 620,
            },
          ],
        },
      ],
    }),
    readyTimeout: 120000,
    // the CD14 monocyte block sits low in the per-cell track, after the T, NK
    // and B blocks; the label hangs in the near-white T-cell block above it
    annotations: [
      {
        type: 'text',
        text: 'Monocytes: reads across the window',
        leader: true,
        anchor: {
          trackId: 'pbmc5k_scrna_percell_hg38',
          loc: 'chr12:69,354,150',
          fracY: 0.82,
        },
        dx: -40,
        dy: -160,
      },
    ],
    // the monocyte block is the per-cell track's last; a shorter frame cuts it
    viewportHeight: 1305,
  },
  // The examples site's page: the UMAP is the page's own canvas above the
  // embedded view, which publishes the app marker the capture waits on.
  {
    mode: 'url',
    name: 'scrna/umap_embed',
    url: UMAP_EXAMPLE,
    readyTimeout: 120000,
    viewportWidth: 1500,
    viewportHeight: 1750,
    // The example's own box, past the site's sidebar (x) and the page's title
    // and one-line description (y); a crop reports no overflow if they move.
    crop: { x: 277, y: 192, width: 1208, height: 1522 },
    // the per-cell track's grey Score key contradicts its cell-type hues
    hideSelectors: ['[data-testid="floating-legend"]'],
    liveLabel: 'Open the example',
    diffThreshold: 0.02,
  },
  // The page's notebook fence, run under JupyterLab on the build's AnnData,
  // then a click on the MS4A1 transcript, which recolors the UMAP by it.
  {
    mode: 'notebook',
    name: 'scrna/umap_notebook',
    doc: 'tutorials/scrna_pseudobulk.md',
    heading: 'Color the UMAP by a clicked gene in a notebook',
    setup: [
      'import urllib.request',
      '',
      'import scanpy as sc',
      '',
      'urllib.request.urlretrieve(',
      '    "https://jbrowse.org/demos/scrna_pbmc5k/pbmc5k_scrna.h5ad",',
      '    "pbmc5k_scrna.h5ad",',
      ')',
      'adata = sc.read_h5ad("pbmc5k_scrna.h5ad")',
    ].join('\n'),
    requirements: [
      'numpy==2.2.*',
      'numba==0.61.*',
      'scanpy==1.11.*',
      'jupyterlab==4.*',
      'ipywidgets==8.*',
      'jbrowse-anywidget @ git+https://github.com/GMOD/jbrowse-anywidget@727e0084146050bdf64f417fc616926f1526aff8',
    ],
    // the transcript's first exon block in the gene track's top row
    click: { x: 450, y: 568 },
    viewportWidth: 1400,
    viewportHeight: 2000,
    readyTimeout: 300000,
  },
]
