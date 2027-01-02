// Re-derives a claim from the features of its own window and answers
// confirmed, contradicted or not-checkable, or read-failed where nothing could
// be read.
//
// Three steps, in this order:
//
//   1. Refuse a claim that asks nothing this checker can read, or that is
//      ambiguous on this data: `claimProblems`, then `groupsOf`,
//      `valueProblems` and `alleleProblems`. Nothing is decided from one.
//   2. Read each row by itself. A row carries it, lacks it, has a value, or is
//      undecided with a reason, and an undecided row supports nothing and
//      contradicts nothing.
//   3. Hold the rows against what the claim says of them. A contradiction by
//      one row stands whatever another leaves undecided, and a confirmation
//      needs every row the claim is about.

import { fieldReader } from '../../packages/core/src/util/fieldReader.ts'
import { numericValue } from '../../packages/core/src/util/numericValue.ts'
import { claimProblems } from './claimProblems.ts'
import { alleleProblems, asker, testText, valueProblems } from './fieldTests.ts'
import { grouped, listed, plural, told } from './text.ts'
import { LEAST_GAP, LEAST_PLACES, LEAST_SHARE } from './thresholds.ts'
import { basesIn, basesOf, basesShared, placesOf, windowFit } from './window.ts'

import type { FeatureTable } from '../../packages/core/src/util/featureTable.ts'
import type { JexlInstance } from '../../packages/core/src/util/jexlStrings.ts'
import type { TransformStep } from '../../packages/core/src/util/markEncodingTypes.ts'
import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type {
  Claim,
  ClaimRegion,
  ContrastClaim,
  MemberSpec,
  Observation,
  PresenceClaim,
  Quantity,
  Reading,
  Verdict,
  VerdictName,
} from './claim.ts'
import type { Places } from './window.ts'

/** Core's reduction, handed in: the page takes it off `jb.require`. */
export interface Grammar {
  runTransforms: (
    input: readonly Feature[],
    steps: readonly TransformStep[],
    jexl?: JexlInstance,
  ) => FeatureTable
  jexl: JexlInstance
}

/** A feature of the claim's subject, and why it might not be one. */
interface Subject {
  feature: Feature
  row: string
  unclear?: string
}

/** One row's reading with the bases it rests on. */
type Row = Reading & { on: Places }

interface Parts {
  because: string[]
  caveats: string[]
  assumes: string[]
}

/** A locstring, for a caller with no assembly to resolve one against. */
export function parseLoc(loc: string): ClaimRegion | undefined {
  const m = /^(?:\{[^}]*\})?\s*([^\s:]+):([\d,]+)-+([\d,]+)$/.exec(loc.trim())
  return m
    ? {
        refName: m[1]!,
        start: Number(m[2]!.replaceAll(',', '')) - 1,
        end: Number(m[3]!.replaceAll(',', '')),
        resolved: false,
      }
    : undefined
}

function regionText({ refName, start, end }: ClaimRegion) {
  return `${refName}:${start + 1}-${end}`
}

function verdictOf(verdict: VerdictName, parts: Partial<Parts>): Verdict {
  const { because = [], caveats = [], assumes = [] } = parts
  return {
    verdict,
    ...(because.length === 0 && caveats.length > 0
      ? { reason: caveats.join('; ') }
      : {}),
    because,
    caveats,
    assumes,
  }
}

/** The rows each name the claim uses covers, and the range it quantifies over. */
function groupsOf(claim: Claim, held: readonly string[]) {
  const { covers, members = {} } = claim.scope.rows
  const rowsOf = (spec: MemberSpec, among: readonly string[]) => [
    ...new Set(
      Array.isArray(spec)
        ? spec
        : among.filter(row => new RegExp(spec.match).test(row)),
    ),
  ]
  const range = covers ? rowsOf(covers, held) : [...held]
  const known = [...new Set([...held, ...range])]
  const names =
    claim.type === 'presence'
      ? [...claim.present, ...claim.absent, ...(claim.only ?? [])]
      : claim.groups.map(g => g.name)
  const groups = new Map(
    names.map(name => [
      name,
      Object.hasOwn(members, name) ? rowsOf(members[name]!, known) : [name],
    ]),
  )
  const all = (of: readonly string[]) => [
    ...new Set(of.flatMap(name => groups.get(name) ?? [])),
  ]
  const both = (a: readonly string[], b: readonly string[]) =>
    all(a).filter(row => all(b).includes(row))
  const shared =
    claim.type === 'presence'
      ? both(claim.present, claim.absent)
      : both([claim.groups[0].name], [claim.groups[1].name])
  const only = (claim.type === 'presence' && claim.only) || []
  const problems = [
    ...[...groups].flatMap(([name, rows]) => [
      ...(rows.length === 0 ? [`no row here is one of ${name}`] : []),
      ...(known.includes(name) && rows.join() !== name
        ? [`${name} is a row here and the claim gives its name to other rows`]
        : []),
      ...(claim.type === 'contrast' && rows.length > 1
        ? [
            `${name} is ${rows.length} rows, ${listed(rows)}, and a contrast is of one row's value with another's`,
          ]
        : []),
    ]),
    ...(shared.length > 0
      ? [`the claim puts ${listed(shared)} on both sides`]
      : []),
    ...(covers && all(names).some(row => !range.includes(row))
      ? [
          `the rows the claim covers leave out ${listed(all(names).filter(row => !range.includes(row)))}, which it names`,
        ]
      : []),
    ...(only.length > 0 && range.every(row => all(only).includes(row))
      ? [`no row here is outside ${listed(only)}, so "only" rules nothing out`]
      : []),
  ]
  const given = [...groups].filter(([name]) => Object.hasOwn(members, name))
  return {
    range,
    groups,
    problems,
    /** What the reader has to check, since nothing in the data does. */
    assumes: [
      ...given.map(
        ([name, rows]) =>
          `the claim, and nothing in the data, says ${name} is ${rows.join(', ')}`,
      ),
      ...(covers
        ? []
        : [
            `the claim gives no row range, so it was judged against the ${plural(held.length, 'row')} this window held: ${listed(held)}`,
          ]),
    ],
  }
}

function rowFrom(
  state: Reading['state'],
  features: readonly Feature[],
  region: ClaimRegion,
  more: Pick<Reading, 'why' | 'reads' | 'value'> & { held?: number } = {},
): Row {
  const on = placesOf(features, region)
  return {
    state,
    held: features.length,
    ...more,
    features: features.length,
    places: on.length,
    bases: basesOf(on),
    on,
  }
}

/** What a value rests on where that is too little to speak for the window. */
function tooLittle({ places, bases }: Row, { start, end }: ClaimRegion) {
  return places < LEAST_PLACES && bases < LEAST_SHARE * (end - start)
    ? `measured at ${plural(places, 'place')} over ${bases} of the window's ${end - start} bp, where ${LEAST_PLACES} places or half the window would do`
    : undefined
}

function carrierRow(
  claim: PresenceClaim,
  subject: readonly Subject[],
  region: ClaimRegion,
): Row {
  const ask = asker(claim.holds)
  const answers = subject
    .map(s => ({ ...s, ...ask(s.feature) }))
    .toSorted((a, b) => b.rank - a.rank)
  const clear = answers.filter(a => !a.unclear && a.holds !== undefined)
  const carrying = clear.filter(a => a.holds)
  // a feature that does not hold it leaves nothing open by being unclear
  const open = answers.find(
    a => a.holds !== false && (a.unclear ?? a.holds === undefined),
  )
  const features = (of: typeof answers) => of.map(a => a.feature)
  return carrying.length > 0
    ? rowFrom('carries', features(carrying), region, {
        reads: carrying[0]!.reads,
        held: clear.length,
      })
    : open
      ? rowFrom('undecided', features(clear), region, {
          reads: open.reads,
          why: `reads ${open.reads}${open.unclear ? `, on a feature that ${open.unclear}` : ''}`,
        })
      : clear.length > 0
        ? rowFrom('lacks', features(clear), region, { reads: clear[0]!.reads })
        : rowFrom('undecided', [], region, {
            why: 'holds only features that touch the window or may not be the subject',
          })
}

/**
 * A row lacks something only where it was looked for: over most of the bases
 * each row that carries it does so on, and, where none does, over enough of the
 * window for a value to speak for it. Genotypes are all of one record.
 */
function lacksWhereLooked(
  rows: ReadonlyMap<string, Row>,
  claim: PresenceClaim,
  region: ClaimRegion,
) {
  const carriers = [...rows].filter(([, row]) => row.state === 'carries')
  const isValue = 'atLeast' in claim.holds || 'atMost' in claim.holds
  return new Map(
    [...rows].map(([name, row]) => {
      const apart = carriers.find(
        ([, carrier]) =>
          basesShared(row.on, carrier.on) < LEAST_SHARE * carrier.bases,
      )
      const why =
        row.state !== 'lacks'
          ? undefined
          : apart
            ? `measured on ${basesShared(row.on, apart[1].on)} of the ${apart[1].bases} bp ${apart[0]} carries it on`
            : isValue
              ? tooLittle(row, region)
              : undefined
      return [name, why ? { ...row, state: 'undecided' as const, why } : row]
    }),
  )
}

function quantityText({ op, field, weight }: Quantity) {
  return op === 'mean'
    ? `the mean of ${field} per base${weight ? `, times ${weight}` : ''}`
    : `the ${op} of ${field}`
}

const VALUE = 'claimValue'
const WEIGHT = 'claimWeight'

/**
 * A row's quantity by the grammar's own aggregate. A mean counts each feature
 * by the bases of the window it covers, times the weight the claim names, so a
 * long run of signal is not one vote against each short one. Features of one
 * length, as methylation calls are, count alike.
 */
function reduce(
  { op, field, weight }: Quantity,
  features: readonly Feature[],
  region: ClaimRegion,
  { runTransforms, jexl }: Grammar,
) {
  const bases = `(min(get(feature,"end"), ${region.end}) - max(get(feature,"start"), ${region.start}))`
  const table = runTransforms(
    features,
    [
      {
        type: 'formula',
        as: WEIGHT,
        expr: `jexl:max(1, ${bases})${weight ? ` * parseFloat(get(feature,${JSON.stringify(weight)}))` : ''}`,
      },
      {
        type: 'aggregate',
        ops: [
          {
            op,
            field,
            as: VALUE,
            ...(op === 'mean' ? { weight: WEIGHT } : {}),
          },
        ],
      },
    ],
    jexl,
  )
  return Number(table.row(0).get(VALUE))
}

function valuedRow(
  quantity: Quantity,
  subject: readonly Subject[],
  region: ClaimRegion,
  grammar: Grammar,
): Row {
  const { op, field, weight } = quantity
  const readers = [field, ...(weight ? [weight] : [])].map(
    ref => [ref, fieldReader(ref, undefined)] as const,
  )
  const within = subject.filter(s => windowFit(s.feature, region) === 'within')
  const features = within.map(s => s.feature)
  const unread = readers.flatMap(([ref, read]) => {
    const count = features.filter(
      f => !Number.isFinite(numericValue(read(f))),
    ).length
    return count > 0
      ? [`has no ${ref} on ${count} of ${plural(features.length, 'feature')}`]
      : []
  })
  const unclear = within.find(s => s.unclear)?.unclear
  const row = rowFrom('valued', features, region)
  const covered = features.reduce((sum, f) => sum + basesIn(f, region), 0)
  const why =
    features.length === 0
      ? 'holds no subject feature in the window'
      : unclear
        ? `holds a feature that ${unclear}`
        : unread.length > 0
          ? unread.join(', ')
          : op === 'mean' && covered > row.bases
            ? 'holds features that overlap each other, so a mean counts some bases twice'
            : tooLittle(row, region)
  const value = why ? Number.NaN : reduce(quantity, features, region, grammar)
  return Number.isNaN(value)
    ? { ...row, state: 'undecided', why: why ?? `has no weight in ${weight}` }
    : { ...row, value }
}

/** What the claim's rows say against a presence claim. */
function presenceProblems(
  claim: PresenceClaim,
  rows: ReadonlyMap<string, Row>,
  { groups, range }: ReturnType<typeof groupsOf>,
) {
  const among = (of: readonly string[], state: Reading['state']) =>
    of.filter(row => rows.get(row)?.state === state)
  const reading = (of: readonly string[]) =>
    grouped(of, row => `reads ${rows.get(row)!.reads}`)
  const only = claim.only ?? []
  const inside = new Set(only.flatMap(name => groups.get(name)!))
  const extra = only.length > 0 ? range.filter(row => !inside.has(row)) : []
  const sides = [
    ...claim.present.map(name => ({
      against: among(groups.get(name)!, 'lacks'),
      says: `${name} carries it`,
    })),
    ...claim.absent.map(name => ({
      against: among(groups.get(name)!, 'carries'),
      says: `${name} lacks it`,
    })),
    // "Only X and Y carry it" says that X does and that Y does. A row that is
    // undecided could be the carrier.
    ...only.map(name => {
      const of = groups.get(name)!
      const lacking = among(of, 'lacks')
      return {
        against: lacking.length === of.length ? lacking : [],
        says: `${name} is among the only ones to carry it`,
      }
    }),
    {
      against: among(extra, 'carries'),
      says: `only ${listed(only)} carries it`,
    },
  ]
  return sides.flatMap(({ against, says }) =>
    against.length > 0
      ? [`${reading(against)}, where the claim says ${says}`]
      : [],
  )
}

/** What the two rows say of a contrast, added to `parts`. */
function judgeContrast(
  claim: ContrastClaim,
  rows: ReadonlyMap<string, Row>,
  groups: ReadonlyMap<string, readonly string[]>,
  parts: Parts,
) {
  const [a, b] = claim.groups.map(g => rows.get(groups.get(g.name)![0]!))
  for (const [i, { name, band }] of claim.groups.entries()) {
    const value = [a, b][i]?.value
    if (band && value !== undefined) {
      const [low, high] = band
      const ends = band.filter(end => end !== null)
      const inside =
        (low === null || value >= low) && (high === null || value <= high)
      parts[inside ? 'assumes' : 'because'].push(
        `${name} is ${told(value, ends)}, ${inside ? 'inside' : 'outside'} the claimed ${low === null ? `at most ${high}` : high === null ? `at least ${low}` : `${low} to ${high}`}`,
      )
    }
  }
  if (claim.direction && a?.value !== undefined && b?.value !== undefined) {
    const [first, second] = claim.groups.map(g => g.name)
    const gap = a.value - b.value
    const both = `${first} is ${told(a.value, [b.value])} and ${second} is ${told(b.value, [a.value])}`
    const shared = basesShared(a.on, b.on)
    const larger = Math.max(Math.abs(a.value), Math.abs(b.value))
    if (shared < LEAST_SHARE * Math.max(a.bases, b.bases)) {
      parts.caveats.push(
        `${both}, measured on ${shared} bp in common, of ${a.bases} and ${b.bases}, so the gap may be one between places`,
      )
    } else if (
      claim.value.op === 'mean' &&
      Math.abs(gap) <= LEAST_GAP * larger
    ) {
      parts.caveats.push(
        `${first} and ${second} are both ${told(a.value)} to within rounding, so neither is above the other`,
      )
    } else {
      const ordered = claim.direction === 'greater' ? gap > 0 : gap < 0
      parts[ordered ? 'assumes' : 'because'].push(
        `${both}, ${ordered ? `a gap of ${told(Math.abs(gap))}` : `where the claim says ${first} is ${claim.direction} than ${second}`}`,
      )
    }
  }
}

export function checkClaim(
  claim: Claim,
  observation: Observation,
  grammar: Grammar,
): Verdict {
  if (observation.refused !== undefined) {
    return verdictOf('read-failed', { caveats: [observation.refused] })
  }
  const malformed = claimProblems(claim)
  if (malformed.length > 0) {
    return verdictOf('not-checkable', { caveats: malformed })
  }
  const { loc, features } = observation
  const region = observation.region ?? parseLoc(loc)
  if (!region || features.length === 0) {
    return verdictOf('not-checkable', {
      caveats: [
        region
          ? `${claim.scope.trackId} answered no features over ${loc}`
          : `nothing could resolve ${loc} to a region`,
      ],
    })
  }

  const { field, flatten } = claim.scope.rows
  const where = claim.where ?? []
  const table = grammar.runTransforms(
    features,
    flatten ? [{ type: 'flatten', field: flatten, key: field }] : [],
    grammar.jexl,
  )
  const fanned = Array.from({ length: table.length }, (_, i) => table.row(i))
  const rowNames = fanned.map(f => {
    const name = f.get(field)
    return name === undefined || name === null || name === ''
      ? `(no ${field})`
      : String(name)
  })
  const asks = where.map(asker)
  const subject = fanned.flatMap((feature, i): Subject[] => {
    const fit = windowFit(feature, region)
    const answers = asks.map(ask => ask(feature))
    const unsure = answers.find(a => a.holds === undefined)
    return fit === 'outside' || answers.some(a => a.holds === false)
      ? []
      : [
          {
            feature,
            row: rowNames[i]!,
            unclear:
              fit === 'edge'
                ? 'only touches the window'
                : unsure && `reads ${unsure.reads} and may not be the subject`,
          },
        ]
  })

  const named = groupsOf(claim, [...new Set(rowNames)])
  const asked = claim.type === 'presence' ? [...where, claim.holds] : [...where]
  const assumes = [
    ...(region.resolved
      ? []
      : [
          `the window ${regionText(region)} was parsed from the claim, so no refName alias was applied`,
        ]),
    ...named.assumes,
  ]
  const ambiguous = [
    ...named.problems,
    ...asked.flatMap(test => valueProblems(test, fanned)),
    ...(claim.type === 'presence' && 'copies' in claim.holds
      ? alleleProblems(subject)
      : []),
  ]
  if (ambiguous.length > 0) {
    return verdictOf('not-checkable', { caveats: ambiguous, assumes })
  }

  const read = new Map(
    [...Map.groupBy(subject, s => s.row)].map(([row, of]) => [
      row,
      claim.type === 'presence'
        ? carrierRow(claim, of, region)
        : valuedRow(claim.value, of, region, grammar),
    ]),
  )
  const rows =
    claim.type === 'presence' ? lacksWhereLooked(read, claim, region) : read
  const decisive = [
    ...new Set([
      ...[...named.groups.values()].flat(),
      ...(claim.type === 'presence' && claim.only?.length ? named.range : []),
    ]),
  ]
  const undecided = decisive.filter(
    row => (rows.get(row)?.state ?? 'undecided') === 'undecided',
  )
  const answered = decisive.filter(row => rows.has(row))
  const beyond = [...rows.keys()].filter(
    row => rows.get(row)!.state === 'carries' && !named.range.includes(row),
  )
  const parts: Parts = {
    because:
      claim.type === 'presence' ? presenceProblems(claim, rows, named) : [],
    caveats:
      undecided.length > 0
        ? [
            `undecided: ${grouped(undecided, row => rows.get(row)?.why ?? (rowNames.includes(row) ? 'holds no feature the claim is about' : `${claim.scope.trackId} has no such row over ${regionText(region)}`))}`,
          ]
        : [],
    assumes: [
      ...assumes,
      `the claim asks for ${claim.type === 'presence' ? testText(claim.holds) : quantityText(claim.value)}${where.length > 0 ? `, of features with ${where.map(testText).join(' and ')}` : ''}`,
      ...(answered.length > 0
        ? [
            `of the window's ${region.end - region.start} bp: ${grouped(
              answered,
              row => {
                const {
                  state,
                  reads,
                  held,
                  features: n,
                  places,
                  bases,
                } = rows.get(row)!
                return `${state}${reads === undefined ? '' : ` at ${reads}`} on ${n} of ${plural(held, 'feature')} at ${plural(places, 'place')}, ${bases} bp`
              },
            )}`,
          ]
        : []),
      ...(beyond.length > 0
        ? [
            `outside the rows the claim covers, and not counted: ${grouped(beyond, row => `reads ${rows.get(row)!.reads}`)}`,
          ]
        : []),
    ],
  }
  if (claim.type === 'contrast') {
    judgeContrast(claim, rows, named.groups, parts)
  }
  return {
    ...verdictOf(
      parts.because.length > 0
        ? 'contradicted'
        : parts.caveats.length > 0
          ? 'not-checkable'
          : 'confirmed',
      parts,
    ),
    derived: {
      region,
      features: features.length,
      rows: Object.fromEntries(
        [...rows].map(([row, { on: _, ...reading }]) => [row, reading]),
      ),
    },
  }
}
