---
title: Synteny on genomes.jbrowse.org
sidebar_label: genomes.jbrowse.org (synteny)
description:
  Open a UCSC liftOver track in a linear genome view and launch a synteny view
  from it
guide_category: Tutorials
tutorial_category: genomes.jbrowse.org
---

Comparing two genomes starts from an alignment between them. UCSC has already
aligned each genome it hosts to many others as liftOver chains, and
genomes.jbrowse.org serves those chains as tracks beside each genome. We compare
human with the T2T human reference at _TNNT3_, with mouse strains at _Nnt_, one
person's two haplotypes at the 17q21.31 inversion, and cattle with sheep across
three chromosome fusions. We:

- turn on a liftOver track and launch a linear synteny view from one of its
  chain blocks
- set the synteny view's ribbons to curves
- turn on a multi-way liftOver track and choose which genomes become its lanes
- reorder the lanes to put one person's two haplotypes side by side
- open whole chromosomes in each panel of a synteny view, cattle against sheep

## Turn on a liftOver track

We'll start on hg38, where the track selector lists one liftOver track per
genome UCSC aligned hg38 to:

- open [hg38 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/hg38/)
- in the track selector, under **Pairwise alignments** → **liftOver**, turn on
  **hg38 to Human (hs1) liftOver**
- type `TNNT3` into the location box, which searches the hosted name index

The liftOver track has one feature per chain block. The hg38 config declares one
assembly, and the site loads the other genome's config when a track names it.

## Launch a synteny view

Right-click any chain block and choose **Launch → Linear synteny view with
\<assembly\>**. <!-- menu-path-ok --> The dialog frames the second panel:

- **Use CIGAR to map the current visible region to the target** finds, from the
  alignment, the interval in the other genome that matches what is in view. The
  chain through _TNNT3_ spans the chromosome, so with the box unticked both
  panels frame all of chromosome 11.
- **Horizontally flip inverted targets** (ticked by default) appears for a
  reverse-strand block.
- **Open in new view** appends the result below the linear view, and **Replace
  current view** puts it in that view's place.
- **Copy this view's tracks into its panel** sets whether the panel you launched
  from keeps the tracks that view had on.

<Video src="/media/synteny/liftover_launch.mp4" caption="Launching from a chain block on the hg38 to hs1 liftOver track at TNNT3: the right-click menu, the framing dialog, and Replace current view." />

For a locus no single chain block covers, drag-select it on the scale bar and
pick **Launch → Linear synteny view...**, whose dialog offers every assembly the
session's synteny datasets align to it. See
[the linear synteny view guide](/docs/user_guides/linear_synteny_view#from-a-locus-you-are-already-looking-at).

You can launch from a chain or PAF of your own the same way once it is added as
a synteny track.

To start from a gene, the site's
[ortholog search](https://genomes.jbrowse.org/orthologs) lists a symbol's NCBI
orthologs among the hosted genomes, with a synteny view per row where an
alignment exists.

## Draw the ribbons as curves

The synteny view's settings menu, the sliders button in its header, holds the
ribbon settings. **Curved lines** draws each ribbon as a curve, easier to follow
across a gap. Insertions and deletions inside each block are see-through gaps;
**CIGAR indels** → **Colored indels** colors them instead.

<Figure src="/img/genomes_synteny/ribbon_settings.png" links="As it opens=genomes_synteny/ribbons_default,Curved=genomes_synteny/ribbons_curved" caption="The TNNT3 ribbons straight (top) and with Curved lines (bottom), which bows each ribbon so it reads across the gap between the rows. Blue ribbons are reverse alignments." />

## Stack many genomes under hg38 in one track {#many-genomes-at-once}

A liftOver track pairs hg38 with one other genome. To compare many genomes at
once, hg38's staging config also has **hg38 vs 242 genomes (liftOver,
multi-way)**, one track over all of hg38's liftOver chains, with hg38 on top and
a lane per genome below. It is on
[staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org) until JBrowse
5 ships. Open hg38 there, type `TNNT3` into the location box and turn the track
on.

The
[TNNT3 conserved gene order page](https://staging.genomes.jbrowse.org/conserved-gene-order/?gene=TNNT3&ref=9606)
opens the same window across its genomes from its JBrowse link.

<Figure src="/img/genomes_synteny/star_link.png" caption="The TNNT3 conserved gene order page, with its JBrowse link boxed." />

The track has a lane for each genome UCSC publishes a liftOver chain to, too
many to read at once. In its track menu:

- pick **Lanes → Choose lanes...** and tick chimp, orangutan, rhesus, gray mouse
  lemur, Chinese tree shrew, naked mole-rat, elephant and platypus, a span from
  the apes to the monotremes
- leave the ribbons on their default color, **Color by → Strand** under
  **Ribbons**: red where the two lanes a ribbon joins run the same way, blue
  where one is inverted against the other

<Figure src="/img/genomes_synteny/star_lanes.png" caption="hg38 at TNNT3 over genomes from chimp to platypus, ribbons colored by strand. From chimp to elephant the genes keep their order; platypus aligns only in short pieces." />

[The multi-way synteny display guide](/docs/user_guides/multiway_synteny_display)
covers the lane labels, the `reversed vs` and `drawn opposite` chips, the
ribbons and the lane menus.

## Choose lanes to compare mouse strains

Choosing lanes also compares strains within one species. mm39 is C57BL/6J, the
strain that lost _Nnt_ exons 7 to 11 (Freeman et al. 2006), and its multi-way
liftOver track holds the Mouse Genomes Project strains. We'll open the strain
lanes at that gene:

- open
  [mm39 on staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org/ucsc/mm39/)
  and turn on **mm39 vs 76 genomes (liftOver, multi-way)** under **Pairwise
  alignments**
- type `Nnt` into the location box
- in the track menu, pick **Lanes → Choose lanes...**, type `mouse` into the
  filter and tick the house mouse strains, the C57BL/6J T2T assembly among them,
  then the western wild mouse (SPRET/EiJ) and the Ryukyu mouse

<Figure src="/img/genomes_synteny/mouse_strains_nnt.png" caption="mm39 at Nnt over the Mus assemblies, the C57BL/6J T2T assembly first. Every lane but the T2T one opens a white wedge inside Nnt, where its strain holds the exons mm39 lacks." />

## Put one person's two haplotypes side by side

Dragging a lane's label moves it up or down the stack. hg38's multi-way track
holds both haplotypes of the H9 T2T assembly, so a stack can put one person's
two chromosomes under the reference. At 17q21.31 the H2 haplotype carries an
inversion of the region around _MAPT_ (Stefansson et al. 2005), and H9 has one
of each. On hg38 at
[staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org/ucsc/hg38/),
turn on **hg38 vs 242 genomes (liftOver, multi-way)**, type
`chr17:45,300,000-46,800,000` into the location box, then in the track menu:

- pick **Lanes → Choose lanes...** and tick the two H9 haplotypes, the HG002
  maternal assembly, the NA24631 maternal assembly and T2T-CHM13 (hs1)
- drag the H9 hap2 lane's label to the top of the stack, beside hg38
- turn off **Show → Show gene labels**, since the RefSeq track above names the
  genes

<Figure src="/img/genomes_synteny/human_17q21_haplotypes.png" caption="hg38 from ARHGAP27 to WNT3 over five human haplotypes, ribbons colored by strand. The H9 hap2 ribbons turn blue across the inversion; below it, the lanes skip a ~200 kb duplicated stretch near KANSL1 and LRRC37A." />

## Compare whole chromosomes of cattle and sheep {#cattle-sheep}

A synteny view also takes whole chromosomes in each panel. Sheep chromosomes 1,
2 and 3 each formed when two acrocentric chromosomes fused at their centromeres
(a Robertsonian fusion), and cattle keep the two apart. Sheep chr1 is cattle
chr1 and chr3, chr2 is cattle chr2 and chr8, and chr3 is cattle chr5 and chr11
(Johnston et al. 2017, Table 1 note a; the cytogenetic map is Ansari et al.
1999). To open them from bosTau9's liftOver track to sheep:

- open
  [bosTau9 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/bosTau9/)
  and, under **Pairwise alignments** → **liftOver**, turn on **bosTau9 to sheep
  (OAR_USU_Benz2616 2023) (GCF_016772045.2) liftOver**
- type `chr1` into the location box, right-click a chain block and choose
  **Launch → Linear synteny view with \<assembly\>** <!-- menu-path-ok -->
- type `chr1 chr2 chr3` into the sheep panel's location box and
  `chr3 chr1 chr8 chr2 chr11 chr5` into the cattle panel's, each pair in the
  order it lies along the sheep chromosome
- in the settings menu, the sliders button, set **Min length** to 100 kb, which
  leaves out the short chains repeats make, and turn on **Curved lines**; then
  pick **Strand** under the palette button

The session below opens the same view:

```json session config=test_data/cattle_sheep_synteny/config.json
{
  "defaultSession": {
    "name": "Sheep chr1-3 against the cattle chromosomes they fused from",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          {
            "assembly": "GCF_016772045.2",
            "regions": ["chr1", "chr2", "chr3"]
          },
          {
            "assembly": "bosTau9",
            "regions": ["chr3", "chr1", "chr8", "chr2", "chr11", "chr5"]
          }
        ],
        "tracks": ["bosTau9_to_GCF_016772045.2_liftOver"],
        "encoding": { "color": "strand" },
        "mark": { "interpolate": "bump" },
        "filter": [{ "field": "length", "gte": 100000 }]
      }
    ]
  }
}
```

<Figure src="/img/genomes_synteny/cattle_sheep_fusions.png" caption="Sheep chr1, chr2 and chr3 (top) over cattle (bottom), chains of 100 kb or more colored by strand. Each sheep chromosome is two cattle chromosomes joined at the fusion point, the first reversed (blue, drawn as an hourglass) and the second forward (red)." />

## See also

- [](/docs/tutorials/genomes_basics)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/hg38_vertebrates_synteny)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/tutorials/multiway_synteny_grape_peach_cacao)
- [](/docs/tutorials/allvsall_synteny)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/tutorials/agent_synteny)
- [](/docs/tutorials/genomes_proteins)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/user_guides/dotplot_view)

## Citations

- Ansari et al. (1999).
  [Standard G-, Q-, and R-banded ideograms of the domestic sheep (Ovis aries): homology with cattle (Bos taurus)](https://doi.org/10.1159/000015380)
- Freeman et al. (2006).
  [Deletion of nicotinamide nucleotide transhydrogenase: a new quantitive trait locus accounting for glucose intolerance in C57BL/6J mice](https://doi.org/10.2337/db06-0358)
- Johnston et al. (2017).
  [A High-Density Linkage Map Reveals Sexual Dimorphism in Recombination Landscapes in Red Deer (Cervus elaphus)](https://doi.org/10.1534/g3.117.044198)
- Stefansson et al. (2005).
  [A common inversion under selection in Europeans](https://doi.org/10.1038/ng1508)
