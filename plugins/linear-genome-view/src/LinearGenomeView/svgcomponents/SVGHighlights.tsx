import { useStyleTheme } from '@jbrowse/core/ui/PaletteContext'
import { getSession } from '@jbrowse/core/util'

import SVGHighlightBand from '../components/SVGHighlightBand.tsx'
import { getHighlightColor, highlightKey } from '../components/util.ts'

import type { BandGap } from '../components/SVGHighlightBand.tsx'
import type { LinearGenomeViewModel } from '../index.ts'

// Deliberately NOT an observer: one would slide the bands across a frozen live figure.
export default function SVGHighlights({
  model,
  height,
  gaps,
}: {
  model: LinearGenomeViewModel
  height: number
  gaps: BandGap[]
}) {
  const theme = useStyleTheme()
  const session = getSession(model)
  return session.highlightsVisible
    ? model.highlights.map((h, idx) => {
        const coords = model.getHighlightCoords(h)
        return coords ? (
          <SVGHighlightBand
            key={highlightKey(h, idx)}
            coords={coords}
            height={height}
            gaps={gaps}
            color={getHighlightColor(h, theme).toRgbString()}
            label={session.highlightLabelsVisible ? h.label : undefined}
            labelColor={theme.palette.text.primary}
          />
        ) : null
      })
    : null
}
