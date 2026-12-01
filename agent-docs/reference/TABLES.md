---
name: tables
description: "What contract does @jbrowse/tables keep with a host that draws a display itself (R through V8 in ggjbrowse)? The columnar rules, the static hosts, the bare-host bundle, the engine's caches, and the downstream canary."
audience: internal
kind: spec
---

# @jbrowse/tables

A display's data as columns, for a host that draws it with its own graphics
system ([ggjbrowse](https://github.com/GMOD/ggjbrowse) in R). Columns and
arguments are typed in `packages/tables/src/index.ts` and each plugin's
`tables.ts`. Names are an external contract: renaming one breaks ggjbrowse with
no compiler between them.

## The contract

> A table is the region's records in tidy form: every per-record field the
> file states is a column, every per-base field the display decodes is its
> own long table, and the display's decisions (row, color, section, fade)
> ride along as extra columns. JBrowse chooses what it adds, never which of
> the file's fields a host sees, and a host never re-parses a string the
> engine already parsed.

- No projection argument. CIGAR, `seq`, `qual`, MD, MM and ML stay out, since
  the engine decodes them. BAM and CRAM tags are the one exception.
- One mark kind per table, a row per mark. `color` is the scale's output, drawn
  as it is; `legend` and `ramps` key only what the tables paint. A stat the
  display runs on the main thread comes back as columns, and geometry derived
  from columns is the host's.
- Coordinates are 0-based genomic. An index column is a 0-based int32 into its
  table within one call, except `cells.row`, which names its row. A read's `id`
  is stable across calls.
- The display's config goes in and comes back resolved as `config`. A band or
  mark its `show` members hide comes back as empty tables.
- The engine refuses an args key or nested setting it does not take, and a
  setting it cannot serve. One the layout drops is named in `warnings`, so an
  empty table always means an empty region.
- A contig the file does not list gives empty tables and a `missingContigs`
  entry. `fileRegions` gives `hasData` null where the index cannot tell, and
  drops no contig.
- `byteLimit` (200 MB), `spanLimit` (10 Mb) and `rowLimit` refuse, naming the
  regions asked for.
- The header decides a column's shape, never the data: a VCF `Number=1` key is a
  value, any other an array per record, a flag a boolean. A region of biallelic
  sites then types `AC` as any other does.
- `info` and `attributes` sit beside the record table so a key never shadows
  `start`; a host that flattens prefixes a collision (`info_`, `attr_`). `CSQ`
  and `ANN` parse into `annotations` and leave `info`.
- One region is a locus, framed as the browser frames one: it fetches half a
  window either side, since that decides rows, and lists what touches the
  window. Several regions are displayed regions, read as one view, where a read
  crossing two is listed in each under one `key`.
- A host passes `assembly` and the engine renames, or it names both `refName`
  and `originalRefName`. `readAs` says what was read. A mate's or SA tag's
  contig keeps the file's spelling, so it can read as interchromosomal.

Where a table differs from the view on purpose:

- `frequency` is a mismatch's count over depth, and `fade` the display's byte,
  which `alignmentMarkAlpha` finishes at the host's px per bp.
- Reads and arcs are keyed apart. Merging was reverted: an arcs-only plot lost
  its key.
- A lane pair the file lacks fails the whole multi-way call.
- Every row is laid out (row caps are the view's), a categorical color deals
  afresh per call, and `auto` synteny fade has no latch.
- Comparative feet reach past the window for the host to clip, while `dotplot`
  trims a block at its frame. A connector's dip can run over later sections.

## The static hosts

A table runs the display's own views functions on a minimal MST model with no
session, view or autoruns (`wiggleStaticHost.ts`, `featureStaticHost.ts`,
`VariantTablesHost`, `AlignmentsTablesHost`, `MultiWayTablesHost`).

- A display's change lands in a table only when the host installs the views
  function it changed. The parity suites in `packages/tables/src/parity/` catch
  a miss, and nothing else runs these hosts
  ([ADR-262](../architecture-decision-records/adr-262-jb2export-stays-on-the-session-path.md)).
- A views function reads the host and earlier functions through `self` and its
  neighbors through `this`. An overridable member is read through `self` from a
  later function, or the override never applies.
- Read the host in one `runInAction` per phase. MobX caches a computed outside a
  reaction only inside a batch; unbatched, the layout ran twice per call.

## The bare-host bundle

- R's V8 has no event loop, `Intl` or Unicode property tables. A timer with a
  delay never fires, and `\p{L}` in any regex stops the bundle loading
  (`build-bundle.mjs` rewrites jexl's and throws if it is gone).
- A range starting past a file's end answers 416. The range cache refuses a 206
  naming an end before its start.
- `sideEffects` names `hostGlobals.*` and `bundle.*`; with `false`, esbuild
  drops the import that installs the globals. The output is printable ASCII,
  since control bytes in the inlined wasm broke R's Windows check.
- The cache pools are in `packages/tables/README.md`. Measured bytes held per
  uncompressed byte, behind `cache.ts`' weights: BAI and CRAI 3.6x to 4.3x, TBI
  1.0x to 3.9x, CSI 1.2x, VCF 9.4x, GFF3 2.0x. A working set wider than `limit`
  misses on every chunk of the next pass.

## Who notices a break

- A change here fires no event downstream. `downstream-canary.yml` runs each
  repo's `check-against-jbrowse.sh` (ggjbrowse, JBrowseR, jbrowse-anywidget)
  nightly and on a `v*` tag.
- A display slot or jb2export flag rename reaches ggjbrowse without a red here:
  a closed schema drops an unknown key with a console line. After landing one,
  run its script with `JBROWSE_COMPONENTS=<this checkout>`.
