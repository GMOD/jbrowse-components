import {
  alpha,
  getContrastText,
  resolvePalette,
} from '@jbrowse/core/ui/palette'

const BAND_GROUND_COLOR = '#fff'

/**
 * #api
 * The color a comparative band is painted on, for every surface that has to
 * agree about it: the two backends' clear, the pre-blended indel wedges, every
 * mark, tick, label halo and outline (`getContrastText` of it), the legend
 * chips and the SVG export.
 *
 * Light in every theme. The ribbons are translucent color that reads as tint
 * over a light ground and as murk over a dark one, so a dark theme's paper made
 * a whole-genome band nearly unreadable. The band is the one sheet in the app
 * with a fixed light ground. The dotplot's plot area is the same sheet, since
 * it paints the same color schemes, whose default is black.
 */
export function bandGroundColor() {
  return BAND_GROUND_COLOR
}

/**
 * #api
 * The light palette, whose paper is `bandGroundColor()`. Chrome on the band
 * with a palette token, such as the dotplot's gridlines and region boundaries,
 * takes it from this palette and so matches the light theme in either mode.
 */
export const bandPalette = resolvePalette({ mode: 'light' })

const BAND_INK_COLOR = getContrastText(BAND_GROUND_COLOR)

const BAND_INK = Object.freeze({
  text: alpha(BAND_INK_COLOR, 0.87),
  sequence: alpha(BAND_INK_COLOR, 0.45),
  // as far below `sequence` as the pileup's deletion box sits below its read
  deletion: alpha(BAND_INK_COLOR, 0.73),
  divider: alpha(BAND_INK_COLOR, 0.12),
  gridline: alpha(BAND_INK_COLOR, 0.12),
  stripe: alpha(BAND_INK_COLOR, 0.04),
})

/**
 * #api
 * The inks a band draws in, from the band's ground rather than the page theme, at
 * the light theme's weights: a dark theme's text and dividers are white and
 * vanish on the band.
 */
export function bandInk() {
  return BAND_INK
}
