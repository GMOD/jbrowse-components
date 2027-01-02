import { readFileSync } from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'

import { runTransforms } from '../../packages/core/src/util/featureTransforms.ts'
import createJexlInstance from '../../packages/core/src/util/jexl.ts'
import SimpleFeature from '../../packages/core/src/util/simpleFeature.ts'
import { checkClaim, parseLoc } from './check.ts'
import { claimProblems } from './claimProblems.ts'
import { asker } from './fieldTests.ts'
import { FIXTURES, docs } from './fixtures.ts'
import { told } from './text.ts'
import { basesOf, basesShared, placesOf, windowFit } from './window.ts'

import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type { Grammar } from './check.ts'
import type {
  Claim,
  ContrastClaim,
  PresenceClaim,
  RowsSpec,
  Verdict,
} from './claim.ts'

const grammar: Grammar = { runTransforms, jexl: createJexlInstance() }

let made = 0
function feat(
  fields: Record<string, unknown>,
  start = 100,
  end = 900,
  refName = 'chr1',
): Feature {
  return new SimpleFeature({
    uniqueId: `f${made++}`,
    refName,
    start,
    end,
    ...fields,
  })
}
const score = (source: string, value: unknown, start?: number, end?: number) =>
  feat({ source, score: value }, start, end)
const state = (source: string, value?: string, start?: number, end?: number) =>
  feat({ source, state: value }, start, end)
/** One base each, spread over the window. */
const sites = (source: string, values: number[], from = 100) =>
  values.map((v, i) => {
    const at = from + i * Math.floor(850 / values.length)
    return score(source, v, at, at + 1)
  })

function check(claim: Claim, features: readonly Feature[]) {
  return checkClaim(claim, { loc: claim.scope.loc, features }, grammar)
}

const scope = (rows: Partial<RowsSpec> = {}, loc = 'chr1:1-1000') => ({
  assembly: 'hg38',
  loc,
  trackId: 'a-track',
  rows: { field: 'source', ...rows },
})
const presence = (
  more: Partial<PresenceClaim>,
  rows?: Partial<RowsSpec>,
  loc?: string,
): PresenceClaim => ({
  id: 'p',
  says: 'only the B rows have it',
  type: 'presence',
  scope: scope(rows, loc),
  holds: { field: 'score', atLeast: 2 },
  present: [],
  absent: [],
  ...more,
})
const contrast = (
  more: Partial<ContrastClaim>,
  rows?: Partial<RowsSpec>,
  loc?: string,
): ContrastClaim => ({
  id: 'c',
  says: 'A is above B',
  type: 'contrast',
  scope: scope(rows, loc),
  value: { op: 'mean', field: 'score' },
  groups: [{ name: 'A' }, { name: 'B' }],
  direction: 'greater',
  ...more,
})

/** Refused or undecided, for a reason holding `said`, and contradicting nothing. */
function expectRefused(out: Verdict, said: string) {
  expect([out.verdict, out.because]).toEqual(['not-checkable', []])
  expect(out.reason).toContain(said)
}

const PRESENT = { field: 'state', is: ['present'] }

describe('a read that failed', () => {
  test.each(FIXTURES.map(f => [f.claim.id, f] as const))(
    '%s does not pass on it',
    (_, { claim, expect: wanted }) => {
      const refused = 'the read failed: HTTP 404'
      const out = checkClaim(
        claim,
        { loc: claim.scope.loc, features: [], refused },
        grammar,
      )
      expect(out).toMatchObject({ verdict: 'read-failed', reason: refused })
      expect(out.verdict).not.toBe(wanted)
    },
  )
})

describe('a claim that asks nothing this checker reads is refused', () => {
  const p = presence({ present: ['A'] })
  const c = contrast({})
  const holds = (test: unknown) => ({ ...p, holds: test })
  const filter = (expr: string) => [{ type: 'filter', expr: `jexl:${expr}` }]

  test.each([
    ['an unknown type', { ...c, type: 'contrst' }, 'type is "contrst"'],
    ['a misspelt assertion', { ...p, onli: ['A'] }, 'does not know, onli'],
    ['a misspelt scope', { ...p, scope: { ...p.scope, row: {} } }, 'row'],
    ['a missing list', { ...p, absent: undefined }, 'absent'],
    ['a string for a list', { ...p, present: 'A' }, 'a list of names, not "A"'],
    ['a string for only', { ...p, only: 'XX' }, 'only to be a list of names'],
    ['a null only', { ...p, only: null }, 'not null'],
    ['no row named', { ...p, present: [] }, 'names no row'],
    ['groups as strings', { ...c, groups: ['A', 'B'] }, 'two groups'],
    ['three groups', { ...c, groups: [...c.groups, { name: 'C' }] }, 'two'],
    ['an unknown direction', { ...c, direction: 'above' }, 'greater or less'],
    [
      'neither band nor order',
      { ...c, direction: undefined },
      'neither a band',
    ],
    ...[[9, 1], [null, null], [1], ['1', 2]].map(
      band =>
        [
          `the band ${JSON.stringify(band)}`,
          { ...c, groups: [{ name: 'A', band }, { name: 'B' }] },
          'a low and a high end',
        ] as const,
    ),
    ['a sum', { ...c, value: { op: 'sum', field: 'score' } }, 'mean, min or'],
    ['a count', { ...c, value: { op: 'count' } }, 'mean, min or max'],
    [
      'an expression for a field',
      { ...c, value: { op: 'mean', field: 'jexl:feature.score' } },
      'no expression',
    ],
    [
      'an expression for a weight',
      { ...c, value: { op: 'mean', field: 'score', weight: 'jexl:1' } },
      'no expression',
    ],
    [
      'an empty group',
      { ...p, scope: scope({ members: { A: [] } }) },
      'a list of rows',
    ],
    [
      'a match that is no pattern',
      { ...p, scope: scope({ covers: { match: '(' } }) },
      'regular expression',
    ],
    // `holds` and `where` are one test each of one field
    [
      'an expression',
      holds(filter('feature.score >= 2')),
      'has to be one test',
    ],
    ['a negation', holds(filter('!feature.state')), 'has to be one test'],
    ['truthiness', holds(filter('feature.score')), 'has to be one test'],
    [
      'noneOf',
      holds([
        { type: 'filter', predicates: [{ field: 'state', noneOf: ['x'] }] },
      ]),
      'has to be one test',
    ],
    ['no test', holds([]), 'has to be one test'],
    [
      'several tests',
      holds([PRESENT, { field: 'score', atLeast: 2 }]),
      'has to be one test',
    ],
    [
      'two bounds',
      holds({ field: 'score', atLeast: 2, atMost: 5 }),
      'has to be one test',
    ],
    ['a null bound', holds({ field: 'score', atLeast: null }), 'not null'],
    ['a text bound', holds({ field: 'score', atLeast: '9' }), 'not "9"'],
    ['a cutoff of 0', holds({ field: 'score', atLeast: 0 }), 'above 0'],
    ['no values', holds({ field: 'state', is: [] }), 'a list of values'],
    ['a fraction', holds({ field: 'score', is: [0.5] }), 'a whole number'],
    ['anywhere false', holds({ ...PRESENT, anywhere: false }), 'to be true'],
    [
      'anywhere on a cutoff',
      holds({ field: 'score', atMost: 2, anywhere: true }),
      'does not know, anywhere',
    ],
    [
      'anywhere in where',
      { ...p, where: [{ ...PRESENT, anywhere: true }] },
      'takes no anywhere',
    ],
    ['no copies', holds({ copies: 0 }), '1 or more'],
    ['copies as text', holds({ copies: '1' }), '1 or more'],
    ['a genotype in where', { ...p, where: [{ copies: 1 }] }, 'where'],
    ['GT as text', holds({ field: 'GT', is: ['x'] }), 'no genotype'],
    ['GT by a path', holds({ field: 'GT.0', is: ['x'] }), 'no genotype'],
    [
      'GT as text in where',
      { ...p, where: [{ field: 'GT', is: ['x'] }] },
      'no genotype',
    ],
    [
      'a genotype by another name',
      holds({ field: 'call', is: ['0|1'] }),
      'no genotype',
    ],
    ['a where that is no list', { ...p, where: PRESENT }, 'a list of tests'],
  ] as const)('%s', (_, claim, said) => {
    expectRefused(
      check(claim as unknown as Claim, [score('A', 9), score('B', 0.1)]),
      said,
    )
  })
})

describe('presence', () => {
  const ab = [state('A', 'present'), state('B', 'absent')]

  test('confirms and contradicts each way of saying it, with what was read', () => {
    const say = (more: Partial<PresenceClaim>) =>
      check(presence({ holds: PRESENT, ...more }), ab)
    expect(say({ present: ['A'], absent: ['B'], only: ['A'] })).toMatchObject({
      verdict: 'confirmed',
      derived: {
        rows: {
          A: { state: 'carries', reads: 'present', bases: 800 },
          B: { state: 'lacks', reads: 'absent', bases: 800 },
        },
      },
    })
    expect(say({ present: ['B'] }).because).toEqual([
      'B: reads absent, where the claim says B carries it',
    ])
    expect(say({ absent: ['A'] }).because).toEqual([
      'A: reads present, where the claim says A lacks it',
    ])
    expect(say({ only: ['B'] }).because).toEqual([
      'B: reads absent, where the claim says B is among the only ones to carry it',
      'A: reads present, where the claim says only B carries it',
    ])
  })

  test('only confines the carriers where present would demand every member', () => {
    const rows = { members: { clade: ['A', 'B'] } }
    const features = [...ab, state('C', 'absent')]
    const claim = { holds: PRESENT, only: ['clade'] }
    expect(check(presence(claim, rows), features).verdict).toBe('confirmed')
    expect(
      check(presence({ ...claim, present: ['clade'] }, rows), features).verdict,
    ).toBe('contradicted')
  })

  test('each group named in only needs a carrier of its own', () => {
    expect(
      check(presence({ only: ['A', 'B'] }), [
        score('A', 9),
        score('B', 0.1),
        score('C', 0.1),
      ]).because,
    ).toEqual([
      'B: reads 0.1, where the claim says B is among the only ones to carry it',
    ])
  })

  test('the rows a group took are printed, and only needs a row outside it', () => {
    const features = [score('B naive', 9), score('CD4 PBMC', 9), score('N', 0)]
    const say = (match: string) =>
      check(presence({ only: ['B'] }, { members: { B: { match } } }), features)
    expect(say('B').assumes).toContain(
      'the claim, and nothing in the data, says B is B naive, CD4 PBMC',
    )
    expect(say('^B').verdict).toBe('contradicted')
    expectRefused(say(''), 'no row here is outside B')
    expectRefused(say('^Q'), 'no row here is one of B')
  })

  test('a range that leaves out a row the claim names is refused', () => {
    const features = ['C1', 'C2', 'C3'].map((row, i) =>
      state(row, i < 2 ? 'present' : 'absent'),
    )
    const members = { Collies: { match: '^C' } }
    const say = (covers: string[]) =>
      check(
        presence({ holds: PRESENT, present: ['Collies'] }, { members, covers }),
        features,
      )
    expectRefused(say(['C1', 'C2']), 'leave out C3, which it names')
    expect(say(['C1', 'C2', 'C3']).verdict).toBe('contradicted')
  })

  test('a row the claim covers and the window does not hold is undecided', () => {
    const claim = presence(
      { holds: PRESENT, only: ['A'] },
      { covers: ['A', 'B', 'C'] },
    )
    expectRefused(check(claim, ab), 'C: a-track has no such row')
  })

  test('a carrier the claim does not cover is named, and leaves only open', () => {
    const say = (more: Partial<PresenceClaim>) =>
      check(presence({ holds: PRESENT, ...more }, { covers: ['A', 'B'] }), [
        ...ab,
        state('D', 'present'),
      ])
    const out = say({ present: ['A'], absent: ['B'] })
    expect(out.verdict).toBe('confirmed')
    expect(out.assumes.join(' ')).toContain('not counted: D: reads present')
    expectRefused(say({ only: ['A'] }), 'carrying it too: D: reads present')
    expect(say({ only: ['B'] }).verdict).toBe('contradicted')
  })

  test('a carrier the file gives no row name still defeats only', () => {
    for (const source of [undefined, null, '']) {
      expect(
        check(presence({ only: ['A'] }), [
          score('A', 9),
          feat({ source, score: 9 }),
        ]).because,
      ).toEqual([
        '(no source): reads 9, where the claim says only A carries it',
      ])
    }
  })

  test('what the claim left the checker to settle is said', () => {
    const claim = presence({ holds: PRESENT, present: ['A'] })
    const settled = (out: Verdict) => out.assumes.slice(0, -2)
    expect(settled(check(claim, ab))).toEqual([
      'the window chr1:1-1000 was parsed from the claim, so no refName alias was applied',
      'the claim gives no row range, so it was judged against the 2 rows this window held: A, B',
    ])
    const region = { refName: 'chr1', start: 0, end: 1000, resolved: true }
    expect(
      settled(
        checkClaim(
          presence({ holds: PRESENT, present: ['A'] }, { covers: ['A', 'B'] }),
          { loc: 'chr1:1-1000', region, features: ab },
          grammar,
        ),
      ),
    ).toEqual([])
  })

  test('a name given to other rows, or put on both sides, is refused', () => {
    const say = (members: Record<string, string[]>) =>
      check(
        presence(
          { holds: PRESENT, present: ['g'], absent: ['B'] },
          { members },
        ),
        ab,
      )
    expectRefused(say({ g: ['A'], B: ['A'] }), 'B is a row here')
    expectRefused(say({ g: ['A', 'B'] }), 'puts B on both sides')
  })

  test('one undecided row hides no contradiction by another', () => {
    const out = check(presence({ present: ['A', 'Q'], absent: ['B'] }), [
      score('A', 9),
      score('B', 9),
    ])
    expect(out.verdict).toBe('contradicted')
    expect(out.caveats.join(' ')).toContain('Q: a-track has no such row')
  })

  test('a claim nothing was read for', () => {
    expectRefused(check(presence({ only: ['A'] }), []), 'answered no features')
    expectRefused(
      check(presence({ only: ['A'] }, {}, 'chr1'), ab),
      'nothing could resolve chr1',
    )
  })
})

test('a verdict says what the claim asked for', () => {
  const asks = (claim: Claim) =>
    check(claim, [
      feat({ source: 'A', score: 9, cov: 1, GT: ['1'], ALT: ['T'] }),
      feat({ source: 'B', score: 9, cov: 1, GT: ['0'], ALT: ['T'] }),
    ]).assumes.find(line => line.startsWith('the claim asks for'))
  const holds = (test: PresenceClaim['holds']) =>
    asks(presence({ holds: test, present: ['A'] }))
  const value = (test: ContrastClaim['value']) =>
    asks(contrast({ value: test }))
  expect([
    holds({ field: 'score', atLeast: 2 }),
    holds({ field: 'score', atMost: 20 }),
    holds({ field: 'score', is: [9] }),
    holds({ copies: 1 }),
    holds({ copies: 2 }),
    value({ op: 'mean', field: 'score' }),
    value({ op: 'mean', field: 'score', weight: 'cov' }),
    value({ op: 'max', field: 'score' }),
    asks(
      contrast({
        where: [
          { field: 'cov', atMost: 2 },
          { field: 'source', is: ['A', 'B'] },
        ],
      }),
    ),
  ]).toEqual(
    [
      'score at least 2 somewhere',
      'score at most 20',
      'score 9',
      'GT with at least 1 ALT copy',
      'GT with at least 2 ALT copies',
      'the mean of score per base',
      'the mean of score per base, times cov',
      'the max of score',
      'the mean of score per base, of features with cov at most 2 and source A or B',
    ].map(text => `the claim asks for ${text}`),
  )
})

describe('a category', () => {
  const ab = [state('A', 'present'), state('B', 'absent')]

  test('no feature holds is refused, with the ones they do', () => {
    const typo = { field: 'state', is: ['Present'] }
    expectRefused(
      check(presence({ holds: typo, absent: ['A'] }), ab),
      'no feature here has the state Present: it reads absent, present',
    )
    expectRefused(
      check(presence({ holds: PRESENT, where: [typo], absent: ['A'] }), ab),
      'has the state Present',
    )
    expectRefused(
      check(
        presence({ holds: { field: 'stat', is: ['x'] }, absent: ['A'] }),
        ab,
      ),
      'none has one',
    )
  })

  test.each([
    undefined,
    null,
    [],
    [undefined],
    ...' |.|-|?|NA|n/a|nan|None|null|Unknown|no_call|MISSING| NA '.split('|'),
  ])('%j is no value, and decides nothing', value => {
    for (const more of [{ present: ['C'] }, { absent: ['C'] }]) {
      expectRefused(
        check(presence({ holds: PRESENT, ...more }), [
          ...ab,
          feat({ source: 'C', state: value }),
        ]),
        'C: reads no state',
      )
    }
  })

  test.each([
    [['DEL', 'INS']],
    ['DEL,INS'],
    ['INS;DEL'],
    ['DEL:ME'],
    ['INS|DEL'],
    ['<DEL>'],
    ['del/ins'],
  ])('%j neither is a DEL nor lacks one', type => {
    const holds = { field: 'type', is: ['DEL'] }
    for (const more of [{ present: ['X'] }, { absent: ['X'] }]) {
      expectRefused(
        check(presence({ holds, ...more }), [
          feat({ source: 'X', type }),
          feat({ source: 'Y', type: 'DEL' }),
        ]),
        'which holds a value the claim lists',
      )
    }
  })

  test('is matched whole, whatever characters it has', () => {
    const say = (listed: string, other: string) =>
      check(
        presence({
          holds: { field: 'state', is: [listed] },
          present: ['A'],
          absent: ['B'],
        }),
        [state('A', ` ${listed} `), state('B', other)],
      )
    expect(say('<DEL>', '<INS>').verdict).toBe('confirmed')
    expect(say('Chow Chow', 'Kai Ken').verdict).toBe('confirmed')
    expect(say('DEL', 'DEL-like').verdict).toBe('confirmed')
    expect(say('a', 'no_call_a').verdict).toBe('confirmed')
    expectRefused(say('Chow Chow', 'Chow Chow hap1'), 'B: reads Chow Chow hap1')
    expectRefused(say('<DEL>', '<DEL:ME>'), 'B: reads <DEL:ME>')
  })

  test('a row holds beside another is undecided', () => {
    const copies = [
      state('A', 'present', 0, 600),
      state('A', 'absent', 600, 1000),
    ]
    for (const is of [['present'], ['absent']]) {
      for (const more of [{ present: ['A'] }, { absent: ['A'] }]) {
        expectRefused(
          check(presence({ holds: { field: 'state', is }, ...more }), copies),
          'on 1 of 2 features and',
        )
      }
    }
  })

  test('a whole number tells copy numbers apart that no cutoff could', () => {
    const cn = (source: string, n: number) => feat({ source, cn: n })
    const features = [cn('A', 5), cn('B', 4)]
    const say = (holds: PresenceClaim['holds'], more: Feature[] = []) =>
      check(presence({ holds, only: ['A'] }), [...features, ...more])
    expect(say({ field: 'cn', is: [5] }).verdict).toBe('confirmed')
    expectRefused(say({ field: 'cn', atLeast: 5 }), 'within 2x of the cutoff 5')
    // one above those listed may be one the author did not think of
    expectRefused(
      check(
        presence({ holds: { field: 'cn', is: [3, 4, 5] }, absent: ['X'] }),
        [...[3, 4, 5].map(n => cn(`r${n}`, n)), cn('X', 6)],
      ),
      'X: reads 6, above every cn the claim lists',
    )
    expectRefused(say({ field: 'cn', is: [5] }, [cn('C', 6)]), 'C: reads 6')
    // a row with both is neither, unless the claim says somewhere
    const mixed = [cn('A', 2), cn('A', 5), cn('B', 2)]
    const has = (n: number, anywhere?: true) =>
      check(
        presence({
          holds: { field: 'cn', is: [n], ...(anywhere ? { anywhere } : {}) },
          only: ['A'],
        }),
        mixed,
      )
    expectRefused(has(5), 'A: reads 5 on 1 of 2 features and 2 on another')
    expect(has(5, true).verdict).toBe('confirmed')
    expect(has(5, true).assumes).toContain('the claim asks for cn 5 somewhere')
    expect(has(2, true).verdict).toBe('contradicted')
    // but picks no value out of a field that measures
    expectRefused(say({ field: 'cn', is: [5] }, [cn('C', 4.5)]), 'cn measures')
  })

  test('a list from 0 up is of every loss, seen here or not', () => {
    const cn = (source: string, n: number) => feat({ source, cn: n })
    const loss = { field: 'cn', is: [0, 1] }
    const features = [cn('A', 1), cn('B', 2), cn('C', 6)]
    expect(
      check(presence({ holds: loss, only: ['A'] }), features).verdict,
    ).toBe('confirmed')
    expect(
      check(presence({ holds: loss, absent: ['B', 'C'] }), features).verdict,
    ).toBe('confirmed')
    expect(
      check(presence({ holds: loss, absent: ['A'] }), features).verdict,
    ).toBe('contradicted')
  })

  test('a number off the list is ruled out only where the list says so', () => {
    const say = (is: number[], n: number, anywhere?: true) =>
      check(
        presence({
          holds: { field: 'cn', is, ...(anywhere ? { anywhere } : {}) },
          absent: ['X'],
        }),
        [
          feat({ source: 'X', cn: n }),
          ...is.map(listed => feat({ source: 'Y', cn: listed })),
        ],
      )
    for (const [is, n] of [
      [[0, 1, 2], 6],
      [[0], 1],
      [[1, 0], 2],
      [[3, 4, 5], 2],
      [[2], 0],
    ] as const) {
      expect([is, n, say([...is], n).verdict]).toEqual([is, n, 'confirmed'])
    }
    for (const [is, n, said] of [
      [[0, 1, 3, 4], 6, 'above'],
      [[0, 5], 6, 'above'],
      [[1], 0, 'below'],
      [[-1], -2, 'below'],
      [[1, 2], 0, 'below'],
    ] as const) {
      expectRefused(say([...is], n), `X: reads ${n}, ${said} every cn`)
      expectRefused(say([...is], n, true), `X: reads ${n}, ${said} every cn`)
    }
  })

  test('somewhere is carried by one feature, and lacked by all of them', () => {
    const say = (...others: (string | undefined)[]) =>
      check(
        presence({
          holds: { field: 'state', is: ['Wolf'], anywhere: true },
          present: ['A'],
          absent: ['B'],
        }),
        [
          state('A', 'Dog', 0, 500),
          state('A', 'Wolf', 500, 700),
          ...others.map((v, i) => state('B', v, i * 400, i * 400 + 400)),
        ],
      )
    expect(say('Dog', 'Dog').verdict).toBe('confirmed')
    expect(say('Dog', 'Wolf').verdict).toBe('contradicted')
    expectRefused(say('Dog', undefined), 'B: reads no state')
  })

  test('the evidence counts every feature of a row', () => {
    const copies = [2, 2, 2, 3, 4, 5, 5, undefined].map((n, i) =>
      feat({ source: 'A', cn: n }, i * 100, i * 100 + 100),
    )
    const say = (holds: PresenceClaim['holds']) =>
      check(presence({ holds, present: ['A'] }), copies)
    expect(
      say({ field: 'cn', is: [2], anywhere: true }).assumes.at(-1),
    ).toContain('carries at 2 on 3 of 8 features')
    expect(say({ field: 'cn', is: [2] }).assumes.at(-1)).toContain(
      'undecided on 3 of 8 features',
    )
    expect(say({ field: 'cn', atLeast: 3 }).assumes.at(-1)).toContain(
      'of 8 features',
    )
    expect(say({ field: 'cn', is: [6] }).assumes.at(-1)).toContain(
      'of 8 features',
    )
  })

  test('a value spelt in another case is undecided', () => {
    for (const more of [{ only: ['A'] }, { absent: ['C'] }]) {
      expectRefused(
        check(presence({ holds: PRESENT, ...more }), [
          ...ab,
          state('C', 'Present'),
        ]),
        'C: reads Present, which holds a value the claim lists or spells it in another case',
      )
    }
  })

  test('of the subject is asked where the subject is', () => {
    const gene = (source: string, name: string | undefined, value: string) =>
      feat({ source, name, state: value })
    const say = (...features: Feature[]) =>
      check(
        presence({
          where: [{ field: 'name', is: ['g1'] }],
          holds: PRESENT,
          present: ['A'],
          absent: ['B'],
        }),
        [gene('A', 'g1', 'present'), ...features],
      )
    expect(say(gene('B', 'g1', 'absent')).verdict).toBe('confirmed')
    expectRefused(
      say(gene('B', 'g2', 'present')),
      'B: holds no feature the claim is about',
    )
    expectRefused(
      say(gene('B', 'g1', 'absent'), gene('B', undefined, 'present')),
      'reads no name and may not be the subject',
    )
  })
})

describe('a cutoff', () => {
  const say = (
    holds: PresenceClaim['holds'],
    A: unknown,
    B: unknown,
    more: Partial<PresenceClaim> = {},
  ) =>
    check(presence({ holds, present: ['A'], absent: ['B'], ...more }), [
      score('A', A),
      score('B', B),
    ])
  const above = { field: 'score', atLeast: 2 }

  test.each([
    [above, 4, 1],
    [above, '95', '0.5'],
    [above, 9, 0],
    [{ field: 'score', atMost: 10 }, 5, 20],
    [{ field: 'score', atMost: 10 }, 0, 90],
  ])('%j tells %s from %s', (holds, A, B) => {
    expect(say(holds, A, B).verdict).toBe('confirmed')
    expect(say(holds, B, A).verdict).toBe('contradicted')
  })

  test.each([
    [above, 3.99, 0.1, 'A: reads 3.99, within 2x of the cutoff 2'],
    [above, 9, 1.01, 'B: reads 1.01, within'],
    [above, 2.0001, 0.1, 'A: reads 2, within'],
    [{ field: 'score', atMost: 0.01 }, 0, 0.011, 'B: reads 0.011, within'],
    [above, undefined, 0.1, 'A: reads no score'],
    [above, 9, 'n/a', 'B: reads n/a, no number'],
    [above, 9, Infinity, 'no number'],
    [above, [0.1, 9], 0.1, 'A: reads 0.1,9, no number'],
  ])('%j leaves %s and %s open', (holds, A, B, said) => {
    expectRefused(say(holds, A, B), said)
  })

  test('reads the value of each row nearest to passing it', () => {
    const reads = (holds: PresenceClaim['holds']) =>
      ['A', 'B'].map(
        row =>
          check(presence({ holds, present: ['A'] }), [
            ...sites('A', [5, 9, 7]),
            ...sites('B', [40, 39, 41]),
          ]).derived!.rows[row]!.reads,
      )
    expect(reads({ field: 'score', atLeast: 50 })).toEqual([
      '9',
      '41, within 2x of the cutoff 50',
    ])
    expect(reads({ field: 'score', atMost: 2 })).toEqual(['5', '39'])
  })

  test('from above is of every feature of a row', () => {
    const low = { field: 'score', atMost: 20 }
    const one = [...sites('A', [95, 95, 95, 95]), score('A', 5, 900, 901)]
    for (const more of [{ present: ['A'] }, { absent: ['A'] }]) {
      expectRefused(
        check(presence({ holds: low, ...more }), one),
        'A: reads 5 on 1 of 5 features and 95 on another',
      )
    }
    expectRefused(
      check(presence({ holds: low, present: ['A'] }), sites('A', [5, 15, 5])),
      '15, within 2x of the cutoff 20 on another',
    )
    expect(
      check(presence({ holds: low, present: ['A'] }), sites('A', [5, 9, 5]))
        .verdict,
    ).toBe('confirmed')
  })

  test('a row within 2x of it contradicts nothing', () => {
    expectRefused(
      check(presence({ only: ['A'] }), [score('A', 9), score('Z', 2.0001)]),
      'Z: reads 2, within 2x',
    )
    expectRefused(
      check(presence({ present: ['A'] }), [score('A', 1.99)]),
      'A: reads 1.99, within 2x',
    )
  })

  test('in where is one like any other', () => {
    const claim = presence({
      where: [above],
      holds: { field: 'score', atLeast: 1 },
      present: ['A'],
    })
    expectRefused(
      check(claim, [score('A', 2.001)]),
      'within 2x of the cutoff 2 and may not be the subject',
    )
    expect(check(claim, [score('A', 9)]).verdict).toBe('confirmed')
  })
})

describe('a row that lacks it was looked at where others carry it', () => {
  const claim = presence({ present: ['A'], absent: ['B'] })
  const a = score('A', 9, 10, 990)

  test('over most of the bases', () => {
    expectRefused(
      check(claim, [a, score('B', 0.01, 5, 11)]),
      'B: measured on 1 of the 980 bp A carries it on',
    )
    expect(check(claim, [a, score('B', 0.01, 0, 500)]).verdict).toBe(
      'confirmed',
    )
  })

  test('of each row that carries it, on the features that do', () => {
    const say = (...features: Feature[]) =>
      check(presence({ absent: ['B'] }), features)
    const b = score('B', 0.1, 0, 500)
    // 500 of the 700 bp, and none of the peak
    expectRefused(
      say(b, score('A', 5, 0, 500), score('A', 9, 600, 800)),
      '0 of the 200 bp A peaks on',
    )
    expectRefused(
      say(b, score('A', 0.5, 0, 500), score('A', 9, 600, 800)),
      '0 of the 200 bp A carries it on',
    )
    expectRefused(
      say(b, score('A', 9, 0, 500), score('C', 9, 600, 800)),
      '0 of the 200 bp C carries it on',
    )
  })

  test('absent and only are as strict, on a category too', () => {
    const features = [
      feat({ source: 'X', type: 'SNV' }, 5, 6),
      feat({ source: 'Y', type: 'DEL' }),
    ]
    const holds = { field: 'type', is: ['DEL'] }
    for (const more of [{ absent: ['X'] }, { only: ['Y'] }]) {
      expectRefused(
        check(presence({ holds, ...more }), features),
        'X: measured',
      )
    }
  })

  test('and over enough of the window where none does', () => {
    const say = (...features: Feature[]) =>
      check(presence({ absent: ['B'] }), features)
    // three records side by side are one place
    expectRefused(
      say(...[0, 1, 2].map(at => score('B', 0.1, at, at + 1))),
      "measured at 1 place over 3 bp, spanning 3 of the window's 1000 bp",
    )
    expectRefused(
      say(...[10, 20, 30].map(at => score('B', 0.1, at, at + 1))),
      'measured at 3 places over 3 bp, spanning 21 of',
    )
    expect(say(...sites('B', [0.1, 0.1, 0.1])).verdict).toBe('confirmed')
    expect(say(score('B', 0.1, 0, 500)).verdict).toBe('confirmed')
    // a low value missing is as thin as a high one
    expectRefused(
      check(
        presence({
          holds: { field: 'score', atMost: 20 },
          absent: ['B'],
        }),
        [score('B', 95, 10, 11)],
      ),
      'measured at 1 place over 1 bp',
    )
  })

  test('and a carrier says how little it rests on', () => {
    const out = check(presence({ present: ['A'] }), [
      ...sites('A', [0, 0, 0, 0]),
      score('A', 9, 700, 701),
    ])
    expect(out.verdict).toBe('confirmed')
    expect(out.assumes).toContain(
      "of the window's 1000 bp: A: carries at 9 on 1 of 5 features at 1 place, 1 bp",
    )
  })
})

describe('a genotype', () => {
  test.each([
    ['0/0', false, false],
    ['0|0', false, false],
    ['0', false, false],
    ['0/1', true, false],
    ['1|0', true, false],
    ['1', true, false],
    ['1/1', true, true],
    ['1|1', true, true],
    ['0/0/1/1', true, true],
    ['0/0/0/1', true, false],
    ['./.', undefined, undefined],
    ['.', undefined, undefined],
    ['0/.', undefined, false],
    ['./1', true, undefined],
    ['0/0/.', undefined, false],
    ['0/2', undefined, false],
    ['1/2', true, undefined],
    ['2/2', undefined, undefined],
    ['NA', undefined, undefined],
  ])('%s holds one copy: %s, two: %s', (gt, one, two) => {
    // the second ALT is another record's deletion, so a 2 is uncalled here
    const call = feat({ GT: [gt], ALT: ['T', '*'] })
    expect([1, 2].map(copies => asker({ copies })(call).holds)).toEqual([
      one,
      two,
    ])
  })

  const record = (
    calls: Record<string, string>,
    ALT = ['<DEL>'],
    start = 100,
  ) =>
    feat(
      {
        ALT,
        samples: Object.fromEntries(
          Object.entries(calls).map(([name, gt]) => [name, { GT: [gt] }]),
        ),
      },
      start,
    )
  const dogs = (more: Partial<PresenceClaim>) =>
    presence({ holds: { copies: 1 }, ...more }, { flatten: 'samples' })

  test('a no-call neither carries it nor lacks it', () => {
    const features = [record({ A: '1/1', B: './.', C: '0/0' })]
    for (const more of [
      { only: ['A'] },
      { present: ['B'] },
      { absent: ['B'] },
    ]) {
      expectRefused(check(dogs(more), features), 'B: reads ./.')
    }
    expect(
      check(dogs({ present: ['A'], absent: ['C'] }), features).verdict,
    ).toBe('confirmed')
  })

  test('one copy is not two, and the reason says what was read', () => {
    expect(
      check(dogs({ holds: { copies: 2 }, present: ['A'] }), [
        record({ A: '0/1' }),
      ]).because,
    ).toEqual(['A: reads 0/1, where the claim says A carries it'])
    expect(
      check(dogs({ absent: ['A'] }), [record({ A: '1' })]).because,
    ).toEqual(['A: reads 1, where the claim says A lacks it'])
  })

  test('of several records is no one genotype', () => {
    const two = [
      record({ A: '0/1', B: '0/0' }),
      record({ A: '0/0', B: '0/1' }, ['T'], 400),
    ]
    const claim = dogs({ present: ['A', 'B'] })
    expectRefused(check(claim, two), 'about 2 records here')
    const where = [{ field: 'start', is: [100] }]
    expect(check({ ...claim, where }, two).verdict).toBe('contradicted')
    // but reference at every one of them is no carrier of any
    const none = [
      record({ A: '0/0', B: '0/1', C: '0/0' }),
      record({ A: '0/0', B: '1/1', C: '0/0' }, ['T'], 400),
    ]
    expect(check(dogs({ absent: ['A'] }), none).verdict).toBe('confirmed')
    for (const more of [
      { absent: ['B'] },
      { present: ['A'] },
      { only: ['A'] },
    ]) {
      expectRefused(check(dogs(more), none), 'about 2 records here')
    }
    expectRefused(
      check(dogs({ absent: ['A'] }), [
        ...none,
        record({ A: './.' }, ['A'], 800),
      ]),
      'about 3 records here',
    )
    // one record each, and not the same one
    const own = ['A', 'B'].map((source, i) =>
      feat({ source, GT: ['0/1'], ALT: ['T'] }, i * 10, i * 10 + 1),
    )
    expectRefused(
      check(presence({ holds: { copies: 1 }, present: ['A', 'B'] }), own),
      'about 2 records here',
    )
    // the same site twice is two records
    expectRefused(
      check(claim, [record({ A: '0/1' }), record({ A: '0/0' })]),
      'about 2 records here',
    )
  })

  test('of a record with several ALT alleles does not say which', () => {
    const claim = dogs({ present: ['A', 'B'] })
    const calls = { A: '0/1', B: '2/2' }
    expectRefused(
      check(claim, [record(calls, ['<DEL>', '<INS>'])]),
      '2 ALT alleles, <DEL>, <INS>',
    )
    expectRefused(check(claim, [record(calls)]), '2 ALT alleles')
    expectRefused(check(claim, [record(calls, ['T', '*'])]), 'B: reads 2/2')
    expectRefused(
      check(dogs({ present: ['A'] }), [record({ A: '0/1' }, ['<*>'])]),
      'no ALT allele to carry',
    )
    expectRefused(
      check(dogs({ present: ['A'] }), [record({ A: '0/1' }, ['<NON_REF>'])]),
      'no ALT allele to carry',
    )
  })

  test("the record's own field says nothing of a sample", () => {
    const INFO = { SVTYPE: ['DEL'] }
    const features = [
      feat({
        name: 'sv1',
        ALT: ['<DEL>'],
        INFO,
        QUAL: 30,
        samples: {
          A: { GT: ['1/1'], FT: 'PASS', DP: 9 },
          B: { GT: ['0/0'], FT: 'LowQ' },
        },
      }),
    ]
    const rows = { flatten: 'samples' }
    for (const holds of [
      { field: 'INFO.SVTYPE', is: ['DEL'] },
      { field: 'ALT', is: ['<DEL>'] },
      { field: 'name', is: ['sv1'] },
      { field: 'start', is: [100] },
      { field: 'QUAL', atLeast: 10 },
    ]) {
      expectRefused(
        check(presence({ holds, present: ['B'] }, rows), features),
        `${holds.field} is the record's`,
      )
    }
    expectRefused(
      check(contrast({ value: { op: 'mean', field: 'QUAL' } }, rows), features),
      "QUAL is the record's",
    )
    // where may pick the record by it, and a sample has fields of its own
    expect(
      check(
        presence(
          {
            where: [{ field: 'INFO.SVTYPE', is: ['DEL'] }],
            holds: { field: 'FT', is: ['PASS'] },
            present: ['A'],
            absent: ['B'],
          },
          rows,
        ),
        features,
      ).verdict,
    ).toBe('confirmed')
  })
})

describe('the window', () => {
  const region = { refName: 'chr1', start: 0, end: 1000, resolved: true }

  test.each([
    [0, 1000, 'within'],
    [-500, 1500, 'within'],
    [-50, 50, 'within'],
    [-51, 49, 'edge'],
    [999, 5000, 'edge'],
    [-4000, 500, 'within'],
    [-4000, 499, 'edge'],
    [1000, 1100, 'outside'],
    [-100, 0, 'outside'],
    [500, 500, 'within'],
    [1001, 1001, 'outside'],
  ])('%s to %s against 0 to 1000 is %s', (start, end, fit) => {
    expect(windowFit(feat({}, start, end), region)).toBe(fit)
  })

  test('a carrier that only touches it leaves its row open', () => {
    const say = (...features: Feature[]) =>
      check(presence({ present: ['A'] }), features)
    const touch = score('A', 9, 999, 50_000)
    expectRefused(say(touch), 'on a feature that only touches the window')
    expectRefused(say(touch, score('A', 0.1, 0, 800)), 'only touches')
    expectRefused(say(score('A', 0.1, 999, 50_000)), 'only features that touch')
    // and is nothing to a row that carries it inside, or to what does not
    expect(say(touch, score('A', 9, 0, 800)).verdict).toBe('confirmed')
    expect(
      say(score('A', 0.1, 999, 50_000), score('A', 0.1, 0, 800)).verdict,
    ).toBe('contradicted')
  })

  test("is one sequence under every name the file gives it, and no other's", () => {
    const say = (refNames?: string[]) =>
      checkClaim(
        presence({ present: ['A'] }),
        {
          loc: 'chr1:1-1000',
          region: { ...region, refNames },
          features: [feat({ source: 'A', score: 9 }, 0, 900, '6909_chr1')],
        },
        grammar,
      )
    expect(say(['chr1', '6909_chr1']).verdict).toBe('confirmed')
    expectRefused(say(), 'holds no feature the claim is about')
  })

  test('the bases two rows share', () => {
    const over = (...spans: [number, number][]) =>
      placesOf(
        spans.map(([start, end]) => feat({}, start, end)),
        region,
      )
    // one overlapping the next, and one nested in another
    const a = over([300, 400], [-50, 100], [90, 200], [110, 120], [500, 500])
    expect(a).toEqual([
      [0, 200],
      [300, 400],
      [500, 501],
    ])
    expect(basesOf(a)).toBe(301)
    expect(basesShared(a, over([150, 350], [390, 2000]))).toBe(50 + 50 + 10 + 1)
    expect(basesShared(a, [])).toBe(0)
  })
})

describe('contrast', () => {
  const flat = (A: number, B: number) => [
    score('A', A, 0, 1000),
    score('B', B, 0, 1000),
  ]

  test.each([
    ['greater', 9, 1, 'confirmed'],
    ['greater', 1, 9, 'contradicted'],
    ['less', 1, 9, 'confirmed'],
    ['less', 9, 1, 'contradicted'],
  ] as const)('%s, %s against %s is %s', (direction, A, B, verdict) => {
    expect(check(contrast({ direction }), flat(A, B)).verdict).toBe(verdict)
  })

  const banded = (band: [number | null, number | null], A: number) =>
    check(
      contrast({
        direction: undefined,
        groups: [{ name: 'A', band }, { name: 'B' }],
      }),
      flat(A, 1),
    )

  test.each([
    [[5, null], 4, 'contradicted'],
    [[5, null], 5, 'confirmed'],
    [[null, 5], 6, 'contradicted'],
    [[null, 5], 5, 'confirmed'],
    [[0, 10], 10.04, 'contradicted'],
  ] as const)('a band of %j on %s is %s', ([low, high], A, verdict) => {
    const out = banded([low, high], A)
    expect(out.verdict).toBe(verdict)
    expect([...out.because, ...out.assumes].join(',')).toContain(
      `the claim says ${low === null ? 'at most 5' : high === null ? 'at least 5' : '0 to 10'}`,
    )
  })

  test('no number is printed on the wrong side of another', () => {
    expect(banded([0, 10], 10.04).because).toEqual([
      'A is 10.04, where the claim says 0 to 10',
    ])
    expect(banded([0, 10], 9.999).assumes).toContain(
      'A is 9.999, and the claim says 0 to 10',
    )
    expect(check(contrast({}), flat(50.000001, 50)).assumes).toContain(
      'A is 50.000001 and B is 50, and the claim says A is greater than B',
    )
    expect([told(2.0001), told(2.0001, [2]), told(1 / 3)]).toEqual([
      '2',
      '2.0001',
      '0.333',
    ])
  })

  test('a mean is per base of the window, and times a weight', () => {
    const steep = (cov: object) => [
      ...Array.from({ length: 9 }, (_, i) =>
        feat({ source: 'A', score: 10, ...cov }, 10 + i, 11 + i),
      ),
      feat({ source: 'A', score: 0, ...cov }, 19, 919),
      feat({ source: 'B', score: 5, ...cov }, 10, 919),
    ]
    const plain = check(contrast({}), steep({}))
    expect(plain.derived!.rows.A!.value).toBeCloseTo(90 / 909)
    expect(plain.verdict).toBe('contradicted')
    const value = { op: 'mean', field: 'score', weight: 'cov' } as const
    expect(
      check(contrast({ value }), steep({ cov: '10' })).derived!.rows.A!.value,
    ).toBeCloseTo(90 / 909)
    // equal lengths, and a bin the window cuts in half
    const bins = [
      feat({ source: 'A', score: 8, cov: 3 }, 960, 1040),
      feat({ source: 'A', score: 2, cov: 1 }, 880, 960),
      feat({ source: 'B', score: 0, cov: 1 }, 880, 960),
    ]
    const at = (more: Partial<ContrastClaim>) =>
      check(contrast(more, {}, 'chr1:881-1000'), bins).derived!.rows.A!.value
    expect(at({})).toBeCloseTo((8 * 40 + 2 * 80) / 120)
    expect(at({ value })).toBeCloseTo((8 * 120 + 2 * 80) / 200)
    expect(at({ value: { op: 'max', field: 'score' } })).toBe(8)
    expect(at({ value: { op: 'min', field: 'score' } })).toBe(2)
  })

  test.each([
    ['one site', sites('A', [90]), 'A: measured at 1 place over 1 bp'],
    [
      'three sites at one end',
      [10, 20, 30].map(at => score('A', 90, at, at + 1)),
      'spanning 21 of',
    ],
    [
      'one site as four records',
      [...sites('A', [90, 90]), ...sites('A', [90, 90])],
      'A: holds features that overlap each other',
    ],
    [
      'nine copies of a peak',
      [
        ...Array.from({ length: 9 }, () => score('A', 100, 0, 100)),
        score('A', 0, 100, 1000),
      ],
      'overlap each other',
    ],
    [
      'an unreadable value',
      [score('A', 'n/a', 0, 500), score('A', 90, 500, 1000)],
      'A: has no score on 1 of 2 features',
    ],
    [
      'other places than B',
      sites('A', [90, 90, 90], 101),
      'A is 90 and B is 1, measured on 0 bp in common, of 3 and 3',
    ],
    ['no feature', [], 'A: a-track has no such row'],
  ])('a row with %s has no value to hold up', (_, a, said) => {
    expectRefused(check(contrast({}), [...a, ...sites('B', [1, 1, 1])]), said)
  })

  test('the same three sites on both rows are enough, and are counted', () => {
    const out = check(contrast({}), [
      ...sites('A', [90, 90, 90]),
      ...sites('B', [1, 1, 1]),
    ])
    expect(out.verdict).toBe('confirmed')
    expect(out.assumes).toContain(
      "of the window's 1000 bp: A, B: valued on 3 of 3 features at 3 places, 3 bp",
    )
  })

  test('a weight that is missing, or nothing, leaves no value', () => {
    const value = { op: 'mean', field: 'score', weight: 'cov' } as const
    const say = (cov?: number) =>
      check(
        contrast({
          value,
          groups: [{ name: 'A', band: [0, 1] }, { name: 'B' }],
        }),
        [
          feat({ source: 'A', score: 90, cov }, 0, 1000),
          feat({ source: 'B', score: 1, cov: 1 }, 0, 1000),
        ],
      )
    expectRefused(say(), 'A: has no cov on 1 of 1 feature')
    expectRefused(say(0), 'A: has no weight in cov')
    // and how little there is of it is said
    expect(say(1).assumes.join(' ')).toContain('1000 bp, cov 1 in all')
  })

  test('where may not pick features by the value, nor leave one in doubt', () => {
    const say = (where: ContrastClaim['where'], ...more: Feature[]) =>
      check(contrast({ where }), [...flat(150, 110), ...more])
    expectRefused(
      say([{ field: 'score', atLeast: 50 }]),
      'where picks features by score',
    )
    expectRefused(
      say([{ field: 'source', is: ['A', 'B', 'b'] }]),
      'no feature here has the source b',
    )
    expectRefused(
      say([{ field: 'end', atMost: 1500 }]),
      'within 2x of the cutoff 1500 and may not be the subject',
    )
  })

  test('a bin running past the window still counts for what is in it', () => {
    // 5 kb long with 400 bp of it here, more than half the row's sum
    const out = check(contrast({ direction: 'less' }), [
      score('A', 1, 0, 600),
      score('A', 100, 600, 5000),
      score('B', 10, 0, 1000),
    ])
    expect(out.verdict).toBe('contradicted')
    expect(out.derived!.rows.A!.value).toBeCloseTo(40.6)
  })

  test('the bases a file leaves out may be 0, so it has to come out the same', () => {
    const say = (
      A: number,
      more: Partial<ContrastClaim> = {},
      onA: [number, number] = [0, 500],
    ) => check(contrast(more), [score('A', A, ...onA), score('B', 4, 0, 900)])
    expectRefused(
      say(5),
      'A is 5 and B is 4 on the bases measured, and A is 2.5 and B is 3.6 with the rest of the window counted as 0',
    )
    expect(say(9).verdict).toBe('confirmed')
    expect(say(1).verdict).toBe('contradicted')
    const band = (low: number, high: number) => ({
      direction: undefined,
      groups: [
        { name: 'A', band: [low, high] },
        { name: 'B' },
      ] as ContrastClaim['groups'],
    })
    expectRefused(
      say(5, band(4, 6)),
      'A is 5 on the bases measured, and A is 2.5',
    )
    expect(say(5, band(2, 6)).verdict).toBe('confirmed')
    expect(say(5, band(6, 9)).verdict).toBe('contradicted')
    // one left-out base is enough for a minimum of 0
    const value = { op: 'min', field: 'score' } as const
    expect(
      say(5, { value, direction: 'less' }, [0, 1000]).derived!.rows,
    ).toMatchObject({ A: { filled: 5 }, B: { value: 4, filled: 0 } })
  })

  test('the share two rows have in common is of the longer', () => {
    // each row at every so many of 24 sites
    const say = (A: number, B: number) => {
      const at = (source: string, every: number) =>
        Array.from({ length: 24 / every }, (_, i) =>
          score(
            source,
            source === 'A' ? 90 : 5,
            i * every * 40,
            i * every * 40 + 1,
          ),
        )
      return check(contrast({}), [...at('A', A), ...at('B', B)])
    }
    expectRefused(say(1, 3), 'measured on 8 bp in common, of 24 and 8')
    expectRefused(say(3, 1), 'measured on 8 bp in common, of 8 and 24')
    expect([say(1, 2).verdict, say(2, 1).verdict]).toEqual([
      'confirmed',
      'confirmed',
    ])
  })

  test('a feature of no length counts as a base', () => {
    const at = (source: string, value: number) =>
      [100, 400, 700].map(start => score(source, value, start, start))
    const out = check(contrast({}), [...at('A', 9), ...at('B', 1)])
    expect(out.verdict).toBe('confirmed')
    expect(out.derived!.rows.A).toMatchObject({ value: 9, bases: 3 })
  })

  test('a gap that is only rounding orders nothing', () => {
    const say = (op: 'mean' | 'max') =>
      check(contrast({ value: { op, field: 'score' } }), [
        ...sites('A', [0.1, 0.2, 0.3]),
        ...sites('B', [0.3, 0.2, 0.1]),
      ])
    const { A, B } = say('mean').derived!.rows
    expect(A!.value).toBeGreaterThan(B!.value!)
    expectRefused(say('mean'), 'to within rounding')
    expect(say('max').verdict).toBe('contradicted')
    expectRefused(check(contrast({}), flat(0, 0)), 'to within rounding')
    // rounding is a share of the larger, whatever its sign or its size
    expect(check(contrast({}), flat(-1, -2)).verdict).toBe('confirmed')
    expectRefused(
      check(contrast({}), flat(-0.1 - 0.2, -0.3)),
      'to within rounding',
    )
    expect(check(contrast({}), flat(2e-12, 1e-12)).verdict).toBe('confirmed')
    expectRefused(
      check(contrast({}), flat(3e12 + 1e-3, 3e12)),
      'to within rounding',
    )
  })

  test('a group is one row, and not the other group', () => {
    const say = (members: Record<string, string[]>) =>
      check(contrast({}, { members }), [...flat(9, 1), score('C', 5)])
    expect(say({}).verdict).toBe('confirmed')
    expectRefused(
      check(
        contrast(
          { groups: [{ name: 'g' }, { name: 'B' }] },
          { members: { g: ['A', 'C'] } },
        ),
        [...flat(9, 1), score('C', 5)],
      ),
      'g is 2 rows, A, C',
    )
    expectRefused(
      check(
        contrast(
          { groups: [{ name: 'g' }, { name: 'B' }] },
          { members: { g: ['B', 'B'] } },
        ),
        flat(9, 1),
      ),
      'puts B on both sides',
    )
  })
})

// The dog10k fixtures read a file in this repo. The rest need `run.ts`, with a
// built jbrowse-web and the network.
describe('on test_data/dog10k', () => {
  const read = (file: string) =>
    gunzipSync(readFileSync(path.join(docs, '../../test_data/dog10k', file)))
      .toString()
      .trimEnd()
      .split('\n')
  const svs = read('dog10k_nhej1_svs.vcf.gz')
  const samples = svs
    .find(line => line.startsWith('#CHROM'))!
    .split('\t')
    .slice(9)
  const records = svs
    .filter(line => !line.startsWith('#'))
    .map(line => {
      const [chrom, pos, , ref, alt, , , info, , ...calls] = line.split('\t')
      const start = Number(pos) - 1
      const end = Number(
        /(?:^|;)END=(\d+)/.exec(info!)?.[1] ?? start + ref!.length,
      )
      return feat(
        {
          ALT: alt!.split(','),
          samples: Object.fromEntries(
            samples.map((name, i) => [name, { GT: [calls[i]!.split(':')[0]] }]),
          ),
        },
        start,
        end,
        chrom,
      )
    })
  const over = (claim: Claim, features: readonly Feature[]) => {
    const { start, end } = parseLoc(claim.scope.loc)!
    return check(
      claim,
      features.filter(f => f.get('start') < end && f.get('end') > start),
    )
  }
  const local = FIXTURES.filter(
    f => f.claim.scope.trackId === 'dog10k_nhej1_svs',
  )

  test.each(local.map(f => [f.claim.id, f] as const))(
    '%s',
    (_, { claim, expect: wanted }) => {
      expect(over(claim, records).verdict).toBe(wanted)
    },
  )

  const nhej1 = (more: Partial<PresenceClaim>, covers?: string[]) => {
    const base = local[0]!.claim as PresenceClaim
    return over(
      {
        ...base,
        scope: {
          ...base.scope,
          rows: {
            ...base.scope.rows,
            covers,
            members: {
              clade: { match: '^(COLL|SSHP|SKWH|LANC)' },
              Collies: { match: '^COLL' },
              Heelers: { match: '^LANC' },
              wolves: { match: '^CLUPGR' },
            },
          },
        },
        only: undefined,
        ...more,
      },
      records,
    )
  }

  test('a group that carries nothing is not among the only ones to', () => {
    expect(nhej1({ only: ['clade', 'wolves'] }).because).toEqual([
      'CLUPGR000001, CLUPGR000002, CLUPGR000003, CLUPGR000004: reads 0/0, where the claim says wolves is among the only ones to carry it',
    ])
    expect(nhej1({ only: ['Collies', 'Heelers'] }).verdict).toBe('contradicted')
  })

  test('records the claim does not name are not one deletion', () => {
    expectRefused(
      nhej1({ present: ['wolves'], where: undefined }),
      'about 4 records here',
    )
    // every wolf carries one of the four, and none carries the deletion
    expect(nhej1({ present: ['wolves'] }).verdict).toBe('contradicted')
  })

  test('covering only the carriers does not make all Collies carriers', () => {
    const carriers = Object.entries(nhej1({ only: ['clade'] }).derived!.rows)
      .filter(([, row]) => row.state === 'carries')
      .map(([name]) => name)
    expectRefused(
      nhej1({ present: ['Collies'] }, carriers),
      'leave out COLL000007, COLL000011',
    )
  })

  test('a record nobody is shown to carry confirms nobody', () => {
    const at = (start: number) =>
      nhej1({ only: ['clade'], where: [{ field: 'start', is: [start] }] })
    // every row 0/0, and the four Collies of the deletion ./.
    expect(at(25569088).verdict).toBe('contradicted')
    expectRefused(at(25578184), 'reads ./.')
  })

  test('the copy numbers of the CYP1A2 track', () => {
    const bins = read('dog10k_cyp1a2_cn.bed.gz')
      .filter(line => !line.startsWith('#'))
      .map(line => {
        const cols = line.split('\t')
        return feat(
          { sample: cols[9], cn: Number(cols[10]) },
          Number(cols[1]),
          Number(cols[2]),
          cols[0],
        )
      })
    const say = (holds: PresenceClaim['holds'], more: Partial<PresenceClaim>) =>
      over(
        presence(
          { holds, ...more },
          { field: 'sample' },
          'chr30:38,228,001-38,266,000',
        ),
        bins,
      ).verdict
    const five = ['Chihuahua 1', 'Village dog (Azerbaijan)']
    const reaches5: PresenceClaim['holds'] = {
      field: 'cn',
      is: [5],
      anywhere: true,
    }
    expect(say(reaches5, { only: five })).toBe('confirmed')
    // which is not to have 5, nor the 2 it has elsewhere
    expect(say({ field: 'cn', is: [2] }, { present: [five[0]!] })).toBe(
      'not-checkable',
    )
    expect(say(reaches5, { only: [five[0]!] })).toBe('contradicted')
    expect(
      say({ field: 'cn', is: [3, 4, 5] }, { absent: ['Greenland Dog'] }),
    ).toBe('confirmed')
  })
})

// What CI can hold of the whole corpus: the shapes a claim must have before a
// run is worth starting.
describe('the fixture corpus', () => {
  test('every id is unique and every claim can be read as one', () => {
    const ids = FIXTURES.map(f => f.claim.id)
    expect(ids).toEqual([...new Set(ids)])
    expect(FIXTURES.flatMap(f => claimProblems(f.claim))).toEqual([])
  })

  test('every caption still says what its claim quotes', () => {
    const captions = FIXTURES.flatMap(({ claim, from }) => {
      const page = /^tutorials\/\w+\.md/.exec(from)?.[0]
      return page ? [{ says: claim.says, page }] : []
    })
    expect(captions.length).toBeGreaterThan(5)
    for (const { says, page } of captions) {
      expect(readFileSync(path.join(docs, page), 'utf8')).toContain(says)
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
