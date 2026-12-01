---
name: pangenome-figures-unshot
description: SMN1/SMN2, drawn orientation, the 240 kb GRCh38 lacks, allele frequency on the graph-versus-callset figure, and the other graph figures still unshot.
---

# Pangenome graph figures not yet shot

Moved to ready/ on 2026-09-27: nothing below waits on anyone outside the repo.

In the order worth shooting them. The files are in
[reference/HPRC_RELEASE2.md](../../reference/HPRC_RELEASE2.md).

- **Shoot 5q13 (SMN1/SMN2), not another MHC window.** Three overlapping
  mega-bubbles at 27–72 segments each plus an inversion, in a region RefSeq itself
  describes as impossible to organize, where copy number sets spinal muscular
  atrophy severity and short reads cannot count it. The graph, the bubble lane and
  a carriage matrix all have something different to say about the same 300 kb. The
  locus table in `pangenome_hprc.md` is five loci picked off a list; this one was
  picked by scanning the bubble file, which is the method worth writing down.
- **Draw orientation.** 246 of 130,510 bubbles carry the inversion flag and
  `StableCoordinate.strand` reaches the node popup while nothing draws it — so the
  one structural event a graph shows better than any linear view is invisible in
  ours. Arrowheads or a reversed-node treatment makes AMY1, 15q13/HERC2, 10q23 and
  LCR22 read as inversions on sight. Same missing data as the edge-curve
  reverse-complement bug in the graph plugin's `graphViews.ts`, so the two land
  together.
- **"240 kb that GRCh38 does not have."** `chr16:74,406,294-74,406,329` is a 35 bp
  anchor with a 239,774 bp allele; `chr1:248,122,398-248,180,452` is 18 segments
  and a clean 0 → 247,631 presence/absence over an olfactory-receptor cluster. The
  pangenome's whole claim, in one window, at a segment count that draws instantly.
- **Allele frequency on the graph-versus-callset figure.** `hprc_graph_vs_callset`
  (`website/scripts/specs/graph-hprc.ts`) reads `pgbi.vcf.gz`, whose records
  have no `AF`, so a frequency comes from the genotypes. Joined onto the allele
  inventory it would let both panels color by frequency: one 100 kb insertion
  is on 41% of 462 haplotypes, another on 0.2%.
- **What the insertion is** (the WashU MEI BED, 10 MB, one file, hg38). The graph
  says 315 bp of novel sequence attaches here; this says `AluY`, intact, and lists
  the haplotypes carrying it. Cheapest of the data adds, and it contributes
  information no projection of the graph can.
- **Linearized multiway synteny of several haplotypes** (impg `all-vs-1` PAFs) —
  what a C4 figure would need to show copy number per haplotype. The alignments exist per haplotype
  against GRCh38 and `make-pif` indexes them; gene annotation per haplotype is the
  unresolved half (release 1 has CAT GENCODE38, release 2 needs checking or a
  liftoff), so scope it at r1 samples that are also in r2 if the annotation search
  comes up empty.
- **A whole-chr6 variability profile with the MHC as a visible spike.** The
  bubble track's wiggle display (`MinigraphBubbleAdapter` sets
  `score: segmentCount`) already draws chr1's; chr6 is the same config over
  another chromosome.
- **Still open from the CHM13 figure:** highlight-into-the-donor view. The
  synteny launch stays prose on part 3, since its figure repeated
  `pangenome/hprc_chm13_allele` above a liftOver ribbon (a figure of it needs
  hg38 and hs1 alone: on `hprc.json` a loaded CFHR haplotype also contributes at
  the CHM13 window, so the launch there opens three panels), and the GenArk route in `pangenome_hprc.md` makes any of the 464 haplotypes an
  openable donor, with `pangenome/hprc_haplotype_launch` and the
  `pangenome/hprc_out_to_haplotype` tour as the worked example.
- **jb2hubs' "The reference lane draws these genes too, but unnamed"**
  (`pangenomeLinks.ts`) is stale since ADR-180 named them.

## Loci that show what only a graph can

Each HPRC v2.1 locus is a shape with a linear consequence a reference display
cannot draw. Copy number (C4, amylase) is weak here: extra copies are private
sequence.

- **HLA-DR**: parallel routes, DRB3 on 90, DRB4 on 66 and DRB5 on 39 walks. 59k
  nodes, past the graph view's 20,000 default.
- **GSTT1**: a 54 kb side branch on 111 of 233 walks, none of it on GRCh38's
  chr22. 8k nodes.
- **KIR**: the B-haplotype genes sit almost wholly on non-GRCh38 nodes.
- **FLNA/EMD**: 92 of 171 walks traverse the block reversed. 2.7k nodes.

## Graph readings to keep out of a figure

- An rGFA's `SR` is build order: it names who contributed a segment first, never
  who carries it. Carriage comes from `gfa-to-tabix paths` or a path GFA's
  `SM:Z:` tag, per haplotype. A row per allele off the links was declined.
- A `GRCh38`-only link index returns the same rows only at `subgraphContext: 0`.
  At the default of 1 hop it silently degrades to stubs ending in mid-air.
- Threshold an allele on its content, never its reference span: a pure insertion
  replaces no reference, so `end - start` drops the 100 kb ones.
- A whole-cohort cut takes 5 to 56 s, and at amylase 296 of 463 haplotypes come
  in pieces. One unwalkable haplotype in a chosen set drops the cut to fragments.
