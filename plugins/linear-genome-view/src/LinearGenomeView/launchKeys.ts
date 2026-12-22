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
      'showCytobandsSetting',
      'colorByCDS',
      'showGridlines',
      'highlightsVisible',
      'labelsVisible',
      'trackSelectorType',
    ],
  },
)
