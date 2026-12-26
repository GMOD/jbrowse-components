import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import { panelLetters, structureFigure } from './proteinFigure.ts'
import { readSession, savedSessionUrl } from './savedSession.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The state the MET exon 14 tutorial's clicks reach from the Protein Browser's
// gene=MET&structure=3bux link: CCLE reads from demos/metex14 (NCI-H596, no
// reference reads at c.3028+1, and EBC-1 for comparison), exon 14 highlighted,
// a copy of the view at the splice donor sorted on its base, and 3BUX as its
// assembly 5, CBL's TKB domain holding MET's pY1003 peptide.
const PROTEIN = 'protein-MET-3bux'

export const proteinMetEx14Specs: ScreenshotSpec[] = [
  {
    ...structureFigure([PROTEIN], { alignmentPanel: true }),
    name: 'protein/met_ex14',
    url: savedSessionUrl(
      UCSC_HG38_CONFIG,
      readSession('met_ex14.session.json'),
    ),
    viewportWidth: 1600,
    viewportHeight: 1125,
    annotations: [
      ...panelLetters(['lgv-MET', 'lgv-MET-donor', PROTEIN]),
      {
        type: 'text',
        text: 'Exon 14 skipped',
        fontSize: 22,
        leader: true,
        anchor: {
          trackId: 'NCI-H596_RNA',
          loc: 'chr7:116771920',
          view: 0,
          fracY: 0.5,
        },
        dx: 150,
        dy: 30,
      },
      {
        type: 'text',
        text: 'G>T in every read',
        fontSize: 22,
        leader: true,
        anchor: {
          trackId: 'NCI-H596_DNA',
          loc: 'chr7:116771990',
          view: 1,
          fracY: 0.3,
        },
        dx: 170,
        dy: 0,
      },
      {
        type: 'text',
        text: 'pY1003',
        fontSize: 22,
        leader: true,
        anchor: { residue: 'A:1003', view: 2 },
        dx: 130,
        dy: 170,
      },
    ],
  },
]
