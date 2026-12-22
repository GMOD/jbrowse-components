// Figures for the pangenome_hprc tutorial: one haplotype per row at five loci,
// and the CFHR3-CFHR1 deletion across the panel.
import { displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The config's repo copy is demos/hprc_haplotypes, which
// scripts/build_hprc_haplotypes.sh writes. Point HPRC_HAPLOTYPES_BASE at a local
// `npx serve --cors` of it to render before the upload.
const BASE =
  process.env.HPRC_HAPLOTYPES_BASE ??
  'https://jbrowse.org/demos/hprc_haplotypes'
const CONFIG = `${BASE}/config.json`

// Each track's config holds its rows, labels, colors and height. `loc` starts
// where GRCh38's row does and is as wide as the longest row, as the build
// script prints it.
const STACKS = [
  { locus: 'hba', loc: 'chr16:165,472-185,496', viewportHeight: 580 },
  { locus: 'cfhr', loc: 'chr1:196,735,504-197,144,066', viewportHeight: 660 },
  { locus: 'gstt', loc: 'chr22:23,973,439-24,105,552', viewportHeight: 490 },
  { locus: 'flna', loc: 'chrX:154,321,350-154,405,883', viewportHeight: 580 },
  { locus: 'amy', loc: 'chr1:103,564,353-103,985,775', viewportHeight: 660 },
]

export const hprcHaplotypeSpecs: ScreenshotSpec[] = [
  ...STACKS.map(({ locus, loc, viewportHeight }): ScreenshotSpec => ({
    mode: 'url',
    name: `pangenome/hprc_rows_${locus}`,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc,
          trackLabels: 'hidden',
          tracks: [`${locus}_rows`],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight,
    tooltip: 'hide',
  })),
  {
    mode: 'url',
    name: 'pangenome/hprc_cfhr_carriers',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr1:196,735,000-196,960,000',
          tracks: [
            { trackId: 'genes_hg38', height: 50 },
            {
              trackId: 'cfhr_deletions',
              // a pixel or more per haplotype
              height: 580,
              // the caption names both bars
              legend: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('variant-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 884,
    tooltip: 'hide',
  },
]
