// Re-derives a claim from the features of its own window and answers
// confirmed, contradicted or not-checkable.
//
// Both claim types reduce to the grammar's own steps — `flatten`, `filter`,
// `formula`, `aggregate` — so the numbers come out of `runTransforms`, the
// same code the worker reduces a plot with, rather than a second arithmetic
// written here. Five reductions run, and all five print with the verdict:
//
//   rows     flatten                     which rows the window holds at all
//   subject  flatten + where             which of them hold the claim's subject
//   reduced  + holds, or the aggregate   the carrier count, or the quantity
//   counted  + a readability formula     how many of a row's subject features
//                                        the reducing op could actually read
//   window   + an overlap formula        how those features sit against the
//                                        region, since overlapping it by one
//                                        base is not being in it
//
// Nothing returns early. A guard that cannot be met adds a caveat and the
// decision runs on anyway, because a soft verdict that hides a contradiction
// is the failure this tool exists to catch: `because` is built first,
// `contradicted` wins over `not-checkable`, and what the verdict rests on is
// printed whatever the verdict is.

import { listedGroups, rowsOf, unnamedRow } from './claim.ts'

import type { FeatureTable } from '../../packages/core/src/util/featureTable.ts'
import type { JexlInstance } from '../../packages/core/src/util/jexlStrings.ts'
import type {
  AggregateOp,
  AggregateStep,
  TransformStep,
} from '../../packages/core/src/util/markEncodingTypes.ts'
import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type {
  Band,
  Claim,
  ClaimRegion,
  ContrastClaim,
  Derived,
  MemberSpec,
  Observation,
  PresenceClaim,
  Verdict,
  WindowFit,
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
const READABLE = 'claimReadable'
const INSIDE = 'claimInside'
const TOUCH = 'claimTouch'
const SHOWN = 8

/**
 * The least step, as a ratio, between the lowest row a numeric `holds` admits
 * and the highest it refuses, below which the verdict is the author's cutoff
 * rather than the data. Under a doubling the two rows are the same order of
 * magnitude, which read depth in a pseudobulk of a few hundred cells explains
 * on its own; at the MS4A1 promoter the real step is 11.3x and at CD8A's 3'
 * end it is 1.03x, and a factor anywhere in between separates them. Ten would
 * refuse a 3x difference that is real.
 */
export const LEAST_SEPARATION = 2

function listed(names: readonly string[]) {
  return names.length > SHOWN
    ? `${names.slice(0, SHOWN).join(', ')} and ${names.length - SHOWN} more`
    : names.join(', ')
}

function hold(rows: readonly string[]) {
  return `${listed(rows)} ${rows.length === 1 ? 'holds' : 'hold'}`
}

function round(value: number) {
  return Math.abs(value) >= 100
    ? Math.round(value)
    : Number(value.toPrecision(3))
}

function tally(field: string): AggregateStep {
  return {
    type: 'aggregate',
    groupby: [field],
    ops: [{ op: 'count', as: COUNT }],
  }
}

/** A locstring, for a caller with no assembly to resolve one against. */
export function parseLoc(loc: string): ClaimRegion | undefined {
  const m = /^(?:\{[^}]*\})?\s*([^\s:]+):([\d,]+)-+([\d,]+)$/.exec(loc.trim())
  if (!m) {
    return undefined
  }
  return {
    refName: m[1]!,
    start: Number(m[2]!.replaceAll(',', '')) - 1,
    end: Number(m[3]!.replaceAll(',', '')),
    resolved: false,
  }
}

/**
 * True where the grammar's ops can read the field: `parseFloat` answers NaN
 * for a missing value and for text, as `numericValue` does, and NaN is the one
 * value not equal to itself.
 */
function readsAsNumber(field: string) {
  const read = `parseFloat(get(feature,${JSON.stringify(field)}))`
  return `(${read} == ${read})`
}

function readableFormula(op: AggregateOp | undefined) {
  const tests = [op?.field, op?.weight].filter(f => f !== undefined)
  return tests.length === 0
    ? undefined
    : `jexl:(${tests.map(f => readsAsNumber(f)).join(' && ')}) ? 1 : 0`
}

function windowFormulas(region: ClaimRegion): TransformStep[] {
  const names = region.refNames?.length ? region.refNames : [region.refName]
  const ref = `(${names
    .map(name => `get(feature,"refName") == ${JSON.stringify(name)}`)
    .join(' || ')})`
  return [
    {
      type: 'formula',
      as: INSIDE,
      expr: `jexl:(${ref} && get(feature,"start") >= ${region.start} && get(feature,"end") <= ${region.end}) ? 1 : 0`,
    },
    {
      type: 'formula',
      as: TOUCH,
      expr: `jexl:(${ref} && get(feature,"start") < ${region.end} && get(feature,"end") > ${region.start}) ? 1 : 0`,
    },
  ]
}

function rowKeys(table: FeatureTable, field: string) {
  return Array.from({ length: table.length }, (_, i) => {
    const row = table.row(i)
    const raw = row.get(field)
    const key =
      raw === undefined || raw === null || raw === '' ? undefined : String(raw)
    return { key: key ?? unnamedRow(field), row }
  })
}

function numbersOf(table: FeatureTable, field: string, read: string) {
  const out: Record<string, number> = {}
  for (const { key, row } of rowKeys(table, field)) {
    const value = row.get(read)
    out[key] = typeof value === 'number' ? value : Number.NaN
  }
  return out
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

/** How far the value sits from the nearest end the band actually closes. */
function bandMargin(value: number, [low, high]: Band) {
  const edges = [low, high].filter(e => e !== null)
  return edges.length === 0
    ? undefined
    : Math.min(...edges.map(e => Math.abs(value - e)))
}

/** Every number a `holds` expression compares against. */
export function holdsCutoffs(claim: PresenceClaim) {
  return claim.holds.flatMap(step =>
    'expr' in step
      ? [...step.expr.matchAll(/[<>]=?\s*(-?\d+(?:\.\d+)?)/g)].map(m =>
          Number(m[1]!),
        )
      : [],
  )
}

interface Parts {
  because: string[]
  caveats: string[]
  assumes: string[]
}

function resolveRange(
  claim: Claim,
  spec: MemberSpec,
  universe: readonly string[],
) {
  return Array.isArray(spec)
    ? [...new Set(spec)]
    : universe.filter(row => new RegExp(spec.match).test(row))
}

export function checkClaim(
  claim: Claim,
  observation: Observation,
  grammar: Grammar,
): Verdict {
  const parts: Parts = { because: [], caveats: [], assumes: [] }
  if (observation.refused !== undefined) {
    parts.caveats.push(observation.refused)
    return verdictOf(parts)
  }
  const { field, flatten } = claim.scope.rows
  const head: TransformStep[] = flatten
    ? [{ type: 'flatten', field: flatten, key: field }]
    : []
  const where = claim.where ?? []
  const run = (steps: TransformStep[]) =>
    grammar.runTransforms(observation.features, steps, grammar.jexl)

  const valueOp = claim.type === 'contrast' ? claim.value : claim.level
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
  // The window actually read, which the page body resolves from the claim's
  // own `loc` before the fetch.
  const region = observation.region ?? parseLoc(observation.loc)
  const derived: Derived = {
    loc: observation.loc,
    region,
    features: observation.features.length,
    rows: numbersOf(run([...head, tally(field)]), field, COUNT),
    subject: numbersOf(run([...head, ...where, tally(field)]), field, COUNT),
    reduced: numbersOf(
      run([...head, ...where, ...reduce]),
      field,
      claim.type === 'presence' ? COUNT : VALUE,
    ),
    counted: {},
  }
  const readable = readableFormula(valueOp)
  derived.counted = readable
    ? numbersOf(
        run([
          ...head,
          ...where,
          { type: 'formula', expr: readable, as: READABLE },
          {
            type: 'aggregate',
            groupby: [field],
            ops: [{ op: 'sum', field: READABLE, as: COUNT }],
          },
        ]),
        field,
        COUNT,
      )
    : derived.subject
  if (claim.type === 'presence' && claim.level) {
    derived.level = numbersOf(
      run([
        ...head,
        ...where,
        {
          type: 'aggregate',
          groupby: [field],
          ops: [{ ...claim.level, as: VALUE }],
        },
      ]),
      field,
      VALUE,
    )
  }
  if (region) {
    const table = run([
      ...head,
      ...where,
      ...windowFormulas(region),
      {
        type: 'aggregate',
        groupby: [field],
        ops: [
          { op: 'sum', field: INSIDE, as: INSIDE },
          { op: 'sum', field: TOUCH, as: TOUCH },
          { op: 'count', as: COUNT },
        ],
      },
    ])
    const inside = numbersOf(table, field, INSIDE)
    const touch = numbersOf(table, field, TOUCH)
    const total = numbersOf(table, field, COUNT)
    derived.window = Object.fromEntries(
      Object.keys(total).map(row => [
        row,
        {
          inside: inside[row] ?? 0,
          overhanging: (touch[row] ?? 0) - (inside[row] ?? 0),
          outside: (total[row] ?? 0) - (touch[row] ?? 0),
        } satisfies WindowFit,
      ]),
    )
  } else {
    parts.caveats.push(
      `neither the app nor this checker could resolve ${observation.loc} to a region, so no feature was held against the window`,
    )
  }
  if (region && !region.resolved) {
    parts.assumes.push(
      `the window ${region.refName}:${region.start + 1}-${region.end} was parsed from the claim, not resolved by the app, so no refName alias was applied`,
    )
  }

  const universe = Object.keys(derived.rows)
  if (observation.features.length === 0) {
    parts.caveats.push(
      `${claim.scope.trackId} answered no features over ${observation.loc}, so nothing read here speaks to the claim`,
    )
    return verdictOf(parts, derived)
  }

  const named = namedGroups(claim)
  const range = claim.scope.rows.covers
    ? resolveRange(claim, claim.scope.rows.covers, universe)
    : universe
  checkMapping(claim, parts, named, universe, range)
  const decisive = decisiveRows(claim, named, range)
  checkWindowFit(parts, derived, decisive)
  checkCoverage(parts, derived, decisive, valueOp)

  if (claim.type === 'presence') {
    presenceParts(claim, parts, derived, range, universe)
  } else {
    contrastParts(claim, parts, derived, universe)
  }
  return verdictOf(parts, derived)
}

function verdictOf(parts: Parts, derived?: Derived): Verdict {
  const verdict =
    parts.because.length > 0
      ? 'contradicted'
      : parts.caveats.length > 0
        ? 'not-checkable'
        : 'confirmed'
  return {
    verdict,
    ...parts,
    ...(verdict === 'not-checkable'
      ? { reason: parts.caveats.join('; ') }
      : {}),
    derived,
  }
}

function namedGroups(claim: Claim) {
  return claim.type === 'presence'
    ? [...claim.present, ...claim.absent, ...(claim.only ?? [])]
    : claim.groups.map(g => g.name)
}

function decisiveRows(
  claim: Claim,
  named: readonly string[],
  range: readonly string[],
) {
  const rows = named.flatMap(name => rowsOf(claim, name, range))
  const scansRange = claim.type === 'presence' && (claim.only ?? []).length > 0
  return [...new Set(scansRange ? [...rows, ...range] : rows)]
}

/**
 * A group the claim spells as a list is a mapping nothing in the data checks,
 * so the verdict names it and names the rows of the range it leaves out: a
 * flattering superset defeats `only` and a flattering subset satisfies
 * `present`, and the levels beside them are the only way to see it.
 */
function checkMapping(
  claim: Claim,
  parts: Parts,
  named: readonly string[],
  universe: readonly string[],
  range: readonly string[],
) {
  const empty = named.filter(name => rowsOf(claim, name, range).length === 0)
  if (empty.length > 0) {
    parts.caveats.push(
      `the claim names ${listed([...new Set(empty)])} and the data gives the group no rows`,
    )
  }
  const shadowed = named.filter(name => {
    const rows = rowsOf(claim, name, range)
    return universe.includes(name) && !(rows.length === 1 && rows[0] === name)
  })
  if (shadowed.length > 0) {
    parts.caveats.push(
      `the claim maps ${listed([...new Set(shadowed)])} to other rows, and ${shadowed.length === 1 ? 'it is' : 'they are'} ${shadowed.length === 1 ? 'a row' : 'rows'} the window holds in ${shadowed.length === 1 ? 'its' : 'their'} own right`,
    )
  }
  const carried = [...new Set(listedGroups(claim, named))]
  if (carried.length > 0) {
    const inside = new Set(carried.flatMap(name => rowsOf(claim, name, range)))
    const outside = range.filter(row => !inside.has(row))
    parts.assumes.push(
      `nothing in the data checks that ${carried.map(name => `${name} = ${listed(rowsOf(claim, name, range))}`).join('; ')}${outside.length > 0 ? `, and the range also holds ${listed(outside)}` : ''}`,
    )
  }
  if (!claim.scope.rows.covers) {
    parts.assumes.push(
      `the claim gives no row range, so it was judged against the ${universe.length} row${universe.length === 1 ? '' : 's'} this window held: ${listed(universe)}`,
    )
  }
}

/**
 * A feature overlapping the window by one base and running 50 kb past it is
 * not evidence about the window, and one with no overlap at all is not
 * evidence at all.
 */
function checkWindowFit(
  parts: Parts,
  derived: Derived,
  decisive: readonly string[],
) {
  const fits = derived.window
  if (!fits) {
    return
  }
  const stray = decisive.filter(row => (fits[row]?.outside ?? 0) > 0)
  if (stray.length > 0) {
    parts.caveats.push(
      `${hold(stray)} subject features that do not overlap ${windowText(derived)} at all`,
    )
  }
  const edge = decisive.filter(
    row => fits[row] && fits[row].inside === 0 && fits[row].overhanging > 0,
  )
  if (edge.length > 0) {
    parts.caveats.push(
      `every subject feature of ${listed(edge)} runs past an edge of ${windowText(derived)}, so the window decided nothing there`,
    )
  }
  const over = decisive.filter(
    row => fits[row] && fits[row].inside > 0 && fits[row].overhanging > 0,
  )
  if (over.length > 0) {
    parts.assumes.push(
      `${over.map(row => `${row} ${fits[row]!.overhanging} of ${fits[row]!.overhanging + fits[row]!.inside}`).join(', ')} subject features run past an edge of ${windowText(derived)}`,
    )
  }
}

function windowText(derived: Derived) {
  const region = derived.region
  return region
    ? `${region.refName}:${region.start + 1}-${region.end}`
    : derived.loc
}

/**
 * A weighted mean drops every point whose weight is missing, its value with
 * it, so a row's number can rest on one of its forty features without saying
 * so.
 */
function checkCoverage(
  parts: Parts,
  derived: Derived,
  decisive: readonly string[],
  valueOp: AggregateOp | undefined,
) {
  if (!valueOp?.field) {
    return
  }
  const short = decisive.filter(
    row =>
      (derived.subject[row] ?? 0) > 0 &&
      (derived.counted[row] ?? 0) < (derived.subject[row] ?? 0),
  )
  if (short.length === 0) {
    return
  }
  const text = short
    .map(
      row =>
        `${row} ${derived.counted[row] ?? 0} of ${derived.subject[row] ?? 0}`,
    )
    .join(', ')
  const what = `${valueOp.op} of ${valueOp.field}${valueOp.weight ? ` weighted by ${valueOp.weight}` : ''}`
  // Any drop, not a majority of them: the op's answer describes the features
  // it read, and a row where it read fewer is a row the claim did not scope.
  parts.caveats.push(
    `the ${what} could not read every subject feature, so its number is not the window's: ${text}`,
  )
}

type RowStatus = 'absent' | 'unmeasured' | 'measured'

function statusOf(derived: Derived, row: string): RowStatus {
  if (!(row in derived.rows)) {
    return 'absent'
  }
  return row in derived.subject ? 'measured' : 'unmeasured'
}

function presenceParts(
  claim: PresenceClaim,
  parts: Parts,
  derived: Derived,
  range: readonly string[],
  universe: readonly string[],
) {
  const only = claim.only ?? []
  if (
    claim.present.length === 0 &&
    claim.absent.length === 0 &&
    only.length === 0
  ) {
    parts.caveats.push(
      'the claim names no row as carrying or lacking the feature',
    )
  }
  const both = claim.present.filter(name => claim.absent.includes(name))
  if (both.length > 0) {
    parts.caveats.push(
      `the claim puts ${listed(both)} in both present and absent`,
    )
  }
  const carries = (row: string) => (derived.reduced[row] ?? 0) > 0
  const decisive = decisiveRows(claim, namedGroups(claim), range)
  // A row with features but none the claim's filter keeps, and a row the
  // window holds nothing for, both decide nothing. Reading either as "lacks
  // it" is the pilot's commonest error and reading it as "holds nothing" turns
  // a missing measurement into a contradiction.
  const byStatus = (want: RowStatus) =>
    decisive.filter(row => statusOf(derived, row) === want)
  const unmeasured = byStatus('unmeasured')
  if (unmeasured.length > 0) {
    parts.caveats.push(
      `${hold(unmeasured)} features the claim's own filter keeps none of, so the window says nothing about ${unmeasured.length === 1 ? 'it' : 'them'}`,
    )
  }
  const away = byStatus('absent')
  if (away.length > 0) {
    parts.caveats.push(
      `${claim.scope.trackId} holds no row ${listed(away)} over ${windowText(derived)}; it holds ${listed(universe.toSorted((a, b) => a.localeCompare(b, 'en')))}`,
    )
  }
  const measured = (name: string) =>
    rowsOf(claim, name, range).filter(
      row => statusOf(derived, row) === 'measured',
    )

  const empty = claim.present.filter(name =>
    measured(name).some(row => !carries(row)),
  )
  if (empty.length > 0) {
    const rows = empty.flatMap(name => measured(name).filter(r => !carries(r)))
    parts.because.push(
      `${hold(rows)} nothing here, where the claim puts ${listed(empty)} among the carriers`,
    )
  }
  const carrying = claim.absent.filter(name => measured(name).some(carries))
  if (carrying.length > 0) {
    const rows = carrying.flatMap(name => measured(name).filter(carries))
    parts.because.push(
      `${hold(rows)} it, where the claim says ${listed(carrying)} ${carrying.length === 1 ? 'lacks' : 'lack'} it`,
    )
  }
  if (only.length > 0) {
    const inside = new Set(only.flatMap(name => rowsOf(claim, name, range)))
    const extra = range.filter(
      row =>
        !inside.has(row) &&
        statusOf(derived, row) === 'measured' &&
        carries(row),
    )
    if (extra.length > 0) {
      parts.because.push(
        `${hold(extra)} it too, where the claim says only ${listed(only)} does`,
      )
    }
  }
  checkThreshold(claim, parts, derived, decisive)
  const idle = decisive.filter(
    row =>
      statusOf(derived, row) === 'measured' &&
      derived.reduced[row] === derived.subject[row],
  )
  if (idle.length === decisive.length && decisive.length > 0) {
    parts.assumes.push(
      "the claim's holds filter kept every subject feature, so carrying it means only that the row has one",
    )
  }
}

/**
 * A cutoff an author picked decides the claim, so the levels it separates are
 * printed and a step under `LEAST_SEPARATION` is refused: at the MS4A1
 * promoter the step is 11.3x and the verdict is the data's, at CD8A's 3' end
 * it is 1.03x and the verdict is the cutoff's.
 */
function checkThreshold(
  claim: PresenceClaim,
  parts: Parts,
  derived: Derived,
  decisive: readonly string[],
) {
  const cutoffs = holdsCutoffs(claim)
  if (cutoffs.length === 0) {
    return
  }
  if (!claim.level) {
    parts.caveats.push(
      `the claim's holds compares against ${listed(cutoffs.map(String))} and names no level, so nothing says what the cutoff separated`,
    )
    return
  }
  const levels = derived.level ?? {}
  const scored = decisive
    .filter(
      row => typeof levels[row] === 'number' && !Number.isNaN(levels[row]),
    )
    .map(row => [row, levels[row]!] as const)
    .toSorted((a, b) => b[1] - a[1])
  if (scored.length === 0) {
    return
  }
  const carriers = scored.filter(([row]) => (derived.reduced[row] ?? 0) > 0)
  const refused = scored.filter(([row]) => (derived.reduced[row] ?? 0) === 0)
  parts.assumes.push(
    `the cutoff ${listed(cutoffs.map(String))} ran over these levels, highest first: ${scored.map(([row, value]) => `${row} ${round(value)}`).join(', ')}`,
  )
  const lowest = carriers.at(-1)?.[1]
  const highest = refused[0]?.[1]
  if (lowest === undefined || highest === undefined || highest <= 0) {
    return
  }
  const step = lowest / highest
  if (step < LEAST_SEPARATION) {
    parts.caveats.push(
      `the cutoff separates ${carriers.at(-1)![0]} at ${round(lowest)} from ${refused[0]![0]} at ${round(highest)}, a step of ${round(step)}x against the ${LEAST_SEPARATION}x this checker asks of an author's cutoff`,
    )
  }
}

function contrastParts(
  claim: ContrastClaim,
  parts: Parts,
  derived: Derived,
  universe: readonly string[],
) {
  const [first, second] = claim.groups
  if (first.name === second.name) {
    parts.caveats.push(`the claim contrasts ${first.name} with itself`)
  }
  const openBands = claim.groups.filter(
    g => g.band && g.band[0] === null && g.band[1] === null,
  )
  if (openBands.length > 0) {
    parts.caveats.push(
      `${listed(openBands.map(g => g.name))} carries a band open at both ends, which admits every value`,
    )
  }
  const asserts = claim.groups.some(
    g => g.band && !(g.band[0] === null && g.band[1] === null),
  )
  if (!claim.direction && !asserts) {
    parts.caveats.push(
      'the claim gives neither a band for a group nor an order between them',
    )
  }
  const values = new Map<string, number>()
  for (const group of claim.groups) {
    const rows = rowsOf(claim, group.name, universe)
    if (rows.length > 1) {
      parts.caveats.push(
        `${group.name} covers ${rows.length} rows (${listed(rows)}) and this checker reduces the quantity per row; a group's own reduction needs an op over rows, which no step here writes`,
      )
      continue
    }
    const row = rows[0]
    const value = row === undefined ? undefined : derived.reduced[row]
    if (value === undefined || Number.isNaN(value)) {
      parts.caveats.push(
        `${group.name} has no ${claim.value.op} of ${claim.value.field ?? 'its rows'} over ${windowText(derived)}: of the ${row === undefined ? 0 : (derived.subject[row] ?? 0)} subject features the window left it, the op could read ${row === undefined ? 0 : (derived.counted[row] ?? 0)}`,
      )
      continue
    }
    values.set(group.name, value)
    if (group.band && !(group.band[0] === null && group.band[1] === null)) {
      if (inBand(value, group.band)) {
        const margin = bandMargin(value, group.band)
        parts.assumes.push(
          `${group.name} is ${round(value)}, inside the claimed ${bandText(group.band)} by ${round(margin ?? 0)}`,
        )
      } else {
        parts.because.push(
          `${group.name} is ${round(value)} here, outside the claimed ${bandText(group.band)}`,
        )
      }
    }
  }
  if (claim.direction && values.size === 2) {
    const a = values.get(first.name)!
    const b = values.get(second.name)!
    const ordered = claim.direction === 'greater' ? a > b : a < b
    if (ordered) {
      parts.assumes.push(
        `${first.name} is ${round(a)} and ${second.name} is ${round(b)}, a gap of ${round(Math.abs(a - b))}`,
      )
    } else {
      parts.because.push(
        `${first.name} is ${round(a)} and ${second.name} is ${round(b)}, so ${first.name} is not ${claim.direction === 'greater' ? 'above' : 'below'} ${second.name}`,
      )
    }
  }
}
