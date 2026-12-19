import { displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { GRAPH_DRAWN, graphTrack, local } from './graph-fixtures.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

// The figures of tutorials/pangenome_dog.md, on the dog Minigraph-Cactus
// graph's walk file (demos/dog_pangenome/dog-canfam4-mc.README.txt).
const DOG_CONFIG = local('test_data/graphgenomeview/pangenome_dog.json')
const GENES = 'canFam4_ncbiRefSeq_ucsc'
const WALKS = 'dog_mc_walks'
const LANES = 'dog_mc_lanes'

// jb2hubs' pangenomeDogLoci.ts window. Read off the walk file on 2026-12-18,
// each walk's net change against canFam4 there: Husky_Sorin#1 none,
// Basenji_China#1 +14,854 bp, Beagle_D2023-6-2#1 +29,708, Alfie#2 +44,669,
// Alfie#1 +74,258, all but Alfie#2's an insertion at chr6:47,389,728,
// upstream of the gene; one copy is about 14.85 kb.
const AMY2B_WINDOW = 'chr6:47,370,001-47,402,000'
const AMY2B_LANES = [
  'Husky_Sorin#1',
  'Basenji_China#1',
  'Beagle_D2023-6-2#1',
  'Alfie#2',
  'Alfie#1',
]

// Wider than the window, so each lane's ribbons on both sides of the copies
// stay in view.
const AMY2B_LANES_WINDOW = 'chr6:47,340,001-47,440,000'

const amy2bLanesSpec: ScreenshotSpec = {
  mode: 'url',
  name: 'pangenome/dog_amy2b_lanes',
  url: sessionSpec(DOG_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'canFam4',
        loc: AMY2B_LANES_WINDOW,
        tracks: [
          { trackId: GENES, height: 70 },
          {
            trackId: LANES,
            height: 460,
            rows: { sort: AMY2B_LANES, kept: AMY2B_LANES },
          },
        ],
      },
    ],
  }),
  readySelector: displaySettled('multiway-synteny-display'),
  readyTimeout: 240000,
  viewportWidth: 1300,
  viewportHeight: 800,
  tooltip: 'hide',
}

interface DogThreadsLocus {
  name: string
  loc: string
  // haplotypes with a thread beside canFam4's, as <sample>#<haplotype>
  haplotypes: string[]
  graphHeight?: number
  // the gene track, off where the window holds no gene
  genes?: boolean
  annotations?: Annotation[]
}

function dogThreadsSpec({
  name,
  loc,
  haplotypes,
  graphHeight = 480,
  genes = true,
  annotations,
}: DogThreadsLocus): ScreenshotSpec {
  const refName = loc.split(':')[0]!
  return {
    mode: 'url',
    name,
    url: sessionSpec(DOG_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'canFam4',
          loc,
          tracks: [
            ...(genes ? [{ trackId: GENES, height: 70 }] : []),
            graphTrack(WALKS, {
              layout: { mode: 'force' },
              walks: [
                { name: `canFam4#0#${refName}` },
                ...haplotypes.map(h => ({ name: `${h}#${refName}` })),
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
    viewportHeight: (genes ? 350 : 270) + graphHeight,
    tooltip: 'hide',
    actions: [{ type: 'waitForAppSettled', timeout: 180000 }, PARK_CURSOR],
    annotations,
  }
}

export const dogGraphSpecs: ScreenshotSpec[] = [
  amy2bLanesSpec,
  dogThreadsSpec({
    name: 'pangenome/dog_amy2b_threads',
    loc: AMY2B_WINDOW,
    haplotypes: ['Husky_Sorin#1', 'Basenji_China#1', 'Alfie#1'],
  }),
  // Cairn_CA611#1 (2,664 bp) and MixedBreed_N25-0066#1 (2,659 bp) take an
  // insertion after chr18:20,723,876; the other walks take canFam4's route.
  // No RefSeq gene lies in the window.
  dogThreadsSpec({
    name: 'pangenome/dog_fgf4_chr18_threads',
    loc: 'chr18:20,722,001-20,725,500',
    haplotypes: ['Cairn_CA611#1', 'MixedBreed_N25-0066#1', 'Bernese_BD#1'],
    genes: false,
  }),
  // Beagle_D2023-6-2#1 alone takes a 3,206 bp insertion at chr12:33,934,714;
  // Cairn_CA611#1, with the chr18 copy, takes canFam4's route here.
  dogThreadsSpec({
    name: 'pangenome/dog_fgf4_chr12_threads',
    loc: 'chr12:33,932,001-33,938,000',
    haplotypes: ['Beagle_D2023-6-2#1', 'Cairn_CA611#1'],
  }),
]
