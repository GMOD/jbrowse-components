// Claims taken from figure captions the docs already publish, each paired with
// the config its spec opens (`website/scripts/specs/`), plus the
// wrong-scope claims that prove the checker refuses them.
//
// Every `says` is the caption's own words. Where a sentence states several
// things about several windows it becomes several claims, since a claim carries
// one scope: the SNRPN caption's three clauses are two windows.

import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import type { Claim } from './claim.ts'

// Walked from the working directory rather than taken off `import.meta.url`:
// babel compiles this file to CommonJS for jest, where `import.meta` does not
// exist, and the corpus has to be loadable there or nothing holds its shape.
function repoRoot() {
  let dir = process.cwd()
  for (let up = 0; up < 8; up++) {
    if (existsSync(path.join(dir, 'pnpm-workspace.yaml'))) {
      return dir
    }
    dir = path.dirname(dir)
  }
  throw new Error(
    'run this from inside the jbrowse-components checkout: the fixtures read website/docs',
  )
}

const docs = path.join(repoRoot(), 'website/docs')

export interface ClaimFixture {
  claim: Claim
  /** The config the figure's spec opens. */
  config: string
  /** Puts the claim's track in the session, where the figure adds it rather than the config. */
  setup?: string
  /** The page and figure the sentence captions, or the scope error a wrong claim carries. */
  from: string
  expect: 'confirmed' | 'contradicted' | 'not-checkable'
  /** What the data says, for a fixture whose point is the number. */
  note?: string
}

/**
 * A tutorial's ```json addtrack fence, so a fixture cannot check a track the
 * page no longer declares. The same read `website/scripts/specs/pageTrack.ts`
 * does for a figure spec.
 */
function relativeUris(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(v => relativeUris(v))
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, v]) =>
      key === 'uri' && typeof v === 'string' && !/^[a-z]+:/i.test(v)
        ? [v]
        : relativeUris(v),
    )
  }
  return []
}

function addTrackFence(doc: string, trackId: string) {
  const text = readFileSync(path.join(docs, doc), 'utf8')
  for (const [, body] of text.matchAll(
    /^```json addtrack[^\n]*\n([\S\s]*?)\n```$/gm,
  )) {
    const conf = JSON.parse(body!) as { trackId: string }
    if (conf.trackId === trackId) {
      // The page resolves a relative uri against its own base; nothing here
      // would, and the track would read the served build instead.
      const relative = relativeUris(conf)
      if (relative.length > 0) {
        throw new Error(
          `${doc} declares ${trackId} with the relative uri ${relative.join(', ')}`,
        )
      }
      return conf
    }
  }
  throw new Error(`${doc} prints no addtrack fence for ${trackId}`)
}

const DOG_CONFIG = 'test_data/dog10k/config.json'
const DEMO_CONFIG = 'test_data/config_demo.json'
const PANGENES_CONFIG =
  'https://jbrowse.org/demos/arabidopsis_pangenes/config.json'

// The 7.8 kb deletion the figure filters to, by its own start, as the track's
// `filter` slot names it in the tutorial.
const NHEJ1_DELETION = 'jexl:get(feature,"start") == 25574004'
const NHEJ1_WINDOW = 'chr37:25,560,000-25,592,000'

// Called and not homozygous reference. This jexl has no regex operator, so the
// no-call and hom-ref spellings are named.
const CARRIES_ALT =
  'jexl:get(feature,"GT")[0] != "0/0" && get(feature,"GT")[0] != "0|0" && get(feature,"GT")[0] != "./." && get(feature,"GT")[0] != ".|."'
const TWO_COPIES = 'jexl:get(feature,"GT")[0] == "1/1"'

// Dog10K ids carry their breed: COLL Collie, SSHP Shetland Sheepdog, SKWH
// Silken Windhound, LANC Lancashire Heeler, CLUPGR gray wolf. The clade is a
// predicate over the row names the window answered, so a claim cannot smuggle a
// Beagle into it. Which breeds the Collie clade holds is still the claim's.
const DOG_GROUPS = {
  'Collie-clade dogs': { match: '^(COLL|SSHP|SKWH|LANC)' },
  Collies: { match: '^COLL' },
  // the figure's four Lancashire Heelers, the wrong four
  'four Lancashire Heelers': { match: '^LANC' },
  // a breed the cohort does not hold, which only a list can name
  Beagles: ['BEAG000001', 'BEAG000002'],
}

const nhej1Rows = {
  field: 'sample',
  flatten: 'samples',
  members: DOG_GROUPS,
}

// RPS5 is AT1G12220 on Col-0; the 1001G+ pan-gene table calls its pan-gene
// AT1Gr10000615, spanning Chr1:4,148,357-4,151,027.
const RPS5_PANGENE = 'jexl:get(feature,"name") == "AT1Gr10000615"'
const PAV_PRESENT = 'jexl:get(feature,"state") == "present"'
const RPS5_LANES_WINDOW = 'Chr1:4,128,000-4,174,000'
// The eight lanes the figure draws, carriers above the divider: the row range
// the sentence quantifies over, which the PAV table's 27 accessions are not.
const RPS5_LANES = [
  'Sq-1',
  'Fly2-2',
  'Qar-8a',
  'Tnz-1',
  'KBS-Mac-74',
  'Nyl-7',
  'IP-Gra-0',
  'Taz-0',
]

const SNRPN_ISLAND = 'chr15:24,954,888-24,955,907'
const SNRPN_DOWNSTREAM = 'chr15:24,955,907-25,105,000'
const WEIGHTED_METHYLATION = {
  op: 'mean' as const,
  field: 'score',
  weight: 'n_valid_cov',
}

const methylationSetup = `jb.session.addSessionTrackConf(${JSON.stringify(
  addTrackFence('tutorials/methylation.md', 'HG002_imprinted_5mC_smoothed'),
)})`

// The twelve cell types the track declares, which is the row range both scATAC
// sentences quantify over; a window holding no bin for one of them decides
// nothing about it, and without the range the checker cannot know it existed.
const PBMC5K_ROWS = [
  'CD4 Naive',
  'CD4 Memory',
  'CD8 Naive',
  'CD8 Memory',
  'MAIT',
  'NK',
  'Naive B',
  'Memory B',
  'CD14 Mono',
  'CD16 Mono',
  'cDC',
  'pDC',
]

const MS4A1_PROMOTER = 'chr11:60,455,000-60,456,500'
// The peak the figure's callout names, at 86,786 kb. CD8A ends at 86,784,604.
const CD8A_THREE_PRIME = 'chr2:86,785,000-86,787,500'
const CD8A_PAST_ITS_END = 'chr2:86,784,000-86,788,000'
// "Opens" has no units, so the claim states what counts as open and `level`
// prints every row's own maximum beside the verdict. Over the MS4A1 promoter
// the B rows reach 7.18 and 9.55; of the ten rows outside them seven run 0.015
// to 0.64 and three hold no bin at all, so nothing between 0.7 and 7 decides
// this claim.
const ATAC_OPEN = 'jexl:get(feature,"score") >= 2'

export const FIXTURES: ClaimFixture[] = [
  {
    from: 'tutorials/dog10k_svs.md, img/dog10k-nhej1-cea-deletion.png',
    config: DOG_CONFIG,
    expect: 'confirmed',
    note: '14 of the 23 Collie-clade rows carry it and none of the 13 others does',
    claim: {
      id: 'dog10k-nhej1-only-collie-clade',
      says: 'Only Collie-clade dogs carry it',
      type: 'presence',
      scope: {
        assembly: 'UU_Cfam_GSD_1.0',
        loc: NHEJ1_WINDOW,
        trackId: 'dog10k_nhej1_svs',
        rows: nhej1Rows,
      },
      where: [{ type: 'filter', expr: NHEJ1_DELETION }],
      holds: [{ type: 'filter', expr: CARRIES_ALT }],
      present: [],
      absent: [],
      only: ['Collie-clade dogs'],
    },
  },
  {
    from: 'tutorials/dog10k_svs.md, img/dog10k-nhej1-cea-deletion.png',
    config: DOG_CONFIG,
    expect: 'confirmed',
    // Naming the four rows and then asking whether those four are hom-alt
    // restates the definition: "the dark rows" ARE the hom-alt rows. What the
    // sentence adds is "all Collies", so that is what the claim asserts.
    note: 'the checkable half of the sentence: every row carrying two copies is a COLL id',
    claim: {
      id: 'dog10k-nhej1-two-copies-all-collies',
      says: 'the four dark rows, all Collies, carry two',
      type: 'presence',
      scope: {
        assembly: 'UU_Cfam_GSD_1.0',
        loc: NHEJ1_WINDOW,
        trackId: 'dog10k_nhej1_svs',
        rows: nhej1Rows,
      },
      where: [{ type: 'filter', expr: NHEJ1_DELETION }],
      holds: [{ type: 'filter', expr: TWO_COPIES }],
      present: [],
      absent: [],
      only: ['Collies'],
    },
  },
  {
    from: 'tutorials/pangenome_arabidopsis_genes.md, img/pangenes/rps5_lanes.png',
    config: PANGENES_CONFIG,
    expect: 'confirmed',
    note: 'the figure draws the gene models; the pan-gene presence/absence table of the same build is what carries a per-accession call',
    claim: {
      id: 'pangenes-rps5-lower-four-lanes',
      says: 'The lower four lanes lack RPS5',
      type: 'presence',
      scope: {
        assembly: 'Col-0.6909',
        loc: RPS5_LANES_WINDOW,
        trackId: 'pangenes_pav',
        rows: { field: 'sample', covers: RPS5_LANES },
      },
      where: [{ type: 'filter', expr: RPS5_PANGENE }],
      holds: [{ type: 'filter', expr: PAV_PRESENT }],
      present: ['Sq-1', 'Fly2-2', 'Qar-8a', 'Tnz-1'],
      absent: ['KBS-Mac-74', 'Nyl-7', 'IP-Gra-0', 'Taz-0'],
    },
  },
  {
    from: 'tutorials/methylation.md, img/methylation/hg002_imprinted_smoothed.png',
    config: DEMO_CONFIG,
    setup: methylationSetup,
    expect: 'confirmed',
    note: 'over the island HP2 reads 7.3% and HP1 91.6%, coverage-weighted',
    claim: {
      id: 'methylation-snrpn-promoter-hp2-drops',
      says: 'at the SNRPN promoter HP2 drops to 0',
      type: 'contrast',
      scope: {
        assembly: 'hg38',
        loc: SNRPN_ISLAND,
        trackId: 'HG002_imprinted_5mC_smoothed',
        rows: { field: 'source' },
      },
      value: WEIGHTED_METHYLATION,
      groups: [{ name: 'HP2', band: [0, 10] }, { name: 'HP1' }],
      direction: 'less',
    },
  },
  {
    from: 'tutorials/methylation.md, img/methylation/hg002_imprinted_smoothed.png',
    config: DEMO_CONFIG,
    setup: methylationSetup,
    expect: 'confirmed',
    note: 'the same sentence, 150 kb downstream: HP2 reads 91.2% and HP1 55.4%',
    claim: {
      id: 'methylation-snrpn-downstream-hp1-near-50',
      says: 'then stays at about 90% or more for some 150 kb downstream, while HP1 sits near 50%',
      type: 'contrast',
      scope: {
        assembly: 'hg38',
        loc: SNRPN_DOWNSTREAM,
        trackId: 'HG002_imprinted_5mC_smoothed',
        rows: { field: 'source' },
      },
      value: WEIGHTED_METHYLATION,
      groups: [
        { name: 'HP2', band: [90, null] },
        { name: 'HP1', band: [40, 60] },
      ],
      direction: 'greater',
    },
  },
  {
    from: 'tutorials/scrna_pseudobulk.md, img/scatac/pbmc5k_marker_swap.png',
    config: DEMO_CONFIG,
    // The levels are as clean as this corpus gets — Memory B 9.55 and Naive B
    // 7.18 against 0.636 and below, an 11.3x step — and this checker still
    // refuses it: CD4 Naive, CD16 Mono and pDC have no bin at the promoter,
    // and a bigWig written from coverage omits its zeros, so one window cannot
    // separate "no fragments" from "not measured" for three of the twelve rows
    // the figure draws.
    //
    // The sentence is in fact true, and refusing it is this slice's known
    // over-refusal rather than the last word. Reading each silent row's file
    // over a wider bracket settles it: all three hold bins 3.5-7.6 kb from the
    // promoter on both sides, so their gap is a measured zero and the claim
    // confirms. That read is deliberately not available here — `Observation`
    // binds a claim to the one window `scope.loc` names, which is what stops a
    // checker shopping for a kinder window — so admitting a bracket means
    // carving a named exception that may source only "zero or unmeasured" and
    // never a level. Until then this expectation records what one window can
    // answer, not what the data says.
    expect: 'not-checkable',
    note: 'the B rows peak at 9.55 and 7.18 and no other row passes 0.636, but three of the twelve rows hold no bin',
    claim: {
      id: 'scatac-ms4a1-b-rows-only',
      says: 'MS4A1 opens only in the B rows',
      type: 'presence',
      scope: {
        assembly: 'hg38',
        loc: MS4A1_PROMOTER,
        trackId: 'pbmc5k_scatac_pseudobulk_hg38',
        rows: {
          field: 'source',
          covers: PBMC5K_ROWS,
          members: { 'the B rows': ['Naive B', 'Memory B'] },
        },
      },
      holds: [{ type: 'filter', expr: ATAC_OPEN }],
      level: { op: 'max', field: 'score' },
      present: ['the B rows'],
      absent: [],
      only: ['the B rows'],
    },
  },
  {
    from: 'tutorials/scrna_pseudobulk.md:443, img/scatac/pbmc5k_marker_swap.png',
    config: DEMO_CONFIG,
    // True at the peak the caption means, and refused for the reason MS4A1 is:
    // four of the twelve rows hold no bin there.
    expect: 'not-checkable',
    note: 'per-row maxima: CD8 Memory 5.009, CD8 Naive 4.873, MAIT 4.612, NK 2.531, CD4 Memory 0.546, CD4 Naive 0.094, CD14 Mono 0.067, cDC 0.060; Naive B, Memory B, CD16 Mono and pDC hold no bin',
    claim: {
      id: 'scatac-cd8a-three-prime-only-cd8-mait-nk',
      says: "its 3' end (left) opens only in the CD8, MAIT and NK rows",
      type: 'presence',
      scope: {
        assembly: 'hg38',
        loc: CD8A_THREE_PRIME,
        trackId: 'pbmc5k_scatac_pseudobulk_hg38',
        rows: {
          field: 'source',
          covers: PBMC5K_ROWS,
          members: {
            'the CD8, MAIT and NK rows': [
              'CD8 Naive',
              'CD8 Memory',
              'MAIT',
              'NK',
            ],
          },
        },
      },
      holds: [{ type: 'filter', expr: ATAC_OPEN }],
      level: { op: 'max', field: 'score' },
      present: ['the CD8, MAIT and NK rows'],
      absent: [],
      only: ['the CD8, MAIT and NK rows'],
    },
  },

  // The pilot's shapes, each a true number on the wrong scope.
  {
    from: "the CD8A claim with its window reaching 600 bp past the gene's end, onto another peak",
    config: DEMO_CONFIG,
    // pDC's 2.466 is at 86,784,050, 2.2 kb from NK's 2.531 and outside CD8A, so
    // this contradicts the window and not the caption.
    expect: 'contradicted',
    note: 'pDC 2.466 and Naive B 1.414 both peak at 86,784,050; the CD8, MAIT and NK rows peak between 86,785,650 and 86,786,350',
    claim: {
      id: 'wrong-window-scatac-cd8a-past-its-end',
      says: "its 3' end (left) opens only in the CD8, MAIT and NK rows",
      type: 'presence',
      scope: {
        assembly: 'hg38',
        loc: CD8A_PAST_ITS_END,
        trackId: 'pbmc5k_scatac_pseudobulk_hg38',
        rows: {
          field: 'source',
          covers: PBMC5K_ROWS,
          members: {
            'the CD8, MAIT and NK rows': [
              'CD8 Naive',
              'CD8 Memory',
              'MAIT',
              'NK',
            ],
          },
        },
      },
      holds: [{ type: 'filter', expr: ATAC_OPEN }],
      level: { op: 'max', field: 'score' },
      present: ['the CD8, MAIT and NK rows'],
      absent: [],
      only: ['the CD8, MAIT and NK rows'],
    },
  },
  {
    from: 'the promoter claim with its window moved 150 kb downstream — the stretch the same caption says HP2 holds at 90% or more',
    config: DEMO_CONFIG,
    setup: methylationSetup,
    expect: 'contradicted',
    claim: {
      id: 'wrong-window-methylation-promoter-downstream',
      says: 'at the SNRPN promoter HP2 drops to 0',
      type: 'contrast',
      scope: {
        assembly: 'hg38',
        loc: SNRPN_DOWNSTREAM,
        trackId: 'HG002_imprinted_5mC_smoothed',
        rows: { field: 'source' },
      },
      value: WEIGHTED_METHYLATION,
      groups: [{ name: 'HP2', band: [0, 10] }, { name: 'HP1' }],
      direction: 'less',
    },
  },
  {
    from: "the four homozygous rows swapped for the figure's four Lancashire Heelers, the other four-row block of the Collie clade",
    config: DOG_CONFIG,
    expect: 'contradicted',
    claim: {
      id: 'wrong-rows-dog10k-lancashire-heelers',
      says: 'the four dark rows, all Collies, carry two',
      type: 'presence',
      scope: {
        assembly: 'UU_Cfam_GSD_1.0',
        loc: NHEJ1_WINDOW,
        trackId: 'dog10k_nhej1_svs',
        rows: nhej1Rows,
      },
      where: [{ type: 'filter', expr: NHEJ1_DELETION }],
      holds: [{ type: 'filter', expr: TWO_COPIES }],
      present: ['four Lancashire Heelers'],
      absent: [],
      only: ['four Lancashire Heelers'],
    },
  },
  {
    from: "the lower four lanes swapped for the four above them, the figure's RPS5 carriers",
    config: PANGENES_CONFIG,
    expect: 'contradicted',
    claim: {
      id: 'wrong-rows-pangenes-upper-four-lanes',
      says: 'The lower four lanes lack RPS5',
      type: 'presence',
      scope: {
        assembly: 'Col-0.6909',
        loc: RPS5_LANES_WINDOW,
        trackId: 'pangenes_pav',
        rows: { field: 'sample' },
      },
      where: [{ type: 'filter', expr: RPS5_PANGENE }],
      holds: [{ type: 'filter', expr: PAV_PRESENT }],
      present: ['KBS-Mac-74', 'Nyl-7', 'IP-Gra-0', 'Taz-0'],
      absent: ['Sq-1', 'Fly2-2', 'Qar-8a', 'Tnz-1'],
    },
  },
  {
    from: 'the NHEJ1 claim with its window moved 40 kb past the deletion, where the track still answers four other records',
    config: DOG_CONFIG,
    expect: 'not-checkable',
    note: 'nothing carries anything there, so a checker that counts carriers alone calls "only Collie-clade dogs carry it" confirmed',
    claim: {
      id: 'wrong-window-dog10k-past-the-deletion',
      says: 'Only Collie-clade dogs carry it',
      type: 'presence',
      scope: {
        assembly: 'UU_Cfam_GSD_1.0',
        loc: 'chr37:25,600,000-25,632,000',
        trackId: 'dog10k_nhej1_svs',
        rows: nhej1Rows,
      },
      where: [{ type: 'filter', expr: NHEJ1_DELETION }],
      holds: [{ type: 'filter', expr: CARRIES_ALT }],
      present: [],
      absent: [],
      only: ['Collie-clade dogs'],
    },
  },
  {
    from: 'a breed the track does not hold, which an absence claim reads as confirmed wherever a row universe is not derived',
    config: DOG_CONFIG,
    expect: 'not-checkable',
    claim: {
      id: 'group-not-in-view-dog10k-beagles',
      says: 'no Beagle carries it',
      type: 'presence',
      scope: {
        assembly: 'UU_Cfam_GSD_1.0',
        loc: NHEJ1_WINDOW,
        trackId: 'dog10k_nhej1_svs',
        rows: nhej1Rows,
      },
      where: [{ type: 'filter', expr: NHEJ1_DELETION }],
      holds: [{ type: 'filter', expr: CARRIES_ALT }],
      present: [],
      absent: ['Beagles'],
    },
  },
]
