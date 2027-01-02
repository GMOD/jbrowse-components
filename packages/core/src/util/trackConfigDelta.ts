/**
 * Track-config override deltas.
 *
 * A non-admin's track-menu / Settings edits are stored as a *delta* against the
 * admin-owned base config (jbrowse.tracks entry), not as a full copy. The delta
 * records only the slots the user changed; everything else resolves from the
 * live base, so a later admin change to an untouched field (e.g. a corrected
 * adapter URL) still flows through instead of being masked by a pinned full
 * snapshot.
 *
 * Two operations, inverse of each other on the realistic edit path:
 *   - `diffTrackConfig(base, edited)` — the minimal delta
 *   - `mergeTrackConfig(base, delta)` — reconstruct the effective config
 *
 * The base is hydrated, while a stored delta keeps whatever spelling it was
 * written in: a hand-written `mark: "line"`, a retired name. So the merge and
 * the change list read each delta display in its schema's canonical spelling
 * (`DisplayForms.canonical`) first, or a bare name would replace the whole
 * object the base writes.
 *
 * A delta is a JSON Merge Patch (RFC 7396) over the base, so a `null` member is
 * a reset: the merge removes the member and the schema's default applies. That
 * is ADR-146's spelling of a reset, and the diff writes one wherever the base
 * sets a member the edited config lacks — a slot put back to its default, or a
 * list emptied, since `stripDefault` drops both from a snapshot. Where the edit
 * left a whole namespace at its default, the nulls land on the members the base
 * set inside it rather than on the namespace, so a member the admin adds there
 * later still flows through. The inference
 * is exact only because both sides are post-`stripDefault` snapshots: a member
 * the admin wrote at its default is absent from both, where a `null` for it
 * would block a later admin value. As in RFC 7396, a delta cannot set a member
 * to a literal `null`; null and absent are one state.
 *
 * `displays` is merged by `type` so an edit to one display doesn't pin the
 * others, and by `displayId` where the delta names no type the base has. The
 * diff stores both on every display, so an edit outlives an admin giving the
 * display another `displayId`. Nested
 * config objects (e.g. `adapter`) recurse, except an object the display's schema
 * writes whole (`wholeAt`, a channel such as `color` or `rows`): its members
 * are alternatives, so a user's pick stores the whole object and replaces the
 * base's, and an admin's later member there no longer reaches that user. Any
 * other array (value arrays like `filter`, `assemblyNames`) is replaced
 * wholesale when changed.
 *
 * An object the schema declares keyed (`keyedAt`, `rows` keying its
 * arrangement by `field`, ADR-257) recurses too, but the diff stores the field
 * beside any keyed member it stores, and the merge drops the base's keyed
 * members when the delta's field differs from the base's: an arrangement
 * names one field's values, so an admin's later change of field must not
 * hand a user's old order to the new rows. Under a field change a keyed
 * member is stored and merged whole, so a map (`labels`, `colors`) keeps no
 * entry of the old field's.
 *
 * Subtlety worth not "optimizing": when the base has NO `displays` array but the
 * edited snapshot does (common — a track config that omits displays gets a stub
 * per compatible display type injected by `baseTrackConfig.preProcessSnapshot`
 * when it hydrates), the whole edited array lands in the delta, including
 * seemingly content-free `{type, displayId}` stubs. Do not strip those stubs to
 * shrink the delta: the array order defines the default display (`displays[0]`),
 * and re-injection on the next hydrate would append them in a different order,
 * silently changing which display opens by default.
 */

import { changesKeyedField, keyedFieldInForce } from '@jbrowse/add-track-core'

import { deepEqual } from './deepEqual.ts'

import type { KeyedWrites } from '@jbrowse/add-track-core'

type Json =
  | string
  | number
  | boolean
  | null
  | undefined
  | Json[]
  | { [key: string]: Json }

type JsonObject = Record<string, Json>

function isPlainObject(v: Json): v is JsonObject {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

// An array is display-shaped (merge by identity) when every element is an object
// carrying a displayId. Anything else is a value array (replace-on-change).
function isDisplayArray(v: Json): v is JsonObject[] {
  return (
    Array.isArray(v) &&
    v.length > 0 &&
    v.every(e => isPlainObject(e) && typeof e.displayId === 'string')
  )
}

/**
 * Whether a display of `displayType` writes the object at `path` inside it
 * whole, its schema declaring `writes: 'whole'`.
 */
export type WholeAt = (displayType: string, path: readonly string[]) => boolean

/**
 * What a delta walk reads off the display schemas: which objects a display
 * writes whole, and a display's settings in canonical spelling
 * (`canonicalSpelling`). A walk given none reads the config as plain JSON.
 */
export interface DisplayForms {
  wholeAt: WholeAt
  keyedAt: (
    displayType: string,
    path: readonly string[],
  ) => KeyedWrites | undefined
  canonical: (
    displayType: string,
    display: Record<string, unknown>,
  ) => Record<string, unknown>
}

// Where a walk stands: inside a display of `type`, at `path` within it.
interface At {
  forms?: DisplayForms
  type?: string
  path: string[]
}

const childAt = (at: At, key: string): At => ({
  ...at,
  path: [...at.path, key],
})

const displayAt = (at: At, ...displays: (JsonObject | undefined)[]): At => ({
  ...at,
  type: displays.map(d => d?.type).find(t => typeof t === 'string'),
  path: [],
})

const isWhole = (at: At) =>
  at.type !== undefined && !!at.forms?.wholeAt(at.type, at.path)

const keyedAt = (at: At) =>
  at.type === undefined ? undefined : at.forms?.keyedAt(at.type, at.path)

// A keyed object's diff names the field its keyed members are values of. A
// diff changing the field resets none of the base's keyed members: the merge
// drops those itself, and a null would also drop what an admin later writes
// for the new field. Each keyed member the edit states stores whole, as the
// merge writes it over nothing. The edit is a whole snapshot, so a field it
// leaves out is the one in force, its declared default (`unwritten`) or
// empty, which changes a field keyed with `emptyChanges`. A base writing no
// such object diffs as an empty one, so its field in force is named too. A
// reset names no field, since it carries no arrangement.
function keyedDiff(
  at: At,
  out: JsonObject,
  base: JsonObject,
  edited: JsonObject,
) {
  const keyed = keyedAt(at)
  if (keyed) {
    const kept = changesKeyedField(keyed, base, {
      [keyed.keyedBy]: null,
      ...edited,
    })
      ? {
          ...withoutKeyed(keyed, out),
          ...Object.fromEntries(
            keyed.keyed.flatMap(member =>
              Object.hasOwn(edited, member) ? [[member, edited[member]]] : [],
            ),
          ),
        }
      : out
    const field = keyedFieldInForce(keyed, edited)
    return out[keyed.keyedBy] === undefined &&
      field !== undefined &&
      keyed.keyed.some(member => kept[member] != null)
      ? { ...kept, [keyed.keyedBy]: field }
      : kept
  }
  return out
}

// A delta naming the declared default field (`unwritten`) beside an
// arrangement recorded it as the rows that arrangement names, since a pick of
// the default diffs as a reset: the base's field stands where it names the
// same rows or ones they refine, so the arrangement follows an admin's switch
// to a refinement. A field stated alone is a pick, and lands.
function withoutDefaultGuard(
  keyed: KeyedWrites,
  base: JsonObject,
  delta: JsonObject,
) {
  const { [keyed.keyedBy]: field, ...rest } = delta
  return field !== undefined &&
    field === keyed.unwritten &&
    keyed.keyed.some(member => rest[member] != null) &&
    !changesKeyedField(keyed, base, { [keyed.keyedBy]: field })
    ? rest
    : delta
}

function withoutKeyed(keyed: KeyedWrites, o: JsonObject) {
  return Object.fromEntries(
    Object.entries(o).filter(([member]) => !keyed.keyed.includes(member)),
  )
}

const UNCHANGED = Symbol('unchanged')

// The base display a delta display addresses: the one of its type, since a track
// holds one display per type, else the one with its id, which a delta naming no
// type has. Merging, diffing and listing changes all match through this, so they
// agree on the pairing.
function baseDisplayFor(baseDisplays: JsonObject[], d: JsonObject) {
  return (
    (d.type === undefined
      ? undefined
      : baseDisplays.find(b => b.type === d.type)) ??
    baseDisplays.find(b => b.displayId === d.displayId)
  )
}

function inCanonicalSpelling(
  at: At,
  display: JsonObject,
  baseDisplay: JsonObject | undefined,
) {
  const { type } = displayAt(at, display, baseDisplay)
  return type === undefined || !at.forms
    ? display
    : (at.forms.canonical(type, display) as JsonObject)
}

function diffValue(base: Json, edited: Json, at: At): Json | typeof UNCHANGED {
  if (edited == null) {
    if (base == null) {
      return UNCHANGED
    }
    return isPlainObject(base) && !isWhole(at) ? diffValue(base, {}, at) : null
  }
  if (deepEqual(base, edited)) {
    return UNCHANGED
  }
  if (isDisplayArray(edited) && isDisplayArray(base)) {
    const out: JsonObject[] = []
    for (const editedDisplay of edited) {
      const baseDisplay = baseDisplayFor(base, editedDisplay)
      if (baseDisplay) {
        const d = diffValue(
          baseDisplay,
          editedDisplay,
          displayAt(at, editedDisplay, baseDisplay),
        )
        if (d !== UNCHANGED) {
          const type = editedDisplay.type ?? baseDisplay.type
          out.push({
            ...(d as JsonObject),
            ...(type === undefined ? {} : { type }),
            displayId: baseDisplay.displayId,
          })
        }
      } else {
        out.push(editedDisplay)
      }
    }
    return out.length > 0 ? out : UNCHANGED
  }
  const prior = isPlainObject(base)
    ? base
    : base === undefined && keyedAt(at)
      ? {}
      : undefined
  if (isPlainObject(edited) && prior && !isWhole(at)) {
    const out: JsonObject = {}
    for (const k of new Set([...Object.keys(prior), ...Object.keys(edited)])) {
      const d = diffValue(prior[k], edited[k], childAt(at, k))
      if (d !== UNCHANGED) {
        out[k] = d
      }
    }
    return Object.keys(out).length > 0
      ? keyedDiff(at, out, prior, edited)
      : UNCHANGED
  }
  return edited
}

/**
 * Minimal delta of `edited` against `base`, both post-stripDefault snapshots. A
 * member `base` sets and `edited` lacks is a `null` (see the module note).
 * Always retains `trackId` so the delta is self-identifying.
 */
export function diffTrackConfig(
  base: Record<string, unknown>,
  edited: Record<string, unknown>,
  forms?: DisplayForms,
): Record<string, unknown> {
  const d = diffValue(base as JsonObject, edited as JsonObject, {
    forms,
    path: [],
  })
  const delta = d === UNCHANGED ? {} : (d as JsonObject)
  const trackId = (edited.trackId ?? base.trackId) as Json
  return { ...delta, trackId }
}

// A delta display lands on its base display (`baseDisplayFor`), keeping the
// base's id.
function mergeValue(base: Json, delta: Json, at: At): Json {
  if (isDisplayArray(delta)) {
    const baseDisplays = isDisplayArray(base) ? base : []
    const deltaByBaseId = new Map<string, JsonObject>()
    const added: JsonObject[] = []
    for (const stored of delta) {
      const baseDisplay = baseDisplayFor(baseDisplays, stored)
      const d = inCanonicalSpelling(at, stored, baseDisplay)
      const id = baseDisplay?.displayId as string | undefined
      if (id !== undefined) {
        const onId = { ...d, displayId: id }
        const earlier = deltaByBaseId.get(id)
        deltaByBaseId.set(
          id,
          earlier
            ? (mergeValue(
                earlier,
                onId,
                displayAt(
                  at,
                  onId,
                  baseDisplays.find(b => b.displayId === id),
                ),
              ) as JsonObject)
            : onId,
        )
      } else {
        added.push(d)
      }
    }
    const merged = baseDisplays.map(baseDisplay => {
      const d = deltaByBaseId.get(baseDisplay.displayId as string)
      return d
        ? (mergeValue(
            baseDisplay,
            d,
            displayAt(at, d, baseDisplay),
          ) as JsonObject)
        : baseDisplay
    })
    for (const d of added) {
      merged.push(mergeValue(undefined, d, displayAt(at, d)) as JsonObject)
    }
    return merged
  }
  if (isPlainObject(delta) && !isWhole(at)) {
    const keyed = keyedAt(at)
    const prior = isPlainObject(base) ? base : {}
    const stated = keyed ? withoutDefaultGuard(keyed, prior, delta) : delta
    const out =
      keyed && changesKeyedField(keyed, prior, stated)
        ? withoutKeyed(keyed, prior)
        : { ...prior }
    for (const [k, v] of Object.entries(stated)) {
      if (v === null) {
        delete out[k]
      } else if (v !== undefined) {
        // a live snapshot spells an unset member `undefined`, which JSON drops
        out[k] = mergeValue(out[k], v, childAt(at, k))
      }
    }
    return out
  }
  return isPlainObject(delta) ? withoutNulls(delta) : delta
}

// A whole object replaces the base's, so a `null` in it names nothing to
// reset; one written member by member before a schema declared the object
// whole drops it rather than handing the config a null.
function withoutNulls(o: JsonObject) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null))
}

/**
 * Reconstruct the effective config by layering `delta` over the live `base`.
 * A `null` removes the member it names, and one naming something the base no
 * longer has is dropped, so no `null` member reaches the config a track
 * hydrates from.
 */
export function mergeTrackConfig<BASE extends Record<string, unknown>>(
  base: BASE,
  delta: Record<string, unknown>,
  forms?: DisplayForms,
): BASE {
  return mergeValue(base as JsonObject, delta as JsonObject, {
    forms,
    path: [],
  }) as BASE
}

/**
 * A single overridden slot: the dotted `path`, its base `from` and edited `to`,
 * which is `undefined` for a reset.
 */
export interface TrackConfigChange {
  /**
   * Where the setting lives. A producer that wants a friendlier heading sets
   * `label` and leaves this alone.
   */
  path: string[]
  from: Json
  to: Json
  /**
   * What to head the row with, when the path is an address rather than
   * something to read. `SettingsChangesTable` falls back to the joined path,
   * which is what every delta row still wants — a config path IS the readable
   * thing there.
   */
  label?: string
}

// Keys that identify a config node rather than record a user edit: trackId, kept
// by diffTrackConfig so the delta self-identifies, and displayId, which diffValue
// re-stamps on every display it emits, beside its type (DISPLAY_IDENTITY_KEYS). Neither reflects a setting the user
// changed, so listing changes skips them at any depth.
const IDENTITY_KEYS = new Set(['trackId', 'displayId'])

// `type` is identity only on a display-array element, where a display present in
// the delta for its `{type, displayId}` stub alone must emit nothing. Elsewhere
// it is a real edit: swapping `adapter.type` or a renderer type changes what the
// track shows, and skipping it by bare key name at every depth made such an edit
// invisible to `isTrackOverride` (no edited badge, no Reset) and to the desktop
// web export, whose ship gate is this same list — an adapter-type edit produced
// an empty change list and so travelled to the recipient not at all.
const DISPLAY_IDENTITY_KEYS = new Set([...IDENTITY_KEYS, 'type'])

function walkDelta(
  base: Json,
  delta: Json,
  path: string[],
  out: TrackConfigChange[],
  at: At,
  identityKeys: Set<string> = IDENTITY_KEYS,
): void {
  if (isDisplayArray(delta)) {
    const baseDisplays = isDisplayArray(base) ? base : []
    for (const stored of delta) {
      const id = stored.displayId as string
      const baseDisplay = baseDisplayFor(baseDisplays, stored)
      const editedDisplay = inCanonicalSpelling(at, stored, baseDisplay)
      const label = (editedDisplay.type ?? baseDisplay?.type ?? id) as string
      // recurse into every display (missing base ⇒ {}) so only real slot edits
      // surface — a display present only for its {type, displayId} stub yields
      // no changes rather than being dumped whole
      walkDelta(
        baseDisplay ?? {},
        editedDisplay,
        [...path, label],
        out,
        displayAt(at, editedDisplay, baseDisplay),
        DISPLAY_IDENTITY_KEYS,
      )
    }
  } else if (isPlainObject(delta) && isPlainObject(base) && isWhole(at)) {
    // the whole object replaces the base's, so a member it left out is reset
    for (const k of new Set([...Object.keys(base), ...Object.keys(delta)])) {
      if (!deepEqual(base[k], delta[k])) {
        out.push({ path: [...path, k], from: base[k], to: delta[k] })
      }
    }
  } else if (
    isPlainObject(delta) &&
    (isPlainObject(base) ||
      (base === undefined && keyedAt(at)?.unwritten !== undefined))
  ) {
    const prior = isPlainObject(base) ? base : {}
    const keyed = keyedAt(at)
    const stated = keyed ? withoutDefaultGuard(keyed, prior, delta) : delta
    for (const [k, v] of Object.entries(stated)) {
      // the merge skips an undefined member, so it changes nothing
      if (v !== undefined && !identityKeys.has(k)) {
        walkDelta(
          keyed?.keyedBy === k ? keyedFieldInForce(keyed, prior) : prior[k],
          v,
          [...path, k],
          out,
          childAt(at, k),
        )
      }
    }
  } else if (!deepEqual(base, delta)) {
    // equal where a migrated display paired by type, or the base has since
    // taken the value the delta holds: no longer an override
    out.push({ path, from: base, to: delta ?? undefined })
  }
}

/**
 * Flatten a stored track-config `delta` (see {@link diffTrackConfig}) into a
 * list of changed slots paired with their `base` values, so the UI can show a
 * user exactly which settings they've overridden and what the default was.
 * Displays are addressed by type/displayId; identity keys are omitted.
 */
export function flattenTrackConfigDelta(
  base: Record<string, unknown>,
  delta: Record<string, unknown>,
  forms?: DisplayForms,
): TrackConfigChange[] {
  const out: TrackConfigChange[] = []
  walkDelta(base as JsonObject, delta as JsonObject, [], out, {
    forms,
    path: [],
  })
  return out
}
