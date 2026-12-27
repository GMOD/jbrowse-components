import type { Source } from '../util.ts'
import type { Region } from '@jbrowse/core/util'
import type { MatrixScale } from '@jbrowse/wiggle-core/normalize'

export interface GetScoreMatrixArgs {
  adapterConfig: Record<string, unknown>
  regions: Region[]
  bpPerPx: number
  sources: Source[]
  yField?: string
  scale?: MatrixScale
}
