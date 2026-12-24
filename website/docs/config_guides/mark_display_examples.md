---
title: Mark display examples
description:
  One `marks` config per idea, each over a hosted file with the picture it draws
  and a link to open it live
guide_category: Track types
---

Each section below is one complete track config for `LinearMarkDisplay`, the
picture it draws over a hosted file, and a link that opens the same view live.
The first ten read one file, UCSC's RepeatMasker Alu rows for hg38, whose
`milliDiv` column is a copy's divergence from its consensus; the rest read a BED
of read pairs, a table of splice junctions, a CRAM, a set of copy-number BigWigs
and a PAF of genome alignments. Copy the config whose shape matches your file
and change the field names. [](/docs/config_guides/mark_display) explains each
slot.

## Bars from a column

`y` names the column, and the axis autoscales to what is on screen.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_bars",
  "name": "Alu divergence",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_bars-LinearMarkDisplay",
      "marks": [{ "mark": "bar", "encoding": { "y": "milliDiv" } }]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/bars.png" caption="One bar per Alu copy over 30 kb of 1q21, its height the copy's divergence from its consensus." />

## Points, colored and shaped by a category

Each point stands at the middle of its copy. The color and the shape each take a
categorical scale over `strand`, whose values are `1` and `-1`, so
`scale.domain` names the levels and `scale.names` what the key calls them.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_points",
  "name": "Alu divergence by strand",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_points-LinearMarkDisplay",
      "marks": [
        {
          "mark": "point",
          "encoding": {
            "y": "milliDiv",
            "size": 8,
            "color": {
              "field": "strand",
              "scale": { "domain": ["1", "-1"], "names": ["+", "-"] },
              "legend": { "title": "Strand" }
            },
            "shape": {
              "field": "strand",
              "scale": {
                "domain": ["1", "-1"],
                "range": ["circle", "triangle-down"],
                "names": ["+", "-"]
              },
              "legend": { "title": "" }
            }
          }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/points.png" caption="The same copies as points, plus-strand copies as red circles and minus-strand copies as blue triangles." />

## A color ramp

A `linear` scale over the plotted column, pinned at both ends so the colors mean
the same in every window. `scale.scheme` names the ramp.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_ramp",
  "name": "Alu divergence, viridis",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_ramp-LinearMarkDisplay",
      "marks": [
        {
          "mark": "bar",
          "encoding": {
            "y": "milliDiv",
            "color": {
              "field": "milliDiv",
              "scale": {
                "type": "linear",
                "scheme": "viridis",
                "domainMin": 0,
                "domainMax": 300
              },
              "legend": { "title": "Divergence" }
            }
          }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/ramp.png" caption="Each bar colored by its own height through viridis, pinned from 0 to 300, with the ramp as the key." />

## A color per interval

A `threshold` scale cuts the column at the values in `scale.domain` and paints
one `scale.range` color per interval, so a divergence reads as young, middle or
old.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_threshold",
  "name": "Alu age classes",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_threshold-LinearMarkDisplay",
      "marks": [
        {
          "mark": "bar",
          "encoding": {
            "y": "milliDiv",
            "color": {
              "field": "milliDiv",
              "scale": {
                "type": "threshold",
                "domain": [80, 150],
                "range": ["#d73027", "#fdae61", "#4575b4"]
              },
              "legend": { "title": "Divergence" }
            }
          }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/threshold.png" caption="Bars under 80 in red, 80 to 150 in orange and 150 and over in blue, with the three intervals in the key." />

## A histogram

A `bin` step snaps each copy to a bin four pixels wide at any zoom, and an
`aggregate` counts the copies in each. The bar plots the count without naming
it.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:150,000,000-153,000,000
{
  "type": "FeatureTrack",
  "trackId": "alu_histogram",
  "name": "Alu copies per bin",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_histogram-LinearMarkDisplay",
      "encoding": { "y": { "axis": { "title": "Copies per bin" } } },
      "marks": [
        {
          "mark": "bar",
          "transform": [
            { "type": "bin", "step": "auto" },
            { "type": "aggregate", "ops": [{ "op": "count" }] }
          ],
          "encoding": { "color": { "value": "#7f7f7f" } }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/histogram.png" caption="Alu copies per bin across 3 Mb of 1q21, one grey bar per bin." />

## A summary per bin

The histogram's bins show `mean` over the column in place of the count.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:150,000,000-153,000,000
{
  "type": "FeatureTrack",
  "trackId": "alu_mean",
  "name": "Mean Alu divergence per bin",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_mean-LinearMarkDisplay",
      "encoding": { "y": { "axis": { "title": "Mean divergence" } } },
      "marks": [
        {
          "mark": "bar",
          "transform": [
            { "type": "bin", "step": "auto" },
            {
              "type": "aggregate",
              "ops": [{ "op": "mean", "field": "milliDiv" }]
            }
          ],
          "encoding": { "color": { "value": "#7f7f7f" } }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/mean.png" caption="The mean divergence of the copies in each bin across the same 3 Mb." />

## A pileup

A `pileup` step writes each copy's row in a first-fit packing, and a `rect`
draws the packing, colored by strand.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_pileup",
  "name": "Alu copies, packed",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_pileup-LinearMarkDisplay",
      "marks": [
        {
          "mark": "rect",
          "transform": [{ "type": "pileup", "padding": 200 }],
          "encoding": {
            "color": {
              "field": "strand",
              "scale": { "domain": ["1", "-1"], "names": ["+", "-"] },
              "legend": { "title": "Strand" }
            }
          }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/pileup.png" caption="The copies stacked into rows with 200 bp between neighbours, plus strand in red and minus strand in blue." />

## A facet

`facet` splits the copies on a field and stacks one section per value under a
chip. A `pileup` in the facet's `transform` packs each section separately.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_facet",
  "name": "Alu copies by strand",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_facet-LinearMarkDisplay",
      "facet": { "field": "strand", "transform": [{ "type": "pileup" }] },
      "marks": [
        { "mark": "rect", "encoding": { "color": { "value": "#4575b4" } } }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/facet.png" caption="Plus-strand copies packed in one section and minus-strand copies in another, each under a chip naming its strand." />

## Labels

A `text` mark prints a field over each feature, culled where two labels would
overlap. `maxBpPerPx` stops the labels once the view is too wide to read them.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_labels",
  "name": "Alu divergence, labelled",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_labels-LinearMarkDisplay",
      "marks": [
        {
          "mark": "bar",
          "encoding": { "y": "milliDiv", "color": { "value": "#c8d8ee" } }
        },
        {
          "mark": "text",
          "encoding": { "y": "milliDiv", "text": "name" },
          "maxBpPerPx": 50
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/labels.png" caption="Each bar with its subfamily name over it, the names that would overlap a neighbour left out." />

## Reference lines and an axis title

`encoding.y` holds the guides a reader checks a plot against: `rules`, lines at
chosen values, and `title`, the caption beside the axis.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr1:151,000,000-151,030,000
{
  "type": "FeatureTrack",
  "trackId": "alu_rules",
  "name": "Alu divergence, with rules",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/gene_density/Alu.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "alu_rules-LinearMarkDisplay",
      "encoding": {
        "y": {
          "axis": { "title": "Divergence, per mille" },
          "rules": [{ "value": 80, "color": "#d73027", "label": "young" }, 150]
        }
      },
      "marks": [{ "mark": "bar", "encoding": { "y": "milliDiv" } }]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/rules.png" caption="The bars under a labelled red rule at 80 and a grey one at 150, with the axis captioned." />

## Links

A `link` draws a curve from `x` to `x2`. Over a BED of read pairs, each row
running from the leftmost read to the far end of its insert, that is one arc per
pair, stroked by its mapping quality. Pairs that map too far apart cluster at a
deletion, so the track shows likely deletions with no variant caller.
[`build_read_marks.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_read_marks.sh)
writes this BED from a BAM or CRAM of yours.

```json addtrack config=https://jbrowse.org/demos/read_marks/config.json loc=chr20:32,925,000-32,955,000
{
  "type": "FeatureTrack",
  "trackId": "pair_links",
  "name": "NA12878 pairs over 1 kb, as arcs",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/read_marks/NA12878.chr20.discordant_pairs.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "pair_links-LinearMarkDisplay",
      "marks": [
        {
          "mark": "link",
          "transform": [
            { "type": "filter", "expr": "jexl:feature.tlen < 20000" }
          ],
          "encoding": {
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

<Figure src="/img/mark_display_examples/links.png" caption="Pairs across a deletion, each an arc stroked by its mapping quality." />

### Splice junctions, annotated and novel

`regtools junctions annotate` adds two columns to a splice-junction table: the
motif, and whether a transcript in the annotation joins those two splice sites.
The arcs below are stroked by read count and colored by the second.
`columnNames` names the extra columns, and the `filter` keeps canonical motifs
with at least three reads.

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

<Figure caption="FOLH1's 5' end: RefSeq transcripts above the library's junctions, blue where an annotated transcript joins the two ends and red where none does." src="/img/rnaseq/junction_track.png" />

[`build_rnaseq_junctions.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_rnaseq_junctions.sh)
makes this table from a BAM:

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

If the track comes up nearly empty, `-s` was probably set for the other library
type. That puts every junction on the wrong strand, where its motif is not a
canonical one, and the `filter` drops it.

STAR's `SJ.out.tab` already has both columns, the motif as a number (0 is
non-canonical) and the annotation flag:

```bash
# column 4 is the strand: 1 = +, 2 = -, 0 = undetermined
awk -v OFS='\t' '{
  s = $4 == 1 ? "+" : $4 == 2 ? "-" : "."
  print $1, $2 - 1, $3, "junc" NR, $7, s, $5, $6
}' SJ.out.tab > junctions.bed
```

To load STAR's table, change the config above in three places, since a `filter`
on a column the file lacks hides every junction:

- `columnNames` ends in `"motif", "annotated"`
- the color's `field` is `annotated`
- the `filter`'s `expr` is `jexl:feature.score >= 3 && feature.motif != '0'`

## Plots over reads

A BAM or CRAM takes the mark display too, with a read's fields in place of a
file's columns. Both plots below read NA12878's 30x reads from the 1000 Genomes
Project over a deletion in an _EFCAB8_ intron, and work on any indexed BAM by
swapping `uri`.

### Read depth

A `coverage` step replaces the reads with how many overlap each position, and
the bar plots that count.

```json addtrack config=https://jbrowse.org/demos/read_marks/config.json loc=chr20:32,934,000-32,945,000
{
  "type": "AlignmentsTrack",
  "trackId": "na12878_coverage",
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

<Figure src="/img/read_marks/depth.png" caption="Read depth over the deletion, above the reads. The depth halves where one of the two copies is lost." />

### Insert size, one point per read pair

`template_length` is how far apart a pair's two ends mapped. The filter keeps
the leftmost mate, where it is positive, so each pair draws once, and `< 8000`
drops the few pairs mapped far across the chromosome, which would stretch the
axis until the rest lay flat.

```json addtrack config=https://jbrowse.org/demos/read_marks/config.json loc=chr20:32,934,000-32,945,000
{
  "type": "AlignmentsTrack",
  "trackId": "na12878_insert_size",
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

<Figure src="/img/read_marks/insert_size.png" caption="The same window with insert size as height. Pairs that straddle the deletion stand far above the rest." />

## One row per file

Over a multi-BigWig, `rows: "source"` gives each file a row on one shared axis,
with the row labels, **Sort rows by value here** and **Cluster rows by
similarity...** in the track menu.

```json addtrack config=https://jbrowse.org/demos/gene_density/config.json loc=chr17:36,193,000-36,198,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "pur_cnv_rows",
  "name": "Copy number, six PUR individuals",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "bigWigs": [
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01177.qm2.CN.1k.bw",
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01083.qm2.CN.1k.bw",
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01070.qm2.CN.1k.bw",
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01395.qm2.CN.1k.bw",
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00731.qm2.CN.1k.bw",
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00553.qm2.CN.1k.bw"
    ]
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "pur_cnv_rows-LinearMarkDisplay",
      "rows": "source",
      "encoding": {
        "y": {
          "scale": { "domainMin": 0, "domainMax": 10 },
          "axis": { "title": "Copies" }
        }
      },
      "marks": [
        {
          "mark": "bar",
          "encoding": { "y": "score", "color": { "value": "#4575b4" } }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/rows.png" caption="Six individuals' copy number over CCL3L1, one row per file on a shared axis." />

## Percent identity along an alignment

A PAF's `SyntenyTrack` takes the mark display too. Each alignment's `identity`
comes from minimap2's `de` divergence tag, or from its match count over its
alignment length in a PAF without one. A `rule` at that value across each
alignment is a percent identity plot, the picture
[PipMaker](https://doi.org/10.1101/gr.10.4.577) drew for a pair of genomes.
Stretches with no rule are where nothing aligned. Coloring each rule by the same
value separates short alignments that overlap, and `legend.show` is off because
the axis already reads the color.

```json addtrack config=https://jbrowse.org/demos/hpylori/config.json assembly=GCF_000307795.1 loc=NC_018939.1:330,000-560,000
{
  "type": "SyntenyTrack",
  "trackId": "hpylori_identity",
  "name": "26695 against J99, percent identity",
  "assemblyNames": ["GCF_000982695.1", "GCF_000307795.1"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "https://jbrowse.org/demos/hpylori/26695_vs_j99.pif.gz",
    "csi": true,
    "assemblyNames": ["GCF_000982695.1", "GCF_000307795.1"]
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "hpylori_identity-LinearMarkDisplay",
      "legend": { "show": false },
      "encoding": {
        "y": {
          "scale": { "domainMin": 0.5, "domainMax": 1 },
          "axis": { "title": "Identity" }
        }
      },
      "marks": [
        {
          "mark": "rule",
          "encoding": {
            "y": "identity",
            "strokeWidth": 4,
            "color": {
              "field": "identity",
              "scale": {
                "type": "linear",
                "scheme": "viridis",
                "domainMin": 0.7,
                "domainMax": 1
              },
              "legend": { "title": "Identity" }
            }
          }
        }
      ]
    }
  ]
}
```

<Figure src="/img/mark_display_examples/identity.png" caption="H. pylori 26695 against J99, one line per alignment at its identity and colored by it." />

A PAF line has one identity for the whole alignment, so a long alignment draws
as one flat line however its identity varies along its length.

One PAF of many genomes takes a row per genome. `rows` splits the alignments by
the genome they reach, and `filter` drops the viewed genome's alignments to
itself:

```json addtrack config=https://jbrowse.org/demos/ecoli_pangenome/config.json loc=chr
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_ava_identity",
  "name": "K-12 against each strain, identity",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/all_vs_all.paf.gz",
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "ecoli_ava_identity-LinearMarkDisplay",
      "rows": "mate.assemblyName",
      "filter": ["jexl:feature.mate.assemblyName != 'K12'"],
      "encoding": { "y": { "scale": { "zero": false } } },
      "marks": [
        { "mark": "rule", "encoding": { "y": "identity", "strokeWidth": 2 } }
      ]
    }
  ]
}
```

<Figure src="/img/multiway_synteny/ecoli_identity_rows.png" caption="E. coli K-12 against four other strains, one row per strain, each alignment a line at its identity." />

## More

[](/docs/config_guides/mark_display) shows a density and the raw features in one
track across zooms and a facet over a BAM's haplotype tag. A
[lollipop plot](/docs/tutorials/tcga_cohort_mutations#count-the-tumors-per-mutation-as-a-lollipop)
layers a `bar`, a `point` and a `text`.
