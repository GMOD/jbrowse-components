import { LAUNCH_LABEL } from '@jbrowse/core/ui'
import { wholeBaseRegions } from '@jbrowse/core/util/blockTypes'
import NotesIcon from '@mui/icons-material/Notes'

import {
  mafSyntenyLaunchItems,
  sampleNavigationItems,
  visibleRowTargets,
} from './components/sampleNavigationItems.ts'
import { joinAbutting, openSubsequenceWidget } from './openSubsequenceWidget.ts'
import { ZOOM_IN_FOR_BAND, zoomGatedItem } from './trackMenuItems.ts'

import type { MafRow } from '../types.ts'
import type {
  SampleNavigationModel,
  VisibleRegion,
} from './components/sampleNavigationItems.ts'
import type {
  MafSyntenyHost,
  MafSyntenyLaunchModel,
} from './launchMafRowSynteny.ts'
import type { SubsequenceHost } from './openSubsequenceWidget.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type { NotificationSink } from '@jbrowse/core/util'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

/**
 * The display slice these items read, composed from the drag-menu items' own
 * slices so a plain literal can drive it.
 */
export type MafLaunchModel = SampleNavigationModel &
  MafSyntenyLaunchModel &
  SubsequenceHost & {
    shownRows: MafRow[]
    drawnRows: unknown[]
    coarseTierActive: boolean
    trackVisibleRegions: readonly VisibleRegion[]
  }

/**
 * Everything the drag-selection menu offers, over the visible window instead
 * (`visibleRowTargets` for the entries that open one locus).
 * The submenu is the function form, since naming per-species entries walks the
 * buffered region (`rowNavigationTargets`).
 */
export function mafLaunchMenuItems({
  session,
  model,
  view,
  pluginManager,
}: {
  session: MafSyntenyHost & NotificationSink
  model: MafLaunchModel
  view: LinearGenomeViewModel
  pluginManager: PluginManager
}): MenuItem[] {
  const subMenu = (): MenuItem[] => {
    const targets = visibleRowTargets(session, model)
    // The widget reads per-base sequence from the alignment file, which the
    // summary tier exists not to download.
    const regions = joinAbutting(wholeBaseRegions(model.trackVisibleRegions))
    const hint = model.coarseTierActive
      ? ZOOM_IN_FOR_BAND
      : regions.length === 0
        ? "no region in view is on this track's genome"
        : undefined
    return [
      zoomGatedItem(
        {
          label: 'View subsequences (visible region)',
          icon: NotesIcon,
          disabled: model.shownRows.length === 0,
          onClick: () => {
            openSubsequenceWidget(
              session,
              model,
              view.id,
              regions,
              model.shownRows,
            )
          },
        },
        hint,
      ),
      ...(targets
        ? [
            ...sampleNavigationItems(session, model, targets, pluginManager),
            ...mafSyntenyLaunchItems(session, model, targets, pluginManager),
          ]
        : []),
    ]
  }
  return [{ label: LAUNCH_LABEL, type: 'subMenu', subMenu }]
}
