import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { PORTAL_CONFIG } from './genomes_pangenome.ts'
import { GRAPH_DRAWN, graphTrack } from './graph-fixtures.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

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
    compactness: 'compact',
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
  viewportHeight: 930,
  tooltip: 'hide',
  actions: [
    { type: 'waitForSelector', selector: WALK_READOUT },
    { type: 'waitForAppSettled', timeout: 180000 },
    PARK_CURSOR,
  ],
  // the cut's two longest off-reference nodes (probe-graph-nodes.ts): HG00133
  // alone walks the 105,375 bp one, HG00097 alone the 22,201 bp one
  annotations: [
    ...HAPLOTYPE_BUTTON,
    {
      type: 'text',
      text: 'HG00133 alone: 105 kb',
      fontSize: 16,
      leader: true,
      anchor: { graphNode: 'ins:165804416:105375+' },
      // clear of the key's column
      dx: 110,
      dy: 0,
    },
    {
      type: 'text',
      text: 'HG00097 alone: 22 kb',
      fontSize: 16,
      leader: true,
      anchor: { graphNode: 'ins:165802075:22201+' },
      dx: -200,
      dy: 80,
    },
  ],
}

export const graphReadingSpecs: ScreenshotSpec[] = [kiv2WalksSpec]
