import { displayPainted } from '@jbrowse/browser-test-utils'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { local } from './graph-fixtures.ts'
import { pageTrack } from './pageTrack.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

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

const scan = pageTrack(DOC, 'rice_gwas_seedwidth')
const indicaScan = pageTrack(DOC, 'rice_gwas_seedwidth_indica')
const panel = pageTrack(DOC, 'rice_gwas_rdp1')
const k3 = pageTrack(DOC, 'rice_gse5_3k')
const ld = pageTrack(DOC, 'rice_gse5_ld')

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
          loc: 'chr5:5,180,001-5,600,000',
          highlight: [QSW5],
          tracks: [
            { trackId: GENES, height: 60 },
            { trackId: 'rice_gwas_seedwidth_indica', height: 120 },
            { trackId: 'rice_gwas_rdp1', height: 420 },
          ],
        },
      ],
    }),
    readySelector: displayPainted('variant-matrix-display'),
    readyTimeout: 120000,
    viewportHeight: 895,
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
            { trackId: 'rice_gse5_3k', height: 520 },
            { trackId: 'rice_gse5_ld', height: 320 },
          ],
        },
      ],
    }),
    readySelector: `body:has(${displayPainted('ld-display')}) ${displayPainted('variant-display')}`,
    readyTimeout: 180000,
    viewportHeight: 1180,
  },
]
