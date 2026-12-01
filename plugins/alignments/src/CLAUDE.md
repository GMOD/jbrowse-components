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
- **A segment no region fetched still exists.** A connector draws the junction
  and names what it skipped (`hiddenSegmentsBetween`); an aggregate emits
  nothing. Joining the fetched pieces drew a false inversion.
- **Answer about a chain from the union of regions and lanes** (ADR-188).
- **Two features naming each other key on the sorted pair of ends**, never the
  adapter's uniqueId, whose halves share no field.

## BAM/CRAM hot path

- `extractFeatureArrays` runs per read: keep `seq`, `convertTagsToPlainArrays`
  and the allocating `mismatches` getter out of it (`forEachMismatch` instead).
- **Read a tag with `getTag` / `getTagAlt`**, not `get('tags')`, which decodes
  every tag and is retained in `@gmod/bam`'s chunk LRU.

Read-path options measured and declined:

- `@gmod/bam`'s reference and pairing options and `@gmod/cram`'s tag-decode
  option stay unused: records are shared between queries, and the last keys the
  CRAM slice cache, so toggling it decodes every slice twice.
- A subset chunk served out of a cached superset returns duplicated reads
  (`@gmod/bam` ADR 0019). No SA lookup API; no CRAM reference prefetch, which
  `@gmod/cram` starts itself; `forEachCigarOp(cb)` is down to 0.4x of
  `NUMERIC_CIGAR`; slice-decode workers give a pan 1.0-1.1x.
- **Nothing may retain a CRAM record outside the byte budget**: a view pins its
  slice. `nextRefId` tests `hasNextPosition()`, since -1 is an unplaced mate.
- A deep pileup is mostly `@gmod/bam`'s chunk cache (357 of about 680 bytes a
  read kept after drawing). Evicting a chunk larger than the budget and building
  records only for the window were declined.

## MM/ML tags

htslib's `sam_mods.c` is the reference. A combined code (`C+mh`) interleaves ML
per position; dorado emits separate groups on one base (`C+h?;C+m?`).

- `positions` is materialized, not streamed, because three consumers need random
  access, and must ascend for the CIGAR walk. A run past the read clamps, for
  that call and every later one; no fixture overruns
  (`mmDeltaJump.bench.ts --overrun`).
- One pass over all types wins only at Fiber-seq's three or more distinct
  groups.
- Declined: rejecting a run-over or an ML/MM length mismatch. No producer we
  know writes them, and counting the read measured 0.62x at a 1 kb view.
