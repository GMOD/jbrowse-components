# @jbrowse/add-track-core

The file-format table the app and the CLI read wherever a file name has to say
what a file is, and the GenBank record and location parsers the GenBank adapters
and the text indexer share — no framework deps.

One entry per format: the filename regex that identifies it, the adapter type
and location field its config uses, and where its index or sidecar files sit.
`@jbrowse/core`'s `CorePlugin` turns an entry into the config the
`Core-guessAdapterForLocation` chain returns; `@jbrowse/cli`'s `add-track` turns
the same entry into a config plus the list of files to copy. The same table
picks a sequence file's adapter for `add-assembly`, `makeAssembly` and the
add-genome pane (`sequenceFormatOf`), the adapter `text-index --file` reads, and
which index files a selection pairs with which data file (`pairSelection`).
Core's assembly helpers import the table through the `./formats` subpath, so
they stay leaves.

The track type to draw each adapter with is not in the table — it is
`trackTypes.generated.ts`, written from the `#trackType` tag on each adapter's
config schema by `scripts/generateTrackTypeMap.ts`. `pnpm autogen` regenerates
it and `--check` fails on drift.

Adding a format is one entry here plus the adapter itself. Nothing else claims
it: core guesses an entry only when `pluginManager.hasAdapterType` says the
build has that adapter, so whether a format is available follows from the
plugins loaded rather than from a list somebody has to remember to edit. A
format the table cannot express is still added the old way, with
`addAdapterGuesser` — those run later in the chain and win.

`indexCandidates.ts` beside the table holds the other filename question both
sides ask: the names an index file might be under — htslib's `.csi`, Picard and
GATK's `reads.bai` beside `reads.bam`. Core probes those candidates over the
network in `detectIndexLocation`, the CLI with `existsSync` in `siblingSidecar`,
and neither spells the list itself.

`products/jbrowse-web/src/addTrackFormats.test.ts` is the check over all of it:
one filename per entry, compared between the app's guesser chain and the CLI.

This package carries no dependencies on purpose: `npm i -g @jbrowse/cli@next`
should install a CLI, not a copy of the app.
