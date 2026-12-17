import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { PORTAL_CONFIG } from './genomes_pangenome.ts'
import { GRAPH_DRAWN, graphTrack, local } from './graph-fixtures.ts'
import { pageTrack } from './pageTrack.ts'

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

// HG00133's own reads: haplotype 1 lacks the HERV-K in C4B and haplotype 2
// one C4-CYP21-TNX module, by the phased VCF
const C4_READS_TRACK = pageTrack(
  'tutorials/pangenome_hprc.md',
  'HG00133_1kg_cram',
)

function c4ThreadsSpec(
  name: string,
  viewportHeight: number,
  pane: Record<string, unknown>,
  { annotations, reads }: { annotations?: Annotation[]; reads?: boolean } = {},
): ScreenshotSpec {
  return {
    mode: 'url',
    name,
    url: sessionSpec(PORTAL_CONFIG, {
      ...(reads ? { sessionTracks: [C4_READS_TRACK] } : {}),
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
            ...(reads
              ? [
                  {
                    trackId: C4_READS_TRACK.trackId,
                    coverage: { height: 70 },
                    height: 280,
                    forceLoad: true,
                  },
                ]
              : []),
          ],
        },
      ],
    }),
    readySelector: reads
      ? `body:has(${displayPainted('pileup-display')}) ${GRAPH_DRAWN}`
      : GRAPH_DRAWN,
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
  1110,
  { heightMode: 'fit', frame: 'cut', height: 480 },
  {
    annotations: [
      ...HAPLOTYPE_BUTTON,
      // the short arc's apex: pairs spanning chr6:32,017,404-32,023,863, the
      // HERV-K in C4B that HG00133's haplotype 1 lacks
      {
        type: 'text',
        text: 'Pairs spanning the HERV-K in C4B',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: C4_READS_TRACK.trackId,
          loc: 'chr6:32,020,600',
          fracY: 0.17,
          dy: -26,
        },
        dx: 120,
        dy: 0,
      },
      // the two long arcs, 31,985-32,024k and 31,991-32,017k, both join a read
      // in C4A to its mate in C4B
      {
        type: 'text',
        text: 'Mates in C4A and C4B',
        leader: true,
        fontSize: 18,
        anchor: {
          trackId: C4_READS_TRACK.trackId,
          loc: 'chr6:32,004,000',
          fracY: 0.17,
          dy: -36,
        },
        dx: -150,
        dy: 0,
      },
    ],
    reads: true,
  },
)

const NNT_WINDOW = 'chr13:119,440,000-119,600,000'
// The page's lanes track keeps these, T2T first.
const NNT_LANES = [
  'C57BL_6J_T2T#1',
  'C57BL_6NJ#1',
  '129S1_SvImJ#1',
  'CAST_EiJ#1',
]

// The walk file draws the Nnt allele C57BL/6J lacks, s130043141 and the
// segments after it, as one 16,471 bp node: ins:210512431:16471:130037902.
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
          graphTrack('mouse_minigraph_walks', {
            layout: { mode: 'force' },
            nodes: { encoding: { color: { field: 'position' } } },
            height: 300,
            bubbles: { show: true },
          }),
        ],
      },
    ],
  }),
  readySelector: GRAPH_DRAWN,
  readyTimeout: 300000,
  viewportWidth: 1400,
  viewportHeight: 620,
  tooltip: 'hide',
  annotations: [
    {
      type: 'text',
      text: 'Exons C57BL/6J lacks',
      fontSize: 18,
      leader: true,
      // A rebuilt graph renumbers it; `probe-graph-nodes.ts` prints the cut's
      // ids.
      anchor: { graphNode: 'ins:210512431:16471:130037902+' },
      dx: 90,
      dy: 40,
    },
  ],
}

// Four strains of the walk file as lanes at Nnt, the page's `rows.kept`.
// C57BL_6J_T2T runs collinear with mm39; every other strain, C57BL_6NJ
// included, opens a wedge at chr13:119,507,000, the sequence holding the exons
// C57BL/6J lacks.
const NNT_LANES_TRACK = 'mouse_minigraph_lanes'
const NNT_WEDGE = 'chr13:119,507,000'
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
          {
            trackId: NNT_LANES_TRACK,
            height: 380,
            rows: { sort: NNT_LANES, kept: NNT_LANES },
          },
        ],
      },
    ],
  }),
  readySelector: displaySettled('multiway-synteny-display'),
  readyTimeout: 240000,
  viewportWidth: 1300,
  viewportHeight: 720,
  tooltip: 'hide',
  annotations: [
    {
      type: 'text',
      text: 'No wedge: same as mm39',
      leader: true,
      fontSize: 18,
      anchor: { trackId: NNT_LANES_TRACK, loc: NNT_WEDGE, fracY: 0.25 },
      dx: 300,
      dy: 0,
    },
    {
      type: 'text',
      text: 'Wedge: the exons C57BL/6J lacks',
      leader: true,
      fontSize: 18,
      anchor: { trackId: NNT_LANES_TRACK, loc: NNT_WEDGE, fracY: 0.45 },
      dx: 300,
      dy: 10,
    },
  ],
}

export const graphReadingSpecs: ScreenshotSpec[] = [
  kiv2WalksSpec,
  c4WalkThreadsSpec,
  nntHalosSpec,
  nntLanesSpec,
]
