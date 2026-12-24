import { defineLaunchKeys } from '@jbrowse/core/util/withLaunchInput'

import type { CircularViewCommands } from './types.ts'

// `tracks` splits per entry: a trackId or `{ trackId, ...display }` is a
// recipe `showTrack` opens, a built track snapshot is state MST restores.
// `trackSelectorType`, which every v2.10–v4.3.0 view saved, passes through to
// the preProcessSnapshot that drops it, and `bpPerPx` and `autoFit` to the one
// that reads a zoom from them.
export const circularLaunchKeys = defineLaunchKeys<CircularViewCommands>()(
  {
    assembly: { kind: 'launch' },
    regions: { kind: 'launch' },
    tracks: { kind: 'trackEntries' },
    autoDiagonalize: { kind: 'launch' },
  },
  {
    passThrough: ['trackSelectorType', 'bpPerPx', 'autoFit'],
    respelled: {
      hideVerticalResizeHandle: { to: 'resizeHandle.show', inverted: true },
      hideTrackSelectorButton: {
        to: 'trackSelectorButton.show',
        inverted: true,
      },
      disableImportForm: { to: 'importForm.show', inverted: true },
    },
  },
)
