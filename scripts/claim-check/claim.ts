// A claim is a sentence from a caption or a reply, plus everything needed to
// re-derive it from the primary data. The pilot
// (~/src/grant-work/pilot-1b) found the errors are not invented numbers: they
// are right numbers attached to the wrong scope, so `scope` is the load-bearing
// member and every field of it is re-read rather than trusted.
//
// `says` holds the sentence verbatim and `Derived` holds what the data
// answered, which is the pair
// `agent-docs/ideas/ready/check-quoted-figures-reads-the-tutorials.md` wants
// for a quoted figure in prose. Nothing here reads a page yet.

import type {
  AggregateOp,
  FilterStep,
} from '../../packages/core/src/util/markEncodingTypes.ts'
import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'

/**
 * The rows a name covers: a list the claim carries, or `match`, a regular
 * expression over the row names the window actually held.
 *
 * A list is an unchecked mapping — nothing in the data says who is in a clade —
 * so every verdict resting on one says so. `match` is re-derived, which is why
 * a breed prefix (`^COLL`) is preferred to the 23 names it expands to.
 */
export type MemberSpec = string[] | { match: string }

/**
 * Which rows the claim is about, and where a row's name is read.
 *
 * `flatten` names a record-valued field fanned out before anything else, each
 * entry's key written to `field`, as the grammar's `flatten` step spells it —
 * a VCF record's `samples` becomes one row per sample.
 *
 * `covers` is the row range the sentence quantifies over, which is the figure's
 * rows and not necessarily the window's: a row the figure drew and the window
 * holds nothing for cannot be ruled in or out, and without `covers` the
 * checker cannot know it existed. Omitted, the window's own rows are the range
 * and the verdict says so.
 */
export interface RowsSpec {
  field: string
  flatten?: string
  members?: Record<string, MemberSpec>
  covers?: MemberSpec
}

export interface ClaimScope {
  assembly: string
  /** The window the claim applies to, as a locstring. Never the view's. */
  loc: string
  /**
   * One track, because the two claim types this slice implements read one.
   * Nothing declines a second: a co-location claim is two `jb.getFeatures`
   * calls and an interval test here, and the grammar's open
   * `ideas/waiting-on-a-call/a-lookup-step-joins-another-source-onto-the-rows.md`
   * is about a join inside a display, which this is not. Don't read the
   * singular as a decision.
   */
  trackId: string
  rows: RowsSpec
}

interface ClaimBase {
  id: string
  /** The sentence, verbatim. */
  says: string
  scope: ClaimScope
  /** Narrows the window's features to the claim's subject, as the grammar's filter. */
  where?: FilterStep[]
}

/** The band a sentence puts a value in; `null` is an open end, never both. */
export type Band = [number | null, number | null]

export interface ContrastGroup {
  /** A row value, or a key of `rows.members`. */
  name: string
  band?: Band
}

/** A quantity differs between two named groups. */
export interface ContrastClaim extends ClaimBase {
  type: 'contrast'
  /** The quantity, reduced per group by the grammar's aggregate. */
  value: AggregateOp
  groups: [ContrastGroup, ContrastGroup]
  /** How the first group's value stands to the second's. */
  direction?: 'greater' | 'less'
}

/** A feature is present or absent in a named subset. */
export interface PresenceClaim extends ClaimBase {
  type: 'presence'
  /** What makes a row a carrier, over the features `where` kept. */
  holds: FilterStep[]
  /**
   * The quantity `holds` thresholds, required whenever it compares a number:
   * a cutoff an author picked is sound where the rows it separates differ by
   * an order of magnitude and circular where they differ by 3%, and the levels
   * are what tell those apart.
   */
  level?: AggregateOp
  /** Every row of these carries it. */
  present: string[]
  /** No row of these carries it. */
  absent: string[]
  /**
   * No row outside these carries it — the sentence's "only", which is a
   * different assertion from `present`: "Only Collie-clade dogs carry it"
   * confines the carriers to the clade without putting every member among
   * them.
   */
  only?: string[]
}

export type Claim = ContrastClaim | PresenceClaim

/** The region the app resolved from a locstring and read. */
export interface ClaimRegion {
  refName: string
  /**
   * Every name the assembly has for that sequence. A feature comes back under
   * the FILE's spelling — the RPC renames the region it sends, not the
   * features it answers — so `Chr1` and `6909_Chr1` are one sequence and the
   * overlap test has to know it.
   */
  refNames?: string[]
  start: number
  end: number
  assemblyName?: string
  /** False where `check.ts` parsed the locstring itself, with no assembly to alias against. */
  resolved: boolean
}

/** What a read of the claim's own window answered. */
export interface Observation {
  /**
   * The locstring read, which is the claim's own `scope.loc`: the page body
   * passes that string to `jb.getFeatures` and nothing else may read a
   * different window and hand the result to a claim.
   */
  loc: string
  /** What the app resolved it to. Absent, the checker parses `loc` itself. */
  region?: ClaimRegion
  features: readonly Feature[]
  /** Why nothing could be read, where that is the answer. */
  refused?: string
}

/** How a row's subject features sit against the region that was read. */
export interface WindowFit {
  inside: number
  overhanging: number
  outside: number
}

/**
 * What the checker re-derived, printed with every verdict: a confirmation is
 * only worth as much as the numbers behind it.
 */
export interface Derived {
  loc: string
  region?: ClaimRegion
  /** Features the window held, before any filter of the claim's. */
  features: number
  /** Every row the window holds, and how many features it holds, before `where`. */
  rows: Record<string, number>
  /** Features per row after `where`: what the claim's subject filter kept. */
  subject: Record<string, number>
  /** Each row after `holds` (a carrier count) or after the aggregate (the quantity). */
  reduced: Record<string, number>
  /** Subject features per row whose value and weight the reducing op could read. */
  counted: Record<string, number>
  /** A presence claim's `level` per row. */
  level?: Record<string, number>
  window?: Record<string, WindowFit>
}

export interface Verdict {
  verdict: 'confirmed' | 'contradicted' | 'not-checkable'
  /** The caveats joined, for a caller that wants one line. */
  reason?: string
  /** What the data contradicts. */
  because: string[]
  /** What this window cannot decide. */
  caveats: string[]
  /** What the verdict rests on, printed whatever the verdict is. */
  assumes: string[]
  derived?: Derived
}

/** A row the grammar filed under its missing-value catch-all, named so it is visible. */
export function unnamedRow(field: string) {
  return `(no ${field})`
}

export function rowsOf(
  claim: Claim,
  name: string,
  universe: readonly string[],
): string[] {
  const spec = claim.scope.rows.members?.[name]
  if (spec === undefined) {
    return [name]
  }
  if (Array.isArray(spec)) {
    return [...new Set(spec)]
  }
  const re = new RegExp(spec.match)
  return universe.filter(row => re.test(row))
}

/** Names whose rows the claim carries rather than derives from the data. */
export function listedGroups(claim: Claim, names: readonly string[]) {
  return names.filter(name => Array.isArray(claim.scope.rows.members?.[name]))
}
