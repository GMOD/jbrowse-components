import { analyze } from '@jbrowse/jexl'

import { featureWalks, isFeatureWalk } from './featureWalks.ts'
import { valueText } from './groupKeys.ts'
import { isJexl, stringToJexlExpression } from './jexlStrings.ts'
import { FEATURE_ROW, parseJexl } from './jexlSyntax.ts'
import {
  PROXY_NAMES,
  buildJexlContext,
  jexlResultUnwrapper,
} from './simpleFeature.ts'

import type { JexlInstance } from './jexlStrings.ts'
import type { Feature } from './simpleFeature.ts'
import type { AstNode } from '@jbrowse/jexl'

/**
 * #api
 * What a channel reads off a feature: a field by name, a dotted path into a
 * structured field where no field has the whole name (`INFO.SVTYPE` on a
 * VCF record), or a `jexl:` expression over `feature`. A jexl expression that
 * does not compile throws here, once, rather than on every feature.
 */
export function fieldReader(
  ref: string,
  jexl: JexlInstance | undefined,
): (feature: Feature) => unknown {
  const name = plainFieldName(ref)
  const chain = name === undefined ? nativeChain(ref) : undefined
  return name !== undefined
    ? (feature: Feature) => feature.get(name)
    : chain
      ? firstTruthyReader(chain)
      : isJexl(ref)
        ? jexlFieldReader(ref, jexl)
        : pathFieldReader(ref)
}

/**
 * #api
 * What a field reads off each feature as text, `''` for no value, where a
 * record is to draw whatever its field says: a field that is empty, that does
 * not compile, or that throws on a feature reads as no value.
 */
export function fieldTextReader(
  ref: string,
  jexl: JexlInstance | undefined,
): (feature: Feature) => string {
  const read = ref ? compiledOrNone(ref, jexl) : undefined
  return feature => {
    try {
      return valueText(read?.(feature))
    } catch {
      return ''
    }
  }
}

function compiledOrNone(ref: string, jexl: JexlInstance | undefined) {
  try {
    return fieldReader(ref, jexl)
  } catch {
    return undefined
  }
}

type TermReader = (feature: Feature) => unknown

function firstTruthyReader(terms: readonly TermReader[]) {
  return (feature: Feature) => {
    let value: unknown
    for (const term of terms) {
      value = term(feature)
      if (value) {
        break
      }
    }
    return value
  }
}

function jexlFieldReader(ref: string, jexl: JexlInstance | undefined) {
  if (!jexl) {
    throw new Error(`a jexl: field needs a jexl instance (${ref})`)
  }
  const expr = stringToJexlExpression(ref, jexl)
  const unwrap = jexlResultUnwrapper(ref)
  return (feature: Feature) => unwrap(expr.eval(buildJexlContext({ feature })))
}

function pathFieldReader(ref: string) {
  const path = ref.includes('.') ? ref.split('.') : undefined
  const rests = path?.map((_, i) => path.slice(i).join('.'))
  return (feature: Feature) => {
    const value: unknown = feature.get(ref)
    return value === undefined && path && rests
      ? readPath(feature.get(path[0]!), path, rests)
      : value
  }
}

/**
 * #api
 * Whether a field ref is a bare name that `feature.get` reads directly,
 * with no path to walk and no expression to evaluate. A loop over a plain name
 * keeps the direct call, and only a config that writes a path pays for one.
 */
export function isPlainFieldRef(ref: string) {
  return !ref.includes('.') && !isJexl(ref)
}

/**
 * #api
 * Whether a `jexl:` ref answers the same for every feature: it reads no
 * variable and calls no function, as `jexl:'red'` does.
 */
export function isConstantJexl(ref: string) {
  const ast = isJexl(ref) ? parseJexl(ref) : undefined
  if (!ast) {
    return false
  }
  const { variables, calls } = analyze(ast)
  return variables.length === 0 && calls.length === 0
}

/**
 * #api
 * The field a ref reads by name: a plain ref itself, or the one field a
 * `jexl:` ref reads as `feature.score`, `feature['score']` or
 * `get(feature, 'score')` do, so such an expression takes a plain name's
 * columnar path.
 */
export function plainFieldName(ref: string) {
  if (!isJexl(ref)) {
    return ref.includes('.') ? undefined : ref
  }
  const ast = parseJexl(ref)
  return ast ? plainFieldOfAst(ast) : undefined
}

/**
 * #api
 * Whether what a ref reads may depend on a feature's child features: it names
 * `subfeatures`, computes a key, or hands a function the whole feature. False
 * promises that the feature's own fields and its ancestors' answer it.
 */
export function mayReadSubfeatures(ref: string) {
  const ast = isJexl(ref) ? parseJexl(ref) : undefined
  return ast
    ? analyze(ast, FEATURE_ROW).fields.some(
        ({ path, dynamic }) =>
          dynamic ||
          path.includes('subfeatures') ||
          path.every(key => key === 'parent'),
      )
    : isJexl(ref) || ref.split('.').includes('subfeatures')
}

// A chain of `||` over plain field reads and feature walks, as
// `get(feature,'name') || get(feature,'id')` and
// `get(feature,'note') || getUnbranched(feature,'product')` are, read
// natively: the first truthy term, else the last term's value, as jexl's `||`
// answers.
function nativeChain(ref: string) {
  const ast = isJexl(ref) ? parseJexl(ref) : undefined
  const terms = ast ? orTerms(ast).map(term => nativeTermReader(term)) : []
  return terms.length > 0 && terms.every(term => term !== undefined)
    ? terms
    : undefined
}

function nativeTermReader(ast: AstNode) {
  const name = plainFieldOfAst(ast)
  return name !== undefined
    ? (feature: Feature) => feature.get(name)
    : featureWalkReader(ast)
}

// `getInherited(feature, 'x')` or `getUnbranched(feature, 'x')`, called on the
// feature itself with a literal attribute name
function featureWalkReader(ast: AstNode) {
  const [target, field] = ast.type === 'FunctionCall' ? ast.args : []
  const walk =
    ast.type === 'FunctionCall' && isFeatureWalk(ast.name)
      ? featureWalks[ast.name]
      : undefined
  const name =
    field?.type === 'Literal' && typeof field.value === 'string'
      ? field.value
      : undefined
  return walk &&
    name !== undefined &&
    target?.type === 'Identifier' &&
    target.value === 'feature' &&
    target.from === undefined
    ? (feature: Feature) => walk(feature, name)
    : undefined
}

function orTerms(ast: AstNode): AstNode[] {
  return ast.type === 'BinaryExpression' && ast.operator === '||'
    ? [...orTerms(ast.left), ...orTerms(ast.right)]
    : [ast]
}

function plainFieldOfAst(ast: AstNode) {
  const viaGet = ast.type === 'FunctionCall' && ast.name === 'get'
  const { bare, reads } = analyze(ast, FEATURE_ROW)
  const [read] = reads
  const name = read?.path[0]
  return (bare || viaGet) &&
    reads.length === 1 &&
    read?.root === 'feature' &&
    !read.dynamic &&
    read.path.length === 1 &&
    typeof name === 'string' &&
    !name.includes('.') &&
    (viaGet || !PROXY_NAMES.has(name))
    ? name
    : undefined
}

function readPath(
  root: unknown,
  path: readonly string[],
  rests: readonly string[],
) {
  let value = root
  for (let i = 1; i < path.length; i++) {
    value =
      typeof value === 'object' && value !== null
        ? Reflect.get(value, path[i]!)
        : undefined
  }
  return value ?? readWholeRest(root, path, rests)
}

// A path that read nothing by descending tries each level's rest as one key,
// so `INFO.AF.EAS` reaches a key named `AF.EAS`, which VCF 4.3 allows. Only a
// miss pays for it: a path that resolves is the plain walk above.
function readWholeRest(
  root: unknown,
  path: readonly string[],
  rests: readonly string[],
) {
  let value = root
  for (let i = 1; i < path.length - 1; i++) {
    if (typeof value !== 'object' || value === null) {
      return undefined
    }
    const whole: unknown = Reflect.get(value, rests[i]!)
    if (whole !== undefined) {
      return whole === null ? undefined : whole
    }
    value = Reflect.get(value, path[i]!)
  }
  return undefined
}
