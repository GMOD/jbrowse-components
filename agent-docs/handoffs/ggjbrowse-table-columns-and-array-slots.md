---
name: ggjbrowse-table-columns-and-array-slots
description: "What is left after ggjbrowse's 2026-12-05 review round: the engine should give junctions their own region, ARRAY_SLOTS should be derived from the config schema, and three recommendations were parked or declined. Read before touching the alignments tables' region columns or ggjbrowse's display-config wrapping."
---

# ggjbrowse table columns and array slots

State on 2026-12-05: ggjbrowse `main` is pushed at `9b583e0`. Nothing in
jbrowse-components changed.

## Landed in ggjbrowse

- `junctions` and `arcs` carry `start_region` and `end_region`, counted from 1
  as `region` is, `NA` for an end in no region. `region` is where the row
  draws: its start's region, else its end's, else the first it crosses, so it
  is not always the start's.
- A junction's `chrom` is its start's contig, and `end_chrom` (once
  `endRefName`) is spelled the same way: the region's spelling where a region
  is on that contig, the file's otherwise.
- `junctions` and `labels` have no camelCase column left. Columns named by the
  file (`Name`, `AF`, `geneId`) keep the file's spelling.
- `connectors` keeps `region` and `end_region` with no `start_region`, on the
  reading that the engine always places a connector's start in its own region
  (`placeEnd`, `connectorFeed.ts`). Not probed beyond the bundled fixtures.

## Open, in order

- **Give the engine's junctions table its own `region`.** R recomputes it in
  `junction_region()` (`R/alignments.R`), restating `arcOwner`
  (`plugins/alignments/src/arcRegions.ts`). Add it in `junctionColumns`
  (`plugins/alignments/src/tables.ts`), then delete `junction_region()`. The
  engine commit and the ggjbrowse bundle rebuild go together, or the
  downstream canary goes red. Keep the engine's `startRegion`: a start
  outside every region is filed under another region, so `region` does not
  restate it.
- **Derive ggjbrowse's `ARRAY_SLOTS` from the config schema.** The hand list in
  `R/engine.R` had drifted (`types`, `noneOf`). Generate it from
  `website/static/schema/v5/config.json` when the bundle is rebuilt: the
  array-typed slots whose items are strings or numbers. The types sit under
  each slot's `if`/`else`. `oneOf` and `noneOf` are `frozen`, so the schema
  does not type them and they stay hand-listed.
- **Adapter configs skip the wrapping.** A config passed as `file` never goes
  through `json_arrays()`, so a one-file `bigWigs` or one-name `columnNames`
  is sent as a scalar. Read from the code, not probed.
- **A wrong-shaped filter raises a raw `TypeError`** (`r.forEach is not a
  function`): a plain-list `filter`, a string `rows$filter`, a number in
  `encoding$y$rules`. The schema accepts them and the reader crashes.
- `x[[NA_integer_]] <- value` on a result stops with "missing value where
  TRUE/FALSE needed" from `[[<-.jbrowse_result`'s `if (i >= 1)`.

## Parked or declined

- **Typed arrays through `joinTables` and the wire** (`packages/core/src/data_adapters/tables.ts`,
  `packages/tables/src/wire.ts` `numbers()`): parked. The 12% profile share
  and the integer-or-double `score` were reported by an earlier agent and not
  reproduced. Needs a bench on ada first.
- **Strand as `"+"`/`"-"`**: declined for now. The display config speaks 1/-1,
  so the table would disagree with the config that produced it.
- **A scalar lift in the config schema**: replaced by the derivation above. It
  would not reach the `frozen` predicate slots, and a bare string in an array
  slot is where the `jexl:` callback check runs.
- `show.legend = FALSE` is ignored with a warning, and `jbrowse_height()`
  refuses anything but a stack. Small; fix when in the file.

## Not checked

- R-CMD-check on Windows and macOS has not reported on the raw-byte transport
  or the renames since the push.
- The snake_case commit had no independent reviewer. Its evidence is the
  drawn layers being identical to the previous main over 24 multi-region
  reads and a full green suite.
