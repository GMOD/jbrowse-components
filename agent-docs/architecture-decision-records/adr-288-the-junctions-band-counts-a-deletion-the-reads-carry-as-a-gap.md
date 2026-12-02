---
status: Accepted
summary: "The junctions band counts a CIGAR `D` of `SV_INDEL_MIN_BP` or more as its own kind, `junction.class: deletion` with `junction.source: gap`, per exact start and end. It merges nothing by tolerance and draws no feet. Amends ADR-231, ADR-258 and ADR-286"
---

# ADR-288: The junctions band counts a deletion the reads carry as a gap

## Status

Accepted (2026-11-27), Colin's call after three reviews. Amends
[ADR-231](adr-231-an-alignments-band-is-one-config-object.md),
[ADR-258](adr-258-sv-channels-band-reads-by-the-sv-their-evidence-points-at.md)
and [ADR-286](adr-286-a-junction-arc-draws-its-breakend-feet.md).

## Context

Both arc bands counted a deletion's split reads only; a read carrying the same
deletion as a CIGAR `D` drew no arc, and the aligner picks the spelling. At
COLO829's PTEN deletion 32 reads hold the gap and 6 are split, so the arc drew
its best evidence thinnest.

## Decision

- **A CIGAR `D` of `SV_INDEL_MIN_BP` (50 bp) or more counts**, per record,
  secondaries excluded, one junction per exact (start, end), under the default
  `junction.reads >= 2`.
- **Exact coordinates, and nothing formed across them.** Each arc says one thing
  a reader can check: this many reads carry exactly this gap. Grouping gaps that
  disagree is deciding what the genome did
  ([ADR-140](adr-140-sv-analysis-is-not-ours-to-ship.md)).
- **A kind of its own**: `junction.class: deletion`, `junction.source: gap`.
  Class, source, colour, ticks, name and legend derive from one field, so no
  reader is told `splitForward` for a junction no split read made. `source: gap`
  passes splices and gap deletions.
- **Kept apart from split junctions** on the same coordinates.
- **Drawn** in the deletion-type colour, with no feet, named "Deletion (gapped
  reads)". Hovering boxes the reads its count used.
- The read-connections band counts split reads only, so jb2export's `links`
  stays a split count.

Median new arcs a Mb: 3.75 on HG002 ONT, 2.25 on HiFi, 0 on 60x Illumina.

## Consequences

- **The cost is the crowded tandem repeat**: at chr17's RNU2 repeat one deletion
  of about 8 kb draws as about a hundred arcs. Accepted, since merging them would
  be forming the event.
- A config selecting splices needs `junction.class: splice`.

## Rejected

| Option | Why |
| --- | --- |
| Summing the two spellings on one key | Identical coordinates occurred once in 48 Mb, and the sum needs a split class no split read made |
| Read arcs counting gaps | A record's gaps are clipped to each region, so the deduped copy loses one; `links` would add PTEN's 32 to its 6; the band is off by default |
| A tolerance merge of near-identical or neighbouring gaps | It folds 337 distinct gaps into an event the reads do not spell |
| A default depth-relative floor | It hides a low-fraction somatic deletion. [ADR-296](adr-296-a-split-junction-draws-on-a-share-of-the-depth-at-its-feet.md) sets 1% for split junctions and none here |
| A split class with an `inRead` flag | Six derivations would each check it, and one that missed it would mislabel the junction |
| Dropping end ticks by pixel width | A gap deletion draws no feet by kind, and split feet would flicker with the zoom |
| Excluding secondaries from splice counts, as gap deletions and split junctions do | IGV's sashimi counts them, and a STAR multimapper's secondary is a junction seen at another locus |
