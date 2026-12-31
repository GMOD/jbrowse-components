import { LegendSwatchGlyph } from '@jbrowse/core/ui/LegendSwatchGlyph'
import {
  HIDDEN_LEGEND_ROW_OPACITY,
  LEGEND_WEDGE_WIDTH,
  legendEntries,
  legendGradientCss,
  legendSwatches,
  legendWedgeHeight,
  legendWedgePoints,
  nonEmptyLegendSections,
} from '@jbrowse/core/ui/legendSpec'
import { observer } from 'mobx-react'

import type { ColorLegendEntry, LegendSpec } from '@jbrowse/core/ui/legendSpec'
import type React from 'react'

const SWATCH = 12

const Row = observer(function Row({ entry }: { entry: ColorLegendEntry }) {
  const { gradient, label, hidden, role } = entry
  return role === 'heading' ? (
    <strong>{label}</strong>
  ) : role === 'note' ? (
    <span style={{ opacity: 0.7 }}>{label}</span>
  ) : gradient ? (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      {label}
      <span>{gradient.minLabel}</span>
      {gradient.wedge ? (
        // a width ramp varies width, not color: there is no gradient to paint
        <svg
          width={LEGEND_WEDGE_WIDTH}
          height={legendWedgeHeight(gradient.wedge)}
          aria-hidden="true"
        >
          <polygon
            points={legendWedgePoints(gradient.wedge)}
            fill={gradient.wedge.color ?? 'currentColor'}
          />
        </svg>
      ) : (
        <span
          style={{
            width: 80,
            height: SWATCH,
            backgroundImage: legendGradientCss(gradient, 'Canvas'),
          }}
        />
      )}
      <span>{gradient.maxLabel}</span>
    </span>
  ) : (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        opacity: hidden ? HIDDEN_LEGEND_ROW_OPACITY : undefined,
        textDecoration: hidden ? 'line-through' : undefined,
      }}
    >
      {legendSwatches(entry).map(swatch => (
        <svg
          key={`${swatch.shape}-${swatch.color}`}
          aria-hidden
          width={SWATCH}
          height={SWATCH}
        >
          <LegendSwatchGlyph swatch={swatch} size={SWATCH} />
        </svg>
      ))}
      {label}
    </span>
  )
})

function legendSpecIn(display: unknown) {
  return display && typeof display === 'object' && 'legendSpec' in display
    ? (display.legendSpec as LegendSpec)
    : undefined
}

export const Legend = observer(function Legend({
  view,
  trackId,
  style,
}: {
  view: {
    getTrack: (trackId: string) => { activeDisplay: unknown } | undefined
  }
  trackId: string
  style?: React.CSSProperties
}) {
  const legendSpec = legendSpecIn(view.getTrack(trackId)?.activeDisplay)
  return legendSpec && nonEmptyLegendSections(legendSpec.sections).length ? (
    <div
      data-testid="embed-legend"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: '2px 12px',
        fontSize: '0.75rem',
        ...style,
      }}
    >
      {legendEntries(legendSpec).map(entry => (
        <Row key={entry.key} entry={entry} />
      ))}
    </div>
  ) : null
})
