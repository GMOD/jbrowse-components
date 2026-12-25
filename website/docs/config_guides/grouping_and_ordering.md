---
title: Grouping and lane order
description:
  The one `sort` slot that orders a track's sections, lanes and rows, across
  feature, alignments, mark, synteny and multi-row displays
guide_category: Track types
---

A track splits its data on a field, and a `sort` list orders the pieces. The
pieces are the biotype sections of a gene track, the haplotype bands of an
alignments track, the sample rows of a variant track or the lanes of a multiway
synteny track.

## `field` and `sort`

Most displays take a `facet` object, `{ field, sort }`:

- **`field`** is a feature attribute, a dotted path into a structured one
  (`INFO.SVTYPE`) or a `jexl:` expression. Each distinct value makes one section
- **`sort`** lists the values whose sections stack first. The others follow,
  sorted. A listed value the data does not have draws nothing, so you can name
  one ahead of time

`"facet": "tags.HP"` is short for a facet with no `sort`.

`rows.sort` orders a display's rows by the same rule, except that rows a source
lists, such as a VCF's samples or a multi-BigWig's subtracks, keep the source's
order past the `sort` list.

## Feature tracks

NCBI RefSeq genes on hg38, grouped and colored by `gene_biotype`, with the
protein-coding section pinned to the top and each biotype given a distinct color
from the same list:

```json
{
  "facet": {
    "field": "gene_biotype",
    "sort": ["protein_coding", "snoRNA", "lncRNA", "pseudogene"]
  },
  "encoding": {
    "color": {
      "field": "gene_biotype",
      "scale": {
        "domain": ["protein_coding", "snoRNA", "lncRNA", "pseudogene"]
      }
    }
  }
}
```

<Video src="/media/ui/gene_track_channel_spec.mp4" caption="Edit plot from the Group by dialog, the spec above pasted in, and the sections in the facet's sort order." />

[The gene track guide](/docs/user_guides/gene_track#grouping-features-into-sections)
covers the **Group by** and **Color by** menus and the draggable chips.

## Alignments tracks

One section per haplotype tag, with haplotype 2 as its coverage band alone:

```json
"facet": { "field": "tags.HP", "coverageOnly": ["2"] }
```

Besides a tag or any other field, `field` can be one of these read dimensions:

<!-- BEGIN GENERATED READ_DIMENSIONS -->

<!-- prettier-ignore -->
| dimension | sections, in stacking order |
| --- | --- |
| `strand` | `1`<br />`-1` |
| `firstOfPairStrand` | `1`<br />`-1` |
| `pairOrientation` | `LR`<br />`RL`<br />`RR`<br />`LL` |
| `pairing` | `concordant`<br />`discordant`<br />`unpaired`<br />`nonPrimary`: Secondary or supplementary |
| `split` | `split`: Split (SA)<br />`unsplit`: Not split |
| `spliced` | `spliced`<br />`unspliced`: Not spliced |
| `svKind` | `deletionType`: Deletion-type: LR pair, split or CIGAR deletion<br />`duplicationType`: Duplication-type: RL pair or split<br />`inversion`: Inversion: LL or RR pair, or split<br />`elsewhere`: Partner on another chromosome or unmapped<br />`insertion`: Insertion: pair too close, or SV-size insertion<br />`none`: No SV evidence |
| `mapq` | `30`: MAPQ 30+ (high confidence)<br />`10`: MAPQ 10-29<br />`1`: MAPQ 1-9 (low)<br />`0`: MAPQ 0 (multi-mapping)<br />`255`: unavailable |
| `mateRefName` | one section per value the reads carry |
| `alignedRefNames` | one section per value the reads carry |
| `mateAssembly` | one section per value the reads carry |

<!-- END GENERATED READ_DIMENSIONS -->

[The cookbook's alignments recipe](/docs/cookbook#alignments-tracks) has a whole
track config.

## Variant tracks

On `LinearVariantDisplay`, `facet` bands the sample rows by a column of the
[samples table](/docs/config_guides/variant_track#auto-coloring-samples-by-metadata).
Fly lines by their karyotype for an inversion, standard first:

```json
"facet": { "field": "karyotype", "sort": ["Standard", "In(2L)t"] }
```

<Figure src="/img/popgen/in2lt_inversion.png" caption="Top: the six dm6 arms with the In(2L)t extent over Fst. Below: chr2L with one row per DGRP line, grouped by karyotype." links="Six arms=popgen/fst_in2lt_2L"/>

Mosquitoes by theirs, in dosage order:

```json
"facet": { "field": "karyotype", "sort": ["2L+a/2L+a", "2La/2L+a", "2La/2La"] }
```

<Figure src="/img/ld/anopheles_2la.png" caption="Ag1000G arm 2L with the published extents of 2La and Vgsc above r² blocks for Cameroon and Gabon."/>

The
[linkage disequilibrium tutorial](/docs/tutorials/ld_human#thin-a-whole-chromosome-arm-to-a-grid)
works through the mosquito inversion, and
[population genomics](/docs/tutorials/population_genomics#the-inversion-genome-wide-and-within-each-arrangement)
the fly one.

## The mark display

`LinearMarkDisplay` takes the same `facet`, and its marks then run their steps
inside each section, so a `pileup` packs each section's features into rows:

<Figure src="/img/mark_display/facet.png" caption="HG002 ONT reads faceted by their HP tag: each haplotype's reads packed into a separate band under the chip that names it, and the untagged reads in a third."/>

[The mark display guide](/docs/config_guides/mark_display#facets) has the
config.

## Multiway synteny

`MultiWaySyntenyDisplay` has no `facet`. It draws one lane per assembly, and
`rows.sort` lists assembly names:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_cacao_blocks",
  "name": "Grape vs peach, cacao, arabidopsis, poplar, tomato, citrus (MCScan blocks)",
  "assemblyNames": [
    "grape",
    "peach",
    "cacao",
    "poplar",
    "citrus",
    "arabidopsis",
    "tomato"
  ],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "grape_peach_cacao.blocks",
    "genomeColumns": [
      { "assemblyName": "grape", "bedLocation": "grape.bed" },
      { "assemblyName": "peach", "bedLocation": "peach.bed" },
      { "assemblyName": "cacao", "bedLocation": "cacao.bed" },
      { "assemblyName": "poplar", "bedLocation": "poplar.bed" },
      { "assemblyName": "citrus", "bedLocation": "citrus.bed" },
      { "assemblyName": "arabidopsis", "bedLocation": "arabidopsis.bed" },
      { "assemblyName": "tomato", "bedLocation": "tomato.bed" }
    ]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "displayId": "grape_peach_cacao_blocks-MultiWaySyntenyDisplay",
      "rows": {
        "sort": ["peach", "cacao", "poplar", "citrus", "arabidopsis", "tomato"]
      }
    }
  ]
}
```

<Figure src="/img/multiway_synteny/lgv_track_lanes_colored.png" caption="A grape locus over seven genomes, lanes pinned by retention, ribbons red where a lane runs the same way as the one above and blue where it is inverted." />

Ribbons are colored by the relative strand of the two lanes they join, until
[`ribbons.encoding.color`](/docs/config/multiwaysyntenydisplay) names another
field.

`"rows": { "field": "refName" }` draws a lane per copy of the window instead,
one for each contig that holds a copy. A track naming one genome besides the
anchor does so by default ([lane rows](/docs/config/lanerows#slot-field)).

### Lanes the sort leaves out

`rows.sort` can name some of the lanes, or none. `rows.order` says how the rest
follow:

- `"listed"` stacks them as the track's `assemblyNames` lists them, so the
  config above draws the same lanes without its `sort`. Use it where the order
  means something, or where the file aligns only neighbouring genomes, as SyRI's
  does, since any other order leaves the bands between lanes empty.
- `"structure"` puts each lane beside the one most like it in deletions,
  insertions and inversions against the anchor, or over a gene table, in which
  of the anchor's genes it holds. Use it for many genomes of one species, each
  aligned to every other, where lanes sharing a structure then draw as one
  block.

The default, `"auto"`, is `"structure"` for haplotypes read off a graph whose
ribbons join neighbouring lanes and `"listed"` for everything else. For 30
assemblies aligned all against all:

```json
"displays": [{ "type": "MultiWaySyntenyDisplay", "rows": { "order": "structure" } }]
```

### Lanes down a tree {#lanes-down-a-tree}

`rows.tree` takes a species tree as Newick, its leaves the lanes' assembly names
or aliases. The lanes stack down its leaves and it draws on their left:

```json
"displays": [
  {
    "type": "MultiWaySyntenyDisplay",
    "rows": { "tree": "((((hg38,panTro6),rheMac10),(mm39,rn7)),galGal6);" }
  }
]
```

- The tree turns at its nodes to keep the anchor first and to follow
  `rows.sort`, so `"sort": ["rn7"]` puts rat above mouse. A `sort` that splits a
  clade places the lanes itself, and the tree hides.
- Lanes the tree does not name follow it, in the order `rows.order` gives.
- It chooses no lanes: `rows.kept` or the track does, and a leaf whose lane is
  not drawn is left out of the picture.
- `rows.axis` holds whether it draws (`tree`), its `width`, and whether nodes
  sit at their `branchLength`.

A file that aligns only neighbouring genomes has bands only between the pairs it
aligns, so give it a tree whose leaves run in that order.

[The synteny track guide](/docs/config_guides/synteny_track#three-or-more-genomes)
covers the adapter side, and
[the multi-way synteny display guide](/docs/user_guides/multiway_synteny_display#choosing-and-ordering-lanes)
the lane controls in the app.

## Row-partitioned tracks

`LinearMultiRowFeatureDisplay` draws one row per value of `rows.field`, in the
order of `rows.sort`. Nine ENCODE cell types, in the order of ENCODE's tiers:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "broad_chromhmm_multirow_hg19",
  "name": "ChromHMM chromatin state (Broad ENCODE, 9 cell types)",
  "uri": "wgEncodeBroadHmm.multirow.bed.gz",
  "csi": true,
  "assemblyNames": ["hg19"],
  "category": ["ENCODE", "Chromatin state"],
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": {
        "field": "cellType",
        "sort": [
          "GM12878",
          "H1-hESC",
          "K562",
          "HepG2",
          "HUVEC",
          "HMEC",
          "HSMM",
          "NHEK",
          "NHLF"
        ]
      },
      "height": 200
    }
  ]
}
```

`rows.kept` lists the rows to draw, here with a `sort` to narrow a 127-epigenome
track to three tissues in a chosen order:

<Figure src="/img/chromhmm_hoxa_fibroblasts.png" caption="Lung fibroblasts, foreskin fibroblasts and ES cells over HOXA. The callouts name the genes active in each fibroblast."/>

[The ChromHMM tutorial](/docs/tutorials/chromhmm#the-legend-filtering-and-row-order)
has the larger track in full, and **Cluster rows by similarity...**, which
derives a row order from the data itself.

## Reordering at runtime

Dragging a section chip or a lane header writes the new order into the same
`sort`, as does reordering rows in the track menu's **Edit
colors/arrangement...**. **Advanced → Edit plot...** then shows it in the form a
config takes, so an order arranged by hand can be copied into a `config.json`.

## See also

- [](/docs/user_guides/gene_track)
- [](/docs/config_guides/mark_display)
- [](/docs/config_guides/alignments_track)
- [](/docs/config_guides/synteny_track)
- [](/docs/config/linearvariantdisplay)
- [](/docs/config/linearmultirowfeaturedisplay)
- [](/docs/config/multiwaysyntenydisplay)
- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/population_genomics)
- [](/docs/tutorials/ld_human)
