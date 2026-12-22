import {
  SAM_FLAG_MATE_UNMAPPED,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECONDARY,
} from '@jbrowse/cigar-utils'
import { abgrToCssRgba, normalizedRgbToCss } from '@jbrowse/core/util/colorBits'

import {
  RC_FWD_STRAND,
  RC_INTERCHROM,
  RC_LONG_INSERT,
  RC_MAPQ,
  RC_MAPQ_UNAVAILABLE,
  RC_MOD_FWD,
  RC_MOD_REV,
  RC_NORMAL_INSERT,
  RC_NO_TAG_VALUE,
  RC_PAIR_LL,
  RC_PAIR_RL,
  RC_PAIR_RR,
  RC_PLAIN,
  RC_REV_STRAND,
  RC_SECONDARY,
  RC_SHORT_INSERT,
  RC_SPLIT_SAME_STRAND,
  RC_SPLIT_DUPLICATION,
  RC_SPLIT_INTERCHROM,
  RC_SPLIT_INVERTED,
  RC_SPLIT_INVERSION_LL,
  RC_SPLIT_INVERSION_RR,
  RC_TAG,
  RC_UNMAPPED_MATE,
} from '../shaders/slang/read.consts.generated.ts'
import { COLOR_FIELD_DEFS } from '../shared/colorFieldDefs.ts'
import { pairCategory } from '../shared/pairCategory.ts'
import {
  CHAIN_SPLIT_DUPLICATION,
  CHAIN_SPLIT_INTERCHROM,
  CHAIN_SPLIT_SAME_STRAND,
  CHAIN_SPLIT_INVERTED,
  CHAIN_SPLIT_INV_LL,
  CHAIN_SPLIT_INV_RR,
  CHAIN_SUPP_NONE,
  chainHasSupp,
  chainSplitKind,
} from '../shared/types.ts'
import { MAPQ_UNAVAILABLE, firstOfPairStrand } from '../shared/util.ts'

import type {
  ColorPalette,
  PaletteColorKey,
  PaletteColors,
  RGBColor,
} from '../shaders/colors.ts'
import type { InsertSizeBand } from '../shared/insertSizeStats.ts'
import type { ColorFieldKind, BodyFill } from '../shared/types.ts'
import type { AlignmentsUnit } from './constants.ts'

export const rgb255 = normalizedRgbToCss

interface ReadColorData {
  readStrands: Int8Array
  readFlags: Uint16Array
  readMapqs: Uint8Array
  readInsertSizes: Float32Array
  readPairOrientations: Uint8Array
  readFillColors: Uint32Array
  readChainHasSupp?: Uint8Array
  readInterchrom: Uint8Array
  insertSizeStats?: InsertSizeBand
}

// The single classification of "what is this read" — one bucket per read that
// fully determines both its rendered color (categoryColor) and its legend
// swatch (CATEGORY_LEGEND in legendUtils). Because the renderer and the legend
// both flow through this, the legend can never list a color the renderer didn't
// paint (or omit one it did): they are correct by construction, not by a
// mirrored test.
export type ReadColorCategory =
  | 'splitInverted'
  | 'splitInversionLL'
  | 'splitInversionRR'
  | 'splitDuplication'
  | 'splitInterchrom'
  | 'splitSameStrand'
  | 'unmappedMate'
  | 'interchrom'
  | 'fwdStrand'
  | 'revStrand'
  | 'pairRL'
  | 'pairRR'
  | 'pairLL'
  | 'longInsert'
  | 'shortInsert'
  | 'normalInsert'
  | 'plain'
  | 'mapq'
  | 'mapqUnavailable'
  | 'tag'
  | 'noTagValue'
  | 'modFwd'
  | 'modRev'
  | 'secondary'

function strandCategory(strand: number): ReadColorCategory {
  return strand < 0 ? 'revStrand' : 'fwdStrand'
}

// Category → the shader's RC_* index. Built from the generated constants, so
// the GPU and this file cannot disagree on what an index means. Exhaustive by
// type: adding a ReadColorCategory member without an index fails to compile.
export const READ_COLOR_CATEGORY: Record<ReadColorCategory, number> = {
  splitInverted: RC_SPLIT_INVERTED,
  splitInversionLL: RC_SPLIT_INVERSION_LL,
  splitInversionRR: RC_SPLIT_INVERSION_RR,
  splitDuplication: RC_SPLIT_DUPLICATION,
  splitInterchrom: RC_SPLIT_INTERCHROM,
  splitSameStrand: RC_SPLIT_SAME_STRAND,
  unmappedMate: RC_UNMAPPED_MATE,
  interchrom: RC_INTERCHROM,
  fwdStrand: RC_FWD_STRAND,
  revStrand: RC_REV_STRAND,
  pairRL: RC_PAIR_RL,
  pairRR: RC_PAIR_RR,
  pairLL: RC_PAIR_LL,
  longInsert: RC_LONG_INSERT,
  shortInsert: RC_SHORT_INSERT,
  normalInsert: RC_NORMAL_INSERT,
  plain: RC_PLAIN,
  mapq: RC_MAPQ,
  mapqUnavailable: RC_MAPQ_UNAVAILABLE,
  tag: RC_TAG,
  noTagValue: RC_NO_TAG_VALUE,
  modFwd: RC_MOD_FWD,
  modRev: RC_MOD_REV,
  secondary: RC_SECONDARY,
}

// Reverse of READ_COLOR_CATEGORY, for consumers holding a baked index (the
// legend's bucket scan, the Canvas2D fill).
export const READ_COLOR_CATEGORY_BY_INDEX = Object.entries(
  READ_COLOR_CATEGORY,
).reduce<ReadColorCategory[]>((acc, [name, idx]) => {
  acc[idx] = name as ReadColorCategory
  return acc
}, [])

// Classify every read once, into the shader's RC_* index space. This is THE
// classification pass: the GPU uploads the result as `inst.colorCategory`, the
// Canvas2D/SVG fallback reads it for its fill, and the legend scans it for the
// buckets to list. Because all three consume one array, a precedence change
// lands everywhere at once — the old arrangement re-derived the same rules in
// read.slang and drifted silently between backends.
export function buildReadColorCategories(
  data: ReadColorData,
  colorKind: ColorFieldKind,
  opts?: ReadColorOpts,
): Uint8Array {
  const n = data.readFlags.length
  const out = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    out[i] = READ_COLOR_CATEGORY[readColorCategory(i, data, colorKind, opts)]
  }
  return out
}

export interface ReadColorOpts {
  unit?: AlignmentsUnit
}

// Classify read `i` under the active color field: the cross-cutting override
// ladder first, then the field's own bucket.
//
// This is the ONLY implementation of that precedence. read.slang consumes the
// baked category (see buildReadColorCategories) and paints it; it no longer
// re-derives these rules, so there is nothing left to keep in sync.
export function readColorCategory(
  i: number,
  data: ReadColorData,
  colorKind: ColorFieldKind,
  opts: ReadColorOpts = {},
): ReadColorCategory {
  const category =
    overrideCategory(i, data, colorKind, opts) ??
    fillCategory(i, data, COLOR_FIELD_DEFS[colorKind].bodyFill)
  return category === 'plain' && (data.readFlags[i]! & SAM_FLAG_SECONDARY) !== 0
    ? 'secondary'
    : category
}

// The levels a mate-aware field paints beyond the pair's own: a mate on
// another chromosome or none at all, and under an orientation field in a chain
// the split levels. `undefined` hands the read on to `fillCategory`. Under
// any other field, and under a constant, a read paints its field's value.
function overrideCategory(
  i: number,
  data: ReadColorData,
  colorKind: ColorFieldKind,
  opts: ReadColorOpts,
): ReadColorCategory | undefined {
  const { mateAware, orientation } = COLOR_FIELD_DEFS[colorKind]
  return mateAware
    ? ((opts.unit === 'chain' && orientation
        ? chainSplitCategory(i, data)
        : undefined) ?? mateCategory(i, data))
    : undefined
}

// tlen=0 would read as a short insert, and across chromosomes neither
// orientation nor insert size means anything
function mateCategory(
  i: number,
  data: ReadColorData,
): ReadColorCategory | undefined {
  return data.readFlags[i]! & SAM_FLAG_MATE_UNMAPPED
    ? 'unmappedMate'
    : data.readInterchrom[i] === 1
      ? 'interchrom'
      : undefined
}

// A paired split mate is classed against its own primary, which
// `attachChainFields` resolved into CHAIN_SPLIT_*; an unpaired split segment
// paints its own mapping strand.
function chainSplitCategory(
  i: number,
  data: ReadColorData,
): ReadColorCategory | undefined {
  const chainSupp = data.readChainHasSupp?.[i] ?? CHAIN_SUPP_NONE
  const splitKind = chainSplitKind(chainSupp)
  return (data.readFlags[i]! & SAM_FLAG_PAIRED) === 0
    ? chainHasSupp(chainSupp)
      ? strandCategory(data.readStrands[i]!)
      : undefined
    : splitKind === CHAIN_SPLIT_INV_LL
      ? 'splitInversionLL'
      : splitKind === CHAIN_SPLIT_INV_RR
        ? 'splitInversionRR'
        : splitKind === CHAIN_SPLIT_DUPLICATION
          ? 'splitDuplication'
          : splitKind === CHAIN_SPLIT_INTERCHROM
            ? 'splitInterchrom'
            : splitKind === CHAIN_SPLIT_INVERTED
              ? 'splitInverted'
              : splitKind === CHAIN_SPLIT_SAME_STRAND
                ? 'splitSameStrand'
                : undefined
}

// The field's own bucket, for a read no override claimed. Takes the body
// fill, the granularity a body has: chromosome painting is the 'tag' fill with
// another value baked in. Exhaustive with no fallback, so a new body fill has
// to say what it paints.
function fillCategory(
  i: number,
  data: ReadColorData,
  bodyFill: BodyFill,
): ReadColorCategory {
  const flags = data.readFlags[i]!
  const strand = data.readStrands[i]!

  switch (bodyFill) {
    case 'normal':
      return 'plain'

    case 'strand':
      return strandCategory(strand)

    // 255 is the SAM spec's "unavailable", not a score of 255 — and it is what
    // `getMappingQuality` returns for a feature carrying no mapping quality at
    // all (PAF/MashMap blocks without one). Split out so it takes the neutral
    // grey rather than the ramp's top.
    case 'mapq':
      return data.readMapqs[i] === MAPQ_UNAVAILABLE ? 'mapqUnavailable' : 'mapq'

    // Fragment strand inferred from the first mate, through the shared rule
    // `firstOfPairStrandKey` (groupFeatures.ts) also calls — so the color a read
    // paints and the section it groups into agree by construction rather than by
    // two copies of the same arithmetic. The shader doesn't derive this at all.
    case 'firstOfPairStrand':
      return strandCategory(firstOfPairStrand(strand, flags))

    // The pair field classifies through the one function the arcs read too.
    case 'insertSizeAndOrientation':
      return pairCategory(
        data.readPairOrientations[i]!,
        data.readInsertSizes[i]!,
        data.insertSizeStats,
      )

    // The read's own strand decides which of the two modification hues it
    // paints; `strand` is already resolved above, so this asks the same field
    // every other branch of this switch does.
    case 'modifications':
      return strand === -1 ? 'modRev' : 'modFwd'

    case 'tag':
      // A read this field resolved no color for — the tag is absent, or under
      // chromosome painting the read has no mate — paints the palette fallback
      // (colorPairLR). Its own bucket, so the legend keys that neutral instead
      // of leaving it as the one painted color with no entry. Guarded on the
      // array being baked at all: until the main thread bakes it, it is empty
      // and every read is on the fallback for a different reason.
      return data.readFillColors.length > 0 && data.readFillColors[i] === 0
        ? 'noTagValue'
        : 'tag'
  }
}

// Whether the painters fill a read of this category with its own baked color
// (`readFillColors`, the mapq ramp or the tag's value) where it has one.
// read.slang's `getReadColor` makes the same choice.
export function paintsReadFillColor(categoryIndex: number) {
  return categoryIndex === RC_MAPQ || categoryIndex === RC_TAG
}

// Each category's palette color as CSS, indexed by category, which is a read's
// fill unless `paintsReadFillColor` picks its baked color. The read painter
// builds the table once per frame.
export function readCategoryCss(palette: ColorPalette) {
  return READ_COLOR_CATEGORY_BY_INDEX.map(cat =>
    rgb255(palette.readCategoryColors[cat]),
  )
}

// The CSS fill of read `i` from its baked category. The read painter inlines
// the same choice over `readCategoryCss`.
export function readColorFromCategoryIndex(
  categoryIndex: number,
  i: number,
  data: ReadColorData,
  palette: ColorPalette,
) {
  const packed = paintsReadFillColor(categoryIndex) ? data.readFillColors[i] : 0
  return packed
    ? abgrToCssRgba(packed)
    : rgb255(
        palette.readCategoryColors[
          READ_COLOR_CATEGORY_BY_INDEX[categoryIndex]!
        ],
      )
}

// Classify-then-paint in one call. Every render path goes through
// `readColorFromCategoryIndex` against the baked array instead, so the only
// caller left is colorUtils.test.ts — kept because it is the seam that checks
// the classifier and the painter agree end to end, which testing the two halves
// separately would not.
export function getReadColor(
  i: number,
  data: ReadColorData,
  colorKind: ColorFieldKind,
  palette: ColorPalette,
  opts?: ReadColorOpts,
) {
  return readColorFromCategoryIndex(
    READ_COLOR_CATEGORY[readColorCategory(i, data, colorKind, opts)],
    i,
    data,
    palette,
  )
}

// The default color of each fixed-swatch category, a palette key. Keys repeat
// where categories share a default; the categories stay distinct, so each one
// takes a declared color on its own. `plain`, `mapq` and `tag` resolve per
// read and have no swatch.
export const swatchPaletteKeys = {
  fwdStrand: 'colorFwdStrand',
  revStrand: 'colorRevStrand',
  modFwd: 'colorModificationFwd',
  modRev: 'colorModificationRev',
  pairRL: 'colorPairRL',
  pairRR: 'colorPairRR',
  pairLL: 'colorPairLL',
  normalInsert: 'colorPairLR',
  longInsert: 'colorLongInsert',
  shortInsert: 'colorShortInsert',
  interchrom: 'colorInterchrom',
  unmappedMate: 'colorUnmappedMate',
  splitInverted: 'colorSplitInversion',
  splitInversionLL: 'colorSplitInversionLL',
  splitInversionRR: 'colorSplitInversionRR',
  splitDuplication: 'colorSplitDuplication',
  splitInterchrom: 'colorSplitInterchrom',
  splitSameStrand: 'colorSupplementary',
  noTagValue: 'colorPairLR',
  mapqUnavailable: 'colorPairLR',
  secondary: 'colorSecondary',
} satisfies Partial<Record<ReadColorCategory, PaletteColorKey>>

export type SwatchCategory = keyof typeof swatchPaletteKeys

// Every category's default, the ones with no swatch included, which take the
// neutral fill where no per-read color reaches them.
export const readCategoryPaletteKeys = {
  ...swatchPaletteKeys,
  plain: 'colorPairLR',
  mapq: 'colorPairLR',
  tag: 'colorPairLR',
} satisfies Record<ReadColorCategory, PaletteColorKey>

// What each category paints: the color `declared` for it, else its default
// among `colors`.
export function readCategoryColorsOf(
  colors: PaletteColors,
  declared: Partial<Record<ReadColorCategory, RGBColor>> = {},
): Record<ReadColorCategory, RGBColor> {
  return Object.fromEntries(
    Object.entries(readCategoryPaletteKeys).map(([category, key]) => [
      category,
      declared[category as ReadColorCategory] ?? colors[key],
    ]),
  ) as Record<ReadColorCategory, RGBColor>
}

export function categorySwatchColor(
  category: SwatchCategory,
  palette: ColorPalette,
) {
  return rgb255(palette.readCategoryColors[category])
}

export { normalizedRgbToCssRgba as rgba255 } from '@jbrowse/core/util/colorBits'

// `rgba255`'s output up to the alpha, for a painter that resolves an alpha per
// instance: rejoined as `prefix + alpha + ')'` it is that string byte for byte,
// and it converts one number per instance where `rgba255` converts four. Worth
// 42 ms of a 100K-instance gap layer, which is most of what the layer costs.
// `colorUtils.test.ts` pins the two spellings together.
export function rgbaPrefix255(c: readonly [number, number, number]) {
  return `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},`
}
