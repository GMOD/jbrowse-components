---
name: a-gene-search-with-several-places-resolves-false-in-silence
description: `view.navToLocString('TNNT3')` on hg38, where the name also hits a fix-patch contig, opens the search picker and resolves `false` with no throw or toast, and a spec's `loc` drops even the `false`; the row stays on chr1:1..1,678 and agents read it as "no gene search here".
---

# A gene search with several places resolves `false` in silence

In two Web agent runs on `jbrowse.org/ucsc/all.json`
(`~/agent-evals/2026-10-21-web-chrome-round4/tut-sonnet/tut-synteny-tnnt3-{2,3}.json`),
`jb.addView({ type: 'LinearSyntenyView', views: [{ assembly: 'hg38', loc: 'TNNT3' }, { assembly: 'hs1', loc: 'TNNT3' }] })`
left the hg38 row at `chr1:1..1,678` and put hs1 on TNNT3. A later
`await row.navToLocString('TNNT3')` on the hg38 row resolved without a throw
and did not move it. Both agents typed coordinates by hand, one concluding
that "hg38 has no gene-name search here".

hg38's trix index (`jbrowse.org/ucsc/hg38/trix/hg38.ix`) answers `tnnt3` with
chr11:1,919,552..1,938,702 and with `chr11_ML143358v1_fix` (`NW_021160004.1`),
two places. hs1 answers one.

The path:

- `navToLocString` (`plugins/linear-genome-view/src/LinearGenomeView/model.ts`)
  calls `handleSelectedRegion` (`searchUtils.ts`). A miss throws
  `SearchResultsNotFoundError` and one place navigates; more than one place
  from `distinctDestinations` goes to `showSearchResults`, which calls
  `model.setSearchResults(...)` and returns `false`. The row's
  `SearchResultsDialog` opens, and the view stays where it was.
- A spec row's `loc` goes through `navToInitLoc`
  (`LinearGenomeView/afterAttach.ts`), which reports only a throw, so the
  `false` is dropped and no toast says a choice is waiting.
- `jb`'s settle and `jb.sessionSummary()` report the open picker only as the
  generic `dialog` note ("a modal dialog is open over the app"), which names
  neither the query nor the places.

Fix:

- `navToInitLoc` warns when the search opened the picker rather than moving,
  naming the query and its places, so a spec's `loc` cannot stall unreported.
- `jb`'s `dialog` entry names a search picker as one, with its query and the
  locstrings of its rows, so an agent can navigate to the one it means.
- The help and tool description say `navToLocString` resolves `false` when it
  asked which place, beside the sentence on `showHitTrack`.
