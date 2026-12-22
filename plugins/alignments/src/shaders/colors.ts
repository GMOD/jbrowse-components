import type { ReadColorCategory } from '../LinearAlignmentsDisplay/colorUtils.ts'

export { cssColorToNormalizedRgb as toRgb } from '@jbrowse/core/util/colorBits'

// RGB color as [r, g, b] where each is 0-1
export type RGBColor = [number, number, number]

// The themed colors the renderer names one by one
export interface PaletteColors {
  colorFwdStrand: RGBColor
  colorRevStrand: RGBColor
  colorPairLR: RGBColor
  colorPairRL: RGBColor
  colorPairRR: RGBColor
  colorPairLL: RGBColor
  colorBaseA: RGBColor
  colorBaseC: RGBColor
  colorBaseG: RGBColor
  colorBaseT: RGBColor
  colorBaseN: RGBColor
  colorInsertion: RGBColor
  colorDeletion: RGBColor
  colorSkip: RGBColor
  colorSoftclip: RGBColor
  colorHardclip: RGBColor
  // Coverage-track variants of the interbase indicator colors (inverted
  // histogram + indicator triangles). Identical to the base colors in light
  // mode; lightened in dark mode so they read against the dark track background
  // instead of washing out the way the saturated on-read colors would.
  colorInsertionIndicator: RGBColor
  colorSoftclipIndicator: RGBColor
  colorHardclipIndicator: RGBColor
  colorCoverage: RGBColor
  colorModificationFwd: RGBColor
  colorModificationRev: RGBColor
  colorMutedSnpBase: RGBColor
  colorLongInsert: RGBColor
  colorShortInsert: RGBColor
  colorSupplementary: RGBColor
  colorSecondary: RGBColor
  // Paired split reads crossing an inversion junction. A dedicated hue (not the
  // RR-pair blue) so the legend swatch is distinguishable from the RR-pair
  // orientation category, which is a different measurement.
  colorSplitInversion: RGBColor
  colorSplitInversionLL: RGBColor
  colorSplitInversionRR: RGBColor
  colorSplitDuplication: RGBColor
  colorSplitInterchrom: RGBColor
  colorUnmappedMate: RGBColor
  colorInterchrom: RGBColor
  // The span where two segments of one molecule both align, in chain
  // (view-as-pairs / linked-supplementary) layout. A color no read category
  // uses: no read color is the honest answer there, which is the whole reason
  // the span is marked. `palette.readOverlap` states why it is a pale yellow.
  colorOverlap: RGBColor
  // The same span when it is only the two mates of a pair overlapping, which a
  // short-fragment library does on nearly every pair: one step from the read
  // fill rather than the far end of the scale (`palette.readMateOverlap`).
  colorMateOverlap: RGBColor
  // The collapsed-group-row overlap tint, which STACKS: several unrelated reads
  // share a row on purpose there and depth is meant to read as weight. So it is
  // the foreground rather than `colorOverlap` (the chain-mode fill, an opaque
  // color between two read fills) — a tint that composes toward the
  // ground it sits on adds nothing, whichever theme is in force.
  colorOverlapTint: RGBColor
  // A split-read connector across a segment the view never fetched, in place
  // of its class color (`palette.readThroughHidden`).
  colorThroughHidden: RGBColor
}

export type PaletteColorKey = keyof PaletteColors

// Color palette for the renderer: the named colors, and what each read
// category paints, resolved once from the color `encoding.color` declares for it or
// its named default (`readCategoryColorsOf`). The GPU's `u.readCategoryColor`,
// the Canvas2D fill, the key and the overlay palettes all index it.
export interface ColorPalette extends PaletteColors {
  readCategoryColors: Record<ReadColorCategory, RGBColor>
}
