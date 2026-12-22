// Figures for the mouse, dog, Arabidopsis and fly pangenome tutorials: one
// assembly per row, aligned row to row, with the genes found in each sequence.
import { displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The configs' repo copies are in demos/gene_rows, which
// scripts/build_species_gene_rows.sh writes. Point GENE_ROWS_BASE at a local
// `npx serve --cors` of it to render before the upload.
const BASE = process.env.GENE_ROWS_BASE ?? 'https://jbrowse.org/demos/gene_rows'

// Each track's config holds its rows, labels, colors and height. `loc` starts
// where the reference's row does and is as wide as the longest row, as the
// build script prints it.
const STACKS = [
  {
    species: 'mouse',
    assembly: 'mm39',
    locus: 'nnt',
    loc: 'chr13:119,462,000-119,572,512',
    viewportHeight: 580,
  },
  {
    species: 'mouse',
    assembly: 'mm39',
    locus: 'myo5a',
    loc: 'chr9:75,078,000-75,126,773',
    viewportHeight: 580,
  },
  {
    species: 'dog',
    assembly: 'canFam4',
    locus: 'amy2b',
    loc: 'chr6:47,361,678-47,478,786',
    // the row labels end before the first gene at this width, not at 1000
    viewportWidth: 1300,
    viewportHeight: 800,
  },
  {
    species: 'dog',
    assembly: 'canFam4',
    locus: 'fgf4_18',
    loc: 'chr18:20,719,000-20,731,878',
    viewportHeight: 490,
  },
  {
    species: 'arabidopsis',
    assembly: 'TAIR10',
    locus: 'rps5',
    loc: 'Chr1:4,136,000-4,160,672',
    viewportHeight: 670,
  },
  {
    species: 'fly',
    assembly: 'dm6',
    locus: 'cyp28d1',
    loc: 'chr2L:5,197,000-5,260,005',
    viewportHeight: 760,
  },
]

export const geneRowSpecs: ScreenshotSpec[] = STACKS.map(
  ({
    species,
    assembly,
    locus,
    loc,
    viewportWidth = 1000,
    viewportHeight,
  }): ScreenshotSpec => ({
    mode: 'url',
    name: `pangenome/${species}_rows_${locus}`,
    url: sessionSpec(`${BASE}/${species}/config.json`, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly,
          loc,
          trackLabels: 'hidden',
          tracks: [`${locus}_rows`],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    viewportWidth,
    viewportHeight,
    tooltip: 'hide',
  }),
)
