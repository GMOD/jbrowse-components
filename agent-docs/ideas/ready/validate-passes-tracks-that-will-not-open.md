---
name: validate-passes-tracks-that-will-not-open
description: "`jbrowse validate` says looks good to a saved track naming an unknown config, a display its track does not offer, or a track on another assembly than its view; the app drops the first two with a notice. `checkViewReferences` skips any entry without a `trackId`."
---

# jbrowse validate passes tracks that will not open

All of these print "looks good" (rechecked 2026-12-29):

- a saved track (`{ "type", "configuration", "displays" }`) with an unknown
  `configuration`, no `displays`, or a display type its track does not offer
- an authored entry (`{ "trackId", "type" }`) with `LinearAlignmentsDisplay` on a
  VCF, or a misspelt display type
- a track on another assembly than its view

`checkViewReferences` in
`products/jbrowse-cli/src/commands/validate/validateConfig.ts` skips an entry
with no `trackId`, which is every saved track, and does not walk a synteny view's
`levels[].tracks`. The manifest lists each track's `displayTypes`. Warn rather
than error where the config declares plugins.

A prototype of the trackId and display type checks flagged nothing in 167
committed configs. The assembly check was not prototyped: run it over the same
configs first, since a false alarm there costs more than the miss.
