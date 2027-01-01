import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { GRAPH_DRAWN, cutNear, graphTrack, local } from './graph-fixtures.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

// built by scripts/build_tomato_sv_loci.sh
const CONFIG = local('test_data/tomato_sv_loci/config.json')
const MICROTOM = 'GCF_036512215.1'
const GENES = 'GCF_036512215.1-ncbiRefSeq'
// the same genes at the stacked loci, with CSR, SlKLUH and STM3 named
const STACK_GENES = 'tomato_genes_MicroTom'

// The CSR window on genomes.jbrowse.org's tomato page, the CSR / FW11.3
// example in jb2hubs' pangenomeTomatoLoci.ts
const CSR_WINDOW = 'chr11:60,714,601-60,721,000'
const TOMATO_PAGE = `https://genomes.jbrowse.org/pangenomes/tomato/?region=${encodeURIComponent(CSR_WINDOW)}`

interface Row {
  assembly: string
  loc: string
}

// Each stack's rows as scripts/build_tomato_sv_loci.sh cuts them, Micro-Tom
// first: the window and where each row's chromosome aligns to it.
const CSR_ROWS: Row[] = [
  // 18 kb around CSR, each row shifted by where its CSR starts
  { assembly: MICROTOM, loc: 'chr11:60,708,001-60,726,000' },
  { assembly: 'TS-623', loc: 'chr11:58,992,373-59,010,372' },
  { assembly: 'Heinz1706', loc: 'chr11:57,656,740-57,674,739' },
  { assembly: 'M82', loc: 'chr11:59,133,015-59,151,014' },
]
const SB1_ROWS: Row[] = [
  { assembly: MICROTOM, loc: 'chr1:81,250,001-81,350,000' },
  { assembly: 'TS-60', loc: 'chr1:80,771,499-80,871,499' },
  { assembly: 'M82', loc: 'chr1:79,991,491-80,113,953' },
  { assembly: 'Heinz1706', loc: 'chr1:80,707,478-80,852,402' },
]

// The CSR bubble in the walk file (22 to 1,526 bp, per the bubbles track):
// Micro-Tom's 1,186 bp segment over CSR's 3' end (chr11:60,716,920-60,718,105),
// and the 22 bp segment of Heinz1706's that the CSR-D assemblies take in its
// place; probe-graph-nodes.ts printed both.
const CSR_ARC_NODE = '863865+'
const CSR_D_NODE = '954918+'
const GRAPH_HEIGHT = 300

const csrGraphCallout = (
  node: string,
  text: string,
  dx: number,
  dy: number,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: 'tomato_minigraph_walks', graphNode: node },
  dx,
  dy,
})

const csrGraphSpec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/tomato_csr_graph',
  url: sessionSpec(CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: MICROTOM,
        loc: CSR_WINDOW,
        tracks: [
          { trackId: GENES, height: 70 },
          {
            trackId: 'tomato_minigraph_bubbles',
            type: 'LinearBasicDisplay',
            height: 52,
          },
          graphTrack('tomato_minigraph_walks', {
            layout: { mode: 'force' },
            nodes: { encoding: { color: { field: 'position' } } },
            height: GRAPH_HEIGHT,
            data: { limits: { bp: cutNear(6400) } },
          }),
        ],
      },
    ],
  }),
  readySelector: GRAPH_DRAWN,
  readyTimeout: 300000,
  viewportWidth: 1400,
  viewportHeight: GRAPH_HEIGHT + 440,
  annotations: [
    csrGraphCallout(
      CSR_ARC_NODE,
      "Micro-Tom's sequence at CSR's 3' end",
      0,
      -60,
    ),
    // Micro-Tom's allele spans 1,464 bp of the bubble (60,716,919-60,718,383)
    // and CSR-D holds 22 bp in its place: 1.4 kb lost, as the page and the
    // stack below say. The graph labels the skip 1.5 kb, the 1,464 rounded;
    // the bubble's 1,526 bp is its longest allele, not Micro-Tom's.
    csrGraphCallout(CSR_D_NODE, 'CSR-D: 22 bp in place of 1,464 bp', 0, 90),
  ],
}

function stm3Callout(
  row: number,
  text: string,
  dy: number,
  loc?: string,
): Annotation {
  const { assembly } = SB1_ROWS[row]!
  return {
    type: 'text',
    text,
    fontSize: 16,
    leader: true,
    anchor: {
      view: [0, row],
      trackId: `tomato_liftoff_${assembly}`,
      feature: 'STM3',
      ...(loc ? { loc } : {}),
    },
    dx: 55,
    dy,
  }
}

function stackSpec(
  id: string,
  rows: Row[],
  {
    geneHeights,
    row = {},
    levelHeight = 110,
    viewportHeight,
    annotations,
  }: {
    geneHeights: number[]
    row?: { trackLabels?: string }
    levelHeight?: number
    viewportHeight: number
    annotations: Annotation[]
  },
): ScreenshotSpec {
  return {
    mode: 'url',
    name: `multiway_synteny/tomato_${id}_stack`,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: rows.map(({ assembly, loc }, i) => ({
            assembly,
            loc,
            ...row,
            tracks: [
              {
                trackId:
                  assembly === MICROTOM
                    ? STACK_GENES
                    : `tomato_liftoff_${assembly}`,
                height: geneHeights[i],
              },
            ],
          })),
          tracks: ['tomato_sv_loci_adjacent'],
          encoding: { color: 'strand' },
          mark: { interpolate: 'bump' },
          levelHeights: rows.slice(1).map(() => levelHeight),
          // every ribbon is forward, so the strand key says nothing
          legend: { show: false },
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight,
    annotations,
  }
}

export const pangenomeTomatoSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'pangenome/genomes_tomato_csr',
    noSession: true,
    url: TOMATO_PAGE,
    readySelector: '.ui-lanes',
    readyTimeout: 180000,
    viewportWidth: 1100,
    // ends above the page's own graph
    viewportHeight: 704,
    liveLabel: 'Open the tomato page',
    diffThreshold: 0.02,
    annotations: [
      {
        type: 'box',
        anchor: { selector: '.ui-actions a.ui-btn' },
        strokeWidth: 3,
      },
      // the CSR-D row's last mark: its 1.4 kb deletion over CSR's 3' end
      {
        type: 'text',
        text: 'CSR-D: 1.4 kb deletion',
        fontSize: 18,
        leader: true,
        anchor: {
          selector:
            '.ui-lane-name[title^="CSR-D"] + .ui-track .ui-mark:last-child',
          alignX: 'right',
        },
        dx: 120,
        dy: 0,
      },
    ],
  },
  csrGraphSpec,
  // The 1.4 kb TS-623 holds and Heinz1706 lacks: the white wedge between them,
  // TS-623's chr11:59,001,300-59,002,760.
  stackSpec('csr', CSR_ROWS, {
    geneHeights: [50, 50, 50, 50],
    viewportHeight: 940,
    annotations: [
      {
        type: 'text',
        text: 'CSR-D, a 1.4 kb deletion',
        fontSize: 18,
        leader: true,
        anchor: {
          view: [0, 1],
          trackId: 'tomato_liftoff_TS-623',
          loc: 'chr11:59,001,300-59,002,760',
          fracY: 1,
        },
        dx: 160,
        dy: 60,
      },
    ],
  }),
  // One callout per STM3 count, each beside a copy the row's Liftoff placed
  // (Micro-Tom's matches TS-60's one); a `loc` picks one copy where a row
  // has several.
  stackSpec('sb1', SB1_ROWS, {
    // Micro-Tom's row holds a gene in many pieces at its left edge
    geneHeights: [80, 50, 50, 50],
    row: { trackLabels: 'hidden' },
    levelHeight: 50,
    viewportHeight: 680,
    annotations: [
      stm3Callout(1, '1 copy', 14),
      stm3Callout(2, '2 copies', 0, 'chr1:80,049,700'),
      stm3Callout(3, '3 copies', 0, 'chr1:80,788,400'),
    ],
  }),
]
