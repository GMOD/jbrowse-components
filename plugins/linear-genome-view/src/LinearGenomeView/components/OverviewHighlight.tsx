import { useStyleTheme } from '@jbrowse/core/ui/PaletteContext'
import { getSession, notEmpty } from '@jbrowse/core/util'
import { colord } from '@jbrowse/core/util/colord'
import { observer } from 'mobx-react'

import OverviewHighlightBand from './OverviewHighlightBand.tsx'
import { getHighlightColor, highlightKey } from './util.ts'

import type { LinearGenomeViewModel } from '../model.ts'

type LGV = LinearGenomeViewModel

const OverviewHighlight = observer(function OverviewHighlight({
  model,
}: {
  model: LGV
}) {
  const theme = useStyleTheme()
  const themed = colord(theme.palette.highlight.main)

  return getSession(model).highlightsVisible
    ? model.highlights
        .map(highlight => {
          const coords = model.getOverviewHighlightCoords(highlight)
          return coords ? { coords, highlight } : undefined
        })
        .filter(notEmpty)
        .map(({ coords, highlight }, idx) => {
          const bandColor = getHighlightColor(highlight, theme)
          return (
            <OverviewHighlightBand
              key={highlightKey(highlight, idx)}
              coords={coords}
              background={bandColor.toRgbString()}
              borderColor={(highlight.color ? bandColor : themed).toRgbString()}
              tooltip={highlight.label}
            />
          )
        })
    : null
})

export default OverviewHighlight
