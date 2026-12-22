import { ActionLink } from '@jbrowse/core/ui'
import { getSession } from '@jbrowse/core/util'
import { getParent } from '@jbrowse/mobx-state-tree'
import { observer } from 'mobx-react'

import FeatureMenu from './FeatureMenu.tsx'

import type { GridRow, SpreadsheetModel } from '../SpreadsheetModel.tsx'
import type { Callset } from '@jbrowse/sv-core'

export default observer(function LocationCell({
  model,
  row,
}: {
  model: SpreadsheetModel
  row: GridRow
}) {
  const session = getSession(model)
  const view = getParent<{
    id: string
    drilldownTrackIds: string[]
    callset?: Callset
  }>(model)
  const { assemblyName } = model
  const { feature, derived } = row
  return assemblyName && feature ? (
    // the row's own click opens both of its ends
    <span
      onClick={event => {
        event.stopPropagation()
      }}
    >
      <FeatureMenu
        session={session}
        spreadsheetViewId={view.id}
        assemblyName={assemblyName}
        feature={feature}
        trackIds={view.drilldownTrackIds}
        callset={view.callset}
        findJunctionsNear={model.findJunctionsNear()}
        svEventFor={f => model.svEventFor(f)}
        onOpenLinear={() => {
          model.openRow(row)
        }}
      />
      <ActionLink
        onClick={() => {
          model.openRow(row, 'own')
        }}
      >
        {derived.location}
      </ActionLink>
    </span>
  ) : (
    <>{derived.location ?? 'N/A'}</>
  )
})
