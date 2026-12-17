import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { PROTEIN3D_CONFIG } from './features.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// protein3d releases older than the mapped-chain scheme fall back to the
// default chain coloring. The views stack, as the page's links open them: side
// by side, the short genome view left half its column empty.
const R248_CODON = 'chr17:7,674,219-7,674,221'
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
    // initialResidues counts in 1TUP's author numbering
    mode: 'url',
    name: 'protein/tp53_hotspot',
    url: tp53Session({
      structures: [
        { pdbId: '1TUP', initialResidues: { start: 248, end: 248 } },
      ],
      loc: 'chr17:7,674,161-7,674,280',
      height: 640,
      showAlignment: false,
    }),
    ...READY,
    viewportWidth: 1500,
    viewportHeight: 1000,
    annotations: [
      {
        type: 'text',
        text: 'R248 codon',
        fontSize: 18,
        leader: true,
        anchor: { trackId: GENES, feature: 'TP53', loc: R248_CODON },
        dx: 120,
        dy: 26,
      },
      // chain B sits on the DNA's binding site: its Arg248 guanidinium is
      // 3.7-3.9 Å from the sugars of both strands, across the minor groove
      // (~/src/protein-figure-builders/tutorials/check_contacts.py)
      {
        type: 'text',
        text: "Arg248 in the DNA's minor groove",
        fontSize: 20,
        leader: true,
        anchor: { residue: 'B:248' },
        dx: -320,
        dy: 90,
      },
    ],
  },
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
  {
    // CA RMSF over the 20 models: helices at most 1.4 Å, linker 27-38 3.4-7.8 Å
    mode: 'url',
    name: 'protein/tp53_nmr_ensemble',
    url: tp53Session({
      structures: [
        {
          pdbId: '2L14',
          initialTranscriptResidues: [
            { start: 18, end: 26 },
            { start: 46, end: 54 },
          ],
        },
      ],
      loc: 'chr17:7,676,140-7,676,640',
      height: 640,
      showAlignment: false,
    }),
    ...READY,
    readyTimeout: 240000,
    viewportWidth: 1500,
    viewportHeight: 1000,
    clicksChange: "reset the structure's camera to fit the whole ensemble",
    // Reset Zoom fits nothing until the seed's camera focus stops moving
    actions: [
      { type: 'delay', ms: 8000 },
      { type: 'click', selector: 'button[title="Reset Zoom"]' },
      PARK_CURSOR,
      { type: 'delay', ms: 5000 },
    ],
    // 2L14's HELIX records: B 18-26 and B 46-54
    annotations: [
      {
        type: 'text',
        text: 'Helix 18-26',
        fontSize: 20,
        leader: true,
        anchor: { residue: 'B:22' },
        dx: -240,
        dy: -60,
      },
      {
        type: 'text',
        text: 'Helix 46-54',
        fontSize: 20,
        leader: true,
        anchor: { residue: 'B:50' },
        dx: 240,
        dy: 80,
      },
    ],
  },
]
