---
title: A grammar of graphics over a BAM (NA12878 insert size)
sidebar_label: Marks over a BAM (insert size)
description:
  Declare a read's depth, insert size and mapping quality as the channels of a
  plot, with no variant caller in between, and scan a chromosome for a deletion
guide_category: Tutorials
tutorial_category: Configuration & embedding
---

A read pair that straddles a deletion maps with a long insert (the distance
between its reads), and a heterozygous deletion halves the read depth. In
NA12878's reads on chromosome 20 we:

- load hg38 and the reads as an alignments track
- plot read depth as bars over the _EFCAB8_ deletion, and insert size as one
  point per read pair, so the deletion shows without a variant caller
- bin the long-insert pairs to scan the whole chromosome for clusters

The plots use JBrowse's mark display, which maps feature fields to plot
channels. It is experimental and its config shape may change. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, a `mark` is the
shape drawn and `encoding.y` the y scale.

## Prerequisites

- a JBrowse to open the figures' sessions in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- [samtools](https://www.htslib.org/) and htslib (`bgzip`, `tabix`), for cutting
  the pairs out
- [Node.js](https://nodejs.org/) and the [JBrowse CLI](/docs/cli), for the build
  script

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli -->

## The data

1000 Genomes high-coverage release
([Byrska-Bishop et al. 2022](https://doi.org/10.1016/j.cell.2022.08.004)),
GRCh38.

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) fetches them to
rebuild those results. The marks and the scan step take your own CRAM or BAM.

| What it is                             | File                                                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| NA12878's 30x CRAM, index beside it    | [NA12878.final.cram](https://s3.amazonaws.com/1000genomes/1000G_2504_high_coverage/data/ERR3239334/NA12878.final.cram) |
| UCSC's GRCh38 cytoband table, rehosted | [cytoBand.txt](https://jbrowse.org/genomes/GRCh38/cytoBand.txt)                                                        |

## Load the GRCh38 assembly

JBrowse decodes the CRAM against the assembly the track is added to, so the
assembly must be the GRCh38 sequence the reads were aligned to.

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

The figures also show NCBI's RefSeq genes as a track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "ncbi_refseq_hg38",
  "name": "NCBI RefSeq genes",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz.csi"
      }
    }
  }
}
```

## Plot read depth over the EFCAB8 deletion

The window covers 11 kb of an _EFCAB8_ intron on chromosome 20. The tracks read
NA12878's reads around this page's two deletions, cut from its 1000 Genomes CRAM
by
[`build_1000g_tutorial_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_1000g_tutorial_slices.sh).

```json addtrack loc=chr20:32,934,000-32,945,000
{
  "type": "AlignmentsTrack",
  "trackId": "na12878_read_depth",
  "name": "NA12878 depth (1000 Genomes, 30x)",
  "uri": "https://jbrowse.org/demos/1000g_slices/NA12878.tutorial_windows.cram",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "encoding": { "y": { "axis": { "title": "Read depth" } } },
      "marks": [
        {
          "mark": "bar",
          "transform": [{ "type": "coverage" }],
          "encoding": { "color": { "value": "#c8d8ee" } }
        }
      ]
    }
  ]
}
```

The reads themselves go on a plain alignments track over the same file, one row
per pair (`unit: "chain"`), so a pair whose mates straddle the deletion draws as
one row across it:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "na12878_reads",
  "name": "NA12878 reads (1000 Genomes, 30x)",
  "uri": "https://jbrowse.org/demos/1000g_slices/NA12878.tutorial_windows.cram",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "unit": "chain",
    "encoding": { "color": "insertSizeAndOrientation" }
  }
}
```

Open both tracks at `chr20:32,934,000-32,945,000`.

<Figure src="/img/read_marks/depth.png" caption="An EFCAB8 intron in NA12878: depth halves across the deletion, from about 40 to about 20, since one copy is lost. In the reads below, red rows are pairs whose mates straddle the deletion and tan rows reads split across it." />

## Plot each pair's insert size

A mark display has one y axis, and depth runs in the tens while an insert size
runs in the thousands, so the insert goes on a second track over the same file.
Its `filter` keeps the leftmost mate, where the template length is positive, so
each pair counts once, and drops pairs over 8 kb. On an alignments track `score`
is the mapping quality, and the track colors the points by it.

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "na12878_read_marks",
  "name": "NA12878 insert size (1000 Genomes, 30x)",
  "uri": "https://jbrowse.org/demos/1000g_slices/NA12878.tutorial_windows.cram",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "encoding": { "y": { "axis": { "title": "Insert size (bp)" } } },
      "marks": [
        {
          "mark": "point",
          "transform": [
            {
              "type": "filter",
              "expr": "jexl:feature.template_length > 0 && feature.template_length < 8000"
            }
          ],
          "encoding": {
            "y": "template_length",
            "color": {
              "field": "score",
              "scale": {
                "type": "linear",
                "domainMin": 0,
                "domainMax": 60,
                "range": ["#bdbdbd", "#1f4e9a"]
              },
              "legend": { "title": "Mapping quality" }
            }
          }
        }
      ]
    }
  ]
}
```

Open it above the reads in the same window.

<Figure src="/img/read_marks/insert_size.png" caption="The same window: the pairs whose mates straddle the deletion map about 4.4 kb apart, the 3.9 kb deletion plus the usual insert, as points above, and as the red rows across it in the reads below (tan rows are reads split across it)." />

Click a point to open its read.

## Scan chromosome 20 for clusters of long-insert pairs

A whole chromosome's reads exceed the track's size limit, so we cut the long
pairs out once, one row per pair, into a BED with a header naming its columns.

<!-- from: scripts/build_read_marks.sh -->

```bash
# one row per pair with an insert over 1 kb, from the leftmost mate to the
# end of the insert, with the mapping quality in the score column
# -q 20 drops reads the aligner could not place; -F 0x904 drops unmapped,
#   secondary and supplementary records
# REF_PATH lets htslib fetch each reference sequence the CRAM names by MD5
export REF_PATH='https://www.ebi.ac.uk/ena/cram/md5/%s'
samtools view -q 20 -F 0x904 --input-fmt-option required_fields=0x1DF NA12878.final.cram chr20 |
  awk 'BEGIN { OFS = "\t"; print "#chrom", "chromStart", "chromEnd", "name", "score", "strand", "tlen" }
    $7 == "=" && $9 > 1000 { print $3, $4 - 1, $4 - 1 + $9, $1, $5, "+", $9 }' |
  bgzip > NA12878.chr20.discordant_pairs.bed.gz
tabix -f -C -p bed NA12878.chr20.discordant_pairs.bed.gz
```

The BED holds few enough rows to fetch whole at any zoom, and two tracks read
it:

- the point track's `filter` drops inserts of 20 kb and over, so the
  centromere's megabase inserts stay off the axis
- the count track's axis is pinned at 60, so the bins at the centromere saturate
  and the bin over a deletion stays tall enough to see

```json addtrack loc=chr20
{
  "type": "FeatureTrack",
  "trackId": "na12878_chr20_pairs",
  "name": "NA12878 chr20, pairs over 1 kb",
  "uri": "https://jbrowse.org/demos/read_marks/NA12878.chr20.discordant_pairs.bed.gz",
  "csi": true,
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "encoding": { "y": { "axis": { "title": "Insert size (bp)" } } },
      "marks": [
        {
          "mark": "point",
          "transform": [
            { "type": "filter", "expr": "jexl:feature.tlen < 20000" }
          ],
          "encoding": {
            "y": "tlen",
            "color": {
              "field": "score",
              "scale": {
                "type": "linear",
                "domainMin": 0,
                "domainMax": 60,
                "range": ["#bdbdbd", "#1f4e9a"]
              },
              "legend": { "title": "Mapping quality" }
            }
          }
        }
      ]
    }
  ]
}
```

```json addtrack loc=chr20
{
  "type": "FeatureTrack",
  "trackId": "na12878_chr20_pair_counts",
  "name": "NA12878 chr20, pairs of 2 to 10 kb per bin",
  "uri": "https://jbrowse.org/demos/read_marks/NA12878.chr20.discordant_pairs.bed.gz",
  "csi": true,
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "encoding": {
        "y": {
          "scale": { "domainMin": 0, "domainMax": 60 },
          "axis": { "title": "Pairs per bin" }
        }
      },
      "marks": [
        {
          "mark": "bar",
          "transform": [
            {
              "type": "filter",
              "expr": "jexl:feature.tlen > 2000 && feature.tlen < 10000"
            },
            { "type": "bin", "step": "auto" },
            { "type": "aggregate", "ops": [{ "op": "count" }] }
          ],
          "encoding": { "color": { "value": "#d62728" } }
        }
      ]
    }
  ]
}
```

In the counts track the `aggregate` step has no `groupby`, so it groups by the
bin edges from the `bin` step above it.

Open both tracks on the whole of `chr20`. The tallest bar off the centromere, at
34.2 Mb, holds more than twice the EFCAB8 deletion's pairs. The 1000 Genomes
high-coverage SV callset calls a 3.3 kb deletion there (`HGSV_90402`) on both of
NA12878's copies, where it calls the EFCAB8 one (`HGSV_90315`) on one. To see
its reads, open the reads track at `chr20:34,226,000-34,233,500` with a filter
that drops the reads the aligner could not place, as the BED cut did:

```json
"filter": [{ "field": "mapq", "gte": 20 }]
```

<Figure src="/img/read_marks/chromosome.png" caption="Chromosome 20 above: mis-mapped pairs fill the centromere's bins, EFCAB8's deletion makes a short bar, and the bar at 34.2 Mb is over twice as tall. Below, the reads there with mapping quality 20 or more: pairs span a 3.3 kb gap that the 1000 Genomes callset calls deleted on both copies. The filter hides reads that map equally well elsewhere." />

## Reproduce it end to end

[`build_read_marks.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_read_marks.sh)
runs the commands above. The script:

- Reads NA12878's CRAM from the 1000 Genomes release over HTTP, or the BAM or
  CRAM and FASTA you pass it.
- Cuts every pair with a large insert into a BED, then bgzips and indexes it.
- Downloads JBrowse and writes a `config.json` with the reads track and the BED
  track on the mark display.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_read_marks.sh
bash build_read_marks.sh                     # builds ./read_marks_build/jbrowse2
npx --yes serve read_marks_build/jbrowse2    # then open the printed URL
```

With no arguments the script builds the depth, insert-size and chromosome-scan
tracks over NA12878. Given your own reads,
`bash build_read_marks.sh reads.cram genome.fa` builds them over your file, and
`CHROM` picks the chromosome to scan.

## See also

- [](/docs/config_guides/mark_display)
- [](/docs/tutorials/methylation)
- [](/docs/tutorials/alu_age)
- [](/docs/tutorials/mappability_qc)
- [](/docs/tutorials/sv_multisamples)
- [](/docs/quickstart_web)

## Citations

- Byrska-Bishop et al. (2022).
  [High-coverage whole-genome sequencing of the expanded 1000 Genomes Project cohort including 602 trios](https://doi.org/10.1016/j.cell.2022.08.004),
  the reads and the structural-variant callset.
- Li et al. (2009).
  [The Sequence Alignment/Map format and SAMtools](https://doi.org/10.1093/bioinformatics/btp352),
  where the template length and mapping quality fields are defined.
