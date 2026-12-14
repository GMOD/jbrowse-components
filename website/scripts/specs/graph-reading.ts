import { displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { PORTAL_CONFIG } from './genomes_pangenome.ts'
import { GRAPH_DRAWN, graphTrack, local } from './graph-fixtures.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

const MOUSE_CONFIG = local('test_data/graphgenomeview/pangenome_mouse.json')

const WALK_READOUT = '[data-testid="graph-walk-readout"]'

// The graph ramps its color over this interval.
const KIV2_BUBBLE_WINDOW = 'chr6:160,616,002-160,646,753'
const KIV2_BUBBLE_REGION = {
  refName: 'chr6',
  assemblyName: 'hg38',
  start: 160616002,
  end: 160646753,
}
function hg38GeneLane(height: number) {
  return {
    trackId: 'hg38_ncbiRefSeq_ucsc',
    transcripts: { mode: 'representative' },
    displayMode: 'compact',
    height,
  }
}

function hprcBubblesLane(height: number) {
  return {
    trackId: 'hprc_minigraph_bubbles',
    type: 'LinearBasicDisplay',
    height,
  }
}

function kiv2WalksGraphTrack(pane: Record<string, unknown> = {}) {
  return graphTrack('hprc_minigraph_segments', {
    data: { haplotypes: ['GRCh38', 'HG00097#1', 'HG00133#1'] },
    layout: { mode: 'force' },
    nodes: {
      encoding: {
        color: {
          field: 'position',
          scale: {
            domainMin: KIV2_BUBBLE_REGION.start,
            domainMax: KIV2_BUBBLE_REGION.end,
          },
        },
      },
    },
    // Halos and route chips cover the loops they name.
    bubbles: { show: false },
    height: 400,
    ...pane,
  })
}

// GRCh38 and two of the lanes track's haplotypes; of the three, HG00133 has
// the most sequence off GRCh38's path.
const KIV2_THREADS = [
  'GRCh38#0#chr6',
  'HG00097#1#JBIRDD010000043.1',
  'HG00133#1#CM090050.1',
]

const threads = (walks: string[]) => walks.map(name => ({ name }))

// The key's button that lists the haplotypes to highlight.
const HAPLOTYPE_BUTTON: Annotation[] = [
  {
    type: 'box',
    pad: 2,
    anchor: { selector: '[data-testid="graph-haplotype-switch"]' },
  },
]

const kiv2WalksSpec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/graph_kiv2_walks',
  url: sessionSpec(PORTAL_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: KIV2_BUBBLE_WINDOW,
        tracks: [
          hg38GeneLane(40),
          hprcBubblesLane(50),
          kiv2WalksGraphTrack({
            walks: threads(KIV2_THREADS),
            heightMode: 'fit',
            frame: 'cut',
            height: 520,
          }),
        ],
      },
    ],
  }),
  readySelector: GRAPH_DRAWN,
  readyTimeout: 240000,
  viewportWidth: 1400,
  viewportHeight: 1010,
  tooltip: 'hide',
  actions: [
    { type: 'waitForSelector', selector: WALK_READOUT },
    { type: 'waitForAppSettled', timeout: 180000 },
    PARK_CURSOR,
  ],
  annotations: HAPLOTYPE_BUTTON,
}

const C4_WINDOW = 'chr6:31,980,000-32,050,000'
// GRCh38 and two of the graph's haplotypes. In the walk file both skip
// chr6:32,017,404-32,023,863, the HERV-K in C4B, and HG00128 alone walks
// 26.4 kb the other two do not, a third C4-CYP21-TNX module.
// the haplotypes the step loads, out of the 464 the graph holds, so the force
// layout draws their loops apart
const C4_SAMPLES = ['GRCh38', 'HG00128#1', 'HG00133#1']
const C4_THREADS = [
  'GRCh38#0#chr6',
  'HG00128#1#CM090080.1',
  'HG00133#1#CM090050.1',
]

function c4ThreadsSpec(
  name: string,
  viewportHeight: number,
  pane: Record<string, unknown>,
  annotations?: Annotation[],
): ScreenshotSpec {
  return {
    mode: 'url',
    name,
    url: sessionSpec(PORTAL_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: C4_WINDOW,
          tracks: [
            hg38GeneLane(60),
            graphTrack('hprc_minigraph_segments', {
              layout: { mode: 'force' },
              data: { haplotypes: C4_SAMPLES },
              walks: threads(C4_THREADS),
              ...pane,
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight,
    tooltip: 'hide',
    actions: [{ type: 'waitForAppSettled', timeout: 180000 }, PARK_CURSOR],
    ...(annotations ? { annotations } : {}),
  }
}

const c4WalkThreadsSpec = c4ThreadsSpec(
  'pangenome/hprc_c4_threads',
  820,
  { heightMode: 'fit', frame: 'cut', height: 480 },
  HAPLOTYPE_BUTTON,
)

const c4WalkPanelsSpec = c4ThreadsSpec('pangenome/hprc_c4_panels', 880, {
  facet: { field: 'walk', columns: 2 },
  height: 540,
})

const NNT_WINDOW = 'chr13:119,440,000-119,600,000'

// The walk file draws the Nnt allele C57BL/6J lacks, s130043141 and the
// segments after it, as one 16,471 bp node: ins:130037900:16471:130037902.
const nntHalosSpec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/graph_mouse_nnt_halos',
  url: sessionSpec(MOUSE_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'mm39',
        loc: NNT_WINDOW,
        tracks: [
          {
            trackId: 'mm39_ncbiRefSeq_ucsc',
            height: 48,
          },
          {
            trackId: 'mouse_minigraph_bubbles',
            type: 'LinearBasicDisplay',
            height: 52,
          },
          graphTrack('mouse_minigraph_walks', {
            layout: { mode: 'force' },
            nodes: { encoding: { color: { field: 'position' } } },
            height: 420,
            bubbles: { show: true },
          }),
        ],
      },
    ],
  }),
  readySelector: GRAPH_DRAWN,
  readyTimeout: 300000,
  viewportWidth: 1400,
  viewportHeight: 830,
  tooltip: 'hide',
  annotations: [
    {
      type: 'text',
      text: 'Sequence the other strains have and C57BL/6J lacks: its Nnt deletion',
      fontSize: 17,
      maxWidth: 330,
      leader: true,
      // A rebuilt graph renumbers it; `probe-graph-nodes.ts` prints the cut's
      // ids.
      anchor: { graphNode: 'ins:130037900:16471:130037902+' },
      dx: 90,
      dy: 40,
    },
  ],
}

// Every strain in the walk file as a lane at Nnt. C57BL_6J_T2T runs collinear
// with mm39; every other strain, C57BL_6NJ included, opens a wedge at
// chr13:119,507,000, the sequence holding the exons C57BL/6J lacks.
const nntLanesSpec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/graph_mouse_nnt_lanes',
  url: sessionSpec(MOUSE_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'mm39',
        loc: 'chr13:119,460,000-119,560,000',
        tracks: [
          { trackId: 'mm39_ncbiRefSeq_ucsc', height: 60 },
          { trackId: 'mouse_minigraph_lanes', height: 1060 },
        ],
      },
    ],
  }),
  readySelector: displaySettled('multiway-synteny-display'),
  readyTimeout: 240000,
  viewportWidth: 1300,
  viewportHeight: 1380,
  tooltip: 'hide',
}

export const graphReadingSpecs: ScreenshotSpec[] = [
  kiv2WalksSpec,
  c4WalkThreadsSpec,
  c4WalkPanelsSpec,
  nntHalosSpec,
  nntLanesSpec,
]
