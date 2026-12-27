import {
  getContainingTrack,
  getSession,
  withFeatureDetails,
} from '@jbrowse/core/util'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import {
  SHOW_BOTH_BREAKENDS,
  breakendLocKey,
  breakpointSplitViewId,
  getAssemblyName,
  hasBreakpointSplitView,
  launchBreakpointSplitView,
  makeFindJunctionsNear,
  placesBothEnds,
} from '@jbrowse/sv-core'
import CompareArrowsIcon from '@mui/icons-material/CompareArrows'

import { SPLIT_VIEW_MIN_SPAN } from '../VariantFeatureWidget/svLaunchType.ts'

import type { MenuItem } from '@jbrowse/core/ui'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { JunctionRecord, JunctionSource } from '@jbrowse/core/util/svAlt'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// What launching the dialog needs from the display it was invoked on.
// `IStateTreeNode`, never `IAnyStateTreeNode` — the latter resolves to `any` and
// silently stops checking `adapterConfig`.
interface BreakendLaunchSelf extends IStateTreeNode, JunctionSource {
  // what `makeFindJunctionsNear` queries to continue a chain past this record,
  // through the record predicates the display's own fetch sends
  adapterConfig: Record<string, unknown>
  filters: FieldPredicate[]
  // the record as the adapter holds it: the click's own carries no INFO, and
  // the junction walk reads its MATEID, EVENT and FILTER
  fetchFullRecord(feature: Feature): Promise<Feature>
}

function isShortInOneContig(
  { start, end, own, mate }: JunctionRecord,
  type = '',
) {
  return (
    !type.includes('breakend') &&
    type !== 'fusion' &&
    breakendLocKey(own.refName) === breakendLocKey(mate.refName) &&
    Math.max(end - start, Math.abs(mate.pos - own.pos)) < SPLIT_VIEW_MIN_SPAN
  )
}

/**
 * The "Show both breakends" row, launched from the full record the
 * clicked one names.
 *
 * Offered on a record that names another end, whatever its type. The display's
 * `junctionRecords` answers, since the click's own record carries no INFO, where
 * a `<TRA>` or `<DEL>` names its other end. A call inside one chromosome has to
 * be as long as the details panel asks, unless it is a breakend or a fusion.
 */
export function breakendSplitViewMenuItem(
  self: BreakendLaunchSelf,
  feature: Feature,
): MenuItem[] {
  const junction = self.junctionRecords.find(r => r.id === feature.id())
  const assemblyName = getAssemblyName(containingLgv(self))
  return junction &&
    !isShortInOneContig(junction, feature.get('type')) &&
    assemblyName !== undefined &&
    placesBothEnds(getSession(self), assemblyName, junction) &&
    hasBreakpointSplitView(self)
    ? [
        {
          label: SHOW_BOTH_BREAKENDS,
          icon: CompareArrowsIcon,
          onClick: () => {
            void withFeatureDetails(
              self,
              () => self.fetchFullRecord(feature),
              full => {
                launchFromFeature(self, full)
              },
            )
          },
        },
      ]
    : []
}

/**
 * Open the dialog on a resolved record, with the `findJunctionsNear` argument
 * that makes the dialog offer the whole chain of junctions rather than this one
 * record's two ends.
 */
function launchFromFeature(self: BreakendLaunchSelf, feature: Feature) {
  const view = containingLgv(self)
  const assemblyName = getAssemblyName(view)
  if (assemblyName && isAlive(self)) {
    launchBreakpointSplitView({
      session: getSession(self),
      view,
      assemblyName,
      feature,
      // these displays read the callset, so the dialog can offer to open the
      // whole chain of junctions rather than this one record's ends
      findJunctionsNear: makeFindJunctionsNear(
        self,
        assemblyName,
        self.filters,
      ),
      stableViewId: breakpointSplitViewId(view.id, assemblyName),
      callset: {
        trackId: getContainingTrack(self).configuration.trackId,
        filters: self.filters,
      },
    })
  }
}
