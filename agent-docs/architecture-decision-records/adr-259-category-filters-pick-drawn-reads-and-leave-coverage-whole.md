---
status: Accepted
summary: "The alignments `filter`'s flags, `mapq` and tags decide which reads count toward coverage; `name`, the read categories (`spliced`, `svSignal`, `split`, `alone`) and the facet's read fields only pick which counted reads are drawn, leaving coverage whole"
---

# ADR-259: Category filters pick drawn reads and leave coverage whole

## Status

Accepted (2026-11-04). Colin decided the line on 2026-10-12, in the proposal
this replaces (its Idea 1 landed as ADR-229 and ADR-230 declined its Idea 3).
The SV channels redesign (ADR-258's second 2026-11-04 amendment) needed it
built: its filter hides the reads without evidence and its "No SV evidence"
band must keep their depth.

Amended 2026-11-08: the facet's read fields (`pairOrientation`, `pairing`,
`svKind`, `firstOfPairStrand`, `mateRefName`, `mateAssembly`) filter at the
drawn tier, each read by the section a facet by read files it under, through
the facet's own keys (`FACET_DIMENSIONS`, `svKind` by its chain). The set is
`READ_DIMENSIONS` less the fields the filter reads its own way, so a new
dimension filters without a list edit. `strand` is refused, naming
`flags.REVERSE`: it is flag 0x10, which counts. A `pairing` entry is a plain
category, judged per record, and leaves ADR-229's `svSignal` the SV-evidence
test. A `mateRefName` value is listed in the adapter's spelling beside its own
where the regions are renamed (`adapterSpelledFilter`).

Amended 2026-11-15: `alignedRefNames`, the set of references every alignment of
a read's chain is on (each record's own and SA entries', so its split pieces
and a pair's both mates), filters, facets and colors beside `mateRefName`,
which keeps naming only the mate's reference. An entry on it passes when any
member does, so an entry each for `chr9` and `chr22` keeps a split read aligned
to both and a discordant pair with a mate on each; every record of a chain
holds the same set, so the mates and pieces stay in one section.

Amended 2026-12-06: the group-by-tag scan reads the counted reads, not the
drawn ones, and lists `''` when a read lacks the tag, so the dialog refuses
exactly where the worker's cap would merge.

## Context

- **The category filters thinned coverage.** `selectChains` ran ahead of the
  facet, the extract and the coverage pipeline, so `split: only` drew a band
  of split-read depth and `svSignal: only` left "No SV evidence" with no
  coverage at all. The slot doc said the filter ran before every band.
- **`name` and `spliced` ran in the adapters**, beside the flags and tags, so
  "Filter for this read" left an insert-size sample of one pair (no band), and
  neither applied to synteny blocks, which no adapter filter reaches.

## Decision

| Which reads count (thins coverage) | Which reads are drawn (leaves it whole) |
| --- | --- |
| `flags.*` and `tags.*` (the adapters), `mapq` (the worker, after dedupe) | `name`, `spliced` and the facet's read fields per record (`svKind` by its chain); `svSignal`, `split`, `alone` per chain |

- **One drawn-read rule** (`drawnReadMask`, `filterChainFeatures.ts`) over a
  read source by index. The render hands it what its extract already holds
  for every read (the category bits and the name block), the consensus and
  exports read the records (`featureSource`), so the pileup, consensus and
  `PileupGetExportReads` share one definition. The tag dialog's
  `GetGlobalValueForTag` scans the counted reads, since the facet partitions
  those and a value only undrawn reads carry still opens a section. Save track data asks the worker for each counted read's
  lane and drawn flag: a depth (Coverage bedGraph) writes the counted reads
  of the visible lanes, a read format the drawn ones. `svSignal`, `split` and `spliced` read `readCategoryBits`.
- **Chains are judged over every section at once**, after the facet
  partitions the sample, so a strand facet cannot split a chain's verdict.
- **Every counted read is extracted and counted.** Detail arrays, coverage,
  the fade frequencies and the junctions run over the sample; then
  `drawnInstanceArrays` (`shared/drawnReads.ts`) keeps each drawn read's
  instances in order, remapping its read index. A drawn mismatch keeps the
  frequency it had among every read, so it fades by its share of the
  coverage.
- **`sampleEvents`** carries the sample's mismatch, gap and interbase arrays
  while the filter leaves a section's reads out, and is absent otherwise.
  `countedEventsOf` picks it for `getCoverageBin`, `getInterbaseBin`,
  `nonReferenceAt`, `coverageBinAt`'s SNP snap and the tables' allele
  frequencies, so their counts agree with the depth beside them.
- **The reach is stated where the filter is written**: the slot doc, the
  "More filters..." dialog's two headings ("Which reads count", "Which reads
  are drawn") and the user guide. A read category takes `equal: true` or
  `false`, and `filterProblems` says so for any other test, since ADR-229's
  `svSignal: 'only'` compared the string with a boolean and hid every read.
- **Figures that drew a category's own depth** group by it and hide the other
  section: `cancer_sv`'s `derivative_inserts`, `derivative_synteny`,
  `k562_fusion_inspector_reads` and `k562_bcr_abl_split` take
  `facet: { field: 'split', hidden: ['unsplit'] }` beside the filter, in chain
  unit, which keeps every record of a split read in one section.

## Consequences

- A category filter no longer saves the extract or the detail arrays. Timed
  by `benches/drawnReadFilter.bench.ts` (2026-11-04, load ~4, min of 11) on
  `1000x.shortread.bam` chr22_mask:124,000-134,000, 81,417 records, against
  the unfiltered render: "Filter for this read" 1.02x, `split: false` (draws
  every read) 1.15x, `svSignal: true` (draws 36) 1.23x. On
  `200x.longread.bam` every arm is within 1.02x. What remains is grouping the
  reads into chains by name, which the filter paid before too (`groupBy` over
  the same fetch cost 40 ms; the per-section key array and answer sets that
  replaced it cost a third of that).
- A read-field entry costs its facet key per read, then one compare per
  distinct key. Same bench and window (2026-11-08, ada, load ~3, min of five
  alternating runs of 11): `pairOrientation` not LR (draws none) 69.4 ms and
  `mateRefName` (draws every read, its key allocating per read) 72.7 ms,
  against 68.9 unfiltered; the existing arms matched the parent commit's
  within its run-to-run spread.
- `sampleEvents` holds the sample's three instance arrays beside the drawn
  ones while a filter leaves reads out: little extra under `svSignal`, where
  few reads draw, and close to double under a filter that hides few.
- `name` and `spliced` reach synteny blocks for the first time.
- The coverage tooltip says nothing about a filter: its counts now match the
  band, so there is no disagreement to explain.

## Rejected alternatives

- **Every filter leaves coverage whole.** Duplicates and MAPQ-0 reads would
  count, against `samtools depth` and IGV.
- **An unfiltered depth lane beside the filtered one.** A facet already
  draws per-category depth, and a second lane is a second band to explain.
- **Filtering on the main thread** (ship every read, mask at layout, as
  ADR-188 moved chain identity): instant toggles, for a skip path in every
  row-instanced packer.
- **The hidden reads' arrays shipped beside the drawn ones and summed** (the
  proposal's smallest form): `findSignificantInBin` walks one sorted array, so
  two would need merging on every hover.
- **Compacting the extraction before the detail arrays and building twice**:
  the fade frequencies would need a counting set and an evaluated set; one
  build over the sample and one compaction after keeps them aligned.
- **The reach spelled in config** (`filter.sample` / `filter.drawn`, or a
  layer filter on the pileup): each field's reach is fixed, so the split
  would hold one legal value per field, and arcs, consensus and exports read
  the drawn reads too (ADR-232's Rejected row on `filter.sample`).
- **A `dim` filter value or an `opacity` channel**: the SV evidence filter
  with the `svKind` facet separates the evidence instead (ADR-258).
