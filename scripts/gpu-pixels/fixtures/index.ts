import alignments from './alignments.ts'
import circular from './circular.ts'
import dotplot from './dotplot.ts'
import farCorner from './farCorner.ts'
import features from './features.ts'
import marks from './marks.ts'
import synteny from './synteny.ts'
import variant from './variant.ts'
import wiggle from './wiggle.ts'

import type { PixelFixture } from '../fixture.ts'

export const FIXTURES: readonly PixelFixture[] = [
  ...features,
  ...variant,
  ...marks,
  ...synteny,
  ...wiggle,
  ...alignments,
  ...circular,
  ...dotplot,
  ...farCorner,
]
