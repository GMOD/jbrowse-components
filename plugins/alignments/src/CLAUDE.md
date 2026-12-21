# plugins/alignments

- **Layout runs on the main thread** (ADR-053),
  `RenderAlignmentDataRPC/sortLayout.ts` included despite its folder; its
  refNames arrive canonical from the model's `sortColumn` getter.
- **A mark added to `gapTypes` has to pick a pass.** Each gap mark's `channels`
  takes its own kind out of that array, so a kind neither packs is drawn by
  nothing.
- **Hand the interbase marks the one merged array the worker ships**, not
  pre-sliced views; each declares its slice (`channels`' `start`/`end`).

## Per-read identity and strings

- **Key a map, a dedupe or a sort tiebreak on `readKeys`.** Build the string
  with `readIdAt(data, i)` only where the id leaves the arrays (hover, click,
  details fetch), never by hand: a wrong spelling fails only in the worker, as
  "Could not load details".
- **Read a name with `readNameAt(data, i)`**, not `readNameBlock.slice`. Keep
  anything feeding the block allocation-free (`copyNameInto`, not a `nameBytes`
  view). `groupReadsByName` hashing slices is a priced-in cost.
- **Walk the SA tags whatever `readConnections` says.** Linked reads, curved
  connectors and the breakpoint split view read the same tags under their own
  settings.

## Rebuilding a split read

Every join of records into a read (`unpairedReadChain`, `splitJunctions`,
`attachChainFields`, `getVariantJunctions`) owes these:

- **Join across regions on the read name**, never a per-fetch chain number. A
  nameless feature joins nothing, and a secondary is not part of the chain.
- **Order segments by clip at the start of the read**, not genomic start, and
  measure the record in the frame its SA entries are in (`featurizeSA`'s
  `normalize`).
- **Key a segment on locus and read position** (`segLocusKey`), on the true
  unclipped start; locus alone folds the passes of a circle or tandem repeat.
- **A record trimmed after alignment is still the piece its siblings' SA entries
  name whole**: an entry whose read bases (and span, where known) nest the
  record's is that record (`namesTrimmedPiece`, `nestsAlongRead`). Keyed
  exactly, a clip cut to a window chained each read to itself and counted its
  junctions twice.
- **A segment no region fetched still exists.** A connector draws the junction
  and names what it skipped (`hiddenSegmentsBetween`); an aggregate emits
  nothing. Joining the fetched pieces drew a false inversion; the per-read arcs
  join them only through pieces all on other references, in their own neutral
  class (`splitThroughHidden`, ADR-301).
- **Answer about a chain from the union of regions and lanes** (ADR-188).
- **Two features naming each other key on the sorted pair of ends**, never the
  adapter's uniqueId, whose halves share no field.

## BAM/CRAM hot path

- `extractFeatureArrays` runs per read: keep `seq`, `convertTagsToPlainArrays`
  and the allocating `mismatches` getter out of it (`forEachMismatch` instead).
- **Read a tag with `getTag` / `getTagAlt`**, not `get('tags')`, which decodes
  every tag and is retained in `@gmod/bam`'s chunk LRU.
- **Nothing may retain a CRAM record outside the byte budget**: a view pins its
  slice. `nextRefId` tests `hasNextPosition()`, since -1 is an unplaced mate.

## MM/ML tags

htslib's `sam_mods.c` is the reference. A combined code (`C+mh`) interleaves ML
per position; dorado emits separate groups on one base (`C+h?;C+m?`).

- `positions` is materialized, not streamed, because three consumers need random
  access, and must ascend for the CIGAR walk.
- One pass over all types wins only at Fiber-seq's three or more distinct
  groups.
