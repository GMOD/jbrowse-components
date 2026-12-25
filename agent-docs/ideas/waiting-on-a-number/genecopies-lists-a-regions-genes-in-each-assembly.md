---
name: genecopies-lists-a-regions-genes-in-each-assembly
description: assembly_gene_rows.py and hprc_gene_rows.py list and draw a region's genes, extra and missing copies included, in each of several assemblies. They could be a package, genecopies; it waits on whether Liftoff finds the same copies at the loci our pages draw.
---

# genecopies: a region's genes in each assembly

`assembly_gene_rows.py` takes a region of a reference, its genes and a FASTA per
assembly. It finds the region in each assembly, lists the genes there with every
extra or missing copy, and writes a folder JBrowse opens with the assemblies as
aligned rows:

```text
dm6  chr2L:5197000-5222000        25.0 kb  Msp300 Cyp28d2 Cyp28d1 CG7742(-) ...
B4   CM010521.1:5166335-5197424   31.1 kb  Msp300 Cyp28d2 Cyp28d1 Cyp28d1 CG7742(-) ...
```

`hprc_gene_rows.py` does the same for HPRC release 2 haplotypes by gene name,
and holds the alignment and drawing code both use, so a reader has to download
the two side by side. They are about 1,220 lines, and five pangenome pages run
one or the other (Arabidopsis, dog, fly, mouse, HPRC).

Counting copies from sequence is analysis, and
[ADR-140](../../architecture-decision-records/adr-140-sv-analysis-is-not-ours-to-ship.md)
puts analysis in its own repository, and only where no established tool does it.

**The number**: how many of the copies on our pages Liftoff (`-copies`) finds,
run on the same assemblies. Use at least:

- fly B4, which has two copies of Cyp28d1
- CFHR1 in HG00323.2, HG00097.1 and HG03239.2, which lack different genes
- RHCE, whose only copy is down to 97% identity in 8 haplotypes

**If Liftoff finds them**, keep only what draws its GFF3s as aligned rows, and
delete the copy finding. **If it misses some**, publish the package, and state
those loci in its README as the reason it exists.

## If it is published

- The name is **`genecopies`**: `genecopies REGION B4.fa --reference dm6.fa
  --genes genes.gff3.gz`, and `genecopies hprc CFHR1`. It has no `2jbrowse`
  because the list is useful without JBrowse. It was free on PyPI, npm and
  bioconda on 2026-12-25. `locus2jbrowse` was turned down as too vague.
- The gene rows cases in `check-build-scripts.py` go with it. Each one is a gene
  once drawn wrongly.
- `hprc_cfhr_deletions.py` imports `hprc_gene_rows`, so it needs the package.
  `amy2b_rows.py` draws one dog locus and stays.
- The scripts were written on 2026-12-22, so let the arguments settle first.
