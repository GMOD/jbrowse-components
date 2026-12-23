import { makeScoreNormalizer } from '@jbrowse/render-core/scoreScale'
import { getEffectiveScores } from '@jbrowse/wiggle-core'

import { getRowHeight, getRowTop } from './wiggleComponentUtils.ts'

import type { MarkSource } from './buildSourceRenderData.ts'
import type {
  SummaryField,
  WiggleDataResult,
  WiggleGPURenderState,
} from '@jbrowse/wiggle-core'

/** One drawn value: its record's span and its y in the display's own px. */
export interface ScoreMark {
  start: number
  end: number
  score: number
  y: number
}

/** The values the sources draw over `start..end` of one region's data. */
export function scoreMarksIn(
  data: WiggleDataResult,
  { start, end }: { start: number; end: number },
  {
    markSources,
    summaryField,
    renderState,
    yTop,
  }: {
    markSources: readonly MarkSource[]
    summaryField: SummaryField
    renderState: WiggleGPURenderState
    yTop: number
  },
): ScoreMark[] {
  const { domainY, scaleType, symlogConstant, canvasHeight, numRows } =
    renderState
  const normalize = makeScoreNormalizer(
    domainY[0],
    domainY[1],
    scaleType,
    symlogConstant,
  )
  const rowHeight = getRowHeight(canvasHeight, numRows)
  return markSources.flatMap(({ name, row }) => {
    const source = data.sources.find(s => s.name === name)
    const marks: ScoreMark[] = []
    if (source) {
      const { featurePositions, numFeatures } = source
      const scores = getEffectiveScores(source, summaryField)
      for (let i = 0; i < numFeatures; i++) {
        const from = featurePositions[i * 2]!
        const to = featurePositions[i * 2 + 1]!
        const score = scores[i]!
        if (from < end && to > start && !Number.isNaN(score)) {
          marks.push({
            start: from,
            end: to,
            score,
            y:
              yTop +
              getRowTop(row, rowHeight) +
              (1 - normalize(score)) * rowHeight,
          })
        }
      }
    }
    return marks
  })
}
