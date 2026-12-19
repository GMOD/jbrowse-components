import { displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { GRAPH_DRAWN, graphTrack, local } from './graph-fixtures.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The figures of tutorials/pangenome_arabidopsis.md, on the Arabidopsis
// Minigraph-Cactus graph's walk file
// (demos/arabidopsis_pangenome/arabidopsis-tair10-mc.README.txt).
const ARABIDOPSIS_CONFIG = local(
  'test_data/graphgenomeview/pangenome_arabidopsis.json',
)
const GENES = 'TAIR10_genes'
const WALKS = 'arabidopsis_mc_walks'
const LANES = 'arabidopsis_mc_lanes'

// Read off the walk file on 2026-12-18 (0-based): 13 accessions replace
// Chr1:4,143,735-4,147,725, RPS5 from 0.5 kb upstream through its coding
// sequence, with the same 192 to 193 bp of nodes. Nyl-7 and IP-Cum-1 also
// insert 3.6 and 3.1 kb upstream, so their net change is -175 and -700 bp.
// TueWa1-2 keeps RPS5 and puts 6,237 bp in place of 53 bp at its 3' end.
const RPS5_LANES = [
  'Col-0.6909#1',
  'TueWa1-2#1',
  'KBS-Mac-74#1',
  'Nyl-7#1',
  'IP-Cum-1#1',
]

const rps5LanesSpec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/arabidopsis_rps5_lanes',
  url: sessionSpec(ARABIDOPSIS_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'TAIR10',
        loc: 'Chr1:4,131,001-4,157,000',
        // The lanes' reference row draws TAIR10's genes, so the gene track
        // stays off.
        tracks: [
          {
            trackId: LANES,
            height: 460,
            rows: { sort: RPS5_LANES, kept: RPS5_LANES },
          },
        ],
      },
    ],
  }),
  readySelector: displaySettled('multiway-synteny-display'),
  readyTimeout: 240000,
  viewportWidth: 1300,
  viewportHeight: 700,
  tooltip: 'hide',
}

interface ArabidopsisThreadsLocus {
  name: string
  loc: string
  // accessions with a thread beside TAIR10's, as <name>#1
  haplotypes: string[]
  graphHeight?: number
}

function arabidopsisThreadsSpec({
  name,
  loc,
  haplotypes,
  graphHeight = 480,
}: ArabidopsisThreadsLocus): ScreenshotSpec {
  const refName = loc.split(':')[0]!
  return {
    mode: 'url',
    name,
    url: sessionSpec(ARABIDOPSIS_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'TAIR10',
          loc,
          tracks: [
            { trackId: GENES, height: 110 },
            graphTrack(WALKS, {
              layout: { mode: 'force' },
              walks: [
                { name: `TAIR10#0#${refName}` },
                ...haplotypes.map(h => ({ name: `${h}#${refName}` })),
              ],
              heightMode: 'fit',
              height: graphHeight,
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 300000,
    viewportWidth: 1400,
    viewportHeight: 390 + graphHeight,
    tooltip: 'hide',
    actions: [{ type: 'waitForAppSettled', timeout: 180000 }, PARK_CURSOR],
  }
}

export const arabidopsisGraphSpecs: ScreenshotSpec[] = [
  // KBS-Mac-74 and Elh-2 alone replace Chr3:2,225,728-2,229,594, all of RPM1,
  // with the same 186 bp node; Col-0.6909 follows TAIR10.
  arabidopsisThreadsSpec({
    name: 'pangenome/arabidopsis_rpm1_threads',
    loc: 'Chr3:2,223,001-2,232,000',
    haplotypes: ['Col-0.6909#1', 'KBS-Mac-74#1', 'Elh-2#1'],
    graphHeight: 270,
  }),
  rps5LanesSpec,
  arabidopsisThreadsSpec({
    name: 'pangenome/arabidopsis_rps5_threads',
    loc: 'Chr1:4,139,001-4,150,000',
    haplotypes: ['Col-0.6909#1', 'KBS-Mac-74#1', 'TueWa1-2#1'],
    graphHeight: 350,
  }),
]
