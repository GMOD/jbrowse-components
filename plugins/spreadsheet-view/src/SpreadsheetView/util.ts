import { SimpleFeature } from '@jbrowse/core/util'
import { whenViewSettled } from '@jbrowse/core/util/whenViewSettled'
import { isAlive } from '@jbrowse/mobx-state-tree'
import {
  junctionEnds,
  navToSingleLevelBreak,
  pairedEndsLocString,
} from '@jbrowse/sv-core'

import { FLANK_BP, mateLocString, ownLocString } from './rowLocString.ts'

import type { GridRow } from './SpreadsheetModel.tsx'
import type {
  AbstractViewContainer,
  AssemblyHost,
  NotificationSink,
  SimpleFeatureSerialized,
} from '@jbrowse/core/util'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

/** Which loci of a row to show: both of a paired record's ends, or one alone */
export type RowEnds = 'both' | 'own' | 'mate'

/**
 * Show a row in the sheet's linear view, which the first row opens and later
 * ones move. A step taken while the view is still opening waits for it, and
 * only the newest moves it. A failure goes to the session's notifications.
 */
export async function openRowInLinearView({
  session,
  viewId,
  assemblyName,
  trackIds,
  row,
  ends,
  isNewest,
}: {
  session: AbstractViewContainer & AssemblyHost & NotificationSink
  viewId: string
  assemblyName: string
  trackIds: string[]
  row: GridRow & { feature: SimpleFeatureSerialized }
  ends: RowEnds
  isNewest: () => boolean
}) {
  try {
    const feature = new SimpleFeature(row.feature)
    const mate = junctionEnds(feature)?.mate
    const assembly = session.assemblyManager.get(assemblyName)
    const isKnown = (refName: string) =>
      assembly?.isValidRefName(refName) !== false
    const alone =
      ends === 'mate' && mate
        ? { refName: mate.refName, loc: mateLocString(mate) }
        : { refName: row.feature.refName, loc: ownLocString(row) }
    if (!isKnown(alone.refName)) {
      throw new Error(`${alone.refName} is not in ${assemblyName}`)
    }
    // a viral integration's mate, say, is on no contig of this assembly
    const pair = ends === 'both' && mate && isKnown(mate.refName)
    const view = (session.views.find(v => v.id === viewId) ??
      session.addView('LinearGenomeView', {
        id: viewId,
        assembly: assemblyName,
        loc: pair ? pairedEndsLocString(feature, FLANK_BP) : alone.loc,
        tracks: trackIds,
      })) as LinearGenomeViewModel
    await whenViewSettled(view, () => !isAlive(view))
    if (isAlive(view) && isNewest()) {
      if (pair) {
        const { displayName } = view
        // unlike a loc string, keeps the rest of each contig a zoom away
        await navToSingleLevelBreak({
          session,
          feature,
          assemblyName,
          stableViewId: viewId,
          windowSize: FLANK_BP,
          focusOnBreakends: true,
        })
        // the launch names the view for the record, over the reader's own name
        view.setDisplayName(displayName)
      } else {
        await view.navToLocString(alone.loc, assemblyName)
      }
      // undo can take back the launch's tracks and leave its view
      if (!view.tracks.length) {
        for (const trackId of trackIds) {
          await view.launchTrack(trackId)
        }
      }
    }
  } catch (e) {
    console.error(e)
    session.notifyError(`${e}`, e)
  }
}
