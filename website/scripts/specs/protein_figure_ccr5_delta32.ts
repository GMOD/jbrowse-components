import { deflateSync } from 'node:zlib'

import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import { PARK_CURSOR } from '../screenshot-spec-types.ts'
import { readSession } from './protein_variants.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

function ccr5Session() {
  const session = readSession('ccr5_delta32.session.json')
  return `?config=${UCSC_HG38_CONFIG}&session=encoded-${deflateSync(
    JSON.stringify(session),
  ).toString('base64url')}`
}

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

const molstar = (id: string) =>
  `[data-testid="view-container-${id}"] [data-testid="protein-view-molstar"]`

export const proteinCcr5Delta32Specs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'protein/ccr5_delta32',
    url: ccr5Session(),
    readySelector: `body${PANELS.map(
      id =>
        `:has([data-testid="view-container-${id}"] [data-testid="protein-view-ready"])`,
    ).join('')}`,
    readyTimeout: 300000,
    hideSelectors: [
      '.msp-viewport-controls',
      '.msp-viewport-top-left-controls',
      '.msp-background-tasks',
      '.msp-highlight-info',
      '[data-testid="header-alignment-quality"]',
    ],
    tooltip: 'hide',
    viewportWidth: 1800,
    viewportHeight: 1928,
    actions: [
      { type: 'waitForAppSettled' },
      PARK_CURSOR,
      { type: 'delay', ms: 800 },
    ],
    annotations: [
      ...(
        [
          ['A', 'lgv-CCR5'],
          ['B', PANELS[0]],
          ['C', PANELS[1]],
        ] as const
      ).map(([text, id]) => ({
        type: 'circle' as const,
        text,
        radius: 16,
        anchor: {
          selector: `[data-testid="view-container-${id}"]`,
          alignX: 'left' as const,
          alignY: 'top' as const,
        },
        dx: 18,
        dy: 16,
      })),
      {
        type: 'legend',
        fontSize: 20,
        entries: [
          { label: 'Lost in Δ32', color: '#d1007a' },
          { label: 'Kept in Δ32', color: '#b9c2cf' },
          { label: 'HIV gp120', color: '#2e9e6b' },
        ],
        anchor: {
          selector: molstar(PANELS[0]),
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
