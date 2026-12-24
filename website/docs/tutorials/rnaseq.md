---
title: Compare splicing between two tissues in RNA-seq reads
sidebar_label: RNA-seq (reads and splicing)
description:
  Find an exon that one tissue skips from read coverage, splice arcs and
  junction counts, then load RNA-seq reads of your own
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

RNA-seq reads show which exons of a gene a tissue uses. Reads pile up over the
exons, and a read that crosses a splice junction aligns in two pieces with the
intron between them. We compare skeletal muscle with liver at _ATP5F1C_, a gene
both tissues express, where muscle leaves out an exon that liver keeps.

<Figure caption="The last exons of ATP5F1C: coverage and splice arcs for muscle above and liver below, each arc labeled with its read count. The box marks the exon muscle skips." src="/img/rnaseq/atp5f1c_muscle_vs_liver.png" />

## Prerequisites

- a JBrowse instance: the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop)
- for reads of your own, samtools to index the BAM, and regtools with htslib
  (`bgzip`, `tabix`) for the junction table

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,regtools -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib regtools
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,regtools -->

## The data

Total RNA-seq from the gastrocnemius muscle and the liver of one ENCODE donor.
Both libraries are paired-end, 2x101 bp and stranded, and ENCODE aligned both
with STAR to GRCh38. The files below hold the reads around _ATP5F1C_.

Nothing to download: the track configs below read these files by URL.
[Load your own RNA-seq reads](#load-your-own-rna-seq-reads) covers a BAM of
yours.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                        | File                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Skeletal muscle reads, from [ENCSR678TMV](https://www.encodeproject.org/experiments/ENCSR678TMV/) | [ENCFF118PSU.muscle.slice.bam](https://jbrowse.org/demos/rnaseq/ENCFF118PSU.muscle.slice.bam)                                                                                                                            |
| Liver reads, from [ENCSR226KML](https://www.encodeproject.org/experiments/ENCSR226KML/)           | [ENCFF142RGB.liver.slice.bam](https://jbrowse.org/demos/rnaseq/ENCFF142RGB.liver.slice.bam)                                                                                                                              |
| The regtools junction table of each BAM                                                           | [ENCFF118PSU.muscle.junctions.bed.gz](https://jbrowse.org/demos/rnaseq/ENCFF118PSU.muscle.junctions.bed.gz)<br>[ENCFF142RGB.liver.junctions.bed.gz](https://jbrowse.org/demos/rnaseq/ENCFF142RGB.liver.junctions.bed.gz) |

</details>

## Load the genes and both tissues' reads

The reads are aligned to GRCh38, so we load that assembly, then the RefSeq genes
and one alignments track per tissue:

```json addassembly genome=hg38
{
  "name": "hg38",
  "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz",
  "refNameAliases": {
    "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
  },
  "cytobands": "https://jbrowse.org/genomes/GRCh38/cytoBand.txt"
}
```

```json addtrack loc=chr10:7,787,000-7,809,000
{
  "trackId": "ncbi_refseq_genes",
  "name": "NCBI RefSeq genes",
  "uri": "https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz",
  "assemblyNames": ["hg38"]
}
```

```json addtrack loc=chr10:7,787,000-7,809,000
{
  "trackId": "muscle_reads",
  "name": "Skeletal muscle RNA-seq (ENCSR678TMV)",
  "uri": "https://jbrowse.org/demos/rnaseq/ENCFF118PSU.muscle.slice.bam",
  "assemblyNames": ["hg38"]
}
```

```json addtrack loc=chr10:7,787,000-7,809,000
{
  "trackId": "liver_reads",
  "name": "Liver RNA-seq (ENCSR226KML)",
  "uri": "https://jbrowse.org/demos/rnaseq/ENCFF142RGB.liver.slice.bam",
  "assemblyNames": ["hg38"]
}
```

## Read coverage and splice arcs over ATP5F1C

Type `chr10:7,787,000-7,809,000` into the location box to see the whole gene.
Then pick **Show → Show aggregate arc counts** in each reads track's menu, which
prints read counts on the splice arcs. An arc too narrow for its number gets one
as you zoom in.

<Figure caption="Muscle reads over ATP5F1C. Each arc joins two exons, its number counts the reads that cross that junction, and the teal lines in the pileup are the introns those reads skip." src="/img/rnaseq/atp5f1c_gene.png" />

An alignments track has three parts:

- **Coverage** is the number of reads over each base. It rises over the exons.
  The few reads inside introns come mostly from RNA that was not spliced yet,
  which a total RNA library includes.
- **Splice arcs** each join the end of one exon to the start of the next. A
  heavier arc has more reads. Salmon marks a transcript on the forward strand,
  as _ATP5F1C_ is, and purple one on the reverse strand, as its neighbor _KIN_
  is.
- **The pileup** draws each read as a box, and a spliced read as boxes joined by
  a thin teal line.

The line stands for a gap the aligner wrote into the read's CIGAR string, the
field of a BAM record that says how the read aligns. Many muscle reads at the
end of this gene have the CIGAR `31M4804N70M`: 31 bases in one exon, a
4,804-base intron, and 70 bases in the next exon.

## Find the exon that muscle skips

Zoom to the end of the gene with `chr10:7,802,200-7,808,100`, and untick **Show
→ Show pileup** in both tracks. Each track scales its coverage to its own
deepest exon, so put them on one axis: open **Advanced → Coverage axis...** in
the muscle track's menu and tick the liver track under **Share axis with**. The
view is now the one at the top of the page.

<Tour name="rnaseq/share_coverage_axis" caption="Hide both pileups and share the axis yourself, with each menu pointed out in JBrowse." />

On a shared axis, equal heights are equal numbers of reads. The axis does not
correct for sequencing depth, and the muscle library has 60.9 million read pairs
to the liver's 41.2 million, so a taller exon in muscle does not by itself mean
more RNA. Compare each exon with its neighbors in the same track instead. To
compare a gene's expression between samples, load coverage bigWigs normalized
for depth as [quantitative tracks](/docs/user_guides/quantitative_track).

The gene has a 37-base exon just before its last one. In liver it has about as
many reads as the last exon, and in muscle almost none. The arcs show how the
reads join up around it:

| Junction                                    | Muscle reads | Liver reads |
| ------------------------------------------- | ------------ | ----------- |
| Previous exon to the 37-base exon           | 10           | 216         |
| 37-base exon to the last exon               | 11           | 441         |
| Previous exon to the last exon, skipping it | 365          | 12          |
| Transcripts that include the exon           | 3%           | 96%         |

The last row is estimated from the other three. Two junctions lead into and out
of the exon and one passes over it, so the share is _I_ / (_I_ + _S_), where _I_
is the average of the first two counts and _S_ is the third.[^reads] Depth
cancels out of this ratio, so it compares across libraries.

The exon changes the end of the protein, which gains one last amino acid, an
aspartate, when the exon is kept. RefSeq names the two forms after the liver (L)
and the heart (H). [Hayakawa et al.](#citations) report the same pattern: heart
and skeletal muscle leave the exon out.

To see the reads themselves, zoom in on the exon with
`chr10:7,806,700-7,807,900`, turn **Show → Show pileup** back on, and untick
**Show → Show aggregate arcs**:

<Figure caption="Reads at the boxed exon. In muscle, above, most of the teal intron lines run straight across it. In liver, below, the reads have a block in it." src="/img/rnaseq/atp5f1c_exon_reads.png" />

RefSeq has transcripts of both kinds, with the exon and without it. One donor
shows the pattern, and testing it takes replicates: the
[transcript usage tutorial](/docs/tutorials/dtu) runs a test on four muscle and
four liver samples and colors this gene's transcripts by the result.

## Load a junction table from STAR or regtools

A junction table lists every splice junction in a library with its read count.
Drawing it needs no reads, so it stays quick over a whole chromosome. One `awk`
command turns either tool's table into BED, with the intron as the interval and
the read count as the score.

**STAR** writes `SJ.out.tab` beside every BAM:

```bash
# column 4 is the strand: 1 = +, 2 = -, 0 = undetermined
# BED starts count from 0, so the start moves back one
# column 7 counts the uniquely mapped reads
awk -v OFS='\t' '{
  s = $4 == 1 ? "+" : $4 == 2 ? "-" : "."
  print $1, $2 - 1, $3, "junc" NR, $7, s
}' SJ.out.tab > junctions.bed
```

**regtools** counts the junctions in a BAM from any spliced aligner:

<!-- from: scripts/build_rnaseq_tissues.sh -->

```bash
# -s RF: a dUTP library, whose first read runs against the transcript;
#   FR for a ligation library, XS to use the aligner's strand tag
# regtools leaves out introns under 70 bp; for a species with shorter ones, set
#   the minimum with -m, as in -m 20
regtools junctions extract -s RF rnaseq.bam -o regtools.bed
# regtools starts and ends each row at the outermost read bases, so taking off
#   the row's two blocks (column 11) leaves the intron
awk -v OFS='\t' '{
  split($11, block, ",")
  print $1, $2 + block[1], $3 - block[2], $4, $5, $6
}' regtools.bed > junctions.bed
```

If you do not know the library type, pick **Color by → First-of-pair strand** in
the reads track and look at a gene on the plus strand. A dUTP library's reads
turn purple (**First-of-pair reverse**), as these two libraries' do, and a
ligation library's turn salmon (**First-of-pair forward**).

Sort, compress and index either BED:

```bash
sort -k1,1 -k2,2n junctions.bed | bgzip > junctions.bed.gz
tabix -p bed junctions.bed.gz
```

The track below draws one arc per junction and prints the read count on it. The
arc is wider with more reads, and the `filter` drops junctions with fewer than
five:

```json addtrack loc=chr10:7,787,000-7,809,000
{
  "type": "FeatureTrack",
  "trackId": "muscle_junctions",
  "name": "Skeletal muscle splice junctions (regtools)",
  "uri": "https://jbrowse.org/demos/rnaseq/ENCFF118PSU.muscle.junctions.bed.gz",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "transform": [{ "type": "filter", "expr": "jexl:feature.score >= 5" }],
      "marks": [
        {
          "mark": "link",
          "encoding": {
            "strokeWidth": {
              "field": "score",
              "scale": { "type": "log", "range": [1, 8] }
            }
          }
        },
        { "mark": "text", "encoding": { "text": "score" }, "maxBpPerPx": 50 }
      ]
    }
  ]
}
```

The liver track is the same config with the `trackId` `liver_junctions`, the
`name` `Liver splice junctions (regtools)` and the liver table's `uri`.

Go back to `chr10:7,787,000-7,809,000`, and close the two reads tracks if they
crowd the view:

<Figure caption="The regtools tables for both tissues over all of ATP5F1C. The box marks the exon muscle skips, and the arcs have the read counts the BAM tracks show." src="/img/rnaseq/atp5f1c_junction_table.png" />

STAR's table also says which junctions its annotation already had. The
[mark display examples](/docs/config_guides/mark_display_examples#splice-junctions-annotated-and-novel)
keep that column and color annotated and novel junctions apart.

## Load your own RNA-seq reads

JBrowse draws the arcs from any coordinate-sorted BAM or CRAM made by a spliced
aligner, such as STAR, HISAT2 or minimap2. With STAR:

```bash
# star_index is built once per genome with STAR --runMode genomeGenerate
# intronMotif writes the XS strand tag, which regtools reads with -s XS
STAR --genomeDir star_index --readFilesIn R1.fq.gz R2.fq.gz \
  --readFilesCommand gzip -dc --outSAMtype BAM SortedByCoordinate \
  --outSAMstrandField intronMotif
samtools index Aligned.sortedByCoord.out.bam
```

Each sample is one track. JBrowse finds the `.bai` beside the BAM, and
`assemblyNames` is the assembly the reads were aligned to:

```json addtrack
{
  "trackId": "my_rnaseq",
  "name": "My RNA-seq",
  "uri": "https://yourhost/rnaseq.bam",
  "assemblyNames": ["hg38"]
}
```

For an organism JBrowse does not host, load its FASTA first
([assemblies guide](/docs/config_guides/assemblies)).

## Reproduce it end to end

[`build_rnaseq_tissues.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_rnaseq_tissues.sh)
makes the four files the tracks read. The script:

- Streams each tissue's BAM from ENCODE and keeps the reads around _ATP5F1C_.
  ENCODE has no index for these files, so it reads each one from the start,
  about 8 GB in all, and saves about 1 MB.
- Counts each BAM's splice junctions with regtools.
- Converts the counts to indexed BED.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_rnaseq_tissues.sh
bash build_rnaseq_tissues.sh rnaseq_tissues   # writes ./rnaseq_tissues/
```

## See also

- [](/docs/tutorials/dtu)
- [](/docs/tutorials/circular_rna)
- [](/docs/tutorials/protein_variants_met_exon14)
- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/tutorials/new_genome)
- [](/docs/user_guides/alignments_track)
- [](/docs/user_guides/gene_track)

## Citations

- Hayakawa et al. (2002).
  [Muscle-specific exonic splicing silencer for exon exclusion in human ATP synthase gamma-subunit pre-mRNA](https://doi.org/10.1074/jbc.M110138200),
  which locates the sequence in this exon that makes muscle skip it.

[^reads]:
    The counts are alignments. A read the aligner placed in several ways counts
    once for each placement, and two mates that both cross the junction count
    twice. JBrowse and regtools count this way. Column 7 of STAR's table counts
    a uniquely mapped pair once.
