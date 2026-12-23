import { lgvSession } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// tutorials/new_genome.md: Cardamine amara haplotype 1, built by
// scripts/build_new_genome.sh
const CONFIG = 'https://jbrowse.org/demos/new_genome/config.json'

export const newGenomeSpecs: ScreenshotSpec[] = [
  {
    // ACYSMY_006539, one published model over NdhO and ARR15. HISAT2 aligned
    // reads across nine of its ten introns, 141 to 548 each, and none across
    // chr2:24,231,034-24,231,825, whose middle 198 bp have no coverage.
    mode: 'url',
    name: 'new_genome/merged_gene',
    url: lgvSession(CONFIG, {
      assembly: 'cardamine_amara',
      loc: 'chr2:24,229,500-24,233,400',
      tracks: [
        { trackId: 'genes', height: 90 },
        { trackId: 'liftoff', height: 90 },
        { trackId: 'rnaseq', height: 290 },
      ],
    }),
    readyText: 'ARR15',
    readyTimeout: 60000,
    viewportWidth: 1200,
    viewportHeight: 720,
    annotations: [
      {
        type: 'text',
        text: 'No read crosses this gap',
        fontSize: 18,
        anchor: {
          trackId: 'rnaseq',
          loc: 'chr2:24,231,020',
          fracY: 0.2,
        },
      },
    ],
  },
  {
    // The 295 bp centromeric satellite's only arrays on chr2 are at
    // 12.5-13.75 Mb (minimap2 of the unit against the genome; Sandean et al.
    // 2026 call it 290 bp).
    mode: 'url',
    name: 'new_genome/density',
    url: lgvSession(CONFIG, {
      assembly: 'cardamine_amara',
      loc: 'chr2',
      tracks: ['genes_density', 'ltr_density'],
    }),
    readyText: 'Genes per 100 kb',
    readyTimeout: 60000,
    viewportWidth: 1200,
    viewportHeight: 460,
    annotations: [
      {
        type: 'text',
        text: 'Centromere',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'genes_density',
          loc: 'chr2:13,100,000',
          fracY: 0.9,
        },
        dx: 0,
        dy: -60,
      },
    ],
  },
]
