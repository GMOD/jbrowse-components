import { indicatorColor } from '@jbrowse/alignments-core'
import {
  colorFwdStrand,
  colorInterchrom,
  colorInterchromDark,
  colorLongInsert,
  colorRevStrand,
  colorShortInsert,
  colorSplitReadDuplication,
  colorSplitReadInterchrom,
  colorSplitReadInversion,
  colorSplitReadInversionLL,
  colorSplitReadInversionRR,
  colorSupplementary,
} from '@jbrowse/core/ui/palette'

import { toRgb } from '../../shaders/colors.ts'
import { readCategoryColorsOf } from '../colorUtils.ts'

import type {
  ColorPalette,
  PaletteColors,
  RGBColor,
} from '../../shaders/colors.ts'
import type { CigarCoords } from '../../shared/hitTestTypes.ts'
import type { ReadColorCategory } from '../colorUtils.ts'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

// `bpToPx` matches a region on refName AND coordinate containment, so disjoint
// windows on one chromosome (collapsed introns, two loci on one chrom) already
// disambiguate themselves. OVERLAPPING ones do not: two displayed regions whose
// coordinate ranges intersect — a foldback laid out in derivative order, where
// the same arm appears twice — both contain the endpoint, and the first always
// wins. The connector for the second copy then lands back on the first, drawing
// a zero-length arc where the interesting junction was.
//
// So `displayedRegionIndex` is a preference, not a constraint: pinning it picks
// the right copy when several match, and falling back to the plain lookup keeps
// an endpoint that spills past its own region's edge (reads are fetched by
// overlap, so a read's far end can sit outside the region that returned it)
// resolving exactly as it does today.
export function makeBpToScreenX(view: LinearGenomeViewModel) {
  const { offsetPx } = view
  return (refName: string, bp: number, displayedRegionIndex?: number) => {
    const r =
      (displayedRegionIndex === undefined
        ? undefined
        : view.bpToPx({ refName, coord: bp, displayedRegionIndex })) ??
      view.bpToPx({ refName, coord: bp })
    return r === undefined ? undefined : r.offsetPx - offsetPx
  }
}

export function buildColorPaletteFromPalette(
  palette: JBrowsePalette,
  {
    declared,
  }: {
    declared?: Partial<Record<ReadColorCategory, RGBColor>>
  } = {},
): ColorPalette {
  const colorInsertion = toRgb(palette.insertion)
  const colorSoftclip = toRgb(palette.softclip)
  const colorHardclip = toRgb(palette.hardclip)
  const colors: PaletteColors = {
    colorFwdStrand: toRgb(colorFwdStrand),
    colorRevStrand: toRgb(colorRevStrand),
    // pair colors flow through palette.alignmentFill so user theme overrides
    // render and dark mode dims pairLR (see darkPalette in theme.ts)
    colorPairLR: toRgb(palette.alignmentFill.read),
    colorPairRL: toRgb(palette.alignmentFill.RL),
    colorPairRR: toRgb(palette.alignmentFill.RR),
    colorPairLL: toRgb(palette.alignmentFill.LL),
    colorBaseA: toRgb(palette.bases.A.main),
    colorBaseC: toRgb(palette.bases.C.main),
    colorBaseG: toRgb(palette.bases.G.main),
    colorBaseT: toRgb(palette.bases.T.main),
    colorBaseN: toRgb(palette.bases.N.main),
    colorInsertion,
    colorDeletion: toRgb(palette.deletion),
    colorSkip: toRgb(palette.skip),
    colorSoftclip,
    colorHardclip,
    // The coverage band's marks only; the on-read box, bar and text keep the
    // saturated base color.
    colorInsertionIndicator: indicatorColor(colorInsertion, palette.mode),
    colorSoftclipIndicator: indicatorColor(colorSoftclip, palette.mode),
    colorHardclipIndicator: indicatorColor(colorHardclip, palette.mode),
    colorCoverage: toRgb(palette.coverage),
    colorModificationFwd: toRgb(palette.modificationFwd),
    colorModificationRev: toRgb(palette.modificationRev),
    colorMutedSnpBase: toRgb(palette.mutedSnpBase),
    colorLongInsert: toRgb(colorLongInsert),
    colorShortInsert: toRgb(colorShortInsert),
    colorSupplementary: toRgb(colorSupplementary),
    colorSecondary: toRgb(palette.alignmentFill.secondary),
    colorSplitInversion: toRgb(colorSplitReadInversion),
    colorSplitInversionLL: toRgb(colorSplitReadInversionLL),
    colorSplitInversionRR: toRgb(colorSplitReadInversionRR),
    colorSplitDuplication: toRgb(colorSplitReadDuplication),
    colorSplitInterchrom: toRgb(colorSplitReadInterchrom),
    // themed, not the bare constant: this slot inverts between themes the way
    // pairLR does, so reading the light value here would leave a dark-mode
    // pileup with a black fill on a #121212 ground
    colorUnmappedMate: toRgb(palette.alignmentFill.mateUnmapped),
    colorInterchrom: toRgb(
      palette.mode === 'dark' ? colorInterchromDark : colorInterchrom,
    ),
    colorOverlap: toRgb(palette.readOverlap),
    colorMateOverlap: toRgb(palette.readMateOverlap),
    // The neutral overlays, on the foreground token. Two slots rather than one
    // shared `colorNeutral`, because what makes them equal is a fact about
    // this theme and not about the marks —
    // `colorInsertionIndicator` and friends are equal to their base colors in
    // light mode and differ in dark for exactly the same kind of reason.
    colorOverlapTint: toRgb(palette.text.primary),
    colorThroughHidden: toRgb(palette.readThroughHidden),
  }
  return {
    ...colors,
    readCategoryColors: readCategoryColorsOf(colors, declared),
  }
}

// Everything a per-feature hit test reads about where the cursor is: the two bp
// forms (see CigarCoords) plus the pileup row the Y lands in. An object rather
// than eight positional numbers, none of which the compiler could tell apart.
export function canvasToGenomicCoords({
  canvasY,
  genomicPos,
  basePos,
  bpPerPx,
  featureHeight,
  featureSpacing,
  topOffset,
  scrollTop,
}: {
  canvasY: number
  genomicPos: number
  basePos: number
  bpPerPx: number
  featureHeight: number
  featureSpacing: number
  topOffset: number
  scrollTop: number
}): CigarCoords {
  const rowHeight = featureHeight + featureSpacing
  const adjustedY = canvasY + scrollTop - topOffset
  const row = Math.floor(adjustedY / rowHeight)
  const yWithinRow = adjustedY - row * rowHeight
  return { bpPerPx, genomicPos, basePos, row, adjustedY, yWithinRow }
}
