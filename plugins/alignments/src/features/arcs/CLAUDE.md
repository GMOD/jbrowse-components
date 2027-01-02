# Read connections

"Per-read arcs" is the arcs mark's name in the UI and "Aggregate arcs" the
junctions band's.

- **An interchromosomal connection is one arc where both feet are displayed,
  else two ticks**, per connection. Arc mode only: TLEN is 0 across references,
  so in the cloud `computeArcShape` falls back to the endpoint gap and rescales
  every lane.
- Gate arc and tick from one hoisted condition (`connection.interchrom`,
  `breakpoint.reads`). Split junctions are exempt. Pileup connectors take the
  same verdict (`belowFloor`), band on or off.
- What a link is, its pair decides, not its feet: a translocated mate's
  supplementary can sit beside its partner, and its pair orientation means
  nothing.
- The floor exists only for interchromosomal mate links, counted over a fragment
  length (`clusteredInterchromSupport`) and over every lane, since a facet
  scatters a breakpoint's pairs. At a coordinate the count is 1 for nearly every
  pair. A mark reports its own lane's reads, split or mate, so a normal sample
  never shows the tumor's. Hiding a lane can raise another's count: a read or
  pair in both is then filed in the visible one.
- An interchromosomal connection, split or mate, draws only between records
  placed above MAPQ 0 (`shared/placedReads.ts`).
- Support counts fragments: a mate link repeating another's unclipped 5' ends is
  a copy. Split junctions never are. A supplementary with no primary in view
  draws no mate link.
- "Concordant" is `isConcordantPairRead`; hidden is grey and proper-paired. The
  cloud's `isConcordantFRPair` differs on purpose.
- `arcPaintOrder` is an interest ranking: categorized over grey, thin over
  thick. Heaviest last, a 6-read split arc hid twenty long-insert pairs (HG008-T
  chr9:21.93-21.99 Mb).
- A cloud bar collapses onto its end in view when its partner is outside every
  loaded region: a placement test on the loaded list, not a span threshold and
  not `displayedRegions`. The cluster key keeps the true endpoints (`keyFeet`),
  and `plotsOnInsertSizeAxis`, not `isFlatArcShape`, sizes the axis.
- No arc draws feet (ADR-286); a tick draws the one at its own end and is a
  breakend, keyed on position and kept side.
- No mark is dashed; a tick an arc hides stays solid.
- **Colors derive** from `ARC_SLOT_CATEGORY`; add a meaning, not a color or a
  `case`. Both sides classify `|TLEN|` through `pairCategory`: span-colored arcs
  went red over grey reads at TLEN 0. Test a caller with an all-distinct
  palette, since the stock one hides a baked constant.
- **A cut calibrated as a fraction of the sample flags a fixed fraction of it**,
  however deep: median ± 3 MAD of insert size paints about 1% of any sample, so
  `widenBandToEventScale` floors the band.
