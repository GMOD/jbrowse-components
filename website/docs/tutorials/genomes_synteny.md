---
title: Synteny on genomes.jbrowse.org
sidebar_label: genomes.jbrowse.org (synteny)
description:
  Launch synteny views from the UCSC liftOver tracks on genomes.jbrowse.org,
  from one gene up to whole chromosomes, then stack many genomes as lanes under
  one reference
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
---

Comparing two genomes starts from an alignment between them. UCSC publishes its
alignments as liftOver chains, each a run of aligned blocks that maps one genome
onto another, and genomes.jbrowse.org serves them as tracks beside each genome.
We compare two human references at _TNNT3_, cattle with sheep across three
chromosome fusions, mouse strains at _Nnt_, and one person's two haplotypes at
the 17q21.31 inversion. We:

- turn on a liftOver track and launch a linear synteny view from one of its
  chain blocks
- color the ribbons by strand and draw them as curves
- open whole chromosomes in each panel of a synteny view
- turn on a multi-way liftOver track and choose which genomes become its lanes
- reorder the lanes to put two haplotypes next to each other

## Turn on a liftOver track

We'll start on hg38, where the track selector lists one liftOver track per
genome UCSC aligned hg38 to:

- open [hg38 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/hg38/)
- in the track selector, under **Pairwise alignments** → **liftOver**, turn on
  **hg38 to Human (hs1) liftOver**, the chain to the T2T human reference
- type `chr11:1,881,000-1,955,000` into the location box, a window holding
  _TNNT3_ and its neighbors

The liftOver track has one feature per chain block.

## Launch a synteny view

Each chain block can open the pair of genomes it aligns:

- right-click the chain block under _TNNT3_ and choose **Launch → Linear synteny
  view with hs1** <!-- menu-path-ok -->
- in the dialog, keep **Use CIGAR to map the current visible region to the
  target** ticked, which opens the hs1 panel on the interval matching the
  window. Unticked, both panels frame the whole block, here all of chromosome 11
- click **Replace current view**
- in the hs1 panel, which opens empty, click **Open track selector** and turn on
  **NCBI RefSeq - RefSeq All**

<Video src="/media/synteny/liftover_launch.mp4" caption="Launching from a chain block on the hg38 to hs1 liftOver track at TNNT3: the right-click menu, the framing dialog, and Replace current view." />

[The linear synteny view guide](/docs/user_guides/linear_synteny_view#from-a-locus-you-are-already-looking-at)
covers the other ways to launch one.

## Color the ribbons by strand and curve them

The view opens with every ribbon in one color. Set their color and shape from
two buttons in the view's header:

- under the palette button, pick **Strand**, which draws forward alignments red
  and reverse ones blue
- under the sliders button, turn on **Curved lines**, which makes crossing
  ribbons easier to follow

<Figure src="/img/genomes_synteny/ribbon_settings.png" links="Straight=genomes_synteny/ribbons_default,Curved=genomes_synteny/ribbons_curved" caption="hg38 over hs1 at TNNT3, colored by strand, with straight ribbons (top) and Curved lines (bottom). The blue ribbon is a reverse alignment." />

The white gaps are sequence with no alignment, insertions and deletions
included. **CIGAR indels → Colored indels**, in the same sliders menu, colors
the insertions and deletions instead.

## Compare whole chromosomes of cattle and sheep {#cattle-sheep}

A synteny view also takes whole chromosomes in each panel. Sheep chromosomes 1,
2 and 3 each formed when two acrocentric chromosomes fused at their centromeres
(a Robertsonian fusion), and cattle keep the two apart (Ansari et al. 1999):

| Sheep | Cattle         |
| ----- | -------------- |
| chr1  | chr3 and chr1  |
| chr2  | chr8 and chr2  |
| chr3  | chr11 and chr5 |

The pairs are from Johnston et al. (2017), Table 1 note a, listed here in the
order they lie along the sheep chromosome. To open them:

- open
  [bosTau9 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/bosTau9/)
  and, under **Pairwise alignments** → **liftOver**, turn on **bosTau9 to sheep
  (OAR_USU_Benz2616 2023) (GCF_016772045.2) liftOver**
- type `chr1` into the location box, right-click a chain block and launch a
  synteny view as before
- type `chr3 chr1 chr8 chr2 chr11 chr5` into the cattle panel's location box and
  `chr1 chr2 chr3` into the sheep panel's
- in the view's ⋮ menu, pick **Rows → Reverse row order** to put sheep on top
- pick **Strand** and **Curved lines** again, and in the sliders menu set **Min
  length** to about 100 kb, which leaves out the short chains repeats make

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

## Stack many genomes under hg38 in one track {#many-genomes-at-once}

A pairwise track compares hg38 with one genome. A multi-way track draws many at
once, with hg38 on top and a lane per genome below. The multi-way tracks are on
[staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org) until JBrowse
5 ships, so the rest of the page uses that site.

At _TNNT3_ hs1 has a segment inverted against hg38. Other genomes show whether
they share it:

- open
  [hg38 on staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org/ucsc/hg38/)
  and, under **Pairwise alignments**, turn on **hg38 vs 242 genomes (liftOver,
  multi-way)**
- type `chr11:1,822,626-2,024,102` into the location box
- in the track menu, pick **Lanes → Choose lanes...** and click **Untick shown**
  to clear the lanes it starts with
- tick chimp (panTro6), orangutan (ponAbe3), rhesus (rheMac10), gray mouse lemur
  (mat1), Chinese tree shrew, naked mole-rat, elephant and platypus (Pmale09),
  typing in the filter box to find each one
- click **Draw these lanes**, then drag the lanes by their labels into the order
  you want

The ribbons are colored by strand from the start. Every chain here aligns to
hg38, so a ribbon is red where its lane runs the same way as hg38 and blue where
it is inverted, whichever lane is drawn above it.

<Figure src="/img/genomes_synteny/star_lanes.png" caption="hg38 at TNNT3 over genomes from chimp to platypus. The chimp, orangutan and rhesus lanes have a blue ribbon left of TNNT3, as hs1 does. The platypus lane shows a stretch of chr13 with other genes, where only short pieces align." />

The hosted track also draws GC content in each lane, which the figures here
leave out.
[The multi-way synteny display guide](/docs/user_guides/multiway_synteny_display)
covers the lane labels, chips and menus.

## Choose lanes to compare mouse strains

Choosing lanes also compares strains within one species. mm39 is C57BL/6J, the
strain that lost _Nnt_ exons 7 to 11 (Freeman et al. 2006), and its multi-way
track includes other laboratory and wild-derived strains:

- open
  [mm39 on staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org/ucsc/mm39/)
  and turn on **mm39 vs 76 genomes (liftOver, multi-way)** under **Pairwise
  alignments**
- type `chr13:119,460,000-119,560,000` into the location box, the window around
  _Nnt_
- in **Lanes → Choose lanes...**, click **Untick shown**, type `mouse` into the
  filter box and click **Tick shown**
- untick mm9 and mm10, which are older C57BL/6J references, and the extra
  assemblies of 129S1, NOD and the Southeastern Asian mouse, then click **Draw
  these lanes**
- turn off **Show → Show gene labels**, since the RefSeq track above names the
  gene

<Figure src="/img/genomes_synteny/mouse_strains_nnt.png" caption="mm39 at Nnt over the Mus assemblies, the C57BL/6J T2T assembly first. Every lane but the T2T one opens a white wedge inside Nnt, where its strain holds the exons mm39 lacks." />

## Put one person's two haplotypes side by side

Lane order can put two sequences next to each other. hg38's multi-way track
holds both haplotypes of H9, a human embryonic stem cell line with a T2T
assembly. At 17q21.31 the H2 haplotype carries an inversion of the region around
_MAPT_ (Stefansson et al. 2005), and H9 has one inverted copy and one that is
not. Back on hg38, with its multi-way track on:

- type `chr17:45,300,000-46,800,000` into the location box
- in **Lanes → Choose lanes...**, untick the lanes from before, tick H9 hap1, H9
  hap2, the HG002 and NA24631 maternal assemblies and hs1, and click **Draw
  these lanes**
- drag the lane labels so that H9 hap2 is at the top, beside hg38, and H9 hap1
  is under it
- turn off **Show → Show gene labels** again

<Figure src="/img/genomes_synteny/human_17q21_haplotypes.png" caption="hg38 from ARHGAP27 to WNT3 over five human haplotypes, ribbons colored by strand. The H9 hap2 ribbons turn blue across the inversion. The H9 hap1, HG002 and NA24631 lanes skip a duplicated stretch near LRRC37A." />

## Start from a gene or from your own alignment

The same views open from two other starting points:

- **A gene symbol:** the site's
  [ortholog search](https://genomes.jbrowse.org/orthologs) lists its NCBI
  orthologs among the hosted genomes, with a synteny view per row where an
  alignment exists.
- **A chain or PAF of your own:** add it as a synteny track, then launch from
  its blocks as above. [](/docs/tutorials/hg38_vertebrates_synteny) shows how to
  index one and build a multi-way track.

## See also

- [](/docs/tutorials/genomes_basics)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/tutorials/agent_synteny)
- [](/docs/user_guides/linear_synteny_view)

## Citations

- Ansari et al. (1999).
  [Standard G-, Q-, and R-banded ideograms of the domestic sheep (Ovis aries): homology with cattle (Bos taurus)](https://doi.org/10.1159/000015380)
- Freeman et al. (2006).
  [Deletion of nicotinamide nucleotide transhydrogenase: a new quantitive trait locus accounting for glucose intolerance in C57BL/6J mice](https://doi.org/10.2337/db06-0358)
- Johnston et al. (2017).
  [A High-Density Linkage Map Reveals Sexual Dimorphism in Recombination Landscapes in Red Deer (Cervus elaphus)](https://doi.org/10.1534/g3.117.044198)
- Stefansson et al. (2005).
  [A common inversion under selection in Europeans](https://doi.org/10.1038/ng1508)
