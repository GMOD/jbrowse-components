---
name: cell-type-isoform-usage-is-a-chart-beside-five-transcripts
description: Which PTPRC isoform each blood cell type uses reads best as five transcript models beside a stacked bar per cell type, from an open ENA long-read BAM; the pilot's numbers are not publishable, and the call is whether the pipeline is worth a day.
---

# Cell-type isoform usage is a chart beside five transcripts

Which PTPRC (CD45) isoform each blood cell type uses, shown as five transcript
models in a gene track beside a stacked bar per cell type the page draws, with
no display change. A pilot built it; its numbers are not publishable. The call:
is most of a day on a large machine worth it, for something any browser that
groups by a tag already gives from a tagged BAM?

- **Locus**: hg38 chr1, optional exons 4, 5, 6 (A, B, C;
  chr1:198,696,712-198,696,909, 198,699,564-198,699,704,
  198,702,387-198,702,530). RABC keeps all three, RB the middle, RO none. A
  10x 3' short-read BAM cannot show it.
- **Data**: Scoones et al. 2025 (bioRxiv 10.1101/2025.07.03.662955, CC BY, ENA
  PRJEB106558), Nanopore run ERR16108676 as a sorted, indexed BAM; matched
  Illumina ERR16108677 and ERR16108679. Its Fig. 5b is the figure to reproduce.
  Peer-reviewed fallback: Lebrigand et al. 2020 (GSE130708, Clta), whose labels
  are not deposited. PacBio's Kinnex PBMC data and Al'Khafaji et al. are ruled
  out on licence or access.
- **The picture**: a five-feature GFF3 with an `isoform` attribute,
  `encoding.color` on it, `chevrons` and `arrows` off, `transcripts.mode: 'all'`;
  the page draws one stacked bar per cell type with molecule counts. Home:
  `SingleCellUmap.tsx` in the linear-genome-view examples site, captured as
  `scrna/umap_embed` is. Junction arcs per section, a row per molecule, coverage
  per cell type, isoforms per section and "top isoform per cell type" were all
  drawn and read as chaotic or wrong.

A publishable run needs: cell labels from the matched Illumina run (the pilot's
CD3D gate was unusable); `flexiplex -k` with those barcodes; error-tolerant UMI
deduplication; the informative molecule count beside every share, since only one
molecule in ten reaches exon 2 and RABC is under-counted; an exon called kept
where half its bases align (exact junctions within 5 bp reported B cells as 1%
RABC); FDR 0.05 and a share difference of 0.1 before coloring by cell type.

It does not need a runtime barcode join, a row per barcode in the alignments
display, or a context-menu filter for the tag. Unexplained: intron centerlines
in a faceted pileup of these reads drew in two colors with mismatches hidden.
