import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import {
  panelLetters,
  structureFigure,
  structurePill,
} from './proteinFigure.ts'
import { readSession, savedSessionUrl } from './savedSession.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// session.views indexes, which residue anchors name. The three cameras are one
// camera carried through a CA superposition of 2J1X and 9S9O onto 2XWR, so a
// replaced structure needs its camera recomputed. 2J1X and 9S9O share four
// stabilizing mutations away from the pocket.
const PANELS = [
  { id: 'protein-TP53-2xwr', view: 1, pill: 'WILD TYPE' },
  { id: 'protein-TP53-2j1x', view: 2, pill: 'Y220C' },
  { id: 'protein-TP53-9s9o', view: 3, pill: 'Y220C + REZATAPOPT' },
] as const

export const proteinTp53Y220cSpecs: ScreenshotSpec[] = [
  {
    ...structureFigure(PANELS.map(p => p.id)),
    name: 'protein/tp53_y220c',
    url: savedSessionUrl(
      UCSC_HG38_CONFIG,
      readSession('tp53_y220c.session.json'),
    ),
    viewportWidth: 1800,
    viewportHeight: 1190,
    annotations: [
      ...PANELS.map(p => structurePill(p.id, p.pill)),
      ...panelLetters(['lgv-TP53', ...PANELS.map(p => p.id)]),
      {
        type: 'legend',
        fontSize: 18,
        entries: [
          { label: 'p53 broken', color: '#c51b1b' },
          { label: 'p53 works', color: '#4f8fc6' },
        ],
        anchor: { trackId: 'tp53-sge', loc: 'chr17:7674935', fracY: 0.14 },
      },
      {
        type: 'text',
        text: 'Y220F keeps the ring: works',
        fontSize: 20,
        color: '#2f6fae',
        textColor: '#2f6fae',
        maxWidth: 600,
        leader: true,
        anchor: { trackId: 'tp53-sge', loc: 'chr17:7674872', score: -0.66 },
        dx: -40,
        dy: 34,
      },
      {
        type: 'text',
        text: 'Y220C: broken',
        fontSize: 20,
        color: '#c51b1b',
        textColor: '#c51b1b',
        maxWidth: 600,
        leader: true,
        anchor: { trackId: 'tp53-sge', loc: 'chr17:7674872', score: 0.87 },
        dx: -60,
        dy: -34,
      },
      {
        type: 'text',
        text: 'Empty pocket',
        fontSize: 24,
        maxWidth: 300,
        leader: true,
        anchor: { residue: 'A:220', view: 2, dx: 85, dy: -30 },
        dx: 40,
        dy: 170,
      },
    ],
  },
]
