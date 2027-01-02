import { fieldReader } from '../../packages/core/src/util/fieldReader.ts'
import { isMissing, valueText } from '../../packages/core/src/util/groupKeys.ts'
import { numericValue } from '../../packages/core/src/util/numericValue.ts'
import { listed, plural, told } from './text.ts'
import { CUTOFF_STEP } from './thresholds.ts'

import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type { FieldTest, GenotypeTest } from './claim.ts'

export type Test = FieldTest | GenotypeTest

/** What one feature says to a test: `holds` is undefined where it leaves it open. */
export interface Answer {
  holds: boolean | undefined
  reads: string
  /** Higher is nearer to holding, among features of one row. */
  rank: number
}

export const GENOTYPE = /^[/|]?(\d+|\.)([/|](\d+|\.))*$/
// a deleted copy, and the reference-block placeholders: none is a variant
const NO_ALLELE = new Set(['*', '<*>', '<NON_REF>'])

function altsOf(feature: Feature) {
  const alt: unknown = feature.get('ALT')
  return Array.isArray(alt) ? alt.map(String) : []
}

/**
 * Whether a genotype has `copies` copies of the ALT allele, whatever its ploidy
 * or phasing, and undefined where its uncalled copies leave that open.
 *
 * `./.` was not measured. In `0/.` one copy was read and is reference, so it
 * holds no two copies, and whether it holds one is open: the variant displays
 * paint it as reference, which a claim of absence cannot rest on. `1/.` holds
 * one copy, and whether it holds two is open.
 */
function copiesAnswer(feature: Feature, copies: number): Answer {
  const reads = valueText(feature.get('GT'))
  const alts = altsOf(feature)
  const alleles = GENOTYPE.test(reads) ? (reads.match(/\d+|\./g) ?? []) : []
  const called = alleles.filter(
    a => a !== '.' && !NO_ALLELE.has(alts[Number(a) - 1] ?? ''),
  )
  const held = called.filter(a => a !== '0').length
  const open = alleles.length - called.length
  return {
    holds:
      called.length === 0
        ? undefined
        : held >= copies
          ? true
          : held + open >= copies
            ? undefined
            : false,
    reads: alleles.length > 0 ? reads : 'no genotype',
    rank: held,
  }
}

// what a file writes, in any case, for a category it did not measure
const UNMEASURED = new Set(
  '|.|-|?|na|n/a|nan|none|null|unknown|no_call|missing'.split('|'),
)

function isUnmeasured(text: string) {
  return UNMEASURED.has(text.toLowerCase())
}

/** The words of a value in any case, as text another's can be looked for in. */
function wordsOf(text: string) {
  return ` ${(text.toLowerCase().match(/[\p{L}\p{N}_-]+/gu) ?? []).join(' ')} `
}

/**
 * The numbers between which a value off the list is one its author ruled out.
 * One above the list may be more of the same, and so may one below a list that
 * reaches down to 1, a loss. A list of 0, 1, 2 and on with no gap is of
 * everything up to its top, and rules out the rest.
 */
function ruledOut(listed: readonly string[]) {
  const numbers = listed
    .map(Number)
    .filter(n => Number.isFinite(n))
    .toSorted((a, b) => a - b)
  const isRun = new Set(numbers).size === (numbers.at(-1) ?? -1) + 1
  return numbers.length === 0 || (numbers[0] === 0 && isRun)
    ? [-Infinity, Infinity]
    : [numbers[0]! <= 1 ? numbers[0]! : -Infinity, numbers.at(-1)!]
}

/**
 * The question a test puts to each feature. A value off an `is` list leaves it
 * open where it may yet be what the list means: a number `ruledOut` does not
 * cover, except in `where`, which `picks` the subject by it, the same value in
 * another case, or one with a listed value among its words.
 */
export function asker(test: Test, picks = false): (feature: Feature) => Answer {
  if ('copies' in test) {
    return feature => copiesAnswer(feature, test.copies)
  }
  const { field } = test
  const read = fieldReader(field, undefined)
  const open = (reads: string) => ({ holds: undefined, reads, rank: -Infinity })
  if ('is' in test) {
    const values = test.is.map(value => String(value).trim())
    const counted = new Set(values)
    const words = values.map(wordsOf)
    const [low, high] = picks ? [-Infinity, Infinity] : ruledOut(values)
    return feature => {
      const reads = valueText(read(feature)).trim()
      const number = Number(reads)
      return isUnmeasured(reads)
        ? open(`no ${field}`)
        : counted.has(reads)
          ? { holds: true, reads, rank: 0 }
          : number > high! || number < low!
            ? open(
                `${reads}, ${number > high! ? 'above' : 'below'} every ${field} the claim lists`,
              )
            : words.some(listed => wordsOf(reads).includes(listed))
              ? open(
                  `${reads}, which holds a value the claim lists or spells it in another case`,
                )
              : { holds: false, reads, rank: 0 }
    }
  }
  const above = 'atLeast' in test
  const cutoff = above ? test.atLeast : test.atMost
  const [low, high] = [cutoff / CUTOFF_STEP, cutoff * CUTOFF_STEP]
  return feature => {
    const raw = read(feature)
    const value = numericValue(raw)
    const reads = told(value, [low, high])
    const rank = above ? value : -value
    return !Number.isFinite(value)
      ? open(isMissing(raw) ? `no ${field}` : `${valueText(raw)}, no number`)
      : value > low && value < high
        ? {
            holds: undefined,
            reads: `${reads}, within ${CUTOFF_STEP}x of the cutoff ${cutoff}`,
            rank,
          }
        : { holds: value >= high === above, reads, rank }
  }
}

export function testText(test: Test) {
  return 'copies' in test
    ? `GT with at least ${test.copies === 1 ? '1 ALT copy' : `${test.copies} ALT copies`}`
    : 'is' in test
      ? `${test.field} ${test.is.join(' or ')}`
      : 'atLeast' in test
        ? `${test.field} at least ${test.atLeast}`
        : `${test.field} at most ${test.atMost}`
}

/** As `testText`, saying which tests one feature of a row is enough for. */
export function holdsText(test: Test) {
  const somewhere = 'atLeast' in test || ('is' in test && test.anywhere)
  return `${testText(test)}${somewhere ? ' somewhere' : ''}`
}

/**
 * Values the test names and no feature holds: a misspelt one is true of
 * nothing, which reads as an absence. A number among a field's numbers is not
 * misspelt. And a whole number named in a field that measures, which picks one
 * value of it with no cutoff to audit.
 */
export function valueProblems(test: Test, features: readonly Feature[]) {
  if (!('is' in test)) {
    return []
  }
  const { field } = test
  const read = fieldReader(field, undefined)
  const seen = new Set(
    features
      .map(f => valueText(read(f)).trim())
      .filter(text => !isUnmeasured(text)),
  )
  const isNumber = (text: string) => Number.isFinite(Number(text))
  const counts = [...seen].some(isNumber)
  const unseen = test.is
    .map(value => String(value).trim())
    .filter(v => !seen.has(v) && !(counts && isNumber(v)))
  const measure = [...seen].find(v => /^-?\d*\.\d+/.test(v))
  return [
    ...(unseen.length > 0
      ? [
          `no feature here has the ${field} ${listed(unseen)}: ${seen.size > 0 ? `it reads ${listed([...seen].toSorted())}` : 'none has one'}`,
        ]
      : []),
    ...(measure !== undefined && test.is.some(v => isNumber(String(v)))
      ? [
          `${field} measures, as ${measure} does, so it takes a cutoff and not a list of values`,
        ]
      : []),
  ]
}

/** Whether every copy of a genotype was read and is the reference. */
export function isReference(feature: Feature) {
  return copiesAnswer(feature, 1).holds === false
}

/**
 * Why a genotype names no one "it": several records each have their own, and a
 * record with several ALT alleles has as many.
 */
export function alleleProblems(
  subject: readonly { feature: Feature; row: string }[],
) {
  const sites = new Set(
    subject.map(({ feature: f }) =>
      [f.get('start'), f.get('end'), ...altsOf(f)].join(','),
    ),
  )
  const perRow = [...Map.groupBy(subject, s => s.row).values()]
  const records = Math.max(sites.size, ...perRow.map(list => list.length))
  const alts = new Set(
    subject.flatMap(({ feature }) => {
      const named = altsOf(feature)
      const calls = valueText(feature.get('GT')).match(/[1-9]\d*/g) ?? []
      return [...named, ...calls.map(a => named[Number(a) - 1] ?? `ALT ${a}`)]
    }),
  )
  const variants = [...alts].filter(a => !NO_ALLELE.has(a))
  return records > 1
    ? [
        `the claim is about ${plural(records, 'record')} here and a genotype is of one, so where has to name it`,
      ]
    : variants.length > 1
      ? [
          `the record has ${variants.length} ALT alleles, ${listed(variants)}, and the claim does not say which it means`,
        ]
      : variants.length === 0 && subject.length > 0
        ? ['the record names no ALT allele to carry']
        : []
}
