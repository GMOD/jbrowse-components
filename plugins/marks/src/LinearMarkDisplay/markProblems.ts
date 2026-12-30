import { AUTO_BIN } from './autoBin.ts'
import {
  FEATURE_FIELD_PRESETS,
  IDENTITY_SCALE,
  colorProblems,
  equalAndOneOfProblem,
  fieldScaleOf,
  isFieldPair,
  isJexl,
  SHAPE_NAMES,
  isNamedColor,
  paintedScale,
  replacesRows,
  scaleEndProblems,
  stepsOutput,
  universalPresetOf,
  withImpliedField,
} from './markRuleFacts.ts'
import {
  MARK_SPECS,
  PX_CHANNELS,
  isPxChannel,
  interpolationOf,
  readsValue,
} from './markSpecs.ts'
import {
  DEFAULT_AGGREGATE_OP,
  DEFAULT_BIN_AS,
  DEFAULT_BIN_FIELD,
  DEFAULT_CELLS_FIELD,
  DEFAULT_FLATTEN_FIELD,
  DEFAULT_HEIGHT_BAND,
  DEFAULT_PILEUP_FIELDS,
  DEFAULT_TEXT_FIELD,
  DEFAULT_WINDOW_FRAME,
  isWindowFrame,
  MAX_THRESHOLD_CUTS,
  MARK_MEMBERS,
  markDefOf,
  markTypeOf,
} from './markVocabulary.ts'
import { stepChannels } from './stepChannels.ts'

import type { ColorSlots, FieldPredicate, ScaleEnds } from './markRuleFacts.ts'
import type { MarkChannel, MarkSpec } from './markSpecs.ts'
import type {
  AggregateOpName,
  MarkDefSnapshot,
  MarkMember,
} from './markVocabulary.ts'

/**
 * What a config file validator calls a problem. `error`: the mark draws
 * nothing, never draws, or a step cannot run. `warning`: a slot waits unread,
 * or the marks draw in an arrangement the author may not have meant. The
 * display shows both as notices, since a load refuses neither (ADR-133).
 */
export type MarkProblemLevel = 'error' | 'warning'

/**
 * The level of every rule of the list, by the stable id a report and a test
 * refer to it by.
 */
export const MARK_RULES = {
  /** A bar, point, rule or line naming no `y`, with no step before it writing one it reads by default. */
  'mark-without-value': 'error',
  /** A channel the mark's type does not read, such as `y` on a `rect`, a `size` on a rule, whose width is `strokeWidth`, or a size field on a point. */
  'unread-channel': 'warning',
  /** An `encoding.size` or `encoding.strokeWidth` on a mark that draws no point, rule or line and strokes no link. */
  'unread-size': 'warning',
  /** A `mark` member its type does not read: an `interpolate` off a line or a link, a `height` off a rect, a `gapBp` off a `linear` line, a `bandPosition` off a link. */
  'unread-mark-member': 'warning',
  /** An `interpolate` the mark does not draw: one its type lacks, such as `dome` on a line, which then draws its default, or `nested` on a link whose `y` sets its height. */
  'mark-interpolate': 'warning',
  /** A link's `bandPosition` outside 0 to 1, which stands its feet off their own base, or a rect's `height.band` outside it, which overlaps the next row. */
  'band-position': 'warning',
  /** Threshold cuts that repeat, leaving an interval no value falls in. */
  'threshold-cuts': 'warning',
  /** A threshold color naming no cut, so every value paints one color. */
  'threshold-no-cuts': 'warning',
  /** A threshold color naming more cuts than it paints, so a value past the eighth takes the ninth color. */
  'threshold-cut-count': 'warning',
  /** A threshold `scale.range` not one color longer than its cuts. */
  'threshold-range': 'warning',
  /** A `scale.domain` on a linear, log or symlog color, whose ends are `scale.domainMin` and `scale.domainMax`. */
  'ramp-domain': 'warning',
  /** A linear, log or symlog color whose `scale.range` lists one color, which paints every value alike. */
  'ramp-range': 'warning',
  /** A scale's `domainMax` below its `domainMin`: a color ramp's, a width's or the y axis's. */
  'domain-ends': 'warning',
  /** A color ramp's `domainQuantile` or the y axis's `fenceQuantile` outside 0.5 to 1, a percent among them. */
  'domain-quantile': 'warning',
  /** A log scale's `domainMin` at or below 0, which a log scale cannot represent, so the end floors above it. */
  'log-floor': 'warning',
  /** A color's or a shape's `field` spelling a CSS color or a shape name, which is a constant written `{ value }`. */
  'field-spells-constant': 'warning',
  /** A color's or a shape's `scale.names` naming values its `scale.domain` does not list, more than a ramp's two ends, or no scale's. */
  'names-domain': 'warning',
  /** An ordinal color's `scale.unknown` with no `scale.domain`, so it paints every value. */
  'unknown-domain': 'warning',
  /** An ordinal color's ramp `scale.scheme` with no `scale.domain` or `scale.range`, so the default palette paints; a categorical scheme paints with none. */
  'scheme-domain': 'warning',
  /** A categorical `scale.scheme` on a linear, log, symlog or threshold color, which reads a ramp, so the default ramp paints. */
  'categorical-scheme': 'warning',
  /** An ordinal color's `scale.domain` naming a value outside a closed field's levels, such as `+` on `strand`, whose levels are `1`, `-1` and `0`. */
  'domain-levels': 'warning',
  /** A `scale.unknown` on a color painting through no ordinal scale, so nothing reads it. */
  'unknown-scale': 'warning',
  /** A `scale.invalid` on a color mapping no field, or under an identity scale, which no painter reads it under. */
  'invalid-scale': 'warning',
  /** A `scale.invalid` spelling a `scale.range` color or the not-a-number grey, so the key cannot tell no value from a value. */
  'invalid-color': 'warning',
  /** A color's, a shape's or a width's `scale` with no `field` or `value`, which maps nothing; an `identity` color reads none. */
  'scale-no-field': 'warning',
  /** A width's `scale.range` other than two numbers, so the widths run 1 to 6 px. */
  'width-range': 'warning',
  /** A color's `legend` member beside a constant `value` and no `field`, which draws no key; `name` is the constant's key entry. */
  'legend-beside-value': 'warning',
  /** A color's `name` beside a `field`, whose scale's key names its values. */
  'name-beside-field': 'warning',
  /** A mark's color `name` where the mark paints no constant: a jexl `value`, or nothing of its own under a display color mapping a field. */
  'name-without-constant': 'warning',
  /** Two marks whose colors share a `name` and paint different constants, which the key's one entry shows in the first one's color. */
  'name-two-colors': 'warning',
  /** A text channel writing both a constant `value` and a `field`, which leaves the value unread. */
  'value-beside-field': 'warning',
  /** A `filter` entry writing both `equal` and `oneOf`, which must both pass, so the pair is redundant or admits nothing. */
  'equal-and-oneof': 'warning',
  /** A `minBpPerPx` not below the mark's `maxBpPerPx`, so the mark never draws. */
  'empty-zoom-range': 'error',
  /** A `filter` or `formula` whose `expr` is not a `jexl:` expression, or is an empty one. */
  'step-expression': 'error',
  /** A `bin` whose `step` is neither `"auto"` nor a positive width. */
  'bin-width': 'error',
  /** A `window`'s `frame` other than two whole row offsets or `null`, the first not past the second, so the step reads its default. */
  'window-frame': 'warning',
  /** A `bin`'s `as` or `fields`, or a `pileup`'s `fields`, naming other than two fields, so the step reads its defaults. */
  'step-pair': 'warning',
  /** A `bin` naming a `field` beside the `fields` it cuts at the bin edges, which leaves the `field` unread. */
  'bin-field-and-fields': 'warning',
  /** A `sum`, `mean`, `min`, `max` or `distinct` naming no `field`. */
  'op-field': 'error',
  /** A `weight` on a `min`, a `max` or a `distinct`, where it has no effect. */
  'unread-weight': 'warning',
  /** A step's field written as a `jexl:` expression, where a step reads a name or a dotted path. */
  'step-field-expression': 'error',
  /** A `y` naming a field that no `aggregate` or `coverage` step before it writes. */
  'unwritten-y': 'error',
  /** Another channel, a mark's `filter` entry, a step, or the display's color a mark paints through, naming a field that no `aggregate` or `coverage` step before it writes, so it reads no value; the field a `facet` or `rows` splits on counts as written. */
  'unwritten-field': 'warning',
  /** A mark other than a rect drawn beside one that stacks rows, standing in the first of them. */
  'value-beside-rows': 'warning',
  /** Two `pileup` steps packing one plot, whose rows share numbers. */
  'two-packings': 'warning',
  /** A `pileup` in the display's `transform` under a `facet`, packing across every section. */
  'cross-section-packing': 'warning',
  /** `rows` beside a `facet` on another field, where the facet draws alone. */
  'rows-beside-facet': 'warning',
  /** A `pileup` or a `row` field under `rows`, where the packed rows share one row per value. */
  'packing-under-rows': 'warning',
} as const satisfies Record<string, MarkProblemLevel>

export type MarkRuleId = keyof typeof MARK_RULES

/**
 * What a `marks` list says that the display cannot draw as written: the rule,
 * the mark, or none for the display's own `transform`, the slot to look at,
 * and why. A problem is a combination of slots,
 * which a load cannot refuse: the config editor writes one slot at a time, so
 * moving a bar to a rect passes through a rect that still names a `y`, and a
 * refusal there drops the track from the session it was saved in (ADR-133).
 * The display draws what it can and says the rest in its corner notice.
 */
export interface MarkProblem {
  rule: string
  level: MarkProblemLevel
  mark?: number
  slot: string
  message: string
}

type OwnProblem = Omit<MarkProblem, 'mark'>

interface OpSnapshot {
  op?: AggregateOpName
  field?: string
  weight?: string
  as?: string
}

/** One `transform` step as a config snapshot holds it, defaults left off. */
export type StepSnapshot =
  | { type: 'filter'; expr?: string }
  | { type: 'formula'; expr?: string; as?: string }
  | {
      type: 'bin'
      step?: number | string
      field?: string
      fields?: string[]
      as?: string[]
    }
  | { type: 'aggregate'; groupby?: string[]; ops?: OpSnapshot[] }
  | {
      type: 'window'
      groupby?: string[]
      frame?: (number | null)[]
      ops?: OpSnapshot[]
    }
  | { type: 'coverage'; as?: string }
  | {
      type: 'flatten'
      field?: string
      index?: string
      key?: string
      keepEmpty?: boolean
    }
  | { type: 'cells'; field?: string }
  | { type: 'pileup'; as?: string; fields?: string[]; padding?: number }
  | { type: 'mate' }

/**
 * The display's `facet` as a config snapshot holds it: the field its sections
 * stack by, a facet naming none grouping nothing, and the steps each section
 * runs before any mark's.
 */
export interface FacetSnapshot {
  field?: unknown
  transform?: StepSnapshot[]
}

/** The display's `rows` as a config snapshot holds it: its field and filter. */
export interface RowsSnapshot {
  field?: unknown
  filter?: unknown
}

/**
 * The display's value axis as a config snapshot holds it: its scale's ends,
 * the setting holding that scale and the slot its fence is spelt by.
 */
export interface AxisSnapshot {
  where: string
  fence: string
  ends: ScaleEnds
}

/** A `size` or `strokeWidth` as a config snapshot holds it. */
type WidthSnapshot =
  | number
  | string
  | {
      value?: number
      field?: string
      scale?: ScaleEnds & { range?: readonly unknown[] }
    }

/**
 * One entry of a `marks` list as a config snapshot holds it, defaults left
 * off. A type alias, which a `Record<string, unknown>` reader takes.
 */
export type MarkSnapshot = {
  mark?: MarkDefSnapshot
  minBpPerPx?: number
  maxBpPerPx?: number
  encoding?: {
    x?: string
    x2?: string | { pos?: string; refName?: string }
    y?: string
    row?: string
    color?: ColorSlots
    shape?: unknown
    text?: string | { field?: string; value?: string }
    size?: WidthSnapshot
    strokeWidth?: WidthSnapshot
  }
  transform?: StepSnapshot[]
  filter?: unknown
}

function found(rule: MarkRuleId, slot: string, message: string): OwnProblem {
  return { rule, level: MARK_RULES[rule], slot, message }
}

// Whether a color names a value, a field or a scale, as `saysColor` reads a
// config node
function saysColor({ value, field, scale }: ColorSlots) {
  return value !== undefined || !!field || scale?.type !== undefined
}

// Whether a color paints one plain constant: a field or scale paints over any
// value beside it, as the Color by menu writes one; else its own value, else
// with nothing of its own the display's `inherited`, else the default blue
function paintsConstant(color: ColorSlots, inherited?: ColorSlots): boolean {
  return color.field || color.scale?.type
    ? false
    : color.value !== undefined
      ? !isJexl(color.value)
      : inherited
        ? paintsConstant(inherited)
        : true
}

// The constant a named color paints, its own value or the display's, `''`
// for the default; undefined where it paints no one constant
function namedConstant(own: ColorSlots, inherited?: ColorSlots) {
  const source = saysColor(own) ? own : (inherited ?? {})
  return paintsConstant(own, inherited)
    ? (source.value ?? '').trim().toLowerCase()
    : undefined
}

// Marks whose colors share a `name` and paint different constants: the key
// draws one entry, in the first one's color
function namedColorClashes(
  marks: readonly (MarkSnapshot | undefined)[],
  inherited?: ColorSlots,
) {
  const first = new Map<string, { mark: number; constant: string }>()
  return marks.flatMap((mark, i) => {
    const own = mark?.encoding?.color
    const constant = own?.name ? namedConstant(own, inherited) : undefined
    const earlier = own?.name === undefined ? undefined : first.get(own.name)
    if (own?.name !== undefined && constant !== undefined && !earlier) {
      first.set(own.name, { mark: i, constant })
    }
    return earlier && constant !== undefined && earlier.constant !== constant
      ? [
          {
            mark: i,
            ...found(
              'name-two-colors',
              'encoding.color.name',
              `"${own?.name}" also names mark ${earlier.mark}'s color, and the key draws one entry, in mark ${earlier.mark}'s color; give each color a name of its own`,
            ),
          },
        ]
      : []
  })
}

function isPredicate(entry: unknown): entry is FieldPredicate {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'field' in entry &&
    typeof entry.field === 'string' &&
    (!('oneOf' in entry) ||
      entry.oneOf === undefined ||
      Array.isArray(entry.oneOf))
  )
}

function filterProblems(list: unknown, at: string) {
  return (Array.isArray(list) ? list : []).flatMap((entry: unknown, i) => {
    const message = isPredicate(entry) ? equalAndOneOfProblem(entry) : undefined
    return message ? [found('equal-and-oneof', `${at}.${i}`, message)] : []
  })
}

// Whether a slot holds nothing a reader could act on: unset, empty text, an
// empty list, or an object none of whose members holds anything.
function unwritten(value: unknown): boolean {
  return (
    value === undefined ||
    value === '' ||
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === 'object' &&
      value !== null &&
      Object.values(value).every(unwritten))
  )
}

// Whether a channel spells out what it reads unwritten, which is no channel
// for a rule to find unread.
function atDefault(channel: string, value: unknown) {
  return (
    channel === 'text' &&
    (value === DEFAULT_TEXT_FIELD ||
      (typeof value === 'object' &&
        value !== null &&
        'field' in value &&
        value.field === DEFAULT_TEXT_FIELD &&
        Object.keys(value).length === 1))
  )
}

// The field a text channel prints, none where it prints a constant.
function textFieldOf(text: NonNullable<MarkSnapshot['encoding']>['text']) {
  const written: { value?: string; field?: string } =
    typeof text === 'string' ? { field: text } : (text ?? {})
  return withImpliedField(written, DEFAULT_TEXT_FIELD).field
}

/** The channels a mark's encoding writes, less those at their default. */
function writtenChannels(encoding: MarkSnapshot['encoding']) {
  return Object.entries(encoding ?? {})
    .filter(
      ([channel, value]) => !unwritten(value) && !atDefault(channel, value),
    )
    .map(([channel]) => channel)
}

function stepsOf(mark: MarkSnapshot) {
  return mark.transform ?? []
}

function colorScaleOf({ scale, field = '' }: ColorSlots) {
  return paintedScale(
    { scale, field },
    fieldScaleOf(FEATURE_FIELD_PRESETS, field),
  )
}

function sizeFieldOf(size: WidthSnapshot | undefined) {
  return typeof size === 'string'
    ? size
    : typeof size === 'object'
      ? (size.field ?? '')
      : ''
}

// What a reader writes as a color, without the color parser the rule list
// cannot carry into `jbrowse validate`.
function spellsColor(text: string) {
  return (
    /^(#[\da-f]{3,8}|(rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(.*\)|transparent)$/i.test(
      text,
    ) || isNamedColor(text.toLowerCase())
  )
}

function fieldOf(channel: unknown) {
  const field =
    typeof channel === 'object' && channel !== null
      ? (channel as { field?: unknown }).field
      : channel
  return typeof field === 'string' && !isJexl(field) ? field : ''
}

// Inside `encoding` a bare string is a field, so a constant written the way a
// display-level color takes one reads as a field no feature holds.
function constantAsFieldProblems(
  encoding: MarkSnapshot['encoding'],
): OwnProblem[] {
  const color = fieldOf(encoding?.color)
  const shape = fieldOf(encoding?.shape)
  return [
    ...(color && spellsColor(color)
      ? [
          found(
            'field-spells-constant',
            'encoding.color.field',
            `${JSON.stringify(color)} is a color, and a string in encoding is a field: a constant color is { "value": ${JSON.stringify(color)} }`,
          ),
        ]
      : []),
    ...(shape && (SHAPE_NAMES as readonly string[]).includes(shape)
      ? [
          found(
            'field-spells-constant',
            'encoding.shape.field',
            `${JSON.stringify(shape)} is a shape, and a string in encoding is a field: a constant shape is { "value": ${JSON.stringify(shape)} }`,
          ),
        ]
      : []),
  ]
}

function shapeNameProblems(shape: unknown): OwnProblem[] {
  if (typeof shape !== 'object' || shape === null) {
    return []
  }
  const { field = '', scale } = shape as ColorSlots
  const { domain = [], names = [] } = scale ?? {}
  // an unwritten domain pairs the names with the field's own order, as the
  // key and the worker do
  const order =
    domain.length > 0 ? domain : (universalPresetOf(field)?.scale.domain ?? [])
  const named =
    paintedScale({ scale, field }, 'ordinal') === 'ordinal' ? order.length : 0
  return names.length > named
    ? [
        found(
          'names-domain',
          'encoding.shape.scale.names',
          `names gives one domain value each its name, and ${names.length} ${names.length === 1 ? 'name meets' : 'names meet'} ${named}: a name past them names nothing`,
        ),
      ]
    : []
}

// A scale waiting on a field: the first member it writes, for a channel
// naming neither a field nor a constant.
function unmappedScaleProblems(
  encoding: MarkSnapshot['encoding'] = {},
): OwnProblem[] {
  return (['color', 'shape', ...PX_CHANNELS] as const).flatMap(channel => {
    const written = encoding[channel]
    const { field, value, scale } = (
      typeof written === 'object' ? written : {}
    ) as Omit<ColorSlots, 'value'> & { value?: unknown }
    const member = (['domain', 'range', 'scheme', 'type'] as const).find(
      name => !unwritten(scale?.[name]),
    )
    return member &&
      !field &&
      value === undefined &&
      scale?.type !== IDENTITY_SCALE
      ? [
          found(
            'scale-no-field',
            `encoding.${channel}.scale.${member}`,
            `a scale maps the values of a field, and this ${channel} names no field, so nothing reads it; name the field, or write a constant as value`,
          ),
        ]
      : []
  })
}

function typeReads(spec: MarkSpec, channel: MarkChannel) {
  return spec.channels.includes(channel)
}

function drawTogether(a: MarkSnapshot, b: MarkSnapshot) {
  const upper = (m: MarkSnapshot) => m.maxBpPerPx || Infinity
  const lower = (m: MarkSnapshot) => m.minBpPerPx ?? 0
  return lower(a) < upper(b) && lower(b) < upper(a)
}

function readsWeight(op: AggregateOpName) {
  return op !== 'min' && op !== 'max' && op !== 'distinct'
}

// The field names a step reads, by the slot each is written in, a slot left
// off at its default.
function fieldRefs(step: StepSnapshot): [string, string | undefined][] {
  const list = (slot: string, refs: readonly string[] = []) =>
    refs.map((ref, k): [string, string] => [`${slot}.${k}`, ref])
  switch (step.type) {
    case 'bin':
      return isFieldPair(step.fields)
        ? list('fields', step.fields)
        : [['field', step.field || DEFAULT_BIN_FIELD]]
    case 'flatten':
      return [['field', step.field || DEFAULT_FLATTEN_FIELD]]
    case 'cells':
      return [['field', step.field || DEFAULT_CELLS_FIELD]]
    case 'pileup':
      return isFieldPair(step.fields) ? list('fields', step.fields) : []
    case 'aggregate':
    case 'window':
      return [
        ...list('groupby', step.groupby),
        ...(step.ops ?? []).flatMap(
          (
            { op = DEFAULT_AGGREGATE_OP, field, weight },
            k,
          ): [string, string | undefined][] => [
            [`ops.${k}.field`, op === 'count' ? undefined : field],
            [`ops.${k}.weight`, readsWeight(op) ? weight : undefined],
          ],
        ),
      ]
    default:
      return []
  }
}

// The slots naming two fields, and what each reads as when it names another
// number of them: a bin's `fields` left empty is a bin by `field`.
function pairSlots(step: StepSnapshot) {
  return step.type === 'bin'
    ? [
        { slot: 'as', names: step.as, reads: DEFAULT_BIN_AS.join(' and ') },
        {
          slot: 'fields',
          names: step.fields?.length ? step.fields : undefined,
          reads: `its field alone, ${step.field || DEFAULT_BIN_FIELD}`,
        },
      ]
    : step.type === 'pileup'
      ? [
          {
            slot: 'fields',
            names: step.fields,
            reads: DEFAULT_PILEUP_FIELDS.join(' and '),
          },
        ]
      : []
}

type Steps = readonly (StepSnapshot | undefined)[]

function readable(steps: Steps): StepSnapshot[] {
  return steps.filter(s => s !== undefined)
}

function packsIn(steps: Steps) {
  return steps.some(s => s?.type === 'pileup')
}

function packs(mark: MarkSnapshot) {
  return packsIn(stepsOf(mark))
}

function named(field: unknown) {
  return typeof field === 'string' && field !== ''
}

const ONE_ROW_PER_VALUE =
  "rows draws one row per value, so the rows a pileup packs share their value's row; a facet gives each value a section as deep as its pileup"

// Where a display drawing one row per value packs more than one.
function packingsUnderRows(
  marks: readonly (MarkSnapshot | undefined)[],
  transform: Steps,
  section: Steps,
): MarkProblem[] {
  const pileups = (steps: Steps, list: string) =>
    steps.flatMap((step, i) =>
      step?.type === 'pileup'
        ? [found('packing-under-rows', `${list}.${i}`, ONE_ROW_PER_VALUE)]
        : [],
    )
  return [
    ...pileups(transform, 'transform'),
    ...pileups(section, 'facet.transform'),
    ...marks.flatMap((mark, i) =>
      mark
        ? [
            ...pileups(stepsOf(mark), 'transform'),
            ...(mark.encoding?.row
              ? [found('packing-under-rows', 'encoding.row', ONE_ROW_PER_VALUE)]
              : []),
          ].map(p => ({ mark: i, ...p }))
        : [],
    ),
  ]
}

function banded(mark: MarkSnapshot, shared: readonly StepSnapshot[]) {
  return (
    !!mark.encoding?.row ||
    stepChannels([...shared, ...stepsOf(mark)]).row !== undefined
  )
}

// The fields the last step that makes its features from nothing leaves behind,
// with what the steps after it add and the `split` its sections keep;
// undefined where no step does, and every field of the file is still there, or
// where a flatten after it fans out entries carrying fields of their own.
function madeFields(steps: readonly StepSnapshot[], split?: string) {
  const { surviving } = stepsOutput(steps)
  const made = steps.findLastIndex(replacesRows)
  if (split) {
    surviving?.add(split)
  }
  return steps.slice(made + 1).some(s => s.type === 'flatten')
    ? undefined
    : surviving
}

// A dotted path reads the field of its whole name or walks into its first, and
// a row made anew has a uniqueId.
function holdsField(fields: ReadonlySet<string>, ref: string) {
  return ref === 'uniqueId' || fields.has(ref) || fields.has(ref.split('.')[0]!)
}

function unwrittenText(field: string, fields: ReadonlySet<string>) {
  return `reads "${field}", which no step before it writes; they leave ${[...fields].join(', ')}`
}

// What a list of steps cannot run as written, a mark's, the facet's or the
// display's, each slot under the list's own name, over the steps run `before`
// it.
function stepProblems(
  steps: Steps,
  {
    list = 'transform',
    before = [],
    split,
  }: { list?: string; before?: readonly StepSnapshot[]; split?: string } = {},
) {
  const problems: OwnProblem[] = []
  for (const [i, step] of steps.entries()) {
    if (!step) {
      continue
    }
    const { type } = step
    const at = `${list}.${i}`
    if (
      (type === 'filter' || type === 'formula') &&
      !/^jexl:\s*\S/.test(step.expr ?? '')
    ) {
      problems.push(
        found(
          'step-expression',
          `${at}.expr`,
          `a ${type} reads a jexl: expression over feature, such as jexl:feature.score ${type === 'filter' ? '> 10' : '* 2'}`,
        ),
      )
    }
    if (
      type === 'bin' &&
      step.step !== undefined &&
      step.step !== AUTO_BIN &&
      !(Number(step.step) > 0)
    ) {
      problems.push(
        found('bin-width', `${at}.step`, 'a bin is a positive width in bp'),
      )
    }
    if (
      type === 'window' &&
      step.frame !== undefined &&
      !isWindowFrame(step.frame)
    ) {
      problems.push(
        found(
          'window-frame',
          `${at}.frame`,
          `a window's frame is two whole row offsets, either null for unbounded, the first not past the second, so it reads [${DEFAULT_WINDOW_FRAME.join(', ')}]`,
        ),
      )
    }
    for (const pair of pairSlots(step)) {
      if (pair.names && !isFieldPair(pair.names)) {
        problems.push(
          found(
            'step-pair',
            `${at}.${pair.slot}`,
            `a ${type} reads two field names from ${pair.slot} and this names ${pair.names.filter(Boolean).length}, so it reads ${pair.reads}`,
          ),
        )
      }
    }
    if (
      type === 'bin' &&
      step.fields?.length === 2 &&
      step.field &&
      step.field !== DEFAULT_BIN_FIELD
    ) {
      problems.push(
        found(
          'bin-field-and-fields',
          `${at}.field`,
          `a bin over fields cuts each interval at the bin edges and reads no field, so ${step.field} is unread`,
        ),
      )
    }
    if (type === 'aggregate' || type === 'window') {
      for (const [k, { op = DEFAULT_AGGREGATE_OP, field, weight }] of (
        step.ops ?? []
      ).entries()) {
        if (op !== 'count' && !field) {
          problems.push(
            found(
              'op-field',
              `${at}.ops.${k}.field`,
              `${op} reads a field and names none`,
            ),
          )
        }
        if (!readsWeight(op) && weight) {
          problems.push(
            found(
              'unread-weight',
              `${at}.ops.${k}.weight`,
              `a weight moves no ${op === 'min' ? 'minimum' : op === 'max' ? 'maximum' : 'distinct count'}, so the ${op} reads its field alone`,
            ),
          )
        }
      }
    }
    const fields = madeFields(
      [...before, ...readable(steps.slice(0, i))],
      split,
    )
    for (const [slot, ref] of fieldRefs(step)) {
      if (ref && fields && !isJexl(ref) && !holdsField(fields, ref)) {
        problems.push(
          found('unwritten-field', `${at}.${slot}`, unwrittenText(ref, fields)),
        )
      }
      if (ref && isJexl(ref)) {
        problems.push(
          found(
            'step-field-expression',
            `${at}.${slot}`,
            `the ${type} step reads a field name or a dotted path; a formula step in front computes one`,
          ),
        )
      }
    }
  }
  return problems
}

// Each field a mark's channels read besides `y`, by the slot naming it: the
// channels its type reads, a color's or a shape's field where it is a scale,
// a text's field as its default leaves it, and a link's stroke width field.
function channelFields(
  mark: MarkSnapshot,
  spec: MarkSpec,
): [slot: string, field: string][] {
  const encoding = mark.encoding ?? {}
  const { x, x2, row, color = {}, shape, text, strokeWidth } = encoding
  const reads = (channel: MarkChannel) => spec.channels.includes(channel)
  const named: [string, string | undefined][] = [
    ['encoding.x', x],
    ['encoding.x2', typeof x2 === 'string' ? x2 : x2?.pos],
    ['encoding.x2.refName', typeof x2 === 'object' ? x2.refName : undefined],
    ['encoding.row', reads('row') ? row : undefined],
    [
      'encoding.color.field',
      reads('color') && colorScaleOf(color) !== 'none'
        ? fieldOf(color)
        : undefined,
    ],
    ['encoding.shape.field', reads('shape') ? fieldOf(shape) : undefined],
    ['encoding.text.field', reads('text') ? textFieldOf(text) : undefined],
    [
      'encoding.strokeWidth.field',
      reads('strokeWidth') ? sizeFieldOf(strokeWidth) : undefined,
    ],
  ]
  return named.flatMap(([slot, field]) =>
    field && !isJexl(field) ? [[slot, field]] : [],
  )
}

// A color channel's own rules, a mark's or the display's, under
// `encoding.color`.
function colorChannelProblems(
  written: NonNullable<MarkSnapshot['encoding']>['color'],
): OwnProblem[] {
  const color = written ?? {}
  const out: OwnProblem[] = []
  for (const { rule, slot, message } of colorProblems(
    color,
    FEATURE_FIELD_PRESETS,
    { declaresName: true },
  )) {
    out.push(found(rule, `encoding.color.${slot}`, message))
  }
  const cuts = color.scale?.domain ?? []
  if (colorScaleOf(color) === 'threshold' && cuts.length === 0) {
    out.push(
      found(
        'threshold-no-cuts',
        'encoding.color.scale.domain',
        'a threshold names its cut points in domain, and with none every value paints the first color',
      ),
    )
  }
  const cutCount = cuts.filter(cut => Number.isFinite(Number(cut))).length
  if (colorScaleOf(color) === 'threshold' && cutCount > MAX_THRESHOLD_CUTS) {
    out.push(
      found(
        'threshold-cut-count',
        'encoding.color.scale.domain',
        `a threshold paints ${MAX_THRESHOLD_CUTS} cuts, and these ${cutCount} leave a value past the ${MAX_THRESHOLD_CUTS}th in the ${MAX_THRESHOLD_CUTS + 1}th color`,
      ),
    )
  }
  return out
}

function ownProblems(
  mark: MarkSnapshot,
  display: readonly StepSnapshot[],
  section: readonly StepSnapshot[],
  split?: string,
  inherited?: ColorSlots,
) {
  const type = markTypeOf(mark)
  const problems: OwnProblem[] = [...filterProblems(mark.filter, 'filter')]
  const y = mark.encoding?.y
  const steps = [...display, ...section, ...stepsOf(mark)]
  // What `marksValue` reads: a named y, or one a step before the mark wrote.
  const valued = !!y || stepChannels(steps).y !== undefined
  if (readsValue(type) && !valued) {
    problems.push(
      found(
        'mark-without-value',
        'encoding.y',
        `a ${type} stands at a value, and names no y field while no step before it writes one — a coverage, or an aggregate with one op — so it draws nothing`,
      ),
    )
  }
  const text = mark.encoding?.text
  if (typeof text === 'object' && text.value !== undefined && text.field) {
    problems.push(
      found(
        'value-beside-field',
        'encoding.text.value',
        `prints the field ${text.field}, so the constant value "${text.value}" is unread; write one of them`,
      ),
    )
  }
  const spec: MarkSpec = MARK_SPECS[type]
  const { px } = spec
  const channels = new Set<string>([
    'x',
    'x2',
    ...spec.channels,
    ...(px ? [px] : []),
  ])
  for (const channel of writtenChannels(mark.encoding)) {
    if (!channels.has(channel)) {
      problems.push(
        !isPxChannel(channel)
          ? found(
              'unread-channel',
              `encoding.${channel}`,
              `a ${type} does not read ${channel}`,
            )
          : px
            ? found(
                'unread-channel',
                `encoding.${channel}`,
                `a ${type} reads its width from ${px}, not ${channel}`,
              )
            : found(
                'unread-size',
                `encoding.${channel}`,
                `a ${type} draws no point, rule or line and strokes no link, so it reads no ${channel}`,
              ),
      )
    }
  }
  const width = px ? mark.encoding?.[px] : undefined
  if (px && !typeReads(spec, px) && sizeFieldOf(width)) {
    problems.push(
      found(
        'unread-channel',
        `encoding.${px}.field`,
        `a ${type} reads its ${px} as a number, and only a link maps a field to its stroke width`,
      ),
    )
  }
  const def = markDefOf(mark)
  const band = def.height?.band
  const writes: Record<MarkMember, boolean> = {
    interpolate: def.interpolate !== undefined,
    height: band !== undefined && band !== DEFAULT_HEIGHT_BAND,
    gapBp: def.gapBp !== undefined,
    bandPosition: def.bandPosition !== undefined,
  }
  for (const member of MARK_MEMBERS) {
    if (writes[member] && !spec.members?.includes(member)) {
      problems.push(
        found(
          'unread-mark-member',
          `mark.${member}`,
          `a ${type} reads no mark.${member}`,
        ),
      )
    }
  }
  const interpolation = interpolationOf(type, def.interpolate)
  if (
    writes.gapBp &&
    spec.members?.includes('gapBp') &&
    interpolation !== 'linear'
  ) {
    problems.push(
      found(
        'unread-mark-member',
        'mark.gapBp',
        `a ${interpolation} ${type} reads no mark.gapBp, which only a linear one breaks across`,
      ),
    )
  }
  const drawn = spec.interpolations
  if (
    def.interpolate !== undefined &&
    drawn &&
    !drawn.includes(def.interpolate)
  ) {
    problems.push(
      found(
        'mark-interpolate',
        'mark.interpolate',
        `a ${type} interpolates ${drawn.slice(0, -1).join(', ')} or ${drawn.at(-1)}, so ${def.interpolate} draws as ${drawn[0]}`,
      ),
    )
  }
  if (type === 'link' && interpolation === 'nested' && valued) {
    problems.push(
      found(
        'mark-interpolate',
        'mark.interpolate',
        'a link at a value stands at that height — its own y, or one a step before it wrote — so nested draws as dome and a pair may cross one it holds',
      ),
    )
  }
  const { bandPosition } = def
  if (
    type === 'link' &&
    bandPosition !== undefined &&
    !(bandPosition >= 0 && bandPosition <= 1)
  ) {
    problems.push(
      found(
        'band-position',
        'mark.bandPosition',
        `bandPosition ${bandPosition} is outside 0 to 1, so the feet stand off their own base; 0.5 is its centre`,
      ),
    )
  }
  if (type === 'rect' && band !== undefined && !(band >= 0 && band <= 1)) {
    problems.push(
      found(
        'band-position',
        'mark.height.band',
        `height.band ${band} is a fraction of the row from 0, a line, to 1, the whole of it; above 1 the rect overlaps the rows beside it`,
      ),
    )
  }
  problems.push(...colorChannelProblems(mark.encoding?.color))
  problems.push(...shapeNameProblems(mark.encoding?.shape))
  problems.push(...constantAsFieldProblems(mark.encoding))
  problems.push(...unmappedScaleProblems(mark.encoding))
  for (const channel of PX_CHANNELS) {
    const written = mark.encoding?.[channel]
    if (typeof written === 'object') {
      for (const { rule, slot, message } of scaleEndProblems(
        written.scale ?? {},
      )) {
        problems.push(found(rule, `encoding.${channel}.scale.${slot}`, message))
      }
      const range = written.scale?.range ?? []
      if (
        range.length > 0 &&
        (range.length !== 2 || !range.every(px => Number.isFinite(Number(px))))
      ) {
        problems.push(
          found(
            'width-range',
            `encoding.${channel}.scale.range`,
            `a ${channel} range is two px numbers, the width at each end of the domain, such as [1, 8]`,
          ),
        )
      }
    }
  }
  const { minBpPerPx = 0, maxBpPerPx = 0 } = mark
  if (minBpPerPx > 0 && maxBpPerPx > 0 && minBpPerPx >= maxBpPerPx) {
    problems.push(
      found(
        'empty-zoom-range',
        'minBpPerPx',
        `never draws: minBpPerPx ${minBpPerPx} is not below maxBpPerPx ${maxBpPerPx}`,
      ),
    )
  }
  problems.push(
    ...stepProblems(stepsOf(mark), { before: [...display, ...section], split }),
  )
  if (packs(mark) && (packsIn(section) || packsIn(display))) {
    problems.push(
      found(
        'two-packings',
        'transform',
        `packs rows of its own over the ${packsIn(section) ? "facet's" : "display's"} pileup, and the two share row numbers; one pileup packs every mark`,
      ),
    )
  }
  const fields = madeFields(steps, split)
  if (fields) {
    if (y && channels.has('y') && !isJexl(y) && !holdsField(fields, y)) {
      problems.push(
        found('unwritten-y', 'encoding.y', unwrittenText(y, fields)),
      )
    }
    for (const [slot, field] of channelFields(mark, spec)) {
      if (!holdsField(fields, field)) {
        problems.push(
          found('unwritten-field', slot, unwrittenText(field, fields)),
        )
      }
    }
    const shared = inherited?.field
    if (
      shared &&
      !isJexl(shared) &&
      !saysColor(mark.encoding?.color ?? {}) &&
      inherited.scale?.type !== IDENTITY_SCALE &&
      !holdsField(fields, shared)
    ) {
      problems.push(
        found(
          'unwritten-field',
          'encoding.color',
          `paints the display's color, which ${unwrittenText(shared, fields)}, so every instance takes the color of no value; give this mark a color of its own, such as { "value": "steelblue" }`,
        ),
      )
    }
    for (const [i, entry] of (Array.isArray(mark.filter)
      ? mark.filter
      : []
    ).entries()) {
      if (
        isPredicate(entry) &&
        entry.valid !== false &&
        !isJexl(entry.field) &&
        !holdsField(fields, entry.field)
      ) {
        problems.push(
          found(
            'unwritten-field',
            `filter.${i}`,
            `${unwrittenText(entry.field, fields)}, so the filter hides every record`,
          ),
        )
      }
    }
  }
  return problems
}

/**
 * A plot as a config snapshot holds it, shorthands lifted and defaults left
 * off: the `marks` list and the display's own settings they read. `facet` is
 * the field its sections stack by and the steps each section runs; under one,
 * a rowless mark stands on each section's first row by design. `transform` is
 * the display's own steps. `rows` is the field each value of which takes one
 * row, `rowAttributes` the fields its rows carry, which a facet bands them
 * by, `samplesTable` whether the adapter has a table giving them more, `color`
 * the display's `encoding.color`, which a mark naming no color paints through,
 * and `axis` the scale every mark's `y` reads through. An `undefined` mark or
 * step is one the caller could not read, such as one a file's schema refuses:
 * it keeps its index, so the others are reported where they are, and is checked
 * for nothing.
 */
export interface PlotSnapshot {
  marks: readonly (MarkSnapshot | undefined)[]
  filter?: unknown
  transform?: Steps
  facet?: FacetSnapshot
  rows?: RowsSnapshot
  rowAttributes?: readonly string[]
  samplesTable?: boolean
  color?: NonNullable<MarkSnapshot['encoding']>['color']
  axis?: AxisSnapshot
}

function fieldNamed(field: unknown) {
  return typeof field === 'string' && field !== '' ? field : undefined
}

/**
 * How a plot splits its features: `facetWouldBand` where some rows field
 * would make the facet band rather than section, so a pick of one reaches the
 * rows; `bandsRows` where `rows` draws and the
 * facet's field is a row attribute, so the facet bands the rows, as any field
 * but the rows' own is read to be beside a samples table; `faceted`
 * where the facet splits the features into sections instead; `drawsRows`
 * where `rows` draws one row per value with no facet in its place; and
 * `split`, the field the sections or rows are split on, which every
 * section's rows keep through the steps that make rows.
 */
export function plotSplitOf({
  facetField,
  rowsField,
  rowAttributes,
  samplesTable,
}: {
  facetField: unknown
  rowsField: unknown
  rowAttributes: readonly string[]
  samplesTable: boolean
}) {
  const facet = fieldNamed(facetField)
  const rows = fieldNamed(rowsField)
  const facetWouldBand =
    facet !== undefined && (rowAttributes.includes(facet) || samplesTable)
  const bandsRows =
    facet !== undefined &&
    rows !== undefined &&
    (rowAttributes.includes(facet) || (samplesTable && facet !== rows))
  const faceted = facet !== undefined && !bandsRows
  const drawsRows = rows !== undefined && !faceted
  return {
    facetWouldBand,
    bandsRows,
    faceted,
    drawsRows,
    split: faceted ? facet : drawsRows ? rows : undefined,
  }
}

/**
 * Every rule a plot breaks. The display's step lists are checked as a mark's
 * are and reported with no mark, under `transform` and `facet.transform`, and
 * so are the axis's ends. A file's own spelling goes through the schema's
 * lift first, which `jbrowse validate` does from the generated manifest.
 */
export function markProblems({
  marks,
  filter,
  facet,
  transform = [],
  rows,
  rowAttributes = [],
  samplesTable = false,
  color,
  axis,
}: PlotSnapshot): MarkProblem[] {
  const { faceted, drawsRows, split } = plotSplitOf({
    facetField: facet?.field,
    rowsField: rows?.field,
    rowAttributes,
    samplesTable,
  })
  const section = readable(facet?.transform ?? [])
  const display = readable(transform)
  const shared = [...display, ...section]
  const madeBeforeSplit = split
    ? madeFields(drawsRows ? shared : display)
    : undefined
  const problems: MarkProblem[] = [
    ...filterProblems(filter, 'filter'),
    ...filterProblems(rows?.filter, 'rows.filter'),
    ...stepProblems(transform),
    ...(split &&
    !isJexl(split) &&
    madeBeforeSplit &&
    !holdsField(madeBeforeSplit, split)
      ? [
          found(
            'unwritten-field',
            faceted ? 'facet.field' : 'rows.field',
            unwrittenText(split, madeBeforeSplit),
          ),
        ]
      : []),
    ...stepProblems(facet?.transform ?? [], {
      list: 'facet.transform',
      before: display,
      split,
    }),
    ...(axis
      ? scaleEndProblems(axis.ends, { fence: axis.fence }).map(
          ({ rule, slot, message }) =>
            found(rule, `${axis.where}.${slot}`, message),
        )
      : []),
    ...(faceted
      ? transform.flatMap((step, i) =>
          step?.type === 'pileup'
            ? [
                found(
                  'cross-section-packing',
                  `transform.${i}`,
                  'runs before the facet splits the features, so it packs across every section and leaves each section the rows the others fill; the same pileup in facet.transform packs each section on its own',
                ),
              ]
            : [],
        )
      : []),
    ...(faceted && named(rows?.field) && rows?.field !== facet?.field
      ? [
          found(
            'rows-beside-facet',
            'rows.field',
            'facet splits the features into a labelled section per value and rows one row per value; a facet bands the rows only on a row attribute, the group rows.groups writes or a samplesTsvLocation column, so this one draws alone',
          ),
        ]
      : []),
    ...(drawsRows ? packingsUnderRows(marks, transform, section) : []),
    ...colorChannelProblems(color),
    ...constantAsFieldProblems({ color }),
    ...unmappedScaleProblems({ color }),
    ...marks.flatMap((mark, i) =>
      mark
        ? ownProblems(mark, display, section, split, color).map(p => ({
            mark: i,
            ...p,
          }))
        : [],
    ),
    ...marks.flatMap((mark, i) => {
      const own = mark?.encoding?.color
      const rowPainted =
        drawsRows && !saysColor(own ?? {}) && !saysColor(color ?? {})
      return own?.name !== undefined &&
        !own.field &&
        (rowPainted || !paintsConstant(own, color))
        ? [
            {
              mark: i,
              ...found(
                'name-without-constant',
                'encoding.color.name',
                rowPainted
                  ? "name is the key entry of a constant color, and this mark names no color under a display that names none, so each row paints it the row's color, which one key entry cannot stand for"
                  : "name is the key entry of a constant color, and this mark paints through a jexl callback or the display color's field, which one key entry cannot stand for",
              ),
            },
          ]
        : []
    }),
    ...namedColorClashes(marks, color),
  ]
  for (const [i, mark] of marks.entries()) {
    for (const [j, other] of marks.entries()) {
      if (i === j || !mark || !other || !drawTogether(mark, other)) {
        continue
      }
      if (
        !faceted &&
        !drawsRows &&
        markTypeOf(mark) !== 'rect' &&
        !banded(mark, shared) &&
        banded(other, shared)
      ) {
        problems.push({
          mark: i,
          ...found(
            'value-beside-rows',
            'encoding.row',
            `stands in the first of the rows mark ${j} bands the plot into, its axis repeated per row`,
          ),
        })
      }
      if (i > j && packs(mark) && packs(other)) {
        problems.push({
          mark: i,
          ...found(
            'two-packings',
            'transform',
            `packs rows of its own, as mark ${j} does, and the two share row numbers; one pileup in the ${faceted ? "facet's transform packs them together per section" : "display's transform packs them together"}`,
          ),
        })
      }
    }
  }
  return problems
}

/**
 * A problem as one line of a notice: `mark 0 encoding.y: …`, or
 * `transform.0.step: …` for the display's own step.
 */
export function problemText({ mark, slot, message }: MarkProblem): string {
  return `${mark === undefined ? '' : `mark ${mark} `}${slot}: ${message}`
}
