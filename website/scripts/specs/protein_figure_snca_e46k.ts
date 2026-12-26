import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import {
  panelLetters,
  structureFigure,
  structurePill,
} from './proteinFigure.ts'
import { readSession, savedSessionUrl } from './savedSession.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const WT = 'protein-SNCA-6cu7'
const MUT = 'protein-SNCA-6ufr'
const PILL = { fontSize: 34, dx: 16, dy: 52 }

export const proteinSncaE46kSpecs: ScreenshotSpec[] = [
  {
    ...structureFigure([WT, MUT]),
    name: 'protein/snca_e46k',
    url: savedSessionUrl(
      UCSC_HG38_CONFIG,
      readSession('snca_e46k.session.json'),
    ),
    viewportWidth: 1600,
    viewportHeight: 1200,
    annotations: [
      structurePill(WT, 'WILD TYPE', PILL),
      structurePill(MUT, 'MUTANT: E46K', PILL),
      ...panelLetters(['lgv-SNCA', WT, MUT]),
      {
        type: 'text',
        text: 'Glu46 touches Lys80',
        fontSize: 24,
        maxWidth: 400,
        leader: true,
        anchor: { residue: 'E:46', view: 1 },
        dx: -60,
        dy: -170,
      },
      // 6UFR chain A, NZ to NZ: 35.7 A (computed from the deposited
      // coordinates). No measurement line: Mol* draws it dashed.
      {
        type: 'text',
        text: 'Lys46 now 36 Å from Lys80',
        fontSize: 24,
        maxWidth: 400,
        leader: true,
        anchor: { residue: 'A:46', view: 2 },
        // below the strand under Lys46, clear of its residue label
        dx: 100,
        dy: 110,
      },
      {
        type: 'text',
        text: '5.8 kb not shown',
        fontSize: 16,
        maxWidth: 600,
        color: '#777777',
        anchor: { trackId: 'snca-residues', loc: 'chr4:89828159', fracY: 0.45 },
        dx: -68,
        dy: 0,
      },
    ],
  },
]
