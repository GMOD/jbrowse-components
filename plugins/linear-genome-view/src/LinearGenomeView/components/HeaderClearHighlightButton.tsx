import HighlightOffIcon from '@mui/icons-material/HighlightOff'
import { IconButton } from '@mui/material'
import { observer } from 'mobx-react'

import type { LinearGenomeViewModel } from '../index.ts'

// duck-typed to avoid depending on plugin-features
interface FeatureHighlightCapableDisplay {
  featureHighlights: { length: number }
  clearFeatureHighlights: () => void
}

function isFeatureHighlightCapable(
  d: unknown,
): d is FeatureHighlightCapableDisplay {
  return (
    typeof d === 'object' &&
    d !== null &&
    'featureHighlights' in d &&
    'clearFeatureHighlights' in d &&
    typeof d.clearFeatureHighlights === 'function'
  )
}

export function highlightedDisplays(model: LinearGenomeViewModel) {
  return model.tracks
    .flatMap(t => t.displays)
    .filter(isFeatureHighlightCapable)
    .filter(d => d.featureHighlights.length > 0)
}

const HeaderClearHighlightButton = observer(
  function HeaderClearHighlightButton({
    highlighted,
  }: {
    highlighted: FeatureHighlightCapableDisplay[]
  }) {
    return highlighted.length > 0 ? (
      <IconButton
        data-testid="clear_search_highlight"
        title="Clear feature highlights"
        onClick={() => {
          for (const d of highlighted) {
            d.clearFeatureHighlights()
          }
        }}
      >
        <HighlightOffIcon />
      </IconButton>
    ) : null
  },
)

export default HeaderClearHighlightButton
