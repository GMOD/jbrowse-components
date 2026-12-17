import { lgvSession } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// built by demos/gene_density/README.md
const CONFIG = 'https://jbrowse.org/demos/gene_density/config.json'

export const geneDensitySpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'gene_density_chr1',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr1',
      tracks: [
        'hg38_genes_density',
        'hg38_Alu_density',
        'hg38_L1_density',
        'hg38_Simple_repeat_density',
      ],
    }),
    readyText: 'RefSeq genes per kb',
    readyTimeout: 60000,
    // From about 123 to 143 Mb, the centromere and the 1q12 heterochromatin
    // block, no track has a feature. hg38 models the centromere's sequence, so
    // the label names what is absent.
    annotations: [
      {
        type: 'text',
        text: 'Genes and Alu peak together',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg38_Alu_density',
          loc: 'chr1:150,700,000',
          fracY: 0.25,
        },
        dx: 60,
        dy: -130,
      },
      // below the view, in the frame's empty foot, pointing up into the gap
      {
        type: 'text',
        text: 'Centromere and 1q12: no genes, Alu or L1',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: 'hg38_Simple_repeat_density',
          loc: 'chr1:133,000,000',
          fracY: 0.8,
        },
        dx: 0,
        dy: 70,
      },
    ],
  },
  // the gene track's fetch fits a 10 Mb window
  {
    mode: 'url',
    name: 'gene_density_1q21',
    url: lgvSession(CONFIG, {
      assembly: 'hg38',
      loc: 'chr1:150,000,000-160,000,000',
      // a grey band, since a tinted one turns the blue bars another colour
      highlight: [
        {
          assemblyName: 'hg38',
          refName: 'chr1',
          start: 153_500_000,
          end: 156_500_000,
          color: 'rgba(0,0,0,0.07)',
          label: 'Gene- and Alu-dense',
        },
      ],
      tracks: ['hg38_genes', 'hg38_Alu_density', 'hg38_L1_density'],
    }),
    readyText: 'RefSeq curated genes',
    readyTimeout: 60000,
    viewportHeight: 620,
  },
]
