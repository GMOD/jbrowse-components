import {
  compilePredicates,
  isExpressionEntry,
} from '../../../util/fieldPredicate.ts'
import { fieldReader } from '../../../util/fieldReader.ts'
import { isJexl, stringToJexlExpression } from '../../../util/jexlStrings.ts'
import { buildJexlContext } from '../../../util/simpleFeature.ts'

import type { FieldPredicate } from '../../../util/fieldPredicate.ts'
import type { JexlExpression, JexlInstance } from '../../../util/jexlStrings.ts'
import type { Feature } from '../../../util/simpleFeature.ts'

interface Filter {
  string: string
  expr: JexlExpression
}

/**
 * A display's filter as it crosses to the worker: a `jexl:` expression that
 * must be truthy, or a field predicate (ADR-238), whose field is the
 * feature's own, a dotted path into one (`INFO.SVTYPE`, read as `fieldReader`
 * reads it), or a `jexl:` expression computed over it. An expression entry
 * (`{ field: "jexl:…", equal: true }`) is the expression, truthy as ever.
 */
export type SerializedFilterChain = (string | FieldPredicate)[]

interface Subject {
  feature: unknown
  context: () => Record<string, unknown>
}

export default class SerializableFilterChain {
  filterChain: Filter[]

  readonly entries: SerializedFilterChain

  private readonly predicateTest: ((subject: Subject) => boolean) | undefined

  constructor({
    filters,
    jexl,
  }: {
    filters: SerializedFilterChain
    jexl: JexlInstance
  }) {
    this.entries = filters
    this.filterChain = filters
      .flatMap(f =>
        typeof f === 'string' ? [f] : isExpressionEntry(f) ? [f.field] : [],
      )
      .map(f => f.trim())
      .filter(f => !!f)
      .map(inputFilter => {
        const expr = stringToJexlExpression(inputFilter, jexl)
        return { expr, string: inputFilter }
      })
    this.predicateTest = compilePredicates<Subject>(
      filters.filter(
        (f): f is FieldPredicate =>
          typeof f !== 'string' && !isExpressionEntry(f),
      ),
      field => {
        if (isJexl(field)) {
          const expr = stringToJexlExpression(field, jexl)
          return {
            kind: 'get',
            get: subject => expr.eval(subject.context()),
          }
        }
        // the reader the mark worker tests a field with, so a dotted path
        // (`INFO.SVTYPE`) walks into the record here as it does there
        const read = fieldReader(field, jexl)
        return {
          kind: 'get',
          get: subject => read(subject.feature as Feature),
        }
      },
    )
  }

  // `feature` is the filter subject; `extraContext` supplies any additional
  // named bindings the expression may reference. Both go through the same
  // context builder as config-slot evaluation, so a Feature is exposed
  // identically (proxy + `get()`), regardless of which path evaluates it.
  //
  // an empty chain skips context construction entirely: passes() runs once per
  // feature in the render admission path, and the unfiltered case would
  // otherwise allocate a spread, a context object, and a feature proxy per
  // feature only to admit it
  passes(feature: unknown, extraContext?: Record<string, unknown>) {
    if (this.filterChain.length === 0 && !this.predicateTest) {
      return true
    }
    let built: Record<string, unknown> | undefined
    const context = () =>
      (built ??= buildJexlContext({ ...extraContext, feature }))
    for (const entry of this.filterChain) {
      if (!entry.expr.eval(context())) {
        return false
      }
    }
    return this.predicateTest ? this.predicateTest({ feature, context }) : true
  }

  toJSON() {
    return { filters: this.entries }
  }

  static fromJSON(json: {
    filters: SerializedFilterChain
    jexl: JexlInstance
  }) {
    return new SerializableFilterChain(json)
  }
}
