import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const PAINTING = 'bxd_chromosome_painting_mm10'

// Near-black rather than the default red: a red leader over the painting's red
// D blocks shows only as its white halo. The gene callout matches so the figure
// keeps one callout style.
const CALLOUT_COLOR = '#222'

// The density gate counts bytes before the gene filter applies, so the
// filtered gene lane still needs `forceLoad`
const locusPanel = (
  chrom: string,
  gene: string,
  locus: string,
  callout: string,
): ScreenshotSpec => ({
  mode: 'url',
  name: `qtl/bxd_${gene.toLowerCase()}_locus`,
  url: lgvSession('test_data/config_bxd.json', {
    assembly: 'mm10',
    loc: chrom,
    tracks: [
      {
        trackId: 'mm10_ncbi_refseq',
        filter: [{ field: 'name', equal: gene }, 'geneLike'],
        forceLoad: true,
        height: 50,
      },
      {
        trackId: 'bxd_gwas_coatcolor_mm10',
        height: 160,
      },
      {
        trackId: PAINTING,
        height: 520,
        forceLoad: true,
        // The caption names B blue and D red and the sections name their
        // groups; the floating key sat over the painting's right end.
        legend: { show: false },
      },
    ],
  }),
  readySelector: displayPainted('mark-display'),
  readyTimeout: 90000,
  viewportHeight: 1020,
  annotations: [
    {
      type: 'text',
      anchor: { text: gene, alignX: 'right', dx: 12 },
      maxWidth: 360,
      fontSize: 15,
      color: CALLOUT_COLOR,
      text: callout,
    },
  ],
})

export const qtlSpecs: ScreenshotSpec[] = [
  locusPanel('chr4', 'Tyrp1', 'chr4:82,500,000', 'Tyrp1, the brown locus'),
  locusPanel('chr9', 'Myo5a', 'chr9:75,100,000', 'Myo5a, the dilute locus'),
]
