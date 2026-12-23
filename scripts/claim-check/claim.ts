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
 * Which rows the claim is about, and where a row's name is read.
 *
 * `flatten` names a record-valued field fanned out before anything else, each
 * entry's key written to `field` — a VCF record's `genotypes` becomes one row
 * per sample, as the grammar's `flatten` step spells it.
 *
 * `members` maps a group the sentence names to the rows it covers, for a label
 * that is not a row value. A samplesTsv column (`clade`) is row metadata and
 * never reaches a feature, so a claim about a clade has to carry its members;
 * the checker then holds every one of them against the rows the data has.
 */
export interface RowsSpec {
  field: string
  flatten?: string
  members?: Record<string, string[]>
}

export interface ClaimScope {
  assembly: string
  /** The window the claim applies to, as a locstring. Never the view's. */
  loc: string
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

/** The band a sentence puts a value in; `null` is an open end. */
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
   * A quantity printed per row beside the verdict and read by no decision.
   * Over a quantitative track `holds` is a threshold, and without the levels
   * behind it neither a confirmation nor a refusal can be audited.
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

/** What a read of the claim's own window answered. */
export interface Observation {
  /** The window the app resolved and read, which the checker prints back. */
  loc: string
  features: readonly Feature[]
  /** Why nothing could be read, where that is the answer. */
  refused?: string
}

/**
 * What the checker re-derived, printed with every verdict: a confirmation is
 * only worth as much as the numbers behind it.
 */
export interface Derived {
  loc: string
  /** Features the window held, before any filter of the claim's. */
  features: number
  /** Every row the window holds, and how many features it holds, before `where`. */
  rows: Record<string, number>
  /** Rows left after `where`: what the claim's subject filter kept. */
  subject: Record<string, number>
  /** Each row after `holds` (a carrier count) or after the aggregate (the quantity). */
  reduced: Record<string, number>
  /** A presence claim's `level` per row, where it names one. */
  level?: Record<string, number>
}

export type Verdict =
  | { verdict: 'confirmed'; derived: Derived }
  | { verdict: 'contradicted'; because: string[]; derived: Derived }
  | { verdict: 'not-checkable'; reason: string; derived?: Derived }

export function rowsOf(claim: Claim, name: string) {
  return claim.scope.rows.members?.[name] ?? [name]
}
