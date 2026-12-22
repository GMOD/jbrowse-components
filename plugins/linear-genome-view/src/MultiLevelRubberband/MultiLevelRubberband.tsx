import { useRef } from 'react'

import { ContextMenu } from '@jbrowse/core/ui'
import { getBpDisplayStr, stringify } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import RubberbandSpan from '../shared/RubberbandSpan.tsx'
import { VerticalGuideLine } from '../shared/coordLabels.tsx'
import { useRangeSelect } from './useRangeSelect.ts'

import type { MultiLevelRubberbandModel } from './types.ts'

const useStyles = makeStyles()({
  rubberbandControl: {
    cursor: 'crosshair',
    width: '100%',
    minHeight: 8,
    position: 'relative',
    zIndex: 900,
  },
})

const MultiLevelRubberband = observer(function MultiLevelRubberband({
  model,
  ControlComponent = <div />,
}: {
  model: MultiLevelRubberbandModel
  ControlComponent?: React.ReactElement
}) {
  const ref = useRef<HTMLDivElement>(null)
  const { classes } = useStyles()

  const {
    guideX,
    rubberbandOn,
    leftBpOffset,
    rightBpOffset,
    numOfBpSelected,
    width,
    left,
    anchorPosition,
    handleClose,
    mouseMove,
    mouseDown,
    mouseOut,
  } = useRangeSelect(ref, model)
  const viewWidth = Math.min(...model.views.map(view => view.width))

  return (
    <>
      {guideX !== undefined ? (
        <VerticalGuideLine
          coordX={guideX}
          viewWidth={viewWidth}
          stickyTop={undefined}
        >
          <PerLevelRows
            rows={model.views.map(view => stringify(view.pxToBp(guideX), true))}
          />
        </VerticalGuideLine>
      ) : rubberbandOn ? (
        <RubberbandSpan
          leftLabel={
            <PerLevelRows rows={leftBpOffset.map(l => stringify(l, true))} />
          }
          rightLabel={
            <PerLevelRows rows={rightBpOffset.map(r => stringify(r, true))} />
          }
          size={<PerLevelRows rows={numOfBpSelected.map(getBpDisplayStr)} />}
          width={width}
          left={left}
          viewWidth={viewWidth}
          stickyTop={undefined}
        />
      ) : null}
      <ContextMenu
        anchor={anchorPosition}
        offset={{ x: 0, y: 0 }}
        onClose={handleClose}
        menuItems={() =>
          anchorPosition?.isClick
            ? model.rubberbandClickMenuItemsAtPx(anchorPosition.offsetX)
            : model.rubberBandMenuItems()
        }
      />
      <div
        data-testid="rubberband_controls"
        className={classes.rubberbandControl}
        ref={ref}
        onMouseDown={mouseDown}
        onMouseMove={mouseMove}
        // mouseleave: mouseout bubbles from children and flickers the guide
        onMouseLeave={mouseOut}
      >
        {ControlComponent}
      </div>
    </>
  )
})

const PerLevelRows = observer(function PerLevelRows({
  rows,
}: {
  rows: string[]
}) {
  return rows.map((row, idx) => (
    // eslint-disable-next-line @eslint-react/no-array-index-key
    <div key={idx}>{row}</div>
  ))
})

export default MultiLevelRubberband
