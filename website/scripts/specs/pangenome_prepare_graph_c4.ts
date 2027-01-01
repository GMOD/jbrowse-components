// Two haplotypes as rows at C4, twice over: from the HPRC graph's walks, which
// pair C4A and C4B with the wrong copies, and from minimap2 on the same
// assemblies. scripts/build_hprc_c4_rows.sh makes both files.
import { displaySettled } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { PORTAL_CONFIG } from './genomes_pangenome.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const HAPLOTYPES = ['HG00235.2', 'HG03050.2']
const ASSEMBLIES = ['hg38', ...HAPLOTYPES]

const ROW_NAMES = Object.fromEntries(HAPLOTYPES.map(h => [h, h]))

const rows = (trackId: string, name: string) => ({
  type: 'SyntenyTrack',
  trackId,
  name,
  assemblyNames: ASSEMBLIES,
  adapter: {
    type: 'PIFAdapter',
    uri: `https://jbrowse.org/demos/hprc/${trackId}.pif.gz`,
    csi: true,
    assemblyNames: ASSEMBLIES,
    assemblyNameToPanSN: {
      hg38: 'GRCh38#0',
      'HG00235.2': 'HG00235#2',
      'HG03050.2': 'HG03050#2',
    },
  },
})

const WALKS = rows(
  'hprc_c4_walks',
  "Haplotypes vs GRCh38, from the graph's walks",
)
const MINIMAP2 = rows(
  'hprc_c4_minimap2',
  'Haplotypes vs GRCh38, aligned with minimap2',
)

const shown = ({ trackId }: { trackId: string }) => ({
  trackId,
  type: 'MultiWaySyntenyDisplay',
  height: 315,
  // the tutorial's names for them
  rows: { labels: { hg38: 'GRCh38', ...ROW_NAMES } },
  laneGeneTracks: ['hg38_gencode_canonical', '{assembly}_cat_genes'],
})
const settled = ({ trackId }: { trackId: string }) =>
  `[data-testid$="-${trackId}"] ${displaySettled('multiway-synteny-display')}`

export const pangenomePrepareGraphC4Specs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'pangenome/prepare_graph_c4_walks_minimap2',
    url: sessionSpec(
      PORTAL_CONFIG,
      {
        sessionTracks: [WALKS, MINIMAP2],
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'hg38',
            loc: 'chr6:31,972,000-32,052,000',
            header: { show: false },
            tracks: [shown(WALKS), shown(MINIMAP2)],
          },
        ],
      },
      "C4 rows from the graph's walks and from minimap2",
    ),
    viewportWidth: 900,
    viewportHeight: 815,
    readySelector: `body:has(${settled(WALKS)}) ${settled(MINIMAP2)}`,
    readyTimeout: 180000,
  },
]
