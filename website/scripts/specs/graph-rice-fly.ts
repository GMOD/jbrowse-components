import { displayPainted, displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { GRAPH_DRAWN, cutNear, graphTrack, local } from './graph-fixtures.ts'
import { pageTrack } from './pageTrack.ts'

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

const fly: Species = {
  config: local('test_data/graphgenomeview/pangenome_fly.json'),
  assembly: 'dm6',
  genes: 'dm6_ncbiRefSeq_ucsc',
  vcf: 'fly_pangenome_vcf',
  graph: 'fly_minigraph_walks',
  vcfHeight: 560,
}

const worm: Species = {
  config: local('test_data/graphgenomeview/pangenome_celegans.json'),
  assembly: 'ce11',
  genes: 'ce11_ncbiRefSeq_ucsc',
  vcf: 'celegans_pangenome_vcf',
  graph: 'celegans_minigraph_graph',
  vcfHeight: 640,
  // the key lists two marks the fly and rice cuts lack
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
            ...(genes ? [{ trackId: species.genes, height: geneHeight }] : []),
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
                    nodes: { encoding: { color: { field: 'position' } } },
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

// The tutorial's reader copies the walk track to draw its threads beside its
// lanes, and "Copy and open track" names the copy so.
const WALK_TRACK = pageTrack(
  'tutorials/pangenome_celegans.md',
  'celegans_minigraph_walks',
)
const WALK_COPY_TRACK = {
  ...WALK_TRACK,
  trackId: `${WALK_TRACK.trackId}_copy`,
  name: `${String(WALK_TRACK.name)} (copy)`,
}

function threadsSpec({
  name,
  loc,
  strains,
  spread = 'compress',
  geneHeight = 170,
  graphHeight = 520,
  graphSpan,
  transform,
  annotations,
  lanes = false,
}: {
  name: string
  loc: string
  strains: Record<string, string>
  spread?: string
  geneHeight?: number
  graphHeight?: number
  graphSpan?: number
  transform?: Record<string, unknown>[]
  annotations?: Annotation[]
  // the walk file's own lanes over the threads, their key hidden (it sat
  // over a lane)
  lanes?: boolean
}): ScreenshotSpec {
  const refName = loc.split(':')[0]!
  const names = Object.keys(strains)
  return {
    mode: 'url',
    name,
    url: sessionSpec(worm.config, {
      sessionTracks: [WALK_COPY_TRACK],
      views: [
        {
          type: 'LinearGenomeView',
          id: `${name.replace('/', '-')}-lgv`,
          assembly: 'ce11',
          loc,
          tracks: [
            { trackId: worm.genes, height: geneHeight },
            ...(lanes
              ? [
                  {
                    trackId: WALK_TRACK.trackId,
                    type: 'MultiWaySyntenyDisplay',
                    legend: { show: false },
                    height: 290,
                  },
                ]
              : []),
            graphTrack(WALK_COPY_TRACK.trackId, {
              layout: { mode: 'force', spread },
              walks: [
                { name: `ce11#1#${refName}` },
                ...names.map(n => ({ name: `${n}#1#${strains[n]}` })),
              ],
              heightMode: 'fit',
              height: graphHeight,
              ...(graphSpan
                ? { data: { limits: { bp: cutNear(graphSpan) } } }
                : {}),
              ...(transform ? { transform } : {}),
            }),
          ],
        },
      ],
    }),
    readySelector: lanes
      ? `body:has(${GRAPH_DRAWN}) [data-testid$="-${WALK_TRACK.trackId}"] ${displaySettled('multiway-synteny-display')}`
      : GRAPH_DRAWN,
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: (lanes ? 590 : 300) + geneHeight + graphHeight,
    tooltip: 'hide',
    actions: [{ type: 'waitForAppSettled', timeout: 180000 }, PARK_CURSOR],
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

// A lane track draws its lanes at fixed heights, so a lane is a fraction of
// the track; the loc is the reference column the lane's feature sits under.
const laneCallout = (
  trackId: string,
  loc: string,
  fracY: number,
  text: string,
  dx: number,
  dy: number,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId, loc, fracY },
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
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: species.graph, graphNode: segment },
  dx,
  dy,
})

const SD1_RECORD = 'chr1:39,013,200'
// Past the 147 kb Kasalath holds where IR64 holds 22 kb, so its lane draws the
// insertion whole: a window narrower than the gap draws one flank and names
// the other "also at"
const PUP1_LOC = 'chr12:15,760,001-15,980,000'
const RICE_LANES = 'rice_lanes'
const QSW5_RECORD = 'chr5:5,380,100'
// just inside the record's two ends, chr2L:5,210,250-5,212,230
const CYP28D1_LEFT = 'chr2L:5,210,350'
const CYP28D1_RIGHT = 'chr2L:5,212,100'
const PEEL1_RECORD = 'chrI:2,348,000'
// just inside the record's left edge, so each head lands beside its row's name
const SUP35_EDGE = 'chrIII:11,104,600'
const GLC1_EDGE = 'chrV:16,211,700'
const PLG1_RECORD = 'chrIII:8,857,000'
const SUP35_LANES = ['celegans_minigraph_walks', 'celegans_strains_vs_ce11']

// The segment ids below name the published minigraph builds. A rebuilt graph
// renumbers them; `probe-graph-nodes.ts` prints a cut's ids.
export const riceFlyGraphSpecs: ScreenshotSpec[] = [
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
      graphCallout(
        rice,
        'ins:98372:766:98374',
        "the 950 bp deletion's path",
        200,
        70,
      ),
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
        0.65,
        "PSTOL1, in Kasalath's own sequence",
        220,
        -40,
      ),
      laneCallout(
        RICE_LANES,
        'chr12:15,843,000',
        0.94,
        "PI653432's PSTOL1",
        220,
        -30,
      ),
    ],
  }),
  // ALEN 1978 (dm6), then 12748 (Canton-S_A1's form), 7257, 17241
  // (BOG1_A2's), 40016 (BER1_B1's), 8042 (RVC3_B4's), 5256. In the walk
  // graph A2 and CantonS_Yunnan take 15,670 bp of their own from 13610 to
  // 13612, and 5.3, 6.1, 10.8 and 38 kb insertions all leave after 13611.
  locusSpec({
    name: 'pangenome/fly_cyp28d1',
    species: fly,
    loc: 'chr2L:5,200,001-5,220,000',
    sortAt: 5_210_500,
    graphSpan: 20_000,
    annotations: [
      // heads on the record's left edge, B4's on its right, as BER1_B1 and
      // RVC3_B4 are adjacent rows
      rowCallout(fly, CYP28D1_LEFT, 'Canton-S_A1', 'A1, 11 kb longer', -300),
      rowCallout(fly, CYP28D1_LEFT, 'BOG1_A2', 'A2, 15 kb longer', -300, -15),
      rowCallout(fly, CYP28D1_LEFT, 'BER1_B1', 'B1, 38 kb longer', -300, 30),
      rowCallout(fly, CYP28D1_RIGHT, 'RVC3_B4', 'B4, 6.1 kb longer', 200, 40),
      graphCallout(
        fly,
        'ins:13610:15668:13612+',
        "A2's and CantonS_Yunnan's 15.7 kb",
        200,
        0,
      ),
      graphCallout(
        fly,
        'ins:13611:10770+',
        '5.3 to 38 kb insertions',
        -240,
        35,
      ),
    ],
  }),
  locusSpec({
    name: 'pangenome/fly_chkov1',
    species: fly,
    loc: 'chr3R:25,320,001-25,335,000',
    sortAt: 25_326_000,
    graphSpan: 15_000,
    annotations: [
      graphCallout(
        fly,
        '63071+',
        'the Doc, 4.5 kb, which some strains skip',
        -100,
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
    // ends before the records past the element, which the key would cover
    loc: 'chrI:2,334,601-2,358,800',
    sortAt: 2_348_000,
    graphSpan: 25_000,
    geneHeight: 110,
    annotations: [
      rowCallout(worm, PEEL1_RECORD, 'CB4856', 'strains without it', 300),
      rowCallout(worm, PEEL1_RECORD, 'AB1', "strains with N2's element", 300),
      graphCallout(worm, '3558+', "N2's 19 kb element", -140, -75),
      graphCallout(
        worm,
        'ins:3557:1242:3559+',
        'the short paths in its place',
        170,
        95,
      ),
    ],
  }),
  // ALEN 8869 (ce11, the Cer1: node 37378), 1 and 1: the plugging
  // strains take the links 37377 to 37380 or 37376 to 37379 past it:
  // 29 strains, against 10 with N2's Cer1.
  locusSpec({
    name: 'pangenome/worm_plg1',
    species: worm,
    rowsPerSample: true,
    // ends before the records past the Cer1, which the key would cover
    loc: 'chrIII:8,848,001-8,861,600',
    sortAt: 8_857_000,
    graphSpan: 13_600,
    graphHeight: 380,
    annotations: [
      geneCallout(worm, 'plg-1', 'plg-1'),
      graphCallout(worm, '37378+', 'Cer1, 8.9 kb, in N2', 200, -60),
      // the edge past the Cer1 runs under its node; the app labels it with
      // the 8.9 kb it skips
      {
        type: 'text',
        text: 'the plugging strains skip it',
        fontSize: 18,
        leader: true,
        anchor: { trackId: worm.graph, graphNode: '37378+', dy: 55 },
        dx: 120,
        dy: 60,
      },
      rowCallout(worm, PLG1_RECORD, 'CB4856', 'strains without it', 200),
      rowCallout(worm, PLG1_RECORD, 'AB1', "strains with N2's Cer1", 200),
    ],
  }),
  // MY2693, a plugging strain, whose contig 12 joins the Cer1's flanks with
  // no gap: its path beside ce11's over its own reads, both aligned to all of
  // ce11 (scripts/build_celegans_plg1_reads.sh). Tube map on reference puts
  // the graph on ce11's axis and gives each segment a box at its bp, so
  // MY2693's tube passes the Cer1's box where its coverage stops. The window
  // runs 3.5 kb past the Cer1 so the key covers none of it.
  {
    mode: 'url',
    name: 'pangenome/worm_plg1_reads',
    url: sessionSpec(worm.config, {
      views: [
        {
          type: 'LinearGenomeView',
          id: 'pangenome-worm_plg1_reads-lgv',
          assembly: 'ce11',
          loc: 'chrIII:8,850,501-8,865,000',
          tracks: [
            { trackId: worm.genes, height: 70 },
            graphTrack('celegans_minigraph_walks', {
              layout: { mode: 'tubemapref' },
              // Graph settings → Haplotypes: the track's lanes alone leave
              // MY2693 out of the cut, and a tube map draws every path cut
              data: { haplotypes: ['ce11#1', 'MY2693#1'] },
              height: 170,
            }),
            { trackId: 'celegans_my2693_illumina', height: 170 },
            { trackId: 'celegans_my2693_hifi', height: 170 },
          ],
        },
      ],
    }),
    readySelector: GRAPH_DRAWN,
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 950,
    tooltip: 'hide',
    actions: [{ type: 'waitForAppSettled', timeout: 180000 }, PARK_CURSOR],
    // the Cer1 is ce11's chrIII:8,852,595-8,861,463
    annotations: [
      laneCallout(
        'celegans_minigraph_walks',
        'chrIII:8,857,000',
        0.6,
        'MY2693 skips the Cer1',
        0,
        60,
      ),
      laneCallout(
        'celegans_my2693_illumina',
        'chrIII:8,857,000',
        0.55,
        'no reads inside; read pairs span it',
        0,
        60,
      ),
    ],
  },
  // ALEN 36977 (ce11) and ten others; the four shortest, 6,480 to 27,047
  // bp, are DL238's, ECA396's, the one ECA36 and QX1211 share, and XZ1516's.
  // The rarest alleles share the legend's last color: DL238's, JU775's
  // 48,616 and JU751's 85,320, which the caption names. No graph pane:
  // eleven alleles of 6 to 85 kb draw as a knot at any spread.
  locusSpec({
    name: 'pangenome/worm_sup35_pha1',
    species: worm,
    // starts far enough left, at this width, that the first record's label
    // clears the Records chip
    loc: 'chrIII:11,099,701-11,145,000',
    hideKey: true,
    sortAt: 11_120_000,
    annotations: [
      geneCallout(worm, 'sup-35', 'sup-35'),
      // above the gene rows, clear of fbxa-128 and the isoforms chip
      geneCallout(worm, 'pha-1', 'pha-1', 140, -22),
      // pills stacked in the grey rows under the block, in row order, each
      // lower one further left, so no leader crosses a pill above it
      rowCallout(worm, SUP35_EDGE, 'ECA36', 'ECA36, QX1211: 15.8 kb', 260, 165),
      rowCallout(worm, SUP35_EDGE, 'XZ1516', 'XZ1516: 27.0 kb', 200, 200),
      rowCallout(worm, SUP35_EDGE, 'ECA396', 'ECA396: 10.5 kb', 140, 235),
      rowCallout(
        worm,
        SUP35_EDGE,
        'DL238',
        'DL238: 6.5 kb, without pha-1',
        80,
        270,
      ),
    ],
  }),
  // ALEN 8980 (ce11), 1073 (the deletion of F11A5.18, irld-26, oac-15 and
  // F11A5.16: the walk graph's ins:74867:1073:74890, 9 strains), and five
  // paths that keep the genes (7 strains).
  locusSpec({
    name: 'pangenome/worm_glc1',
    species: worm,
    loc: 'chrV:16,200,001-16,220,950',
    sortAt: 16_207_000,
    graphSpan: 20_950,
    hideKey: true,
    geneHeight: 110,
    annotations: [
      geneCallout(worm, 'glc-1', 'glc-1', -30, 58),
      rowCallout(worm, GLC1_EDGE, 'CB4856', 'four genes deleted', 300),
      rowCallout(worm, GLC1_EDGE, 'QX1794', 'genes kept, diverged', 300),
      graphCallout(
        worm,
        'ins:74867:1073:74890+',
        'the 1.1 kb path that skips them',
        200,
        -80,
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
  // The same three strains read twice: the walk file's lanes (minigraph)
  // above, each assembly's minimap2 alignment below, an aligner of its own.
  // Each strain's lane draws the genes Liftoff placed on its assembly, which
  // the config's displays color by their identity to the ce11 gene.
  {
    mode: 'url',
    name: 'pangenome/worm_sup35_lanes',
    url: sessionSpec(worm.config, {
      views: [
        {
          type: 'LinearGenomeView',
          id: 'worm-sup35-lanes',
          assembly: 'ce11',
          loc: 'chrIII:11,100,001-11,145,000',
          tracks: [
            { trackId: worm.genes, height: 170 },
            ...SUP35_LANES.map((trackId, i) => ({
              trackId,
              // the walk track opens as a graph unless told
              ...(i === 0 ? { type: 'MultiWaySyntenyDisplay' } : {}),
              rows: { sort: ['CB4856', 'DL238', 'QX1211'] },
              // the caption names the red; the key sat over CB4856's lane
              legend: { show: false },
              height: 290,
            })),
          ],
        },
      ],
    }),
    readySelector: `body:has([data-testid$="-${SUP35_LANES[0]}"] ${displaySettled('multiway-synteny-display')}) [data-testid$="-${SUP35_LANES[1]}"] ${displaySettled('multiway-synteny-display')}`,
    readyTimeout: 240000,
    viewportWidth: 1400,
    viewportHeight: 1080,
    tooltip: 'hide',
    // DL238's lane, the second under ce11's, has no gene over the loop
    annotations: SUP35_LANES.map(trackId =>
      laneCallout(
        trackId,
        'chrIII:11,125,000',
        0.66,
        'DL238: no sup-35, no pha-1',
        -150,
        0,
      ),
    ),
  },
  // ce11 and three strains through the graph as threads, from the walk file
  // the build writes off each assembly's GAF. ce11 and CB4856 run the loop
  // holding sup-35 and pha-1; DL238 passes under it; QX1211 takes its own
  // sequence at sup-35's stretch and at pha-1's.
  // Alleles 4, 7 and 3 of the element's record, whose walks share the nodes
  // 95596 to 95605: DL238 adds 188617 to 188619, 175055 and 144507, 188620,
  // 144506; QX1211 adds 197285; CB4856 takes 95599 to 95601 where the other
  // two take 125179. The fold to threads draws the three as one line, so the
  // graph is Bandage's. Liftoff places neither zeel-1 nor peel-1 on any of
  // the three, and ugt-31 at 92% identity on all three.
  threadsSpec({
    name: 'pangenome/worm_peel1_threads',
    loc: 'chrI:2,336,001-2,366,000',
    // without the lanes the cut folds the element's sites and draws it
    // shorter than the strains' path
    lanes: true,
    geneHeight: 110,
    graphHeight: 360,
    graphSpan: 30_000,
    transform: [],
    strains: {
      CB4856: 'chrI',
      DL238: 'CAWUDZ010000001.1',
      QX1211: 'CAWUEN010000001.1',
    },
    annotations: [
      {
        type: 'text',
        text: "N2's 19 kb element",
        fontSize: 18,
        leader: true,
        anchor: { trackId: WALK_COPY_TRACK.trackId, graphNode: '3558+' },
        dx: 120,
        dy: -90,
      },
      {
        type: 'text',
        text: 'one shared path in its place',
        fontSize: 18,
        leader: true,
        anchor: { trackId: WALK_COPY_TRACK.trackId, graphNode: '95598+' },
        dx: 220,
        dy: 55,
      },
    ],
  }),
  // DL238's 5,578 bp of its own run from 38366, before the loop, to 38391,
  // after it (probe-graph-nodes.ts)
  threadsSpec({
    name: 'pangenome/worm_sup35_threads',
    loc: 'chrIII:11,100,001-11,145,000',
    strains: {
      CB4856: 'chrIII',
      DL238: 'CAWUDZ010000003.1',
      QX1211: 'CAWUEN010000003.1',
    },
    annotations: [
      {
        type: 'text',
        text: 'DL238 skips the loop, pha-1 with it',
        fontSize: 18,
        leader: true,
        anchor: {
          trackId: WALK_COPY_TRACK.trackId,
          graphNode: 'ins:38366:5578:38391+',
        },
        dx: 0,
        dy: 90,
      },
    ],
  }),
]

const WALKS_TRACK = fly.graph

interface FlyThreadsLocus {
  name: string
  loc: string
  sortAt: number
  // assemblies with a thread and a callset row, dm6 aside
  assemblies: string[]
  // an assembly's contig where it is not named for the dm6 arm, as GUM_HiFi's
  // unsplit chr3
  contigs?: Record<string, string>
  annotations: Annotation[]
  graphHeight?: number
  // the callset's rows, beside the threads
  callset?: boolean
}

const loopCallout = (
  node: string,
  text: string,
  dx: number,
  dy: number,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { trackId: WALKS_TRACK, graphNode: node },
  dx,
  dy,
})

function flyThreadsSpec({
  name,
  loc,
  sortAt,
  assemblies,
  contigs = {},
  annotations,
  graphHeight = 520,
  callset = true,
}: FlyThreadsLocus): ScreenshotSpec {
  const refName = loc.split(':')[0]!
  const vcfHeight = callset ? 40 + 22 * assemblies.length : 0
  return {
    mode: 'url',
    name,
    url: sessionSpec(fly.config, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'dm6',
          loc,
          tracks: [
            { trackId: fly.genes, height: 70 },
            ...(callset
              ? [
                  {
                    trackId: fly.vcf,
                    height: vcfHeight,
                    rows: {
                      field: 'haplotype',
                      kept: assemblies,
                      sort: assemblies,
                    },
                    sortRowsBy: { refName, pos: sortAt },
                  },
                ]
              : []),
            graphTrack(WALKS_TRACK, {
              layout: { mode: 'force' },
              walks: [
                { name: `dm6#1#${refName}` },
                ...assemblies.map(a => ({
                  name: `${a}#1#${contigs[a] ?? refName}`,
                })),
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
    viewportHeight: 420 + vcfHeight + graphHeight,
    tooltip: 'hide',
    actions: [{ type: 'waitForAppSettled', timeout: 180000 }, PARK_CURSOR],
    annotations,
  }
}

// From the walk file: A1 (10.8 kb) and B4 (6.1 kb) leave dm6 after 13611 and
// rejoin at 13612; A2 takes 15.7 kb of its own from 13610 to 13612, skipping
// 13611. The graph track folds each run of unbranched segments into one node,
// named first~last for a reference run and ins:<segment before>:<bp>[:<segment
// after>] for a walk's own.
const DOC_NODE = '63071+'

export const flyThreadsSpecs: ScreenshotSpec[] = [
  flyThreadsSpec({
    name: 'pangenome/fly_cyp28d1_threads',
    loc: 'chr2L:5,200,001-5,220,000',
    sortAt: 5_210_500,
    assemblies: ['Canton-S_A1', 'RVC3_B4', 'BOG1_A2'],
    // the callset colors its cells by allele and its rows by thread, two
    // color systems for three rows the threads already show
    callset: false,
    graphHeight: 440,
    annotations: [
      loopCallout('ins:13611:10770+', "A1's 10.8 kb and B4's 6.1 kb", 0, -120),
      loopCallout('ins:13610:15668:13612+', "A2's own 15.7 kb", 120, -40),
    ],
  }),
  // BDSC_156 leaves dm6 at chr2R:15,953,908 for 7.5 kb and returns to the
  // same base.
  flyThreadsSpec({
    name: 'pangenome/fly_strn_mlck_threads',
    loc: 'chr2R:15,948,001-15,960,000',
    sortAt: 15_953_908,
    assemblies: ['BDSC_156', 'BDSC_1282'],
    annotations: [
      loopCallout(
        'ins:32782:7511+',
        "BDSC_156's 7.5 kb DM412 insertion",
        180,
        40,
      ),
    ],
  }),
  // dm6's Doc is node 63071 at chr3R:25,324,411-25,328,923; the seven
  // assemblies without it step from 63070 to 63072.
  flyThreadsSpec({
    name: 'pangenome/fly_chkov1_threads',
    loc: 'chr3R:25,320,001-25,335,000',
    sortAt: 25_326_000,
    assemblies: [
      'Canton-S_A1',
      'OreR',
      'BOG1_A2',
      'BDSC_1349',
      'BDSC_554',
      'BDSC_6027',
      'GUM_HiFi',
      'SAM_HiFi',
    ],
    contigs: { GUM_HiFi: 'chr3', SAM_HiFi: 'chr3' },
    annotations: [
      loopCallout(DOC_NODE, "dm6's Doc, which Canton-S_A1 shares", -40, -100),
      {
        type: 'text',
        text: 'the threads that walk straight past it',
        fontSize: 18,
        leader: true,
        // the threads past the Doc run just under its node
        anchor: { trackId: WALKS_TRACK, graphNode: DOC_NODE, dy: 35 },
        dx: -130,
        dy: 150,
      },
    ],
  }),
]
