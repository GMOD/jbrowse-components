---
name: protein-figures-unbuilt
description: "Protein-browser figures the data supports and nobody has built: genome evidence driving the structure, the painted fold as support, and VHL, SOD1, DCLRE1C. Read before proposing one."
---

# Protein figures not yet built

Rules the built ones follow:
[DRIVING_THE_APP](../../reference/DRIVING_THE_APP.md).

- **Genome evidence that drives the structure**: a constraint track whose
  depleted stretch lands on an interface; tumor reads at KRAS codon 12; a long
  read phasing two variants in trans; a skip that removes a folded domain, which
  needs Protein3d to hide highlighted residues (`residueFilter.ts` there ANDs its
  predicates, so it needs an exclude first).
- **The painted fold as support**: a variant pair whose wild type the scan paints.
- **A splice prediction against Funk's exonic splice SNVs** (codons 199 and 137)
  with the skipped exon colored on the fold.
- **Figures the data supports**: VHL hydroxyproline pocket (1LM8 with VH032 4W9H,
  the SGE S111/H115 series), SOD1 H81R, DCLRE1C H35D.
- **Occlusion** is subtle in software GL at figure size; a headed capture
  decides whether `occlusion: true` stays on.
