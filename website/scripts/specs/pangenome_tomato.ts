import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { GRAPH_DRAWN, cutNear, graphTrack, local } from './graph-fixtures.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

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

interface Locus {
  id: string
  graphLoc: string
  graphSpan: number
  graphHeight: number
  // the 'auto' fold stays under the plugin's 50 bp thread-fold floor at a
  // window this narrow, leaving the walks unfolded and the thickness key
  // counting walks where the other loci count haplotypes
  foldBp?: number
  rows: Row[]
}

// Each stack's rows as scripts/build_tomato_sv_loci.sh cuts them, Micro-Tom
// first: the window and where each row's chromosome aligns to it.
const LOCI: Locus[] = [
  {
    id: 'csr',
    graphLoc: CSR_WINDOW,
    graphSpan: 6400,
    graphHeight: 420,
    foldBp: 50,
    // 18 kb around CSR, each row shifted by where its CSR starts
    rows: [
      { assembly: MICROTOM, loc: 'chr11:60,708,001-60,726,000' },
      { assembly: 'TS-623', loc: 'chr11:58,992,373-59,010,372' },
      { assembly: 'Heinz1706', loc: 'chr11:57,656,740-57,674,739' },
      { assembly: 'M82', loc: 'chr11:59,133,015-59,151,014' },
    ],
  },
  {
    id: 'fw32',
    graphLoc: 'chr3:61,640,001-61,680,000',
    graphSpan: 40000,
    graphHeight: 640,
    rows: [
      { assembly: MICROTOM, loc: 'chr3:61,600,001-61,720,000' },
      { assembly: 'Heinz1706', loc: 'chr3:61,332,484-61,452,626' },
      { assembly: 'VF36', loc: 'chr3:61,483,925-61,654,603' },
      { assembly: 'M82', loc: 'chr3:61,640,029-61,866,240' },
    ],
  },
  {
    id: 'sb1',
    graphLoc: 'chr1:81,276,001-81,316,000',
    graphSpan: 40000,
    graphHeight: 420,
    rows: [
      { assembly: MICROTOM, loc: 'chr1:81,250,001-81,350,000' },
      { assembly: 'TS-60', loc: 'chr1:80,771,499-80,871,499' },
      { assembly: 'M82', loc: 'chr1:79,991,491-80,113,953' },
      { assembly: 'Heinz1706', loc: 'chr1:80,707,478-80,852,402' },
    ],
  },
]

function graphSpec({
  id,
  graphLoc,
  graphSpan,
  graphHeight,
  foldBp,
}: Locus): ScreenshotSpec {
  return {
    mode: 'url',
    name: `pangenome/tomato_${id}_graph`,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: MICROTOM,
          loc: graphLoc,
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
              height: graphHeight,
              data: { limits: { bp: cutNear(graphSpan) } },
              ...(foldBp
                ? { transform: [{ type: 'fold', threshold: foldBp }] }
                : {}),
            }),
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 300000,
    viewportWidth: 1400,
    viewportHeight: graphHeight + 440,
    tooltip: 'hide',
  }
}

function stackSpec({ id, rows }: Locus): ScreenshotSpec {
  return {
    mode: 'url',
    name: `multiway_synteny/tomato_${id}_stack`,
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: rows.map(({ assembly, loc }) => ({
            assembly,
            loc,
            tracks: [
              assembly === MICROTOM
                ? STACK_GENES
                : `tomato_liftoff_${assembly}`,
            ],
          })),
          tracks: ['tomato_sv_loci_adjacent'],
          encoding: { color: 'strand' },
          mark: { interpolate: 'bump' },
          levelHeights: rows.slice(1).map(() => 110),
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 1150,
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
    viewportHeight: 850,
    liveLabel: 'Open the tomato page',
    diffThreshold: 0.02,
    annotations: [
      {
        type: 'box',
        anchor: { selector: '.ui-actions a.ui-btn' },
        strokeWidth: 3,
      },
    ],
  },
  ...LOCI.flatMap(locus => [graphSpec(locus), stackSpec(locus)]),
]
