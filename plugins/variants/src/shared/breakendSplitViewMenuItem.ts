import {
  getContainingTrack,
  getSession,
  viewAssemblyNameFor,
  withFeatureDetails,
} from '@jbrowse/core/util'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import {
  SHOW_BOTH_BREAKENDS,
  breakendLocKey,
  breakpointSplitViewId,
  hasBreakpointSplitView,
  launchBreakpointSplitView,
  linearGenomeViewOf,
  makeFindJunctionsNear,
  placesBothEnds,
} from '@jbrowse/sv-core'
import CompareArrowsIcon from '@mui/icons-material/CompareArrows'

import {
  SPLIT_VIEW_MIN_SPAN,
  isSvLaunchType,
} from '../VariantFeatureWidget/svLaunchType.ts'

import type { MenuItem } from '@jbrowse/core/ui'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { JunctionRecord } from '@jbrowse/core/util/svAlt'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

// What launching the dialog needs from the display it was invoked on.
// `IStateTreeNode`, never `IAnyStateTreeNode` — the latter resolves to `any` and
// silently stops checking `adapterConfig`.
interface BreakendLaunchSelf extends IStateTreeNode {
  // every fetched record naming another end, those in a hidden section included,
  // since a genotype cell of one can still be clicked
  cellData?: { junctions: readonly JunctionRecord[] }
  // what `makeFindJunctionsNear` queries to continue a chain past this record,
  // through the record predicates the display's own fetch sends
  adapterConfig: Record<string, unknown>
  filters: FieldPredicate[]
  // the record as the adapter holds it: the click's own carries no INFO, and
  // the junction walk reads its MATEID, EVENT and FILTER
  fetchFullRecord(feature: Feature): Promise<Feature>
}

/**
 * The "Show both breakends" row, launched from the full record the
 * clicked one names.
 *
 * Offered on a record that names another end, whatever its type. The display's
 * fetched junctions answer, since the click's own record carries no INFO, where
 * a `<TRA>` or `<DEL>` names its other end. A deletion, duplication or inversion
 * inside one chromosome has to be as long as the details panel asks.
 */
export function breakendSplitViewMenuItem(
  self: BreakendLaunchSelf,
  feature: Feature,
): MenuItem[] {
  const junction = self.cellData?.junctions.find(r => r.id === feature.id())
  const assemblyName = viewAssemblyNameFor(self)
  const type = feature.get('type') ?? ''
  const spansBothEnds =
    isSvLaunchType(type) &&
    !type.includes('breakend') &&
    junction !== undefined &&
    breakendLocKey(junction.own.refName) ===
      breakendLocKey(junction.mate.refName)
  return junction &&
    !(spansBothEnds && junction.end - junction.start < SPLIT_VIEW_MIN_SPAN) &&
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
  const host = containingLgv(self)
  const view = linearGenomeViewOf(host)
  const { trackId } = getContainingTrack(self).configuration
  const assemblyName = viewAssemblyNameFor(self)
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
      // with no view to copy tracks from, one view per callset, as the feature
      // widget opens
      stableViewId: breakpointSplitViewId(
        view ? view.id : `${host.id}_${trackId}`,
        assemblyName,
      ),
      defaultTrackIds: [trackId],
      callset: { trackId, filters: self.filters },
    })
  }
}
