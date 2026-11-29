---
name: tables
description: "What does @jbrowse/tables hand a host that draws a display itself (R through V8 in ggjbrowse)? The columnar contract, the bare-host bundle, the engine's caches, and the downstream canary keeping ggjbrowse, JBrowseR and jbrowse-anywidget current."
audience: internal
kind: spec
---

# @jbrowse/tables

A display's data as tables, for a host that draws it with its own graphics
system: the alignments display's reads on their pileup rows, with their
mismatches, gaps and coverage, each as columns (one array per field), which R
reads as data frames. [ggjbrowse](https://github.com/GMOD/ggjbrowse) is the R
package on it; ggbandage and ggtubemap do the same over bandage-core and
tubemap-core.

## Why tables and not a translator

The R exporter ([R_EXPORT.md](R_EXPORT.md)) re-derives the browser's rules in R: a
BigBed parser, the BED12 transcript shape, MAPQ bins, the category hash, the
insert-size band, the pileup packing, the mismatch walk. Each copy drifts from the
browser. A table is the browser's own answer, so that class of bug cannot happen.
A CRAM gives the tables its BAM gives, with no samtools.

## Publishing

`@jbrowse/tables` publishes with the rest through `publish.yml`'s trusted
publisher. Its npm tarball carries `dist/jbrowse-tables.js`, which ggjbrowse takes
releases from.

## The contract

> A table is the region's records in tidy form: every per-record field the
> file states is a column, every per-base field the display decodes is its
> own long table, and the display's decisions (row, color, section, fade)
> ride along as extra columns. JBrowse chooses what it adds, never which of
> the file's fields a host sees, and a host never re-parses a string the
> engine already parsed.

What follows from it:

- **No projection argument.** A table never takes a list of fields. CIGAR,
  `seq`, `qual`, MD, MM and ML stay out, since they are per-base and the engine
  decodes them into `gaps`, `mismatches`, `modifications` and `qualities`.
- **BAM and CRAM tags are the one exception, for now.** They arrive when binary
  transport makes them free, or when someone asks for one.
- **A GFF has no header**, so its attribute columns are the keys the region's
  records use; a host binding regions fills a missing column with NA, as it does
  for INFO.
- **A whole file is the same table with no region:** `fileRegions` lists the
  regions, `byteLimit` and alignments' `spanLimit` still apply, and `rowLimit`
  refuses a read whose largest table passes it.
- **`fileRegions` gives each contig's length and whether it holds data.** `end` is
  the length the assembly (when the call names one), the `@SQ` `LN`, the BigWig or
  BigBed chrom table or a VCF's `##contig` line states (a multi-wiggle's longest
  over its BigWigs), else 2^31-1, and `lengthKnown` says which. `hasData` is true
  where a CRAI or a BAI/CSI count shows reads, or where a tabix index or the
  parsed records name the contig; false where a CRAI shows none; null where the
  index cannot tell (a BAI counts 0 for an empty contig and an unindexed one
  alike, and a chrom table lists empty contigs). No contig is dropped.
- **A host flattens a name collision with a prefix:** ggjbrowse writes `info_type`
  and `attr_type`.
- **VEP's `CSQ` and SnpEff's `ANN` parse into `annotations`**, and their raw
  strings leave `info`.

Each table lives in the plugin whose code computes it, exported on a subpath:
`@jbrowse/plugin-alignments/tables` (`alignmentTables`,
`registerAlignmentsAdapters`), and `@jbrowse/plugin-sequence/adapters` for the
reference. A table function takes a plugin manager holding the adapters, so it
needs none of the plugin's displays, React or MobX state. Coordinates are 0-based
genomic; a `read` column is a 0-based index into `reads`.

Limits and shared behavior:

- A mismatch's `frequency` is its base's count over the depth there, not the
  worker's `mismatchFrequencies`, which is a display fade zeroed below a
  depth-dependent threshold. The fetch sends the display's own settings, but
  always asks for depth, which the display skips under `coverage.show: false`,
  so `frequency` holds there too while the coverage tables come back empty.
- A region over `byteLimit` (200 MB of compressed alignments by default) is
  refused off the index with an error naming the size, since a host holds the
  whole table in memory. A region spanning over `spanLimit` (10 Mb by default) is
  refused before anything is fetched: the coverage band holds every base of the
  span, so a sparse file read across a whole contig needs memory its compressed
  size doesn't show.
- A region whose reads stack deeper than the pileup's 65,534-row limit
  (`MAX_LAYOUT_ROWS`, the display's own bound on `maxRowsFor`, which keeps a row
  inside its `Uint16Array`) is refused with an error naming the limit, rather
  than returned with the reads past it laid over the rows above.
- A read's `id` is the record's own `feature.id()`, built from the worker's read
  keys, the same in every call; `read` indexes `reads` within one call, and a
  read's `name` is shared by its mates and supplementary segments.
- The coverage band's tables stop at the region's ends: the worker counts depth
  wherever its reads reach, which past the region is a partial count.
- A band or mark the display's `show` members hide (`coverage.show`,
  `pileup.show`, `pileup.mismatches.show`, `coverage.interbase.show`,
  `coverage.alleles.show`, `junctions.show`) comes back as empty tables.
  `pileup.mismatches.show: false` empties `mismatches` and `insertions` and drops
  the deletions from `gaps`, as the display's marks do; the skips and `clips` stay.

`@jbrowse/tables` composes the plugins' tables (`createTablesEngine`) and adds
`missingContigs` to each table, one per region: where the region's contig is not
one the file lists, the tables come back empty, as the browser draws such a track,
and its entry says so and names the file's contigs, so a host can tell a typo from
a quiet region.

- The comparative calls check each axis against the contigs the file lists for
  that axis's assembly (`getRefNames`): `synteny` returns `missingContigs` as
  `query` and `target`, `dotplot` as `x` and `y`, and `multiway` one entry per
  anchor region. `multiway` also refuses a `rows.kept` lane the file holds no
  sequence for, naming the lanes it has in the window.
- The engine refuses an args key the call does not take, naming it, so a host's
  misspelled or renamed key fails rather than drops; each call's key list is
  checked against its args type (`ArgKeys` in `src/index.ts`). The settings
  inside an arg are refused the same way, at any depth: `synteny` and `dotplot`
  read `view` through the view's own part types (`comparativeViewSettings`)
  once its v4.3.0 spellings are lifted, and `multiway` creates its `display`
  config inside `refusingUndeclaredKeys`.
- A BED, GFF or VCF lists only contigs holding records, so for those a contig of
  the call's sequence counts as the file's.
- `alignmentTables`'s `config` holds the four band objects resolved (`coverage`,
  `pileup`, `junctions`, `readConnections`), which decide which bands a host stacks,
  so the host composes the track from the config and restates none of its
  defaults.
- The engine also serves the colors a host should draw in (`alignmentColors`),
  read off the palette rather than copied.

**Every table returns `config` and every alignments mark its color.**

- `config` is the display's whole resolved config, every slot under JBrowse's own
  name, defaults included (`fullConfSnapshot`), from `alignments`, `features`,
  `wiggle` and `variants` alike. `multiway` returns its display's the same way;
  `synteny` and `dotplot`, whose settings live on a view rather than a config
  schema, return the view's settings with the defaults of the types the view
  holds them in, `encoding.color` and `encoding.opacity` as config objects.
- `alignmentTables` adds a `color` column, off the palette, to `mismatches`,
  `gaps`, `insertions`, `clips`, `coverage`, `alleleCoverage`, `interbaseCoverage`,
  `indicators` and `junctions`. It resolves a base through `effectiveBaseColors`,
  so under a `modifications` or `bisulfite` layer every base is the muted grey.
- `baseLegend` (empty while the bases are muted), `junctionLegend` (the junctions
  band's own strand and junction-kind key, over the junctions shown that touch the
  window, as `junctionInWindows` tests them, empty while the band is hidden) and `interbaseLegend` come back as `legend` does, each with its
  title, keying only what the tables paint.
- `junctions` has `level`, the `insertSizeAndOrientation` level a split junction's
  color paints, as the arcs table names it (`splitSameStrand`, `RL`, `LL`, `RR`;
  '' for a splice junction and a gapped deletion). `class` calls both inversion
  classes `inversion`; `level` tells them apart. A gapped deletion, a CIGAR `D`
  of 50 bp or more, is `class` `deletion` and `source` `gap`, a row apart from a
  split deletion on the same span.
- `junctions` has `shown`, true where the junction passes the `junction` filter
  fields (the browser counts a junction whose motif it never read as canonical),
  `arcHeight` (`junctionArcHeightFraction`), `strokeWidth`
  (`junctionStrokeWidth`, in px) and `opacity` (`junctionOpacity`). `alleleCoverage` has `shown`, true where the
  allele's share of the depth passes `coverage.alleles.filter`, the coverageSnp
  shader's test.
- `junctions` has `band`, the band the junction's arc draws in: `coverage`, over
  the histogram, or `junctions`, the arcs' own strip (`junctionBandOf`, off the
  display's `junctionsStripKeysByGroup`). Under `junctions.placement: 'auto'` the two
  mix. A junction `shown` false names the band its placement gives every
  junction, and `coverage` under `auto`.
- `readPitch` gives the read height (`pileup.mark.height`) and the gap below a read
  (`featureSpacingForHeight`). Under `heightMode: 'fit'` the browser squeezes the
  pitch to the track's height, which is the host's.
- `connectors` holds each connector the pileup draws (always under
  `unit: 'chain'`, else under `pileup.connectors.show`), the display's own
  `connectorsByGroup`: the straight-line pass's pairs, straight whatever
  their shape (`linePassInstance`), and the connector mark's, each placed by
  the feed the mark draws from (`connectorInstance`). A section on one row
  draws no straight line, so it lists none. Each has both ends'
  positions, rows and regions, the connection's arc color at its `opacity`,
  the stroke `width` in px, its `kind` (`straight`, `curve`, `bow`,
  `elbowAlongRow`, running along `row` and turning at `end`,
  `elbowAlongEndRow`, turning at `start` and running along `endRow`, or
  `loop`), the `dip` in px a curve or loop draws (0 for a bow or an elbow), `strand`,
  `endStrand` and `leading`, which set the way each end's curve leaves its
  read, `arrow` for a loop's arrowhead, and `key`/`mateKey` naming the two
  reads in `reads`. A junction through regions not shown is drawn solid like
  any other, in the `readThroughHidden` neutral in place of its class color,
  and keys its own `arcLegend` row ("Split read (skips parts aligned outside this view)") in
  place of its class row, so its `color` marks it and no column does. The
  tables key connectors through the display's own `connectorKeyInWindows`, so
  the rows match the display's.
  `alignmentConnectorCurves` places the curves at a host's `pxPerBp` through
  the mark's own placement (render-core's `connectorPlacement`), returning
  each cubic's two control points in bp and rows and the arrowhead's arms, so
  a dip flattens as the figure zooms out, as the display's does.
- A `dip` is the one the display draws scrolled to its end with its content
  taller than its track: at most half the room between the lower row's center
  and the bottom of the sections as the display stacks them, each band stack
  over its rows (`flooredBend`, `sectionDipFloor`). Only the last
  section's curves end above its rows: a curve in an earlier section can run
  over the sections below, as the display draws it. A host stacking the
  sections as separately clipped panels must let connectors run past a panel's
  bottom, and ends its y axis at the bottom of the last section.
- Under `unit: 'chain'`, `overlaps` holds the spans
  where two of a chain's reads both align, each in its kind's color: the strong neutral
  where a split or supplementary segment is one of the two, the faint one where
  only two mates are. Under `pileup.collapsed` on a faceted display, each
  section lays its reads on row 0 and `overlaps` holds its depth tint, one
  span per read past the first covering a stretch, as the display draws it. The display draws no overlap below a 3 px read
  (`shouldDrawOverlaps`), so there `overlaps` comes back empty. Where the tables
  return an overlap, `legend` ends with the display's row for each kind drawn,
  "Split segments overlap here" and "Mates overlap here".
- The tables run the display's own layout views (`pileupLayoutViews.ts`:
  `facetLayoutViews`, `groupLayoutViews`, `pileupLayoutViews`,
  `connectorViews`) on their static host, so a read's row and section, the
  connectors are the display's. What a viewport adds
  stays the view's: the row caps that split a track's height between
  sections, a lane's coverage-only chevron and a dragged lane size. The tables
  lay every row out.

**A table takes the display's own config and answers what the display draws with
it.** `alignmentTables` takes `display`, the `LinearAlignmentsDisplay` config as a
track's `displays` entry writes it, resolves it through the display's config
schema, so the schema's defaults are the table's, and runs the display's pipeline:
the worker filters and fetches under `encoding.color`, the main-thread bake and
classification (`applyReadColorsByGroup`) paint each read, and the display's own
key (`getReadDisplayLegendItems`) comes back as `legend` with `legendTitle`.

- Each read carries its painted `color` as `#rrggbb` and its `level`, the value
  `encoding.color.scale.domain` names it by (`-1`, `RL`, `short`, a MAPQ, a tag's
  value, `''` for none).
- A host draws `color` as given and keys the legend off `legend`, so a scheme the
  browser gains paints in R with no port.
- A color bar the display keys (a linear tag or MAPQ ramp, base quality) comes
  back in `ramps`.
- A host has no assembly manager, so where a file spells a contig another way than
  the reference does, it names both: `region.refName` for the file and
  `region.originalRefName` for the reference, as the browser's renamed regions
  carry it.

**Or it passes the assembly, and the engine renames.** Each region table
(`alignments`, `features`, `wiggle`, `variants`) and `sequence` take `assembly`, an
assembly config as a config's `assemblies` entry writes it, shorthand included
(`{ name, uri, refNameAliases: { uri } }`):

- `@jbrowse/tables` (`src/assembly.ts`) expands it with core's own
  `expandAssemblyShorthand` and `expandSidecarShorthand`, reads the alias file, and
  maps every alias to its canonical name with `buildRefNameMaps`, once per
  assembly.
- It then renames each region as `renameRegionsIfNeeded` does: `refName` to the
  name the file's `getRefNames()` lists for that contig, and `originalRefName`,
  unless given, to the sequence file's.
- The assembly's sequence stands in for `sequenceAdapter` where the call names
  none, so a CRAM decodes against it.
- `features` translates a CDS naming no `transl_table` by its contig's code in
  the assembly's `geneticCodes` or `geneticCodesLocation`, through core's
  `lookupGeneticCodeId` as the display does per region; a call's
  `geneticCodeId` overrides it.
- Each table returns `readAs` (`refName`, `originalRefName`, one per region), the
  names it read under. A host labels the rows with the name it asked for.
- `regions` lists the assembly's contigs as its sequence file names them.
- A host matching a contig name to a file's goes through `canonical`: `fileRegions`
  and `regions` give each contig's canonical name in `canonical` (`refName` itself
  under no assembly), and `canonicalNames({ assembly, refNames })` returns
  `{ refName, canonical }` for names a user typed, through the alias file and in
  any case, an unknown name as given. `refNames` may be one string, as R's
  `auto_unbox` sends a single name. ggjbrowse finds a bare contig name (`12` for a
  file spelling it `chr12`) this way, as the engine renames a locus.

Only the requested regions are renamed: a mate's or SA tag's contig keeps the
file's spelling, as `REFNAME_NAMESPACES.md` describes for the browser.

A setting the table cannot serve is refused with an error:

- A facet that hides every section holding reads is refused, so an empty table
  always means an empty region.
- With no assembly, coloring by the mate's contig takes each contig's name hash,
  where the browser takes the assembly's own contig order.

**One region is a locus, framed as the browser frames one.** The browser shows a
locus as a window into its whole contig and fetches half a window either side of
it (`bufferedVisibleRegionsOf`), which decides a feature's or read's row and a
variant display's rows and key. The engine frames a one-region read the same way
(`displayedRegionsOf`: the contig's length from the call's assembly, else its
sequence adapter, else a locus's width past it), and each linear table fetches
and lays out over the window and its margin (`windowFetchRegions`), then lists
what touches the window:

- `features`: the features touching it (`onScreenFeatureIds`) and those whose
  label the window shows, each with every mark of its glyph, so every
  `feature` and `subfeature` index names a listed row; `truncated` counts only
  those touching it.
- `wiggle`: the bins and marks touching it, and on a line the bin either side
  it joins to, so a line reaches the window's edges.
- `variants`: the records in it, with their cells.
- `alignments`: the reads touching it and the reads a listed connector joins
  to them, which the display draws partly off screen, with their marks, so
  every `key`, `mateKey` and `read` names a listed read; the connectors,
  overlaps, arcs and ticks reaching into it. Connectors and arcs are placed
  in the contig, the arcs over the reads fetched. `junctions` lists every
  junction the reads fetched give, the margin's included, while
  `junctionLegend` keys only those touching the window.
- A refusal names the regions asked for: `byteLimit` counts the bytes fetched,
  the margin's included, and `spanLimit` the span asked for.

Several regions are the view's displayed regions themselves, as the browser
shows several loci, so each fetches itself.

**Several regions read as one view.** `alignmentTables` and `variantTables` take
`regions`, as the feature and wiggle tables do, and read `region` as
`regions: [region]`:

- Every index and key column (`region`, `read`, `variant`, `key`, `row`) is a
  0-based int32, except the variant tables' `cells.row`, which names its row as
  `rows.name` does. A call with one region names region 0 in every row.
- A read crossing regions is listed in each, under one `key` and on one `row`, from
  the display's multi-region layout (`buildLaidOutPileupMap`). A per-read table's
  `read` points at that region's copy.
- The engine clips each coverage table to its region, and `coverageScale` pools
  every region into one depth axis.
- `sections` is the union over the regions, in stacking order.
- `junctions` merge once over the regions (`mergeJunctions`), with `refName`, and
  `startRegion` and `endRegion` naming the region holding each foot, -1 where none
  does.
- An arc is listed once, under the region holding its near foot, with `startRegion`
  and `endRegion`. A tick or a chain's line is listed in each region whose reads
  give it.
- `variants` lists a record once per region it falls in, under one `key`, and
  `cells.variant` indexes the joined table. `rows` and `bands` are one set for
  every region.
- `spanLimit` and `byteLimit` apply to the regions' sum, and `byteLimit` does in
  the feature tables too (`byteGatedFetchRegions`).
- `warnings` names each setting the layout drops without an error, such as a
  column sort with no `pos`, a sort across contigs or held by no region with reads,
  a sort or `pileup.softclips` under `unit: 'chain'`, and a sort of sections
  collapsed to one row.

Beside the reads come the marks the display draws on them, each as the worker
ships it:

- `insertions` (position, length, sequence, read) and `clips` (position, length,
  `soft` or `hard`, read).
- `junctions`, the skips merged as the junctions band merges them (start, end,
  supporting-read count, strand off the reads' tags or the splice motif, and the
  motif where the region's sequence covers both ends), every junction down to a
  single read, with `shown` marking the ones the display's `junction` filter fields
  keep.
- `alignmentColors` names the insertion, soft-clip and hard-clip colors beside the
  rest.
- A mismatch, gap, insertion or clip carries `fade`, the worker's own frequency
  byte: its share of the depth at its site, zeroed below the display's
  depth-dependent threshold, which is what the pileup fades a sub-pixel mark by
  (the shaders' `frequencyAlpha`: `width + fade * (1 - width)` for a mark under a
  pixel wide), so a host can fade sequencing errors as the display does without
  porting the threshold. `alignmentMarkAlpha` finishes the fade at the host's px
  per bp (below).

The display's `pileup.bases` and `modifications` objects select its per-base layer
the same way `encoding.color` does:

- Under `encoding: { color: 'modifications' }` the reads' base modifications come
  back as `modifications` (position, read, type code and name, probability, whether
  the call says the base is unmodified, and the color and opacity the display
  paints it at), the reads take the layer's pale strand tints, and the key gains the
  modification rows.
- Under `encoding: { color: 'baseQuality' }` each aligned base comes back in
  `qualities` (position, read, Phred score, and the ramp color the layer paints it),
  `ramps` holds the quality bar, and `legend` keys a base with no score (255, the
  plain read fill) as `Base quality unavailable`.

`referenceSequence` reads a region's bases through the assembly's sequence
adapter, for a host drawing them under a pileup; the bundle serves it as
`jbrowse.sequence`.

The coverage band's stacks come back as the worker packs them for the display,
decoded through alignments-core's own segment readers, so a host stacks what the
display stacks:

- `alleleCoverage`: each mismatch position's alleles as fractions of its bar,
  `from` and `to`, with the `depth` there; empty while
  `config.coverage.alleles.show` is false.
- `modificationCoverage`: each modification state's share, in its color and opacity.
- `interbaseCoverage`: each position's insertions, soft clips and hard clips
  stacked in that order, `from` and `to` in reads, with `indicators` (the positions
  whose events pass the display's share of the local depth, and the most common
  `type` there). The display draws neither while `config.coverage.interbase.show`
  is false.

**`alignmentMarkAlpha` draws a mark as the pileup does at a host's zoom.** A host's
px per bp depends on its figure, so the host calls it once per figure with the
marks' columns, and the engine runs the shaders' generated twins:

- **In:** `pxPerBp`, a finite number of at least 0, and any of `insertions`
  (`length`, `fade`), `deletions` (`length` in bp, `end - start` of a gap whose
  `type` is `deletion`, `fade`, and optionally `visibleLength`, the bp of it
  inside its region, `length` when left out), `mismatches` (`fade`, `quality`, the Phred
  score, 255 where the read has none) and `clips` (`fade`).
- **Settings:** `featureHeight` (`readPitch.featureHeight`), `fadeLowFrequency`
  (`config.pileup`'s) and `mismatchOpacity`
  (`config.pileup.mismatches.encoding.opacity`, as a config writes it). Each one
  left out takes the pileup config's default: a 7 px read, `true` and the
  quality fade from 0.1 at Q5 to opaque at Q20.
- **Columns:** a column may be a number, read as one mark, as R's jsonlite unboxes a
  one-row table. The call refuses a missing column, naming it, and a table whose
  columns differ in length. `mismatches.quality` may be left out while
  `mismatchOpacity` is a constant (`1` draws every mismatch opaque).
- **Out:** `insertions.widthPx` and `insertions.alpha`, `alpha` for `deletions`,
  `mismatches` and `clips`, `deletions.labelAlpha` (its length label's) and
  `mismatches.letterAlpha` (its base letter's), one per mark in the order given.
  `widthPx` is in px; each alpha runs from 0 (not drawn) to 1.
- An insertion is `insertionBarWidthPx` wide, and its alpha is `insertionSizeAlpha`
  times, for one shorter than `LONG_INSERTION_MIN_LENGTH` (10 bp),
  `frequencyFadeGate` over `pxPerBp` squared.
- A deletion's alpha is `sizeAlpha` of its width in px times `frequencyFadeGate`
  over that width squared. Its `labelAlpha` is `labelFadeOpacity` of
  `visibleLength` in px against the width its digits need, and 0 on a read under
  `MIN_HEIGHT_FOR_TEXT`.
- A mismatch's alpha is `qualityFade` times `frequencyFadeGate` over `pxPerBp`, and a
  clip's is that gate alone. A mismatch's `letterAlpha` is `qualityFade` alone, 0
  under `MIN_QUALITY_LETTER_OPACITY`, where the display writes no letter.

The bundle serves it as `jbrowse.alignmentMarkAlpha`, beside `variantDensityAlpha`.

`coverageScale` is the band's depth axis as the display autoscales it: `domain`
over every shown section's visible depths under `coverage.encoding.y` (fence, rules,
bounds, nice rounding, a log scale floored at one read), its `type`, the
`symlogConstant` it resolves from that domain, and the `ticks` the display labels
at `heightPx`, the px it draws the band at: `coverage.height` bound against the
track, or with the pileup hidden what the strips leave of a section's slot. Every
section shares it.

`bandStack` is where each band sits: `key` lists the bands a section stacks above
its pileup, top to bottom as the display orders them (`laneBandOrder`), and
`heightPx` the px each reserves, pooled over the sections as `arcScale` is. A
strip listed before `coverage` sits above it with its arcs rising from its floor
(`placement: 'above'`). A junctions strip listed after `coverage` hangs its arcs
from its top; the read-connection band says which way its arcs go in
`arcScale.reverse`. A band reserves 0 px where it is hidden, has nothing to draw,
or draws over the coverage band, which `arcScale.band` and `junctions.band` then
name.

`glyph` gives the px the band draws in: the triangle's width and height,
`coverageInset` (the label room the band keeps at both ends, inside which the depth
axis runs) and `interbaseTop` (where the histogram starts below the band's top, at
the triangle's tip). A stack of N reads hangs N / `domain[1]` of half the depth
area, in px, whatever the axis type. `glyph.label` gives the pileup's text rules:

- `minHeight`: the read height in px below which no label draws.
- `minPxPerBp`: the px per bp below which no mismatch letter, small insertion's
  `(N)` or clip summary draws (`MIN_PX_PER_BP_FOR_TEXT`).
- `digitPx`: a digit's width in px at the read height.
- `fadeLo`, `fadeHi` and `fadeFloor`: a size label draws once its feature spans
  `fadeLo` times the label's width, at `fadeFloor` opacity, and reaches full
  opacity at `fadeHi` times.

The display's `sort` object (a whole-window order, or a column sort over `pos`) lays
the rows out as the display does, through the display's own `sortOf`; a column sort
may leave out `refName`, which then means the region's, and may name the contig as
the reference spells it (`originalRefName`). Under `encoding: { color:
'mateRefName' }` the palette is dealt in the assembly's contig order, `refNames`
spelled as the file spells them, or the file header's order where a host passes
none.

The display's `facet` object (`field`, `sort`, `hidden`) splits the reads into
stacked sections as the worker partitions them for the display, ordered by
`orderedGroups` under the facet's `sort`, each laid out on its own:

- Every table carries a `section` column, the section's label, and `sections` lists
  `key` and `label` in stacking order. Ungrouped, there is one section labelled
  `''`, as there is for a faceted region with no reads.
- A `read` column indexes the joined `reads`, across sections.
- The read colors and their key pool over the sections, as the display's do, so one
  key serves every section.

Under `readConnections` (`'arc'` or `'cloud'`) the read-connection band comes back
from the display's own arc pass (`collectArcs`, then `resolveArcsByGroup`), run
over every section at once as the display runs it:

- `arcs`: each mate-pair or split-read connection's feet (`start`, `end`, the near
  foot first, so `start` can lie right of `end`), `shape` (`arc`, `flat`,
  `flatSplit`, `unplaced`), `level` (the `insertSizeAndOrientation` level whose
  color it paints, a split read's that of its pair twin), `class` (a split read's
  `junction.class`, `''` for a pair), and the `color` and `opacity` the band paints
  it in.
- `y` is where the band plots it in bp: an arc's genomic radius, or the read cloud's
  |TLEN| with the display's ±8% jitter. `span` is the distance itself, and
  `arcSpanMax` the read cloud's y domain.
- `support` is the reads behind it, and `width` the stroke in px from the shader's
  own `linkStrokeWidthPx` over `arcStrokeScale`, past its 1.5 device px antialiasing
  floor, which is the GPU's concern and not the host's.
- `arcTicks` are the interchromosomal ticks, with the contigs each reaches.
- `arcLegend` and `arcLegendTitle` are the band's key. Every member of
  `readConnections` acts as it does in the display.

A host has no assembly, so a split read whose SA tag spells its contig another way
than the BAM does reads as interchromosomal.

`@jbrowse/plugin-features/tables` (`featureTables`) does the same for a feature
track. It takes the `LinearBasicDisplay`'s config as a track's `displays`
entry writes it and a `bpPerPx`, runs the feature worker, then the display's
own layout under its `heightMode` and `height` (the fit ladder,
`featureBandViews`), color resolution (`resolveMapColors`) and label placement
(`forEachDisplayLabel`). Under the default `fit` the table gives up the labels,
isoforms and row height the browser gives up to fit the track; `heightMode:
'grow'` places every feature at full size:

- `features`, one per top-level feature on its laid-out row (`top`, `bottom` in the
  display's px), and `subfeatures`, a gene's transcripts.
- `rects`, `lines`, `chevrons` and `arrows`, the glyph's primitives in their
  resolved colors. A chevron or arrow comes back only where the display draws one
  at this zoom (`chevronGridWindow` with `chevronHalfHeightPx`, and `arrowDraws`),
  a chevron with the `halfHeight` it flattens to in its box, and `glyph` gives
  the px sizes they draw at.
- `labels`, each name, description and transcript label the display shows at this
  zoom, placed by its rule, with `position` in bp. A feature crossing several
  regions gets its labels once, under the first region showing them, since one
  `forEachDisplayLabel` call over every region de-duplicates them as it does in the
  display.
- A gene's marks (`rects`, `lines`, `chevrons`, `arrows`, `aminoAcids`) name the
  transcript they draw in `subfeature`, an index into `subfeatures`, -1 for a
  feature's own mark. The worker stamps each child's primitives with the child's
  ordinal, which `featureTables` matches to the child's entry.
- `attributes` and `subfeatureAttributes`, the fields the file states for each
  feature and transcript, a column per key aligned to them, and `attributeFields`,
  each key's `type`, `number` and `description` (`featureAttributeTables`). A GFF3's
  column-9 keys come as the file writes them (`Gff3Feature.fileAttributes`), so `ID`
  and `Name` sit beside the table's own `id` and `name` rather than lowercased onto
  them, each a `String`, a list where the spec lets the key list several or a
  record does. Only a GFF3 declares `source`, `score` and `phase` as its columns. A
  BED or BigBed takes its autoSql's types (`getAutoSqlFields`). Keys JBrowse gives a
  feature or decodes into its glyph (`start`, `blockSizes`) stay out.
- `legend` and `legendTitle`, the color field's key (`featureColorKey`, the
  display's own), and `ramps`, a ramp's color bar, shaped by `colorKeyTables` as the
  variant tables shape theirs, less the `section` column.
- `sections`, under the display's `facet`: each section's `key`, `label`, and `top`
  and `height` in px, its chip row included, in stacking order. Each feature names
  its section's `label`, and a section `facet.hidden` lists leaves every table.
  Ungrouped, one section labelled `''` spans the track.

`@jbrowse/tables` installs the BED, GFF3 and GTF plugins, which register adapters
and nothing else, and registers `FromConfigAdapter`
(`@jbrowse/plugin-config/adapters`), so a track that writes its features inline in
its config reads as a file does.

**A VCF read as features is the variant display's records band.** A
`VariantTrack` draws its records with `LinearVariantDisplay` (ADR-255), whose
records band, with no sample rows, is the whole track, colored by SV class. For a VCF adapter
(`VCF_ADAPTER_TYPES`) the engine's `features` runs `variantFeatureTables`, which
takes `display` as that display's config, the record settings under `records`
(`displayMode`, `mark`, `labels`, `facet`, `tooltip.field`) and `encoding`,
`filter`, `heightMode`, `height` and `growMaxHeight` top-level. A feature
display's top-level `displayMode`, `labels`, `mark`, `geneGlyphMode` or
`chevrons` is not this display's, so it loads with the console line and does
nothing, as in the browser, and a top-level `facet` is the sample facet, which
draws nothing here.

The tables are a feature track's (`featureBandTables`, which `featureTables`
runs too), laid out by the display's own views on a static host
(`VariantRecordsTablesHost`), its samples listed as none so the band is the
display, over the display's own fetch (`variantCellData`), which then reads no
genotype. Each record's box takes the band's color, its SV class's or
`featureDefaultColor` under no picked `encoding.color`, and `legend` keys the
classes the placed records hold. Every record the `filter` admits is listed, one
calling no genotype included, so a calls VCF whose FORMAT has no GT, such as a
somatic SV caller's, reads here with its columns. Features come in the order the
band lays them out, which need not be by start. As on the feature host,
no density gate refuses a dense window. The parity suite stands a records-only
`LinearVariantDisplay` beside it (`features.parity.test.ts`, the SV cases).

`features` adds `vcf`, which `variantRecordTables` fills, aligned to `features`:

- `records`: `ref`, `alt` and `filter`.
- `info` and `infoFields`, as `variantTables` gives them.
- `annotations` and `annotationFields`, as `variantTables` gives them, keyed by
  `feature`.
- `samples` (`feature`, `sample`, a row per record and sample), with `format`, a
  column per FORMAT key typed by the INFO rules, and `formatFields`.

`@jbrowse/plugin-wiggle/tables` (`wiggleTables`) does the same for a quantitative
track. It takes the `LinearWiggleDisplay`'s config and a `bpPerPx`, which picks the
BigWig zoom level that answers. It runs the display's worker
(`executeRenderMultiWiggleData`), reads the score domain off the display's
static host (`createWiggleStaticHost`), whose `domain` is the display's
autoscale (`wiggleAutoscaleRange`, `getNiceDomain`), and runs its layer encoder
(`buildSourceRenderData`):

- `bins`: each source's scores as the worker ships them, with the bin's min and max
  where the file summarizes.
- `marks`: the encoder's layers in paint order, so a min-max extent comes back as
  the max, aggregate and min bands, tinted as the display tints them, and a line's
  min-max band as rows with `band` set, at the `opacity` the display paints it.
  `low` is where a mark reaches down to: the band's min, or the `origin` bars grow
  from.
- `clipSide` flags a bar its domain clips: 1 past the top, -1 past the bottom
  (`clipSide` from render-core's `clipStrip`, so never under a log scale), 0
  otherwise and on every mark that is not a bar. The display paints `clipStrip`
  (`color`, `px` tall) across the row's edge there.
- Each mark's `color` is the display's. A bar takes its value's color; a line takes
  the color of the band between the cuts its score is in (`thresholdBandOf`); a
  min-max band comes back in pieces split at the cuts, as float32 places them, each
  in its band's color, as the display fills it. Under a gradient, a heatmap's unset
  pair included, a mark's color is the shared ramp's at its score (`scoreRampFill`,
  which the key's bar samples too) over the resolved domain, and a min-max band's
  pieces split at the threshold Canvas2D fills it in (`layerRampBands`), each in
  that threshold's color.
- `run` numbers the layers' stretches, one per layer, since the display draws an
  interpolated line across every hole.
- The sources stack in the order `rows.sort` gives them (`arrangeRows`, the
  tree sidebar's own rule), each on its `row` under a row layout and all on row 0 in
  a shared panel.
- `scoreScale` is the axis `encoding.y` resolves to, its `domain`, `type` and
  `symlogConstant`, shaped as the alignments tables' `coverageScale`, and `rules` the
  reference lines it draws.
- `summaryField` names the bin summary the display plots (`score`, `minScore` or
  `maxScore`, from `summaryFieldOf`), which `bins` holds as `score`, `min` and `max`.
- `mark` and `interpolate` are the config's `mark.type` and `mark.interpolate`,
  which say what v4 called the `rendering`.
- `ramps` holds the score's color bar where one ramp paints every row
  (`scoreGradientPaints`, the display's own rule): density, or a declared gradient.
- `warnings` carries the worker's samples-metadata warnings, such as a multi-wiggle's
  `samplesTsvLocation` leaving out a subtrack.

A source paints the color the display gives it, through the tree sidebar's own
rules (`dealValueColors`, `resolveRowColors`, `markColorOf`; see
[TREE_SIDEBAR](TREE_SIDEBAR.md)): its row color where nothing else colors the marks,
and in a shared panel the tableau10 palette dealt by name, or `rows.colors`. The
`display` config fills its defaults from the track type's: a
`MultiQuantitativeTrack` (`trackType`, inferred from a `MultiWiggleAdapter`)
defaults to a row per source and no min-max extent.

`@jbrowse/plugin-variants/tables` (`variantTables`) does the same for a
multi-sample VCF. It takes the `LinearVariantDisplay`'s config, runs the display's
worker (`executeVariantCellData`) at genomic positions, and paints the cells as the
display does (`paintCellColors`, `paintFeatureColors`):

- `variants`: each record the display's filters keep (MAF, missingness and the
  jexl `filter`; a site no sample calls stays, as the records band draws it), with its
  lane color and its `filter`, the FILTER column as the file writes it (`PASS`, or
  the failed filters joined by `;`), null for `.`.
- `info`: each INFO key's values, a column per key aligned to `variants`, and
  `infoFields`, each key's `number`, `type` and `description` off its header line.
  See the INFO shape below.
- `cells`: each row's cell at a record, with its genotype, its alt dosage over the
  called alleles (null where none is called, a site with no ALT included), and the
  fill `shade(hue, dosage)` paints. Under `genotypes.reference.show` off, the
  default, a reference call has no cell.
- `rows`: one per sample, or under `rows.field: 'haplotype'` one per haplotype,
  named as the display names them (`<sample> HP1`), arranged as the display arranges
  them; `haplotype` counts from 1, 0 on a sample row. `color` is the row's resolved
  color as `#rrggbb`, `''` where it has none.
- `rowLegend` and `rowLegendTitle`: the row color key the display shows, shaped by
  `colorKeyTables`, so it is empty where the display keys no row color (pins with
  no `rows.color` field: the labels are the key).
- `legend`, `legendTitle` and `ramps`: the display's key, from
  `getVariantColorScales` over what the cells painted, shaped by `colorKeyTables` as
  the feature tables shape theirs. Each `legend` row names in `section` the title of
  the scale it sits under, and `legendTitle` is the first categorical scale's:
  `Genotypes`, a record field's name, or `encoding.color.legend.title`, and `''`
  under a ramp, whose title is the ramp's.
- `warnings`: the samples-metadata warnings the display shows, such as a
  `samplesTsvLocation` leaving out some of the VCF's samples (`sourcesAndWarnings`,
  the sources RPC's own reader).

**INFO comes back as typed columns, one per key.** A host compares a record's `AC`
with its own genotype counts, so the value sits beside the record. A long table
(variant, key, value) would mix integers, floats, strings and flags in one text
column.

- **The header decides each column's shape, never the data.** A flag (`Type=Flag` or
  `Number=0`) is a boolean, false where the record lacks it. A `Number=1` key is its
  value. Any other `Number` (`A`, `R`, `G`, `.`, 2) is an array per record, an entry
  per value with null for `.`, even where every record in the region has one alt. A
  region of biallelic sites then types `AC` as a region with a multiallelic site
  does.
- **A record lacking a key, or giving `.`, has null.** R reads it as `NA`.
- **The keys are the header's, in its order**, so every region of a file returns the
  same columns, then any key a record uses undeclared. An undeclared key takes the
  type the VCF spec reserves for it, else reads as a flag where every use is bare
  and as a `Number=.` string otherwise, as does a key every record gives as `.`.
- **`info` sits beside `variants` as an object of its own**, so an INFO key never
  shadows `start`, `type` or `color`. A host that flattens the two names a collision
  its own way: ggjbrowse prefixes the INFO column `info_`.
- **A consequence key parses into `annotations`** where its header line names its
  fields (VEP's `Format: Allele|Consequence|...`, SnpEff's `'Allele | Annotation |
  ...'`): a row per record and consequence, `variant` naming the record, `key` the
  INFO key, then a column per field in the header's order, each text, as the header
  types none, and null where empty. `annotationFields` lists each key's fields, and
  the key leaves `info` (`consequenceTables`).

The table does not apply the display's density fade, which depends on zoom. A
categorical `encoding.color` deals its values into slots the browser keeps per
session; the table deals afresh on every call, so one value can take two colors
across two calls.

**The clustering matrices come from the display's own builders.** `scoreMatrix`
takes `wiggle`'s args and `genotypeMatrix` takes `variants`', so a host passes the
same args to both.

- Each returns `rows` (names), `columns` (a table, `name` among its columns) and
  `values`, the matrix row-major as one `Float32Array`, NaN where the display has
  no value, which crosses the wire as `NA`. A whole-file read counts `values`
  against `rowLimit`.
- `scoreMatrix` (`wiggleScoreMatrix`) runs `getScoreMatrix` over `regions` at
  `bpPerPx`, the matrix the multi-row display's "Cluster rows" clusters. It has a
  row per source of the `wiggle` read's `sources`, in their order, and a column per
  pixel, the regions end to end. A score on a log or symlog axis sits where the
  axis draws it, through the same `matrixScale` the dialog sends. Each column gives
  its `region`, the 0-based `start` of the base at its left edge, and its `name`,
  `<refName>:<start + 1>`.
- `genotypeMatrix` (`variantGenotypeMatrix`) builds the matrix "Cluster rows by
  genotype" clusters (`genotypeMatrixOf`), over the `variants` read's own rows and
  records: its `rows.name`, and its records in `variants.key` order. With a row per
  sample, a record takes a column per ALT, named `<key + 1>.<allele>` where it has
  several and `<key + 1>` where it has one. With a row per haplotype, a record takes
  one column, `allele` 0. A no-call, an unphased call's haplotype and a sample the
  record's file does not list are NaN.

**The comparative tables place a block differently on each view.**

- An axis read through its `assembly` with one region is a window into its contig
  (`comparativeFrame`), fetched with the view's snapped pan buffer
  (`syntenyFetchRegions`); without an assembly, or with several regions, the
  regions are the frame.
- `synteny`'s `alignments` give each block's own coordinates as the file states
  them, for the blocks a listed ribbon draws, and `ribbons` each ribbon crossing
  the window, with its feet on the frame and in px as the band draws them
  (`queryX1`, `queryX2`, `targetX1`, `targetX2`) from the window's left edge: below
  0 or past `width` where the ribbon leaves the window, for the host to clip as
  the band's canvas does, each foot clamped to its frame region.
- `dotplot`'s `alignments` give the part of each block the frame shows, for the
  blocks a listed segment draws: the worker trims a block crossing a frame
  region's edge before it reaches the tables, so `xStart`/`xEnd` and
  `yStart`/`yEnd` stop there, while `length` stays the block's whole query span.
  `segments` are those the plot draws: crossing both axes' windows, or within
  `lineWidth` px of them, where a line's round cap still shows
  (`isSegmentOffscreen`).
- `offscreen` lists the blocks touching the row's window, and `offscreenStrip`
  paints from the window's place in its frame.
- `ribbons` leaves out what the band culls (`isRibbonCulled`): a ribbon with
  an edge wholly past the view's overdraw (1000 px) either side of its row.
  `offscreen` lists those whose mate lies past the facing row's window and
  overdraw beside the blocks mated to a contig that row does not show, as the
  strip marks both (`culledRibbonMates`), and `offscreenContigs` adds a row
  per contig the band's ribbons reach, counting every one the band drew,
  while the strip has one to mark.
- `multiway` frames a one-region anchor the same way, in the contig its lane's
  entry in `assemblies` states, else the file, and fetches the view's static
  blocks around the window as the display does. It lists the groups the window
  shows, uncut at its edges, so `blocks` and `ribbons` reach past `0` and
  `width` for the host to clip, each foot's bp on the contig; `alignments` ids
  name the block they were fetched in.
- `multiway` lays the stack out as the display does over `display.height` (240 px
  unless set) and returns where it put things, in px down from the stack's top:
  `height`, each lane's `yTop` and `yBottom`, and each ribbon's `yTop` and `yBottom`.
  The engine measures each ribbon's `thin` flag and fade at its gutter's height, so a
  host draws at these heights and sets `display.height` for a taller or shorter
  figure.

## In grammar-of-graphics terms

A table hands a host the parts of the display's grammar it can't rebuild
(vocabulary: [GRAMMAR_OF_GRAPHICS](GRAMMAR_OF_GRAPHICS.md)):

- **Data:** one mark kind per table, a row per mark, with the geometry, the semantic
  columns a host may map instead (`mapq`, `strand`, `score`, `genotype`, `dosage`,
  `type`) and `section`, the display's facet.
- **Scale output:** each mark's `color` is what the display's `encoding.color`
  resolves to. The scale has already run, so a host draws the column as it is
  (ggjbrowse paints it as `I(color)`, which trains no scale).
- **Guides:** `legend` and the other keys are that scale's guide. `ramps` are its
  color bars (`rampKeyOf`): the stops as `offset`, `color` and `opacity`, and the end
  labels its bar prints.
- **Stats:** a stat the display runs on the main thread (layout, autoscale, the arc
  pass, label placement) comes back as columns, since a host re-running it is the
  drift these tables exist to remove. Derived geometry (a read split at its skips, an
  arc's points) is the host's, computed from the table's columns.

A new table follows the same split. Field names are an external contract once
ggjbrowse reads them: renaming one breaks a downstream repo with no compiler between
them, which is what the downstream canary is for.

## The static hosts

A table runs the display's own decisions, not a copy of them, on a static host:
a minimal MST model per display with no session, view or autoruns
(`wiggleStaticHost.ts` and `featureStaticHost.ts` in each plugin's `shared/`,
`VariantTablesHost` and `VariantRecordsTablesHost` in variants' `tables.ts`,
`AlignmentsTablesHost` in alignments' `tablesHost.ts`, and
`MultiWayTablesHost` in linear-comparative-view's `multiwayTables.ts`).

- **The display's chain is views functions** over a duck-typed host, each
  returning an object of getters. The display model installs each with
  `.views(self => xViews(self))`, so every getter stays its own computed; the
  host installs the same functions in the same order. Inside one, a getter
  reads the host and earlier functions through `self` and its neighbours
  through `this`; a getter reading a member a display overrides reads it
  through `self` from a later function, as the tree sidebar's layers do
  ([TREE_SIDEBAR](TREE_SIDEBAR.md)).
- **The host is declared at module scope**: the display's config schema as a
  child, the frame and the fetched results as volatiles each set by one
  action, the config mixins the display composes (`TrackHeightMixin`,
  `YFieldConfigMixin`, `ScoreScaleMixin`), then the views. A display's hook
  overrides are a views function too, installed after the layers that declare
  the hooks. `afterAttach` never fires on a root, so nothing autoruns.
- **Read the host in one `runInAction` per phase**, the fetch inputs and then
  everything after the fetch: MobX caches a computed read outside a reaction
  only inside a batch, and unbatched reads recomputed `laidOutByGroupColored`
  twice and `bakedColorExtent` three times per call.
- **One installer per chain.** A chain both the display and a host run is one
  function taking and returning `IModelType<P, O, C, S>`, each layer still its
  own `.views()`: `treeSidebarRowStages<S>()` (`TreeSidebarMixin` and the
  wiggle and variants hosts), and `wiggleScoreStages` and
  `wiggleSidebarStages` (`LinearWiggleDisplay` and the wiggle host). Views that
  read `configuration`, a prop, are listed in both, since an installer would
  have to constrain the model's props. `MultiWayTablesHost` lists the lane row
  and lane name views by hand: the display installs `placelessLaneViews` and
  `laneStructureOrderViews` between them, which the host leaves out.
- **Not a plain object.** A plain object with getters installed by hand needed
  a cast for the views' own hooks and lazy forwarding between host and views,
  and one spread-merged with a views object evaluated every getter eagerly, so
  `labelVisibility` recomputed about five times and a later layer's override
  never applied.
- **Not one pure `resolveX(...)` per display.** A model getter calling it
  recomputes the whole chain when any input moves, so a row-color edit would
  re-walk the autoscale stats.

A display's change lands in a table only when the host installs the views
function it changed; the parity suites in `src/parity/` catch one that does
not. Nothing else runs these hosts: drawing SVG from them was built and removed
([ADR-262](../architecture-decision-records/adr-262-jb2export-stays-on-the-session-path.md)).

Where a table answers differently from the view, the view's answer needs a
viewport, a gutter or a session, and the difference stays:

- A lane pair the file lacks fails the multi-way export, where the view fails
  that one gutter with a Retry: an export has no gutter-level error state, and
  a table of failed gutters ggjbrowse does not read would drop it silently.
- The synteny tables decide the `auto` thin-ribbon fade from one level with no
  latch, where the view latches against flicker while zooming
  (`SyntenyFadeMixin.ts`); a static export has no zoom history.
- The alignments tables key reads and arcs apart (`legend`, `arcLegend`), where
  the display's legend box merges a shared color (`getAlignmentsColorScales`).
  Merging in the export was built and reverted: ggjbrowse draws reads and arcs
  as separate layers with their own guides, so an arcs-only plot lost its key.
- Variants categorical slots start empty in a table, where the view holds them
  session-wide (`display-kit/src/heldColorSlots.ts`).

## The bare-host bundle

`pnpm build:bundle` writes `dist/jbrowse-tables.js`, one IIFE with no imports.
`jbrowse.<table>(argsJson)` resolves to JSON and leaves the tables' numbers in
`jbrowseBytes`, a Uint8Array, until the next call (`src/wire.ts`):

- **Numbers cross as bytes.** A column crosses as `$i32` where JSON would read as
  integers in R, else `$f64`, booleans as `$lgl`, each null as R's NA, so a column
  keeps the type it had over JSON alone.
- **Text that repeats crosses as codes** (`$dict`), each row an index into `levels`;
  text that seldom repeats stays a JSON array.
- **A nested column crosses as `$list`**, its rows' lengths and values each a column
  of their own, so no host guesses a matrix from rows that share a length.
- R's V8 hands a Uint8Array back as a raw vector: 8 MB in about 3 ms, where jsonlite
  parses numbers at 50-70 ms a MB.

`src/bareHost.ts` installs what the readers need of `fetch`, `TextDecoder`, `URL`,
`Headers`, `AbortController`, `Intl` and the timers, and answers every byte range
through the host's synchronous `jbrowseHost.readRange(url, start, end)`.

- **A timer with a delay never fires.** There is no event loop; the only delayed
  timers on this path are deadlines guarding a request that has already answered.
- **`fetch` is replaced even where the host has one**, so Node or Deno still reads
  every byte through `readRange`; the other globals are installed only where
  missing. A range starting past the end of a file answers 416, as a server does: a
  206 naming an end before its start is refused by the range cache.
- **`TextDecoder` follows the WHATWG UTF-8 decoder**, U+FFFD and `fatal` included
  (`bareHost.test.ts` holds it to Node's).
- **`sideEffects` names `hostGlobals.*` and `bundle.*`**; with `false`, esbuild drops
  the import that installs the globals, and core's `featureTable.ts` reads
  `TextDecoder` at load.
- **R's V8 has no `Intl`** (built without ICU). The shim's segmenter splits code
  points rather than graphemes, which only changes where a label truncates on a
  combining sequence or an emoji join.
- **R's V8 has no Unicode property tables**, so `\p{L}` in a regex fails to compile
  and the bundle never loads. jexl's lexer uses it from 7.1; `build-bundle.mjs`
  rewrites `\p{L}` and `\p{M}` there to explicit ranges and throws if the lexer stops
  using them.
- **`bundle.test.ts` runs the bundle in an empty `node:vm` context**, which has no web
  globals, as V8 in R has none; a shim removed turns it red. It also holds MUI out of
  the bundle, forbids `\p{L}`, and checks the output format.
- **`build-bundle.mjs` stubs what a bare host never runs**: the feature details
  widget (MUI and the data grid, via CorePlugin's lazy import) and `@gmod/cram`'s
  worker source. That halves the bundle.
- **The output is printable ASCII, newline and tab, and ES2020.** A host reads the
  bundle as a text file, and the CRAM reader inlines its htscodecs wasm as a binary
  string whose raw control bytes broke R's Windows check, so the build escapes every
  other byte.

### What the engine keeps between calls

A browser worker frees an adapter when its track closes. A host has no tracks, so
`src/cache.ts` trims after every call, one state for every engine in the process, in
three pools that share no space, each under one setting, `limit`
(`DEFAULT_CACHE_LIMIT`, 256 MiB):

- **Decoded records:** the decoded-bytes budget (`@jbrowse/core/util/cacheBudgets`)
  gets all of `limit`, where a browser worker allows 1 GiB.
- **Chunks:** `setCacheLimit(limit)` (`@gmod/range-cache-filehandle` 2.0) bounds the
  bytes the range cache holds and evicts the least recently used, in pieces of at
  most 1 MiB, at once when `limit` drops. `chunks` reports its `cachedBytes()`.
- **Adapters:** `keepAdapters` keeps the adapters the last call used, whatever they
  weigh, then walks the others from the most recently requested, keeping each whose
  weight still fits under `limit` beside those kept. `setLimit` keeps the last call's
  too. A host running calls in parallel keeps everything requested since the oldest
  running call began, so a long call holds the other calls' adapters past `limit`
  until a call runs alone. A trim drops only the engines' own `'tables'` claim, so
  an adapter a kept parent reads, such as a BAM's FASTA, or one a browser on the
  same page also holds, stays cached for them.
- **An adapter's weight** is at least `MIN_ADAPTER_BYTES`, or each file its config
  names that `readRange` read whole, at its uncompressed size (summed BGZF block
  sizes, or a gzip's last member size), times `INDEX_HOLDS_PER_BYTE` (4) for a
  `.bai`, `.csi`, `.crai` or `.tbi` and `PARSED_HOLDS_PER_BYTE` (10) for any other
  file. `parsed` reports the sum.
- **Assemblies:** the `RESOLVED_ASSEMBLIES` (16) most recently read.
- **`jbrowse.cache({ limit })`** sets `limit` and reports what is held;
  **`jbrowse.clearCache()`** empties the chunk and assembly caches and drops the
  `'tables'` claim on every adapter, evicting each that no other claim holds.
- **The adapter trim weighs only adapters the `'tables'` claim holds**, and
  neither it nor `clearCache()` evicts an adapter another claim still holds, so
  that adapter counts toward no total while it stays cached; what that leaves
  open is in
  [ideas/collections/adapter-cache-leftovers.md](../ideas/collections/adapter-cache-leftovers.md).
- **Every tables lookup passes the sequence adapter** through `tablesAdapter` or
  `tablesFeatureAdapter` (`@jbrowse/core/data_adapters/getFeatureAdapter`); lint
  enforces it, since core keys a BAM, SAM or CRAM on it.
- **R's V8 stops at a heap of about 1.4 GB**, which whole-file adapters reach first,
  since a 24 MB plain VCF parses to about 220 MiB. Whole files weigh their
  uncompressed size for that reason.

What an adapter holds per uncompressed byte of a file it read whole, measured with
Node's heap and ArrayBuffer totals after a warm-up parse, so the inflater's wasm
memory is not counted (indexes with five contigs read, the most the libraries'
`memoizeByRefId` keeps decoded):

| File | Uncompressed | Held | Per byte |
| --- | --- | --- | --- |
| BAI | 8.3, 2.6 MiB | 35.0, 9.3 MiB | 4.2x, 3.6x |
| CRAI | 1.1 MiB | 4.7 MiB | 4.3x |
| TBI | 4.9, 2.3, 2.1 MiB | 18.9, 6.9, 4.0 MiB | 3.9x, 3.0x, 1.9x |
| TBI of the HPRC v2.1 graph's links | 605.5 MiB | 605.7 MiB | 1.0x |
| CSI | 6.4, 6.4 MiB | 8.0, 8.0 MiB | 1.2x |
| VCF parsed whole, plain or gzipped | 23.3 MiB | 218 MiB | 9.4x |
| GFF3 parsed whole | 20.2 MiB | 41 MiB | 2.0x |

- **The variance follows the file's content.**
- **The estimate overcounts:** an index read on one contig holds about half,
  and a GFF3 a fifth. An index under about 1 MiB uncompressed holds more than
  four times its size, which the 1 MiB floor covers.

The rows below come from the bundle in Node's `vm`, or from R where noted. Read is
the bytes the host read on each pass, `chunks` is what `cache()` reports, Wasm
is the largest ArrayBuffer backing store after `clearCache()` (the inflater's
wasm memory), and Held is heap plus ArrayBuffers after a full GC in Node, or
RSS in R:

| Workload | `limit` | Read | `chunks` | Wasm | Held |
| --- | --- | --- | --- | --- | --- |
| 20 x 100 kb of a 100x BAM, twice | 256 MiB | 75.9 + 0 MiB | 75.9 MiB | 9.6 MiB | 543 MiB |
| 20 x 100 kb of a 100x BAM, twice | 64 MiB | 75.9 + 75.9 MiB | 63.9 MiB | 9.6 MiB | |
| 12 x 20 kb of 200x long reads, twice | 64 MiB | 52.4 + 0 MiB | 52.4 MiB | 9.3 MiB | 157 MiB |
| One 100 kb region, ten displays | 256 MiB | 5.5 MiB | 5.5 MiB | 9.6 MiB | 81 MiB |
| 20 kb of 1000x long reads | 64 MiB | 169.8 MiB | 64.0 MiB | 9.3 MiB | 165 MiB |
| The HPRC v2.1 segs TBI, read whole | 256 MiB | 4.2 MiB | | 9.1 MiB | 717 MiB RSS |
| 30 remote BAMs, an 8.3 MiB BAI each | 256 MiB | 269.0 MiB | | | 135 MiB, 7 adapters |
| cancer_sv tutorial, from R | 256 MiB | 73.7 MiB, 16.5 s | | | 757 MiB RSS |
| 12 remote ONT regions of 100 kb, twice, from R | 256 MiB | 168.5 + 0 MiB, 28.5 s | 127.2 MiB | | 953 MiB peak |
| 12 distinct gzipped 24 MB VCFs | 256 MiB | | | | 238 MiB, 1 adapter |
| 120 distinct gzipped 20 MB GFF3s | 256 MiB | | | | 61 MiB, 1 adapter |
| 16 distinct 24 MB plain VCFs, from R | 256 MiB | | | | 730-980 MiB RSS |
| 6 distinct 70 MB plain VCFs, from R | 256 MiB | | | | 1175 MiB RSS |

- **The engine holds up to a full `limit` each of chunks and records between
  calls.**
- **A call's own working memory comes on top.** One 1 Mb read of a local 100x
  BAM takes R to 2.2 GB at the default, and peaks at 1832-1865 MiB RSS in Node,
  holding 780-786 MiB after `clearCache()`.
- **The inflater's wasm memory stays near 20 MiB.** A `WebAssembly.Memory`
  only grows, so `@gmod/bgzf-filehandle` caps each inflate at 8 MiB and puts
  the runs of one chunk in one buffer.
- **A working set wider than `limit` reads again.** At 64 MiB the second pass
  over 75.9 MiB of chunks misses on every one, since the least recently used
  chunk is always the next one read.
- **One call can fetch bytes again inside itself.** A CRAM window of 20 kb
  over 1000x long reads makes 73 range requests for 84.2 MiB at a `limit` of
  64 MiB or 16 MiB, and 76 for 90.7 MiB at 0: chunks past `limit` leave the
  cache while the call still reads them.
- **`limit = Inf` leaves the range cache unbounded.** Only its 15-minute idle
  sweep frees bytes, and that sweep needs a timer a bare host lacks.
- **Whole-file loops from R level off:** 16 distinct 24 MB plain VCFs hold 757
  MB RSS, and 6 distinct 70 MB ones 1147 MB.
- **The engine still estimates what a parsed index holds.**
  [ideas/ready/compact-parsed-indexes-in-bam-js-and-tabix-js.md](../ideas/ready/compact-parsed-indexes-in-bam-js-and-tabix-js.md)
  lists what would replace it.

## Hooks: who notices a break

Downstream repos build against a jbrowse-components checkout beside them and commit
what they build, so a change here fires no event there.

- **Each downstream repo keeps its checks in one script of its own**,
  `check-against-jbrowse.sh` under its `scripts/` (ggjbrowse, JBrowseR,
  jbrowse-anywidget), which its own CI runs too.
- **`.github/workflows/downstream-canary.yml`** runs each of those scripts against
  this commit, nightly and on a `v*` tag, with this checkout and the downstream repo
  side by side under the workspace. A red run names the repo this commit broke. It
  goes red for any repo whose main lacks the script, and for ggjbrowse until that
  repo exists on GitHub.
- **ggjbrowse takes each `@jbrowse/tables` release from npm** into its committed
  bundle once R CMD check passes (its Bundle workflow), so nothing here has to tell
  it a release happened.
- ggbandage and ggtubemap follow bandage-core and tubemap-core, not this repo; their
  upstreams are where the same canary would go.
- **A display slot or jb2export flag rename reaches ggjbrowse** without a red
  here: its R docs, tutorials and gallery script write the old spelling,
  and a closed schema drops an unknown key with a console line. After landing
  one, run its `check-against-jbrowse.sh` with `JBROWSE_COMPONENTS=<this
  checkout>` rather than waiting for the nightly canary.
