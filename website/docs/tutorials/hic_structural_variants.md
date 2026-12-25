---
title: Structural variants from Hi-C
sidebar_label: SVs from Hi-C
description:
  Rank chromosome pairs by Hi-C contact to find a cell line's translocations,
  then draw the two chromosomes joined in one view
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

Hi-C counts how often two places in the genome touch in the nucleus. Two
chromosomes rarely touch unless a translocation has joined them. We use this to
find two translocations in the K562 leukemia line, with GM12878, which has
neither, as the control:

- the Philadelphia chromosome, which fuses _BCR_ (chr22) to _ABL1_ (chr9)
- a join of chr3 and chr10

<Figure caption="Hi-C over ABL1 (chr9) and BCR (chr22) in one view, for GM12878 (top) and K562 (bottom). The wedge between the two triangles holds the contacts between the chromosomes." src="/img/hic/bcr_abl1_translocation.png" links="Open this view=hic/bcr_abl1_translocation" />

## Prerequisites

- a JBrowse to paste the tracks into ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- `node` 20 or later, which the
  [ranking script](#rank-the-chromosome-pairs-by-their-hottest-contact) runs on

## The data

The data is deep in situ Hi-C for GM12878 and K562 from ENCODE. The track
configs and the ranking script read both files by URL. To load your own `.hic`
file, change `uri` in a [track config](#add-the-hi-c-tracks).

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                         | File                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| GM12878 in situ Hi-C (ENCSR410MDC) | [ENCFF053VBX.hic](https://encode-public.s3.amazonaws.com/2021/10/28/6f0cc163-86c7-4a68-baac-65af90f5a90d/ENCFF053VBX.hic) |
| K562 in situ Hi-C (ENCSR545YBD)    | [ENCFF080DPJ.hic](https://encode-public.s3.amazonaws.com/2021/10/28/4d332729-3463-4782-b33c-76e4fa8ff72a/ENCFF080DPJ.hic) |

</details>

## Load the GRCh38 assembly

ENCODE aligned both Hi-C libraries to GRCh38.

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

The chr9 and chr22 figures also show NCBI's MANE transcripts as the gene track:

```json addtrack loc=chr22:22,900,000-23,900,000
{
  "trackId": "mane_hg38",
  "name": "MANE 1.0",
  "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/mane/mane.1.0.bb",
  "assemblyNames": ["hg38"]
}
```

## Add the Hi-C tracks

JBrowse reads only the bins on screen from each remote `.hic`.

```json addtrack loc=chr22:22,900,000-23,900,000
{
  "trackId": "hic_gm12878_insitu",
  "name": "GM12878 in situ Hi-C, deep (ENCODE ENCSR410MDC)",
  "uri": "https://encode-public.s3.amazonaws.com/2021/10/28/6f0cc163-86c7-4a68-baac-65af90f5a90d/ENCFF053VBX.hic",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "height": 380,
    "data": { "normalization": "NONE" }
  }
}
```

```json addtrack loc=chr22:22,900,000-23,900,000
{
  "trackId": "hic_k562_insitu",
  "name": "K562 in situ Hi-C (ENCODE ENCSR545YBD)",
  "uri": "https://encode-public.s3.amazonaws.com/2021/10/28/4d332729-3463-4782-b33c-76e4fa8ff72a/ENCFF080DPJ.hic",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "height": 380,
    "data": { "normalization": "NONE" }
  }
}
```

For another ENCODE file, use its direct S3 URL, which is in its metadata under
`cloud_metadata.url`.

JBrowse draws the counts as a triangle: the diagonal runs along the top edge,
and depth below it is genomic separation.

If a track looks like red speckle, step to coarser bins by setting
[`data.resolution`](/docs/config/hicdata/#slot-resolution) to a negative value
([adjusting resolution](/docs/user_guides/hic_track#adjusting-resolution)).

## Rank the chromosome pairs by their hottest contact

A Hi-C file counts contacts between bins, stretches of a fixed length. The
script reads the 1 Mb bins of every pair of chromosomes from both files and
keeps the two bins of each pair that touch most:

```bash
npm install @gmod/hic generic-filehandle2
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/rank_hic_translocations.mjs
# your own files or URLs: node rank_hic_translocations.mjs case.hic control.hic
node rank_hic_translocations.mjs
```

```text output
hottest bin pair of 276 chromosome pairs, 1000000 bp bins, NONE
bin 1             bin 2                  case  control     fold
chr9:130000000    chr22:23000000       228068     2133    346.4
chr9:131000000    chr13:107000000       55495      128   1371.9
chr13:91000000    chr22:22000000        41151      121   1074.6
chr6:38000000     chr16:78000000        17855      380    151.2
chr12:22000000    chr21:24000000        12586      490     82.8
chr3:47000000     chr10:85000000        12334      177    222.0
chr1:107000000    chr18:27000000        12276      255    154.2
chr2:150000000    chr22:22000000        11521      103    351.8
chr5:50000000     chr6:37000000         11367      156    231.6
chr17:43000000    chr22:19000000         7059     1684     13.6
chr9:19000000     chr17:27000000         5091      575     28.6
chr6:135000000    chr18:27000000         4740      112    133.4
chr1:109000000    chr20:32000000         4503     1435     10.2
chr3:139000000    chr18:26000000         3993      220     58.0
chr2:65000000     chr11:119000000        3158      581     17.5
```

`fold` is the case over the control, scaled to one depth, with one contact added
to the control so an empty bin still divides. Treat each row as a candidate to
open:

- chr9 with chr22, the Philadelphia chromosome, ranks first, and chr3 with chr10
  sixth.
- A bin hot in both files is background or a mapping artifact, as chr17 with
  chr22 is: tenth by count, with the second lowest fold.

Two choices matter for your own files:

- **Control depth.** Use a control sequenced at least as deeply as the case. In
  a shallow one, a bin can be empty for want of reads.
- **Normalization.** Rank raw counts (`NONE`, the default). Balancing divides
  out coverage, and so hides an amplified fusion: with
  `--norm INTER_SCALE --res 250000 --pair chr9,chr22`, the bins at _ABL1_ and
  _BCR_ drop off the top of the table.

## Open chr9 and chr22 in one view

Type both locations into the location box, separated by a space:
`chr9:129,730,000-131,730,000 chr22:22,285,000-24,285,000`.

<Video src="/media/hic/two_regions.mp4" caption="A chr22 window entered beside a chr9 one, GM12878 above and K562 below. The wedge between the triangles fills in K562." />

The wedge stays faint unless the two chromosomes are joined. In K562 it holds a
bright block, from the Philadelphia chromosome, t(9;22)(q34;q11)
([Rowley 1973](https://doi.org/10.1038/243290a0)). The figure at the top of the
page shows this view.

## Find the junction and lay the chromosomes end to end

The bright block has a corner where the two chromosomes meet. Rank the 10 kb
bins of this one pair to place it:

```bash
node rank_hic_translocations.mjs --pair chr9,chr22 --res 10000 --top 5
```

```text output
618126 bin pairs of chr9,chr22, 10000 bp bins, NONE
bin 1             bin 2                  case  control     fold
chr9:130730000    chr22:23280000         2021        0   2021.0
chr9:130740000    chr22:23280000         1400        0   1400.0
chr9:130730000    chr22:23270000         1211        1    925.7
chr9:130740000    chr22:23270000         1060        0   1060.0
chr9:130730000    chr22:23170000          983        0    983.0
```

The contacts stop at the breaks, chr22:23.29 Mb and chr9:130.73 Mb. The side of
each break with contacts is the side K562 joined: chr22 below its break, and
chr9 above. To put both breaks at the seam, enter chr22 up to its break, then
chr9 from its own:

`chr22:22,290,000-23,290,000 chr9:130,731,000-131,280,000`

<Figure src="/img/hic/bcr_abl1_join.png" caption="chr22 up to BCR's break, then chr9 from ABL1's. K562's contacts run across the seam as they do within either chromosome, and GM12878's stop at it." links="Open this view=hic/bcr_abl1_join" />

- The chr9 window ends at 131.28 Mb because the contacts do. K562 has many
  copies of this segment, and most of them end there.
- The break in _ABL1_ is in the first intron of its longer transcript, upstream
  of the one drawn here.

## Turn one chromosome round to join chr3 and chr10

The chr3 and chr10 row is a translocation too, joining _CDC25A_ to _GRID1_
([Engreitz et al. 2012](https://doi.org/10.1371/journal.pone.0044196)). Rank its
bins the same way:

```bash
node rank_hic_translocations.mjs --pair chr3,chr10 --res 10000 --top 4
```

```text output
3149045 bin pairs of chr3,chr10, 10000 bp bins, NONE
bin 1             bin 2                  case  control     fold
chr3:48170000     chr10:86080000          212        0    212.0
chr3:48180000     chr10:86080000          198        0    198.0
chr3:48160000     chr10:86080000          119        0    119.0
chr3:48170000     chr10:86070000          101        0    101.0
```

These contacts stop at chr3:48.19 Mb and chr10:86.09 Mb, and lie below the break
on both chromosomes. To put both breaks at the seam, draw chr3 backwards by
adding `[rev]` to its window:

`chr10:56,090,000-86,090,000 chr3:18,190,000-48,190,000[rev]`

At this width, tick **Color scheme → Log scale** in each track's menu to see the
contacts far from the seam.

<Figure src="/img/hic/t3_10_join.png" caption="30 Mb of chr10, then 30 Mb of chr3 drawn right to left. K562's contacts cross the seam along the whole diagonal, and GM12878 has only background there." links="Open this view=hic/t3_10_join" />

## Callers that scan the whole genome

Three callers search a Hi-C library for breakpoints without a list of
candidates:

- [EagleC](https://github.com/XiaoTaoWang/EagleC), a deep-learning model that
  reads `.cool` files
- [hic_breakfinder](https://github.com/dixonlab/hic_breakfinder), which reads a
  BAM
- [HiNT](https://github.com/parklab/HiNT), which reads `.hic` or `.cool`

Each writes a text table of its own. Rewrite the table as BEDPE to load the
calls as [arcs](/docs/config_guides/hic_track#loops-and-interactions-as-arcs)
beside the matrix.

## See also

- [](/docs/user_guides/hic_track)
- [](/docs/config_guides/hic_track)
- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/cancer_sv)
- [](/docs/tutorials/k562_fusions)
- [](/docs/user_guides/sv_visualization)

## External links

- [HiGlass](https://higlass.io/)
