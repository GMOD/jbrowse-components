import { GroupLabelChips } from '@jbrowse/display-kit/GroupLabelChips'
import { observer } from 'mobx-react'

import type { MarkDisplayModel } from './markDisplayTypes.ts'

/**
 * The facet's section chips over the plot. A section's band is its rows at the
 * height the plot gave them, and the plot never scrolls — the rows shrink to
 * fit instead — so a chip's top is its first row's.
 */
const MarkFacetChips = observer(function MarkFacetChips({
  model,
}: {
  model: MarkDisplayModel
}) {
  const { sections, rows } = model.facetLayout
  const { yTop, plotHeight } = model.plotBox
  const rowHeight = model.effectiveRowHeight
  return !rows && (model.showsGroupLabels || model.hiddenGroups.size > 0) ? (
    <GroupLabelChips
      host={model}
      canvasHeight={yTop + plotHeight}
      sections={sections.map(section => ({
        key: section.key,
        label: section.label,
        top: yTop + section.firstRow * rowHeight,
        height: section.rowCount * rowHeight,
      }))}
    />
  ) : null
})

export default MarkFacetChips
