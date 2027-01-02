import { withAbgrAlpha } from '@jbrowse/core/util/colorBits'
import {
  createComparativeColorFunction,
  isAttributeLabels,
} from '@jbrowse/synteny-core'

import type {
  AttributeRange,
  ColorFunctionInputs,
  SyntenyColorPaint,
  SyntenyOpacitySnapshot,
} from '@jbrowse/synteny-core'

export interface CategoryMarkPaint {
  field: string | undefined
  attributeRanges: Record<string, AttributeRange>
  paint?: SyntenyColorPaint
  opacity?: SyntenyOpacitySnapshot
  // the band's opacity level, which the ribbons take at the draw
  level: number
}

/**
 * The ABGR each of `rows` would draw its ribbon at, for the marks that stand in
 * for ribbons with an end out of view. Undefined unless the ribbons are colored
 * by a category: a strand or an identity is on every alignment, where a
 * category's color is what the mark says (ADR-310).
 */
export function categoryMarkColors(
  data: ColorFunctionInputs,
  rows: ArrayLike<number>,
  { field, attributeRanges, paint, opacity, level }: CategoryMarkPaint,
) {
  const range = field === undefined ? undefined : attributeRanges[field]
  if (range === undefined || !isAttributeLabels(range)) {
    return undefined
  }
  const colorAt = createComparativeColorFunction({
    field,
    data,
    trackColor: '',
    defaultColor: 0,
    attributeRanges,
    paint,
    opacity,
  })
  return Uint32Array.from(rows, row => {
    const color = colorAt(row)
    return withAbgrAlpha(color, Math.round((color >>> 24) * level))
  })
}

/**
 * The categories alone. A mark wears a category's color and no ramp's, so the
 * view's key gains the marks' labels and its ramps keep the ribbons' domain.
 */
export function categoryRanges(ranges: Record<string, AttributeRange>) {
  return Object.fromEntries(
    Object.entries(ranges).filter(([, range]) => isAttributeLabels(range)),
  )
}
