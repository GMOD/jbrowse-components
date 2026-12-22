import type { LinearGenomeViewStateModel } from './model.ts'
import type { BpOffset as CoreBpOffset } from '@jbrowse/core/util/Base1DUtils'
import type {
  HighlightInput,
  HighlightType,
} from '@jbrowse/core/util/highlights'
import type { TrackInit } from '@jbrowse/core/util/tracks'
import type { SnapshotIn } from '@jbrowse/mobx-state-tree'

export interface BpOffset extends CoreBpOffset {
  coord?: number
  reversed?: boolean
  assemblyName?: string
  oob?: boolean
}
export type {
  ExportSvgOptions,
  TrackLabelMode,
  ViewTrackLabelMode,
} from '@jbrowse/display-kit/types'

export type { HighlightInput, HighlightType }

export interface NavLocation {
  refName: string
  start?: number
  end?: number
  assemblyName?: string
}

export interface VolatileGuide {
  xPos: number
}

// Adding a launch key means an entry in `lgvLaunchKeys` and a case in
// afterAttach's applyInit.
// #region initState
export interface InitState {
  /**
   * A locstring, or several separated by spaces to open a discontinuous view:
   * `'chr3:25,325,000-25,361,000 chr10:58,716,500-58,718,500'`. Multiple
   * regions are the only declarative way to frame something spread across loci
   * (a derivative allele against its sources, a gene's partners in a fusion) --
   * `regions` takes whole chromosomes, not intervals.
   */
  loc?: string
  // fractional zoom-out applied around `loc` for context (passed to
  // navToLocString's `grow`), e.g. 0.2 pads a region by 20% on each side.
  // Ignored without `loc`.
  grow?: number
  // whether a `loc` that is a searched name also opens the track the name was
  // found in. Defaults to true only when `tracks` is empty; a host that opens
  // its own tracks outside the launch says false here.
  showHitTrack?: boolean
  assembly: string
  // restrict a whole-genome view to these assembly refNames (whole
  // chromosomes), in the order given. Names resolve through the assembly's
  // aliases, and may be globs or `genome` (see selectNamedRegions).
  // Ignored when `loc` is set (which navigates to a single region instead).
  regions?: string[]
  tracks?: TrackInit[]
  tracklist?: boolean
  nav?: boolean
  // a string entry is a locstring or a JSON-encoded HighlightType (the URL
  // wire-format); programmatic callers (createViewState/session JSON) can pass
  // an object directly. Each entry lands on the session's highlight list
  highlight?: (string | HighlightInput)[]
}

// Plain persisted view props a launch spec may set beside the launch keys.
// Unlike InitState these need no resolution — they stay on the view snapshot,
// where MST restores and validates them natively.
//
// Every declared property of the view, derived, minus the init keys (which mean
// something else here: `tracks` is trackIds to open, not built track models)
// and the view's identity. Nothing is listed, so a property is settable from a
// spec — and type-checked — from the line that declares it.
//
// That includes `hideHeader`, `hideHeaderOverview`, `hideNoTracksActive`,
// `scalebarOnly`, `showCytobands`, `axis` and
// `showTrackOutlines`, which are settable from the menu and are most of what a
// figure or an embed wants to say. The partition reads the same set off the
// model at wrap time.
export type LinearGenomeViewLaunchProps = Partial<
  Omit<
    SnapshotIn<LinearGenomeViewStateModel>,
    keyof InitState | 'id' | 'type' | 'launch'
  >
>
// #endregion

export type LinearGenomeViewPanelInit = Omit<InitState, 'nav' | 'tracklist'> &
  LinearGenomeViewLaunchProps
