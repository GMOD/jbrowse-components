import { runTransforms } from '../../packages/core/src/util/featureTransforms.ts'
import createJexlInstance from '../../packages/core/src/util/jexl.ts'
import SimpleFeature from '../../packages/core/src/util/simpleFeature.ts'
import { checkClaim } from './check.ts'

import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type { Grammar } from './check.ts'
import type { Claim, ContrastClaim, PresenceClaim } from './claim.ts'

const grammar: Grammar = { runTransforms, jexl: createJexlInstance() }

function rowFeature(fields: Record<string, unknown>, at = 100): Feature {
  return new SimpleFeature({
    uniqueId: `${at}-${JSON.stringify(fields)}`,
    refName: 'chr1',
    start: at,
    end: at + 10,
    ...fields,
  })
}

function check(
  claim: Claim,
  features: readonly Feature[],
  loc = 'chr1:1-1000',
) {
  return checkClaim(claim, { loc, features }, grammar)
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

const pav = (sample: string, state: string, name = 'g1') =>
  rowFeature({ sample, state, name })

test('presence confirms when the named rows carry and lack as claimed', () => {
  expect(
    check(presence, [pav('b1', 'present'), pav('t1', 'absent')]),
  ).toMatchObject({
    verdict: 'confirmed',
    derived: {
      rows: { b1: 1, t1: 1 },
      subject: { b1: 1, t1: 1 },
      reduced: { b1: 1 },
    },
  })
})

test('presence contradicts a row the claim says lacks it but which carries', () => {
  const out = check(presence, [pav('b1', 'present'), pav('t1', 'present')])
  expect(out).toMatchObject({ verdict: 'contradicted' })
  expect(out).toHaveProperty('because', [
    't1 holds it, where the claim says t1 lacks it',
  ])
})

test('presence contradicts a carrier row that carries nothing', () => {
  const out = check(presence, [pav('b1', 'absent'), pav('t1', 'absent')])
  expect(out).toMatchObject({
    verdict: 'contradicted',
    because: [
      'b1 holds nothing here, where the claim puts b1 among the carriers',
    ],
  })
})

// The pilot's commonest error. Counting features alone calls this confirmed:
// the window holds no b1 row, so nothing in it carries the feature.
test('a row the window does not hold is not-checkable, never confirmed', () => {
  const out = check({ ...presence, present: [], absent: ['b1'] }, [
    pav('t1', 'absent'),
  ])
  expect(out).toMatchObject({ verdict: 'not-checkable' })
  expect(out).toHaveProperty(
    'reason',
    'a-track holds no row b1 over chr1:1-1000; it holds t1',
  )
})

test('an empty read is not-checkable', () => {
  expect(check(presence, [])).toMatchObject({
    verdict: 'not-checkable',
    reason:
      'a-track answered no features over chr1:1-1000, so nothing read here speaks to the claim',
  })
})

test('only catches a carrier outside the claimed subset', () => {
  const out = check({ ...presence, absent: [], only: ['b1'] }, [
    pav('b1', 'present'),
    pav('t1', 'present'),
  ])
  expect(out).toMatchObject({
    verdict: 'contradicted',
    because: ['t1 holds it too, where the claim says only b1 does'],
  })
})

// A samplesTsv column never reaches a feature, so a claim about a clade
// carries its members and every one is held against the rows the data has.
test('members spread a group over its rows, and a member not in view stops the check', () => {
  const clade: PresenceClaim = {
    ...presence,
    scope: {
      ...presence.scope,
      rows: { field: 'sample', members: { clade: ['b1', 'b2'] } },
    },
    present: ['clade'],
    absent: [],
    only: ['clade'],
  }
  expect(
    check(clade, [
      pav('b1', 'present'),
      pav('b2', 'present'),
      pav('t1', 'absent'),
    ]),
  ).toMatchObject({ verdict: 'confirmed' })
  expect(
    check(clade, [pav('b1', 'present'), pav('t1', 'absent')]),
  ).toMatchObject({ verdict: 'not-checkable' })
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
  const record = rowFeature({
    genotypes: { s1: '0/1', s2: '0/0', s3: './.' },
  })
  expect(check(vcf, [record])).toMatchObject({
    verdict: 'confirmed',
    derived: { rows: { s1: 1, s2: 1, s3: 1 }, reduced: { s1: 1 } },
  })
})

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
  rowFeature({ source, score }, at)

test('contrast confirms two bands and their order', () => {
  expect(
    check(contrast, [
      cpg('HP1', 48, 100),
      cpg('HP1', 52, 200),
      cpg('HP2', 0, 100),
      cpg('HP2', 2, 200),
    ]),
  ).toMatchObject({
    verdict: 'confirmed',
    derived: { reduced: { HP1: 50, HP2: 1 } },
  })
})

test('contrast contradicts a band the recomputed value misses, and names it', () => {
  const out = check(contrast, [
    cpg('HP1', 48, 100),
    cpg('HP1', 52, 200),
    cpg('HP2', 90, 100),
    cpg('HP2', 92, 200),
  ])
  expect(out).toMatchObject({
    verdict: 'contradicted',
    because: [
      'HP2 is 91 here, outside the claimed 0 to 5',
      'HP2 is 91 and HP1 is 50, so HP2 is not below HP1',
    ],
  })
})

test('a weighted mean follows the grammar aggregate, not a plain average', () => {
  const weighted: ContrastClaim = {
    ...contrast,
    value: { op: 'mean', field: 'score', weight: 'cov' },
    groups: [
      { name: 'HP2', band: [0, 5] },
      { name: 'HP1', band: [80, 95] },
    ],
    direction: 'less',
  }
  const out = check(weighted, [
    rowFeature({ source: 'HP1', score: 100, cov: 90 }, 100),
    rowFeature({ source: 'HP1', score: 10, cov: 10 }, 200),
    rowFeature({ source: 'HP2', score: 0, cov: 50 }, 100),
  ])
  expect(out).toMatchObject({
    verdict: 'confirmed',
    derived: { reduced: { HP1: 91 } },
  })
})

test('a contrast asserting neither band nor order is not-checkable', () => {
  const out = check(
    {
      ...contrast,
      direction: undefined,
      groups: [{ name: 'HP2' }, { name: 'HP1' }],
    },
    [cpg('HP1', 48, 100), cpg('HP2', 0, 100)],
  )
  expect(out).toMatchObject({
    verdict: 'not-checkable',
    reason:
      'the claim gives neither a band for a group nor an order between them',
  })
})

test('a contrast group the window leaves without a value is not-checkable', () => {
  const out = check(
    {
      ...contrast,
      where: [{ type: 'filter', expr: 'jexl:get(feature,"source") == "HP1"' }],
    },
    [cpg('HP1', 48, 100), cpg('HP2', 0, 100)],
  )
  expect(out).toMatchObject({ verdict: 'not-checkable' })
  expect(out).toHaveProperty(
    'reason',
    expect.stringContaining('HP2 has no mean of score'),
  )
})

// "Only Collie-clade dogs carry it" confines the carriers to the clade without
// putting every member among them: 9 of the 23 Collie-clade rows are hom-ref in
// the figure, so `present` would read the sentence as a stronger claim.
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
    pav('b2', 'absent'),
    pav('t1', 'absent'),
  ]
  expect(check(clade, features)).toMatchObject({ verdict: 'confirmed' })
  expect(check({ ...clade, present: ['clade'] }, features)).toMatchObject({
    verdict: 'contradicted',
    because: [
      'b2 holds nothing here, where the claim puts clade among the carriers',
    ],
  })
})

test('level reports a quantity per row and decides nothing', () => {
  const open: PresenceClaim = {
    ...presence,
    where: [],
    holds: [{ type: 'filter', expr: 'jexl:get(feature,"score") >= 2' }],
    level: { op: 'max', field: 'score' },
    present: ['b1'],
    absent: ['t1'],
  }
  expect(
    check(open, [
      rowFeature({ sample: 'b1', score: 9 }),
      rowFeature({ sample: 't1', score: 0.6 }),
    ]),
  ).toMatchObject({
    verdict: 'confirmed',
    derived: { level: { b1: 9, t1: 0.6 }, reduced: { b1: 1 } },
  })
})

// Both halves of the shifted window, which "only" would otherwise pass
// vacuously: the subject is not in the window, and nothing in it carries.
test('a window holding none of the claim subject is not-checkable', () => {
  const out = check(presence, [
    pav('b1', 'present', 'g2'),
    pav('t1', 'absent', 'g2'),
  ])
  expect(out).toMatchObject({ verdict: 'not-checkable' })
  expect(out).toHaveProperty(
    'reason',
    "none of the 2 features over chr1:1-1000 passes the claim's own filter, so its subject is not in this window",
  )
})

test('only is not confirmed by a window where nothing carries', () => {
  const out = check({ ...presence, present: [], absent: [], only: ['b1'] }, [
    pav('b1', 'absent'),
    pav('t1', 'absent'),
  ])
  expect(out).toMatchObject({ verdict: 'not-checkable' })
  expect(out).toHaveProperty(
    'reason',
    'no row over chr1:1-1000 holds the feature, so the window cannot tell the claimed absence from a read that found nothing',
  )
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
  expect(out).toMatchObject({
    verdict: 'not-checkable',
    reason: 'the claim names clade and gives the group no rows',
  })
})
