import { wholeBaseRegion } from '@jbrowse/core/util/blockTypes'
import { isSameAssemblyName } from '@jbrowse/core/util/tracks'

import { launchMafRowSynteny } from '../launchMafRowSynteny.ts'
import {
  navigationLocString,
  openSampleInNewView,
} from '../openSampleInNewView.ts'
import { selectionRegion } from '../openSubsequenceWidget.ts'
import { rowSpanAtY } from './mafHitTest.ts'

import type {
  MafSyntenyHost,
  MafSyntenyLaunchModel,
} from '../launchMafRowSynteny.ts'
import type { SampleNavigationTarget } from '../openSampleInNewView.ts'
import type { MafHitTestModel } from './mafHitTest.ts'
import type { ContextCoord } from './useDragSelection.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type {
  AbstractViewContainer,
  AssemblyHost,
  NotificationSink,
  TrackCatalog,
} from '@jbrowse/core/util'
import type { AssemblyNameResolver } from '@jbrowse/core/util/tracks'

/** What screening the reference's own rows out needs of the session. */
export interface RowTargetHost {
  assemblyManager: AssemblyNameResolver
}

/** A region in view, as the track menu's entries read it. */
export type VisibleRegion = Parameters<typeof wholeBaseRegion>[0] & {
  displayedRegionIndex: number
}

/**
 * The display slice these items read: the hit-test geometry plus the row lookup
 * and the id the launched view is keyed on. Structural, as `MafHitTestModel`
 * is.
 */
export type SampleNavigationModel = MafHitTestModel & {
  id: string
  rowNavigationTargets: (
    displayedRegionIndex: number,
    startBp: number,
    endBp: number,
    startRow: number,
    endRow: number,
  ) => (SampleNavigationTarget & { rowIndex: number })[]
  referenceAssemblyName: string | undefined
}

/**
 * The rows a drag selection covers that lead somewhere: each with the sample's
 * own locus under the selection, plus the selection itself in reference terms,
 * which the synteny launch reads the blocks back out of.
 *
 * The region is taken at the selection's start pixel, and the span is
 * `selectionRegion`'s: on a multi-region view a selection crossing a region
 * boundary clips to the region it began in, so the widget and these entries
 * name the same bases.
 */
export function selectedRowTargets(
  session: RowTargetHost,
  model: SampleNavigationModel,
  contextCoord: ContextCoord,
) {
  const { startX, endX, startY, endY } = contextCoord
  const left = model.view.pxToBp(Math.min(startX, endX))
  const right = model.view.pxToBp(Math.max(startX, endX))
  return rowTargetsOver(session, model, {
    // Literally `selectionRegion`, not a second span computed alike: it orders
    // the two edges on a reversed region and clips the right one into the
    // left's region.
    ...selectionRegion(left, right),
    displayedRegionIndex: left.index,
    ...rowSpanAtY(model, startY, endY),
  })
}

/** The rows a span leads to, and the reference span itself. */
export type RowTargets = ReturnType<typeof rowTargetsOver>

/**
 * The same list over every row, which the track menu offers: navigating to a
 * locus has chosen it. Each entry opens one locus, so a window holding several
 * regions lists the leftmost one on the track's genome, and one holding none
 * lists nothing.
 */
export function visibleRowTargets(
  session: RowTargetHost,
  model: SampleNavigationModel & {
    drawnRows: unknown[]
    trackVisibleRegions: readonly VisibleRegion[]
  },
) {
  const region = model.trackVisibleRegions.find(
    r => r.assemblyName === model.referenceAssemblyName,
  )
  return region
    ? rowTargetsOver(session, model, {
        ...wholeBaseRegion(region),
        displayedRegionIndex: region.displayedRegionIndex,
        startRow: 0,
        endRow: model.drawnRows.length,
      })
    : undefined
}

/** What both of the above are: a reference span, over a row range. */
function rowTargetsOver(
  { assemblyManager }: RowTargetHost,
  model: SampleNavigationModel,
  {
    displayedRegionIndex,
    refName,
    start,
    end,
    startRow,
    endRow,
  }: {
    displayedRegionIndex: number
    refName: string
    start: number
    end: number
    startRow: number
    endRow: number
  },
) {
  // The reference's own row leads nowhere new: a pangenome MAF carries the
  // reference as a sample. Compared through the assembly manager, since the
  // track and the sample can spell one assembly two ways.
  const targets = model
    .rowNavigationTargets(displayedRegionIndex, start, end, startRow, endRow)
    .filter(
      t =>
        !isSameAssemblyName(
          model.referenceAssemblyName,
          t.assemblyName,
          assemblyManager,
        ),
    )
  return {
    regionIndex: displayedRegionIndex,
    refName,
    startBp: start,
    endBp: end,
    targets,
  }
}

/**
 * "Open this species' own genome here", one submenu entry per row a drag
 * selection covers. A row contributes an entry only when its sample carries an
 * `assemblyName` (so there is a genome to navigate to) and it has aligned bases
 * in the selection — the menu is built from the data rather than listing dead
 * rows for every sample.
 */
export function sampleNavigationItems(
  session: AbstractViewContainer &
    AssemblyHost &
    TrackCatalog &
    NotificationSink,
  model: Pick<SampleNavigationModel, 'id'>,
  { targets }: RowTargets,
  pluginManager: PluginManager,
): MenuItem[] {
  function menuItem(target: SampleNavigationTarget, label: string) {
    return {
      label,
      onClick: () => {
        openSampleInNewView(session, model.id, target, pluginManager).catch(
          (e: unknown) => {
            session.notifyError(`${e}`, e)
          },
        )
      },
    }
  }

  return targets.length === 0
    ? []
    : [
        {
          label: 'Open aligned genome at the matching region',
          subMenu: targets.map(t =>
            menuItem(t, `${t.sampleLabel} ${navigationLocString(t)}`),
          ),
        },
      ]
}

/**
 * The comparison, beside the jump above: the reference against one aligned
 * sample as a two-row synteny view over the selection, ribbons cut from the
 * MAF columns — the same list read a second way.
 */
export function mafSyntenyLaunchItems(
  session: MafSyntenyHost & NotificationSink,
  model: MafSyntenyLaunchModel,
  { targets, regionIndex, refName, startBp, endBp }: RowTargets,
  pluginManager: PluginManager,
): MenuItem[] {
  const refAssembly = model.referenceAssemblyName
  return targets.length === 0 || refAssembly === undefined
    ? []
    : [
        {
          label: `Linear synteny view, ${refAssembly} vs`,
          subMenu: targets.map(target => ({
            label: `${target.sampleLabel} ${navigationLocString(target)}`,
            onClick: () => {
              launchMafRowSynteny({
                host: session,
                model,
                target,
                regionIndex,
                refName,
                startBp,
                endBp,
                pluginManager,
              }).catch((e: unknown) => {
                session.notifyError(`${e}`, e)
              })
            },
          })),
        },
      ]
}
