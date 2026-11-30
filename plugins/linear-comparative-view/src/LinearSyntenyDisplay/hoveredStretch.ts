import type { HoveredStretch } from './syntenyRenderingBackendTypes.ts'

// Finite, because WGSL does not promise to compare an infinity.
const UNBOUNDED_BP = 3.4e38

export const WHOLE_FEATURE: HoveredStretch = [
  -UNBOUNDED_BP,
  UNBOUNDED_BP,
  -UNBOUNDED_BP,
  UNBOUNDED_BP,
]

export const NO_STRETCH: HoveredStretch = [1, 0, 1, 0]
