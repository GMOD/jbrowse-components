import { displayPainted } from '@jbrowse/browser-test-utils'

import { lgvSession, sessionSpec } from '../screenshot-spec-helpers.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// tutorials/prokka_genbank.md: Prokka's GenBank file for the Sakai assembly,
// read as both the assembly and the `sakai_prokka` track
const CONFIG = 'test_data/prokka_sakai/config.json'

export const prokkaGenbankSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'prokka_genbank/stx_protein',
    url: lgvSession(CONFIG, {
      assembly: 'sakai',
      loc: 'NC_002695.2:1,266,700-1,268,700',
      tracks: [{ trackId: 'sakai_prokka', height: 110 }],
    }),
    readyText: 'stxB_1',
    readyTimeout: 90000,
    viewportHeight: 770,
    actions: [
      { type: 'click', anchor: { trackId: 'sakai_prokka', feature: 'stxA_1' } },
      { type: 'click', text: 'Show feature sequence' },
      { type: 'click', selector: '[aria-label="Sequence type"]' },
      { type: 'click', text: 'Protein' },
    ],
    // Both are the same 319 residues (Biopython on sakai.gbk.gz: the
    // /translation equals the CDS's bases translated with table 11).
    annotations: [
      {
        type: 'text',
        text: "Prokka's /translation",
        fontSize: 18,
        leader: true,
        anchor: { text: 'translation', alignX: 'left' },
        dx: -240,
        dy: 40,
      },
      {
        type: 'text',
        text: "JBrowse's translation: the same protein",
        fontSize: 18,
        leader: true,
        anchor: { text: 'stxA_1-protein', alignX: 'left' },
        dx: -380,
        dy: 40,
      },
    ],
  },
  {
    mode: 'url',
    name: 'prokka_genbank/po157_ring',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'CircularView',
          assembly: 'sakai',
          regions: ['NC_002128.1'],
          height: 780,
          tracks: [{ trackId: 'sakai_prokka', height: 200 }],
        },
      ],
    }),
    readySelector: displayPainted('circular-ring-canvas'),
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 900,
    annotations: [
      {
        type: 'text',
        text: 'Enterohemolysin operon, hlyC to hlyD',
        fontSize: 18,
        maxWidth: 200,
        leader: true,
        anchor: { text: 'ehxA' },
        dx: -260,
        dy: 40,
      },
    ],
  },
]
