---
title: MAF track
description:
  Multiple alignment tracks using the MafTabixAdapter, BigMafAdapter, and
  BgzipTaffyAdapter
guide_category: Track types
---

A `MafTrack` (with a `LinearMafDisplay`) shows a multiple alignment of several
species against a reference, one row per species with a coverage summary on top.
JBrowse reads three formats (BigMaf, tabix MAF, bgzipped TAF). Supply the
species with a `samples` array, a `treeLocation` Newick tree, or both.

## Adapters

<!-- BEGIN GENERATED FILE_TYPES maf -->

<!-- prettier-ignore -->
| Format | Adapter | Track type | Notes |
| --- | --- | --- | --- |
| BigMaf | [](/docs/config/bigmafadapter) | [](/docs/config/maftrack) |  |
| Indexed MAF (bgzip + .tai) | [](/docs/config/bgzipmafadapter) | [](/docs/config/maftrack) | A published whole-genome multiple alignment, read by locus |
| MAF (tabix) | [](/docs/config/maftabixadapter) | [](/docs/config/maftrack) |  |
| TAF (bgzipped Taffy) | [](/docs/config/bgziptaffyadapter) | [](/docs/config/maftrack) |  |

<!-- END GENERATED FILE_TYPES maf -->

The UCSC ce11 26-way as a tabix BED, ordered by its phylogenetic tree.
`MafTabixAdapter` takes the
[`uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand) for the BED
and its `.tbi`, plus a `tree` for the tree:

```json addtrack
{
  "type": "MafTrack",
  "trackId": "ce11.26way",
  "name": "UCSC 26-way multiple alignment",
  "assemblyNames": ["ce11"],
  "adapter": {
    "type": "MafTabixAdapter",
    "uri": "https://jbrowse.org/demos/ce/ce11.26way.bed.gz",
    "tree": "https://hgdownload.soe.ucsc.edu/goldenPath/ce11/multiz26way/ce11.26way.nh"
  }
}
```

<Figure src="/img/maf_track.png" caption="The 26-way under the ce11 genes: a coverage band, then one row per species ordered by the tree."/>

`BigMafAdapter` has no `uri` shorthand and takes a `bigBedLocation`, as in the
[470-way example](#a-larger-example-the-human-470-way).

## The samples array

The species come from a `samples` array, a `treeLocation`/`tree` Newick tree, or
both. With a tree, its leaf names are the sample set and the row order, and
`samples` becomes an override table matched by id; a leaf with no entry keeps
its leaf name as its label.

A [`samples`](/docs/config/maftabixadapter/#slot-samples) entry is a bare id
string or an object. The id is matched against the MAF's `src` column with the
haplotype suffix included, so a `hg38.chr1` row matches `hg38`. The object form
adds:

- **`label`** the sidebar label
- **`color`** the row's color
- **`assemblyName`** the assembly this species' genome is loaded as, which makes
  its rows navigable: right-clicking a drag selection offers
  [that row's locus in the species' own coordinates](/docs/user_guides/maf_track#jumping-to-a-species-own-genome).
  Rows of a sample that leaves it unset are not offered. Write it out: ids are
  UCSC db names in some alignments, scientific names in others and lab-internal
  ids in others still, so a name lookup can pick the wrong genome and report
  wrong coordinates with no warning
- **`assemblyConfigLocation`** the config to load `assemblyName` from when the
  session does not already hold it. JBrowse fetches just that assembly at click
  time, which keeps a 26-way or 470-way navigable on a site with one config per
  genome. A relative uri resolves against the declaring config
- **any other key** an attribute of the species, such as `clade`
  ([below](#species-attributes))

In a `.tai`-indexed MAF or TAF, the ids also decide where a dotted assembly name
ends: `Wm82.a4.v1.Gm01` is contig `Gm01` when `Wm82.a4.v1` is a sample id, and
`a4.v1.Gm01` when it is not. Without the id, alias `Gm01` to `a4.v1.Gm01` in the
assembly's [`refNameAliases`](/docs/config_guides/assemblies).

One row pointing at an assembly the config holds, one loading its assembly from
a sibling config on click, and one plain row that is not navigable
([runnable config](https://jbrowse.org/code/jb2/main/?config=test_data/volvox/config_maf_navigation.json)):

```json addtrack
{
  "type": "MafTrack",
  "trackId": "volvox_maf_navigable",
  "name": "MAF multiple alignment (navigable rows)",
  "assemblyNames": ["volvox"],
  "adapter": {
    "type": "MafTabixAdapter",
    "uri": "volvox.maf.bed.gz",
    "samples": [
      { "id": "volvox", "label": "volvox", "assemblyName": "volvox" },
      {
        "id": "simvolvox",
        "label": "simvolvox",
        "assemblyName": "simvolvox",
        "assemblyConfigLocation": {
          "uri": "config_maf_nav_targets.json",
          "locationType": "UriLocation"
        }
      },
      { "id": "microvolvox", "label": "microvolvox" }
    ]
  }
}
```

## Species attributes

A clade, a genome size or any other fact about a species is an attribute of its
row. Give it as an extra key of a `samples` entry
(`{ "id": "melInc2", "clade": "IV" }`), or as a column of a samples table, a TSV
whose first column holds the ids:

```text
id	label	clade	lifestyle
ce11	C. elegans	V	free-living
priPac3	P. pacificus	V	beetle-associated
melInc2	M. incognita	IV	plant parasite
bruMal2	B. malayi	III	animal parasite
triSpi1	T. spiralis	I	animal parasite
```

Save the table, tab-separated, as `ce11.26way.species.tsv` beside the config,
and point the adapter at it with
[`samplesTsvLocation`](/docs/config/maftabixadapter/#slot-samplestsvlocation).
The track then draws only the species the table lists, in the tree's order, and
its cells win over the `samples` entries. The display's
[`rows`](/docs/config/linearmafdisplay/#slot-rows) draws them:

- **[`color`](/docs/config/rowarrangement/#slot-color)** names the attribute
  that colors the bar beside each label
- **[`annotations`](/docs/config/rowarrangement/#slot-annotations)** lists
  attributes to draw as color columns beside the labels, each with a key
- **[`subtitle`](/docs/config/rowarrangement/#slot-subtitle)** names one to
  write after each label in smaller text
- **[`filter`](/docs/config/rowarrangement/#slot-filter)** keeps the species
  whose attributes pass, as `[{ "field": "clade", "oneOf": ["IV", "V"] }]`, and
  **[`hidden`](/docs/config/rowarrangement/#slot-hidden)** hides species by id

`sample`, `sampleName`, `HP` and `source` are reserved: `filter` refuses them,
so give a column to filter by another name.

A species that `filter`, `hidden` or `kept` leaves out also leaves the coverage
and conservation bands, so both count the rows shown. That includes the
reference: `rows.hidden` naming it drops it from the coverage, where
`alignments.reference.show: false` only stops drawing its row.

```json addtrack
{
  "type": "MafTrack",
  "trackId": "ce11.26way.clades",
  "name": "UCSC 26-way by clade",
  "assemblyNames": ["ce11"],
  "adapter": {
    "type": "MafTabixAdapter",
    "uri": "https://jbrowse.org/demos/ce/ce11.26way.bed.gz",
    "tree": "https://hgdownload.soe.ucsc.edu/goldenPath/ce11/multiz26way/ce11.26way.nh",
    "samplesTsvLocation": { "uri": "ce11.26way.species.tsv" }
  },
  "displayDefaults": {
    "rows": { "annotations": ["clade", "lifestyle"], "subtitle": "clade" }
  }
}
```

## Producing the tabix BED from a MAF

`MafTabixAdapter` reads a BED whose sixth column packs every row of an alignment
block as `src:start:size:strand:srcSize:seq`, with the first three columns
giving the block's interval on the reference.
[maf2bed](https://github.com/cmdcolin/maf2bed) writes it, streaming, from a file
or a pipe (`pigz -dc file.maf.gz | maf2bed hg38 | ...`), and takes the assembly
to use as the reference:

```bash
cargo install maf2bed

export LC_ALL=C  # sort and tabix have to agree on collation
maf2bed hg38 < file.maf | sort -k1,1 -k2,2n | bgzip > file.bed.gz
tabix -p bed file.bed.gz
```

The HAL file that Cactus or Minigraph-Cactus writes becomes a MAF with
[`hal2maf`](https://github.com/ComparativeGenomicsToolkit/hal), which the cactus
container includes:

```bash
# --refGenome: the genome to root every block on, as the HAL names it
# --noAncestors: leave out the ancestral sequences Cactus infers
hal2maf --refGenome K12 --noAncestors mc/ecoli.full.hal ecoli.maf
maf2bed K12 < ecoli.maf | sort -k1,1 -k2,2n | bgzip > ecoli.maf.bed.gz
tabix -p bed ecoli.maf.bed.gz
```

Every block has to be rooted on the assembly you name, which a MAF from
`hal2maf --refGenome <name>` or from UCSC already is. A MAF whose blocks are
rooted on different genomes, as `pggb -M` produces, needs re-rooting first
([pangenome tutorial](/docs/tutorials/pangenome_ecoli#whole-genome-alignment-maf-projection)).

## The zoom-out tier

In every MAF format, each block stores its species' sequences together, so a
zoomed-out query downloads them all, and JBrowse blocks it with a "requested too
much data" prompt. A track with no `summaryAdapter` has no zoom-out view at all.

[`summaryAdapter`](/docs/config/maftabixadapter/#slot-summaryadapter) points at
a much smaller file with one row per species per aligned region, a score and no
sequence. Past the force-load threshold the display swaps the per-base rows for
per-species presence bars read from it, shaded by that score (UCSC writes a
normalized alignment score, `maf2bed` percent identity to the reference; both
are 0..1). The conservation band is computed from the alignment itself and needs
no file.

- **BigMaf**: UCSC ships a `bigMafSummary.bb` beside the alignment; point a
  `BigBedAdapter` at it, as in the
  [470-way example](#a-larger-example-the-human-470-way)
- **The other three**: `maf2bed --summary` writes one in the same pass that
  converts the alignment. It needs maf2bed v0.6.0 or newer; an older version
  ignores the flag, exits 0 and writes only the alignment BED, so check that
  `summary.bed` exists before wiring the slot

```bash
export LC_ALL=C

maf2bed hg38 --summary summary.bed < file.maf \
  | sort -k1,1 -k2,2n | bgzip > file.bed.gz
tabix -p bed file.bed.gz

sort -k1,1 -k2,2n summary.bed | bgzip > summary.bed.gz
tabix -p bed summary.bed.gz
```

Its `#` header names the columns, so the sub-adapter needs no `columnNames`:

```json addtrack
{
  "type": "MafTrack",
  "trackId": "multiz_with_summary",
  "name": "Multiz alignment (with zoom-out tier)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MafTabixAdapter",
    "uri": "https://example.com/multiz.bed.gz",
    "samples": ["hg38", "panTro6", "mm39"],
    "summaryAdapter": {
      "type": "BedTabixAdapter",
      "bedGzLocation": { "uri": "https://example.com/multiz.summary.bed.gz" },
      "index": {
        "location": { "uri": "https://example.com/multiz.summary.bed.gz.tbi" }
      }
    }
  }
}
```

<Figure src="/img/maf_summary_tier.png" caption="A multiple alignment past its force-load size (top) reads the summary file and draws per-species presence bars, and zoomed in (bottom) it draws the alignment."/>

`BgzipMafAdapter` and `BgzipTaffyAdapter` take the same slot and the same
summary BED. Their `.tai` index bounds a read to the span on screen, which lets
a deep alignment draw further zoomed out before the force-load prompt; the
summary file removes the prompt. Each slot doc quotes the bytes per base
measured on HPRC's published alignment:
[`BgzipMafAdapter`](/docs/config/bgzipmafadapter/#slot-summaryadapter),
[`BgzipTaffyAdapter`](/docs/config/bgziptaffyadapter/#slot-summaryadapter).

## Species rows

Two display settings work over the species rows.
[`rows`](/docs/config/linearmafdisplay/#slot-rows) arranges them: its `sort`
lists species to lead, and the guide tree rotates to that order where its
topology allows. Its [`colors`](/docs/config/rowarrangement/#slot-colors) paints
the bar beside a species label, over the color its `samples` entry gives.
[`encoding.y`](/docs/config/mafencoding/#slot-y) set to `identity` draws each
row as a bar chart of its identity to the reference in place of a band of cells:

```json addtrack
{
  "type": "MafTrack",
  "trackId": "volvox_maf_identity",
  "name": "MAF multiple alignment (identity bars)",
  "assemblyNames": ["volvox"],
  "adapter": {
    "type": "MafTabixAdapter",
    "uri": "volvox.maf.bed.gz",
    "samples": ["volvox", "simvolvox", "microvolvox"]
  },
  "displayDefaults": {
    "rows": {
      "sort": ["microvolvox"],
      "colors": { "microvolvox": "#f28e2b" }
    },
    "encoding": { "y": "identity" }
  }
}
```

<Figure src="/img/config_guides/maf_identity_rows.png" caption="The ce11 26-way with `encoding.y` set to identity: each row is a bar chart of its identity to the reference, with caePb3 sorted first and its label bar colored."/>

## The conservation band

[`conservation`](/docs/config/mafconservation) with `show` on draws a band above
the rows, each bar the fraction of species matching the reference at a base.
Close relatives or haplotypes match almost everywhere, so on the default axis of
0 to 100% the band is one flat full bar. `encoding.y.scale` takes a `domainMin`
and a `domainMax`, as fractions, for the identities the axis runs between:

```json addtrack
{
  "type": "MafTrack",
  "trackId": "hprc_v2_1_mc_grch38_conservation",
  "name": "HPRC release 2 pangenome alignment (conservation from 90%)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BgzipMafAdapter",
    "uri": "https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.full.maf.gz"
  },
  "displayDefaults": {
    "conservation": {
      "show": true,
      "encoding": { "y": { "scale": { "domainMin": 0.9 } } }
    }
  }
}
```

An identity below `domainMin` draws no bar and one above `domainMax` a full bar.
Either wears a red strip at the edge of the axis that cut it, as a coverage bar
past a pinned axis does, so a base under 90% here still reads apart from one
with nothing aligned. The tooltip gives the identity itself. The rows' own
identity bars (`encoding.y`) always run 0 to 100%; for those,
[`encoding.color.scale.domainMin`](/docs/config/mafcolor) spreads the color ramp
instead.

## CDS frames

`framesAdapter` on the MAF adapter points at a UCSC `mafFrames` file (a
`BigBedAdapter` over `multiz<N>wayFrames.bb`): each gene's CDS reading frame
projected through the alignment, one record per (species, region), keyed by
`src` species. It enables the `alignments.frames` strip and the `codon` field of
[`alignments.bases`](/docs/config/mafbases), neither on by default. A record for
the reference `src` gives the reference row a gene structure too.

The `codon` field, and the conservation band's `codon` unit, read every species
with the reference contig's genetic code. An alignment over a mitochondrial or
plastid contig needs that contig's
[`geneticCodes`](/docs/config_guides/assemblies#configuring-alternative-genetic-codes-translation-tables)
entry on the assembly.

## A larger example: the human 470-way

The UCSC hg38 470-way multiz as a `BigMafAdapter`, with its summary (zoom-out)
and frames (codon) files from the same download directory:

```json addtrack
{
  "type": "MafTrack",
  "trackId": "multiz470way",
  "name": "Multiz 470-way",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BigMafAdapter",
    "bigBedLocation": {
      "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/hg38/multiz470way/multiz470way.bigMaf"
    },
    "summaryAdapter": {
      "type": "BigBedAdapter",
      "bigBedLocation": {
        "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/hg38/multiz470way/multiz470waySummary.bb"
      }
    },
    "framesAdapter": {
      "type": "BigBedAdapter",
      "bigBedLocation": {
        "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/hg38/multiz470way/multiz470wayFrames.bb"
      }
    }
  }
}
```

<Figure src="/img/maf_470way.png" caption="The hg38 470-way over GAPDH, every species at once."/>

## See also

- [](/docs/user_guides/maf_track)
- [Synteny track config](/docs/config_guides/synteny_track)
- [](/docs/config_guides/file_types)
