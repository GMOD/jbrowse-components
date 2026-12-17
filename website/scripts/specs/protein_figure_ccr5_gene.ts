import { deflateSync } from 'node:zlib'

import { displayPainted } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR } from '../screenshot-spec-types.ts'
import { readSession } from './protein_variants.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// demos/ccr5 defines hg38 and the Δ32 allele as its own assembly, so the gene
// model on each side is drawn from that side's own coordinates. The build that
// wrote them, and the coordinate map between the two, are demos/ccr5/README.txt.
const CCR5_CONFIG = 'https://jbrowse.org/demos/ccr5/config.json'

function ccr5GeneSession() {
  const session = readSession('ccr5_delta32_gene.session.json')
  return `?config=${CCR5_CONFIG}&session=encoded-${deflateSync(
    JSON.stringify(session),
  ).toString('base64url')}`
}

export const proteinCcr5GeneSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'protein/ccr5_delta32_gene',
    url: ccr5GeneSession(),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 300000,
    tooltip: 'hide',
    viewportWidth: 1800,
    viewportHeight: 664,
    actions: [
      { type: 'waitForAppSettled' },
      PARK_CURSOR,
      { type: 'delay', ms: 500 },
    ],
    // The Δ32 track's own labels say "31 novel residues" and "premature
    // stop" at about 7 px in the docs column, so the callouts say it again.
    annotations: [
      {
        type: 'text',
        text: '32 bases missing',
        fontSize: 22,
        leader: true,
        anchor: {
          trackId: 'ccr5_hg38_gene',
          loc: 'chr3:46,373,470',
          fracY: 1,
        },
        dx: -320,
        dy: 70,
      },
      {
        type: 'text',
        text: 'Coding sequence stops early',
        fontSize: 22,
        leader: true,
        anchor: {
          trackId: 'ccr5_delta32_gene',
          loc: 'chr3_delta32:5,540',
          fracY: 0.2,
        },
        dx: 260,
        dy: 40,
      },
    ],
  },
]
