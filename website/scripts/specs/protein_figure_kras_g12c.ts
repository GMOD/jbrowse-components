import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import {
  panelLetters,
  structureFigure,
  structurePill,
} from './proteinFigure.ts'
import { readSession, savedSessionUrl } from './savedSession.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The three cameras are one camera carried through a CA superposition of 4LDJ
// and 6OIM onto 4OBE, switch I and II left out since they move; a replaced
// structure needs its camera recomputed.
const PANELS = [
  { id: 'protein-KRAS-4obe', pill: 'WILD TYPE' },
  { id: 'protein-KRAS-4ldj', pill: 'G12C' },
  { id: 'protein-KRAS-6oim', pill: 'G12C + SOTORASIB' },
] as const

export const proteinKrasG12cSpecs: ScreenshotSpec[] = [
  {
    ...structureFigure(PANELS.map(p => p.id)),
    name: 'protein/kras_g12c',
    url: savedSessionUrl(
      UCSC_HG38_CONFIG,
      readSession('kras_g12c.session.json'),
    ),
    viewportWidth: 1800,
    viewportHeight: 1150,
    annotations: [
      ...PANELS.map(p => structurePill(p.id, p.pill)),
      ...panelLetters(['lgv-KRAS', ...PANELS.map(p => p.id)]),
      {
        type: 'text',
        text: 'Switch II',
        fontSize: 24,
        maxWidth: 300,
        leader: true,
        anchor: { residue: 'A:62', view: 1 },
        dx: 140,
        dy: 60,
      },
      {
        type: 'text',
        text: 'Pocket closed',
        fontSize: 24,
        maxWidth: 300,
        leader: true,
        anchor: { residue: 'A:72', view: 2 },
        dx: 60,
        dy: 200,
      },
      {
        type: 'text',
        text: 'Bonded to Cys12',
        fontSize: 24,
        maxWidth: 300,
        leader: true,
        anchor: { residue: 'A:12', view: 3 },
        dx: -200,
        dy: 120,
      },
    ],
  },
]
