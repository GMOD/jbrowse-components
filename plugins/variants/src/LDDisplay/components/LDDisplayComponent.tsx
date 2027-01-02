import { useEffect } from 'react'

import BaseTooltip from '@jbrowse/core/ui/BaseTooltip'
import { getBpDisplayStr, stringify } from '@jbrowse/core/util'
import { eventPoint } from '@jbrowse/core/util/eventPoint'
import DisplayChrome from '@jbrowse/display-kit/DisplayChrome'
import { openContextMenuFromEvent } from '@jbrowse/display-kit/DisplayContextMenu'
import { hostIsLinearView } from '@jbrowse/display-kit/foundationView'
import { PointerLayer } from '@jbrowse/display-ui'
import { autorun } from 'mobx'
import { observer } from 'mobx-react'

import Crosshairs from './Crosshairs.tsx'
import IndexSnpHighlight from './IndexSnpHighlight.tsx'
import LDColumnZone from './LDColumnZone.tsx'
import { LDRenderer } from './LDRenderer.ts'
import { ldMetricLabel, ldValueText } from './ldValueLabel.ts'

import type { LDMetric } from '../../RenderLDDataRPC/ldTypes.ts'
import type { LDCellHit } from '../../RenderLDDataRPC/types.ts'
import type { LDDisplayModel } from '../model.ts'
import type {
  MouseState,
  MouseTracker,
} from '@jbrowse/core/ui/useMouseTracking'

const SnpRow = observer(function SnpRow({
  snp,
  refName,
}: {
  snp: LDCellHit['snp1']
  refName: string
}) {
  return (
    <div>
      {snp.id ? <b>{snp.id} </b> : null}
      {stringify({ refName, coord: snp.start + 1 })}
      {snp.maf === undefined ? null : ` · MAF ${snp.maf.toFixed(3)}`}
    </div>
  )
})

const LDTooltip = observer(function LDTooltip({
  model,
  item,
  x,
  y,
  ldMetric,
}: {
  model: LDDisplayModel
  item: LDCellHit
  x: number
  y: number
  ldMetric: LDMetric
}) {
  const refName1 = model.viewRefName(item.snp1.refName)
  const refName2 = model.viewRefName(item.snp2.refName)
  return (
    <BaseTooltip clientPoint={{ x, y }}>
      <SnpRow snp={item.snp1} refName={refName1} />
      <SnpRow snp={item.snp2} refName={refName2} />
      <div>
        {ldMetricLabel(ldMetric)}: {ldValueText(item.ldValue)}
      </div>
      {item.otherValue === undefined ? null : (
        <div>
          {ldMetricLabel(ldMetric === 'r2' ? 'dprime' : 'r2')}:{' '}
          {ldValueText(item.otherValue)}
        </div>
      )}
      {refName1 === refName2 ? (
        <div>
          Distance:{' '}
          {getBpDisplayStr(Math.abs(item.snp1.start - item.snp2.start))}
        </div>
      ) : null}
    </BaseTooltip>
  )
})

const LDPointer = observer(function LDPointer({
  model,
  mouseState,
}: {
  model: LDDisplayModel
  mouseState: MouseState | undefined
}) {
  const item =
    mouseState && !model.isLoadingOrCanceled
      ? model.hitTest(mouseState.x, mouseState.y)
      : undefined
  const snp1 = item?.snp1
  const snp2 = item?.snp2
  const { view } = model

  // The guides live on the view, so a pan moves them with no mousemove: the
  // autorun does its own reads, and re-arms only when the hovered pair
  // changes.
  // #region autorunInEffect
  useEffect(() => {
    // a ring's view draws no guides
    if (!hostIsLinearView(model)) {
      return undefined
    }
    const dispose = autorun(() => {
      const xJ = snp2 && model.locusViewportX(snp2.refName, snp2.start)
      const xI = snp1 && model.locusViewportX(snp1.refName, snp1.start)
      view.setVolatileGuides(
        xJ !== undefined && xI !== undefined
          ? [{ xPos: xJ }, { xPos: xI }]
          : [],
      )
    })
    return () => {
      dispose()
      view.setVolatileGuides([])
    }
  }, [snp1, snp2, model, view])
  // #endregion

  if (!item || !mouseState) {
    return null
  }
  const xJ = model.locusViewportX(item.snp2.refName, item.snp2.start)
  const xI = model.locusViewportX(item.snp1.refName, item.snp1.start)
  return (
    <>
      {xJ !== undefined && xI !== undefined ? (
        <Crosshairs model={model} hoveredItem={item} xJ={xJ} xI={xI} />
      ) : null}
      <LDTooltip
        model={model}
        item={item}
        x={mouseState.clientX}
        y={mouseState.clientY}
        ldMetric={model.paintedColorField}
      />
    </>
  )
})

const LDBody = observer(function LDBody({
  model,
  canvasRef,
  mouseTracker,
}: {
  model: LDDisplayModel
  canvasRef: (node: HTMLCanvasElement | null) => void
  mouseTracker: MouseTracker
}) {
  const { canvasWidth, matrixHeight, matrixTop } = model
  return (
    <>
      <canvas
        data-testid="ld_canvas"
        ref={canvasRef}
        style={{
          width: canvasWidth,
          height: matrixHeight,
          position: 'absolute',
          left: 0,
          top: matrixTop,
          cursor: 'crosshair',
        }}
      />
      {model.indexSnpColumn >= 0 ? <IndexSnpHighlight model={model} /> : null}
      <PointerLayer mouseTracker={mouseTracker}>
        {mouseState => <LDPointer model={model} mouseState={mouseState} />}
      </PointerLayer>
      <LDColumnZone model={model} />
    </>
  )
})

const LDDisplayComponent = observer(function LDDisplayComponent({
  model,
}: {
  model: LDDisplayModel
}) {
  const { canvasWidth: width } = model

  return (
    <DisplayChrome
      model={model}
      factory={LDRenderer}
      testid="ld-display"
      style={{ width, overflow: 'hidden' }}
      onClick={event => {
        // Click a cell to make its row SNP the index, empty space to clear.
        // Hit-tested from the click, since the hover can be a frame stale.
        if (!model.isLoadingOrCanceled) {
          const { x, y } = eventPoint(event)
          model.setIndexSnp(model.hitTest(x, y)?.snp1)
        }
      }}
      onContextMenu={event => {
        const { x, y } = eventPoint(event)
        const hit = model.isLoadingOrCanceled ? undefined : model.hitTest(x, y)
        openContextMenuFromEvent(
          model,
          event,
          hit
            ? { clientX: event.clientX, clientY: event.clientY, hit }
            : undefined,
        )
      }}
    >
      {({ canvasRef, mouseTracker }) => (
        <LDBody
          model={model}
          canvasRef={canvasRef}
          mouseTracker={mouseTracker}
        />
      )}
    </DisplayChrome>
  )
})

export default LDDisplayComponent
