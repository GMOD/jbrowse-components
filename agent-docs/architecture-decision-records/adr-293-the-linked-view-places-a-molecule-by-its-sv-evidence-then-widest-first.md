---
status: Accepted
summary: "The linked view places one-row molecules by the SV evidence their reads carry (split junction, SV-size indel, discordant pair, each combination a block), then widest first, so the reads supporting an event fill the first screen. Amends ADR-290"
---

# ADR-293: The linked view places a molecule by its SV evidence, then widest first

## Status

Accepted (2026-11-29). Colin picked split reads first then widest first from
captures of three orders at thirteen loci, left the rest to judgment, and noted
that the rows joined by a mate link and the rows joined by a split still
interleaved; the evidence blocks answer that. Amends
[ADR-290](adr-290-a-molecule-that-folds-back-over-itself-steps-down-a-row.md):
the stacked molecules keep their two blocks, and the one-row chains after them
take this order.

## Context

- The linked view (`unit: 'chain'`) placed chains tightest first
  (`a.distance - b.distance` in `compareChainsCanonically`), an order the 2025
  linked reads display arrived with and no doc gave a reason for. Three lifts
  had been added over it: a chain in several regions, the reach floor under a
  cross-chromosome chain's key, and the stacked molecules of ADR-290.
- A pair spanning a deletion is the widest chain in view, so it was placed last
  and landed under every read stacked at its two ends. At HG008-T Illumina
  chr9:21,930,000-21,990,000 (a 20 kb deletion over CDKN2A) a 500 px track's
  first screen held no pair spanning the deletion, and the `svSignal` filter
  was the way to see them.
- The pileup already ranks reads by SV evidence: `svSignalTier`
  ([ADR-229](adr-229-sv-evidence-is-one-read-category.md)), 3 for a split read
  whose pieces join, 2 for an indel of `SV_INDEL_MIN_BP` or more, 1 for a
  discordant pair, which its `svSignal` sort, the filter and the breakpoint
  split view read.

## Decision

- **One-row chains are placed by the evidence their reads carry**
  (`chainSvEvidence`, `placementGroup` in
  `LinearAlignmentsDisplay/computeChainLayout.ts`): a bit per `svSignalTier`
  some read of the chain reaches, the strongest tier the highest bit, larger
  first. So a chain with a split read leads one with an SV-size gap, which
  leads a discordant pair, which leads the rest, and a chain with a second kind
  of evidence leads one with the first kind alone. Each combination is a block:
  at the deletion above, the rows a mate link crosses (a split read and a
  long-insert mate) and the rows only a split join crosses.
- **Within a block the widest chain is placed first** (`b.distance -
  a.distance`), so a chain spanning an event sits above the reads at its ends.
  The key is the one the layout already had, reach floor included.
- **Among chains in several regions the tightest is placed first**, as before
  this ADR. They all cross the seam, so none sinks under reads at its ends,
  and the ones that join the regions closest lead the pile.
- **A one-row chain in several regions still leads, and the stacked molecules
  keep their two blocks after it** (ADR-290); the evidence order starts after
  them.
- The evidence is the union over a chain's loaded reads. A read's tier is the
  record's own (its SA tag, CIGAR, flags and MQ), so it does not change as
  other pieces load. A chain in several regions is placed ahead of this order
  and its evidence is not read.

## Measurements

- **Layout time**, `plugins/alignments/benches/chainJoin.bench.ts`'s chain
  layout on ada (load 9 to 13), three runs interleaved with main's, min and
  range in ms: 1 region of 100k paired reads 42.4 (42.4-48.5) before, 44.1
  (44.1-49.5) after; 8 regions of 200k 247.8 (247.8-272.2) and 229.8
  (229.8-277.7). `--long`: 1 region of 20k molecules 17.1 (17.1-31.7) and 17.8
  (17.8-23.7); 8 regions of 40k 39.0 (39.0-41.7) and 36.5 (36.5-71.3);
  `--nofold` 29.0 (29.0-32.3) and 28.6 (28.6-41.4). The two overlap in every
  case. The bench's reads carry no category bits, so it times the order and
  the extra pass, not a view with evidence blocks.

## Consequences

- At the HG008-T deletion and at an HG02768 Illumina inversion
  (chr1:39,658,200-39,661,800) the supporting pairs fill the first screen.
- Five molecules of a COLO829 ONT tandem duplication
  (chr13:59,981,000-59,988,200) take the top rows together, and the reads
  carrying an HG008-T HiFi 1.8 kb deletion as a gap
  (chr10:122,822,042-122,850,825) are one block.
- At a locus with no event the few split reads there gather at the top, then
  the reads with an SV-size gap in a repeat (COLO829 ONT at MUC1,
  chr1:155,180,000-155,210,000).
- A discordant single, a read whose mate is on another chromosome or unmapped,
  is evidence by ADR-229's rule and takes a top row beside an event.
- At a row cap a chain is dropped when the chains placed before it fill every
  row over its span, so a wide chain with no evidence can go while a narrow
  one elsewhere stays.
- Rows move more on a pan, since a chain's width changes as its pieces load:
  in the review's sliding-window probe the mean move per molecule per step
  went from 1.09 to 1.31 rows on short reads with no event in view and from
  0.92 to 1.35 on long reads, one in ten split. The evidence blocks take some
  of that back (1.68 with widest first alone).
- Every linked view lays out differently from before, a view with no evidence
  and no fold included, since the widest chain now leads.
- At a locus holding two events the wider one's reads can fill the first
  screen: the SUZ12 figure's PacBio track needed 380 px at 3 px rows, since the
  30 kb deletion's split reads come ahead of the tandem duplication's.

## Rejected

| Option | Why |
| ------ | --- |
| Widest first among chains in several regions too (as first landed, `18b2d391c1`) | At the K562 Iso-Seq NUP214-XKR3 fusion (`cancer_sv/k562_fusion_inspector_reads`) a molecule with a spliced exon far along chr22 led the tight ones, and the pile at the seam drew interleaved with long intron lines where it had been one wedge. The thirteen-locus panel held two views of several regions and neither showed it |
| Leaving tightest first | The reads the linked view exists to show sit below the first screen at a short-read SV unless a filter is on |
| Widest first alone (`9f94d1da71`) | It lifts spanning short-read pairs, but a long ordinary read then leads a shorter split one: at the tandem duplication, at one breakpoint of an HG008-T HiFi inversion (chr7:357,600-365,600) and at two COLO829 inversions (chr9:28,028,000-28,062,000) the supporting reads moved down or scattered |
| Split chains first by `chainHasSupp`, then widest (`3e4514f8bb`), the option Colin picked from | A second vocabulary beside `svSignalTier`, it left reads carrying a deletion as a gap among the ordinary ones, and the mate-link rows and split-join rows interleaved in one group |
| A chain's strongest tier alone (`fd47f8e0f3`) | The mate-link and split-join rows still interleave, since both chains reach tier 3 |
| Leaving discordant singles out of the evidence | A second rule for what counts as evidence, which the `svSignal` filter and sort would then disagree with |
