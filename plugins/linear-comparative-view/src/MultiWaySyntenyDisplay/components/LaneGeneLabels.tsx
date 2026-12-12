import { useStyleTheme } from '@jbrowse/core/ui/PaletteContext'
import { FloatingText } from '@jbrowse/display-ui'
import { bandGroundColor, bandInk } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import { GENE_LABEL_FONT_PX } from '../laneLabels.ts'
import { laneMapOf } from '../multiwayRenderTypes.ts'

import type { PlacedLaneLabel } from '../laneLabels.ts'
import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type { ReactNode } from 'react'

// a slide or a lane's motion restyles its row alone, so no label renders
const LabelRow = observer(function LabelRow({
  model,
  row,
  children,
}: {
  model: MultiWaySyntenyDisplayModel
  row: number
  children: ReactNode
}) {
  const { scale, offset } = laneMapOf(model, row)
  const laneMap: Record<`--${string}`, string> = {
    '--lane-scale': `${scale}`,
    '--lane-offset': `${offset}px`,
  }
  return <div style={laneMap}>{children}</div>
})

const LaneLabel = observer(function LaneLabel({
  left,
  width,
  top,
  pinned,
  text,
}: Omit<PlacedLaneLabel, 'key' | 'row'>) {
  return (
    <FloatingText
      data-testid="multiway-gene-label"
      x={0}
      y={top}
      color={bandInk().text}
      fontSize={GENE_LABEL_FONT_PX}
      halo={bandGroundColor()}
      style={{
        left: `calc(var(--view-scale) * (var(--lane-scale) * ${left}px + var(--lane-offset)) + min(0px, var(--view-scale) * var(--lane-scale) * ${width}px))`,
        fontWeight: pinned ? 'bold' : undefined,
      }}
    >
      {text}
    </FloatingText>
  )
})

// a pan, a scroll or a zoom restyles the container alone, so placement stays out of their observers
const PlacedLabels = observer(function PlacedLabels({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  const { fontFamily } = useStyleTheme().typography
  const byRow = new Map<number, PlacedLaneLabel[]>()
  for (const label of model.laneGeneLabels(
    fontFamily,
    model.pinnedLabelGroups,
  )) {
    const labels = byRow.get(label.row)
    if (labels) {
      labels.push(label)
    } else {
      byRow.set(label.row, [label])
    }
  }
  return [...byRow].map(([row, labels]) => (
    <LabelRow key={row} model={model} row={row}>
      {labels.map(label => (
        <LaneLabel
          key={label.key}
          left={label.left}
          width={label.width}
          top={label.top}
          pinned={label.pinned}
          text={label.text}
        />
      ))}
    </LabelRow>
  ))
})

const LaneGeneLabels = observer(function LaneGeneLabels({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  const { scale, offset } = model.viewMap
  const viewMap: Record<`--${string}`, string> = { '--view-scale': `${scale}` }
  return (
    <div
      data-testid="multiway-gene-labels"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: model.canvasWidthPx,
        height: model.height,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          ...viewMap,
          position: 'absolute',
          inset: 0,
          transform: `translate(${offset}px, ${-model.scrollTop}px)`,
        }}
      >
        <PlacedLabels model={model} />
      </div>
    </div>
  )
})

export default LaneGeneLabels
