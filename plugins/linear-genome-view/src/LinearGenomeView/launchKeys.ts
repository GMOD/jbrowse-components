import { defineLaunchKeys } from '@jbrowse/core/util/withLaunchInput'

import type { InitState } from './types.ts'

// `bpPerPx`, `offsetPx` and the other legacy keys stay: share links carry them
//
// #launchKeys LinearGenomeView — the URL parameters page renders this list
// rather than restating it; each of these keys has its own `&param=` section
// there, which is why no description is attached here.
export const lgvLaunchKeys = defineLaunchKeys<InitState>()(
  {
    loc: { kind: 'launch' },
    grow: { kind: 'launch' },
    showHitTrack: { kind: 'launch' },
    assembly: { kind: 'launch' },
    regions: { kind: 'launch' },
    tracklist: { kind: 'launch' },
    nav: { kind: 'launch' },
    tracks: { kind: 'trackEntries' },
    highlight: { kind: 'launch' },
  },
  {
    passThrough: [
      'bpPerPx',
      'offsetPx',
      'highlightsVisible',
      'labelsVisible',
      'trackSelectorType',
    ],
    respelled: {
      hideHeader: { to: 'header.show', inverted: true },
      hideHeaderOverview: { to: 'header.overview.show', inverted: true },
      hideNoTracksActive: { to: 'emptyMessage.show', inverted: true },
      showCenterLine: { to: 'centerLine.show' },
      showCytobands: { to: 'cytobands.show', prerelease: true },
      showCytobandsSetting: { to: 'cytobands.show' },
      showTrackOutlines: { to: 'trackOutlines.show' },
      showGridlines: { to: 'axis.grid' },
      colorByCDS: { to: 'translation.frame' },
    },
  },
)
