import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { PROTEIN3D_CONFIG } from './features.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The views stack, as the page's links open them: side by side, the short
// genome view left half its column empty.
const GENES = 'hg38-ncbiRefSeq'

function tp53Session({
  structures,
  loc,
  height,
  showAlignment,
}: {
  structures: object[]
  loc: string
  height: number
  showAlignment: boolean
}) {
  return sessionSpec(PROTEIN3D_CONFIG, {
    views: [
      {
        type: 'ProteinView',
        structures,
        transcriptId: 'NM_000546.6',
        height,
        sideBySide: false,
        zoomToBaseLevel: false,
        showProteinTracks: false,
        showAlignment,
        encoding: { color: { field: 'mappedChain' } },
        connectedView: {
          assembly: 'hg38',
          loc,
          tracks: [
            {
              trackId: GENES,
              transcripts: { mode: 'representative' },
              height: 50,
            },
          ],
        },
      },
    ],
  })
}

const READY = {
  readySelector: '[data-testid="protein-view-ready"]',
  readyTimeout: 120000,
  // molstar's background-task toast outlives the ready signal
  hideSelectors: ['.msp-background-tasks'],
}

const CHAIN_B_OPTION = '[role="listbox"] li[role="option"]:nth-child(2)'

export const proteinStructuresSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'protein/tp53_mapped_chain',
    url: tp53Session({
      structures: [{ pdbId: '1YCR' }],
      loc: 'chr17:7,668,000-7,688,000',
      height: 600,
      showAlignment: true,
    }),
    ...READY,
    viewportWidth: 1500,
    viewportHeight: 1000,
    clicksOpen: "a structure's chain list",
    actions: [
      {
        type: 'click',
        selector:
          '[data-testid="structure-row"][data-label="1YCR"] [data-testid="protein-mapped-chain"] [role="combobox"]',
      },
      { type: 'waitForText', text: 'Chain A (109 aa)' },
    ],
    tooltip: 'hide',
    annotations: [
      { type: 'box', pad: 2, anchor: { selector: CHAIN_B_OPTION } },
      {
        type: 'text',
        text: 'The p53 peptide, the chain the transcript encodes',
        fontSize: 18,
        maxWidth: 600,
        leader: true,
        anchor: { selector: CHAIN_B_OPTION, alignX: 'left' },
        dx: -40,
        dy: 40,
      },
    ],
  },
]
