import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { local } from './graph-fixtures.ts'
import { pageTrack } from './pageTrack.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

// The grain-width steps of pangenome_rice: Zhao et al. 2011's seed-width scan,
// the 44K panel and the 3K Rice Genomes at qSW5, built by
// scripts/build_rice_gwas.sh and scripts/build_rice_gse5_haplotypes.sh.
//
// The 3K track's haplotype strip colors Duan et al. 2017's three alleles only;
// every other call is the scale's unknown grey, so the 12 kb deletion the
// build also calls (unchecked, awaiting Colin) stays out of the legend.
const DOC = 'tutorials/pangenome_rice.md'
const CONFIG = local('test_data/graphgenomeview/pangenome_rice.json')
const ASSEMBLY = 'GCF_034140825.1'
const GENES = 'GCF_034140825.1-ncbiRefSeq'
const CHROMS = Array.from({ length: 12 }, (_, i) => `chr${i + 1}`).join(' ')

// LOC4338011 (GW5/GSE5) and the deletions upstream of it
const QSW5 = {
  refName: 'chr5',
  start: 5_370_000,
  end: 5_390_000,
  assemblyName: ASSEMBLY,
  label: 'qSW5',
}

// The indica scan's lead, Zhao et al.'s id5002721 at chr5:5,384,075, 0-based
// as sortRowsBy reads it. In the 44K panel its alt allele marks the wider
// indica seeds (the 47 alt rows with a width are all 2.6 mm or more, 34 of
// them 3.0 or more; 26 of the 27 ref rows are under 3.0); in the 3K indica, 485 of 571 alt rows carry DEL1+IN1 and 542 of
// 574 ref rows GSE5.
const LEAD_POS = 5_384_074
// the lead SNP as a 1-based locus
const LEAD_LOC = 'chr5:5,384,075'

const callout = (
  anchor: Annotation['anchor'],
  text: string,
  dx: number,
  dy: number,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor,
  dx,
  dy,
})

const scan = pageTrack(DOC, 'rice_gwas_seedwidth')
const indicaScan = pageTrack(DOC, 'rice_gwas_seedwidth_indica')
const panel = pageTrack(DOC, 'rice_gwas_rdp1')
const k3 = pageTrack(DOC, 'rice_gse5_3k')
const ld = pageTrack(DOC, 'rice_gse5_ld')

// What tour-specs.ts opens: rice_qsw5_panel before its rows are sorted.
export const riceTourFixtures = {
  // the matrix centers its one column in the view, 50 px wide, off the SNP's
  // own locus
  column: { trackId: 'rice_gwas_rdp1', loc: 'chr5:5,385,300', fracY: 0.5 },
  unsorted: sessionSpec(CONFIG, {
    sessionTracks: [panel],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: ASSEMBLY,
        loc: 'chr5:5,370,001-5,400,000',
        tracks: [
          { trackId: GENES, height: 60 },
          { trackId: 'rice_gwas_rdp1', height: 460 },
        ],
      },
    ],
  }),
}

export const riceGrainWidthSpecs: ScreenshotSpec[] = [
  // The whole panel's lead sits 30 kb past GW5 and mostly tags temperate
  // japonica; the indica scan's lead is 656 bp before the gene.
  {
    mode: 'url',
    name: 'pangenome/rice_seedwidth_scan',
    url: sessionSpec(CONFIG, {
      sessionTracks: [scan, indicaScan],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: ASSEMBLY,
          loc: CHROMS,
          highlight: [{ ...QSW5, start: 4_900_000, end: 5_900_000 }],
          tracks: [
            { trackId: 'rice_gwas_seedwidth', height: 160 },
            { trackId: 'rice_gwas_seedwidth_indica', height: 160 },
          ],
        },
      ],
    }),
    readySelector: displayPainted('mark-display'),
    readyTimeout: 120000,
    viewportHeight: 580,
    annotations: [
      callout(
        { trackId: 'rice_gwas_seedwidth', loc: 'chr5:5,416,519', fracY: 0.15 },
        "qSW5: each scan's highest peak",
        120,
        10,
      ),
    ],
  },
  {
    mode: 'url',
    name: 'pangenome/rice_qsw5_panel',
    url: sessionSpec(CONFIG, {
      sessionTracks: [indicaScan, panel],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: ASSEMBLY,
          // the lead SNP is the panel's only SNP from 5,363,646 to 5,409,985,
          // so the matrix is its one column
          loc: 'chr5:5,370,001-5,400,000',
          tracks: [
            { trackId: GENES, height: 60 },
            { trackId: 'rice_gwas_seedwidth_indica', height: 120 },
            {
              trackId: 'rice_gwas_rdp1',
              height: 600,
              sortRowsBy: { refName: 'chr5', pos: LEAD_POS },
            },
          ],
        },
      ],
    }),
    readySelector: displayPainted('variant-matrix-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 1075,
    // the seed-width strip is right of the subpopulation names, and the heads
    // stop at its right edge
    annotations: [
      callout(
        {
          trackId: 'rice_gwas_seedwidth_indica',
          loc: 'chr5:5,384,075',
          fracY: 0.1,
        },
        'indica lead SNP',
        100,
        0,
      ),
      callout(
        { trackId: 'rice_gwas_rdp1', row: '161', alignX: 'left', dx: 66 },
        'indica, alt at the lead: wider seeds',
        60,
        -4,
      ),
      callout(
        { trackId: 'rice_gwas_rdp1', row: '30', alignX: 'left', dx: 66 },
        'indica, reference: narrower seeds',
        60,
        4,
      ),
    ],
  },
  {
    mode: 'url',
    name: 'pangenome/rice_gse5_3k',
    url: sessionSpec(CONFIG, {
      sessionTracks: [k3, ld],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: ASSEMBLY,
          loc: 'chr5:5,374,001-5,392,000',
          tracks: [
            { trackId: GENES, height: 50 },
            {
              trackId: 'rice_gse5_3k',
              height: 520,
              sortRowsBy: { refName: 'chr5', pos: LEAD_POS },
              // the key sat on the top rows' last columns; the callouts and
              // the caption decode the three colors the claim reads
              legend: { show: false },
            },
            { trackId: 'rice_gse5_ld', height: 320 },
          ],
        },
      ],
    }),
    // in columns layout the matrix is the variant-matrix display
    readySelector: `body:has(${displayPainted('ld-display')}) ${displayPainted('variant-matrix-display')}`,
    readyTimeout: 180000,
    viewportHeight: 1180,
    annotations: [
      // In columns layout (the page's fence) a `row` with a `loc` lands on the
      // SNP's own column, so both leaders name the lead's column.
      callout(
        { trackId: 'rice_gse5_3k', row: 'XI-1A', loc: LEAD_LOC, fracY: 0 },
        'the 44K lead SNP',
        120,
        -40,
      ),
      // each indica (XI) band, sorted at the lead, draws its orange rows
      // over its green ones
      callout(
        { trackId: 'rice_gse5_3k', row: 'XI-2', alignX: 'left' },
        'each indica band: DEL1+IN1 (orange) above GSE5 (green)',
        80,
        0,
      ),
      // the same band at the lead's column: its alt (blue) rows sorted on top,
      // in the order the tint strip follows
      callout(
        { trackId: 'rice_gse5_3k', row: 'XI-3', loc: LEAD_LOC, fracY: 0.15 },
        "lead's alt rows (blue) sorted up",
        150,
        30,
      ),
    ],
  },
]
