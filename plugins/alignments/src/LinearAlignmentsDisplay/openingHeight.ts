import { getConf } from '@jbrowse/core/configuration'
import { clamp } from '@jbrowse/core/util'
import { MIN_BAND_HEIGHT } from '@jbrowse/core/util/bandHeight'
import {
  autorunOnReadyView,
  onDisplayedRegionsChange,
} from '@jbrowse/display-kit/displayAutoruns'
import { inJunctionReadingView } from '@jbrowse/display-kit/foundationView'
import { keyWindowsOf } from '@jbrowse/display-kit/keyWindows'

import { readRowsInWindows } from './keyWindows.ts'
import { featureSpacingForHeight } from './menus/compactnessPresets.ts'
import { PILEUP_HIDDEN_HEIGHT, PILEUP_SHOWN_HEIGHT } from './trackHeight.ts'

import type { ConfigSlotSelf } from './configSlotViews.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

interface OpeningHeightHost extends IStateTreeNode, ConfigSlotSelf {
  openingHeight: number | undefined
  openingHeightSettled: boolean
  heldPanelHeight: number | undefined
  showPileup: boolean
  facet: object | undefined
  markHeight: number
  layoutReady: boolean
  dataCurrent: boolean
  sections: { sections: readonly { pileupTop: number; maxY: number }[] }
  laidOutByGroup: Parameters<typeof readRowsInWindows>[0]
  trackVisibleRegions: Parameters<typeof keyWindowsOf>[0]
}

/** The track `rows` reads of `markHeight` fill under bands `pileupTop` tall. */
export function heightForRows({
  pileupTop,
  rows,
  markHeight,
}: {
  pileupTop: number
  rows: number
  markHeight: number
}) {
  const rowHeight = markHeight + featureSpacingForHeight(markHeight)
  return clamp(
    Math.ceil(pileupTop + Math.max(MIN_BAND_HEIGHT, rows * rowHeight)),
    PILEUP_HIDDEN_HEIGHT,
    PILEUP_SHOWN_HEIGHT,
  )
}

export function openingHeightViews(self: OpeningHeightHost) {
  return {
    /**
     * #getter
     * Whether the opening height is what sizes the track: in a view that draws
     * junctions across stacked panels, with one pileup showing and no height
     * set on the panel or the track.
     */
    get opensAtReadHeight() {
      return (
        inJunctionReadingView(self) &&
        self.heldPanelHeight === undefined &&
        getConf(self, 'height') === undefined &&
        self.showPileup &&
        self.facet === undefined
      )
    },
  }
}

export function openingHeightActions(self: OpeningHeightHost) {
  return {
    /**
     * #action
     * Decide the opening height from the bands and the reads on screen, not
     * the fetched ones, which reach half a screen past each side, at the size
     * the reads have unsqueezed by `fit`.
     */
    settleOpeningHeight() {
      // the last place's height bounds the bands, so it goes first
      self.openingHeight = undefined
      self.openingHeightSettled = true
      const [section] = self.sections.sections
      if (section) {
        const onScreen = readRowsInWindows(
          self.laidOutByGroup,
          keyWindowsOf(self.trackVisibleRegions),
        )
        self.openingHeight = heightForRows({
          pileupTop: section.pileupTop,
          rows: Math.min(onScreen, section.maxY),
          markHeight: self.markHeight,
        })
      }
    },
    /**
     * #action
     * Decide the opening height again once the regions now displayed load,
     * holding the current one until then.
     */
    reopenHeight() {
      self.openingHeightSettled = false
    },
  }
}

/**
 * Settle the opening height once per place, so a pan into deeper reads scrolls
 * them rather than moving the panels below. A track something else sizes when
 * its place loads is measured when that ends.
 */
export function installOpeningHeight(
  self: OpeningHeightHost &
    ReturnType<typeof openingHeightViews> &
    ReturnType<typeof openingHeightActions>,
) {
  onDisplayedRegionsChange(
    self,
    () => {
      self.reopenHeight()
    },
    'AlignmentsReopenHeightOnDisplayedRegions',
  )
  autorunOnReadyView(
    self,
    () => {
      if (
        self.opensAtReadHeight &&
        !self.openingHeightSettled &&
        self.layoutReady &&
        self.dataCurrent
      ) {
        self.settleOpeningHeight()
      }
    },
    { name: 'AlignmentsOpeningHeight' },
  )
}
