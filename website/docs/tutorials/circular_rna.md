---
title: Find a circular RNA by its back-splice
sidebar_label: RNA-seq (circular RNA)
description:
  Align reads so that back-splices are kept, draw one as an arc over its circle,
  and check that it survives RNase R
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

A circular RNA is made when the end of an exon is spliced back to the start of
the same exon or an earlier one. A read across that joint aligns in two pieces,
in the reverse of their genome order, and JBrowse draws it as an arc over the
circle, called a back-splice. We look at a two-exon circle from _ZKSCAN1_ in
HeLa cells, and check it with RNase R, an enzyme that digests linear RNA and
leaves circles.

<Figure caption="ZKSCAN1 with RNase R above and untreated below. RNase R leaves few reads on the linear splice (pink) out of the circle, and the back-splice (teal) stays." src="/img/circrna/zkscan1_rnase_vs_control.png" />

## Prerequisites

- a JBrowse instance: the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop)
- for reads of your own, [STAR](https://github.com/alexdobin/STAR), samtools,
  and htslib (`bgzip`, `tabix`)

<!-- BEGIN GENERATED TUTORIAL_INSTALL star,samtools,htslib -->

```bash
# Debian/Ubuntu
sudo apt install rna-star samtools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge star samtools htslib
```

<!-- END GENERATED TUTORIAL_INSTALL star,samtools,htslib -->

## The data

HeLa total RNA-seq with and without RNase R, from the
[CIRI study](https://doi.org/10.1186/s13059-014-0571-3), aligned to hg38 with
STAR and cut to seven genes that make circular RNAs.

Nothing to download: the track configs below read these files by URL. The first
step makes a BAM and a back-splice table from reads of your own.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                      | File                                                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Reads from RNase R-treated RNA                  | [SRR1636985.slice.bam](https://jbrowse.org/demos/circrna/SRR1636985.slice.bam)                 |
| Reads from untreated RNA                        | [SRR1637089.slice.bam](https://jbrowse.org/demos/circrna/SRR1637089.slice.bam)                 |
| The treated library's back-splices, genome-wide | [SRR1636985.backsplice.bed.gz](https://jbrowse.org/demos/circrna/SRR1636985.backsplice.bed.gz) |

</details>

## Align reads so that a back-splice is kept

STAR aligns against an index, built once per genome from its FASTA and gene
annotation:

```bash
STAR --runMode genomeGenerate --genomeDir star_index \
  --genomeFastaFiles genome.fa --sjdbGTFfile genes.gtf
```

With its default settings, STAR aligns one side of a back-splice read and
soft-clips the other, so no back-splice arc appears. In chimeric mode it aligns
both pieces and names each one's partner in the read's `SA` tag, which JBrowse
reads:

```bash
# WithinBAM writes each chimeric piece as a supplementary record with an SA tag;
#   Junctions also writes Chimeric.out.junction, STAR's own back-splice table
# chimSegmentMin: the shortest piece of a read that counts as its own segment
STAR --genomeDir star_index --readFilesIn r1.fq.gz r2.fq.gz \
  --readFilesCommand gzip -dc --outSAMtype BAM SortedByCoordinate \
  --chimOutType WithinBAM SoftClip Junctions \
  --chimSegmentMin 15 --chimJunctionOverhangMin 15
samtools index Aligned.sortedByCoord.out.bam
```

STAR also writes `Chimeric.out.junction`, which lists every chimeric read. A
back-splice is a row on one chromosome and strand whose acceptor lies upstream
of its donor. Columns 2 and 5 give the intron base beside the junction on the
donor and acceptor sides, so on the plus strand the circle runs from one base
after column 5 to one base before column 2, and the minus strand mirrors that.
The command below counts distinct reads per back-splice and keeps those with at
least two:

```bash
awk -F'\t' -v OFS='\t' '$1 !~ /^#/ && $1 == $4 && $3 == $6 && $7 >= 0 &&
  (($3 == "+" && $5 < $2) || ($3 == "-" && $5 > $2)) {
    # column 7 is -1 when the joint falls between the two mates, unread
    # 1-based intron bases to the circle as a 0-based half-open BED interval
    s = $3 == "+" ? $5 : $2
    e = $3 == "+" ? $2 - 1 : $5 - 1
    k = $1 OFS s OFS e
    # column 10 is the read name: a read counts once however many rows it has
    if (!((k, $10) in seen)) { seen[k, $10] = 1; n[k]++ }
  }
  END { for (k in n) if (n[k] >= 2) print k, n[k] " reads", n[k], "." }' \
  Chimeric.out.junction | sort -k1,1 -k2,2n | bgzip > backsplice.bed.gz
tabix -p bed backsplice.bed.gz
```

To view your own reads, put the URLs of `Aligned.sortedByCoord.out.bam` and
`backsplice.bed.gz` in the track configs below.

## Draw the back-splice over ZKSCAN1

The reads were aligned to hg38, so we load that assembly and the RefSeq genes:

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

```json addtrack
{
  "trackId": "ncbi_refseq_genes",
  "name": "NCBI RefSeq genes",
  "uri": "https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz",
  "assemblyNames": ["hg38"]
}
```

The RNase R-treated reads load as an alignments track. `junctions.labels` prints
a read count on each arc:

```json addtrack loc=chr7:100,021,500-100,026,000
{
  "type": "AlignmentsTrack",
  "trackId": "hela_rnaser_reads",
  "name": "HeLa RNase R+ RNA-seq (SRR1636985)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/circrna/SRR1636985.slice.bam",
  "displayDefaults": {
    "height": 300,
    "junctions": { "labels": { "show": true } }
  }
}
```

The back-splice table is a BED of junctions, drawn as arcs that are wider with
more reads:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hela_rnaser_backsplice",
  "name": "HeLa RNase R+ back-splice junctions (STAR chimeric)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/circrna/SRR1636985.backsplice.bed.gz",
  "displays": [
    {
      "type": "LinearMarkDisplay",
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

Type `chr7:100,023,200-100,024,600` into the location box:

<Figure caption="ZKSCAN1's circle: the back-splice in STAR's table (blue) and in the reads (teal). The thick pink arc under the teal one is the ordinary splice between the circle's two exons." src="/img/circrna/zkscan1_backsplice.png" />

The teal arc runs from the end of exon 3 back to the start of exon 2, and the
reads under it are clipped at both of those ends, where each one's other piece
begins. The arc and the table count the same reads. The thin teal arc that
leaves the view on the left is a second back-splice, from exon 3 to an exon
further upstream. JBrowse colors a back-splice as a duplication-type join, since
the read's pieces are ordered as they are across a tandem duplication in DNA.

## Compare with untreated RNA

A read can also align in back-splice order after an alignment error, or when the
enzyme copying the RNA jumps between templates, so the circle needs a second
test. RNase R digests linear RNA. In a treated library a circle's back-splice
keeps its reads, and the linear splices into and out of its exons lose theirs.
An untreated HeLa library is the control:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "hela_control_reads",
  "name": "HeLa ribominus RNA-seq, no RNase R (SRR1637089)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/circrna/SRR1637089.slice.bam",
  "displayDefaults": {
    "height": 300,
    "junctions": { "labels": { "show": true } }
  }
}
```

Close the back-splice table and type `chr7:100,021,500-100,031,000` into the
location box, which gives the view at the top of the page. The read counts on
the two arcs are:

| Junction                        | RNase R | Untreated |
| ------------------------------- | ------- | --------- |
| Back-splice, exon 3 to exon 2   | 31      | 28        |
| Linear splice, exon 3 to exon 4 | 2       | 75        |

RNase R removes most of the linear splice's reads and leaves the back-splice's.

The untreated library was sequenced about three times as deeply, so compare the
back-splice with the linear splice inside each track, and not one track's count
with the other's.

## See also

- [](/docs/tutorials/rnaseq)
- [](/docs/tutorials/dtu)
- [](/docs/user_guides/alignments_track)

## Citations

- Gao et al. (2015).
  [CIRI: an efficient and unbiased algorithm for de novo circular RNA identification](https://doi.org/10.1186/s13059-014-0571-3),
  the source of the HeLa libraries.
- Liang and Wilusz (2014).
  [Short intronic repeat sequences facilitate circular RNA production](https://doi.org/10.1101/gad.251926.114),
  which uses _ZKSCAN1_ to show how the flanking introns make a circle form.
