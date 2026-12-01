---
name: pangenome-figures-unshot
description: SMN1/SMN2, drawn orientation, the 240 kb GRCh38 lacks, allele frequency on the graph-versus-callset figure, and the other graph figures still unshot.
---

# Pangenome graph figures not yet shot

In the order worth shooting. Files are in
[DEMO_DATASETS](../../reference/DEMO_DATASETS.md).

- **5q13 (SMN1/SMN2)**, picked by scanning the bubble file: three overlapping
  mega-bubbles at 27–72 segments plus an inversion, where copy number sets
  spinal muscular atrophy severity. The graph, the bubble lane and a carriage
  matrix each say something different about the same 300 kb.
- **Draw orientation** (graph plugin). 246 of 130,510 bubbles carry the
  inversion flag and nothing draws it; a reversed-node treatment makes AMY1,
  15q13/HERC2, 10q23 and LCR22 read as inversions.
- **240 kb GRCh38 does not have**: `chr16:74,406,294-74,406,329` (35 bp anchor,
  239,774 bp allele); `chr1:248,122,398-248,180,452`, 18 segments, 0 → 247,631
  presence over an olfactory cluster.
- **Allele frequency on `hprc_graph_vs_callset`**: `pgbi.vcf.gz` has no `AF`, so
  it comes from genotypes; one 100 kb insertion is on 41% of 462 haplotypes,
  another on 0.2%.
- **What the insertion is**: the WashU MEI BED (10 MB, hg38) says `AluY`, intact,
  and lists its carriers.
- **Linearized multiway synteny of several haplotypes** (impg `all-vs-1` PAFs):
  what C4 needs to show copy number. Annotation per haplotype is the unresolved
  half (release 1 has CAT GENCODE38).
- **A chr6 variability profile with the MHC as a spike**: the bubble track's
  wiggle display, chr1's config over chr6.
- **Highlight into the donor view** from the CHM13 figure; it needs hg38 and hs1
  alone, since a loaded CFHR haplotype opens a third panel.
- jb2hubs' "The reference lane draws these genes too, but unnamed"
  (`pangenomeLinks.ts`) is stale since ADR-180.

## Loci that show what only a graph can

HPRC v2.1. Copy number (C4, amylase) is weak here: extra copies are private
sequence.

- **HLA-DR**: DRB3 on 90, DRB4 on 66, DRB5 on 39 walks; 59k nodes, past the
  20,000 default.
- **GSTT1**: a 54 kb side branch on 111 of 233 walks, 8k nodes.
- **KIR**: B-haplotype genes almost wholly on non-GRCh38 nodes.
- **FLNA/EMD**: 92 of 171 walks traverse the block reversed, 2.7k nodes.

## Readings to keep out of a figure

- An rGFA's `SR` is build order, never carriage; carriage is `gfa-to-tabix paths`
  or `SM:Z:`. A row per allele off the links was declined.
- A `GRCh38`-only link index matches only at `subgraphContext: 0`; at 1 hop it
  degrades silently to stubs.
- Threshold an allele on content, never reference span.
- A whole-cohort cut takes 5 to 56 s; one unwalkable haplotype drops a chosen set
  to fragments.
