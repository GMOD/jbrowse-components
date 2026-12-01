---
name: svkind-local-indel-against-a-stray-partner
description: A long read with an SV-size CIGAR indel and a stray supplementary on another chromosome files under "Partner elsewhere", against ADR-258's "a local event outranks a partner elsewhere". Count partner-band reads with an SV-size indel at a known translocation first.
---

# svKind: a local indel against a stray partner

`svKindOf` (`shared/svKind.ts`) files a read by split class and falls back to
`evidenceKind`, so a read with a 2 kb CIGAR deletion and a MAPQ 30 piece on another
contig files `elsewhere`, against ADR-258's "a local event outranks a partner
elsewhere".

**The fix that survived review**: keep a local split class; when it is `elsewhere`
or absent, take the higher-ranked of it and `evidenceKind`, gating the pair kind on
`!(bits & READ_MATE_UNPLACED)`. Ranking every kind by `SV_KIND_PRECEDENCE` is
wrong: a split insertion with an unrelated deletion would move, and a MAPQ-0 mate
would outrank an indel.

**The number**: on HG002 ONT 20:10-11 Mb, 11.2% of records carry a 50 bp indel and
8 of 90 other-chromosome records do, so at a real translocation supporting reads
leave at about the background rate. Count at a known long-read translocation the
partner-band reads with `READ_SV_INDEL`, against a known deletion's reads with a
stray supplementary.
