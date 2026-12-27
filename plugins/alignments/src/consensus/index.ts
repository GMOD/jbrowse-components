import { lazy } from 'react'

import { getConf } from '@jbrowse/core/configuration'
import {
  addDisplayMenuItems,
  addViewMenuItems,
} from '@jbrowse/core/pluggableElementTypes'
import { LAUNCH_LABEL, launchTargetsMenuItem } from '@jbrowse/core/ui'
import {
  coarseStripHTML,
  getContainingTrack,
  getDialogHost,
} from '@jbrowse/core/util'
import { onTrackAssembly } from '@jbrowse/display-kit/foundationView'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import NotesIcon from '@mui/icons-material/Notes'

import { isLinearAlignmentsDisplay } from '../LinearAlignmentsDisplay/isLinearAlignmentsDisplay.ts'

import type { ConsensusDisplay } from './fetchConsensus.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { TrackConfigModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { Region } from '@jbrowse/core/util'

// plugin install() runs at startup, so a static import would put the dialog
// (and the MUI Slider it uses) in the first-paint bundle
const ConsensusSequenceDialog = lazy(
  () => import('./ConsensusSequenceDialog.tsx'),
)

// "Get" is dropped along with the flat placement: under the rubberband menu's
// "Launch" group the verb is already there.
const CONSENSUS_LABEL = 'Consensus sequence'

// The track menu's copy names the region it starts from, the way the synteny
// launch's two entries do: the selection is what the rubberband entry has and
// this one does not. Spelled out rather than built off CONSENSUS_LABEL, because
// `check-menu-labels` reads the docs' menu paths back off the source.
const VISIBLE_LABEL = 'Consensus sequence (visible region)...'

interface TrackLike {
  configuration: TrackConfigModel
  displays: readonly unknown[]
}

// Which track a consensus is called from changes the answer, so it is always
// named: launchTargetsMenuItem makes these the submenu under the entry, one
// open alignments track included. A track with none of its genome selected is
// left out.
function alignmentsDisplays(tracks: readonly TrackLike[], selected: Region[]) {
  const out: { name: string; display: ConsensusDisplay; regions: Region[] }[] =
    []
  for (const track of tracks) {
    for (const display of track.displays) {
      if (isLinearAlignmentsDisplay(display)) {
        const onTrack = onTrackAssembly(display)
        const regions = selected.filter(r => onTrack(r.assemblyName))
        if (regions.length) {
          out.push({
            name: coarseStripHTML(getConf(track, 'name')),
            display,
            regions,
          })
        }
      }
    }
  }
  return out
}

export default function ConsensusSequenceF(pluginManager: PluginManager) {
  // the view nests these under "Launch" itself, so no `group` here
  addViewMenuItems(pluginManager, 'LinearGenomeView', {
    menu: 'rubberBandLaunchMenuItems',
    // the regions are resolved here, where the items are built, rather than
    // inside onSelect's callback: the menu's onClose runs before that callback
    // and releases the selection, so a live read finds none and the entry does
    // nothing at all
    items: self =>
      launchTargetsMenuItem({
        label: CONSENSUS_LABEL,
        icon: NotesIcon,
        entries: alignmentsDisplays(
          self.tracks,
          self.getSelectedRegions(self.leftOffset, self.rightOffset),
        ),
        entryLabel: entry => entry.name,
        onSelect:
          ({ name, display, regions }) =>
          () => {
            getDialogHost(self).queueDialog(handleClose => [
              ConsensusSequenceDialog,
              {
                model: self,
                display,
                trackName: name,
                regions,
                handleClose: () => {
                  handleClose()
                  self.setOffsets()
                },
              },
            ])
          },
      }),
  })

  // The same dialog from the track menu, where a reader who has not already
  // drawn a rubberband can find it: the entry above exists only inside a menu a
  // selection opens, so it is reachable only by someone who knows it is there.
  // The visible region seeds the dialog's own region field rather than fixing
  // the call — the field is editable, and a window over the size guard opens
  // saying so.
  addDisplayMenuItems(pluginManager, 'LinearAlignmentsDisplay', {
    menu: 'trackMenuItems',
    group: LAUNCH_LABEL,
    items: self => ({
      label: VISIBLE_LABEL,
      icon: NotesIcon,
      onClick: () => {
        const view = containingLgv(self)
        const onTrack = onTrackAssembly(self)
        // Whole-base, as the rubberband entry passes: the dialog seeds its
        // Region field by way of `assembleLocString`, and a fractional
        // coordinate does not survive the parse back — the field opens red and
        // nothing can be fetched. Any pan or zoom leaves the view between
        // bases, so this is the ordinary case rather than an edge.
        const regions = view.visibleRegions.filter(r => onTrack(r.assemblyName))
        if (!regions.length) {
          return
        }
        // The VIEW, as the rubberband entry passes: the dialog's "Open as
        // variant track" shows what it added in it, and a display has no
        // `showTrack` to show it with.
        getDialogHost(self).queueDialog(handleClose => [
          ConsensusSequenceDialog,
          {
            model: view,
            display: self,
            trackName: getConf(getContainingTrack(self), 'name'),
            regions,
            handleClose,
          },
        ])
      },
    }),
  })
}
