---
title: Cookbook
sidebar_label: Cookbook (config recipes)
description:
  Copy a config recipe that colors features, changes labels and tooltips,
  overlays signals or sets a theme, and paste it into your own JBrowse
---

Copy-paste recipes for the settings people reach for most. Each is a whole track
config, so it works the same way in `config.json`, through the CLI, or pasted
into a running JBrowse.

A recipe on the `volvox` genome runs as it is on the sample data JBrowse ships
([`test_data/volvox`](https://github.com/GMOD/jbrowse-components/tree/main/test_data/volvox)).
For your own data, change `assemblyNames` and `uri`.

## The smallest config

An assembly to supply the reference sequence, and a track to draw on it:

```json
{
  "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
  "assemblies": [{ "name": "volvox", "uri": "volvox.2bit" }],
  "tracks": [{ "trackId": "genes", "uri": "volvox.sort.gff3.gz" }]
}
```

JBrowse reads the adapter and the track type off the file's extension, finds the
index beside the file, and takes `name` from the file name
([the shortest track](/docs/config_guides/tracks#the-shortest-track)). Write the
`type` and `adapter` out to change them, which is how every recipe below starts:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "genes",
  "name": "Genes",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" }
}
```

- **Display settings go in `displayDefaults`**, which gives each one to the
  display that defines it.
- **A `jexl:` prefix** turns a setting into an expression run on each feature
  ([](/docs/config_guides/jexl)).
- **About track → Copy config** in the track menu writes out what you set in the
  app.

When the index does not sit beside its file, give each location in full. The
`uri` above is short for this:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "genes",
  "name": "Genes",
  "assemblyNames": ["volvox"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "volvox.sort.gff3.gz",
      "locationType": "UriLocation"
    },
    "index": {
      "location": {
        "uri": "volvox.sort.gff3.gz.tbi",
        "locationType": "UriLocation"
      },
      "indexType": "TBI"
    }
  }
}
```

## A complete config

A config.json with the settings people usually reach for: a track of each common
type, a [`defaultSession`](/docs/config_guides/default_session) to open on load,
and a theme. Every recipe below changes one piece of it.

```json
{
  "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
  "assemblies": [{ "name": "volvox", "uri": "volvox.2bit" }],
  "tracks": [
    {
      "type": "FeatureTrack",
      "trackId": "genes",
      "name": "Genes",
      "category": ["Annotation"],
      "assemblyNames": ["volvox"],
      "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" },
      "displayDefaults": {
        "encoding": { "color": "strand" },
        "height": 200,
        "tooltip": "jexl:feature.name"
      }
    },
    {
      "type": "AlignmentsTrack",
      "trackId": "reads",
      "name": "Reads",
      "assemblyNames": ["volvox"],
      "adapter": { "type": "BamAdapter", "uri": "volvox-sorted.bam" },
      "displayDefaults": {
        "heightMode": "fit",
        "encoding": { "color": "mapq" },
        "filter": [{ "field": "mapq", "gte": 20 }]
      }
    },
    {
      "type": "QuantitativeTrack",
      "trackId": "coverage",
      "name": "Coverage",
      "assemblyNames": ["volvox"],
      "adapter": { "type": "BigWigAdapter", "uri": "volvox_microarray.bw" },
      "displayDefaults": {
        "encoding": {
          "y": { "scale": { "type": "log", "domainMin": 1 } },
          "color": { "value": "#C8B414" }
        }
      }
    },
    {
      "type": "VariantTrack",
      "trackId": "variants",
      "name": "Variants",
      "assemblyNames": ["volvox"],
      "adapter": { "type": "VcfTabixAdapter", "uri": "volvox.filtered.vcf.gz" },
      "displayDefaults": {
        "encoding": {
          "color": { "value": "jexl:feature.type=='SNV'?'green':'purple'" }
        },
        "filter": ["jexl:feature.INFO.AF1[0] > 0.6"]
      }
    }
  ],
  "defaultSession": {
    "name": "My session",
    "views": [
      {
        "type": "LinearGenomeView",
        "loc": "ctgA:1-50000",
        "assembly": "volvox",
        "tracks": ["genes", "reads", "coverage", "variants"]
      }
    ]
  },
  "configuration": {
    "theme": { "palette": { "primary": { "main": "#311b92" } } }
  }
}
```

This file's allele frequency is in `INFO.AF1`. Most VCFs call it `AF`, so write
`feature.INFO.AF[0]` for them.

## Colors

`encoding.color` is a CSS color as `{ "value": … }`, or a field that paints each
feature by its value and draws a key saying what each color means. This is the
setting **Color by → Strand** writes, so forward stays red everywhere in the
app, synteny ribbons included:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "genes_by_strand",
  "name": "Genes (colored by strand)",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" },
  "displayDefaults": {
    "encoding": { "color": "strand" }
  }
}
```

<Figure caption="NCBI RefSeq genes with this recipe: forward strand red, reverse blue." src="/img/cookbook_color_by_strand.png"/>

Any attribute the track has can be the field. On a gene track, a transcript's
parts take the transcript's value, or the gene's where the transcript has none.

| Recipe                        | `encoding.color`                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| Solid color                   | `{ "value": "#6a3d9a" }`                                                                               |
| A color per value             | `"type"`                                                                                               |
| Chosen colors for some values | `{ "field": "type", "scale": { "domain": ["CDS", "exon"], "range": ["#d62728", "#2ca02c"] } }`         |
| Bins of a number              | `{ "field": "score", "scale": { "type": "threshold", "domain": [7.3], "range": ["#0068d1", "red"] } }` |
| A gradient along a number     | `{ "field": "score", "scale": { "scheme": "viridis" } }`                                               |
| BED file's own colors         | leave `encoding.color` unset                                                                           |
| Anything else                 | a `value` holding a `jexl:` expression over `feature` returning a color                                |

- `score` paints a gradient unless `scale.type` is set, and any other field a
  color per value.
- `scale.domainMin` and `scale.domainMax` pin a gradient's ends, which otherwise
  follow the loaded features.
- `scale.names` renames the `scale.domain` values in the key, and `legend.title`
  heads it.

Repeats colored by class, on hg38:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rmsk_hg38",
  "name": "RepeatMasker",
  "assemblyNames": ["hg38"],
  "adapter": { "type": "BedTabixAdapter", "uri": "rmsk.bed.gz", "csi": true },
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "repClass",
        "scale": {
          "domain": [
            "SINE",
            "LINE",
            "LTR",
            "DNA",
            "Simple_repeat",
            "Low_complexity"
          ],
          "range": [
            "#e41a1c",
            "#377eb8",
            "#4daf4a",
            "#984ea3",
            "#ff7f00",
            "#a65628"
          ],
          "names": [
            "SINE",
            "LINE",
            "LTR",
            "DNA",
            "Simple repeat",
            "Low complexity"
          ]
        }
      }
    }
  }
}
```

<Figure caption="UCSC RepeatMasker with this recipe, each repeat colored by its repClass. The key over the track comes from the same object." src="/img/cookbook_color_by_type.png"/>

### Coding exons by how many isoforms have them {#exons-by-isoform-share}

On a gene with many isoforms, this paints each coding exon by the share of the
gene's coding isoforms that contain it, so the parts every isoform keeps are
gray and the rarest are red:

```json addtrack config=https://jbrowse.org/ucsc/hg38/config.json loc=chr17:7,668,000-7,688,000
{
  "type": "FeatureTrack",
  "trackId": "hg38_exons_by_isoform_share",
  "name": "Genes (exons by share of isoforms)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/hg38/hg38.gff.gz",
    "csi": true
  },
  "displayDefaults": {
    "filter": ["jexl:feature.type == 'gene'"],
    "transcripts": { "mode": "all" },
    "encoding": {
      "color": {
        "field": "jexl:iso = filter(get(feature.parent.parent,'subfeatures'), t => any(get(t,'subfeatures'), c => get(c,'type') == 'CDS')); has = filter(iso, t => any(get(t,'subfeatures'), c => get(c,'type') == 'CDS' && get(c,'start') <= feature.start && get(c,'end') >= feature.end)); feature.type == 'CDS' ? has.length / iso.length : undefined",
        "scale": {
          "type": "threshold",
          "domain": [0.25, 0.75, 1],
          "range": ["#d7301f", "#fc8d59", "#fdcc8a", "#9a9a9a"],
          "names": [
            "under a quarter",
            "quarter to three quarters",
            "over three quarters, not all",
            "every one"
          ]
        },
        "legend": { "title": "Coding isoforms with this exon" }
      }
    }
  }
}
```

- The share counts the isoforms in the annotation. It says nothing about how
  much each one is expressed.
- The file needs genes, transcripts and CDS as three levels, as NCBI's and
  Ensembl's GFF3 have.
- A gene with hundreds of exons and dozens of isoforms, such as _TTN_, takes
  much longer to load with this color.

[](/docs/config_guides/customizing_feature_colors) covers reading the type list
off the file and moving an outgrown callback into a plugin.

## Labels, tooltips & details {#labels-tooltips-details}

Under each feature, `labels.name` and `labels.description` are the two lines of
text. Each takes a field, such as `"note"`, a `jexl:` expression, or
`{ "show": false }` to turn it off ([](/docs/config/featurenamelabel)).

In the expressions below, `join` skips a field the feature lacks, and `&&` adds
a part only when it is there. The name reads `Protein:HGA (hga)` or plain
`EDEN`, and the description `gene · protein kinase` or plain `match_part`. The
[`tooltip`](/docs/config/featuretooltip) is HTML:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "genes_labeled",
  "name": "Genes",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" },
  "displayDefaults": {
    "labels": {
      "name": "jexl:join(' ', feature.name || feature.id, feature.alias && `(${feature.alias})`)",
      "description": "jexl:join(' · ', feature.type, feature.note)"
    },
    "tooltip": "jexl:`${feature.name} [${feature.type}] ${feature.start}-${feature.end}`"
  }
}
```

`formatDetails` reshapes the click-details panel: the returned object merges
into what is shown, a field set to `undefined` is hidden, and a bare URL becomes
a link:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "genes_linked_details",
  "name": "Genes",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" },
  "formatDetails": {
    "feature": "jexl:{NCBI:'https://www.ncbi.nlm.nih.gov/gene/?term='+feature.name, type:undefined}"
  }
}
```

[](/docs/config_guides/customizing_feature_details) covers subfeatures, the
session-wide form, and the About dialog.

## Feature tracks

`filter` draws only the features that pass every `jexl:` expression, on variant
tracks too:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "long_genes",
  "name": "Long genes only",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "volvox.sort.gff3.gz" },
  "displayDefaults": {
    "height": 200,
    "filter": [
      "jexl:feature.end - feature.start > 1000",
      "jexl:feature.type == 'gene'"
    ]
  }
}
```

A feature track fits its height by default, so a crowded window drops labels and
then squeezes the rows.
[`"heightMode": "fixed"`](/docs/config/linearbasicdisplay/#slot-heightmode)
keeps every label and scrolls instead.

## Alignments tracks

Reads colored by mapping quality, in one section per haplotype, leaving out the
poorly mapped ones. In the sample file, the reads with an `HP` tag are near
`ctgA:39,900`:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "my_bam",
  "name": "Reads by haplotype",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "BamAdapter", "uri": "volvox-sorted.bam" },
  "displayDefaults": {
    "height": 400,
    "encoding": { "color": "mapq" },
    "pileup": { "softclips": { "show": true } },
    "facet": { "field": "tags.HP", "sort": ["1", "0"] },
    "filter": [{ "field": "mapq", "gte": 20 }]
  }
}
```

- **`encoding.color`** also takes `strand`, `insertSizeAndOrientation` or
  `tags.XX` as its field, or a `value` for one color on every read. To recolor
  one level, list it:
  `{ "field": "insertSizeAndOrientation", "scale": { "domain": ["RR"], "range": ["#d95f02"] } }`
- **`normalInsertSize`**, as `{ "min": 150, "max": 600 }`, pins the insert sizes
  that count as normal. Otherwise each region samples its own.
- **`pileup.bases`** draws a per-base layer over the reads. Its own
  `encoding.color` is `"modifications"`, `"bisulfite"`, `"baseQuality"` or
  `"base"`.
- **`facet`** takes any read field or a
  [read dimension](/docs/config/baselinearalignmentsdisplay/#slot-facet), and
  `sort` lists which values stack first
  ([](/docs/config_guides/grouping_and_ordering)).
- **`filter`** adds to the
  [default tests](/docs/config/baselinearalignmentsdisplay/#slot-filter), or
  replaces the one on the same field.
  `{ "field": "flags.SECONDARY", "equal": false }` also hides secondary
  alignments, and `{ "field": "flags.DUP" }` brings duplicates back
  ([flag explainer](https://broadinstitute.github.io/picard/explain-flags.html)).
- **CRAM** uses `CramAdapter` in place of `BamAdapter`.

## Quantitative (wiggle) tracks

A `value` in `encoding.color` paints every bar; with no `value`, a wiggle splits
at its `origin` and colors the two sides differently.
[`mark`](/docs/config/linearwiggledisplay/#slot-mark) picks `bar`, `line`,
`point`, or `rect`.

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "coverage",
  "name": "Coverage",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "BigWigAdapter", "uri": "volvox_microarray.bw" },
  "displayDefaults": {
    "encoding": {
      "y": { "scale": { "type": "log", "domainMin": 1 } },
      "color": { "value": "#C8B414" }
    }
  }
}
```

### Multiple signals on one track, each its own color

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "multiwig",
  "name": "Grains",
  "assemblyNames": ["volvox"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "Grain1",
        "uri": "v1.cram.bw",
        "color": "#f00"
      },
      {
        "type": "BigWigAdapter",
        "name": "Grain2",
        "uri": "v2.cram.bw",
        "color": "#f60"
      }
    ]
  },
  "displayDefaults": { "mark": "line", "rows": "" }
}
```

- `"rows": ""`, above, draws every signal in one plot. `"rows": "source"` gives
  each signal a row.
- `encoding.y.scale.domainMin` and `domainMax` hold the axis still as the view
  moves, for a quantity with an absolute meaning.
- For more than a handful of samples, generate `subadapters` from your
  samplesheet
  ([multi-quantitative tracks](/docs/config_guides/quantitative_track)).

<Figure caption="An eight-sample MultiQuantitativeTrack, one interpolated line and color per individual on a shared scale." src="/img/cookbook_multiwig.png"/>

## Variant tracks

`encoding.color` and `filter` work as on a feature track. The `svType` field is
a record's structural-variant class, read from its symbolic ALT or
`INFO/SVTYPE`, and each class gets a color. The filter keeps variants over 1 kb:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "svs_by_type",
  "name": "SVs by type",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "VcfTabixAdapter", "uri": "volvox.sv.vcf.gz" },
  "displayDefaults": {
    "encoding": { "color": "svType" },
    "filter": ["jexl:feature.end - feature.start > 1000"]
  }
}
```

For a multi-sample VCF as a genotype grid, see
[variant tracks](/docs/config_guides/variant_track#variant-display-configuration).

## Synteny and dotplot tracks

minimap2 takes its target first, so `minimap2 grape.fa peach.fa > out.paf` makes
grape the target. If the track loads blank, swap the two:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_synteny",
  "name": "Grape vs Peach",
  "assemblyNames": ["peach", "grape"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "out.paf",
    "queryAssembly": "peach",
    "targetAssembly": "grape"
  }
}
```

### Large alignments {#synteny-large-alignments}

Every synteny adapter reads the whole file into memory, except the indexed (PIF)
ones. Index a big PAF once, then use the same track with `"type": "PIFAdapter"`
and the `.pif.gz` as its `uri`:

```bash
jbrowse make-pif alignments.paf   # -> alignments.pif.gz (+ .tbi)
```

- [](/docs/config_guides/synteny_track) has every adapter.
- [](/docs/tutorials/synteny_visualization) stacks more than two genomes from
  one PAF.
- `MultiWaySyntenyDisplay` draws three or more genomes in one track, a lane each
  ([a worked config](/docs/config_guides/grouping_and_ordering#multiway-synteny)).

## Settings every track type shares {#shared-settings}

A few setting names recur across track types, and `field` in any of them is a
feature field:

- **`facet.sort`, `rows.sort` and a color's `scale.domain`** list the values
  that come first, in order. The rest follow.
- **A color's `scale.range`** gives the values in `scale.domain` their colors.
- **A threshold color** reads `scale.domain` as its cut points, one fewer than
  the colors in `scale.range`.

| Setting               | What it does                                                                                                                                                      | Track types                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `encoding.color`      | a CSS color as `{ "value" }`, or `{ "field", "scale": { "domain", "range" } }` painting by a field, with a key ([Colors](#colors))                                | feature, variant, alignments, quantitative, synteny, mark display (per mark) |
| `facet`               | one labelled section per value of a field; `sort` stacks the listed values first                                                                                  | feature, variant, alignments, synteny, mark display                          |
| `rows`                | one row per source or sample; `sort` puts the listed rows first                                                                                                   | quantitative, multi-row feature, multi-sample variant, MAF, mark display     |
| `encoding.y`          | the value axis: `scale` (`type`, `domainMin`/`domainMax`, `fenceQuantile`, `share`), `axis` (`title`, `grid`) and `rules`, beside `field` on a quantitative track | quantitative, mark display, GWAS                                             |
| `coverage.encoding.y` | the coverage band's depth axis: `scale` (`type`, `domainMin`/`domainMax`, `fenceQuantile`, `share`), `axis` (`title`, `grid`) and `rules`                         | alignments, synteny, MAF                                                     |

An alignments track whose coverage band has a caption, a line at every tick and
a labelled line at 20x:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "reads_depth_guides",
  "name": "Reads, with depth guides",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "BamAdapter", "uri": "volvox-sorted.bam" },
  "displayDefaults": {
    "coverage": {
      "encoding": {
        "y": {
          "axis": { "title": "depth", "grid": true },
          "rules": [{ "value": 20, "color": "#d62728", "label": "20x" }]
        }
      }
    }
  }
}
```

For a picture no built-in display draws, such as bars from a BED score, points
colored by a category or a histogram of feature lengths, the
[mark display](/docs/config_guides/mark_display) builds it from `marks`,
`encoding` and `transform`.
[Its examples](/docs/config_guides/mark_display_examples) are copy-paste recipes
like the ones on this page.

## Instance-wide settings

A nested `category` makes nested folders in the track selector, and `metadata`
shows in the track details:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "brain_rnaseq",
  "name": "Brain RNA-seq",
  "assemblyNames": ["volvox"],
  "adapter": { "type": "BamAdapter", "uri": "volvox-sorted.bam" },
  "category": ["RNA-seq", "Brain"],
  "metadata": {
    "description": "150bp paired-end reads",
    "source": "See <a href='https://example.com'>the paper</a>"
  }
}
```

`refNameAliases` lines up tracks that name the same chromosome differently, such
as `chr1`, `1` and `NC_000001.11`. Its file is one you write: tab-separated, a
line per chromosome, the genome's own name first
([](/docs/config_guides/assemblies#configuring-reference-name-aliasing)).

```text
ctgA	chrA	NC_0001.1
ctgB	chrB	NC_0002.1
```

```json addassembly
{
  "name": "volvox",
  "uri": "volvox.2bit",
  "refNameAliases": { "uri": "volvox.chromAliases.txt" }
}
```

- **Text searching:** `jbrowse text-index` builds the index and writes it into
  your config ([text searching](/docs/config_guides/text_searching))
- **Theme:** `configuration.theme`, as in the complete config above
  ([theming](/docs/config_guides/theme))
- **Plugins:**
  `"plugins": [{ "name": "MyPlugin", "esmLoc": { "uri": "myplugin.js" } }]`
  ([plugins](/docs/config_guides/plugins))

## From config to a URL

```text
https://host/jbrowse2/?config=config.json&assembly=volvox&loc=ctgA:1-50000&tracks=genes,coverage
```

- `assembly` is the `name` of an entry in `assemblies`.
- `loc` is a region, or a gene name once you have run `jbrowse text-index`.
- `tracks` is a list of `trackId`s.

A link like this ignores any `defaultSession`. Add `&extendSession=true` to open
the default session and add the link's location and tracks to it. For display
settings and several views in a link, see [](/docs/urlparams).

## Where to go next

- [](/docs/config_guides/grouping_and_ordering) - the `sort` slot that orders
  sections, lanes and rows, across every display type that has one
- [](/docs/config_guides/mark_display_examples) - one copyable config per plot
  shape, from bars and points to histograms and links
- [](/docs/config_guide) - structure of `config.json` and every per-track guide
- [](/docs/cli) - `add-track --displayDefaults '<json>'` applies any recipe
  above
- [Config reference](/docs/config) - the auto-generated slot list for every
  track, display, and adapter
