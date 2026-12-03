---
name: tables
description: What contract do @jbrowse/tables and the R script export keep with ggjbrowse? The columnar rules, the static hosts, the bare-host bundle, the exported script, and the downstream canary.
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
- `recordEnds` gives where a contig of unknown length stops, a region at a time
  and decoding no sample.
- `byteLimit` and `spanLimit` refuse, naming the regions asked for; `rowLimit`
  refuses a read with no region, naming the table. A VCF's `samples` are counted
  before any is decoded. `heapLimit` refuses a
  VCF's records as they stream in, on an estimate of the heap they fill. A plain
  VCF is parsed whole first, so the limit comes too late for one.
- A limit's refusal is a `TablesLimitError`, whose `refusal` holds its `code`
  and measures. The bundle leaves it in `jbrowseRefusal`, which ggjbrowse
  reads in place of the message; a schema refusal from MST has no code yet.
- The header decides a column's shape, never the data: a VCF `Number=1` key is a
  value, any other an array per record, a flag a boolean. A region of biallelic
  sites then types `AC` as any other does.
- `info` and `attributes` sit beside the record table so a key never shadows
  `start`; a host that flattens prefixes a collision (`info_`, `attr_`). `CSQ`
  and `ANN` parse into `annotations` and leave `info`.
- One region is a locus, framed as the browser frames one: it fetches half a
  window either side, since that decides rows, and lists what touches the
  window. Several regions are displayed regions, read as one view, where a read
  crossing two is listed in each under one `key`, and a junction with a foot on
  none of them is not `shown` and keys no `junctionLegend` row, as the band
  leaves it out.
- A host passes `assembly` and the engine renames, or it names both `refName`
  and `originalRefName`. `readAs` says what was read. A mate's or SA tag's
  contig keeps the file's spelling, so it can read as interchromosomal.
- A split read joining two contigs is one `junctions` row whose end is on
  `endRefName` (equal to `refName` on every other row), the lesser name first,
  with `startFoot` and `endFoot` its pieces' feet. It has no span, so its
  `arcHeight` is 0: the display draws its dome half as tall as its feet are
  apart on screen, held at the band's reach, and a host draws it the same.
  `endRefName` keeps the SA tag's spelling, as a mate's contig does.
- An `arcTicks` row is the read-connection band's stem at a breakend whose
  partner is on another contig: `glyph.tickStemPx` tall, or the band's height
  (`arcScale.heightPx`) where that is less, from the baseline its arcs rise
  from, with a foot `glyph.tickFootPx` long along
  that baseline, running `foot` (1 forward, -1 back along the genome, the side
  its junction keeps) and stopping at its region's edge. `foot` comes from the
  array the display's tick reads, and `alignmentsGeometry.parity.test.ts`
  checks it against the drawn tick.
- `junctions` rows come by section, then the junctions within one reference
  before the joins between two, each the fewest reads first (`inPaintOrder`).
  The display paints region by region in that order, so across regions the
  rows' order is not the paint order: two arcs of different colors sharing a
  foot at a seam can stack the other way in a host. No test compares order
  across regions.
- `shown` is the one column the R geom obeys, so a caller who sets it back to
  true draws a junction the band left out, to its region's edge. A second column
  for the foot rule was declined.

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
- Measured bytes held per uncompressed byte, behind `cache.ts`' weights: BAI and
  CRAI 3.6x to 4.3x, TBI 1.0x to 3.9x, CSI 1.2x, VCF 9.4x, GFF3 2.0x. A working
  set wider than `limit` misses on every chunk of the next pass.

## The R script export

The linear view's **Export image...** set to **R** writes a script of one ggjbrowse
reader per track plus one `jbrowse_stack()` call (`rExport/rScript.ts`).

- **ggjbrowse is the product; the export is a doorway.** No in-browser R, and no
  Python or Vega-Lite output. The script holds no layers, scales or patchwork: an
  earlier exporter spelled every panel out and drifted from `autoplot()`.
- **The engine reads the config as written** (`getSnapshot`, defaults left out), so
  a setting the browser gains needs no exporter change. What ggjbrowse draws
  otherwise, and a `blob:` file R cannot reach, land in the script header.
- A display's default can differ in ggjbrowse, so a feature track exports its
  resolved `heightMode` and `height`. A variant track drawing no genotype rows
  reads through `jbrowse_features` (`recordsAsFeatureDisplay`).
- `width` is the view's pixels and the figure's size is its bands': a 2,500 px
  view saved 10 inches wide drew labels at 3 pt.
- `GGJBROWSE_VERSION` is a floor, since an exact pin stops every exported script
  the day ggjbrowse releases. Bump it to a release whose engine fixes reach a
  figure.
- Mark displays are not exported; they come back through one generic
  `geom_jbrowse_marks()` over `CoreGetEncodedLayers`, not a hand translator.
- `rScriptRun.ci.test.ts` runs each script and skips without R, except under
  `REQUIRE_R=1`. Drive the real app too: `blob:` files and aliases differ there.

## Who notices a break

- A change here fires no event downstream. `downstream-canary.yml` runs
  ggjbrowse's `check-against-jbrowse.sh` on every push to main and nightly.
- A display slot or jb2export flag rename reaches ggjbrowse without a red here:
  a closed schema drops an unknown key with a console line. After landing one,
  run its script with `JBROWSE_COMPONENTS=<this checkout>`.
