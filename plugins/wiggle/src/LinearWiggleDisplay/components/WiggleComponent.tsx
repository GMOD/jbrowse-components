import SkippedFeaturesIndicator from '@jbrowse/display-kit/SkippedFeaturesIndicator'
import { DisplayCrosshairs } from '@jbrowse/display-ui'
import { RowLabelsOverlay, TreeSidebar } from '@jbrowse/tree-sidebar'
import { ScorePlotChrome } from '@jbrowse/wiggle-core/ScorePlotChrome'
import { observer } from 'mobx-react'

import WiggleTooltip from '../../shared/WiggleTooltip.tsx'
import { WIGGLE_MARKS } from '../../shared/wiggleMarks.ts'
import WiggleRowSeparators from '../WiggleRowSeparators.tsx'
import { findWiggleContextHit, findWiggleHit } from './findHit.ts'

import type { WiggleDisplayModel } from './wiggleDisplayTypes.ts'

export type { WiggleDisplayModel } from './wiggleDisplayTypes.ts'

const WiggleOverlay = observer(function WiggleOverlay({
  model,
}: {
  model: WiggleDisplayModel
}) {
  const { height, canvasWidthPx: width, rowsTopOffset } = model
  return (
    <>
      <svg
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
          height,
          width,
        }}
      >
        <g transform={`translate(0,${rowsTopOffset})`}>
          <WiggleRowSeparators model={model} width={width} />
        </g>
      </svg>
      <RowLabelsOverlay
        sidebar={model.sidebarPanel}
        width={width}
        height={height - rowsTopOffset}
        top={rowsTopOffset}
        testId="wiggle-row-labels"
      />
      <TreeSidebar model={model} />
    </>
  )
})

const WiggleComponent = observer(function WiggleComponent({
  model,
}: {
  model: WiggleDisplayModel
}) {
  // `findWiggleHit` takes y from the display's top, the chrome hands it from
  // the plot's
  const hitAt = (x: number, y: number) =>
    findWiggleHit(
      model,
      model.host.visibleBlocks,
      x,
      y + model.plotGeometry.yTop,
    )
  return (
    <ScorePlotChrome
      model={model}
      marks={WIGGLE_MARKS}
      testid="wiggle-display"
      plotGeometry={model.plotGeometry}
      findHit={hitAt}
      // The column the sort ranks at and the record under the pointer are two
      // answers to one click: the sort needs every row's score at `bp`, the
      // feature items the one row `y` picked. A column exists where no bin
      // does, so the menu cannot be built from the hover hit.
      findContextHit={(x, y) => {
        const column = findWiggleContextHit(model, model.host.visibleBlocks, x)
        return column ? { ...column, feature: hitAt(x, y) } : undefined
      }}
      overlay={() => <WiggleOverlay model={model} />}
      // The vertical guide only, drawn for the pointer and not for a hit: a
      // horizontal one reads as an axis rule.
      tooltip={mouseState => (
        <>
          {mouseState ? (
            <DisplayCrosshairs model={model} mouseX={mouseState.x} />
          ) : null}
          <WiggleTooltip model={model} mouseState={mouseState} />
        </>
      )}
      indicators={() => <SkippedFeaturesIndicator {...model.skippedFeatures} />}
    />
  )
})

export default WiggleComponent
