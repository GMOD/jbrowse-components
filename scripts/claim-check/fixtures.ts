// Claims taken from figure captions the docs already publish, each paired with
// the config its spec opens (`website/scripts/specs/`), plus the
// wrong-scope claims that prove the checker refuses them.
//
// Every `says` is the caption's own words. Where a sentence states several
// things about several windows it becomes several claims, since a claim carries
// one scope: the SNRPN caption's three clauses are two windows.

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { Claim } from './claim.ts'

const docs = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../website/docs',
)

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

const DOG_CLADES = {
  'Collie-clade dogs': [
    'COLL000001',
    'COLL000002',
    'COLL000003',
    'COLL000004',
    'COLL000005',
    'COLL000006',
    'COLL000007',
    'COLL000008',
    'COLL000009',
    'COLL000010',
    'COLL000011',
    'COLL000012',
    'COLL000013',
    'SSHP000001',
    'SSHP000002',
    'SSHP000003',
    'SSHP000004',
    'LANC000001',
    'LANC000002',
    'LANC000003',
    'LANC000004',
    'SKWH000001',
    'SKWH000002',
  ],
  'the four dark rows': [
    'COLL000001',
    'COLL000003',
    'COLL000004',
    'COLL000013',
  ],
  // the figure's four Lancashire Heelers, the wrong four
  'four Lancashire Heelers': [
    'LANC000001',
    'LANC000002',
    'LANC000003',
    'LANC000004',
  ],
}

// `samples`, not `genotypes`: a VcfFeature answers both in the worker but
// `toJSON` is what crosses the RPC, and it serializes `samples` — FORMAT per
// sample, each field an array, hence `get(feature,"GT")[0]`. Flattening
// `genotypes` here reads an empty row universe and says nothing about why.
const nhej1Rows = {
  field: 'sample',
  flatten: 'samples',
  members: DOG_CLADES,
}

// RPS5 is AT1G12220 on Col-0; the 1001G+ pan-gene table calls its pan-gene
// AT1Gr10000615, spanning Chr1:4,148,357-4,151,027.
const RPS5_PANGENE = 'jexl:get(feature,"name") == "AT1Gr10000615"'
const PAV_PRESENT = 'jexl:get(feature,"state") == "present"'
const RPS5_LANES_WINDOW = 'Chr1:4,128,000-4,174,000'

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

const MS4A1_PROMOTER = 'chr11:60,455,000-60,456,500'
const CD8A_THREE_PRIME = 'chr2:86,784,000-86,788,000'
// "Opens" has no units, so the claim states what counts as open and `level`
// prints every row's own maximum beside the verdict. Over the MS4A1 promoter
// those run 0.02 to 0.64 outside the B rows and 7.18 to 9.55 inside them, so
// nothing between 0.7 and 7 decides this claim.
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
    claim: {
      id: 'dog10k-nhej1-four-dark-rows',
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
      present: ['the four dark rows'],
      absent: [],
      only: ['the four dark rows'],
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
        rows: { field: 'sample' },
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
    expect: 'confirmed',
    note: 'the B rows peak at 7.2 and 9.6; no other row passes 0.7',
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
    from: 'tutorials/scrna_pseudobulk.md, img/scatac/pbmc5k_marker_swap.png',
    config: DEMO_CONFIG,
    expect: 'confirmed',
    note: "the caption's contrast at CD8A's 3' end, on two of the rows it names",
    claim: {
      id: 'scatac-cd8a-three-prime-cd8-over-cd4',
      says: "its 3' end (left) opens only in the CD8, MAIT and NK rows",
      type: 'contrast',
      scope: {
        assembly: 'hg38',
        loc: CD8A_THREE_PRIME,
        trackId: 'pbmc5k_scatac_pseudobulk_hg38',
        rows: { field: 'source' },
      },
      value: { op: 'max', field: 'score' },
      groups: [{ name: 'CD8 Memory' }, { name: 'CD4 Naive' }],
      direction: 'greater',
    },
  },

  // The pilot's three shapes, each a true number on the wrong scope.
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
        rows: {
          ...nhej1Rows,
          members: {
            ...DOG_CLADES,
            Beagles: ['BEAG000001', 'BEAG000002'],
          },
        },
      },
      where: [{ type: 'filter', expr: NHEJ1_DELETION }],
      holds: [{ type: 'filter', expr: CARRIES_ALT }],
      present: [],
      absent: ['Beagles'],
    },
  },
]
