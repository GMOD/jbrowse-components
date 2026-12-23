import { runTransforms } from '../../packages/core/src/util/featureTransforms.ts'
import createJexlInstance from '../../packages/core/src/util/jexl.ts'
import SimpleFeature from '../../packages/core/src/util/simpleFeature.ts'
import { LEAST_SEPARATION, checkClaim, holdsCutoffs } from './check.ts'
import { FIXTURES } from './fixtures.ts'

import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type { Grammar } from './check.ts'
import type { Claim, ContrastClaim, PresenceClaim } from './claim.ts'

const grammar: Grammar = { runTransforms, jexl: createJexlInstance() }

let made = 0
function feat(
  fields: Record<string, unknown>,
  at = 100,
  span = 10,
  refName = 'chr1',
): Feature {
  return new SimpleFeature({
    uniqueId: `f${made++}`,
    refName,
    start: at,
    end: at + span,
    ...fields,
  })
}

function check(claim: Claim, features: readonly Feature[], loc?: string) {
  return checkClaim(claim, { loc: loc ?? claim.scope.loc, features }, grammar)
}

const presence: PresenceClaim = {
  id: 'test-presence',
  says: 'only the B rows have it',
  type: 'presence',
  scope: {
    assembly: 'hg38',
    loc: 'chr1:1-1000',
    trackId: 'a-track',
    rows: { field: 'sample' },
  },
  where: [{ type: 'filter', expr: 'jexl:get(feature,"name") == "g1"' }],
  holds: [{ type: 'filter', expr: 'jexl:get(feature,"state") == "present"' }],
  present: ['b1'],
  absent: ['t1'],
}

const pav = (sample: string, state: string, name = 'g1', at = 100) =>
  feat({ sample, state, name }, at)

describe('presence', () => {
  test('confirms when the named rows carry and lack as claimed', () => {
    expect(
      check(presence, [pav('b1', 'present'), pav('t1', 'absent', 'g1', 200)]),
    ).toMatchObject({
      verdict: 'confirmed',
      derived: { rows: { b1: 1, t1: 1 }, reduced: { b1: 1 } },
    })
  })

  test('contradicts a row the claim says lacks it but which carries', () => {
    expect(
      check(presence, [pav('b1', 'present'), pav('t1', 'present', 'g1', 200)]),
    ).toMatchObject({
      verdict: 'contradicted',
      because: ['t1 holds it, where the claim says t1 lacks it'],
    })
  })

  test('contradicts a carrier row that carries nothing', () => {
    expect(
      check(presence, [pav('b1', 'absent'), pav('t1', 'absent', 'g1', 200)]),
    ).toMatchObject({
      verdict: 'contradicted',
      because: [
        'b1 holds nothing here, where the claim puts b1 among the carriers',
      ],
    })
  })

  test('a row the window does not hold is not-checkable, never confirmed', () => {
    const out = check({ ...presence, present: [], absent: ['b1'] }, [
      pav('t1', 'absent'),
    ])
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats).toEqual([
      'a-track holds no row b1 over chr1:1-1000; it holds t1',
    ])
  })

  test('an empty read is not-checkable', () => {
    expect(check(presence, [])).toMatchObject({
      verdict: 'not-checkable',
      caveats: [
        'a-track answered no features over chr1:1-1000, so nothing read here speaks to the claim',
      ],
    })
  })

  test('only catches a carrier outside the claimed subset', () => {
    expect(
      check({ ...presence, absent: [], only: ['b1'] }, [
        pav('b1', 'present'),
        pav('t1', 'present', 'g1', 200),
      ]),
    ).toMatchObject({
      verdict: 'contradicted',
      because: ['t1 holds it too, where the claim says only b1 does'],
    })
  })

  test('only confines the carriers where present would demand every member', () => {
    const clade: PresenceClaim = {
      ...presence,
      scope: {
        ...presence.scope,
        rows: { field: 'sample', members: { clade: ['b1', 'b2'] } },
      },
      present: [],
      absent: [],
      only: ['clade'],
    }
    const features = [
      pav('b1', 'present'),
      pav('b2', 'absent', 'g1', 200),
      pav('t1', 'absent', 'g1', 300),
    ]
    expect(check(clade, features).verdict).toBe('confirmed')
    expect(check({ ...clade, present: ['clade'] }, features)).toMatchObject({
      verdict: 'contradicted',
      because: [
        'b2 holds nothing here, where the claim puts clade among the carriers',
      ],
    })
  })

  test('flatten fans a genotype record out into one row per sample', () => {
    const vcf: PresenceClaim = {
      ...presence,
      scope: {
        ...presence.scope,
        rows: { field: 'sample', flatten: 'genotypes' },
      },
      where: [{ type: 'filter', expr: 'jexl:get(feature,"start") == 100' }],
      holds: [
        {
          type: 'filter',
          expr: 'jexl:get(feature,"genotypes")!="0/0" && get(feature,"genotypes")!="./."',
        },
      ],
      present: ['s1'],
      absent: ['s2'],
    }
    expect(
      check(vcf, [feat({ genotypes: { s1: '0/1', s2: '0/0', s3: './.' } })]),
    ).toMatchObject({
      verdict: 'confirmed',
      derived: { rows: { s1: 1, s2: 1, s3: 1 }, reduced: { s1: 1 } },
    })
  })

  test('a group given no rows is not-checkable', () => {
    const out = check(
      {
        ...presence,
        scope: {
          ...presence.scope,
          rows: { field: 'sample', members: { clade: [] } },
        },
        present: ['clade'],
        absent: [],
      },
      [pav('b1', 'present')],
    )
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats).toContain(
      'the claim names clade and the data gives the group no rows',
    )
  })

  test('a members pattern is re-derived from the rows the window answered', () => {
    const clade: PresenceClaim = {
      ...presence,
      scope: {
        ...presence.scope,
        rows: { field: 'sample', members: { Collies: { match: '^COLL' } } },
      },
      where: [],
      holds: [
        { type: 'filter', expr: 'jexl:get(feature,"state") == "present"' },
      ],
      present: [],
      absent: [],
      only: ['Collies'],
    }
    const features = [
      pav('COLL1', 'present'),
      pav('COLL2', 'absent', 'g1', 200),
      pav('BEAG1', 'absent', 'g1', 300),
    ]
    expect(check(clade, features).verdict).toBe('confirmed')
    expect(
      check(clade, [...features, pav('BEAG2', 'present', 'g1', 400)]),
    ).toMatchObject({
      verdict: 'contradicted',
      because: ['BEAG2 holds it too, where the claim says only Collies does'],
    })
  })
})

// The pilot's commonest error, in the four faces the review found: a row with
// features but none the claim's own filter keeps decides nothing, and reading
// it either way is wrong.
describe('a row the window holds no measurement for', () => {
  const carries = [
    { type: 'filter' as const, expr: 'jexl:get(feature,"GT")[0] != "0/0"' },
  ]
  const where = [
    { type: 'filter' as const, expr: 'jexl:get(feature,"start2") == 25574004' },
  ]
  const dogs = [
    feat({ sample: 'COLL000001', GT: ['1/1'], start2: 25574004 }, 100),
    feat({ sample: 'COLL000002', GT: ['0/1'], start2: 25574004 }, 100),
    feat({ sample: 'BEAG000001', GT: ['0/1'], start2: 25574003 }, 110),
    feat({ sample: 'LABR000001', GT: ['0/0'], start2: 25574004 }, 100),
  ]
  const dogClaim: PresenceClaim = {
    id: 'e',
    says: 'Only Collie-clade dogs carry it',
    type: 'presence',
    scope: {
      assembly: 'UU_Cfam_GSD_1.0',
      loc: 'chr1:1-1000',
      trackId: 'dog10k_nhej1_svs',
      rows: {
        field: 'sample',
        members: { 'Collie-clade dogs': { match: '^COLL' } },
      },
    },
    where,
    holds: carries,
    present: [],
    absent: [],
    only: ['Collie-clade dogs'],
  }

  test('E1 a where filter that deletes the counterexample cannot confirm only', () => {
    const out = check(dogClaim, dogs)
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats).toContain(
      "BEAG000001 holds features the claim's own filter keeps none of, so the window says nothing about it",
    )
  })

  test('E2 the same filter cannot confirm an absence either', () => {
    expect(
      check(
        {
          ...dogClaim,
          scope: {
            ...dogClaim.scope,
            rows: {
              field: 'sample',
              members: { Beagles: ['BEAG000001'] },
            },
          },
          present: [],
          absent: ['Beagles'],
          only: [],
        },
        dogs,
      ).verdict,
    ).toBe('not-checkable')
  })

  test('E3 a no-call row is not an absence, with no filter trickery at all', () => {
    const out = check(
      {
        ...presence,
        present: ['Sq-1'],
        absent: ['Nyl-7'],
      },
      [
        pav('Sq-1', 'present'),
        feat({ sample: 'Nyl-7', name: 'other', state: 'present' }, 200),
      ],
    )
    expect(out.verdict).toBe('not-checkable')
  })

  test('H1 an unmeasured present row is a caveat, not a contradiction', () => {
    const out = check(
      {
        ...presence,
        where: [{ type: 'filter', expr: 'jexl:get(feature,"name") == "p1"' }],
        holds: [{ type: 'filter', expr: 'jexl:get(feature,"score") >= 2' }],
        level: { op: 'max', field: 'score' },
        present: ['Naive B'],
        absent: ['CD4 Naive'],
      },
      [
        feat({ sample: 'Naive B', score: 9, name: 'p2' }, 100),
        feat({ sample: 'CD4 Naive', score: 9, name: 'p1' }, 200),
      ],
    )
    expect(out.because).toEqual([
      'CD4 Naive holds it, where the claim says CD4 Naive lacks it',
    ])
    expect(out.caveats).toContain(
      "Naive B holds features the claim's own filter keeps none of, so the window says nothing about it",
    )
  })

  test('H5 an honest absence still confirms', () => {
    expect(
      check(
        {
          ...presence,
          where: [],
          holds: [
            { type: 'filter', expr: 'jexl:get(feature,"GT")[0] != "0/0"' },
          ],
          present: ['COLL000001'],
          absent: ['BEAG000001'],
        },
        [
          feat({ sample: 'COLL000001', GT: ['0/1'] }, 100),
          feat({ sample: 'BEAG000001', GT: ['0/0'] }, 200),
        ],
      ).verdict,
    ).toBe('confirmed')
  })
})

// Nothing may short-circuit: a guard that cannot be met is a caveat and the
// decision runs on, because a soft verdict hiding a contradiction is the
// failure this tool exists to catch.
describe('a guard never hides a contradiction', () => {
  const open = [
    { type: 'filter' as const, expr: 'jexl:get(feature,"score") >= 2' },
  ]
  const atac: PresenceClaim = {
    id: 'f',
    says: 'MS4A1 opens only in the B rows',
    type: 'presence',
    scope: {
      assembly: 'hg38',
      loc: 'chr1:1-1000',
      trackId: 'pbmc5k_scatac_pseudobulk_hg38',
      rows: {
        field: 'source',
        members: { 'the B rows': ['Naive B', 'Memory B'] },
      },
    },
    holds: open,
    level: { op: 'max', field: 'score' },
    present: [],
    absent: [],
  }
  const data = [
    feat({ source: 'Naive B', score: 9.5 }, 100),
    feat({ source: 'CD4 Naive', score: 8.1 }, 200),
    feat({ source: 'CD8 Memory', score: 0.2 }, 300),
  ]

  test('F1 a member out of view does not mask the contradiction', () => {
    const out = check({ ...atac, only: ['the B rows'] }, data)
    expect(out).toMatchObject({
      verdict: 'contradicted',
      because: [
        'CD4 Naive holds it too, where the claim says only the B rows does',
      ],
    })
    expect(out.caveats.join(' ')).toContain('holds no row Memory B')
  })

  test('F2 an empty group does not mask a contradiction in another', () => {
    expect(
      check(
        {
          ...atac,
          scope: {
            ...atac.scope,
            rows: {
              field: 'source',
              members: { 'the B rows': ['Naive B'], 'the NK rows': [] },
            },
          },
          present: ['the B rows'],
          absent: ['CD4 Naive', 'the NK rows'],
        },
        data,
      ),
    ).toMatchObject({
      verdict: 'contradicted',
      because: ['CD4 Naive holds it, where the claim says CD4 Naive lacks it'],
    })
  })

  test('F3 a present/absent overlap does not mask a contradiction', () => {
    expect(
      check(
        {
          ...atac,
          scope: { ...atac.scope, rows: { field: 'source' } },
          present: ['Naive B', 'CD8 Memory'],
          absent: ['CD4 Naive', 'CD8 Memory'],
        },
        data,
      ),
    ).toMatchObject({ verdict: 'contradicted' })
  })

  test('F4 a multi-row contrast group does not mask a violated band', () => {
    expect(
      check(
        {
          id: 'f4',
          says: "CD8A's 3' end opens in the CD8 rows and not CD4 Naive",
          type: 'contrast',
          scope: {
            assembly: 'hg38',
            loc: 'chr1:1-1000',
            trackId: 'pbmc5k_scatac_pseudobulk_hg38',
            rows: {
              field: 'source',
              members: { 'the CD8 rows': ['CD8 Memory', 'CD8 Naive'] },
            },
          },
          value: { op: 'max', field: 'score' },
          groups: [
            { name: 'the CD8 rows' },
            { name: 'CD4 Naive', band: [0, 0.5] },
          ],
          direction: 'greater',
        },
        [
          feat({ source: 'CD8 Memory', score: 4 }, 100),
          feat({ source: 'CD8 Naive', score: 3 }, 200),
          feat({ source: 'CD4 Naive', score: 99 }, 300),
        ],
      ),
    ).toMatchObject({
      verdict: 'contradicted',
      because: ['CD4 Naive is 99 here, outside the claimed 0 to 0.5'],
    })
  })

  test('F5 a duplicate row name is one row, not several', () => {
    expect(
      check(
        {
          id: 'f5',
          says: 'HP2 drops to 0',
          type: 'contrast',
          scope: {
            assembly: 'hg38',
            loc: 'chr1:1-1000',
            trackId: 'HG002_imprinted_5mC_smoothed',
            rows: { field: 'source', members: { HP2: ['HP2', 'HP2'] } },
          },
          value: { op: 'mean', field: 'score' },
          groups: [{ name: 'HP2', band: [0, 10] }, { name: 'HP1' }],
          direction: 'less',
        },
        [
          feat({ source: 'HP2', score: 90 }, 100),
          feat({ source: 'HP1', score: 50 }, 200),
        ],
      ),
    ).toMatchObject({
      verdict: 'contradicted',
      because: [
        'HP2 is 90 here, outside the claimed 0 to 10',
        'HP2 is 90 and HP1 is 50, so HP2 is not below HP1',
      ],
    })
  })
})

describe('the window is a window', () => {
  const b = (score: number, at: number, span: number) =>
    feat({ source: 'Naive B', score }, at, span, 'chr11')
  const atWindow: PresenceClaim = {
    id: 'g1',
    says: 'MS4A1 opens only in the B rows',
    type: 'presence',
    scope: {
      assembly: 'hg38',
      loc: 'chr11:60,455,000-60,456,500',
      trackId: 'pbmc5k_scatac_pseudobulk_hg38',
      rows: { field: 'source', members: { 'the B rows': ['Naive B'] } },
    },
    holds: [{ type: 'filter', expr: 'jexl:get(feature,"score") >= 2' }],
    level: { op: 'max', field: 'score' },
    present: ['the B rows'],
    absent: [],
  }

  test('G1 a row whose every feature runs past an edge decided nothing', () => {
    const out = check(atWindow, [b(9.5, 60456499, 50000)])
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats.join(' ')).toContain('runs past an edge')
    expect(out.derived!.window!['Naive B']).toEqual({
      inside: 0,
      overhanging: 1,
      outside: 0,
    })
  })

  test('an overhang beside features inside the window is reported, not refused', () => {
    const out = check(atWindow, [b(9.5, 60455100, 200), b(3, 60456499, 50000)])
    expect(out.verdict).toBe('confirmed')
    expect(out.assumes.join(' ')).toContain('Naive B 1 of 2')
  })

  test('G2 features that do not overlap the window at all cannot confirm', () => {
    const out = check(
      {
        id: 'g2',
        says: 'at the SNRPN promoter HP2 drops to 0',
        type: 'contrast',
        scope: {
          assembly: 'hg38',
          loc: 'chr15:24,954,888-24,955,907',
          trackId: 'HG002_imprinted_5mC_smoothed',
          rows: { field: 'source' },
        },
        value: { op: 'mean', field: 'score' },
        groups: [{ name: 'HP2', band: [0, 10] }, { name: 'HP1' }],
        direction: 'less',
      },
      [
        feat({ source: 'HP2', score: 7 }, 31000000, 100, 'chr15'),
        feat({ source: 'HP1', score: 91 }, 31000000, 100, 'chr15'),
      ],
    )
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats.join(' ')).toContain('do not overlap')
  })

  test("a file's own refName spelling is the same sequence", () => {
    const out = checkClaim(
      {
        ...presence,
        scope: {
          ...presence.scope,
          loc: 'Chr1:1-1000',
        },
        where: [],
        present: ['b1'],
        absent: [],
      },
      {
        loc: 'Chr1:1-1000',
        region: {
          refName: 'Chr1',
          refNames: ['Chr1', '6909_Chr1'],
          start: 0,
          end: 1000,
          resolved: true,
        },
        features: [
          feat(
            { sample: 'b1', state: 'present', name: 'g1' },
            100,
            10,
            '6909_Chr1',
          ),
        ],
      },
      grammar,
    )
    expect(out.verdict).toBe('confirmed')
  })
})

describe('an op that cannot read its own input', () => {
  test('G3 a weighted mean that dropped points is not the window s number', () => {
    const out = check(
      {
        id: 'g3',
        says: 'at the SNRPN promoter HP2 drops to 0',
        type: 'contrast',
        scope: {
          assembly: 'hg38',
          loc: 'chr15:1-100000',
          trackId: 'HG002_imprinted_5mC_smoothed',
          rows: { field: 'source' },
        },
        value: { op: 'mean', field: 'score', weight: 'n_valid_cov' },
        groups: [
          { name: 'HP2', band: [0, 10] },
          { name: 'HP1', band: [40, 100] },
        ],
        direction: 'less',
      },
      [
        feat({ source: 'HP2', score: 95 }, 100, 10, 'chr15'),
        feat({ source: 'HP2', score: 92 }, 200, 10, 'chr15'),
        feat({ source: 'HP2', score: 2, n_valid_cov: 1 }, 400, 10, 'chr15'),
        feat({ source: 'HP1', score: 55, n_valid_cov: 30 }, 100, 10, 'chr15'),
      ],
    )
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats.join(' ')).toContain('HP2 1 of 3')
    expect(out.derived!.counted).toMatchObject({ HP2: 1, HP1: 1 })
  })

  test('G4 the refusal counts features, and says so', () => {
    const out = check(
      {
        id: 'g4',
        says: 'HP2 is below HP1',
        type: 'contrast',
        scope: {
          assembly: 'hg38',
          loc: 'chr15:1-100000',
          trackId: 't',
          rows: { field: 'source' },
        },
        value: { op: 'mean', field: 'score' },
        groups: [{ name: 'HP2' }, { name: 'HP1', band: [0, 1] }],
        direction: 'less',
      },
      [
        feat({ source: 'HP1', score: 0.5 }, 100, 10, 'chr15'),
        feat({ source: 'HP2', score: 'n/a' }, 100, 10, 'chr15'),
        feat({ source: 'HP2', score: 'n/a' }, 200, 10, 'chr15'),
      ],
    )
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats.join(' ')).toContain(
      'of the 2 subject features the window left it, the op could read 0',
    )
  })

  test('G5 a carrier the grammar filed under its catch-all still defeats only', () => {
    expect(
      check(
        {
          id: 'g5',
          says: 'MS4A1 opens only in the B rows',
          type: 'presence',
          scope: {
            assembly: 'hg38',
            loc: 'chr11:1-100000',
            trackId: 'pbmc5k_scatac_pseudobulk_hg38',
            rows: {
              field: 'source',
              members: { 'the B rows': ['Naive B'] },
            },
          },
          holds: [{ type: 'filter', expr: 'jexl:get(feature,"score") >= 2' }],
          level: { op: 'max', field: 'score' },
          present: ['the B rows'],
          absent: [],
          only: ['the B rows'],
        },
        [
          feat({ source: 'Naive B', score: 9.5 }, 100, 10, 'chr11'),
          feat({ score: 8.8 }, 200, 10, 'chr11'),
        ],
      ),
    ).toMatchObject({
      verdict: 'contradicted',
      because: [
        '(no source) holds it too, where the claim says only the B rows does',
      ],
    })
  })
})

describe("an author's cutoff", () => {
  const atCutoff = (
    scores: Record<string, number>,
    cutoff = 2,
  ): PresenceClaim => ({
    id: 'cut',
    says: 'opens only in the B rows',
    type: 'presence',
    scope: {
      assembly: 'hg38',
      loc: 'chr11:1-100000',
      trackId: 't',
      rows: {
        field: 'source',
        members: { 'the B rows': Object.keys(scores).slice(0, 1) },
      },
    },
    holds: [{ type: 'filter', expr: `jexl:get(feature,"score") >= ${cutoff}` }],
    level: { op: 'max', field: 'score' },
    present: ['the B rows'],
    absent: [],
    only: ['the B rows'],
  })
  const rows = (scores: Record<string, number>) =>
    Object.entries(scores).map(([source, score], i) =>
      feat({ source, score }, 100 + i * 20, 10, 'chr11'),
    )

  test('holdsCutoffs reads every number the filter compares against', () => {
    expect(holdsCutoffs(atCutoff({ a: 1 }))).toEqual([2])
  })

  test('a cutoff with no level says nothing about what it separated', () => {
    const claim = atCutoff({ a: 9, b: 0.5 })
    const out = check({ ...claim, level: undefined }, rows({ a: 9, b: 0.5 }))
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats.join(' ')).toContain('names no level')
  })

  test('an order of magnitude between the rows it separates is the data talking', () => {
    const out = check(atCutoff({ a: 9, b: 0.5 }), rows({ a: 9, b: 0.5 }))
    expect(out.verdict).toBe('confirmed')
    expect(out.assumes.join(' ')).toContain('a 9, b 0.5')
  })

  test(`a step under ${LEAST_SEPARATION}x is the cutoff talking`, () => {
    const out = check(
      atCutoff({ a: 2.531, b: 2.466 }, 2.5),
      rows({ a: 2.531, b: 2.466 }),
    )
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats.join(' ')).toContain('a step of 1.03x')
  })
})

describe('contrast', () => {
  const contrast: ContrastClaim = {
    id: 'test-contrast',
    says: 'HP2 drops to 0 while HP1 sits near 50%',
    type: 'contrast',
    scope: {
      assembly: 'hg38',
      loc: 'chr1:1-1000',
      trackId: 'a-track',
      rows: { field: 'source' },
    },
    value: { op: 'mean', field: 'score' },
    groups: [
      { name: 'HP2', band: [0, 5] },
      { name: 'HP1', band: [35, 65] },
    ],
    direction: 'less',
  }
  const cpg = (source: string, score: number, at: number) =>
    feat({ source, score }, at)

  test('confirms two bands and their order, and prints the margins', () => {
    const out = check(contrast, [
      cpg('HP1', 48, 100),
      cpg('HP1', 52, 200),
      cpg('HP2', 0, 300),
      cpg('HP2', 2, 400),
    ])
    expect(out).toMatchObject({
      verdict: 'confirmed',
      derived: { reduced: { HP1: 50, HP2: 1 } },
    })
    expect(out.assumes.join(' ')).toContain('inside the claimed 0 to 5 by 1')
  })

  test('contradicts a band the recomputed value misses, and names it', () => {
    expect(
      check(contrast, [
        cpg('HP1', 48, 100),
        cpg('HP1', 52, 200),
        cpg('HP2', 90, 300),
        cpg('HP2', 92, 400),
      ]),
    ).toMatchObject({
      verdict: 'contradicted',
      because: [
        'HP2 is 91 here, outside the claimed 0 to 5',
        'HP2 is 91 and HP1 is 50, so HP2 is not below HP1',
      ],
    })
  })

  test('a weighted mean follows the grammar aggregate, not a plain average', () => {
    const out = check(
      {
        ...contrast,
        value: { op: 'mean', field: 'score', weight: 'cov' },
        groups: [
          { name: 'HP2', band: [0, 5] },
          { name: 'HP1', band: [80, 95] },
        ],
      },
      [
        feat({ source: 'HP1', score: 100, cov: 90 }, 100),
        feat({ source: 'HP1', score: 10, cov: 10 }, 200),
        feat({ source: 'HP2', score: 0, cov: 50 }, 300),
      ],
    )
    expect(out).toMatchObject({
      verdict: 'confirmed',
      derived: { reduced: { HP1: 91 } },
    })
  })

  test('J1 a band open at both ends asserts nothing', () => {
    const out = check(
      {
        ...contrast,
        direction: undefined,
        groups: [{ name: 'HP2', band: [null, null] }, { name: 'HP1' }],
      },
      [cpg('HP2', 99, 100), cpg('HP1', 1, 200)],
    )
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats).toContain(
      'HP2 carries a band open at both ends, which admits every value',
    )
  })

  test('a contrast asserting neither band nor order is not-checkable', () => {
    expect(
      check(
        {
          ...contrast,
          direction: undefined,
          groups: [{ name: 'HP2' }, { name: 'HP1' }],
        },
        [cpg('HP1', 48, 100), cpg('HP2', 0, 200)],
      ),
    ).toMatchObject({
      verdict: 'not-checkable',
      caveats: [
        'the claim gives neither a band for a group nor an order between them',
      ],
    })
  })

  test('H3 a one-member group is one row', () => {
    expect(
      check(
        {
          ...contrast,
          scope: {
            ...contrast.scope,
            rows: { field: 'source', members: { 'the HP2 lane': ['HP2'] } },
          },
          groups: [
            { name: 'the HP2 lane', band: [0, 10] },
            { name: 'HP1', band: [80, 100] },
          ],
        },
        [cpg('HP2', 7, 100), cpg('HP1', 91, 200)],
      ).verdict,
    ).toBe('confirmed')
  })

  test('D a members entry that shadows a real row is not-checkable', () => {
    const out = check(
      {
        ...contrast,
        scope: {
          ...contrast.scope,
          rows: { field: 'source', members: { HP1: ['HP2'] } },
        },
        groups: [
          { name: 'HP1', band: [0, 10] },
          { name: 'HP2', band: [0, 10] },
        ],
        direction: undefined,
      },
      [cpg('HP2', 7, 100), cpg('HP1', 91, 200)],
    )
    expect(out.verdict).toBe('not-checkable')
    expect(out.caveats.join(' ')).toContain('maps HP1 to other rows')
  })
})

// `run.ts` needs a built jbrowse-web and the network, so these are what CI can
// hold: the shapes a claim must have before a run is worth starting.
describe('the fixture corpus', () => {
  test('every id is unique', () => {
    const ids = FIXTURES.map(f => f.claim.id)
    expect(ids).toEqual([...new Set(ids)])
  })

  test('every says is a sentence and every from names its source', () => {
    for (const { claim, from } of FIXTURES) {
      expect(claim.says.length).toBeGreaterThan(10)
      expect(from.length).toBeGreaterThan(10)
    }
  })

  test('a numeric holds carries the level that audits it', () => {
    for (const { claim } of FIXTURES) {
      if (claim.type === 'presence' && holdsCutoffs(claim).length > 0) {
        expect([claim.id, claim.level?.op]).not.toEqual([claim.id, undefined])
      }
    }
  })

  test('no band is open at both ends and no member list is empty', () => {
    for (const { claim } of FIXTURES) {
      if (claim.type === 'contrast') {
        for (const group of claim.groups) {
          expect(group.band ?? [0, null]).not.toEqual([null, null])
        }
      }
      for (const spec of Object.values(claim.scope.rows.members ?? {})) {
        expect(Array.isArray(spec) ? spec.length : 1).toBeGreaterThan(0)
      }
    }
  })

  test('the methylation track still comes from the tutorial it cites', () => {
    const methylation = FIXTURES.filter(f => f.setup)
    expect(methylation.length).toBeGreaterThan(0)
    for (const fixture of methylation) {
      expect(fixture.setup).toContain('HG002_imprinted_5mC_smoothed')
      expect(fixture.setup).toContain('jbrowse.org/demos/methylation')
    }
  })
})
