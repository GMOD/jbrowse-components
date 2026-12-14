import { defineLaunchKeys } from '@jbrowse/core/util/withLaunchInput'

import type { InitState } from './types.ts'

// The argument is `Record<keyof InitState, LaunchKeySpec>`, so a command this
// view interprets and nobody registered here is a compile error rather than a
// key that partitions as a typo.
//
// `bpPerPx`/`offsetPx` are v4's viewport spelling from before it was stored as
// a window, `showCytobandsSetting` its cytoband toggle, `colorByCDS` its frame
// coloring (the beta's `colorByFrame`, with `showAminoAcids`, now under
// `translation`), `showGridlines` its ruler grid, `highlightsVisible` and
// `labelsVisible` its per-view highlight toggles, and `trackSelectorType` a
// slot every v2.10–v4.3.0 view saved and nothing read. None is a declared
// property, so the partition would read them as typos; the model's own
// preProcessSnapshot converts or drops them, so a URL or saved spec naming
// them goes on working. Share links carry them, so they stay.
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
      'colorByFrame',
      'showAminoAcids',
      'showGridlines',
      'highlightsVisible',
      'labelsVisible',
      'trackSelectorType',
    ],
  },
)
