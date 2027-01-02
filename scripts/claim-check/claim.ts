// A claim is a sentence from a caption or a reply, plus everything needed to
// re-derive it from the primary data. The pilot
// (~/src/grant-work/pilot-1b) found the errors are not invented numbers: they
// are right numbers attached to the wrong scope, so `scope` is the load-bearing
// member and every field of it is re-read rather than trusted.
//
// What a claim may ask is narrow on purpose. A test is one field against one
// cutoff, a list of values or a count of alleles, never an expression: the
// checker has to know what was asked to know what would answer it, and a
// question that does not fit is one it says it cannot check.
//
// Three true sentences it refuses, or reads more loosely than a reader might:
//
//   - "No dog has a duplication here", where no feature here is one: that reads
//     the same as a value misspelt.
//   - "Only the clade carries it", where a member of the clade is `./.`: every
//     row the claim is about has to be measured.
//   - `copies: 2` is at least two copies, which is homozygous in a diploid and
//     not in a tetraploid, and which a hemizygous carrier does not have.

import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'

/**
 * The rows a name covers: a list the claim carries, or `match`, a regular
 * expression over the row names the window held. Nothing in the data says who
 * is in a clade, so the verdict prints the rows either one took.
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

/**
 * One question of one field. A feature with no value there answers none of
 * them.
 *
 * A cutoff is above 0, and a value within `CUTOFF_STEP` of it on either side
 * answers nothing, since the author picked it. `is` lists the values that
 * count, each of which some feature here has to hold: a category, or an exact
 * whole number such as a copy number, which no cutoff could tell from the next.
 *
 * `atLeast` is true of a row one of whose features it is true of. `atMost` and
 * `is` describe all of a row, so one holding both kinds is undecided.
 * `anywhere` makes `is` the first sort, for "reaches 5 copies somewhere" or "has
 * wolf ancestry here": a row lacks it only where every feature is off the list.
 * Never put it on a word that means lacking: one absent copy of a gene makes
 * `is: ['absent'], anywhere: true` true of a row that has another.
 */
export type FieldTest =
  | { field: string; atLeast: number }
  | { field: string; atMost: number }
  | { field: string; is: (string | number)[]; anywhere?: true }

/**
 * Whether a VCF sample's `GT` has at least `copies` copies of the record's ALT
 * allele: 1 for "carry it", 2 for "carry two".
 */
export interface GenotypeTest {
  copies: number
}

interface ClaimBase {
  id: string
  /** The sentence, verbatim. */
  says: string
  scope: ClaimScope
  /** Narrows the window's features to the claim's subject: every test must hold. */
  where?: FieldTest[]
}

/** The band a sentence puts a value in; `null` is an open end, never both. */
export type Band = [number | null, number | null]

export interface ContrastGroup {
  /** A row value, or a key of `rows.members`, of one row. */
  name: string
  band?: Band
}

/** What a row's features reduce to, a mean per base and times any `weight`. */
export interface Quantity {
  op: 'mean' | 'min' | 'max'
  field: string
  weight?: string
}

/** A quantity differs between two named groups. */
export interface ContrastClaim extends ClaimBase {
  type: 'contrast'
  value: Quantity
  groups: [ContrastGroup, ContrastGroup]
  /** How the first group's value stands to the second's. */
  direction?: 'greater' | 'less'
}

/** A feature is present or absent in a named subset. */
export interface PresenceClaim extends ClaimBase {
  type: 'presence'
  /** What makes a row a carrier: a feature of the subject this is true of. */
  holds: FieldTest | GenotypeTest
  /** Every row of these carries it. */
  present: string[]
  /** No row of these carries it. */
  absent: string[]
  /**
   * At least one row of each of these carries it and no row outside them does —
   * the sentence's "only", which is a different assertion from `present`: "Only
   * Collie-clade dogs carry it" confines the carriers to the clade without
   * putting every member among them.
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
  /** Why the read failed, which leaves no claim to judge. */
  refused?: string
}

/** What one row's features came to. Only `carries`, `lacks` and a `value` decide anything. */
export interface Reading {
  state: 'carries' | 'lacks' | 'valued' | 'undecided'
  /** Why it decides nothing, where it does not. */
  why?: string
  /** What the row answered with: a genotype, a category, or its nearest value to the cutoff. */
  reads?: string
  /** A contrast's quantity, over the bases the row was measured on. */
  value?: number
  /** The same with the rest of the window counted as 0, which a file may leave out. */
  filled?: number
  /** What the weights of a contrast's features add up to. */
  weight?: number
  /** The row's features of the subject, those that decide nothing included. */
  held: number
  /** Those the reading rests on, which in a carrier are the ones that carry it, and the separate places and bases they cover. */
  features: number
  places: number
  bases: number
}

export interface Derived {
  region: ClaimRegion
  /** Features the window held, before anything of the claim's. */
  features: number
  rows: Record<string, Reading>
}

/**
 * `not-checkable` is an answer about the claim or its data and `read-failed` is
 * not: a host that is down says nothing about what its file can decide.
 */
export type VerdictName =
  | 'confirmed'
  | 'contradicted'
  | 'not-checkable'
  | 'read-failed'

export interface Verdict {
  verdict: VerdictName
  /** The caveats joined, for a caller that wants one line. */
  reason?: string
  /** What the data contradicts. */
  because: string[]
  /** What this claim or this window cannot decide. */
  caveats: string[]
  /** What the verdict rests on, printed whatever the verdict is. */
  assumes: string[]
  derived?: Derived
}
