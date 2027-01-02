import { formatStartLocation } from '@jbrowse/alignments-core'
import BaseCard from '@jbrowse/core/BaseFeatureWidget/BaseFeatureDetail/BaseCard'
import { adapterRefNameText } from '@jbrowse/core/util'
import {
  SHOW_BOTH_BREAKENDS,
  hasBreakpointSplitView,
  widgetAssemblyName,
} from '@jbrowse/sv-core'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import {
  buildPairedEndMateFeature,
  computeMateFields,
} from '../shared/mateFeature.ts'
import BreakpointPair from './BreakpointPair.tsx'
import { LaunchBreakpointSplitViewLink } from './links.tsx'

import type { AlignmentFeatureWidgetModel } from './stateModelFactory.ts'
import type { AlignmentFeatureSerialized } from './util.ts'

const LinkedPairedAlignments = observer(function LinkedPairedAlignments({
  model,
  feature,
}: {
  model: AlignmentFeatureWidgetModel
  feature: AlignmentFeatureSerialized
}) {
  const { uniqueId, refName, start, end, strand, flags, next_ref, next_pos } =
    feature
  const assemblyName = widgetAssemblyName(model)
  const mate = computeMateFields({
    uniqueId,
    refName,
    start,
    end,
    strand,
    flags,
    nextRef: next_ref,
    nextPos: next_pos,
  })
  return hasBreakpointSplitView(model) && assemblyName && mate ? (
    <BaseCard title="Paired alignments">
      <Typography>{SHOW_BOTH_BREAKENDS}</Typography>
      <LaunchBreakpointSplitViewLink
        model={model}
        assemblyName={assemblyName}
        feature={buildPairedEndMateFeature(mate)}
      >
        {/* the read's own leftmost base, then PNEXT — the mate's leftmost base,
            the only mate coordinate the record carries */}
        <BreakpointPair
          from={formatStartLocation(refName, start)}
          to={formatStartLocation(
            adapterRefNameText(mate.nextRef),
            mate.nextPos,
          )}
        />
      </LaunchBreakpointSplitViewLink>
    </BaseCard>
  ) : null
})

export default LinkedPairedAlignments
