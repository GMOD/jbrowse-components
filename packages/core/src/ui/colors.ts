import * as convert from '../util/color-bits/convert.ts'
import { NO_CATEGORY_COLOR, relight } from '../util/color/index.ts'
import { cssColorToNormalizedRgb } from '../util/colorBits.ts'
import { CATEGORICAL_SCHEMES } from '../util/colorScale.ts'
import { isCssColor } from '../util/cssColorParse.ts'
import { valueText } from '../util/groupKeys.ts'
import { hashCode } from '../util/hashCode.ts'

import type { CategoricalSchemeName } from '../util/colorScale.ts'

const category10 = [
  '#1f77b4',
  '#ff7f0e',
  '#2ca02c',
  '#d62728',
  '#9467bd',
  '#8c564b',
  '#e377c2',
  '#7f7f7f',
  '#bcbd22',
  '#17becf',
]
const dark2 = [
  '#1b9e77',
  '#d95f02',
  '#7570b3',
  '#e7298a',
  '#66a61e',
  '#e6ab02',
  '#a6761d',
  '#666666',
]
const set1 = [
  '#377eb8',
  '#e41a1c',
  '#4daf4a',
  '#984ea3',
  '#ff7f00',
  '#ffff33',
  '#a65628',
  '#f781bf',
  '#999999',
]
const set2 = [
  '#66c2a5',
  '#fc8d62',
  '#8da0cb',
  '#e78ac3',
  '#a6d854',
  '#ffd92f',
  '#e5c494',
  '#b3b3b3',
]
const tableau10 = [
  '#4e79a7',
  '#f28e2c',
  '#e15759',
  '#76b7b2',
  '#59a14f',
  '#edc949',
  '#af7aa1',
  '#ff9da7',
  '#9c755f',
  '#bab0ab',
]

const ggplot2Colors6 = [
  '#F8766D',
  '#B79F00',
  '#00BA38',
  '#00BFC4',
  '#619CFF',
  '#F564E3',
]

const ggplot2Colors5 = ['#F8766D', '#A3A500', '#00BF7D', '#00B0F6', '#E76BF3']
const ggplot2Colors4 = ['#F8766D', '#7CAE00', '#00BFC4', '#C77CFF']
const ggplot2Colors3 = ['#F8766D', '#00BA38', '#619CFF']

// A neutral has no place in a categorical palette that paints FILLS. Grey reads
// as "uncolored / no value" — it is what `randomColor` hands a value-less
// feature, what a synteny ribbon defaults to, what alignments paint a read with
// no tag — so a category landing on one says the opposite of what the palette
// is for. `refNameColorHexes` below drops category10's grey for this reason and
// has since it was written; this is the same rule applied to every scheme at
// once.
const NEUTRALS = new Set([
  '#bab0ab',
  '#999999',
  '#666666',
  '#b3b3b3',
  '#7f7f7f',
])

// set1's and set2's yellows sit within 1.4:1 of a white background, so a point
// or a thin line in one all but vanishes. Darkened until they read, each lands
// on a yellow the palette already holds (tableau10's, dark2's, category10's
// olive), so they go rather than change.
const NEAR_WHITES = new Set(['#ffff33', '#ffd92f'])

export const paletteColors = {
  category10,
  dark2,
  ggplot2Colors3,
  ggplot2Colors4,
  ggplot2Colors5,
  ggplot2Colors6,
  set1,
  set2,
  tableau10,
}

/**
 * The wide qualitative palette: every scheme above, in order, deduped and with
 * the neutrals and near-whites dropped. 38 entries.
 *
 * A feature's categorical color deals from it; a row's deals from
 * `rowPaletteColorAt`, which re-lights tableau10 rather than reaching for
 * another scheme's hues.
 *
 * `tableau10` leads because its hues are the most evenly separated, so a track
 * with a handful of rows spends only that. The tail is what makes the 26
 * 1000-Genomes population codes, or a repeat painting's classes, all get a
 * curated color instead of falling out to `randomColor`.
 *
 * Past the end is the caller's problem, and the two callers answer differently
 * on purpose: an attribute palette-by hashes the VALUE (stable across
 * re-palettes), while a by-position painter has no value to hash and wraps.
 *
 * **It holds 54 pairs within `DEAL_COLOR_DIFFERENCE`**, nine of its entries
 * greens or teals. A dealt scale (`categoricalScale`'s `held`) steps over a
 * twin of a color dealt in the same batch, so about 15 values on screen
 * together take colors that read apart, and past that each takes the entry
 * farthest from the rest.
 *
 * The near-twins bite a `domain` instead, which spends the list in order: 30
 * listed values take 30 colors and 7 of those pairs read alike. Ordering the
 * distinct 30 first and the twins behind them fixes that outright (0 pairs at
 * 30 listed values, 11 at 38 where the twins are reached anyway) and costs no
 * colors — but it moves every hashed color in marks, GWAS, canvas, multi-row
 * and the arrangement dialog, so it is a pass with a figure refresh in it.
 */
export const categoricalPalette = [
  ...new Set(
    [...tableau10, ...set1, ...dark2, ...set2, ...category10].filter(
      hex =>
        !NEUTRALS.has(hex.toLowerCase()) && !NEAR_WHITES.has(hex.toLowerCase()),
    ),
  ),
]

/**
 * The palette color a categorical value paints, derived from the value rather
 * than from the order it was met: values stream in as regions load, and a
 * discovery-order slot would let one region paint `chr2` blue and the next
 * paint it pink. A non-negative integer takes the slot it names, anchored at
 * 1, so `1`, `2`, `3` walk the palette in order and stay distinct; anything
 * else hashes in, stable for the same reason at the cost of an occasional
 * collision. `categoricalScale` is the same rule with a domain.
 */
export function categoricalValueColor(value: string): string
export function categoricalValueColor<T>(
  value: string,
  palette: readonly T[],
): T
export function categoricalValueColor(
  value: string,
  palette: readonly unknown[] = categoricalPalette,
) {
  return palette[valueSlot(value, palette.length)]!
}

function valueSlot(value: string, n: number) {
  const num = Number(value)
  return value !== '' && Number.isInteger(num) && num >= 0
    ? (num + n - 1) % n
    : hashString(value) % n
}

function entryKey(entry: unknown) {
  return typeof entry === 'string' ? entry.toLowerCase() : entry
}

// The first slot derived from the value that `taken` does not hold, trying
// rehashes before walking, so the values landing on a taken slot spread over
// the free ones instead of piling onto the next.
function freeSlot(value: string, size: number, taken: ReadonlySet<number>) {
  let slot = valueSlot(value, size)
  for (let salt = 1; taken.has(slot) && salt <= size; salt++) {
    slot = hashString(`${salt}:${value}`) % size
  }
  for (let step = 0; taken.has(slot) && step < size; step++) {
    slot = (slot + 1) % size
  }
  return slot
}

/**
 * The slots a categorical scale has dealt the values it met that its `domain`
 * does not list, each recorded on first sight and never dealt again. The
 * caller owns it and hands the same one to every scale that should agree, which
 * agree only over the same entries; a slot past a shorter list's end wraps.
 */
export type HeldSlots = Map<string, number>

/** A categorical scale: a value's entry, dealt alone or within a batch */
export interface CategoricalScaleFn<T> {
  (value: string): T
  /**
   * `value`'s entry, dealt with `batch`; `heldFirst` avoids every held slot
   * until those cover the list, and then takes the least used entry the batch
   * does not hold
   */
  among: (value: string, batch: ReadonlySet<string>, heldFirst?: boolean) => T
}

/**
 * The categorical rule every scaled channel resolves through. The values
 * `domain` lists take `range` in order, continuing into the `fallback`
 * entries `range` lacks past its end. Any other value takes the slot derived
 * from itself (`categoricalValueColor`'s, with no `domain`) unless a listed
 * value holds it or one `isNear` calls the same, and then another slot derived
 * from itself.
 *
 * With `held`, a value is dealt once, on first sight: its slot avoids the
 * slots `held` records and their near twins, so values met together never
 * share an entry while the list has room, and the slot is recorded so the
 * value keeps it as others arrive. Dealt within a batch (`among`), it avoids
 * only the batch's slots, so a session's earlier values do not use up the
 * palette for the ones on screen; dealt alone, it avoids every held slot. With
 * no free slot, it takes the entry `distance` puts farthest from the slots it
 * avoids, or without `distance` its own. A value nothing else collides with
 * keeps the entry it takes without `held`, except in a `heldFirst` batch once
 * the held slots cover the list: that one takes the entry fewest values hold. With no `domain`, the deal spends
 * `range` before spilling into the `fallback` entries it lacks.
 */
export function categoricalScale<T>(
  domain: readonly (string | number)[] | undefined,
  range: readonly T[],
  {
    fallback = [],
    isNear,
    distance,
    held,
  }: {
    fallback?: readonly T[]
    isNear?: (a: T, b: T) => boolean
    distance?: (a: T, b: T) => number
    held?: HeldSlots
  } = {},
): CategoricalScaleFn<T> {
  const base = range.length ? range : fallback
  const listed = [...new Set((domain ?? []).map(String))].filter(v => v !== '')
  if (listed.length === 0 && !held) {
    const hashed = (value: string) => base[valueSlot(value, base.length)]!
    return Object.assign(hashed, { among: hashed })
  }
  const seen = new Set(base.map(entryKey))
  const entries = [
    ...base,
    ...fallback.filter(entry => {
      const key = entryKey(entry)
      return seen.has(key) ? false : (seen.add(key), true)
    }),
  ]
  const size = entries.length
  const twins: (readonly number[])[] = []
  const twinsOf = (slot: number) =>
    (twins[slot] ??= entries.flatMap((entry, i) =>
      i === slot || isNear?.(entries[slot]!, entry) ? [i] : [],
    ))
  const rank = new Map(listed.map((value, i) => [value, i]))
  const listedSlots = listed.map((_, i) => i % size)
  const listedTaken = new Set(listedSlots.flatMap(twinsOf))
  const tiers =
    listed.length > 0
      ? [[0, size] as const]
      : [[0, base.length] as const, [base.length, size] as const]
  // the entry least like any of `avoid`, first in slot order on a tie, out of
  // those `uses` counts fewest of
  const farthest = (avoid: ReadonlySet<number>, uses?: readonly number[]) => {
    let best = -1
    let bestGap = -1
    const fewest = uses
      ? Math.min(...uses.filter((_, slot) => !avoid.has(slot)))
      : 0
    for (let slot = 0; slot < size; slot++) {
      if (!avoid.has(slot) && (uses?.[slot] ?? 0) === fewest) {
        let gap = Infinity
        for (const s of avoid) {
          gap = Math.min(gap, distance!(entries[slot]!, entries[s]!))
        }
        if (gap > bestGap) {
          best = slot
          bestGap = gap
        }
      }
    }
    return best
  }
  const deal = (
    value: string,
    taken: ReadonlySet<number>,
    avoid: ReadonlySet<number> = new Set(),
  ) => {
    for (const [from, to] of tiers) {
      const inTier =
        from === 0 && to === size
          ? taken
          : new Set(
              [...taken].filter(s => s >= from && s < to).map(s => s - from),
            )
      if (inTier.size < to - from) {
        return from + freeSlot(value, to - from, inTier)
      }
    }
    const far = distance && avoid.size > 0 ? farthest(avoid) : -1
    return far >= 0 ? far : valueSlot(value, tiers[0]![1])
  }
  // the slots a deal avoids, per batch or for `held` as a whole, grown as
  // values are dealt so n new values read the batch once rather than n times;
  // a deal elsewhere into a shared `held` changes its size and starts afresh
  const avoiding = new WeakMap<
    ReadonlySet<string> | HeldSlots,
    { heldSize: number; slots: Set<number> }
  >()
  const avoidedBy = (held: HeldSlots, among?: ReadonlySet<string>) => {
    const cached = avoiding.get(among ?? held)
    if (cached?.heldSize === held.size) {
      return cached.slots
    }
    const slots = new Set(listedSlots)
    if (among) {
      for (const value of among) {
        const s = held.get(value)
        if (s !== undefined) {
          slots.add(s % size)
        }
      }
    } else {
      for (const s of held.values()) {
        slots.add(s % size)
      }
    }
    return slots
  }
  let spent = false
  // how many held values each entry paints, recounted where another scale has
  // dealt into a shared `held`
  let uses: number[] = []
  let usesSize = -1
  const usesOf = (held: HeldSlots) => {
    if (usesSize !== held.size) {
      uses = Array.from({ length: size }, () => 0)
      for (const s of held.values()) {
        uses[s % size]!++
      }
      usesSize = held.size
    }
    return uses
  }
  const pick = (
    value: string,
    batch?: ReadonlySet<string>,
    heldFirst = false,
  ) => {
    const i = rank.get(value)
    if (i !== undefined) {
      return entries[i % size]!
    }
    if (!held) {
      return entries[deal(value, listedTaken)]!
    }
    let slot = held.get(value)
    if (slot === undefined) {
      // `held` only grows, so once its slots cover the list they always do
      spent ||= heldFirst && avoidedBy(held).size >= size
      const among = heldFirst && !spent ? undefined : batch
      const avoid = avoidedBy(held, among)
      const taken = new Set(listedTaken)
      for (const s of avoid) {
        for (const twin of twinsOf(s)) {
          taken.add(twin)
        }
      }
      const leastUsed =
        heldFirst && spent && distance && avoid.size < size
          ? usesOf(held)
          : undefined
      slot = leastUsed ? farthest(avoid, leastUsed) : deal(value, taken, avoid)
      held.set(value, slot)
      if (leastUsed) {
        leastUsed[slot]!++
        usesSize = held.size
      }
      if (!among || among.has(value)) {
        avoid.add(slot)
      }
      avoiding.set(among ?? held, { heldSize: held.size, slots: avoid })
    }
    return entries[slot % size]!
  }
  return Object.assign((value: string) => pick(value), { among: pick })
}

const oklabByColor = new Map<string, [number, number, number]>()

function oklabOf(color: string) {
  let lab = oklabByColor.get(color)
  if (lab === undefined) {
    lab = convert.xyzd65ToOklab(
      ...convert.xyzd50ToD65(
        ...convert.srgbToXyzd50(...cssColorToNormalizedRgb(color)),
      ),
    )
    oklabByColor.set(color, lab)
  }
  return lab
}

const labByColor = new Map<string, [number, number, number]>()

function labOf(color: string) {
  let lab = labByColor.get(color)
  if (lab === undefined) {
    lab = convert.xyzd50ToLab(
      ...convert.srgbToXyzd50(...cssColorToNormalizedRgb(color)),
    )
    labByColor.set(color, lab)
  }
  return lab
}

const RAD = Math.PI / 180

function hueDegrees(b: number, a: number) {
  if (a === 0 && b === 0) {
    return 0
  }
  const h = Math.atan2(b, a) / RAD
  return h >= 0 ? h : h + 360
}

/**
 * #api
 * The CIEDE2000 difference between two CSS colors, in CIELAB as CSS `lab()`
 * reads it. About 2 is a just noticeable difference between large patches side
 * by side; small marks matched to a key's swatches need far more.
 */
export function colorDifference(a: string, b: string) {
  return ciede2000(labOf(a), labOf(b))
}

/** CIEDE2000 (Sharma, Wu and Dalal 2005) between two CIELAB colors */
export function ciede2000(
  [L1, a1, b1]: readonly [number, number, number],
  [L2, a2, b2]: readonly [number, number, number],
) {
  const cBar = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2
  const g = 0.5 * (1 - Math.sqrt(cBar ** 7 / (cBar ** 7 + 25 ** 7)))
  const a1p = (1 + g) * a1
  const a2p = (1 + g) * a2
  const c1p = Math.hypot(a1p, b1)
  const c2p = Math.hypot(a2p, b2)
  const h1p = hueDegrees(b1, a1p)
  const h2p = hueDegrees(b2, a2p)
  const chroma = c1p * c2p
  let dh = 0
  if (chroma !== 0) {
    dh = h2p - h1p
    if (dh > 180) {
      dh -= 360
    } else if (dh < -180) {
      dh += 360
    }
  }
  const dL = L2 - L1
  const dC = c2p - c1p
  const dH = 2 * Math.sqrt(chroma) * Math.sin((dh / 2) * RAD)
  const lBar = (L1 + L2) / 2
  const cBarP = (c1p + c2p) / 2
  const hBar =
    chroma === 0
      ? h1p + h2p
      : Math.abs(h1p - h2p) <= 180
        ? (h1p + h2p) / 2
        : h1p + h2p < 360
          ? (h1p + h2p + 360) / 2
          : (h1p + h2p - 360) / 2
  const t =
    1 -
    0.17 * Math.cos((hBar - 30) * RAD) +
    0.24 * Math.cos(2 * hBar * RAD) +
    0.32 * Math.cos((3 * hBar + 6) * RAD) -
    0.2 * Math.cos((4 * hBar - 63) * RAD)
  const theta = 30 * Math.exp(-(((hBar - 275) / 25) ** 2))
  const rC = 2 * Math.sqrt(cBarP ** 7 / (cBarP ** 7 + 25 ** 7))
  const sL = 1 + (0.015 * (lBar - 50) ** 2) / Math.sqrt(20 + (lBar - 50) ** 2)
  const sC = 1 + 0.045 * cBarP
  const sH = 1 + 0.015 * cBarP * t
  const rT = -Math.sin(2 * theta * RAD) * rC
  return Math.sqrt(
    (dL / sL) ** 2 +
      (dC / sC) ** 2 +
      (dH / sH) ** 2 +
      rT * (dC / sC) * (dH / sH),
  )
}

/**
 * The CIEDE2000 difference under which a categorical deal treats two colors
 * as one: every curated qualitative palette the deal draws on (tableau10,
 * category10 and set1 without their greys) keeps its own pairs above it,
 * while dark2's and category10's greens sit 7.8 apart.
 */
export const DEAL_COLOR_DIFFERENCE = 15

const dealNearByPair = new Map<string, boolean>()

function dealNear(a: string, b: string) {
  const key = `${a}\u001F${b}`
  let near = dealNearByPair.get(key)
  if (near === undefined) {
    near = colorDifference(a, b) < DEAL_COLOR_DIFFERENCE
    dealNearByPair.set(key, near)
  }
  return near
}

/**
 * Whether two CSS colors read as one: under 0.05 apart in OKLab, where the
 * wide palette's tableau and category10 oranges sit 0.003 apart.
 */
export function similarColors(a: string, b: string) {
  const [l1, a1, b1] = oklabOf(a)
  const [l2, a2, b2] = oklabOf(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2) < 0.05
}

/**
 * `categoricalScale` for a color channel: `palette` (the wide palette when
 * empty) spent in `domain` order and continued into the wide palette, and an
 * unlisted value never on a listed value's color or one within
 * `DEAL_COLOR_DIFFERENCE` of it, nor, with `held`, on the color of a value
 * dealt with it. Under a categorical `scheme` the palette is the scheme's
 * colors where empty, and continues into the scheme's re-lit laps rather than
 * the wide palette, so no value leaves the scheme; two of the scheme's own
 * colors are never near twins, since the reader chose them, so as many
 * values as it has colors take every one.
 */
export function categoricalColorScale(
  domain: readonly (string | number)[] | undefined,
  palette: readonly string[] = [],
  held?: HeldSlots,
  scheme?: CategoricalSchemeName,
) {
  const own = scheme && new Set(schemePalettes[scheme])
  return categoricalScale(
    domain,
    scheme && palette.length === 0 ? schemePalettes[scheme] : palette,
    {
      fallback: scheme ? schemeLapColors(scheme) : categoricalPalette,
      isNear: own
        ? (a, b) => !(own.has(a) && own.has(b)) && dealNear(a, b)
        : dealNear,
      distance: colorDifference,
      held,
    },
  )
}

const MAX_CACHED_SCALES = 16
const scaleCache = new Map<string, (value: string) => string>()

function cachedColorScale(
  domain: readonly string[],
  palette: readonly string[],
) {
  const key = `${domain.join('\u001F')}\u001E${palette.join('\u001F')}`
  let scale = scaleCache.get(key)
  if (scale === undefined) {
    if (scaleCache.size >= MAX_CACHED_SCALES) {
      scaleCache.delete(scaleCache.keys().next().value!)
    }
    scale = categoricalColorScale(domain, palette)
    scaleCache.set(key, scale)
  }
  return scale
}

/**
 * The color one value of a categorical color channel paints, by
 * `categoricalColorScale`. A value-less feature is neutral grey, and an array
 * value joins the way a group key does.
 */
export function categoricalColor(
  value: unknown,
  domain: readonly string[] = [],
  palette: readonly string[] = [],
) {
  const label = valueText(value)
  if (label === '') {
    return NO_CATEGORY_COLOR
  }
  return domain.length === 0 && palette.length === 0
    ? categoricalValueColor(label)
    : cachedColorScale(domain, palette)(label)
}

/**
 * Deterministic non-negative 32-bit hash of a string.
 */
export function hashString(str: string) {
  return Math.abs(hashCode(str))
}

/**
 * Stable category10 color for a sequence name, via `hashString`.
 *
 * Kept as a published export; in-tree, prefer {@link refNameColor}, which hands
 * the palette out by position where the caller knows the assembly's chromosome
 * order and only hashes where it does not.
 */
export function getQueryColor(queryName: string) {
  return category10[hashString(queryName) % category10.length]!
}

// The by-refName painting palette: category10 with its grey dropped, since a
// grey chromosome reads as "uncolored/broken" (see NEUTRALS).
//
// category10 rather than the wide `categoricalPalette` — a karyotype wants nine
// hues it can re-light into tones a reader can compare, not forty unrelated
// ones, and `PALETTE_LAP_TONES` below is what that costs.
const refNameColorHexes = category10.filter(hex => !NEUTRALS.has(hex))

// Nine do not cover a karyotype, so each LAP around the list re-lights the same
// hues: chromosome 10 is a deep version of chromosome 1's blue, chromosome 19 a
// pale one. Three laps is 27 colors, past every karyotype these figures anchor
// on (human 24, rice 12, bread wheat 21), and a fourth lap starts the tones
// again rather than fading to nothing — a repeat 27 positions away is one no
// reader is comparing.
//
// THE COLORS ARE THE PALETTE'S, not a ramp's. This spent a round as the next hue
// on the golden angle at a fixed HSL 70%/50%, which is collision-free for any
// karyotype and was rejected on sight by figure review ("the previous palette is
// better"): an even hue circle at one saturation is a rainbow, and a five-genome
// synteny figure drawn in one is a hundred thousand ribbons of pure red, green,
// blue and magenta. category10's nine are uneven on purpose — that is what makes
// them read as a set.
//
// It is not the weaker option for distinguishability either, which is what the
// ramp was reached for. Closest pair in OKLab over 24 positions: 0.077 for these
// laps, 0.019 for the golden angle at HSL 70%/50% — an even hue circle is even
// in HSL's hue, and HSL's hue is not perceptually even.
const PALETTE_LAP_TONES = [
  // lap 0 is the palette color itself, untouched
  undefined,
  // deep before pale, because these are drawn at a low alpha over white (the
  // OrthoFinder figures run at 0.06) and a pale color at 0.06 is a color a
  // reader cannot see. Chroma held, and the gamut takes what it must down here.
  { lightnessShift: -0.17, chromaScale: 1 },
  // pale. Chroma comes down with lightness: held at full, the light lap's reds
  // and pinks all pin against the top of the sRGB gamut and converge there.
  { lightnessShift: 0.18, chromaScale: 0.8 },
]

// The color at `position` in `hexes`, each lap past the end re-lit, the pale
// lap no lighter than `maxLightness`.
function lapColorAt(
  hexes: readonly string[],
  position: number,
  maxLightness?: number,
) {
  const hex = hexes[position % hexes.length]!
  const lap =
    PALETTE_LAP_TONES[
      Math.floor(position / hexes.length) % PALETTE_LAP_TONES.length
    ]
  return lap
    ? relight(hex, lap.lightnessShift, lap.chromaScale, maxLightness)
    : hex
}

/** The palette color for a chromosome at `position` in its assembly. */
export function refNamePaletteColorAt(position: number) {
  return lapColorAt(refNameColorHexes, position)
}

const rowColorHexes = tableau10.filter(hex => !NEUTRALS.has(hex))

// A row's color is a bar or column on the paper background and a row's line
// or fill, where a pale lap of a light hue is white: tableau10's yellow re-lit
// uncapped is `#fffffe`. A row palette's pale lap stops at this OKLCH
// lightness.
const ROW_MAX_LIGHTNESS = 0.85

/**
 * The color the row palette deals the row or value at `position`: tableau10
 * less its grey, then re-lit laps of it, as a karyotype's are, the pale lap
 * stopping short of white.
 */
export function rowPaletteColorAt(position: number) {
  return lapColorAt(rowColorHexes, position, ROW_MAX_LIGHTNESS)
}

/**
 * The color a refName paints, BY POSITION IN THE ASSEMBLY where the caller
 * knows its chromosome order.
 *
 * Handing the palette out rather than hashing into it is what stops a genome
 * painting two of its own chromosomes the same color: nine slots means ten or
 * more chromosomes re-use one, and by the birthday bound long before that. On
 * hg38 the hash puts chr1, chr12, chr21 and chrY on one color.
 *
 * `position` is undefined for the case the order genuinely is not available —
 * an assembly still loading, or a refName the assembly does not list (a
 * scaffold under an alias). There a stable arbitrary color beats no color, so
 * it falls back to the hash.
 */
export function refNameColor(name: string, position: number | undefined) {
  return position === undefined
    ? refNameColorHexes[hashString(name) % refNameColorHexes.length]!
    : refNamePaletteColorAt(position)
}

// The four below are as their sources publish them less the black or grey,
// which reads as "no value" on a fill (see NEUTRALS).

// Okabe & Ito, "Color Universal Design" (2008), jfly.uni-koeln.de/color
const okabeIto = [
  '#e69f00',
  '#56b4e9',
  '#009e73',
  '#f0e442',
  '#0072b2',
  '#d55e00',
  '#cc79a7',
]
// Paul Tol, "Color Schemes", SRON/EPS/TN/09-002 (2021), the bright scheme
const tolBright = [
  '#4477aa',
  '#ee6677',
  '#228833',
  '#ccbb44',
  '#66ccee',
  '#aa3377',
]
// Paul Tol, "Color Schemes", SRON/EPS/TN/09-002 (2021), the muted scheme
const tolMuted = [
  '#cc6677',
  '#332288',
  '#ddcc77',
  '#117733',
  '#88ccee',
  '#882255',
  '#44aa99',
  '#999933',
  '#aa4499',
]
// None is tableau10, which the row color deals from, so a column beside the
// row color shares no color with it.
const annotationPalettes = [tolMuted, set2, okabeIto, set1, tolBright].map(
  hexes => hexes.filter(hex => !NEUTRALS.has(hex) && !NEAR_WHITES.has(hex)),
)

/**
 * The color the `rows.annotations` entry at `column` deals its value at
 * `position`: a palette of its own by its place in the list, wrapping past
 * the last palette, then re-lit laps of it as the row palette's are.
 */
export function annotationPaletteColorAt(column: number, position: number) {
  return lapColorAt(
    annotationPalettes[column % annotationPalettes.length]!,
    position,
    ROW_MAX_LIGHTNESS,
  )
}

// ColorBrewer Set1 (Cynthia Brewer, colorbrewer2.org) in its published order,
// as Vega's `set1` and d3-scale-chromatic's schemeSet1 list it; `set1` above
// leads with the blue
const set1Published = [
  '#e41a1c',
  '#377eb8',
  '#4daf4a',
  '#984ea3',
  '#ff7f00',
  '#ffff33',
  '#a65628',
  '#f781bf',
  '#999999',
]

// Vega's tableau10 and tableau20 as vega-scale publishes them
// (packages/vega-scale/src/palettes.js), greys included; `tableau10` above
// is Tableau's own hexes, which the row palette deals
const hexList = (packed: string) =>
  Array.from(
    { length: packed.length / 6 },
    (_, i) => `#${packed.slice(i * 6, i * 6 + 6)}`,
  )
const vegaTableau10 = hexList(
  '4c78a8f58518e4575672b7b254a24beeca3bb279a2ff9da69d755dbab0ac',
)
const vegaTableau20 = hexList(
  '4c78a89ecae9f58518ffbf7954a24b88d27ab79a20f2cf5b43989483bcb6e45756ff9d9879706ebab0acd67195fcbfd2b279a2d6a5c99e765fd8b5a5',
)

const schemePalettes: Readonly<
  Record<CategoricalSchemeName, readonly string[]>
> = {
  tableau10: vegaTableau10,
  tableau20: vegaTableau20,
  category10,
  set1: set1Published,
  set2,
  dark2,
  okabeito: okabeIto,
  tolbright: tolBright,
  tolmuted: tolMuted,
}

const schemeLaps = new Map<CategoricalSchemeName, readonly string[]>()

// The scheme's colors, then each re-lit lap of them as the row palette's
// are: what an ordinal scale under the scheme continues into past them
function schemeLapColors(scheme: CategoricalSchemeName) {
  let laps = schemeLaps.get(scheme)
  if (!laps) {
    const hexes = schemePalettes[scheme]
    laps = Array.from(
      { length: hexes.length * PALETTE_LAP_TONES.length },
      (_, i) => lapColorAt(hexes, i, ROW_MAX_LIGHTNESS),
    )
    schemeLaps.set(scheme, laps)
  }
  return laps
}

/**
 * The palettes a capture run can deal the rows from by name
 * (`paletteFromSpec`): each categorical scheme, and the spellings this hook
 * took before them.
 */
const namedPalettes: Readonly<Record<string, () => readonly string[]>> = {
  ...Object.fromEntries(
    CATEGORICAL_SCHEMES.map(name => [name, () => schemePalettes[name]]),
  ),
  categoricalPalette: () => categoricalPalette,
  schemeSet2: () => set2,
  okabeIto: () => okabeIto,
  tolBright: () => tolBright,
  tolMuted: () => tolMuted,
  // every lap `refNamePaletteColorAt` re-lights category10 through
  relit: () =>
    Array.from(
      { length: refNameColorHexes.length * PALETTE_LAP_TONES.length },
      (_, i) => refNamePaletteColorAt(i),
    ),
}

/**
 * A palette named in `namedPalettes`, or a comma-separated list of CSS
 * colors; undefined, with a warning, for anything else.
 */
export function paletteFromSpec(spec: unknown): readonly string[] | undefined {
  if (typeof spec !== 'string' || spec === '') {
    return undefined
  }
  if (Object.hasOwn(namedPalettes, spec)) {
    return namedPalettes[spec]!()
  }
  const colors = spec.split(/,(?![^(]*\))/).map(c => c.trim())
  if (colors.every(isCssColor)) {
    return colors
  }
  console.warn(
    `palette "${spec}" is neither one of ${Object.keys(namedPalettes).join(', ')} nor a comma-separated list of CSS colors`,
  )
  return undefined
}

export { category10, set1 }
