---
name: block-level-synteny-from-external-tools
description: Whole-genome synteny overviews draw thousands of raw minimap2 ribbons as a hairball; chained block-level synteny as a zoom tier of the pif would declutter what the coarse tier's per-row CIGAR fold cannot.
---

# Block-level synteny data

Whole-genome synteny overviews draw thousands of raw minimap2 ribbons as a
hairball. ADR-311's floor clears the pairs that hold long alignments; a raw PAF
of short ones, and a distant liftOver pair such as human and zebrafish, still
draw all of them. The coarse LOD tier ([SYNTENY_LOD](../../reference/SYNTENY_LOD.md))
folds each row's CIGAR and merges nothing, and the renderer's width fade softens
the tangle and cannot declutter it. Tools with clean plots draw detected blocks.

**Build `make-pif --blocks`**: collinear chaining of the PAF (sort by target,
chain alignments advancing monotonically on one strand within gap tolerances,
break on a flip, gap or target jump), as a coarser tier beside the raw rows,
never a replacement. The zoom tiering (`lodTier`) already selects it.

- Parameters (max gap, diagonal tolerance, min block length) come from the data,
  not flags.
- A block is a pairwise collinear chain in today's pairwise pif, with no
  SyRI-style classification.
- A/B against raw alignments on grape/peach and hs1/mm39.

One ribbon's block is already found on a click (`collinearRun.ts`, "Center view
on its synteny block"), from the whole contig and with no file change. Measured
2026-12-25 for the tier:

- Peach against grape, 100 to 300 kb gaps: 347 to 239 blocks of 5 or more
  alignments, 99% on an MCScan block. Drawn alone they hid 9,319 of 16,192
  alignments, 2,281 of them on an MCScan block, and Colin found the picture too
  sparse. So a tier emphasizes ribbons and never stands in for them.
- hs1 against mm39 liftOver chains are blocks already and gain nothing.
- Join through every neighbour in reach. Nearest-first gave different blocks
  from each genome.

Tools: SyRI and plotsr are same-species, so nothing cross-species rests on them.
ntSynt is the cross-species reference but takes FASTA, replacing minimap2; its
importer is [an-ntsynt-blocks-adapter](an-ntsynt-blocks-adapter.md), and
reimplementing it is not worth it. MCScan anchors already have an adapter.
