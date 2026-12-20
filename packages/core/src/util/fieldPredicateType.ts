// Import-free, so a type-only module naming a filter step (`markEncodingTypes.ts`)
// does not carry `fieldPredicate.ts`'s runtime graph, and `jbrowse validate`
// can carry a copy (`scripts/generateMarkRules.ts`).

/**
 * Vega-Lite's field predicate (ADR-238): the `field` of each record and the
 * tests its value must pass, every one given. A value is missing as a color
 * key reads it (`isMissing`: absent, empty, or a VCF's `DP=.`), and
 * `valid: false` selects exactly those. `noneOf` admits every value it does
 * not list, a missing value included. A comparison reads the value as a
 * number (`numericValue`), so a missing value and text that is no number
 * both fail it.
 *
 * A list value (VCF `FILTER`, an `AF` per ALT) is a set of members, its
 * missing members dropped and an empty set the missing value. An entry's
 * `equal`, `oneOf` and bounds hold when one member passes them all, so
 * `{ field: 'AF', gte: 0.1, lte: 0.5 }` needs one allele in the range, while
 * the same bounds as two entries may each hold on a different allele.
 * `noneOf` holds when no member is listed, the complement of `oneOf`.
 *
 * `compilePredicates` resolves each field once, before the loop, to a lane the
 * caller hands it, so the test it returns is a typed read and a compare per
 * record.
 *
 * Worked example: over a synteny payload whose `identity` lane is a
 * Float32Array, `[{ field: 'identity', gte: 0.9 }]` compiles to
 * `i => identity[i] >= Math.fround(0.9)`, NaN failing.
 */
export interface FieldPredicate {
  field: string
  equal?: string | number | boolean
  lt?: number
  lte?: number
  gt?: number
  gte?: number
  oneOf?: readonly (string | number | boolean)[]
  noneOf?: readonly (string | number | boolean)[]
  valid?: boolean
}

/**
 * What is wrong with an entry writing both `equal` and `oneOf`, which must
 * both pass: a `oneOf` listing the `equal` adds nothing, and one that does
 * not leaves no value passing. Undefined for an entry writing at most one.
 */
export function equalAndOneOfProblem({ equal, oneOf }: FieldPredicate) {
  const text = String(equal)
  const alike = oneOf?.find(v => String(v) === text)
  return equal === undefined || oneOf === undefined
    ? undefined
    : alike === equal
      ? `equal ${JSON.stringify(equal)} and a oneOf listing it must both pass, so the oneOf adds nothing; write equal alone`
      : alike !== undefined
        ? `equal ${JSON.stringify(equal)} and a oneOf listing ${JSON.stringify(alike)} must both pass, and a number and text compare apart, so only a value reading as the text "${text}" passes; write that alone`
        : `equal ${JSON.stringify(equal)} and a oneOf not listing it must both pass, so no value does; write one of them`
}

/** Whether a predicate states any test, which an empty `{ field }` does not. */
export function testsSomething(p: FieldPredicate) {
  return (
    p.equal !== undefined ||
    p.lt !== undefined ||
    p.lte !== undefined ||
    p.gt !== undefined ||
    p.gte !== undefined ||
    p.oneOf !== undefined ||
    p.noneOf !== undefined ||
    p.valid !== undefined
  )
}
