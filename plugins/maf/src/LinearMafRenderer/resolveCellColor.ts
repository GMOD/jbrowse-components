/**
 * What color a MAF cell is, as a packed ABGR int, for the one walk both
 * backends draw from (`buildMafChannels`).
 */

import {
  DASH,
  LOWER_BIT,
  isGapByte,
  sameBase,
} from '@jbrowse/core/util/alignedBytes'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'

// Only ever used as stand-in reference bytes while filling `packedByRefAln`.
const LOWER_A = 97
const UPPER_A = 65
const UPPER_C = 67
const UPPER_N = 78

export interface MafCellColorConfig {
  /** A/C/G/T/N → hex, derived from `theme.palette.bases`. */
  colorForBase: Record<string, string>
  /**
   * The fill of a base drawn in no color of its own. Fully transparent where
   * a field fills the row elsewhere, so only the bases that paint draw.
   */
  matchColor: string
  /** Color for alignment-gap cells (alnByte === '-' or ' '). */
  gapColor: string
  /** Fallback when the base isn't in `colorForBase`. */
  unknownBaseColor: string
  /** Which bases paint their own color. */
  paints: BasePaints
}

/**
 * Which aligned bases paint their own color over the row's fill: the ones
 * differing from the reference while the mismatches draw, every one under the
 * `base` layer.
 */
export interface BasePaints {
  mismatches: boolean
  everyBase: boolean
}

/**
 * The branch cascade behind the resolver, returning a category rather than a
 * representation. `Base` means "look up the aligned base's own color"; the
 * caller still holds `alnByte`.
 */
const CellCategory = {
  Skip: 0,
  Gap: 1,
  Match: 2,
  Base: 3,
} as const
type CellCategory = (typeof CellCategory)[keyof typeof CellCategory]

function isUnknownBase(byte: number) {
  return (byte & ~LOWER_BIT) === UPPER_N
}

/**
 * Whether an aligned base paints its own color rather than the fill. No base
 * mismatches a reference `N`, as the coverage and identity count none there.
 */
export function paintsOwnColor(
  refByte: number,
  alnByte: number,
  { mismatches, everyBase }: BasePaints,
) {
  return (
    everyBase ||
    (mismatches && !isUnknownBase(refByte) && !sameBase(refByte, alnByte))
  )
}

function classifyCell(
  refByte: number,
  alnByte: number,
  paints: BasePaints,
): CellCategory {
  return refByte === DASH
    ? CellCategory.Skip
    : isGapByte(alnByte)
      ? CellCategory.Gap
      : paintsOwnColor(refByte, alnByte, paints)
        ? CellCategory.Base
        : CellCategory.Match
}

/**
 * Packed-ABGR mirror of `MafCellColorConfig`, built once per
 * `buildMafChannels` call, so the encode hot loop reads packed ints with no
 * Map lookup or string allocation.
 */
export interface MafCellPackedColors {
  /**
   * Indexed by lowercase ASCII byte, pre-filled with the unknown-base color so
   * a miss needs no branch.
   */
  packedByLowerByte: Uint32Array
  match: number
  gap: number
  paints: BasePaints
}

export interface MafCellPackedConfig extends MafCellPackedColors {
  /**
   * `resolvePackedUncached` over its whole input domain, indexed
   * `(refByte << 8) | alnByte`: 65536 entries, one array read per cell in
   * place of the cascade (3.3x on the main-thread encode, 16ns → 6ns a cell).
   * Built by stamping one resolved mismatch row per reference byte (~0.2ms),
   * since running the cascade 65536 times costs more than a narrow viewport
   * saves. A reference-gap row holds a mismatch row, not the cascade's skip:
   * `colForGpos` never yields a reference-gap column.
   */
  packedByRefAln: Uint32Array
}

/** The cascade, run only while filling the table, and the oracle it is swept against. */
export function resolvePackedUncached(
  refByte: number,
  alnByte: number,
  cfg: MafCellPackedColors,
) {
  const category = classifyCell(refByte, alnByte, cfg.paints)
  return category === CellCategory.Gap
    ? cfg.gap
    : category === CellCategory.Match
      ? cfg.match
      : category === CellCategory.Base
        ? cfg.packedByLowerByte[(alnByte | LOWER_BIT) & 0x7f]!
        : 0
}

export function packMafCellColorConfig(
  cfg: MafCellColorConfig,
): MafCellPackedConfig {
  const packedByLowerByte = new Uint32Array(128).fill(
    cssColorToABGR(cfg.unknownBaseColor),
  )
  for (const [base, css] of Object.entries(cfg.colorForBase)) {
    const code = base.charCodeAt(0) | LOWER_BIT
    if (code < 128) {
      packedByLowerByte[code] = cssColorToABGR(css)
    }
  }
  const colors: MafCellPackedColors = {
    packedByLowerByte,
    match: cssColorToABGR(cfg.matchColor),
    gap: cssColorToABGR(cfg.gapColor),
    paints: cfg.paints,
  }
  // Every row of the table is one mismatch row with the two entries that
  // case-fold equal to its reference patched, apart from the two for an `N`,
  // which nothing mismatches.
  const mismatchRow = new Uint32Array(256)
  for (let alnByte = 0; alnByte < 256; alnByte++) {
    const differingRef = (alnByte | LOWER_BIT) === LOWER_A ? UPPER_C : UPPER_A
    mismatchRow[alnByte] = resolvePackedUncached(differingRef, alnByte, colors)
  }
  const unknownRow = mismatchRow.map((_, alnByte) =>
    resolvePackedUncached(UPPER_N, alnByte, colors),
  )
  const packedByRefAln = new Uint32Array(256 * 256)
  for (let refByte = 0; refByte < 256; refByte++) {
    const row = refByte << 8
    packedByRefAln.set(isUnknownBase(refByte) ? unknownRow : mismatchRow, row)
    const lower = refByte | LOWER_BIT
    const upper = refByte & ~LOWER_BIT
    packedByRefAln[row | lower] = resolvePackedUncached(refByte, lower, colors)
    packedByRefAln[row | upper] = resolvePackedUncached(refByte, upper, colors)
  }
  return { ...colors, packedByRefAln }
}

export function resolveCellPacked(
  refByte: number,
  alnByte: number,
  cfg: MafCellPackedConfig,
) {
  return cfg.packedByRefAln[(refByte << 8) | alnByte]!
}
