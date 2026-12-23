// Re-derives a claim from the features of its own window and answers
// confirmed, contradicted or not-checkable.
//
// Both claim types reduce to the grammar's own steps — `flatten`, `filter`,
// `aggregate` — so the numbers come out of `runTransforms`, the same code the
// worker reduces a plot with, rather than a second arithmetic written here.
// Three reductions run, and all three are printed with the verdict:
//
//   rows     flatten                     which rows the window holds at all
//   subject  flatten + where             which of them hold the claim's subject
//   reduced  + holds, or the aggregate   the carrier count, or the quantity
//
// `rows` is what makes "not-checkable" a real answer. An absence claim over a
// row the window does not hold reads as confirmed to anything that counts
// features alone, and that is the pilot's commonest error.

import { rowsOf } from './claim.ts'

import type { FeatureTable } from '../../packages/core/src/util/featureTable.ts'
import type { JexlInstance } from '../../packages/core/src/util/jexlStrings.ts'
import type {
  AggregateStep,
  TransformStep,
} from '../../packages/core/src/util/markEncodingTypes.ts'
import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type {
  Band,
  Claim,
  ContrastClaim,
  Derived,
  Observation,
  PresenceClaim,
  Verdict,
} from './claim.ts'

/** Core's reduction, handed in: the page takes it off `jb.require`. */
export interface Grammar {
  runTransforms: (
    input: readonly Feature[],
    steps: readonly TransformStep[],
    jexl?: JexlInstance,
  ) => FeatureTable
  jexl: JexlInstance
}

const COUNT = 'claimCount'
const VALUE = 'claimValue'
const SHOWN = 8

function listed(names: readonly string[]) {
  return names.length > SHOWN
    ? `${names.slice(0, SHOWN).join(', ')} and ${names.length - SHOWN} more`
    : names.join(', ')
}

function hold(rows: readonly string[]) {
  return `${listed(rows)} ${rows.length === 1 ? 'holds' : 'hold'}`
}

function tally(field: string): AggregateStep {
  return {
    type: 'aggregate',
    groupby: [field],
    ops: [{ op: 'count', as: COUNT }],
  }
}

function readBack(table: FeatureTable, field: string, read: string) {
  const out: Record<string, number> = {}
  for (let i = 0; i < table.length; i++) {
    const row = table.row(i)
    const key = row.get(field)
    const value = row.get(read)
    if ((typeof key === 'string' || typeof key === 'number') && key !== '') {
      out[String(key)] = typeof value === 'number' ? value : Number.NaN
    }
  }
  return out
}

function namedGroups(claim: Claim) {
  return claim.type === 'presence'
    ? [...claim.present, ...claim.absent, ...(claim.only ?? [])]
    : claim.groups.map(g => g.name)
}

function namedRows(claim: Claim) {
  return [...new Set(namedGroups(claim).flatMap(name => rowsOf(claim, name)))]
}

function round(value: number) {
  return Math.abs(value) >= 100
    ? Math.round(value)
    : Number(value.toPrecision(3))
}

function bandText(band: Band) {
  const [low, high] = band
  if (low === null) {
    return `at most ${high}`
  }
  if (high === null) {
    return `at least ${low}`
  }
  return low === high ? `${low}` : `${low} to ${high}`
}

function inBand(value: number, [low, high]: Band) {
  return (low === null || value >= low) && (high === null || value <= high)
}

export function checkClaim(
  claim: Claim,
  observation: Observation,
  grammar: Grammar,
): Verdict {
  if (observation.refused !== undefined) {
    return { verdict: 'not-checkable', reason: observation.refused }
  }
  // An empty member list passes every test below without naming a row, which
  // is a claim that asserts nothing while reading as one that does.
  const unpeopled = namedGroups(claim).filter(
    name => rowsOf(claim, name).length === 0,
  )
  if (unpeopled.length > 0) {
    return {
      verdict: 'not-checkable',
      reason: `the claim names ${listed(unpeopled)} and gives the group no rows`,
    }
  }
  const { field, flatten } = claim.scope.rows
  const head: TransformStep[] = flatten
    ? [{ type: 'flatten', field: flatten, key: field }]
    : []
  const where = claim.where ?? []
  const run = (steps: TransformStep[]) =>
    grammar.runTransforms(observation.features, steps, grammar.jexl)

  const reduce: TransformStep[] =
    claim.type === 'presence'
      ? [...claim.holds, tally(field)]
      : [
          {
            type: 'aggregate',
            groupby: [field],
            ops: [
              { ...claim.value, as: VALUE },
              { op: 'count', as: COUNT },
            ],
          },
        ]
  const derived: Derived = {
    loc: observation.loc,
    features: observation.features.length,
    rows: readBack(run([...head, tally(field)]), field, COUNT),
    subject: readBack(run([...head, ...where, tally(field)]), field, COUNT),
    reduced: readBack(
      run([...head, ...where, ...reduce]),
      field,
      claim.type === 'presence' ? COUNT : VALUE,
    ),
  }
  const level = claim.type === 'presence' ? claim.level : undefined
  if (level) {
    derived.level = readBack(
      run([
        ...head,
        ...where,
        { type: 'aggregate', groupby: [field], ops: [{ ...level, as: VALUE }] },
      ]),
      field,
      VALUE,
    )
  }

  if (observation.features.length === 0) {
    return {
      verdict: 'not-checkable',
      reason: `${claim.scope.trackId} answered no features over ${observation.loc}, so nothing read here speaks to the claim`,
      derived,
    }
  }
  const held = Object.keys(derived.rows)
  if (held.length === 0) {
    return {
      verdict: 'not-checkable',
      reason: `no feature over ${observation.loc} carries ${field}, so the window names no rows`,
      derived,
    }
  }
  // The shifted window, for a claim that names its subject: the track answered
  // over the locus and nothing in what it answered is what the claim is about.
  if (Object.keys(derived.subject).length === 0) {
    return {
      verdict: 'not-checkable',
      reason: `none of the ${observation.features.length} features over ${observation.loc} passes the claim's own filter, so its subject is not in this window`,
      derived,
    }
  }
  const missing = namedRows(claim).filter(row => !(row in derived.rows))
  if (missing.length > 0) {
    return {
      verdict: 'not-checkable',
      reason: `${claim.scope.trackId} holds no row ${listed(missing)} over ${observation.loc}; it holds ${listed(held.toSorted((a, b) => a.localeCompare(b, 'en')))}`,
      derived,
    }
  }
  return claim.type === 'presence'
    ? presenceVerdict(claim, derived)
    : contrastVerdict(claim, derived)
}

function presenceVerdict(claim: PresenceClaim, derived: Derived): Verdict {
  const only = claim.only ?? []
  if (
    claim.present.length === 0 &&
    claim.absent.length === 0 &&
    only.length === 0
  ) {
    return {
      verdict: 'not-checkable',
      reason: 'the claim names no row as carrying or lacking the feature',
      derived,
    }
  }
  const both = claim.present.filter(name => claim.absent.includes(name))
  if (both.length > 0) {
    return {
      verdict: 'not-checkable',
      reason: `the claim puts ${listed(both)} in both present and absent`,
      derived,
    }
  }
  const carries = (row: string) => (derived.reduced[row] ?? 0) > 0
  // A claim that only denies cannot be confirmed by a window where nothing
  // holds the feature at all: that window cannot tell an absence from a read
  // that found nothing, and "only" then confines nobody.
  if (
    claim.present.length === 0 &&
    !Object.keys(derived.reduced).some(carries)
  ) {
    return {
      verdict: 'not-checkable',
      reason: `no row over ${derived.loc} holds the feature, so the window cannot tell the claimed absence from a read that found nothing`,
      derived,
    }
  }
  const because: string[] = []
  const empty = claim.present.filter(name =>
    rowsOf(claim, name).some(row => !carries(row)),
  )
  if (empty.length > 0) {
    const rows = empty.flatMap(name =>
      rowsOf(claim, name).filter(row => !carries(row)),
    )
    because.push(
      `${hold(rows)} nothing here, where the claim puts ${listed(empty)} among the carriers`,
    )
  }
  const carrying = claim.absent.filter(name =>
    rowsOf(claim, name).some(row => carries(row)),
  )
  if (carrying.length > 0) {
    const rows = carrying.flatMap(name =>
      rowsOf(claim, name).filter(row => carries(row)),
    )
    because.push(
      `${hold(rows)} it, where the claim says ${listed(carrying)} ${carrying.length === 1 ? 'lacks' : 'lack'} it`,
    )
  }
  if (only.length > 0) {
    const inside = new Set(only.flatMap(name => rowsOf(claim, name)))
    const extra = Object.keys(derived.rows).filter(
      row => !inside.has(row) && carries(row),
    )
    if (extra.length > 0) {
      because.push(
        `${hold(extra)} it too, where the claim says only ${listed(only)} does`,
      )
    }
  }
  return because.length > 0
    ? { verdict: 'contradicted', because, derived }
    : { verdict: 'confirmed', derived }
}

function contrastVerdict(claim: ContrastClaim, derived: Derived): Verdict {
  const [first, second] = claim.groups
  if (first.name === second.name) {
    return {
      verdict: 'not-checkable',
      reason: `the claim contrasts ${first.name} with itself`,
      derived,
    }
  }
  if (!claim.direction && !first.band && !second.band) {
    return {
      verdict: 'not-checkable',
      reason:
        'the claim gives neither a band for a group nor an order between them',
      derived,
    }
  }
  const spread = claim.groups.filter(g => rowsOf(claim, g.name).length > 1)
  if (spread.length > 0) {
    return {
      verdict: 'not-checkable',
      reason: `this checker reduces the quantity per row, and ${listed(spread.map(g => g.name))} covers several rows; a group's own reduction needs an op over rows, which no step here writes`,
      derived,
    }
  }
  const valueOf = (name: string) => derived.reduced[rowsOf(claim, name)[0]!]
  const unvalued = claim.groups.filter(g => {
    const value = valueOf(g.name)
    return value === undefined || Number.isNaN(value)
  })
  if (unvalued.length > 0) {
    return {
      verdict: 'not-checkable',
      reason: `${listed(unvalued.map(g => g.name))} has no ${claim.value.op} of ${claim.value.field ?? 'its rows'} over ${derived.loc}: the window leaves it ${unvalued.map(g => derived.subject[rowsOf(claim, g.name)[0]!] ?? 0).join(', ')} rows once the claim's filter runs`,
      derived,
    }
  }
  const values = claim.groups.map(g => valueOf(g.name)!) as [number, number]
  const because: string[] = []
  for (const [i, group] of claim.groups.entries()) {
    const value = values[i]!
    if (group.band && !inBand(value, group.band)) {
      because.push(
        `${group.name} is ${round(value)} here, outside the claimed ${bandText(group.band)}`,
      )
    }
  }
  if (claim.direction) {
    const ordered =
      claim.direction === 'greater'
        ? values[0] > values[1]
        : values[0] < values[1]
    if (!ordered) {
      because.push(
        `${first.name} is ${round(values[0])} and ${second.name} is ${round(values[1])}, so ${first.name} is not ${claim.direction === 'greater' ? 'above' : 'below'} ${second.name}`,
      )
    }
  }
  return because.length > 0
    ? { verdict: 'contradicted', because, derived }
    : { verdict: 'confirmed', derived }
}
