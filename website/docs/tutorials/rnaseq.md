---
title: RNA-seq visualization
description: Spliced reads, splice arcs, and strand-specific coverage in RNA-seq
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

An RNA-seq read mapped back to the genome spans the introns spliced out of the
transcript as gaps, and the aligner writes each gap into the read's CIGAR
string. In a stranded library the pair flags also mark which strand the
transcript came from. JBrowse draws splice arcs and strand coloring from those
two BAM fields. We:

- load the stranded reads and RefSeq genes on hg19, and read coverage and splice
  arcs over _ACTB_
- sort and filter to the spliced reads, then load IsoSeq long reads over the
  same gene
- color and group the reads by first-of-pair strand where genes on opposite
  strands sit close together
- draw a circular RNA's back-splice from split reads, set RNase R-treated reads
  beside untreated ones, and follow nanopore reads around a circle
- load STAR, regtools and portcullis junction tables as arc tracks, then align
  your own reads with STAR and load them the same way

## Prerequisites

- a JBrowse instance: the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop)
- for your own reads, a spliced aligner such as
  [STAR](https://github.com/alexdobin/STAR), and samtools to index its output

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools -->

```bash
# Debian/Ubuntu
sudo apt install samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools
```

<!-- END GENERATED TUTORIAL_INSTALL samtools -->

## The data

The hg19 alignments, long reads, gene models and junction table behind the
figures, and the hg38 circular RNA reads, hosted on jbrowse.org's demo bucket.

Nothing to download: the track configs below read these files by URL.
[Load your own RNA-seq reads the same way](#load-your-own-rna-seq-reads-the-same-way)
covers reads of your own.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                                                                      | File                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The paired-end stranded RNA-seq alignments behind every short-read figure on this page, from the sample files listed at [RSeQC](https://rseqc.sourceforge.net/) | [Pairend_StrandSpecific_51mer_Human_hg19.bam](https://s3.amazonaws.com/jbrowse.org/genomes/hg19/paired_end_rnaseq/Pairend_StrandSpecific_51mer_Human_hg19.bam)                                                                                                                                                                                         |
| The IsoSeq long-read alignments over _ACTB_                                                                                                                     | [hq_isoforms.fasta.bam](https://s3.amazonaws.com/jbrowse.org/genomes/hg19/alzheimers_isoseq/hq_isoforms.fasta.bam)                                                                                                                                                                                                                                     |
| The regtools junction table built from the stranded BAM                                                                                                         | [rnaseq_junctions.bed.gz](https://jbrowse.org/demos/rnaseq/rnaseq_junctions.bed.gz)                                                                                                                                                                                                                                                                    |
| The HeLa RNase R-treated and untreated reads, the HEK293 isoCirc reads and the back-splice table, on hg38                                                       | [SRR1636985.slice.bam](https://jbrowse.org/demos/circrna/SRR1636985.slice.bam)<br>[SRR1637089.slice.bam](https://jbrowse.org/demos/circrna/SRR1637089.slice.bam)<br>[SRR10612055.slice.bam](https://jbrowse.org/demos/circrna/SRR10612055.slice.bam)<br>[SRR1636985.backsplice.bed.gz](https://jbrowse.org/demos/circrna/SRR1636985.backsplice.bed.gz) |

</details>

## Load the hg19 assembly, the stranded reads and RefSeq genes

The alignments are against hg19, so we load that assembly with an alias file
that maps the chromosome names in the BAM and the gene models to the assembly's.
Then we add the stranded paired-end reads and the RefSeq gene models, each with
its index beside it:

```json addassembly genome=hg19
{
  "name": "hg19",
  "uri": "https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz",
  "refNameAliases": {
    "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/hg19/hg19_aliases.txt"
  },
  "cytobands": "https://jbrowse.org/ucsc/hg19/cytoBandIdeo.bed.gz"
}
```

```json addtrack loc=chr7:5,566,500-5,570,500
{
  "trackId": "rnaseq_paired_stranded",
  "name": "Paired-end stranded RNA-seq (RSeQC sample)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/hg19/paired_end_rnaseq/Pairend_StrandSpecific_51mer_Human_hg19.bam",
  "assemblyNames": ["hg19"]
}
```

```json addtrack
{
  "trackId": "ncbi_refseq_hg19",
  "name": "NCBI RefSeq genes (hg19)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/hg19/ncbi_refseq/GRCh37_latest_genomic.sort.gff.gz",
  "assemblyNames": ["hg19"]
}
```

## Read the splice arcs over ACTB

Type `chr7:5,566,500-5,570,500` into the location box. The gene there is _ACTB_,
a compact gene with deep read coverage.

The thin teal lines spanning a gap are spliced alignments, where a read maps
partly to one exon and partly to the next, skipping the intron between them.

<Figure caption="RNA-seq reads over ACTB: each purple arc joins two exons (purple for the reverse strand, ACTB's), and the teal lines in the pileup are the introns the spliced reads skip." src="/img/rnaseq/basic.png" />

A spliced aligner like [STAR](https://github.com/alexdobin/STAR) split-maps a
read that crosses an intron and encodes the skip in its CIGAR string, the
SAM/BAM field describing how a read aligns to the reference.

A spliced read in the _ACTB_ pileup (reads here are 51 bp) has a CIGAR like
this, spaced out for readability:

```text
18M 95N 33M
```

The CIGAR reads as 18 bp (`M`, match) aligned to one exon, a 95 bp skip (`N`)
across the intron, and 33 bp (`M`) aligned to the next.

JBrowse computes the arcs on the fly from the skips in the reads in view, and
colors each arc by transcript strand, salmon for forward and purple for reverse.
It finds the strand two ways:

- **Tags.** `XS` and `TS` hold the strand directly. minimap2's `ts` is relative
  to the read, so JBrowse combines it with the strand the read aligned to.
- **Splice motif.** A BAM from STAR without `--outSAMstrandField intronMotif`
  has no tags, so JBrowse reads the first and last two bases of the intron off
  the reference: GT-AG on the forward strand reads as CT-AC on the reverse.
  JBrowse draws a junction in the neutral color when its reads disagree. It does
  the same when its motif is none of GT-AG, GC-AG and AT-AC. Hovering an arc
  shows the motif beside the read count.

## Pick out spliced reads in a deep pileup

A deeply covered gene has more reads than the track shows at once. The histogram
above the pileup counts the reads at each position, and **Read height →
Compact** in the track menu packs more of the stack into view. In the compact
_ACTB_ stack, reads with a skip sit among many more that have none. Three
track-menu settings separate the splicing evidence from the rest.

**Sort by → Spliced reads first** puts every read whose CIGAR has a skip in the
first rows, so the junction-spanning reads sit together at the top of the
pileup.

<Figure caption="The ACTB pileup at compact read height, in file order above and sorted with spliced reads first below, where the teal skips fill the top rows." src="/img/rnaseq/sort_spliced_first.png" links="File order=rnaseq/deep_pileup_file_order,Spliced first=rnaseq/deep_pileup_spliced_first" />

**Filter by → Spliced reads → Only spliced reads** sets a `filter` that drops
every read without a skip from the pileup, leaving the junction-spanning
evidence alone. The coverage histogram still counts every read. **Hide spliced
reads** in the same submenu is the complement.

**Filter by → Non-canonical junctions → Hide non-canonical junctions** drops
every arc whose intron does not begin and end with GT-AG, GC-AG or AT-AC on
either strand. Raising **Min reads at a junction** in **Filter by → More
filters...** also drops thin arcs, along with any real junction few reads
support.

<Figure caption="Every junction above, where two thin red arcs mark non-canonical splices; below, the filter has dropped them and kept the purple canonical arcs." src="/img/rnaseq/hide_non_canonical.png" links="All junctions=rnaseq/junctions_all,Canonical only=rnaseq/junctions_canonical_only" />

## Follow whole transcripts in IsoSeq reads over ACTB

A short read crosses at most one or two junctions, so the arcs alone do not show
which exons sit together in one transcript. A long read (PacBio IsoSeq,
Nanopore) often spans a whole transcript, aligning across every exon with one
`N` skip per intron, and JBrowse draws the same arcs and connectors from those
skips. The IsoSeq alignments are a second BAM on the same assembly:

```json addtrack loc=chr7:5,566,500-5,570,500
{
  "trackId": "alzheimers_isoseq",
  "name": "IsoSeq high-quality isoforms",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/hg19/alzheimers_isoseq/hq_isoforms.fasta.bam",
  "assemblyNames": ["hg19"]
}
```

<Figure caption="IsoSeq reads over ACTB: each read runs the gene end to end, with a teal skip across every intron, so one molecule joins all six exons." src="/img/rnaseq/longread_isoseq.png" />

## Color and group reads by strand {#strand-specific-rna-seq}

The arc colors give the transcript strand of the spliced reads, and an unspliced
read has none. In a _strand-specific_ library, whether a read is the first or
second mate of its pair gives the transcript strand, so every read has a strand.
The read strands separate genes close together or overlapping on opposite
strands. Kits differ in which mate runs along the transcript: in a dUTP library
it is the second, so a plus-strand gene's reads are **First-of-pair reverse**,
and in a ligation library it is the first, so they are forward.

The surfeit locus is a tight cluster of genes on alternating strands (_RPL7A_,
_SURF1_, _SURF2_, _SURF4_). Type `chr9:136,214,000-136,229,000` into the
location box, then pick this path from the track menu:

**Color by → First-of-pair strand**

<Figure caption="The surfeit locus colored by first-of-pair strand: each gene's reads take its strand, pink for RPL7A and SURF2 on the plus strand, purple for SURF1 on the minus." src="/img/rnaseq/strand_specific.png" />

To compare the strands over a whole gene, **Group by → First-of-pair strand**
applies a `facet`, one section per strand, each with a coverage histogram drawn
from that section's reads, forward and reverse on one autoscaled axis. To keep
only the two histograms, untick **Show → Show pileup**.

On chr6, _NELFE_ and _SKIV2L_ sit back to back on opposite strands. Type
`chr6:31,920,500-31,933,000` into the location box:

<Figure caption="NELFE and SKIV2L grouped by first-of-pair strand: the reads of SKIV2L, on the plus strand, fill the forward section, and those of NELFE, on the minus, the reverse." src="/img/rnaseq/strand_split_coverage.png" />

## Draw a circular RNA's back-splice from split reads

Every junction so far joins an exon to a downstream one. A circular RNA joins
the end of an exon back to the start of an upstream one. A short read across
that joint aligns in two pieces, and the aligner writes the second piece into
the read's `SA` tag. JBrowse counts split-read junctions in the aggregate arcs
beside the N-gap splices, one arc per junction, and colors each by its class. A
back-splice is a duplication-type split, drawn in the teal JBrowse uses for an
RL pair (mates pointing away from each other). **Split-read junctions → Hide
split-read junctions** in **Filter by → More filters...** turns them off.

STAR writes `SA` tags in chimeric mode. With its defaults it soft-clips the
joint, so no back-splice arc appears:

```bash
# WithinBAM writes each chimeric piece as a supplementary record with an SA tag;
#   Junctions also writes Chimeric.out.junction, STAR's own back-splice table
# chimSegmentMin: the shortest piece of a read that counts as its own segment
STAR --genomeDir star_index --readFilesIn r1.fq.gz r2.fq.gz \
  --readFilesCommand gzip -dc --outSAMtype BAM SortedByCoordinate \
  --chimOutType WithinBAM SoftClip Junctions \
  --chimSegmentMin 15 --chimJunctionOverhangMin 15
```

STAR's `Chimeric.out.junction` lists every chimeric read. A back-splice is a row
on one chromosome and strand whose acceptor lies upstream of its donor. Columns
2 and 5 give the intron base beside the junction on the donor and acceptor
sides, so on the plus strand the circle runs from one base after column 5 to one
base before column 2, and the minus strand mirrors that. The command below
counts distinct reads per back-splice and keeps those with at least two:

```bash
awk -F'\t' -v OFS='\t' '$1 !~ /^#/ && $1 == $4 && $3 == $6 && $7 >= 0 &&
  (($3 == "+" && $5 < $2) || ($3 == "-" && $5 > $2)) {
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

The
[circRNA demo](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/demos/circrna/config.json)
holds HeLa RNA-seq treated with RNase R, which digests linear RNA and leaves the
circles, aligned that way on hg38, and STAR's own back-splice table beside it.
The assembly is hg38:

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

The reads load as an alignments track with aggregate arc counts shown:

```json addtrack loc=chr7:100,021,500-100,026,000
{
  "type": "AlignmentsTrack",
  "trackId": "hela_rnaser_reads",
  "name": "HeLa RNase R+ RNA-seq (SRR1636985)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/circrna/SRR1636985.slice.bam",
  "displayDefaults": {
    "height": 300,
    "junctions": { "labels": { "show": true } },
    "filter": [{ "field": "mapq", "gte": 1 }]
  }
}
```

The back-splice table is a BED of junctions, drawn as arcs whose width scales
with the read count:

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

Type `chr7:100,023,200-100,024,600` into the location box. At _ZKSCAN1_ the
circle spans two exons:

<Figure caption="ZKSCAN1: the reads' teal back-splice arc counts 31 reads, as STAR's table above does; the pink arc under it is the linear splice between the circle's two exons." src="/img/circrna/zkscan1_backsplice.png" links="Open this view=circrna/zkscan1_backsplice" />

RNase R digests linear RNA and leaves the circles, so after treatment a circle's
back-splice should keep its reads while the linear splices into and out of its
exons lose theirs. The same HeLa RNA left untreated is the control:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "hela_control_reads",
  "name": "HeLa ribominus RNA-seq, no RNase R (SRR1637089)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/circrna/SRR1637089.slice.bam",
  "displayDefaults": {
    "height": 300,
    "junctions": { "labels": { "show": true } },
    "filter": [{ "field": "mapq", "gte": 1 }]
  }
}
```

<Figure caption="ZKSCAN1 with RNase R above and untreated below: the linear splices into and out of the circle fall away under RNase R, and the back-splice stays." src="/img/circrna/zkscan1_rnase_vs_control.png" links="Open this view=circrna/zkscan1_rnase_vs_control" />

A nanopore read of a circle can run around it several times, and the aligner
writes each lap as a separate piece. isoCirc enriches circles and copies each
one round and round by rolling-circle amplification, so its reads are long runs
of laps. The demo holds HEK293 isoCirc reads aligned with `minimap2 -ax splice`:

```json addtrack loc=chrX:140,782,800-140,785,000
{
  "type": "AlignmentsTrack",
  "trackId": "hek293_isocirc_reads",
  "name": "HEK293 isoCirc nanopore reads (SRR10612055)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/circrna/SRR10612055.slice.bam",
  "displayDefaults": {
    "height": 300,
    "junctions": { "labels": { "show": true } }
  }
}
```

_CDR1as_ is a single-exon circle antisense to _CDR1_. Type
`chrX:140,782,800-140,785,000` into the location box. In the aggregate arcs,
JBrowse counts every lap of every read as a crossing of the back-splice, and the
pileup shows the pieces of each read stacked over the one exon:

<Figure caption="CDR1as in HEK293 isoCirc reads: the teal back-splice arc spans the one exon, and its count is laps, not reads." src="/img/circrna/cdr1as_isocirc.png" links="Open this view=circrna/cdr1as_isocirc" />

## Load STAR, regtools and portcullis junction tables

The read counts on a reads track's aggregate arcs come from the reads in view. A
junction table from an RNA-seq pipeline adds whole-library read counts, an
annotated-or-novel flag and portcullis's filtering verdict. One `awk` line
converts each table to BED, with the intron as the interval, the read count as
the score, then the strand and the tool's own columns, and JBrowse draws the BED
as arcs on a feature track. Sort and index all three the same way:

```bash
sort -k1,1 -k2,2n junctions.bed | bgzip > junctions.bed.gz
tabix -C -p bed junctions.bed.gz
```

**STAR** writes `SJ.out.tab` with the intron as 1-based inclusive coordinates,
then the strand, the motif as a STAR code (0 is non-canonical), the annotated
flag and the unique and multi-mapping read counts:

```bash
awk -v OFS='\t' '{
  # column 4: 1 = +, 2 = -, 0 = undetermined
  s = $4 == 1 ? "+" : $4 == 2 ? "-" : "."
  # BED is 0-based half-open, so the start moves back one
  print $1, $2 - 1, $3, "junc" NR, $7, s, $5, $6
}' SJ.out.tab > junctions.bed
```

**regtools** reads the junctions straight out of the BAM, then annotates each
against a GTF with its splice-site motif and whether an annotated transcript
joins that donor to that acceptor. The annotated table has a header row and
gives the last base of one exon and the first base of the next, so the intron
ends one base before `end`:

<!-- from: scripts/build_rnaseq_junctions.sh -->

```bash
# -s FR: a stranded library whose first read runs along the transcript;
#   RF for a dUTP library
regtools junctions extract -s FR rnaseq.bam -o regtools.bed
# annotate reads a plain GTF, not a gzipped one
regtools junctions annotate regtools.bed genome.fa genes.gtf -o annotated.tsv
# column 7 is the motif, column 14 the known-junction flag
awk -F'\t' -v OFS='\t' 'NR > 1 { print $1, $2, $3 - 1, $4, $5, $6, $7, $14 }' \
  annotated.tsv > junctions.bed
```

**portcullis** writes a header row naming its columns, so the recipe reads them
by name. `nb_raw_aln` is the raw supporting-read count, `canonical_ss` is `C`,
`S` or `N` for canonical, semi-canonical and non-canonical:

```bash
awk -F'\t' -v OFS='\t' '
  NR == 1 { for (i = 1; i <= NF; i++) c[$i] = i; next }
  {
    # start is 0-based and end is inclusive, so end moves forward one
    print $c["refname"], $c["start"], $c["end"] + 1, "junc_" $c["index"],
      $c["nb_raw_aln"], $c["consensus-strand"], $c["canonical_ss"]
  }
' 3-filt/portcullis_filtered.pass.junctions.tab > junctions.bed
```

The config below loads the regtools file built from this page's BAM as a feature
track. In [grammar-of-graphics](/docs/config_guides/mark_display) terms, the
`link` mark is the shape drawn for each junction, `strokeWidth` scales with read
count, `color` is a color scale on the known-junction flag against RefSeq, and
`filter` drops records. `columnNames` names the extra columns so the color scale
can read them:

```json addtrack loc=chr11:49,220,500-49,231,500
{
  "type": "FeatureTrack",
  "trackId": "rnaseq_junctions_hg19",
  "name": "Splice junctions (regtools)",
  "category": ["RNA-seq"],
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/rnaseq/rnaseq_junctions.bed.gz",
    "csi": true,
    "columnNames": [
      "chrom",
      "chromStart",
      "chromEnd",
      "name",
      "score",
      "strand",
      "splice_site",
      "known_junction"
    ]
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "rnaseq_junctions_hg19-LinearMarkDisplay",
      "transform": [
        {
          "type": "filter",
          "expr": "jexl:feature.score >= 3 && feature.splice_site in ['GT-AG', 'GC-AG', 'AT-AC']"
        }
      ],
      "marks": [
        {
          "mark": "link",
          "encoding": {
            "strokeWidth": {
              "field": "score",
              "scale": { "type": "log", "range": [1, 8] }
            },
            "color": {
              "field": "known_junction",
              "scale": {
                "type": "ordinal",
                "domain": ["1", "0"],
                "range": ["#377eb8", "#e41a1c"],
                "names": ["annotated", "novel"]
              },
              "legend": { "title": "RefSeq" }
            }
          }
        },
        { "mark": "text", "encoding": { "text": "score" }, "maxBpPerPx": 50 }
      ]
    }
  ]
}
```

The `filter` applies the aggregate arcs' read-support floor to the whole-library
counts in the file and keeps the canonical motifs, which drops the duplicate of
a junction that wrong-strand reads create on the opposite strand. The color's
`scale.domain` lists the `known_junction` values as strings because the adapter
reads extra columns as text.

**Advanced → Edit plot...** in the track menu edits the same marks, colors and
filter on an open track.

Type `chr11:49,220,500-49,231,500` into the location box, the 5' end of _FOLH1_,
where the track gives the junctions RefSeq annotates a different color from
those found in this library alone:

<Figure caption="FOLH1's 5' end: RefSeq transcripts above the library's junctions, blue where an annotated transcript joins the two ends and red where none does." src="/img/rnaseq/junction_track.png" links="Open this view=rnaseq/junction_track" />

To load the other tables:

- For the STAR file, the `columnNames` end in `motif` and `annotated`, the
  color's `field` is `annotated`, and the `filter`'s `expr` is
  `jexl:feature.score >= 3 && feature.motif != '0'`.
- For the portcullis file, the `columnNames` end in `strand` and `canonical_ss`,
  the color's `field` is `canonical_ss`, its `scale.domain` `["C", "S", "N"]`,
  and its `scale.names` canonical, semi-canonical and non-canonical, with a
  third color in `scale.range`. The `filter`'s `expr` is
  `jexl:feature.score >= 3 && feature.canonical_ss != 'N'`.

The `filter` looks columns up by name, and a column the file lacks is empty, so
the config's `splice_site` test would hide every junction in either file.

## Load your own RNA-seq reads the same way

STAR aligns reads of your own into a sorted BAM.
`--outSAMstrandField intronMotif` writes the `XS` strand tag that colors the
splice arcs above:

```bash
STAR --genomeDir star_index --readFilesIn R1.fq.gz R2.fq.gz \
  --readFilesCommand gzip -dc --outSAMtype BAM SortedByCoordinate \
  --outSAMstrandField intronMotif
samtools index Aligned.sortedByCoord.out.bam
```

The sorted, indexed BAM or CRAM loads as an `AlignmentsTrack` from one `uri`,
and JBrowse finds the `.bai` or `.crai` beside the file:

```json addtrack
{
  "trackId": "my_rnaseq",
  "name": "My RNA-seq",
  "uri": "https://yourhost/rnaseq.bam",
  "assemblyNames": ["hg38"]
}
```

Two more things apply to your own reads:

- **Assembly.** `assemblyNames` must name an assembly already configured in
  JBrowse, the one the reads were aligned to; see the
  [assemblies configuration guide](/docs/config_guides/assemblies).
- **Coverage signal.** A precomputed signal, such as a strand-specific BigWig
  from the aligner, loads separately as a
  [quantitative track](/docs/user_guides/quantitative_track).

## See also

- [](/docs/tutorials/dtu)
- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/tutorials/methylation)
- [](/docs/tutorials/gene_prediction_review)
- [](/docs/tutorials/alphagenome)
- [](/docs/user_guides/alignments_track)
- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/gene_track)
- [](/docs/jbrowse_anywidget)
