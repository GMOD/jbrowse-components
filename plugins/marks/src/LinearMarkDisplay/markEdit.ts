import {
  FEATURE_FIELD_PRESETS,
  IDENTITY_SCALE,
  fieldScaleOf,
  isCategoricalScheme,
  isRampScale,
} from '@jbrowse/core/util/colorScale'
import { isCssColor } from '@jbrowse/core/util/cssColorParse'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import { sameStrings } from '@jbrowse/core/util/sameStrings'
import { SHAPE_NAMES } from '@jbrowse/core/util/shapeNames'

import { MARK_SPECS, isPxChannel } from './markSpecs.ts'
import {
  MARK_COLOR_SCALES,
  SIZE_SCALES,
  markDefOf,
  markTypeOf,
} from './markVocabulary.ts'

import type { MarkSnapshot } from './markProblems.ts'
import type { MarkChannel, MarkSpec } from './markSpecs.ts'
import type { LineInterpolation, MarkType } from './markVocabulary.ts'
import type { PlotFields } from './scanPlotFields.ts'

/** A channel a control edits: the two positional ones, and the type's own. */
export type EditChannel = 'x' | 'x2' | MarkChannel

/**
 * A mark as a draft holds it. Only `encoding` differs from {@link
 * MarkSnapshot}, and it has to: that type is the shape the schema answers
 * with, where a constant color has already lifted to `{ value: 'red' }`,
 * while a form writes the spelling a config file writes.
 */
export interface DraftMark extends Omit<MarkSnapshot, 'encoding'> {
  encoding?: Record<string, unknown>
}

const POSITIONAL: EditChannel[] = ['x', 'x2']

/** Which channels a mark of this type reads, in the order a form shows them. */
export function editChannels(type: MarkType): EditChannel[] {
  const spec: MarkSpec = MARK_SPECS[type]
  const { px } = spec
  return [
    ...spec.channels,
    ...(px && !(spec.channels as readonly string[]).includes(px) ? [px] : []),
    ...POSITIONAL,
  ]
}

/** What a control shows for one channel, and whether it may write it back. */
export interface ChannelEdit {
  /** The field or constant the picker holds; empty where the channel is unset. */
  value: string
  /**
   * The declaration says more than a field picker can, so the control is
   * read-only and the JSON box is where it is edited. A form that wrote here
   * would drop the members it never showed, which is the whole failure the
   * editor exists to stop.
   */
  beyond: boolean
}

/** What a read-only control says beneath the value it holds. */
export const BEYOND_CONTROL = 'says more than this control can — edit as text'

const UNSET: ChannelEdit = { value: '', beyond: false }

/** The members of a channel's `legend` that a control shows one at a time. */
const KEY_MEMBERS = ['title', 'descending', 'invalidName'] as const

// A member's slot in its part: `invalidName` is the key's `legend.invalid`,
// apart from the scale's `invalid` color in the one list of controls.
function slotOf(member: string) {
  return member === 'invalidName' ? 'invalid' : member
}

/**
 * The single-valued members a control shows beside a channel's field: under
 * `scale`, for an ordinal, ramp or threshold color the one a feature with no
 * value paints, for an ordinal color the one its left-out values paint, for a
 * ramp the ends that pin it, its middle, the quantile an open end follows,
 * the named stops it samples and their direction; under `legend`, for any
 * scale the key's title, row order and name for no value.
 */
export const SCALE_MEMBERS = [
  'unknown',
  'invalid',
  'scheme',
  'reverse',
  'domainMin',
  'domainMax',
  'domainMid',
  'domainQuantile',
  ...KEY_MEMBERS,
] as const
export type ScaleMember = (typeof SCALE_MEMBERS)[number]

/**
 * The list members a control holds as comma-separated text: under `scale`,
 * an ordinal scale's values in order or a threshold's cut points, the colors
 * or shapes handed to them and the key's name for each; under `legend`, the
 * values the key lists.
 */
export const LIST_MEMBERS = ['domain', 'range', 'names', 'values'] as const
export type ListMember = (typeof LIST_MEMBERS)[number]

type ChannelMember = ScaleMember | ListMember

const LEGEND_MEMBERS = new Set<string>([...KEY_MEMBERS, 'values'])

/** The part of a channel object a member sits in: `scale`, or the key's `legend`. */
function partOf(member: string): 'scale' | 'legend' {
  return LEGEND_MEMBERS.has(member) ? 'legend' : 'scale'
}

/** The ends a ramp is pinned by, which a width ramp shares with a color one. */
export const RAMP_ENDS = ['domainMin', 'domainMax'] as const

/** The members a ramp of this channel paints: a color's stops and ends, a width's ends. */
function rampMembers(channel: EditChannel): readonly ScaleMember[] {
  return channel === 'color'
    ? SCALE_MEMBERS.filter(
        member => member !== 'unknown' && partOf(member) === 'scale',
      )
    : RAMP_ENDS
}

/**
 * The scale kinds a channel offers beside its field, off the vocabulary its
 * own schema declares: every color scale for `color`, `identity` painting
 * the CSS colors the field holds, `ordinal` alone for `shape`, and a width's
 * two ramps for `size` and `strokeWidth`.
 */
export function channelScales(channel: EditChannel): readonly string[] {
  return channel === 'color'
    ? MARK_COLOR_SCALES
    : channel === 'shape'
      ? ['ordinal']
      : isPxChannel(channel)
        ? SIZE_SCALES
        : []
}

// A channel object a picker can round-trip: a field, the scale it reads
// through with the members above, the key's, or a constant in `value` — the
// slot a shorthand lifts into. Anything else is the box's.
const PICKABLE_MEMBERS = new Set<string>(['field', 'value', 'scale', 'legend'])

const PICKABLE_PART_MEMBERS = {
  scale: new Set<string>([
    'type',
    ...[...SCALE_MEMBERS, ...LIST_MEMBERS].filter(m => partOf(m) === 'scale'),
  ]),
  legend: new Set([...LEGEND_MEMBERS].map(slotOf)),
}

// The field a channel object paints through, '' where it names none.
function paintedField(members: Record<string, unknown> | undefined) {
  const field = members?.field
  return typeof field === 'string' ? field : ''
}

function pickedValue(declared: Record<string, unknown>) {
  const field = paintedField(declared)
  const { value } = declared
  return field !== ''
    ? field
    : typeof value === 'string' || typeof value === 'number'
      ? String(value)
      : ''
}

function objectOf(declared: unknown) {
  return typeof declared === 'object' &&
    declared !== null &&
    !Array.isArray(declared)
    ? (declared as Record<string, unknown>)
    : undefined
}

// Whether a channel object's member holds what no control shows.
function beyondPicker([key, value]: [string, unknown]) {
  if (value === undefined) {
    return false
  }
  if (!PICKABLE_MEMBERS.has(key)) {
    return true
  }
  if (key !== 'scale' && key !== 'legend') {
    return false
  }
  const part = objectOf(value)
  return (
    !part ||
    Object.entries(part).some(
      ([member, held]) =>
        held !== undefined && !PICKABLE_PART_MEMBERS[key].has(member),
    )
  )
}

function editOf(declared: unknown): ChannelEdit {
  if (declared === undefined) {
    return UNSET
  }
  if (typeof declared === 'string' || typeof declared === 'number') {
    return { value: String(declared), beyond: false }
  }
  if (typeof declared !== 'object' || declared === null) {
    return { value: '', beyond: true }
  }
  const members = declared as Record<string, unknown>
  const beyond = Object.entries(members).some(beyondPicker)
  return { value: beyond ? '' : pickedValue(members), beyond }
}

export function channelEdit(
  mark: DraftMark,
  channel: EditChannel,
): ChannelEdit {
  return editOf(mark.encoding?.[channel])
}

// A channel as an object, a bare string lifted to the field it names.
function liftChannel(declared: unknown): Record<string, unknown> | undefined {
  return typeof declared === 'string' ? { field: declared } : objectOf(declared)
}

function channelObject(mark: DraftMark, channel: EditChannel) {
  return liftChannel(mark.encoding?.[channel])
}

// One part of a channel object, `{}` where it writes none.
function partOfChannel(
  mark: DraftMark,
  channel: EditChannel,
  part: 'scale' | 'legend',
): Record<string, unknown> {
  return objectOf(channelObject(mark, channel)?.[part]) ?? {}
}

function memberOf(mark: DraftMark, channel: EditChannel, member: string) {
  return partOfChannel(mark, channel, partOf(member))[slotOf(member)]
}

// The scale a channel's field reads through where the declaration names none.
function presetScale(channel: EditChannel, field: string) {
  return channel === 'color'
    ? fieldScaleOf(FEATURE_FIELD_PRESETS, field)
    : channel === 'shape'
      ? 'ordinal'
      : isPxChannel(channel)
        ? 'linear'
        : ''
}

/** The field a channel reads: an object's `field`, or its string shorthand. */
function channelField(mark: DraftMark, channel: EditChannel): string {
  return paintedField(channelObject(mark, channel))
}

// An identity scale naming no field or constant, which paints each feature's
// own value.
function fieldlessIdentity(mark: DraftMark, channel: EditChannel) {
  return (
    partOfChannel(mark, channel, 'scale').type === IDENTITY_SCALE &&
    channelObject(mark, channel)?.value === undefined
  )
}

/**
 * The scale a channel reads its field through, as its control shows it:
 * `identity` for one naming no field, which paints each feature's own color,
 * and otherwise empty where the channel names no field, since a constant
 * reads through none.
 */
export function channelScale(mark: DraftMark, channel: EditChannel): string {
  const field = channelField(mark, channel)
  const { type } = partOfChannel(mark, channel, 'scale')
  return channelEdit(mark, channel).beyond
    ? ''
    : field
      ? typeof type === 'string'
        ? type
        : presetScale(channel, field)
      : fieldlessIdentity(mark, channel)
        ? IDENTITY_SCALE
        : ''
}

/**
 * The scale kinds a channel's picker offers: the channel's own, or identity
 * alone where it names no field, the one scale that reads none.
 */
export function offeredScales(
  mark: DraftMark,
  channel: EditChannel,
): readonly string[] {
  return channelField(mark, channel) ? channelScales(channel) : [IDENTITY_SCALE]
}

/** What one scale or key member says, as a control holds it: text, never a number. */
export function scaleMember(
  mark: DraftMark,
  channel: EditChannel,
  member: ScaleMember,
): string {
  const held = memberOf(mark, channel, member)
  return held === undefined || held === false ? '' : String(held)
}

function definedPart(part: Record<string, unknown> | undefined) {
  const kept = Object.fromEntries(
    Object.entries(part ?? {}).filter(([, value]) => value !== undefined),
  )
  return Object.keys(kept).length > 0 ? kept : undefined
}

// The channel written as `members`, unset members and empty parts dropped.
function writeChannel(
  mark: DraftMark,
  channel: EditChannel,
  { scale, legend, ...members }: Record<string, unknown>,
): DraftMark {
  const kept = definedPart({
    ...members,
    scale: definedPart(objectOf(scale)),
    legend: definedPart(objectOf(legend)),
  })
  return { ...mark, encoding: { ...mark.encoding, [channel]: kept ?? {} } }
}

function pick(part: Record<string, unknown>, members: readonly string[]) {
  return Object.fromEntries(members.map(member => [member, part[member]]))
}

/**
 * The mark with a channel read through another scale. A field is required
 * except under identity — a constant reads through no scale — and the members the
 * new kind does not paint are dropped, which the rule list would otherwise
 * report as unread. One ramp becoming the other keeps its `range` and its end
 * `names`, which both read alike, and an identity key, listing only its
 * `domain`, drops the name for no value.
 */
export function withChannelScale(
  mark: DraftMark,
  channel: EditChannel,
  scale: string,
): DraftMark {
  const keptScale = [
    ...(isRampScale(scale) ? rampMembers(channel) : []),
    ...(isRampScale(scale) && isRampScale(channelScale(mark, channel))
      ? ['range', 'names']
      : []),
    ...(scale === 'ordinal' ? ['unknown', 'invalid'] : []),
    ...(scale === 'threshold' ? ['invalid'] : []),
  ]
  const kept = pick(partOfChannel(mark, channel, 'scale'), keptScale)
  return writeChannel(mark, channel, {
    field: channelField(mark, channel) || undefined,
    scale: {
      type: scale,
      ...kept,
      ...(isCategoricalScheme(kept.scheme) ? { scheme: undefined } : {}),
    },
    legend: pick(
      partOfChannel(mark, channel, 'legend'),
      scale === IDENTITY_SCALE ? ['title'] : ['title', 'invalid'],
    ),
  })
}

// The channel with one member of one of its parts written.
function withMember(
  mark: DraftMark,
  channel: EditChannel,
  member: ChannelMember,
  held: unknown,
): DraftMark {
  const part = partOf(member)
  return writeChannel(mark, channel, {
    ...channelObject(mark, channel),
    [part]: { ...partOfChannel(mark, channel, part), [slotOf(member)]: held },
  })
}

/**
 * The mark with one scale or key member written. An empty value clears it,
 * so a cleared end autoscales over the loaded regions again.
 */
export function withScaleMember(
  mark: DraftMark,
  channel: EditChannel,
  member: ScaleMember,
  value: string,
): DraftMark {
  const held =
    value === ''
      ? undefined
      : member === 'reverse' || member === 'descending'
        ? value === 'true'
        : member === 'scheme' ||
            member === 'title' ||
            member === 'invalidName' ||
            member === 'unknown' ||
            member === 'invalid'
          ? value
          : Number(value)
  return withMember(mark, channel, member, held)
}

// The items of comma-separated text, a comma inside parentheses staying in its
// item, as `rgb(255, 0, 0)` writes one; every comma parts items where a
// parenthesis is left open.
function splitItems(text: string) {
  const items = ['']
  let depth = 0
  for (const char of text) {
    if (char === ',' && depth === 0) {
      items.push('')
    } else {
      items[items.length - 1] += char
      if (char === '(') {
        depth++
      } else if (char === ')' && depth > 0) {
        depth--
      }
    }
  }
  return (depth === 0 ? items : text.split(',')).map(item => item.trim())
}

// `names` holds a blank for a value it leaves unnamed, and one after the last
// name says nothing.
function throughLastName(items: readonly string[]) {
  return items.slice(0, items.findLastIndex(Boolean) + 1)
}

/** Comma-separated text as a list, blanks dropped. */
export function listOfText(text: string): string[] {
  return splitItems(text).filter(Boolean)
}

/** A list as the comma-separated text a control holds. */
export function textOfList(list: unknown): string {
  return Array.isArray(list) ? list.join(', ') : ''
}

/**
 * Whether a list says more than its text, which reads back as `items`: an
 * entry holding a comma of its own reads as two, so the control is read-only.
 */
export function listBeyond(
  list: unknown,
  items: readonly string[] = listOfText(textOfList(list)),
): boolean {
  return Array.isArray(list) && !sameStrings(items, list.map(String))
}

function memberItems(member: ListMember, text: string) {
  const items = splitItems(text)
  return member === 'names'
    ? throughLastName(items)
    : items.filter(Boolean)
}

/** A list member as the comma-separated text its control holds. */
export function listMember(
  mark: DraftMark,
  channel: EditChannel,
  member: ListMember,
): string {
  return textOfList(memberOf(mark, channel, member))
}

/** Whether a list member says more than its text, as {@link listBeyond}. */
export function listMemberBeyond(
  mark: DraftMark,
  channel: EditChannel,
  member: ListMember,
): boolean {
  const held = memberOf(mark, channel, member)
  return listBeyond(
    member === 'names' && Array.isArray(held)
      ? throughLastName(held.map(String))
      : held,
    memberItems(member, listMember(mark, channel, member)),
  )
}

/**
 * The mark with one list member written from comma-separated text, blanks
 * dropped, except that `names` keeps a blank before a name, so ", High" names
 * the second value alone; text naming nothing clears it. A width's
 * `scale.range` is two px numbers.
 */
export function withListMember(
  mark: DraftMark,
  channel: EditChannel,
  member: ListMember,
  text: string,
): DraftMark {
  const items = memberItems(member, text)
  const held =
    items.length === 0
      ? undefined
      : isPxChannel(channel) && member === 'range'
        ? items.map(Number)
        : items
  return withMember(mark, channel, member, held)
}

function readsNumbers(scale: unknown) {
  return isRampScale(scale) || scale === 'threshold'
}

/**
 * Whether a color or shape value spells a constant: a CSS color or a shape
 * name. A `jexl:` expression is a field, as a config file reads one inside
 * `encoding`; a constant callback is the JSON box's `{ value }`.
 */
function spellsConstant(channel: 'color' | 'shape', value: string) {
  return isJexl(value)
    ? false
    : channel === 'color'
      ? isCssColor(value)
      : (SHAPE_NAMES as readonly string[]).includes(value)
}

// Whether an edit to a constant the spelling alone would read as a field is
// still that constant: a label's text, or a callback edited into another.
function keepsConstant(
  channel: EditChannel,
  held: Record<string, unknown> | undefined,
  value: string,
) {
  return (
    typeof held?.value === 'string' &&
    !paintedField(held) &&
    (channel === 'text' ? !isJexl(value) : isJexl(held.value) && isJexl(value))
  )
}

/**
 * The mark with one channel written to `value`, an empty one clearing it.
 *
 * A color or shape value is a field unless it spells a constant, and a field
 * the scan found is a field whatever it spells. A field edit keeps the scale
 * it is read through and that scale's members; only a field the scan types
 * the other way — a number under `ordinal`, text under a ramp — takes the
 * scale it implies, the rule Color by follows. An identity scale naming no
 * field keeps itself whatever field is typed, since the user chose it to read
 * colors; one that held a field follows the rule above.
 *
 * `base` is the channel as declared before the edit began, so a value typed
 * through a constant on its way to a field (`red` on the way to `reads`) keeps
 * what the channel held, and one typed back to where it began is `base` itself.
 */
export function withChannel(
  mark: DraftMark,
  channel: EditChannel,
  value: string,
  fields: PlotFields,
  base: unknown = mark.encoding?.[channel],
): DraftMark {
  if (base !== undefined && value === editOf(base).value) {
    return { ...mark, encoding: { ...mark.encoding, [channel]: base } }
  }
  if (value === '') {
    return withoutChannel(mark, channel)
  }
  const held = liftChannel(base)
  const heldScale = objectOf(held?.scale)
  const implied = fields.numeric.includes(value)
    ? 'linear'
    : fields.categorical.includes(value)
      ? 'ordinal'
      : undefined
  if (implied === undefined && keepsConstant(channel, held, value)) {
    return writeChannel(mark, channel, { ...held, value })
  }
  if (channel === 'color' || channel === 'shape') {
    if (implied === undefined && spellsConstant(channel, value)) {
      return writeChannel(mark, channel, { value })
    }
    if (channel === 'shape') {
      return writeChannel(mark, channel, {
        ...held,
        field: value,
        scale: { ...heldScale, type: 'ordinal' },
      })
    }
    const heldField = paintedField(held)
    const heldType =
      heldScale?.type ??
      (heldField ? presetScale(channel, heldField) : undefined)
    return (heldType === IDENTITY_SCALE && !heldField) ||
      (heldField &&
        (implied === undefined ||
          readsNumbers(implied) === readsNumbers(heldType)))
      ? writeChannel(mark, channel, {
          ...held,
          field: value,
          scale:
            heldType === presetScale(channel, value)
              ? heldScale
              : { ...heldScale, type: heldType },
        })
      : writeChannel(mark, channel, {
          value: held?.value,
          field: value,
          scale: { type: implied ?? 'ordinal' },
        })
  }
  if (isPxChannel(channel) && implied === undefined && spellsNumber(value)) {
    return { ...mark, encoding: { ...mark.encoding, [channel]: Number(value) } }
  }
  return isPxChannel(channel) && held
    ? writeChannel(mark, channel, { ...held, field: value, value: undefined })
    : { ...mark, encoding: { ...mark.encoding, [channel]: value } }
}

// A size typed as a number is the constant px, as a color typed as a color
// is the constant color.
function spellsNumber(value: string) {
  return value.trim() !== '' && Number.isFinite(Number(value))
}

/**
 * Channels the mark writes that its type does not read — a `y` left behind
 * when a bar became a span. The form shows them rather than dropping them, and
 * `unread-channel` is what the rule list says about each.
 */
export function unreadChannels(mark: DraftMark): EditChannel[] {
  const read = new Set<string>(editChannels(markTypeOf(mark)))
  return Object.keys(mark.encoding ?? {}).filter(
    (channel): channel is EditChannel =>
      !read.has(channel) &&
      channelEdit(mark, channel as EditChannel).value !== '',
  )
}

export function withoutChannel(
  mark: DraftMark,
  channel: EditChannel,
): DraftMark {
  const encoding = { ...mark.encoding }
  delete encoding[channel]
  return { ...mark, encoding }
}

/**
 * A mark's type changed, keeping every channel and `mark` member so nothing is
 * lost silently.
 */
export function withMarkType(mark: DraftMark, type: MarkType): DraftMark {
  const { type: _type, ...members } = markDefOf(mark)
  return {
    ...mark,
    mark: Object.keys(members).length > 0 ? { ...members, type } : type,
  }
}

/** A line's `interpolate` written into its mark object. */
export function withInterpolate(
  mark: DraftMark,
  interpolate: LineInterpolation,
): DraftMark {
  return {
    ...mark,
    mark: { ...markDefOf(mark), type: markTypeOf(mark), interpolate },
  }
}

/**
 * The marks of a plot, as a form holds them. A plot is whatever the user
 * typed, so this is the one place deciding what counts as a mark list, and
 * anything else reads as none rather than as a broken form.
 */
export function draftMarks(plot: { marks?: unknown }): DraftMark[] {
  return Array.isArray(plot.marks)
    ? plot.marks.filter(
        (mark): mark is DraftMark => typeof mark === 'object' && mark !== null,
      )
    : []
}

export function addMark(marks: readonly DraftMark[]): DraftMark[] {
  return [...marks, {}]
}

export function removeMark(marks: readonly DraftMark[], at: number) {
  return marks.toSpliced(at, 1)
}

/** One mark moved by `by` places, doing nothing at either end. */
export function moveMark(
  marks: readonly DraftMark[],
  at: number,
  by: number,
): DraftMark[] {
  const to = at + by
  if (to < 0 || to >= marks.length) {
    return [...marks]
  }
  const lo = Math.min(at, to)
  return marks.toSpliced(lo, 2, marks[lo + 1]!, marks[lo]!)
}

/** The line a list row carries: the mark's type, then what it reads. */
export function markSummary(mark: DraftMark): string {
  const type = markTypeOf(mark)
  const reads = editChannels(type)
    .filter(channel => channel !== 'x' && channel !== 'x2')
    .flatMap(channel => {
      const { value, beyond } = channelEdit(mark, channel)
      return beyond ? [channel] : value ? [`${channel} ${value}`] : []
    })
  return [type, ...reads].join(' · ')
}
