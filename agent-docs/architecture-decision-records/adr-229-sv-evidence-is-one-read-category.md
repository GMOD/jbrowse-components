---
status: Accepted
summary: "`svSignal` replaces `properPairs` as the one SV-evidence read category (a split read, an indel of 50 bp or more, or a discordant pair, with both ends placed), read by the filter, the sort and the breakpoint split view"
---

# ADR-229: SV evidence is one read category

## Status

Accepted (2026-10-12). Amends [ADR-226](adr-226-reads-are-categorized-once.md).
What a category filter does to coverage is ADR-259's.

## Context

`properPairs` was SAM jargon, and did nothing on long reads, where no record has
0x2. The sort and the filter each missed evidence the other kept, and jb2export's
SV recipe equalled `split:only`.

## Decision

- **A record is SV evidence when** it is split, holds a CIGAR deletion or
  insertion of 50 bp or more, or is paired, primary and fails
  `isConcordantPairRead` (no 0x2, a mate unmapped or on another chromosome, or a
  pair not facing FR).
- A supplementary whose source dropped its SA tag names no junction, so it is no
  split evidence.
- **Both ends must be placed.** MAPQ 0 carries no evidence; a split read counts
  when two read-adjacent placed pieces join (`makesJunction`), a discordant one
  when its mate is placed, where the file writes MQ. 255 counts as placed, and
  an unmapped mate is not asked: bwa 0.7.19 writes `MQ:i:0` for it, which filed
  the read as no evidence where files without the tag count it. The rule reads tags only, so every window answers alike. Over CFTR with no SV, 1145
  of HG008's reads are split and 247 have both ends placed.
- **"Not facing FR" means the leftmost 5' end leads**, with a dovetail window of
  the record's `seq_length` (`@gmod/bam` 10.3.0, `@gmod/cram` 14.5.0). Leftmost
  POS called 534 proper pairs RL on HG002 2x250 in 100 kb.
- **One stored tier** (`readCategoryBits.ts`) serves the filter, the sort and the
  breakpoint split view.
- **`filter.svSignal` is judged per chain**, so a split read's concordant mate
  stays. `minMapq` stays per record, ahead of it.
- **The sort is tiered**: split, SV-size indels, discordant, the rest.
- **The split view takes admitted reads as entries** and keeps its link rule:
  a split junction always, a mate link only for a discordant pair.
- **jb2export** takes `svSignal:only|exclude`; an old `properPairs:` is an error.

## Consequences

- A concordant pair with a 60 bp indel counts; a plain long read does not.
- Two accepted edges leave mates disagreeing, or a clipped reverse mate reading
  LR; neither occurs in the fixtures or samples checked.

## Rejected alternatives

- **Renaming `properPairs` and keeping its rule.** Long reads keep the no-op.
- **`pairing` as the filter, or a fifth level of it.** It answers for a chain by
  its primary read.
- **The insert-size band as the discordance test.** It is sampled per region, so
  the filter would change with the window.
- **Folding `split` and `singletons` in.** `split` is the long-read question and
  `singletons` asks about the window.
- **A chain-level MAPQ rule.** It sees a mate only inside the window.
- **Raising the placement floor with `minMapq`.** The sort and the split view
  know no filter.
- **A `retired` lift from `properPairs`.** The two keep different reads, so it
  would change a figure in silence.
