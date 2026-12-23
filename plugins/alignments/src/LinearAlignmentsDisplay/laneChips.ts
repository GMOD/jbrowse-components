import {
  GROUP_LABEL_ICON_SIZE,
  GROUP_LABEL_INSET_X,
  HIDE_BUTTON_PX,
  TOGGLE_PX,
  chipWidth,
  groupSectionLabel,
  restoreSectionsLabel,
} from '@jbrowse/display-kit/groupLabelStyle'

import { laneExpandable } from './lanes.ts'

import type { AlignmentLane } from './lanes.ts'

export interface LaneChipHost {
  canSizeGroupHeights: boolean
  collapseSections: boolean
  featureNoun: string
  groupChipLabel: (label: string) => string
}

/**
 * The button beside a lane's name: restore a lane sized by hand or expanded to
 * the fit budget, else show the reads a cap it can raise clipped, so its
 * presence says hidden reads are reachable. One row per lane hides nothing, so
 * there it expands the lane into a stack, and goes icon-only: that track exists
 * to fit many groups on screen, and a word beside each covers every lane's left.
 */
export function laneHeightAction(
  {
    canSizeGroupHeights,
    collapseSections,
    featureNoun,
  }: Omit<LaneChipHost, 'groupChipLabel'>,
  lane: AlignmentLane,
) {
  const restores = lane.heightOverridePx !== undefined || lane.expanded
  if (
    !canSizeGroupHeights ||
    lane.collapsed ||
    !(restores || laneExpandable(lane))
  ) {
    return undefined
  }
  if (collapseSections) {
    return {
      restores,
      title: restores
        ? 'Collapse this group back to one row'
        : 'Expand this group into a stacked layout',
      text: undefined,
    }
  }
  return restores
    ? { restores, title: 'Fit group to view', text: 'Fit to view' }
    : {
        restores,
        title: `Show all ${featureNoun}s in this group`,
        text: `Show all ${featureNoun}s`,
      }
}

/**
 * Px the lanes' chip rows take from the content edge, for the axes to stand
 * past. The topmost chip on screen carries the first lane's band chips and the
 * restore button, and a scroll makes any lane the topmost, so those are counted
 * with the widest lane and a scroll never moves the axes.
 */
export function laneChipsWidth(
  host: LaneChipHost,
  lanes: readonly AlignmentLane[],
  bandLabels: (lane: number) => readonly string[],
  hidden: number,
) {
  const bands = (lane: number) =>
    bandLabels(lane).reduce((n, label) => n + chipWidth(label), 0)
  const restore = hidden > 0 ? chipWidth(restoreSectionsLabel(hidden), 0) : 0
  const widest = Math.max(
    0,
    ...lanes.map((lane, i) => {
      const action = laneHeightAction(host, lane)
      return (
        (i > 0 ? bands(i) : 0) +
        chipWidth(
          groupSectionLabel(host.groupChipLabel(lane.label)),
          TOGGLE_PX + HIDE_BUTTON_PX,
        ) +
        (action ? chipWidth(action.text ?? '', GROUP_LABEL_ICON_SIZE) : 0)
      )
    }),
  )
  return Math.ceil(GROUP_LABEL_INSET_X + bands(0) + widest + restore)
}
