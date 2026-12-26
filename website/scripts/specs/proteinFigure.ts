import { PARK_CURSOR } from '../screenshot-spec-types.ts'

import type { SessionUrlSpec } from '../screenshot-spec-types.ts'

export const viewPane = (id: string) => `[data-testid="view-container-${id}"]`

export const molstarPane = (id: string) =>
  `${viewPane(id)} [data-testid="protein-view-molstar"]`

// Everything a figure of finished structures waits for and hides: `ids` are
// its ProteinViews, each of which must have painted. The header's alignment
// quality reads only beside the alignment panel, which most figures close.
export function structureFigure(
  ids: string[],
  { msa = false, alignmentPanel = false } = {},
) {
  return {
    mode: 'url',
    readySelector: `body${msa ? ':has([data-testid="msa_canvas"])' : ''}${ids
      .map(id => `:has(${viewPane(id)} [data-testid="protein-view-ready"])`)
      .join('')}`,
    readyTimeout: 300000,
    hideSelectors: [
      '.msp-viewport-controls',
      '.msp-viewport-top-left-controls',
      '.msp-background-tasks',
      '.msp-highlight-info',
      ...(alignmentPanel ? [] : ['[data-testid="header-alignment-quality"]']),
    ],
    actions: [
      { type: 'waitForAppSettled' },
      PARK_CURSOR,
      { type: 'delay', ms: 800 },
    ],
  } satisfies Partial<SessionUrlSpec>
}

export function structurePill(
  id: string,
  text: string,
  { fontSize = 30, maxWidth = 700, dx = 14, dy = 46 } = {},
) {
  return {
    type: 'text' as const,
    text,
    fontSize,
    maxWidth,
    anchor: {
      selector: molstarPane(id),
      alignX: 'left' as const,
      alignY: 'top' as const,
    },
    dx,
    dy,
  }
}

// A, B, C... at the top left of each view, in order
export function panelLetters(ids: string[]) {
  return ids.map((id, i) => ({
    type: 'circle' as const,
    text: 'ABCDEFGH'[i]!,
    radius: 16,
    anchor: {
      selector: viewPane(id),
      alignX: 'left' as const,
      alignY: 'top' as const,
    },
    dx: 18,
    dy: 16,
  }))
}
