import { lazy } from 'react'

import type { SvEvent } from './eventStops.ts'
import type { PanelStop } from './navToMultiLevelBreak.ts'
import type { Callset } from './navToSingleLevelBreak.ts'
import type { BreakpointSplitViewHost } from './util.ts'
import type { FindJunctionsNear } from './walkBreakendChain.ts'
import type { Feature } from '@jbrowse/core/util'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

const BreakpointSplitViewChoiceDialog = lazy(
  () => import('./BreakpointSplitViewChoiceDialog.tsx'),
)

export function launchBreakpointSplitView({
  session,
  feature,
  assemblyName,
  view,
  stableViewId,
  findJunctionsNear,
  event,
  defaultTrackIds,
  callset,
  stops,
}: {
  session: BreakpointSplitViewHost
  feature: Feature
  assemblyName: string
  view?: LinearGenomeViewModel
  stableViewId?: string
  /**
   * Lets the dialog offer to open the whole chain of co-located junctions. Supply
   * it only from an entry point that can read the record's callset; without it
   * the dialog does not offer the option.
   */
  findJunctionsNear?: FindJunctionsNear
  /**
   * The rearrangement event the caller filed the record under. The dialog then
   * offers a panel per locus of the event, ahead of the inferred chain.
   */
  event?: SvEvent
  /** Tracks every panel opens when there is no `view` to copy from. */
  defaultTrackIds?: string[]
  /** The callset the record came from, which a single row draws as links. */
  callset?: Callset
  /**
   * The loci to open, a panel each in this order, from a launcher that already
   * holds the whole shape: a split read's own segments. The dialog then offers
   * no chain to follow.
   */
  stops?: PanelStop[]
}) {
  session.queueDialog(handleClose => [
    BreakpointSplitViewChoiceDialog,
    {
      handleClose,
      session,
      feature,
      assemblyName,
      view,
      stableViewId,
      findJunctionsNear,
      event,
      defaultTrackIds,
      callset,
      stops,
    },
  ])
}
