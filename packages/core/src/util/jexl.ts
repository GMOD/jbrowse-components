import { Jexl } from '@jbrowse/jexl'

import { categoricalColor } from '../ui/colors.ts'
import { randomColor } from './color/index.ts'
import { maybeColord } from './colord.ts'
import { featureWalks } from './featureWalks.ts'
import {
  jexlFeatureProxy,
  jexlFieldValue,
  unwrapFeature,
} from './simpleFeature.ts'

import type { Feature } from './simpleFeature.ts'
import type { Signature, Type } from '@jbrowse/jexl'

export type { Signature } from '@jbrowse/jexl'

const UNKNOWN: Type = { kind: 'unknown' }
const TEXT: Type = { kind: 'string' }

const NUMBER_TO_NUMBER: Signature = { params: ['number'], returns: 'number' }
const STRING_TO_STRING: Signature = { params: ['string'], returns: 'string' }
const FEATURE_FIELD: Signature = {
  params: ['record', 'string'],
  returns: UNKNOWN,
}

export default function JexlF() {
  const j = new Jexl()

  // someday will make sure all of configs callbacks are added in, including
  // ones passed in

  // below are core functions
  j.addFunction(
    'get',
    (feature: Feature, data: string) =>
      jexlFieldValue(unwrapFeature(feature), data),
    FEATURE_FIELD,
  )

  // on a jexlFeatureProxy `feature.parent`/`feature.id` are data values (a
  // jexl `feature.id()` calls the registered function `id`, never the
  // feature's method, and `id` is a real data field e.g. GFF3 `ID=`), so
  // unwrap to the underlying feature to reach its methods. The parent comes
  // back wrapped so `parent(feature).type` reads like `feature.parent.type`
  j.addFunction(
    'parent',
    (feature: Feature) => {
      const p = unwrapFeature(feature).parent?.()
      return p ? jexlFeatureProxy(p) : undefined
    },
    { params: ['record'], returns: UNKNOWN },
  )
  j.addFunction('id', (feature: Feature) => unwrapFeature(feature).id(), {
    params: ['record'],
    returns: 'string',
  })
  /**
   * #jexlFunction Feature operations - getInherited | getInherited(feature, 'gene_biotype') | the attribute from the feature, or from its nearest ancestor that has it, so a CDS reads its gene's value
   */
  j.addFunction(
    'getInherited',
    (feature: Feature, name: string) =>
      featureWalks.getInherited(unwrapFeature(feature), name),
    FEATURE_FIELD,
  )
  /**
   * #jexlFunction Feature operations - getUnbranched | getUnbranched(feature, 'product') | the attribute from the feature, else from its only child, and on down while each level has one child, so a bacterial gene reads its one CDS's value
   */
  j.addFunction(
    'getUnbranched',
    (feature: Feature, name: string) =>
      featureWalks.getUnbranched(unwrapFeature(feature), name),
    FEATURE_FIELD,
  )

  // let user cast a jexl type into a javascript type
  j.addFunction('cast', (arg: unknown) => arg, {
    params: ['any'],
    returns: UNKNOWN,
  })

  // jexl's own list-aware min and max take varargs too; a Math.min
  // registration would replace them, as an addBinaryOp('&') would jexl's &
  /**
   * #jexlFunction Math functions | max(0, 2)
   * #jexlFunction Math functions | min(feature.INFO.AF)
   * #jexlFunction Math functions | sqrt(4)
   * #jexlFunction Binary operators | feature.flags & 2 | bitwise and to check if BAM or CRAM feature flags has 2 set
   * #jexlFunction Binary operators | (feature.flags & 16) == 0 | true on the forward strand
   */
  j.addFunction('sqrt', Math.sqrt, NUMBER_TO_NUMBER)
  /** #jexlFunction Math functions | ceil(0.5) */
  j.addFunction('ceil', Math.ceil, NUMBER_TO_NUMBER)
  /** #jexlFunction Math functions | floor(0.5) */
  j.addFunction('floor', Math.floor, NUMBER_TO_NUMBER)
  /** #jexlFunction Math functions | round(0.5) */
  j.addFunction('round', Math.round, NUMBER_TO_NUMBER)
  /** #jexlFunction Math functions | abs(-0.5) */
  j.addFunction('abs', Math.abs, NUMBER_TO_NUMBER)
  /** #jexlFunction Math functions | log10(50000) */
  j.addFunction('log10', Math.log10, NUMBER_TO_NUMBER)
  /** #jexlFunction Math functions | parseInt('2') */
  j.addFunction('parseInt', Number.parseInt, {
    params: ['any', 'number'],
    optional: 1,
    returns: 'number',
  })
  /** #jexlFunction Math functions | parseFloat('2.054') */
  j.addFunction('parseFloat', Number.parseFloat, {
    params: ['any'],
    returns: 'number',
  })

  // string
  /** #jexlFunction String functions | charAt('abc', 2) | c */
  j.addFunction('charAt', (s: string, index: number) => s.charAt(index), {
    params: ['string', 'number'],
    returns: 'string',
  })
  /** #jexlFunction String functions | charCodeAt(' ', 0) | 32 */
  j.addFunction(
    'charCodeAt',
    (s: string, index: number) => s.charCodeAt(index),
    { params: ['string', 'number'], returns: 'number' },
  )
  /** #jexlFunction String functions | codePointAt(' ', 0) | 32 */
  j.addFunction('codePointAt', (s: string, pos: number) => s.codePointAt(pos), {
    params: ['string', 'number'],
    returns: 'number',
  })
  /** #jexlFunction String functions | startsWith('kittycat', 'kit') | true */
  j.addFunction(
    'startsWith',
    (s: string, search: string, len?: number) => s.startsWith(search, len),
    { params: ['string', 'string', 'number'], optional: 1, returns: 'boolean' },
  )
  /** #jexlFunction String functions | endsWith('kittycat', 'cat') | true */
  j.addFunction(
    'endsWith',
    (s: string, search: string, len?: number) => s.endsWith(search, len),
    { params: ['string', 'string', 'number'], optional: 1, returns: 'boolean' },
  )
  /** #jexlFunction String functions | padStart('cat', 8, 'kitty') | kittycat */
  j.addFunction(
    'padStart',
    (s: string, len: number, fill?: string) => s.padStart(len, fill),
    { params: ['string', 'number', 'string'], optional: 1, returns: 'string' },
  )
  /** #jexlFunction String functions | padEnd('kitty', 8, 'cat') | kittycat */
  j.addFunction(
    'padEnd',
    (s: string, len: number, pad?: string) => s.padEnd(len, pad),
    { params: ['string', 'number', 'string'], optional: 1, returns: 'string' },
  )
  /** #jexlFunction String functions | replace('kittycat', 'cat', '') | kitty */
  j.addFunction(
    'replace',
    (s: string, match: string, sub: string) => s.replace(match, sub),
    { params: ['string', 'string', 'string'], returns: 'string' },
  )
  /** #jexlFunction String functions | replaceAll('kittycatcat', 'cat', '') | kitty */
  j.addFunction(
    'replaceAll',
    (s: string, match: string, sub: string) => s.replaceAll(match, sub),
    { params: ['string', 'string', 'string'], returns: 'string' },
  )
  /** #jexlFunction String functions | slice('kittycat', 5) | cat */
  j.addFunction(
    'slice',
    (s: string, start: number, end?: number) => s.slice(start, end),
    {
      params: [['string', 'list'], 'number', 'number'],
      optional: 1,
      returns: ([s]) =>
        s?.kind === 'list'
          ? { kind: 'list', of: s.of, cardinality: 'many' }
          : TEXT,
    },
  )
  /** #jexlFunction String functions | substring('kittycat', 0, 5) | kitty */
  j.addFunction(
    'substring',
    (s: string, start: number, end?: number) => s.substring(start, end),
    { params: ['string', 'number', 'number'], optional: 1, returns: 'string' },
  )
  /** #jexlFunction String functions | trim('  kitty ') | kitty, whitespace trimmed */
  j.addFunction('trim', (s: string) => s.trim(), STRING_TO_STRING)
  /** #jexlFunction String functions | trimStart('  kitty ') | kitty, starting whitespace trimmed */
  j.addFunction('trimStart', (s: string) => s.trimStart(), STRING_TO_STRING)
  /** #jexlFunction String functions | trimEnd('  kitty ') | kitty, ending whitespace trimmed */
  j.addFunction('trimEnd', (s: string) => s.trimEnd(), STRING_TO_STRING)
  /** #jexlFunction String functions | toUpperCase('kitty') | KITTY */
  j.addFunction('toUpperCase', (s: string) => s.toUpperCase(), STRING_TO_STRING)
  /** #jexlFunction String functions | toLowerCase('KITTY') | kitty */
  j.addFunction('toLowerCase', (s: string) => s.toLowerCase(), STRING_TO_STRING)
  /**
   * #jexlFunction String functions | split('KITTY KITTY', ' ') | ['KITTY', 'KITTY']
   * #jexlFunction String functions | split(feature.notThere, ' ') | [''], an absent value is read as the empty string rather than throwing
   */
  // TOTAL, unlike its siblings above, and deliberately: `split` is the one
  // string function that is routinely composed with itself, and the inner call
  // supplies the outer one's argument. The catalog's own recipe for UCSC's
  // `bigRmskBed` is `split(split(feature.name,'#')[1],'/')[0]`, where a feature
  // whose name carries no `#` makes the inner call return `['name']` and index
  // [1] `undefined` — so a bare `s.split(char)` threw a TypeError from INSIDE a
  // config callback. That is not a recoverable error at the call site: it took
  // out a whole LinearMultiRowFeatureDisplay (banner: "Cannot read properties
  // of undefined (reading 'split')") even though the resolver evaluating it
  // wraps each feature in a try/catch meant to cost one row and not the track.
  //
  // `String(s ?? '')` rather than a guard returning `[]`, so absent behaves
  // exactly like the empty string already does: `split('', '#')` is `['']`
  // today, and now so is `split(undefined, '#')`. Composed, that turns the
  // recipe above into an empty partition value for a nameless feature, which
  // is what its consumer already treats as "no row assignment". Non-strings
  // coerce too, so splitting a numeric attribute works instead of throwing.
  // `s: unknown`, not `string`, because the annotation is the only place that
  // said otherwise: jexl is untyped at the call site, so every one of these
  // takes whatever the expression evaluated to. Declaring it honestly is what
  // makes the coercion below type-check rather than read as dead defensiveness.
  j.addFunction(
    'split',
    (s: unknown, char: string) => String(s ?? '').split(char),
    {
      params: ['any', 'string'],
      returns: { kind: 'list', of: TEXT, cardinality: 'many' },
    },
  )
  /** #jexlFunction String functions | join(' - ', feature.notThere, 'a', '', 0) | a - 0, joins the args with the separator, skipping absent and empty ones; a list arg joins its items, so join(', ', feature.INFO.ALEN) is 504, 1715 */
  j.addFunction(
    'join',
    (separator: string, ...args: unknown[]) =>
      args
        .flat(Infinity)
        .filter(arg => arg !== undefined && arg !== null && arg !== '')
        .join(separator),
    { params: ['string', 'any'], variadic: true, returns: 'string' },
  )
  /** #jexlFunction String functions | includes('kittycat', 'cat') | true */
  j.addFunction('includes', (s: string, search: string) => s.includes(search), {
    params: [['string', 'list'], 'member'],
    returns: 'boolean',
  })
  /** #jexlFunction String functions | repeat('ab', 3) | ababab */
  j.addFunction('repeat', (s: string, count: number) => s.repeat(count), {
    params: ['string', 'number'],
    returns: 'string',
  })
  /** #jexlFunction String functions | jsonParse('{"a":1}') | parses a JSON string */
  j.addFunction('jsonParse', (s: string) => JSON.parse(s), {
    params: ['string'],
    returns: UNKNOWN,
  })

  /**
   * #jexlFunction Feature operations - getTag | getTag(feature, 'MD') | fetches MD string from BAM or CRAM feature
   * #jexlFunction Feature operations - getTag | getTag(feature, 'HP') | fetches haplotype tag from BAM or CRAM feature
   */
  j.addFunction(
    'getTag',
    (feature: Feature, s: string) => {
      // BAM features expose a targeted `getTag` that walks the tag block and
      // decodes only the requested tag; `get('tags')` decodes every tag on the
      // read (a Record allocation plus NM/AS/ms/de/… — often ~10 per read) to
      // answer one, and this runs per feature on color/label callbacks like
      // `jexl:getTag(feature,'HP')`. Same duck-typing as
      // `@jbrowse/modifications-utils`' getTag(), which core cannot import (that
      // package depends on core). Unwrap first: on a jexlFeatureProxy every
      // unknown property forwards to `feature.get()`, so `feature.getTag` would
      // read a data field rather than the method. CRAM/synteny features have no
      // accessor and keep the full-tags path, including its fallback to a
      // top-level field of that name for features carrying no tags at all.
      const target = unwrapFeature(feature) as Feature & {
        getTag?: (tag: string) => unknown
      }
      if (target.getTag) {
        return target.getTag(s)
      }
      const tags = feature.get('tags') as Record<string, unknown> | undefined
      return tags ? tags[s] : feature.get(s)
    },
    FEATURE_FIELD,
  )

  // color helpers
  /** #jexlFunction Color functions | randomColor(feature.type) | deterministic color from a string (e.g. a feature type) */
  j.addFunction('randomColor', randomColor, {
    params: ['any'],
    returns: 'string',
  })
  /** #jexlFunction Color functions | categoricalColor(getInherited(feature, 'biotype'), ['protein_coding']) | a palette color per value: the values listed take the palette (an optional third argument) in order, any other value a stable color no listed value paints, a missing one grey */
  j.addFunction('categoricalColor', categoricalColor, {
    params: ['any', 'list', 'list'],
    optional: 2,
    returns: 'string',
  })
  // These take and return CSS color *strings*, not Colord objects: a config
  // `jexl:` expression has no way to construct a Colord, and a color slot
  // holding one resolves to the invalid-color sentinel rather than a color. So
  // both ends are strings, which also keeps them composable with each other.
  //
  // Each reads its color through `maybeColord` and answers nothing where the
  // input is not one, which is what a color slot reads as misconfigured. These
  // run per feature over files that carry the field on some features and not
  // others, and a plain `colord` throws on the ones that don't — out of the
  // worker, failing the whole region's request for one feature.
  /** #jexlFunction Color functions | alpha('green', 0.5) | a color at 50% opacity */
  j.addFunction(
    'alpha',
    (color: unknown, n: number) => maybeColord(color)?.alpha(n).toRgbString(),
    { params: ['string', 'number'], returns: 'string' },
  )
  /** #jexlFunction Color functions | hsl('#ff0000') | converts a color to its HSL form */
  j.addFunction(
    'hsl',
    (color: unknown) => maybeColord(color)?.toHslString(),
    STRING_TO_STRING,
  )
  /** #jexlFunction Color functions | colorString('green') | normalizes a color name or value to a hex string */
  j.addFunction(
    'colorString',
    (color: unknown) => maybeColord(color)?.toHex(),
    STRING_TO_STRING,
  )
  // logging
  /** #jexlFunction Console logging | log(feature) | console.logs output and returns value */
  j.addFunction(
    'log',
    (thing: unknown) => {
      console.log(thing) // eslint-disable-line no-console
      return thing
    },
    { params: ['any'], returns: ([thing]) => thing ?? UNKNOWN },
  )

  return j
}
