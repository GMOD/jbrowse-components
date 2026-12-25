---
title: MAF track
description:
  Multiple alignment tracks using the MafTabixAdapter, BigMafAdapter, and
  BgzipTaffyAdapter
guide_category: Track types
---

A `MafTrack` shows a multiple alignment of several species against a reference,
one row per species with a coverage band on top. The UCSC ce11 26-way, its rows
ordered by its tree:

```json addtrack
{
  "type": "MafTrack",
  "trackId": "ce11.26way",
  "name": "UCSC 26-way multiple alignment",
  "assemblyNames": ["ce11"],
  "adapter": {
    "type": "MafTabixAdapter",
    "uri": "https://jbrowse.org/demos/ce/ce11.26way.bed.gz",
    "tree": "https://genome-browser.s3.amazonaws.com/goldenPath/ce11/multiz26way/ce11.26way.nh"
  }
}
```

<Figure src="/img/maf_track.png" caption="The 26-way under the ce11 genes: a coverage band, then one row per species ordered by the tree."/>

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

Every adapter takes the
[`uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand) for the file
and its index (a BigMaf has none), plus a `tree`. The
[470-way example](#a-larger-example-the-human-470-way) writes the BigMaf's
`bigBedLocation` in full.

## The samples array

The species come from a `samples` array, a Newick `tree`, or both. With a tree,
its leaves are the species and their order, and `samples` adds labels and colors
by id.

A [`samples`](/docs/config/maftabixadapter/#slot-samples) entry is a bare id,
`"hg38"` for a MAF whose rows are named `hg38.chr1`, or an object. A haplotype
suffix is part of the id. The object form adds:

- **`label`** the sidebar label
- **`color`** the row's color
- **`assemblyName`** the assembly this species' genome is loaded as, so a reader
  can
  [open a row's locus in that genome](/docs/user_guides/maf_track#jumping-to-a-species-own-genome).
  Rows without it are not offered. JBrowse does not guess it from the id, which
  could pick the wrong genome and report wrong coordinates
- **`assemblyConfigLocation`** the config to load `assemblyName` from when the
  session does not have it. JBrowse fetches that one assembly at click time, for
  a site with one config per genome. A relative uri resolves against the
  declaring config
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
    "tree": "https://genome-browser.s3.amazonaws.com/goldenPath/ce11/multiz26way/ce11.26way.nh",
    "samplesTsvLocation": { "uri": "ce11.26way.species.tsv" }
  },
  "displayDefaults": {
    "rows": { "annotations": ["clade", "lifestyle"], "subtitle": "clade" }
  }
}
```

## Producing the tabix BED from a MAF

`MafTabixAdapter` reads the BED that
[maf2bed](https://github.com/cmdcolin/maf2bed) writes, one line per alignment
block. Name the reference assembly as its argument, and pipe a compressed MAF in
with `pigz -dc file.maf.gz | maf2bed hg38 | ...`:

```bash
cargo install maf2bed

export LC_ALL=C  # sort and tabix have to agree on collation
maf2bed hg38 < file.maf | sort -k1,1 -k2,2n | bgzip > file.bed.gz
tabix -p bed file.bed.gz
```

Each line's sixth column holds the block's rows, as
`src:start:size:strand:srcSize:seq`.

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

A MAF block holds every species' sequence, so a zoomed-out view would download
them all, and JBrowse stops at a "requested too much data" prompt. A
[`summaryAdapter`](/docs/config/maftabixadapter/#slot-summaryadapter) gives the
track something to draw there: a much smaller file with a row per species per
aligned region and no sequence.

<Figure src="/img/maf_summary_tier.png" caption="A multiple alignment zoomed out (left) draws a bar per species from the summary file, and zoomed in (right) it draws the alignment."/>

The bars are shaded by the file's score, 0 to 1: a normalized alignment score
from UCSC, percent identity to the reference from `maf2bed`.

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

[`BgzipMafAdapter`](/docs/config/bgzipmafadapter/#slot-summaryadapter) and
[`BgzipTaffyAdapter`](/docs/config/bgziptaffyadapter/#slot-summaryadapter) take
the same slot and the same summary BED. Their `.tai` index limits a read to the
span on screen, so without a summary a deep alignment still draws further out
before the prompt.

## Species rows

[`rows`](/docs/config/linearmafdisplay/#slot-rows) orders and colors the
species, and [`encoding.y`](/docs/config/mafencoding/#slot-y) as `identity`
draws each row as a bar chart of its identity to the reference:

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

- **`rows.sort`** lists the species to put first. The tree turns at its nodes to
  follow it, and hides when the order splits a clade
- **`rows.colors`** paints the bar beside a species' label, over the color its
  `samples` entry gives

## The conservation band

[`conservation`](/docs/config/mafconservation) draws a band above the rows, each
bar the fraction of species matching the reference at a base. It needs no extra
file.

Close relatives or haplotypes match almost everywhere, which from 0 draws as one
flat full bar, so this one starts its axis at 90%:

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

- `domainMin` and `domainMax` are fractions. A base outside them has a red strip
  at the edge of the axis, so one under 90% here still differs from one with
  nothing aligned, and the tooltip gives its identity
- The identity bars of the rows (`encoding.y`) always run 0 to 100%. For those,
  [`encoding.color.scale.domainMin`](/docs/config/mafcolor) spreads the color
  ramp instead

## CDS frames

A `framesAdapter` on the MAF adapter reads a UCSC `mafFrames` file, which holds
each gene's reading frame in every species. The
[470-way below](#a-larger-example-the-human-470-way) has one. The display can
then color each codon by its amino-acid change:

```json
"displayDefaults": {
  "alignments": {
    "bases": { "show": true, "encoding": { "color": "codon" } }
  },
  "conservation": { "show": true, "unit": "codon" }
}
```

<Figure src="/img/maf_470way_codon.png" caption="GAPDH codons in 31 species of the hg38 470-way, each colored by its amino-acid change, under a conservation band of amino-acid identity."/>

- `"alignments": { "frames": { "show": true } }` draws the reading frames as a
  strip over each row. A file with a record for the reference gives its row a
  gene structure too
- Codons in every species are read with the reference contig's genetic code. A
  mitochondrial or plastid contig needs its
  [`geneticCodes`](/docs/config_guides/assemblies#configuring-alternative-genetic-codes-translation-tables)
  entry on the assembly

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
      "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg38/multiz470way/multiz470way.bigMaf"
    },
    "summaryAdapter": {
      "type": "BigBedAdapter",
      "bigBedLocation": {
        "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg38/multiz470way/multiz470waySummary.bb"
      }
    },
    "framesAdapter": {
      "type": "BigBedAdapter",
      "bigBedLocation": {
        "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg38/multiz470way/multiz470wayFrames.bb"
      }
    }
  }
}
```

<Figure src="/img/maf_470way.png" caption="The hg38 470-way over GAPDH, every species at once, colored by identity."/>

The figure adds
`"displayDefaults": { "encoding": { "color": "identity" }, "alignments": { "mismatches": { "show": false } } }`,
which stays readable where a row is thinner than a letter. Mismatches otherwise
draw over the identity color in the colors of their bases.

## See also

- [](/docs/user_guides/maf_track)
- [Synteny track config](/docs/config_guides/synteny_track)
- [](/docs/config_guides/file_types)
