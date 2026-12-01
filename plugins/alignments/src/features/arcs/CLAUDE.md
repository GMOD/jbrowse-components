# Read connections

Decisions: ADRs 170, 258, 268, 272, 286, 288 and 295. "Per-read arcs" is the
arcs mark's name in the UI and "Aggregate arcs" the junctions band's.

- **An interchromosomal connection is one arc where both feet are displayed,
  else two ticks**, per connection. Arc mode only: TLEN is 0 across references,
  so in the cloud `computeArcShape` falls back to the endpoint gap and rescales
  every lane.
- Gate arc and tick from one hoisted condition (`connection.interchrom`,
  `breakpoint.reads`), and test the number the mark draws with. Split junctions
  are exempt. Pileup connectors take the same verdict (`belowFloor`), band on or
  off.
- What a link is, its pair decides, not its feet: a translocated mate's
  supplementary can sit beside its partner, and its pair orientation means
  nothing.
- The floor exists only for interchromosomal mate links, counted over a fragment
  length (`clusteredInterchromSupport`) and over every lane. At a coordinate the
  count is 1 for nearly every pair.
- An interchromosomal connection, split or mate, draws only between records
  placed above MAPQ 0 (`shared/placedReads.ts`). On HG008-T at 195x every tick
  over "No SV evidence" was a MAPQ-0 read, 173 at CDKN2A. MAPQ 20 was declined:
  it hides real short supplementaries (COLO829's der(3)).
- Support counts fragments: a mate link repeating another's unclipped 5' ends is
  a copy. Split junctions never are. A supplementary with no primary in view
  draws no mate link.
- "Concordant" is `isConcordantPairRead`; hidden equals grey. The cloud's
  `isConcordantFRPair` differs on purpose.
- `arcPaintOrder` is an interest ranking: categorized over grey, thin over
  thick. Heaviest last, a 6-read split arc hid twenty long-insert pairs (HG008-T
  chr9:21.93-21.99 Mb).
- A cloud bar collapses onto its end in view when its partner is outside every
  loaded region: a placement test on the loaded list, not a span threshold and
  not `displayedRegions`. The cluster key keeps the true endpoints (`keyFeet`),
  and `plotsOnInsertSizeAxis`, not `isFlatArcShape`, sizes the axis.
- Only an arc that states a junction draws feet (`drawsFeet`); a tick draws the
  one at its own end and is a breakend, keyed on position and kept side.
- No mark is dashed. A tick can hide behind an arc's foot and stays solid by
  Colin's call.
- **Colors derive** from `ARC_SLOT_CATEGORY`; add a meaning, not a color or a
  `case`. Both sides classify `|TLEN|` through `pairCategory`: span-colored arcs
  went red over grey reads at TLEN 0. Test a caller with an all-distinct
  palette, since the stock one hides a baked constant.
- **A cut calibrated as a fraction of the sample flags a fixed fraction of it**,
  however deep: median ± 3 MAD of insert size paints about 1% of any sample, so
  `widenBandToEventScale` floors the band. Declined: windowed support on
  same-chromosome pairs, a density filter harshest where coverage is deepest; a
  share per interbase type, since an insertion's clips spell the insertion;
  skipping piles of only 1-2 bp clips (2009 to 1618 triangles on one RNA-seq
  set, none on DNA); a short clip counting only beside an insertion (lost the
  UHR IGL V-J joins at chr22:22,906,588).
