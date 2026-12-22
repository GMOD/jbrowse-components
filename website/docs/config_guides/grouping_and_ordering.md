---
title: Grouping and lane order
description:
  The one `sort` slot that orders a track's sections, lanes and rows, across
  feature, alignments, mark, synteny and multi-row displays
guide_category: Track types
---

A gene track's biotype sections, an alignments track's haplotype bands, a
multi-sample variant track's karyotype rows, a multiway synteny track's lanes
and a multi-row display's partitions are all set by a field (or, for multiway
synteny, the assembly itself) that splits the data into sections and a `sort`
list that orders them. Each example below links to the guide or tutorial that
works it through in full.

## `field` and `sort`

Most of these displays take a `facet` object: `{ field, sort }`. `field` is a
feature attribute, a dotted path into a structured one (`INFO.SVTYPE`), or a
`jexl:` expression — each distinct value it returns makes one section. `sort` is
a list of values: the ones it names stack first, in that order, and every other
value found in the data follows, sorted. A value in `sort` that the data never
produces is never drawn, because `sort` orders sections and does not create
them. Naming one ahead of time therefore adds no refetch when it later appears.

A `rows.sort` orders a display's rows by the same rule, with one difference:
rows a source lists, such as a VCF's samples or a multi-BigWig's subtracks, keep
the source's order past the `sort` list rather than sorting.

A short form exists for the common case of no ordering: `"facet": "tags.HP"` is
`"facet": { "field": "tags.HP", "sort": [] }`.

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

[The gene track guide's Grouping features into sections section](/docs/user_guides/gene_track#grouping-features-into-sections)
has the full mechanism — the Group by/Color by menus, the draggable chips, and
what **Edit plot...** accepts.

## Alignments tracks

The alignments displays take `facet` the same way, with one more list:
`"coverageOnly": ["2"]` draws those sections as their coverage band, without
reads. Besides a tag or any other field they section by these read dimensions:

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

The same idea over a `LinearMarkDisplay` faceting a BAM by its `HP` haplotype
tag:

<Figure src="/img/mark_display/facet.png" caption="HG002 ONT reads faceted by their HP tag: each haplotype's reads packed into a separate band under the chip that names it, and the untagged reads in a third."/>

[The cookbook's alignments recipe](/docs/cookbook#alignments-tracks) has a
worked `LinearAlignmentsDisplay` config; the reordering rule is the same `sort`.

## Variant tracks

`LinearVariantDisplay` takes the same `facet` object to band rows by a metadata
column instead of VCF file order. In the two examples below, the bands group
samples that the VCF lists in whatever order it has them:

```json
"facet": { "field": "karyotype", "sort": ["Standard", "In(2L)t"] }
```

<Figure src="/img/popgen/in2lt_inversion.png" caption="Top: the six dm6 arms with the In(2L)t extent over Fst. Below: chr2L with one row per DGRP line, grouped by karyotype." links="Six arms=popgen/fst_in2lt_2L"/>

```json
"facet": { "field": "karyotype", "sort": ["2L+a/2L+a", "2La/2L+a", "2La/2La"] }
```

<Figure src="/img/ld/anopheles_2la.png" caption="Ag1000G arm 2L with the published extents of 2La and Vgsc above r² blocks for Cameroon and Gabon."/>

Each order follows the genetics: dosage order in the mosquito figure,
standard-before-inverted in the fly figure, both read off the `sort` lists
above.
[LD in mosquitoes](/docs/tutorials/ld_mosquitoes#reading-the-2la-ld-block-against-the-karyotype-rows)
works through the mosquito one, and
[population genomics](/docs/tutorials/population_genomics#the-inversion-genome-wide-and-within-each-arrangement)
reads the fly inversion as diversity in each arrangement.

## The mark display

`LinearMarkDisplay` takes the same `facet` object, and separately, a `row`
channel that packs features within a section (a BAM's pileup, or any mark whose
`transform` runs a `pileup` step). Faceting and row-packing are independent — a
facet splits into sections first, and each mark packs rows inside each section:

<Figure src="/img/mark_display/facet.png" caption="HG002 ONT reads faceted by their HP tag: each haplotype's reads packed into a separate band under the chip that names it, and the untagged reads in a third."/>

[The mark display guide's Facets section](/docs/config_guides/mark_display#facets)
has the full mechanism, including how the track menu's **Sections** list writes
a drag back into `sort`.

## Multiway synteny

`MultiWaySyntenyDisplay` draws one lane per assembly rather than one section per
field value, so there is no `facet` — its `rows` is the lane arrangement, and
`rows.sort` lists assembly names. `rows.field: 'refName'` draws a lane per copy
of the window instead, each contig that holds one, and a track naming one genome
besides the anchor does so by default
([lane rows](/docs/config/lanerows#slot-field)). It composes with
`ribbons.encoding.color`, which paints each ribbon by a field, by default the
relative strand between the two lanes a ribbon joins:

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

`rows.sort` can name some of the lanes, or none. `rows.order` says how the rest
follow:

- `"listed"` stacks them as the track's `assemblyNames` lists them, so the
  config above draws the same lanes without its `sort`. Use it where the order
  means something, or where the file aligns only neighbouring genomes, as SyRI's
  does, since any other order leaves the bands between lanes empty.
- `"structure"` puts each lane beside the one whose deletions and insertions
  against the anchor are most alike, worked out for the window in view. Use it
  for many genomes of one species, each aligned to every other, where lanes
  sharing a structure then draw as one block. Over a gene table it compares
  which of the anchor's genes each lane holds.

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

`LinearMultiRowFeatureDisplay` draws one fixed row per value, set through `rows`
instead of `facet`, with the same `sort` and without a facet section's chip,
hiding or overflow merge. Nine ENCODE cell types, pinned to ENCODE's own tiers
rather than alphabetical order:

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

At a larger scale, a `rows.sort` of six names with `rows.kept` narrows a
127-epigenome track to the three tissues a figure is about, in the order the
comparison reads:

<Figure src="/img/chromhmm_hoxa_fibroblasts.png" caption="Lung fibroblasts, foreskin fibroblasts and ES cells over HOXA, with HOXA1-A7 and HOXA9-A13 boxed."/>

[The ChromHMM tutorial](/docs/tutorials/chromhmm#the-legend-filtering-and-row-order)
has both tracks in full, plus what an unset `rows.sort` does instead: **Cluster
rows by similarity...** derives a row order from the data itself.

## Reordering at runtime

Every one of these displays writes a drag-to-reorder back into the same `sort`
slot it read the curated order from — the gene track and mark display's
**Sections** list, the alignments track menu's group-by sections, multiway
synteny's **Lanes** menu and lane-header drag, and the multi-row display's row
drag, which writes `rows.sort`. A session saved after reordering records the new
order in `config.json` terms.

## See also

- [](/docs/user_guides/gene_track)
- [](/docs/config_guides/mark_display)
- [](/docs/config_guides/alignments_track)
- [](/docs/config_guides/synteny_track)
- [](/docs/config/linearvariantdisplay)
- [](/docs/config/linearmultirowfeaturedisplay)
- [](/docs/config/multiwaysyntenydisplay)
- [](/docs/tutorials/multiway_synteny_grape_peach_cacao)
- [](/docs/tutorials/pangenome_hprc_haplotypes)
- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/population_genomics)
- [](/docs/tutorials/ld_mosquitoes)
