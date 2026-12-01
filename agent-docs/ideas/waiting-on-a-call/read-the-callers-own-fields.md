---
name: read-the-callers-own-fields
description: VCF INFO fields that say what kind of evidence an SV call stands on (`SVCLAIM`) and where its breakpoint may be (`CIPOS`/`CIEND`, `IMPRECISE`, `HOMSEQ`), which every drawing ignores, so a depth-only deletion and an imprecise breakend draw like base-precise junctions.
---

# Read the caller's own fields

VCF 4.4 fields every drawing ignores; printing Severus's spellings is
[its own doc](../ready/read-severus-spellings-and-print-the-eventtype.md). The
call is that both change how an existing callset draws.

- **`SVCLAIM`**: a `D` record draws as a copy-number bar in the `CNV` color with
  no breakend feet or split-view launch; `J` and `DJ` keep the junction glyph; the
  detail prints the claim in words. It belongs beside `svClassOf`
  (`svAlt.ts`).
- **`CIPOS`, `CIEND`, `IMPRECISE`, `HOMSEQ`**: draw the stated interval as a solid
  span in the variant display's own glyph. Only an `IMPRECISE` call's shows at the
  split view's 10 bp/px. Some callers write `CIPOS` on a precise call to span its
  homology, so key on `IMPRECISE` and `HOMLEN`. Homology may be why split-read
  arcs at one junction land bases apart; unchecked.
