// A chromosome picked out: painted in color where the rest of the alignments
// go grey and draw beneath. It is no state of its own. `encoding.color` on a
// chromosome field already has the scale for it, `domain` naming the values
// that take a color and `unknown` what every other value paints, so a pick is
// saved, shared and launched as the color channel is. A leaf module: the paint,
// the draw order, the menus and the note all read a pick here.
import type { ColorSlots } from '@jbrowse/core/util/colorScale'

/** The color fields that paint an alignment by a sequence it lies on. */
export const NAME_FIELDS = ['query', 'target', 'reference'] as const

export type NameField = (typeof NAME_FIELDS)[number]

export function isNameField(field: string | undefined): field is NameField {
  return (NAME_FIELDS as readonly (string | undefined)[]).includes(field)
}

// What the menus write under `unknown`. Opaque and close to the band's ground:
// 90,000 see-through hairlines sum to a dark slab at any alpha that still
// shows the 400 of a closer pair.
export const PICKED_OUT_REST = '#e0e0e0'

// The ribbons' opacity while a pick is on and the view sets none. Under a pick
// most ribbons are the grey ones, which the picked draw over, so they need less
// transparency than a picture where every ribbon competes.
const PICKED_OUT_OPACITY = 0.5

/** A genome whose sequences a view offers to pick out. */
export interface PickableGenome {
  /** the field that colors by this genome's sequences */
  field: NameField
  /** what the menus call it */
  genome: string
  /** the sequences shown, in order */
  refNames: readonly string[]
  /** how the view colors one: its place in the assembly, or its own color */
  namePosition?: (refName: string) => number | undefined
  nameColor?: (refName: string) => string | undefined
}

interface PickScale {
  // a config may write a name as a number
  domain?: readonly unknown[]
  unknown?: string
}

/** The sequences a color channel picks out, empty for none. */
export function pickedOutNames(
  field: string | undefined,
  { domain = [], unknown }: PickScale = {},
): readonly string[] {
  return isNameField(field) && unknown !== undefined ? domain.map(String) : []
}

/** The opacity a view falls back to, raised while it picks a sequence out. */
export function opacityDefaultUnder(
  defaultOpacity: number,
  picked: readonly string[],
) {
  return picked.length > 0
    ? Math.max(defaultOpacity, PICKED_OUT_OPACITY)
    : defaultOpacity
}

/**
 * Where a name sits among the picked, -1 for one left grey, or undefined where
 * nothing is picked. `position` reads aliases, since a file may say `1` where
 * the pick says `chr1`.
 */
export function pickedOutIndex(
  picked: readonly string[],
  position?: (refName: string) => number | undefined,
) {
  if (picked.length === 0) {
    return undefined
  }
  const keyOf = (name: string) => position?.(name) ?? name
  const index = new Map(picked.map((name, i) => [keyOf(name), i]))
  return (name: string) => index.get(keyOf(name)) ?? -1
}

/** The name lanes of a fetch, the sequence at each end of an alignment. */
interface NameLanes {
  refNameDict: readonly string[]
  refNameIds: ArrayLike<number>
  mateRefNameDict: readonly string[]
  mateRefNameIds: ArrayLike<number>
}

/** The picked sequences as one fetch's alignments lie on them. */
export interface PickLane {
  // one name for each, where a config may pick a sequence under two aliases
  names: readonly string[]
  onTarget: boolean
  // where in `names` an alignment's sequence is, -1 for one left grey
  at: (i: number) => number
}

/** `picked` over `lanes`, or undefined for none. `side` is `reference` resolved. */
export function pickIn(
  side: string | undefined,
  picked: readonly string[],
  lanes: NameLanes,
  position?: (refName: string) => number | undefined,
): PickLane | undefined {
  const last = pickedOutIndex(picked, position)
  const names = picked.filter((name, i) => last?.(name) === i)
  const index = pickedOutIndex(names, position)
  if (!index) {
    return undefined
  }
  const onTarget = side === 'target'
  const [dict, ids] = onTarget
    ? [lanes.mateRefNameDict, lanes.mateRefNameIds]
    : [lanes.refNameDict, lanes.refNameIds]
  const at = dict.map(index)
  return { names, onTarget, at: i => at[ids[i]!]! }
}

/**
 * Whether a pick leaves an alignment grey, which is what draws it beneath the
 * picked, or undefined where nothing is picked.
 */
export function leftGreyOf(pick: PickLane | undefined) {
  return pick && ((i: number) => pick.at(i) < 0)
}

/**
 * `written` with `name` picked out, or put back where it already was under any
 * alias `position` knows. A name put back takes its own `range` and `names`
 * entries along, so the others keep theirs.
 */
export function withPickToggled(
  written: ColorSlots,
  field: NameField,
  name: string,
  position?: (refName: string) => number | undefined,
): ColorSlots {
  const scale = written.field === field ? written.scale : undefined
  const picked = pickedOutNames(written.field, scale)
  const at = pickedOutIndex(picked, position)?.(name) ?? -1
  const kept = (list: readonly unknown[]) => list.filter((_, i) => i !== at)
  const next = at < 0 ? [...picked, name] : kept(picked)
  return {
    ...(written.value === undefined ? {} : { value: written.value }),
    field,
    ...(next.length === 0
      ? {}
      : {
          scale: {
            ...(picked.length > 0 ? scale : {}),
            domain: next,
            ...(at >= 0 && scale?.range
              ? { range: kept(scale.range).map(String) }
              : {}),
            ...(at >= 0 && scale?.names
              ? { names: kept(scale.names).map(String) }
              : {}),
            unknown: (picked.length > 0 && scale?.unknown) || PICKED_OUT_REST,
          },
        }),
  }
}
