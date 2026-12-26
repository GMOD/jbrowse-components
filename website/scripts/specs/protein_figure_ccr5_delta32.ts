import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import { molstarPane, panelLetters, structureFigure } from './proteinFigure.ts'
import { readSession, savedSessionUrl } from './savedSession.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The reads are slices of the 1000 Genomes 30x CRAMs, cut by
// scripts/build_1000g_tutorial_slices.sh:
// HG00137 is Δ32/Δ32, HG00101 Δ32/+ and HG00096 +/+ in the 2022 phased panel.
// The read tracks are tall and sorted on a base inside the deletion, since a
// short unsorted track packs the reads carrying it out of sight. The two
// structure panels share one angle: B is turned so the kept and lost halves
// sit side by side (in this crystal 182 residues are kept and 129 lost), and
// C draws only what the frameshift spares, through Protein3d 1.26.0's
// structure filter. C leaves gp120 out: Δ32 protein misfolds and never reaches
// the cell surface, so a gp120 docked on the fragment would read as HIV still
// binding. Δ32 keeps residues 1-184, so the session colors 185 on; gp120
// (chain G) in B is a cartoon mark of its own color.
const PANELS = ['protein-CCR5-6meo', 'protein-CCR5-v3'] as const

export const proteinCcr5Delta32Specs: ScreenshotSpec[] = [
  {
    ...structureFigure([...PANELS]),
    name: 'protein/ccr5_delta32',
    url: savedSessionUrl(
      UCSC_HG38_CONFIG,
      readSession('ccr5_delta32.session.json'),
    ),
    viewportWidth: 1800,
    viewportHeight: 1928,
    annotations: [
      ...panelLetters(['lgv-CCR5', ...PANELS]),
      {
        type: 'legend',
        fontSize: 20,
        entries: [
          { label: 'Lost in Δ32', color: '#d1007a' },
          { label: 'Kept in Δ32', color: '#b9c2cf' },
          { label: 'HIV gp120', color: '#2e9e6b' },
        ],
        anchor: {
          selector: molstarPane(PANELS[0]),
          alignX: 'left',
          alignY: 'top',
        },
        dx: 110,
        dy: 70,
      },
      {
        type: 'text',
        text: 'Every read carries the deletion',
        fontSize: 24,
        maxWidth: 420,
        leader: true,
        anchor: { trackId: 'ccr5-HG00137', loc: 'chr3:46373468', fracY: 0.86 },
        dx: 260,
        dy: 40,
      },
      {
        type: 'text',
        text: 'Early stop',
        fontSize: 26,
        maxWidth: 400,
        leader: true,
        anchor: { trackId: 'ccr5-frameshift', feature: 'STOP' },
        // from the right, off K215's label
        dx: 30,
        dy: -120,
      },
      {
        type: 'text',
        text: 'Lost: helices 5-7 and the tail',
        fontSize: 24,
        maxWidth: 200,
        leader: true,
        // helix 5's middle, in front at this camera; helix 6 is behind a kept one
        anchor: { residue: 'B:212', view: 1 },
        dx: 110,
        dy: 20,
      },
      {
        type: 'text',
        text: 'This stub never reaches the cell surface',
        fontSize: 26,
        maxWidth: 300,
        leader: true,
        // a kept helix, since the magenta residue is the deletion's edge
        anchor: { residue: 'B:150', view: 2 },
        dx: 110,
        dy: 60,
      },
    ],
  },
]
