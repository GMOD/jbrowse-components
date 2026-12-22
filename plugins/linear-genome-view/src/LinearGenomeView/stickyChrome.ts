import { VIEW_HEADER_HEIGHT } from '@jbrowse/core/ui'
import {
  LGV_HEADER_HEIGHT_VAR,
  VIEW_HEADER_HEIGHT_VAR,
} from '@jbrowse/core/util/hooks'

import { SCALE_BAR_HEIGHT } from './consts.ts'

export function stickyChromeTops({
  stickyViewHeaders,
  headerHeight,
}: {
  stickyViewHeaders: boolean
  headerHeight: number
}) {
  // undefined, not 0, when the chrome does not pin: readers use it to stay in flow
  const scalebar = stickyViewHeaders
    ? `calc(var(${VIEW_HEADER_HEIGHT_VAR}, ${VIEW_HEADER_HEIGHT}px) + var(${LGV_HEADER_HEIGHT_VAR}, ${headerHeight}px))`
    : undefined
  return {
    scalebar,
    pinnedTracks: scalebar
      ? `calc(${scalebar} + ${SCALE_BAR_HEIGHT}px)`
      : '0px',
  }
}
