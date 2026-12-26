---
title: An exon skipped in RNA-seq and the DNA change behind it
sidebar_label: RNA-seq (exon skipping, MET exon 14)
description:
  Find an exon that one cell line leaves out of its RNA, find the base change at
  the splice site that causes it, and see which part of the protein goes missing
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

A DNA change at a splice site can remove a whole exon from a gene's RNA. In lung
cancer this happens to exon 14 of _MET_, the part of the receptor that lets the
cell switch it off.

We compare RNA-seq from two lung cancer cell lines, NCI-H596, which skips the
exon, and EBC-1, which keeps it. Then we look in NCI-H596's DNA for the cause.

<Figure src="/img/protein/met_ex14.png" caption="RNA-seq reads join MET exon 13 to exon 15 in NCI-H596 (A), whose DNA is changed at the exon's splice site (B). Exon 14 encodes the residues CBL grips (C)." />

## Prerequisites

- A web browser. The last step needs the Protein3d plugin, which
  genomes.jbrowse.org already loads
  ([install it](/docs/user_guides/plugin_store) in your own JBrowse).
- `hisat2` and `samtools`, to align reads of your own.

<!-- BEGIN GENERATED TUTORIAL_INSTALL hisat2,samtools,sra-tools -->

```bash
# Debian/Ubuntu
sudo apt install hisat2 samtools sra-toolkit
# or conda, which has every tool above
conda install -c bioconda -c conda-forge hisat2 samtools sra-tools
```

<!-- END GENERATED TUTORIAL_INSTALL hisat2,samtools,sra-tools -->

## The data

The tracks read these BAM files by URL. They hold reads around _MET_ exons 13 to
15 from the Cancer Cell Line Encyclopedia, or CCLE
([Ghandi et al. 2019](https://doi.org/10.1038/s41586-019-1186-3)), aligned to
hg38.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                        | File                                                                       |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| NCI-H596 RNA-seq reads                                            | [NCI-H596_RNA.bam](https://jbrowse.org/demos/metex14/NCI-H596_RNA.bam)     |
| EBC-1 RNA-seq reads, 5% of them, since EBC-1 has extra MET copies | [EBC-1_RNA_5pct.bam](https://jbrowse.org/demos/metex14/EBC-1_RNA_5pct.bam) |
| NCI-H596 whole-genome reads                                       | [NCI-H596_DNA.bam](https://jbrowse.org/demos/metex14/NCI-H596_DNA.bam)     |
| CBL bound to MET residues 997 to 1009, PDB 3BUX                   | [3BUX.cif](https://files.rcsb.org/download/3BUX.cif)                       |

</details>

## Load both cell lines' RNA-seq over exons 13 to 15

1. On the
   [hg38 page of genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/hg38/),
   click **JBrowse**, which opens it with the RefSeq genes on.
2. Type this into the location box to show exons 13, 14 and 15 side by side,
   with the introns cut short:

   ```text
   chr7:116771458-116771694 chr7:116771809-116772029 chr7:116774841-116775151
   ```

3. Add each BAM through **File → Open track...** by its URL:

   ```text
   https://jbrowse.org/demos/metex14/NCI-H596_RNA.bam
   https://jbrowse.org/demos/metex14/EBC-1_RNA_5pct.bam
   ```

4. In each track's menu, turn off **Show → Show pileup** and turn on **Show →
   Show aggregate arc counts**.

Each track now shows its coverage and an arc for each splice junction, labeled
with the number of reads that cross it.

## Read the skipped exon from the arcs

An RNA-seq read that crosses an intron aligns in two pieces, and the arc joins
them.

- **EBC-1**: one arc joins exon 13 to exon 14, and another joins exon 14 to
  exon 15.
- **NCI-H596**: nearly every read jumps from exon 13 to exon 15, and coverage
  over exon 14 is far below that of the exons beside it.

## Find the DNA change at the splice site

An intron starts with the bases GT, which the cell's splicing machinery needs to
find the end of the exon before it. Look for a change there in the DNA reads:

1. Add this BAM with **File → Open track...**:

   ```text
   https://jbrowse.org/demos/metex14/NCI-H596_DNA.bam
   ```

2. Pick **Copy view** in the view's menu. The copy opens under the first view,
   so scroll down to it.
3. In the copy, close the two RNA-seq tracks and go to
   `chr7:116771975-116772005`, the end of exon 14.
4. Right-click a read at chr7:116,771,990 and pick **Sort by → Base**.

Every read has T where the intron's first base should be G, so NCI-H596 has no
normal copy of this splice site.

## See what the protein loses

The enzyme CBL holds on to tyrosine 1003 in exon 14 to mark the receptor for
destruction
([Kong-Beltran et al. 2006](https://doi.org/10.1158/0008-5472.CAN-05-2749)).
Without the exon, the receptor is destroyed more slowly and keeps signaling.

1. Scroll back up to the first view, drag across exon 14 on the scale bar and
   pick **Highlight region**. The highlight appears in every linked view.
2. Right-click the gene's top transcript, NM_000245, and choose **Launch →
   Protein view...**.
3. Type `3BUX`, a crystal of CBL holding that stretch of MET, into **Add PDB
   ID** and press Enter. It joins the list checked. Press **Launch**.
4. In the protein view's menu, pick **Assembly**, then assembly 5, which draws
   CBL with the MET stretch.
5. Click **Reset Zoom**, the circular arrow at the top right of the structure,
   and rotate until the highlighted residues face you.

The highlighted residues lie in a groove on CBL. Hover the tyrosine, and the
view's header reads Y1003, its number in the crystal and on NM_000245. From
another transcript the header adds that transcript's number, such as 1021 for
the longer NM_001127500.

## Run the same steps on your own reads

HISAT2 is a splice-aware aligner: it writes a read that crosses an intron as one
alignment with a gap, which JBrowse draws as an arc.

```bash
# -x: a HISAT2 index of hg38, built once with `hisat2-build hg38.fa hg38`
# -1/-2: the read pairs
hisat2 -p 8 -x hg38 -1 reads_1.fq.gz -2 reads_2.fq.gz | samtools sort -o rna.bam -
```

```bash
# the .bai index lets JBrowse fetch one region at a time
samtools index rna.bam
```

Open `rna.bam`, with `rna.bam.bai` beside it, as you opened the BAMs above. An
arc that spans an exon in one sample and not in another marks a skip, whatever
its cause.

Then open the DNA reads at both ends of the exon. The cause can be a base
change, as here, or a deletion that removes the splice site.

## Reproduce it end to end

[`scripts/build_metex14.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_metex14.sh)
builds the three BAM files from CCLE's public data in SRA. It:

- Builds a HISAT2 index of hg38 chromosome 7.
- Streams the reads CCLE placed around _MET_ exons 13 to 15, without downloading
  whole runs.
- Aligns them to hg38 with HISAT2, the RNA-seq reads spliced and the DNA reads
  not, then sorts and indexes each BAM.
- Keeps 5% of the EBC-1 reads, which brings its depth near NCI-H596's.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_metex14.sh
bash build_metex14.sh
```

## See also

- [](/docs/tutorials/rnaseq)
- [](/docs/tutorials/dtu)
- [](/docs/user_guides/alignments_track)
- [](/docs/user_guides/protein_views)

## External links

- [Cancer Cell Line Encyclopedia](https://depmap.org/portal/ccle/)
- [jbrowse-plugin-protein3d](https://github.com/GMOD/jbrowse-plugin-protein3d)

## Citations

- Ghandi et al. (2019).
  [Next-generation characterization of the Cancer Cell Line Encyclopedia](https://doi.org/10.1038/s41586-019-1186-3)
- Kim et al. (2019).
  [Graph-based genome alignment and genotyping with HISAT2 and HISAT-genotype](https://doi.org/10.1038/s41587-019-0201-4)
- Kong-Beltran et al. (2006).
  [Somatic mutations lead to an oncogenic deletion of met in lung cancer](https://doi.org/10.1158/0008-5472.CAN-05-2749)
- Ng et al. (2008).
  [Structural basis for a novel intrapeptidyl H-bond and reverse binding of c-Cbl-TKB domain substrates](https://doi.org/10.1038/emboj.2008.18)
