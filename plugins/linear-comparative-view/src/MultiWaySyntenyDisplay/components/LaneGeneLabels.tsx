import { useStyleTheme } from '@jbrowse/core/ui/PaletteContext'
import { FloatingText } from '@jbrowse/display-ui'
import { bandGroundColor, bandInk } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import { GENE_LABEL_FONT_PX } from '../laneLabels.ts'
import { laneMapOf } from '../multiwayRenderTypes.ts'

import type { PlacedLaneLabel } from '../laneLabels.ts'
import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type { ReactNode } from 'react'

// the container is this many stack px wide at the view's scale, so a row's and
// a label's px are their percent
const UNIT_PX = 100

// a slide or a lane's motion resizes its row alone and a zoom the container,
// and the labels follow by percent: a CSS variable the labels read restyles
// every one of them each frame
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
  const laneSign: Record<`--${string}`, string> = {
    '--lane-sign': `${Math.sign(scale)}`,
  }
  return (
    <div
      style={{
        ...laneSign,
        position: 'absolute',
        top: 0,
        height: 0,
        left: `${offset}%`,
        width: `${Math.abs(scale) * 100}%`,
      }}
    >
      {children}
    </div>
  )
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
        left: `calc(var(--lane-sign) * ${left}% + min(0%, var(--lane-sign) * ${width}%))`,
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
    model.treeGutterPx,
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
          position: 'absolute',
          left: 0,
          top: 0,
          width: scale * UNIT_PX,
          height: 0,
          transform: `translate(${offset}px, ${-model.scrollTop}px)`,
        }}
      >
        <PlacedLabels model={model} />
      </div>
    </div>
  )
})

export default LaneGeneLabels
