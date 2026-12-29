import { getContrastText } from '@jbrowse/core/ui/palette'
import {
  cssColorToNormalizedRgb,
  normalizedRgbToCssRgba,
} from '@jbrowse/core/util/colorBits'

import { buildBaseContrastMap } from '../../features/mismatch/baseColors.ts'

import type { BaseColorState } from '../../features/mismatch/baseColors.ts'
import type { VisibleLabel } from './computeVisibleLabels.ts'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { Ctx2D } from '@jbrowse/core/util/paintLayer'

const INTERBASE_TYPES = new Set<VisibleLabel['type']>([
  'insertion',
  'softclip',
  'hardclip',
])

/**
 * Pure draw function shared by the on-screen `VisibleLabelsOverlay` and the
 * SVG export path. Caller is responsible for sizing/clearing `ctx` and (for
 * raster overlays) applying DPR scaling.
 */
export function drawAlignmentLabels(
  ctx: Pick<
    Ctx2D,
    'fillStyle' | 'fillText' | 'font' | 'textAlign' | 'textBaseline'
  >,
  labels: readonly VisibleLabel[],
  baseColors: BaseColorState,
  palette: JBrowsePalette,
) {
  const white = palette.common.white
  const baseText = buildBaseContrastMap(baseColors)
  const deletionText = getContrastText(palette.deletion)
  ctx.textBaseline = 'middle'
  // Canvas2D re-parses the font shorthand on every assignment, and in practice
  // every label shares one font, so only write the state that changed. The
  // shorthand comes from the label rather than being built here: it is the font
  // `computeVisibleLabels` measured against to decide the label fits at all.
  let curFont = ''
  let curAlign: CanvasTextAlign | '' = ''
  let curFill = ''
  for (const label of labels) {
    const isSmallInterbase =
      INTERBASE_TYPES.has(label.type) && label.text.startsWith('(')

    let fillColor: string
    if (isSmallInterbase) {
      if (label.type === 'insertion') {
        fillColor = palette.insertion
      } else if (label.type === 'softclip') {
        fillColor = palette.softclip
      } else {
        fillColor = palette.hardclip
      }
    } else if (label.type === 'mismatch') {
      fillColor = baseText[label.text.charCodeAt(0)]!
    } else if (label.type === 'deletion') {
      fillColor = deletionText
    } else {
      fillColor = white
    }

    if (label.font !== curFont) {
      ctx.font = label.font
      curFont = label.font
    }
    const align: CanvasTextAlign = isSmallInterbase ? 'left' : 'center'
    if (align !== curAlign) {
      ctx.textAlign = align
      curAlign = align
    }
    // Bake the fade opacity into an rgba() fill rather than using globalAlpha,
    // which SvgCanvas (the export path) doesn't support; the comma form is the
    // one SvgCanvas splits into fill + fill-opacity. Full-opacity labels (all
    // per-base ones) keep their original color string, so export output for them
    // is unchanged.
    const fill =
      label.opacity < 1
        ? normalizedRgbToCssRgba(
            cssColorToNormalizedRgb(fillColor),
            label.opacity,
          )
        : fillColor
    if (fill !== curFill) {
      ctx.fillStyle = fill
      curFill = fill
    }
    ctx.fillText(label.text, label.x, label.y)
  }
}
