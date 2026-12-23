import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import {
  GRAPH_DRAWN,
  cutNear,
  graphTrack,
  local,
  notInReference,
} from './graph-fixtures.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

const SYNTENY_LOCI_CONFIG = local(
  'test_data/graphgenomeview/celegans_synteny_loci.json',
)

interface Species {
  config: string
  assembly: string
  genes: string
  vcf: string
  graph: string
  vcfHeight: number
  graphHeight?: number
}

const rice: Species = {
  config: local('test_data/graphgenomeview/pangenome_rice.json'),
  assembly: 'GCF_034140825.1',
  genes: 'GCF_034140825.1-ncbiRefSeq',
  vcf: 'rice_pangenome_vcf',
  graph: 'rice_minigraph_walks',
  vcfHeight: 600,
}

const worm: Species = {
  config: local('test_data/graphgenomeview/pangenome_celegans.json'),
  assembly: 'ce11',
  genes: 'ce11_ncbiRefSeq_ucsc',
  vcf: 'celegans_pangenome_vcf',
  graph: 'celegans_minigraph_graph',
  vcfHeight: 640,
  // the key lists two marks the rice cut lacks
  graphHeight: 330,
}

interface Locus {
  name: string
  species: Species
  loc: string
  // the 0-based position the rows sort by genotype at, inside the record
  sortAt: number
  graphSpan?: number
  graphHeight?: number
  genes?: boolean
  geneHeight?: number
  annotations?: Annotation[]
  highlight?: Record<string, unknown>[]
  rowsPerSample?: boolean
  // the callouts or the caption name the rows' colors where the key would
  // cover the labels of the records at the window's right edge
  hideKey?: boolean
  // colors the genes by, on the gene track and so on a graph of grey nodes
  geneColor?: Record<string, unknown>
  viewportWidth?: number
}

// Every figure sorts the callset's rows at the locus's record, as "Sort rows
// by genotype here" does, so each allele's assemblies sit together.
function locusSpec({
  name,
  species,
  loc,
  sortAt,
  graphSpan,
  graphHeight = species.graphHeight ?? 260,
  genes = true,
  geneHeight = 70,
  annotations,
  highlight,
  rowsPerSample,
  hideKey,
  geneColor,
  viewportWidth = 1400,
}: Locus): ScreenshotSpec {
  const refName = loc.split(':')[0]!
  return {
    mode: 'url',
    name,
    url: sessionSpec(species.config, {
      views: [
        {
          type: 'LinearGenomeView',
          id: `${name.replace('/', '-')}-lgv`,
          assembly: species.assembly,
          loc,
          tracks: [
            ...(genes
              ? [
                  {
                    trackId: species.genes,
                    height: geneHeight,
                    ...(geneColor
                      ? {
                          encoding: { color: geneColor },
                          legend: { show: false },
                        }
                      : {}),
                  },
                ]
              : []),
            {
              trackId: species.vcf,
              height: species.vcfHeight,
              sortRowsBy: { refName, pos: sortAt },
              ...(rowsPerSample ? { rows: { field: 'sample' } } : {}),
              ...(hideKey ? { legend: { show: false } } : {}),
            },
            ...(graphSpan
              ? [
                  graphTrack(species.graph, {
                    layout: { mode: 'force', spread: 'compress' },
                    nodes: {
                      encoding: {
                        color: geneColor
                          ? notInReference(species.assembly)
                          : { field: 'position' },
                      },
                    },
                    height: graphHeight,
                    data: { limits: { bp: cutNear(graphSpan) } },
                  }),
                ]
              : []),
          ],
          ...(highlight ? { highlight } : {}),
        },
      ],
    }),
    ...(graphSpan ? { readySelector: GRAPH_DRAWN } : {}),
    readyTimeout: 300000,
    viewportWidth,
    viewportHeight:
      (genes ? 260 + geneHeight : 250) +
      species.vcfHeight +
      (graphSpan ? graphHeight + 80 : 0),
    tooltip: 'hide',
    ...(annotations ? { annotations } : {}),
  }
}

// The lanes alone: their reference lane carries AGIS-1.0's genes, and the
// callouts name PSTOL1 where each lane draws it, at a fraction of the track
// (lanes of laneHeight each under the reference's).
function riceLanesSpec({
  name,
  loc,
  lanes,
  laneHeight = 120,
  annotations,
}: {
  name: string
  loc: string
  lanes: string[]
  laneHeight?: number
  annotations?: Annotation[]
}): ScreenshotSpec {
  return {
    mode: 'url',
    name,
    url: sessionSpec(rice.config, {
      views: [
        {
          type: 'LinearGenomeView',
          id: `${name.replace('/', '-')}-lgv`,
          assembly: rice.assembly,
          loc,
          tracks: [
            {
              trackId: RICE_LANES,
              rows: { kept: lanes },
              height: laneHeight * (lanes.length + 1),
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 300000,
    viewportWidth: 1400,
    viewportHeight: 240 + laneHeight * (lanes.length + 1),
    tooltip: 'hide',
    ...(annotations ? { annotations } : {}),
  }
}

const rowCallout = (
  species: Species,
  loc: string,
  row: string,
  text: string,
  dx = 160,
  dy = 0,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: species.vcf, loc, row },
  dx,
  dy,
})

// A lane by its assembly; the loc is the reference column the lane's feature
// sits under.
const laneCallout = (
  trackId: string,
  loc: string,
  lane: string,
  text: string,
  dx: number,
  dy: number,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId, lane, loc },
  dx,
  dy,
})

const geneCallout = (
  species: Species,
  feature: string,
  text: string,
  dx = 150,
  dy = 35,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: species.genes, feature },
  dx,
  dy,
})

// Anchored to the segment, so the callout follows the force layout.
const graphCallout = (
  species: Species,
  segment: string,
  text: string,
  dx: number,
  dy: number,
  // where on the node the head lands, off the middle of its drawn line
  at: { dx?: number; dy?: number } = {},
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: species.graph, graphNode: segment, ...at },
  dx,
  dy,
})

const RICE_LANES = 'rice_lanes'

// SD1 as rows, for the top of the page: the hosted lanes at one scale, with
// Liftoff's gene models. IR64's exons 1 and 2 abut at chr1:39,848,689, where
// 383 bp are gone from the middle of exon 1 to the start of exon 2. Mackill and
// Khush (2018) give IR64 as a semi-dwarf by this allele; Hu et al. (2019)
// measure Kasalath at 152 cm, and shorter once they knock its SD1 out.
const sd1RowsSpec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/rice_rows_sd1',
  url: sessionSpec(rice.config, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: rice.assembly,
        loc: 'chr1:39,011,800-39,017,300',
        trackLabels: 'hidden',
        tracks: [
          {
            trackId: RICE_LANES,
            height: 330,
            rows: {
              kept: ['IR64', 'Kasalath'],
              sort: ['IR64', 'Kasalath'],
              labels: {
                [rice.assembly]: 'Nipponbare, the reference',
                IR64: 'IR64, semi-dwarf',
                Kasalath: 'Kasalath, tall',
              },
              spans: {
                [rice.assembly]: 'chr1:39011800-39017300',
                IR64: 'chr1:39847414-39852519',
                Kasalath: 'chr1:39000387-39005877',
              },
            },
            labels: {
              name: {
                field:
                  "jexl:feature.name == 'LOC4325003' ? 'SD1' : feature.name",
              },
            },
            encoding: {
              color: {
                field: 'name',
                scale: {
                  domain: ['LOC4325003'],
                  range: ['#d62728'],
                  names: ['SD1'],
                  unknown: '#9a9a9a',
                },
              },
            },
            axis: { show: false },
            ribbons: {
              encoding: {
                color: {
                  field: 'strand',
                  scale: {
                    domain: ['1', '-1'],
                    range: ['#a8a8a8', 'cornflowerblue'],
                    names: [
                      'Aligns in the same direction',
                      'Aligns in the opposite direction',
                    ],
                  },
                },
              },
              mark: { interpolate: 'linear' },
            },
          },
        ],
      },
    ],
  }),
  readySelector: displaySettled('multiway-synteny-display'),
  readyTimeout: 300000,
  viewportWidth: 800,
  viewportHeight: 510,
  tooltip: 'hide',
  annotations: [
    // in the wedge under the reference, so that no exon is covered
    {
      type: 'text',
      text: 'Missing in the semi-dwarf',
      fontSize: 18,
      leader: true,
      strokeWidth: 3,
      anchor: { trackId: RICE_LANES, loc: 'chr1:39,013,280', fracY: 0.24 },
      dx: 130,
      dy: 35,
    },
  ],
}

const SD1_RECORD = 'chr1:39,013,200'
// Past the 147 kb Kasalath holds where IR64 holds 22 kb, so its lane draws the
// insertion whole: a window narrower than the gap draws one flank and names
// the other "also at"
const PUP1_LOC = 'chr12:15,760,001-15,980,000'
const QSW5_RECORD = 'chr5:5,380,100'
const PEEL1_RECORD = 'chrI:2,348,000'

// The segment ids below name the published minigraph builds. A rebuilt graph
// renumbers them; `probe-graph-nodes.ts` prints a cut's ids.
export const riceFlyGraphSpecs: ScreenshotSpec[] = [
  sd1RowsSpec,
  // The 383 bp record is the sd1-d allele, from inside exon 1 into exon 2's
  // start on LOC4325003 (SD1): node 25454, which its carriers skip by
  // the 1 bp 362635.
  locusSpec({
    name: 'pangenome/rice_sd1',
    species: rice,
    // a narrower window folds the 383 bp bubble out of the graph pane, so the
    // 237 bp record most assemblies carry stays in, named in the caption
    loc: 'chr1:39,008,001-39,020,000',
    sortAt: 39_013_200,
    graphSpan: 12_000,
    // the callouts decode the blue; the key's "<X:2>" names one cell
    hideKey: true,
    annotations: [
      geneCallout(rice, 'LOC4325003', 'SD1'),
      rowCallout(rice, SD1_RECORD, 'IR64', 'sd1-d, a 383 bp deletion', 300),
      graphCallout(rice, '25454', 'sd1-d: these 383 bp skipped', -260, -70),
    ],
  }),
  // ALEN 504 (AGIS-1.0's 1,212 bp deletion, node 98373), 1715 (no
  // deletion, 98373 then the 445 bp 284387 and the 766 bp 284388), 766
  // (the 950 bp deletion, 284388 alone). The walk file draws each off-reference
  // run as one node named by the nodes it leaves and rejoins: the 950 bp
  // deletion's 284388 is ins:98372:766:98374.
  locusSpec({
    name: 'pangenome/rice_qsw5',
    species: rice,
    loc: 'chr5:5,374,001-5,390,000',
    sortAt: 5_380_000,
    graphSpan: 16_000,
    // the key names alleles by their length against AGIS-1.0 (the 950 bp
    // deletion reads "262 bp longer"); the callouts name them by deletion
    hideKey: true,
    annotations: [
      geneCallout(rice, 'LOC4338011', 'qSW5'),
      rowCallout(rice, QSW5_RECORD, 'Kasalath', 'no deletion', 300),
      rowCallout(rice, QSW5_RECORD, 'CX20', '950 bp deletion', 300),
      rowCallout(
        rice,
        QSW5_RECORD,
        'Balilla',
        "1,212 bp deletion, AGIS-1.0's",
        300,
      ),
      // the head stops at the path's lower edge, so the dark path stays in
      // view
      {
        ...graphCallout(
          rice,
          'ins:98372:766:98374',
          '950 bp deletion: this 766 bp path',
          200,
          80,
        ),
        anchor: {
          trackId: rice.graph,
          graphNode: 'ins:98372:766:98374',
          alignY: 'bottom',
        },
      },
    ],
  }),
  // Kasalath and PI653432 carry the 88.9 and 66.2 kb insertions, each holding
  // a PSTOL1 that miniprot places at 99.7% and 100% identity; IR64 has a 39 bp
  // path there and no PSTOL1, as AGIS-1.0 does. Each lane is aligned to
  // AGIS-1.0, which places it, and to the one above it.
  riceLanesSpec({
    name: 'pangenome/rice_pup1',
    loc: PUP1_LOC,
    lanes: ['IR64', 'Kasalath', 'PI653432'],
    annotations: [
      laneCallout(
        RICE_LANES,
        'chr12:15,862,900',
        'Kasalath',
        "PSTOL1, in Kasalath's own sequence",
        220,
        -40,
      ),
      laneCallout(
        RICE_LANES,
        'chr12:15,843,000',
        'PI653432',
        "PI653432's PSTOL1",
        220,
        -30,
      ),
    ],
  }),
  // ALEN 19114 (ce11, the element: node 3558), then eight paths of 1,078
  // to 3,586 bp, each a strain group's haplotype without it; CB4856's is the
  // 2,610 bp allele 4. Rows per sample paint all eight one color: 23 strains
  // carry the element as N2 does, 16 lack it: 9 on the folded site that
  // rejoins at 3559 and 7 on the 1,078 bp path to 3560, each line as wide as
  // its count, so a callout says whose the thin lines are. No gene
  // callouts: a pill by peel-1 covers the track's nekl-1 label.
  locusSpec({
    name: 'pangenome/worm_peel1',
    species: worm,
    rowsPerSample: true,
    // the rows figure's, which the graph takes off the gene track; its
    // transcripts are named by accession
    geneColor: {
      field: 'gene_name',
      scale: {
        domain: ['zeel-1', 'peel-1'],
        range: ['#1f77b4', '#d62728'],
        unknown: '#9a9a9a',
      },
    },
    // ends before the records past the element, which the key would cover
    loc: 'chrI:2,334,601-2,358,800',
    sortAt: 2_348_000,
    graphSpan: 25_000,
    geneHeight: 110,
    annotations: [
      rowCallout(worm, PEEL1_RECORD, 'CB4856', 'strains without it', 300),
      rowCallout(worm, PEEL1_RECORD, 'AB1', "strains with N2's element", 300),
      graphCallout(
        worm,
        '3558~221733+',
        "N2's 19 kb element",
        -86,
        -75,
        // the bare stretch before zeel-1, clear of its exons
        { dx: -54 },
      ),
      graphCallout(
        worm,
        'ins:3557:1242:3559+',
        'the short paths in its place',
        -80,
        95,
        // its left end, clear of the path's length and the peel-1 label
        { dx: -80 },
      ),
    ],
  }),
  // DL238's ~83 kb (Lee et al. 2021's contig 11, 1,664,865-1,748,588) where
  // MY2693's contig 5 has 135 bp: a two-strain graph draws it as DL238's
  // alone. Ribbons by identity show its 78 to 91% matches back to MY2693's
  // own locus, and the feature track the parts that match MY2693 on other
  // contigs, among them a 1.6 kb repeat at 47 places.
  {
    mode: 'url',
    name: 'pangenome/worm_chrII_bubble_synteny',
    url: sessionSpec(SYNTENY_LOCI_CONFIG, {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            {
              assembly: 'DL238_CLR',
              loc: 'JAFETN010000011.1:1,630,001-1,790,000',
              tracks: [
                { trackId: 'DL238_bubble_matches_in_MY2693', height: 130 },
              ],
              highlight: [
                {
                  assemblyName: 'DL238_CLR',
                  refName: 'JAFETN010000011.1',
                  start: 1_664_864,
                  end: 1_748_588,
                  label: 'the 83 kb bubble',
                },
              ],
            },
            {
              assembly: 'MY2693',
              loc: 'JAFETW010000005.1:1,655,001-1,740,000',
            },
          ],
          tracks: [['DL238_CLR_vs_MY2693']],
          levelHeights: [360],
          collapseEmptyRows: true,
          encoding: {
            color: { field: 'identity', scale: { domainMin: 0.75 } },
          },
        },
      ],
    }),
    readySelector: displayPainted('synteny_canvas'),
    readyTimeout: 120000,
    viewportWidth: 1400,
    viewportHeight: 730,
  },
  // ce11 and three strains, each aligned to the others with minimap2
  // (scripts/build_celegans_pangenome.sh).
  {
    mode: 'url',
    name: 'pangenome/worm_peel1_rows',
    url: sessionSpec(worm.config, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'ce11',
          loc: 'chrI:2,330,601-2,366,000',
          tracks: [
            {
              trackId: 'celegans_rows',
              // each colored gene prints its name
              legend: { show: false },
              axis: { show: false },
              height: 420,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 640,
    tooltip: 'hide',
  },
  // MY2693, a strain the callset puts without the Cer1, whose contig 12 joins
  // its flanks with no gap: its reads aligned to all of ce11
  // (scripts/build_celegans_plg1_reads.sh). The window runs past the Cer1 to
  // ordinary coverage.
  {
    mode: 'url',
    name: 'pangenome/worm_plg1_reads',
    url: sessionSpec(worm.config, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'ce11',
          loc: 'chrIII:8,848,501-8,865,500',
          highlight: [
            {
              refName: 'chrIII',
              start: 8_852_592,
              end: 8_861_461,
              assemblyName: 'ce11',
              label: "N2's Cer1",
              color: 'rgba(120,120,120,0.10)',
            },
          ],
          tracks: [
            { trackId: worm.genes, height: 60 },
            { trackId: 'celegans_my2693_illumina', height: 170 },
            { trackId: 'celegans_my2693_hifi', height: 170 },
          ],
        },
      ],
    }),
    readySelector: displayPainted('pileup-display'),
    readyTimeout: 240000,
    viewportWidth: 1000,
    viewportHeight: 690,
    tooltip: 'hide',
    actions: [{ type: 'waitForAppSettled', timeout: 180000 }, PARK_CURSOR],
  },
]
