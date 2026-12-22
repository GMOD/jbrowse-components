import { getSubparts } from '../filterSubparts.ts'
import { layoutContainerGlyph } from './glyphUtils.ts'

import type { FeatureLayout, LayoutArgs } from '../types.ts'

export function layoutSegments(args: LayoutArgs): FeatureLayout {
  return layoutContainerGlyph('Segments', args, getSubparts(args.feature))
}
