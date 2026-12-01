---
name: a-graph-coarse-tier-from-walk-visit-differences
description: A pairwise overview tier from a graph with no sequence compared, totalling node length by the difference in two walks' visit counts, measured on HPRC v2.1 loci; and why chaining shared nodes cannot give one at a copy-number locus.
---

# A graph coarse tier from walk visit differences

**Ruling**: total node length by the difference in two walks' visit counts, with
no base compared, where no walk revisits a node; compare bases over the revisit
spans only. Measured on HPRC v2.1; nothing is built. The graph plugin's
`GbzBaseSyntenyAdapter` pairs shared nodes, which is not this tally.

- **Shared-node chaining fails at a tandem array.** Amylase
  (chr1:103,539,800-103,801,379), NA18608#2 against HG00232#1: 319,912 bases
  match, 148,110 on shared nodes. Chaining writes a 207 kb insertion against a
  301 kb deletion and loses every inversion, and `coarsenCigar` does not recover
  it. There, sketch the seeds (1 per ~8 bp held the picture ~2.4x faster; 1 per
  64 broke); chain lookback is no lever.
- **The tally works.** C4: all four adjacent pairs give the documented module and
  HERV-K differences. HG01361#1 vs GRCh38: 94,340 bp at +1 against an aligned
  94,204 bp deletion. Amylase splits into recurring 29.4 and 17.6 kb blocks.
  28 ms for four pairs in Python against ~3 s.
- **Revisits say where the expensive pass goes.** CFH and MICB have none and the
  cheap coarse CIGAR is byte-identical to the base-compared one (3 of 3, 4 of 4);
  at amylase 3 of 5 walks revisit and it fails over exactly the revisit span.
- **Limit**: a bag of nodes loses order and orientation, so an inversion on the
  same nodes needs node positions layered back.
- Declined: BubbleGun chains (acyclic, 22.8% of amylase); PangyPlot's skeleton (a
  drawing LOD over 2-D coordinates).
