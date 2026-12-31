---
title: Synteny between published genomes (genomes.jbrowse.org)
sidebar_label: genomes.jbrowse.org (synteny)
description:
  Compare published genomes through the alignments UCSC hosts, from one gene up
  to whole chromosomes, then stack many genomes under one reference
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
---

UCSC publishes alignments between the genomes it hosts, and
[genomes.jbrowse.org](https://genomes.jbrowse.org) serves them as tracks, so you
can compare two species without running an aligner. We compare one gene in two
human assemblies, then whole chromosomes of cattle and sheep, then many genomes
at once.

If you are loading your own data, start from
[which tutorial fits your file](/docs/config_guides/synteny_track#tutorial-by-file)
instead.

<Figure src="/img/genomes_synteny/cattle_sheep_fusions.png" caption="Sheep chr1, chr2 and chr3 over cattle, colored by strand. Each sheep chromosome lines up with two cattle chromosomes." />

## Turn on a liftOver track

hg38 has one liftOver track per genome UCSC aligned it to:

1. Open [hg38 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/hg38/).
2. In the track selector, under **Pairwise alignments** → **liftOver**, turn on
   **hg38 to Human (hs1) liftOver**, the chain to the T2T human reference.
3. Type `chr11:1,881,000-1,955,000`, the window around _TNNT3_, into the
   location box.

Each feature in the liftOver track is one chain block, a stretch of hg38 aligned
to a stretch of hs1.

## Launch a synteny view

A chain block can open the two genomes it aligns:

1. Right-click the chain block under _TNNT3_ and choose **Launch → Linear
   synteny view with hs1**. <!-- menu-path-ok -->
2. In the dialog, keep **Use CIGAR to map the current visible region to the
   target** ticked. Unticked, both rows open on the whole block, here all of
   chromosome 11.
3. Click **Replace current view**.
4. In the hs1 row, which opens empty, click **Open track selector** and turn on
   **NCBI RefSeq - RefSeq All**, first clearing any text left in the filter box.

<Video src="/media/synteny/liftover_launch.mp4" caption="Launching from a chain block on the hg38 to hs1 liftOver track at TNNT3: the right-click menu, the framing dialog, and Replace current view." />

[The linear synteny view guide](/docs/user_guides/linear_synteny_view#from-a-locus-you-are-already-looking-at)
covers the other ways to launch one.

## Color the ribbons by strand and curve them

Set the ribbon color and shape from two buttons in the view's header:

- under the palette button, pick **Strand** to draw forward alignments red and
  reverse ones blue
- under the sliders button, turn on **Curved lines** to make crossing ribbons
  easier to follow

<Figure src="/img/genomes_synteny/ribbon_settings.png" links="Straight=genomes_synteny/ribbons_default,Curved=genomes_synteny/ribbons_curved" caption="hg38 over hs1 at TNNT3, colored by strand, with straight ribbons (top) and Curved lines (bottom). The blue ribbon is a reverse alignment." />

White gaps are sequence with no alignment, including insertions and deletions.
The [linear synteny view guide](/docs/user_guides/linear_synteny_view) shows how
to color them.

## Compare whole chromosomes of cattle and sheep {#cattle-sheep}

A synteny view can also hold whole chromosomes. Sheep chromosomes 1, 2 and 3
each formed when two chromosomes fused at their centromeres (a Robertsonian
fusion). Cattle keep the two apart (Ansari et al. 1999):

| Sheep | Cattle         |
| ----- | -------------- |
| chr1  | chr3 and chr1  |
| chr2  | chr8 and chr2  |
| chr3  | chr11 and chr5 |

The pairs are from Johnston et al. (2017), Table 1 note a, in their order along
the sheep chromosome. To open them:

1. Open
   [bosTau9 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/bosTau9/)
   and, under **Pairwise alignments** → **liftOver**, turn on **bosTau9 to sheep
   (OAR_USU_Benz2616 2023) (GCF_016772045.2) liftOver**.
2. Type `chr1` into the location box, right-click the long chain block at the
   top of the track and launch a synteny view as before.
3. Type `chr3 chr1 chr8 chr2 chr11 chr5` into the cattle row's location box and
   `chr1 chr2 chr3` into the sheep row's.
4. In the view's ⋮ menu, pick **Rows → Reverse row order** to put sheep on top.
5. Pick **Strand** and **Curved lines** again.
6. In the sliders menu, set **Filter → Min length** to about 100 kb to hide the
   short chains that repeats make.

This session opens the same view, the figure at the top of the page:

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

Each sheep chromosome is two cattle chromosomes joined at the fusion point, the
first reversed (blue) and the second forward (red).

## Stack many genomes under hg38 in one track {#many-genomes-at-once}

A multi-way track draws hg38 on top and a lane per genome below. These tracks
are on [staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org) until
JBrowse 5 ships.

hs1 has a segment beside _TNNT3_ that is inverted against hg38. To see which
other genomes share it:

1. Open
   [hg38 on staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org/ucsc/hg38/)
   and, under **Pairwise alignments**, turn on **hg38 vs 243 genomes (liftOver,
   multi-way)**.
2. Type `chr11:1,822,626-2,024,102` into the location box.
3. In the track menu, pick **Lanes → Choose lanes...** and click **Untick
   shown** to clear the lanes it starts with.
4. Use the filter box to find and tick chimp (panTro6), orangutan (ponAbe3),
   rhesus (rheMac10), gray mouse lemur (mat1), Chinese tree shrew, naked
   mole-rat, elephant and platypus (Pmale09).
5. Click **Draw these lanes**, then drag the lanes by their labels into the
   order you want.

Every chain here aligns to hg38. A ribbon is red where its lane runs the same
way as hg38 and blue where it is inverted, whichever lane is drawn above it.
Chimp, orangutan and rhesus have the segment the same way round as hs1, so hg38
is the one that differs.

<Figure src="/img/genomes_synteny/star_lanes.png" caption="hg38 at TNNT3 over genomes from chimp to platypus. The blue ribbon that starts left of TNNT3 is the segment inverted against hg38." />

The hosted track also draws GC content in each lane, which these figures leave
out.
[The multi-way synteny display guide](/docs/user_guides/multiway_synteny_display)
covers the lane labels, chips and menus.

## Choose lanes to compare mouse strains

mm39 is C57BL/6J, the strain that lost _Nnt_ exons 7 to 11 (Freeman et al.
2006). Its multi-way track includes other laboratory and wild-derived strains:

1. Open
   [mm39 on staging.genomes.jbrowse.org](https://staging.genomes.jbrowse.org/ucsc/mm39/)
   and turn on **mm39 vs 76 genomes (liftOver, multi-way)** under **Pairwise
   alignments**.
2. Type `chr13:119,460,000-119,560,000`, the window around _Nnt_, into the
   location box.
3. In **Lanes → Choose lanes...**, click **Untick shown**, type `mouse` into the
   filter box and click **Tick shown**.
4. Untick mm9 and mm10 (older C57BL/6J references), the 2016 assemblies of 129S1
   and NOD, and the 2016 and T2T assemblies of the Southeastern Asian mouse.
5. Click **Draw these lanes**, then drag the **C57BL_6J T2T** lane to the top.
6. Turn off **Show → Show gene labels**, since the RefSeq track names the gene.

<Figure src="/img/genomes_synteny/mouse_strains_nnt.png" caption="mm39 at Nnt over the Mus assemblies, the C57BL/6J T2T assembly first. Every lane but the T2T one opens a white wedge inside Nnt, where its strain holds the exons mm39 lacks." />

## Start from a gene or from your own alignment

There are three other ways to start:

- **A gene in several genomes:** the site's
  [synteny page](https://genomes.jbrowse.org/synteny/?assembly=hg38&assembly2=mm39&also=canFam4,monDom5&gene=PAX6)
  draws the genomes you pick as lanes under the first. This link fills in mouse,
  dog and opossum under human at _PAX6_; click **Open multi-way view** to see
  them. **Add a genome** adds another, up to ten in all.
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
