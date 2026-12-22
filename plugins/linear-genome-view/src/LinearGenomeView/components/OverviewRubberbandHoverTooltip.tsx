import { getSession, stringify } from '@jbrowse/core/util'
import { observer } from 'mobx-react'

import { GuideLabel } from '../../shared/coordLabels.tsx'
import { cytobandsFor, overviewHoverAt } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'

type LGV = LinearGenomeViewModel

const OverviewRubberbandHoverTooltip = observer(
  function OverviewRubberbandHoverTooltip({
    model,
    guideX,
    overview,
  }: {
    model: LGV
    guideX: number
    overview: ViewLayout
  }) {
    const { cytobandOffset } = model
    const { assemblyManager } = getSession(model)

    const { bp, cytoband } = overviewHoverAt(
      overview,
      guideX,
      cytobandOffset,
      (assemblyName, refName) =>
        cytobandsFor(assemblyManager.get(assemblyName), refName),
    )

    return (
      <GuideLabel
        coordX={guideX}
        viewWidth={overview.width}
        stickyTop={undefined}
      >
        {[stringify(bp), cytoband?.name, cytoband?.stain]
          .filter(Boolean)
          .join(' ')}
      </GuideLabel>
    )
  },
)

export default OverviewRubberbandHoverTooltip
