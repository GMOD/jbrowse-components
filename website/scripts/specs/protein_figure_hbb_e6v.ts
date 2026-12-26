import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import {
  panelLetters,
  structureFigure,
  structurePill,
} from './proteinFigure.ts'
import { readSession, savedSessionUrl } from './savedSession.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// session.views indexes, which residue anchors name. The 2HHB camera is the
// 2HBS one carried through a CA superposition of 2HHB onto 2HBS's second
// tetramer, chain B onto H, so Glu6 of 2HHB chain B sits where Val6 of 2HBS
// chain H does and the space beside it is where 2HBS puts the next tetramer's
// pocket.
const PANELS = [
  { id: 'protein-HBB-2hhb', view: 1, pill: 'WILD TYPE' },
  { id: 'protein-HBB-2hbs', view: 2, pill: 'SICKLE' },
] as const

export const proteinHbbE6vSpecs: ScreenshotSpec[] = [
  {
    ...structureFigure(PANELS.map(p => p.id)),
    name: 'protein/hbb_e6v',
    url: savedSessionUrl(UCSC_HG38_CONFIG, readSession('hbb_e6v.session.json')),
    viewportWidth: 1800,
    viewportHeight: 1150,
    annotations: [
      ...PANELS.map(p => structurePill(p.id, p.pill)),
      ...panelLetters(['lgv-HBB', ...PANELS.map(p => p.id)]),
      {
        type: 'text',
        text: 'Glu6: no partner',
        fontSize: 24,
        maxWidth: 320,
        leader: true,
        anchor: { residue: 'B:6', view: PANELS[0].view },
        dx: 120,
        dy: 160,
      },
      {
        type: 'text',
        text: "Next molecule's pocket",
        fontSize: 24,
        maxWidth: 320,
        leader: true,
        anchor: { residue: 'B:85', view: PANELS[1].view },
        dx: 70,
        dy: 200,
      },
    ],
  },
]
