---
name: synteny-snps-from-sequence-at-base-zoom
description: Synteny ribbons draw no mismatches at base zoom; the owner's steer is to compare both assemblies' sequence through the fine CIGAR at render time, as the alignments track does, rather than store bases in the PIF.
---

# SNPs on the synteny ribbon from sequence, at base zoom

Steer: the BAM model, mismatches computed from sequence at render time, not
stored (ADR-104 freezes the PIF without bases). Fine tier only; a coarse row draws
none.

- The worker has no assembly manager, so it is handed the mate assembly's sequence
  adapter config and alias map, and batches mate ranges per refName.
- Plus strand walks both through the CIGAR; minus walks the mate from `mateEnd`
  against the complement. `--eqx` or `cs` rows walk `X` runs; an M-only `cg`
  compares the window.
- A mate assembly not loaded degrades to no SNPs.

The fetch unit stays the whole alignment:
[a-fine-pif-row-fetches-its-whole-cigar-for-any-window](../waiting-on-a-number/a-fine-pif-row-fetches-its-whole-cigar-for-any-window.md).
