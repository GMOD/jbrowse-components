import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { ECOLI_DEMO_BASE, ecoliPageTrack } from './demoBase.ts'
import {
  cutNear,
  graphAndLanesDrawn,
  graphTrack,
  local,
} from './graph-fixtures.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// ECOLI_DEMO_BASE lets a rebuilt but not yet uploaded demo render these too.
const CONFIG = `${ECOLI_DEMO_BASE}/config.json`

// The graph figure loads a same-origin fixture, so no plugin-trust dialog comes
// up. After a demo redeploy, render it once with CONFIG and no session tracks to
// check the reader's path.
const GRAPH_CONFIG = local('test_data/graphgenomeview/ecoli_pangenome.json')

const CACTUS_DOC = 'tutorials/pangenome_cactus.md'
const MC_GRAPH_TRACK = 'ecoli_cactus_graph'
const MC_ROWS_TRACK = 'ecoli_cactus_rows'
const MC_VARIANTS_TRACK = 'ecoli_cactus_variants_50bp'

const LAC_WINDOW = 'chr:354,901-379,900'

// The rows' gene colors
const LAC_GENE_COLOR = {
  field: "jexl:substring(feature.name || '', 0, 3)",
  scale: {
    domain: ['cyn', 'lac', 'mhp'],
    range: ['#ff7f0e', '#d62728', '#1f77b4'],
    unknown: '#9a9a9a',
  },
  legend: { title: 'Gene name' },
}

export const pangenomeCactusSpecs: ScreenshotSpec[] = [
  // The hosted config's own track, at the lac operon: CFT073 lacks cynR to cynX
  // and mhpR to mhpT, and IAI39 has the whole window inverted.
  {
    mode: 'url',
    name: 'pangenome_cactus/rows_lac',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:353,001-380,500',
          tracks: [
            {
              trackId: 'ecoli_cactus_rows',
              // the genes print their names, and the caption names blue
              legend: { show: false },
              axis: { show: false },
              height: 510,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 730,
    tooltip: 'hide',
  },

  // The page's two tracks. The rows name which strain takes each route, which
  // the graph alone does not.
  {
    mode: 'url',
    name: 'pangenome_cactus/graph_lac',
    url: sessionSpec(GRAPH_CONFIG, {
      sessionTracks: [
        ecoliPageTrack(CACTUS_DOC, MC_ROWS_TRACK),
        ecoliPageTrack(CACTUS_DOC, MC_GRAPH_TRACK),
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: LAC_WINDOW,
          highlight: [
            {
              refName: 'chr',
              start: 361248,
              end: 366305,
              assemblyName: 'K12',
              label: 'lac operon (lacZYA)',
              color: 'rgba(214,39,40,0.10)',
            },
          ],
          tracks: [
            {
              trackId: MC_ROWS_TRACK,
              legend: { show: false },
              axis: { show: false },
              rows: { kept: ['CFT073', 'Sakai'], sort: ['CFT073', 'Sakai'] },
              height: 330,
            },
            graphTrack(MC_GRAPH_TRACK, {
              height: 300,
              data: { limits: { bp: cutNear(25_000) } },
            }),
          ],
        },
      ],
    }),
    readySelector: graphAndLanesDrawn(MC_ROWS_TRACK),
    readyTimeout: 120000,
    viewportWidth: 1200,
    viewportHeight: 945,
    tooltip: 'hide',
  },

  // One record per strain's difference (--vcfwave).
  {
    mode: 'url',
    name: 'pangenome_cactus/variants_lac',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: LAC_WINDOW,
          tracks: [
            {
              trackId: 'K12_genes',
              height: 90,
              encoding: { color: LAC_GENE_COLOR },
              legend: { show: false },
            },
            { trackId: MC_VARIANTS_TRACK, height: 240 },
          ],
        },
      ],
    }),
    readySelector: displayPainted('variant-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 575,
    tooltip: 'hide',
    // in the grey between each row's two bars
    annotations: [
      {
        type: 'text',
        anchor: {
          trackId: MC_VARIANTS_TRACK,
          loc: 'chr:361,800',
          row: 'CFT073',
        },
        fontSize: 15,
        text: 'cyn and mhp genes lost',
      },
      {
        type: 'text',
        anchor: {
          trackId: MC_VARIANTS_TRACK,
          loc: 'chr:361,800',
          row: 'Sakai',
        },
        fontSize: 15,
        text: 'two extra genes, none lost',
      },
    ],
  },

  // KTa004's surjected reads across K12's prophage near intD, which KTa004
  // lacks: samtools depth on the hosted BAM is ~0 over 568,000-586,000 in
  // 500 bp bins, but for short patches near 575, 578 and 582 kb.
  {
    mode: 'url',
    name: 'pangenome_cactus/reads',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:555,000-595,000',
          highlight: [
            {
              refName: 'chr',
              start: 568000,
              end: 586000,
              assemblyName: 'K12',
              label: 'KTa004 lacks this',
              color: 'rgba(120,120,120,0.10)',
            },
          ],
          tracks: [
            { trackId: 'K12_genes' },
            {
              trackId: 'ecoli_cactus_kta004_reads',
              height: 260,
              junctions: { show: false },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 615,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
  },
]
