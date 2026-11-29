---
name: cell-type-isoform-usage-is-a-chart-beside-five-transcripts
description: A long-read single-cell tutorial section showing which PTPRC isoform each blood cell type uses reads best as five transcript models beside a stacked bar per cell type, built offline from an open ENA BAM; six track renderings failed, the pilot's labels and counts are not publishable, and the call is whether the pipeline is worth a day.
---

# Cell-type isoform usage is a chart beside five transcripts

Long-read single-cell RNA data says which isoform of a gene each cell type
uses, and JBrowse can show it with no display change. The picture that reads at
once is small: the gene's isoforms as five transcript models in a gene track,
and a stacked bar per cell type drawn by the page beside the view. A pilot built
it with numbers that are not fit to publish. What waits on a call is whether the
pipeline that would make them so is worth building.

## The locus and the data

- PTPRC (CD45) on hg38 chr1 has three optional exons in a row, 4, 5 and 6 (A, B
  and C; chr1:198,696,712-198,696,909, 198,699,564-198,699,704 and
  198,702,387-198,702,530 on NM_002838.5). An isoform is named by the ones it
  keeps: CD45RABC all three, CD45RB the middle one, CD45RO none.
- Short reads cannot show it. A 10x 3' PBMC BAM has a few hundred reads on each
  variable exon against tens of thousands on the last exon.
- The open dataset is Scoones et al. 2025 (bioRxiv 10.1101/2025.07.03.662955,
  CC BY, ENA PRJEB106558): one 10x 3' v3.1 PBMC cDNA run on Illumina, Nanopore
  and PacBio, for two samples. The Nanopore run ERR16108676 is deposited as a
  coordinate-sorted minimap2 BAM with its index, so a build range-reads the
  gene. Its Fig. 5b draws PTPRC reads per cell type, which is the figure to
  reproduce. No journal version existed in November 2026.
- Ruled out on licence or access: PacBio's public Kinnex PBMC data (its README
  says all rights reserved) and Al'Khafaji et al. 2023 (dbGaP). 10x's own
  Nanopore PBMC release is CC BY but is a 160 GB FASTQ with no paper.
- If a peer-reviewed source is required, the fallback is Lebrigand et al. 2020
  (Nat Commun, GEO GSE130708, mouse E18 brain), whose Fig. 3 shows a 54 bp
  cassette exon of Clta switching as neurons mature. Its cell-type labels are
  not deposited.

## What a direct count gets wrong

The BAM carries no barcode tags: the 10x adapter, barcode and UMI sit in each
read's soft-clipped end. The pilot sliced PTPRC and ten marker genes, found
barcodes with flexiplex, labelled cells by marker-gene gates, kept one read per
barcode and UMI, and called an isoform for each molecule reaching from exon 3 to
exon 7. It gave B cells 54% RABC, monocytes 46% RB, memory-like T cells 42% RO
against 41% RB. Three things are wrong with those shares, and two shortcuts
did not work:

- **The cell labels are unusable.** ENA's server dropped the CD3E slice to 36
  reads, so the T-cell gate rested on CD3D alone, and "naive-like" T cells came
  out mostly RB where naive T cells are CD45RA positive. Labels have to come
  from the matched Illumina run of the same cDNA.
- **The counts favour short molecules.** Only about one molecule in ten reaches
  exon 2 from the poly(A) tail, and each kept exon makes that less likely, so
  RABC is under-counted against RO.
- **The UMIs were not error-corrected**, so "one per molecule" was close to one
  per read and every count is inflated.
- **Exact junction positions fail on Nanopore reads.** Calling an exon kept
  where at least half its bases align held up; matching junction coordinates
  within 5 bp reported B cells as 1% RABC.
- **Aligning the reads against the gene region alone does not work** as a way
  to fish them out of a FASTQ: repeats in the introns pulled in 18% of all
  reads.

## The picture

Six track renderings read as chaotic or confusing:

- junction arcs per cell-type section of an alignments track
- one row per molecule, colored by isoform, in a 12 kb window, where an intron
  line per molecule filled the frame
- the same over collapsed introns
- a coverage row per cell type, on the alignments display and then as a
  multi-row quantitative track of percent inclusion, which shows exons and not
  isoforms
- all five isoforms in each of five sections on one shared color ramp
- one transcript per cell type or per isoform, colored by the "preferred" one

A cold reader called the last "only the least bad": picking each cell type's
top isoform draws memory-like T cells and monocytes as different categories
when their mixes are nearly the same.

What worked puts each job where it belongs:

- **JBrowse draws what the isoforms are**: a five-feature GFF3, one transcript
  per isoform with an `isoform` attribute, in a gene track with
  `encoding.color` on that attribute through an ordinal scale, `chevrons` and
  `arrows` off, `geneGlyphMode: 'all'`, in normal coordinates.
- **The page draws how much each cell type uses**: one stacked bar per cell
  type in the same five colors, with the share on the larger segments and the
  molecule count under each label.

The home for it is the single-cell UMAP example
(`products/jbrowse-react-linear-genome-view/examples-site/src/examples/SingleCellUmap.tsx`),
which already draws its own companion plot beside the embedded view from a file
the build script writes. The tutorial figure would be a capture of that page, as
`scrna/umap_embed` is.

## The pipeline a real section needs

- Cell Ranger and a standard labeller on the sample's Illumina runs
  (ERR16108677 and ERR16108679), giving the called barcodes and a
  barcode-to-cell-type table.
- A range read of the gene from the Nanopore BAM, then `flexiplex -k` with
  those barcodes.
- UMI deduplication that tolerates sequencing errors, grouped per gene.
- Isoform counts per cell type, with the number of informative molecules
  reported beside every share.
- If anything is colored by cell type: test each cell type against the rest
  and call an isoform only at FDR 0.05 or below with a share difference of at
  least 0.1 (Joglekar et al. 2021's threshold, and the `dtu` tutorial's),
  otherwise "no call", with the second sample as a direction check. satuRn,
  which `dtu` already runs, scales to single cells.

That is most of a day on a large machine. What it buys is a convenience:
reads grouped by a cell-type tag are something a tagged BAM already gives any
browser that groups by tag.

## What it does not need

- **A runtime barcode-to-label join in the display.**
  [GRAMMAR_OF_GRAPHICS.md](../../reference/GRAMMAR_OF_GRAPHICS.md) declines a
  `lookup` join, and
  [a-lookup-step-joins-another-source-onto-the-rows](a-lookup-step-joins-another-source-onto-the-rows.md)
  holds its shape. A build script writes the label into a read tag, or into the
  table the page reads.
- **A row per barcode or molecule ID in the alignments display.** A chain
  joins by QNAME; a barcode row would be a third unit beside read and chain,
  and `MI` means a long molecule in linked-read data and a duplicate family in
  UMI data.
- **A context-menu filter row for the active tag.** A UMI family filters to
  one read under the default duplicate filter, and a cell's barcode gives a few
  reads at a gene.

## Left unexplained

Intron centerlines in a faceted alignments pileup of these reads drew in two
colors, teal and grey, with mismatches hidden.
