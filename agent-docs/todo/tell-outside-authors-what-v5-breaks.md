---
name: tell-outside-authors-what-v5-breaks
description: "Three projects outside the plugin store break or lose something on v5: Taxonium, the jbrowse-sequence-search plugin and the BATTER database. Each needs a note naming the change, and nobody has been contacted."
metadata:
  area: plugins
  category: ready
  order: 6
  first_move: "draft the three notes below for Colin to read, and post none before he approves it"
---

# Tell outside authors what v5 breaks

Their code was run or read against v5 on 2027-01-02. Each note links the
[upgrade guide](https://jbrowse.org/jb2/docs/developer_guides/upgrading_v5).

- [ ] **Taxonium** (`theosanderson/taxonium`, open an issue).
  `taxonium_component/src/components/JBrowsePanel.tsx` passes `onChange` to
  `createViewState`, and v5 ignores it with a console warning, so panning
  JBrowse no longer moves the tree. The nearest replacement is `onPatch(state, ...)`
  from `@jbrowse/mobx-state-tree`: `onLocationChange` fires only once a pan
  settles. Try the handler on v5 before sending, since it skips every patch that is
  not a `replace`. The package is now `@jbrowse/react-linear-genome-view2` and
  needs React 19. They are on 3.1, so nothing breaks until they upgrade.
- [ ] **Sequence search** (`jonjoet/web-plugins`, open an issue). The plugin does
  not load: `src/jbrowse/ResultsAdapter.js` gives its `results` slot
  `defaultValue: null`, which becomes a `maybeFrozen` slot defaulting to
  `undefined`. Then `createStopToken`, `stopStopToken` and `checkStopToken` are
  gone: `src/widget/model.js` already holds an `AbortSignal` to pass as `signal`,
  and `ScanChunk.js` checks it with `checkAbortSignal`.
- [ ] **BATTER** (`1220142415/BATTER-Transcription-Terminator-Database`, issues are
  off, so find another address). `jbrowse-plugin/src/plugin.js` does not load: it
  extends `FeatureRendererType` and registers a `GlyphType`, and v5 has neither.
  This is a rewrite as a display. Check first whether plain track config now draws
  its strand colors and mirrored signal, which would be the better advice.

## Done when

Each box is ticked with a link to what was sent, or Colin has dropped it.
