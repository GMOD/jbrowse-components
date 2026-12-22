---
title: Synteny from a Cactus alignment (T2T apes)
sidebar_label: Synteny (Cactus lanes, apes)
description:
  Stack T2T ape genomes under a human locus in tree order, each joined to its
  neighbour by the Cactus chain between the two
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

We stack ape genomes under a human locus in the order of their family tree and
compare each genome with the one above it, so a change of orientation shows up
between the two lineages that differ. A stack built from chains against human
alone joins every lane to human; comparing neighbours needs a chain between each
pair of apes. The Cactus alignment of the telomere-to-telomere ape genomes has
one, since its authors publish a chain for every pair of genomes in it. We:

- convert the chains between neighbouring genomes to PAF with PanSN names, and
  index them as one PIF file
- load the file as one multi-way synteny track over the apes, each lane drawing
  the RefSeq genes of that ape's hub on
  [genomes.jbrowse.org](https://genomes.jbrowse.org)
- open the track in a linear genome view across the _MAPT_ inversion on
  17q21.31, with the ribbons colored by strand

## Prerequisites

- [chain2paf](https://github.com/AndreaGuarracino/chain2paf)
- The [JBrowse CLI](/docs/cli), for `jbrowse make-pif`
- htslib (`bgzip`, `tabix`), which `jbrowse make-pif` calls
- `python3`, for the build script
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,jbrowse-cli,chain2paf,node -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib chain2paf nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,jbrowse-cli,chain2paf,node -->

## The data

The Cactus alignment of hg38 and the T2T ape assemblies (Yoo et al. 2025), built
with Progressive Cactus (Armstrong et al. 2020).

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) fetches them to
rebuild those results, and the chain steps below take your own chains.

| What it is                                                                                          | File                                                                              |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Chains between every pair of genomes in the alignment, one `<genome>_vs_<genome>.chain.gz` per pair | [chains/](https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/8-t2t-apes-2023v2/chains/) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                         | File                                                                 |
| -------------------------------------------------- | -------------------------------------------------------------------- |
| The pairs the track uses, as one indexed alignment | [apes.pif.gz](https://jbrowse.org/demos/t2t_apes_cactus/apes.pif.gz) |

</details>

## Convert the neighbours' chains into one PIF

For each lane, the display reads two chains from the file. It places the lane
under the human window by the chain between hg38 and that ape, and draws the
ribbons between that ape and the one above it from the chain between those two.
The pairs cover every ape in the stack:

- hg38 against each ape
- chimpanzee against bonobo, bonobo against gorilla, gorilla against the
  Sumatran orangutan, the Sumatran against the Bornean orangutan, and the
  Bornean orangutan against the siamang

The steps below start from pairwise chains. A Cactus alignment of your own is a
HAL file, from which Cactus's `cactus-hal2chains` writes the same chains
([Cactus documentation](https://github.com/ComparativeGenomicsToolkit/cactus)).
`chain2paf` reads a chain uncompressed:

<!-- from: scripts/build_t2t_apes_cactus_multiway.sh -->

```bash
gzip -dc genomeA_vs_genomeB.chain.gz > pair.chain
```

`chain2paf` writes the chain's query (`genomeB`) as each PAF row's first
sequence and its target (`genomeA`) as the second. JBrowse reads a PanSN prefix
on each name (`genome#haplotype#contig`) as the genome the sequence belongs to,
so every pair can go into one file:

<!-- from: scripts/build_t2t_apes_cactus_multiway.sh -->

```bash
# the prefix is the assembly name JBrowse knows each genome by
chain2paf -i pair.chain \
  | awk -F'\t' -v q=genomeB -v t=genomeA 'BEGIN { OFS = "\t" } { $1 = q "#0#" $1; $6 = t "#0#" $6; print }' \
  >> apes.paf
```

`make-pif` sorts and indexes the concatenated pairs, writing each row twice so a
query from either genome is one tabix lookup:

<!-- from: scripts/build_t2t_apes_cactus_multiway.sh -->

```bash
jbrowse make-pif apes.paf --out apes.pif.gz
```

`make-pif` warns about the genome pairs not in the file, such as chimpanzee
against the siamang; no two neighbouring lanes use them.

## Load the chains as one multi-way synteny track

A `PIFAdapter` reads the file and finds each genome by its PanSN prefix.
`rows.sort` stacks the lanes in tree order, so each lane's neighbour above it is
the genome its ribbons were aligned to. The assemblies and gene tracks come from
each genome's hub unchanged, as in the hosted config.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "t2t_apes_cactus",
  "name": "T2T apes (Cactus alignment)",
  "assemblyNames": [
    "hg38",
    "GCF_028858775.2",
    "GCF_029289425.2",
    "GCF_029281585.2",
    "GCF_028885655.2",
    "GCF_028885625.2",
    "GCF_028878055.3"
  ],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "https://jbrowse.org/demos/t2t_apes_cactus/apes.pif.gz",
    "assemblyNames": [
      "hg38",
      "GCF_028858775.2",
      "GCF_029289425.2",
      "GCF_029281585.2",
      "GCF_028885655.2",
      "GCF_028885625.2",
      "GCF_028878055.3"
    ]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "displayId": "t2t_apes_cactus-MultiWaySyntenyDisplay",
      "rows": {
        "sort": [
          "GCF_028858775.2",
          "GCF_029289425.2",
          "GCF_029281585.2",
          "GCF_028885655.2",
          "GCF_028885625.2",
          "GCF_028878055.3"
        ]
      }
    }
  ]
}
```

## Open the track at MAPT and color the ribbons by strand

The _MAPT_ region on 17q21.31 has flipped orientation more than once during
great ape evolution ([Zody et al. 2008](https://doi.org/10.1038/ng.193)). We'll
open the track on hg38 across it. The track draws a lane per ape under human,
each in the coordinates of that ape's assembly, and each lane header names the
chromosome and the span the lane shows, with `drawn opposite to` human where
JBrowse flips the lane so most of its ribbons run straight. The ribbons are
colored by strand (**Color by → Strand**, under **Ribbons** in the track menu),
blue where a lane runs against the one above it. Strand is read from the
assemblies, so flipping a lane does not change its colors. This window lies
inside a larger inversion, about 41 Mb of chr17 that chimpanzee and bonobo carry
reversed against human, which makes human's ribbons to chimpanzee blue on both
sides of _MAPT_ and red over it. A wide block colored unlike its flanks is
inverted against them, and the thin crossing ribbons join duplicated copies:

```json session config=https://jbrowse.org/demos/t2t_apes_cactus/config.json
{
  "defaultSession": {
    "name": "MAPT across the apes",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hg38",
        "loc": "chr17:44,300,000-47,800,000",
        "tracks": [
          "hg38-ncbiRefSeq",
          {
            "trackId": "t2t_apes_cactus",
            "type": "MultiWaySyntenyDisplay",
            "height": 600
          }
        ]
      }
    ]
  }
}
```

<Figure caption="MAPT on hg38 over the T2T ape lanes, ribbons colored by strand. MAPT crosses in the color opposite to its flanks in two bands: red between blue from human to chimpanzee, and blue between red from Bornean orangutan to siamang. The lanes from chimpanzee to Bornean orangutan have it inverted against human, and siamang has it in the human orientation." src="/img/multiway_synteny/t2t_apes_cactus_mapt.png" />

## Reproduce it end to end

The script works in four steps:

- Fetch each genome's hub config from genomes.jbrowse.org, which gives its lane
  the assembly and the NCBI RefSeq gene track.
- Download the chains: hg38 against each ape, and each ape against the next one
  down the tree.
- Convert each chain to PAF with PanSN names and index them all as one file.
- Write the config, with the lanes stacked in tree order.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_t2t_apes_cactus_multiway.sh
bash build_t2t_apes_cactus_multiway.sh   # writes ./t2t_apes_cactus_build/config.json
```

## See also

- [](/docs/tutorials/hg38_vertebrates_synteny)
- [](/docs/tutorials/primate_orthologs_synteny)
- [](/docs/tutorials/pangenome_cactus)
- [](/docs/tutorials/allvsall_synteny)

## External links

- Cactus T2T ape alignments: https://cglgenomics.ucsc.edu/february-2024-t2t-apes
- The T2T primates project: https://github.com/marbl/Primates
- chain2paf: https://github.com/AndreaGuarracino/chain2paf

## Citations

- Armstrong et al. (2020).
  [Progressive Cactus is a multiple-genome aligner for the thousand-genome era](https://doi.org/10.1038/s41586-020-2871-y)
- Yoo et al. (2025).
  [Complete sequencing of ape genomes](https://doi.org/10.1038/s41586-025-08816-3)
- Zody et al. (2008).
  [Evolutionary toggling of the MAPT 17q21.31 inversion region](https://doi.org/10.1038/ng.193)
