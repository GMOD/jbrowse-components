# Variants

Decisions: ADRs 203, 254, 255, 256, 261, 284.

- **Hot loops** (`computeVariantCells.ts`, the upload/render callbacks) run 10⁸+
  times: only there, use indexed `for` and `for (const key in obj)`, and keep
  `??`/`||` off an allocating right-hand side.
- The cell loops index interned codes by a source's column and key style memos
  by code; a name-keyed path costs more than the packing saves. The site-filter
  counting pass stays separate: fused with analysis it measured slower.
- **A code's column is the canonical `sampleNames` position**, never
  `processGenotypes`' `sampleIdx`, which numbers its own file's header.
  `SplitVcfTabixAdapter` files can disagree, and each genotype then lands on a
  neighboring sample. `buildHeaderRemap` translates; `phaseSetReader` needs it
  too.
- Read one FORMAT field with `processFormatFields`: `feature.get('samples')`
  parses every field of every sample (1686 ms against 113 at 500 samples).
- `featureInfo` ships every sample's code, painted or not. A painted-cells copy
  makes each hom-ref row decode as missing to the anchored sort.
- Maps crossing the RPC key by `sampleName`, never a row's `name`
  (`<sample> HP<n>` in phased mode; only `shared/getSources.ts` builds or parses
  it).
- Mixed ploidy (1000 Genomes chrX): the cell loops, `readPhasedAlleleIndicators`
  and `buildValueTable` must agree that a diploid sample has no allele for HP3
  and that haploid counts as phased (`isPhasedOrHaploid`, not `includes('|')`).
  A new phased fixture should mix ploidies.
- Records paint longest first, so a shorter no-call covers an alt. Painting
  every alt over every no-call was declined: a covered no-call reads as
  reference, on 470 rows at `HGSV_1823` in the 1KGP SV callset.
- Pass a cell's edges in record order, unsorted and unsnapped.
  `snappedCellLeftPx` hangs the 2 px floor off the record's start, its right
  edge on a reversed block.
- Every cell is `shade(hue, dosage)` (`shared/cellFill.ts`) and the legend takes
  its swatches from it. The key lists what cells painted in the settled window,
  not what the fetched sites could paint.
- A split multiallelic site keeps one matrix column per record; whether two of
  its alleles are one event is the data build's call.
- `rpcProps()` reads nothing fetch-derived (`sourcesBase`, never `drawnRows`),
  and sends a setting only in the layout that reads it.
- `filter` is the only feature filter. A runtime override shadows the slot, so a
  filter written through `applyDisplaySettings` would do nothing.
- Read the attached backend (`backendDrawsColumns`), not `variantLayout`, which
  changes first. A region with no records still gets an empty payload, or the
  track reads as loading.
- `variantTopBands.ts` is the one fold the layout, painter and pointer read. The
  bands read `fitTargetHeight`, never `height`, a cycle with the rows hidden. A
  seam drag clamps against its own band's stack, or the chips' strip is
  subtracted twice.
- Count label density off the payload's spans, not the render data, whose label
  text depends on the count.
