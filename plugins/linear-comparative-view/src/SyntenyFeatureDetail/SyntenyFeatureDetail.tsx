import {
  FeatureDetailsFrame,
  FeatureDetailsPanel,
} from '@jbrowse/core/BaseFeatureWidget/BaseFeatureDetail'
import { formatAttribute } from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import LinkToSyntenyView from './LinkToSyntenyView.tsx'

import type { SyntenyFeatureDetailModel } from './types.ts'

const FRACTIONS = new Set(['identity', 'meanIdentity'])

// each side's Position row already names its assembly
const omit = ['assemblyName']

const SyntenyFeatureDetail = observer(function SyntenyFeatureDetail({
  model,
}: {
  model: SyntenyFeatureDetailModel
}) {
  return (
    <FeatureDetailsFrame
      model={model}
      renderBody={(feature, raw) => (
        <FeatureDetailsPanel
          model={model}
          feature={feature}
          unformatted={raw}
          omit={omit}
          formatter={(value, key) =>
            // an ortholog table may state its identity as a percent already
            FRACTIONS.has(key) && typeof value === 'number' && value <= 1
              ? formatAttribute(key, value)
              : value
          }
        >
          <LinkToSyntenyView model={model} feat={raw} />
        </FeatureDetailsPanel>
      )}
    />
  )
})

export default SyntenyFeatureDetail
