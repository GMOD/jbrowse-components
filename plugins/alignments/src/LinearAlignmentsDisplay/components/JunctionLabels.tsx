import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { measureText } from '@jbrowse/core/util'
import { SvgHaloText, TEXT_BASELINE_RATIO } from '@jbrowse/display-ui'
import { abgrToCssRgba } from '@jbrowse/render-core/marks'

import {
  JUNCTION_LABEL_FONT_SIZE,
  JUNCTION_LABEL_HALO_WIDTH,
} from '../../features/junctions/computeOverlay.ts'

import type { JunctionLabel } from '../../features/junctions/labelLayout.ts'

const BASELINE_OFFSET = JUNCTION_LABEL_FONT_SIZE * (TEXT_BASELINE_RATIO - 0.5)
const MARK_GAP_PX = 1.5
const MARK_HEIGHT_PX = 2

// The read count at each arc's apex, centred on it, shared by the overlay and
// the export. The halo is the surface color, so it reads in either theme. A
// count moved aside to clear another, and the count it cleared, are each
// underlined in their arc's color.
// eslint-disable-next-line no-restricted-syntax -- drawn inside a frozen SVG figure
export default function JunctionLabels({
  labels,
}: {
  labels: readonly JunctionLabel[]
}) {
  const palette = usePalette()
  return labels.map(label => {
    const baseline = label.y + BASELINE_OFFSET
    const width = measureText(label.count, JUNCTION_LABEL_FONT_SIZE)
    return (
      <g key={label.key} style={{ pointerEvents: 'none', userSelect: 'none' }}>
        <SvgHaloText
          x={label.x}
          y={baseline}
          anchor="middle"
          fontSize={JUNCTION_LABEL_FONT_SIZE}
          fill={palette.text.primary}
          halo={palette.background.paper}
          haloWidth={JUNCTION_LABEL_HALO_WIDTH}
        >
          {label.count}
        </SvgHaloText>
        {label.mark === undefined ? null : (
          <>
            <rect
              x={label.x - width / 2 - 1}
              y={baseline + MARK_GAP_PX - 1}
              width={width + 2}
              height={MARK_HEIGHT_PX + 2}
              fill={palette.background.paper}
            />
            <rect
              x={label.x - width / 2}
              y={baseline + MARK_GAP_PX}
              width={width}
              height={MARK_HEIGHT_PX}
              fill={abgrToCssRgba(label.mark)}
            />
          </>
        )}
      </g>
    )
  })
}
