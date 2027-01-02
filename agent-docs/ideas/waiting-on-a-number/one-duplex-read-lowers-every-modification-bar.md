---
name: one-duplex-read-lowers-every-modification-bar
description: "A modBAM mixing simplex and duplex reads draws its modification coverage bars at about half height, since one duplex read anywhere makes every simplex read count as examined on both strands. The fix is a denominator counted per read."
---

# One duplex read lowers every modification bar

Ten fully methylated `C+m` reads draw a bar at the full depth. Adding one
`C+m;G-m` read draws it at 0.55, because `detectSimplexModifications` answers
once for the whole fetch. The bar can also change as a pan brings a duplex read
in. Reproduced with made-up reads on 2027-01-02; IGV's formula does the same.

**Proposal**: `computeReadBaseCounts` tallies, per column and base, the reads
whose own MM groups examined that base (`C+` reads it in the read's direction,
`G-` its complement), and that tally is the denominator. The dataset-wide simplex
set then goes.

Deciding it: how far real bars are off. Dorado's duplex output mixes both kinds
of read, but no such file over a known locus was at hand. A read with no MM tag
leaves the denominator under this rule, where today it stays in.
