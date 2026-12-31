---
title: Synteny from UCSC or Cactus chains (human and other vertebrates)
sidebar_label: Synteny (chains, vertebrates)
description:
  Load one liftOver chain, stack many genomes under human from UCSC's chains,
  and compare neighbouring ape genomes from a Cactus alignment
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

Human chromosome 2 formed when two ancestral chromosomes fused end to end, and
the other great apes still have them as two
([IJdo et al. 1991](https://doi.org/10.1073/pnas.88.20.9051)). We look at the
fusion site through published whole-genome alignments.

UCSC has a chain file, which lists the stretches two genomes share, for human
against more than 200 other genomes. A chain of your own, from UCSC's tools or a
Cactus alignment, loads the same way.

<Figure caption="The chromosome 2 fusion site on hg38, with a lane for each ape chromosome that aligns there. Chromosome 2A lies left of the fusion site and 2B right of it." src="/img/multiway_synteny/hg38_vertebrates_chr2_copies.png" />

## Prerequisites

- [chain2paf](https://github.com/AndreaGuarracino/chain2paf) and the
  [JBrowse CLI](/docs/cli), to index a chain of your own
- htslib (`bgzip`, `tabix`), which `jbrowse make-pif` calls
- `samtools`, to index a genome of your own, and `python3`, for the
  [build scripts](#reproduce-it-end-to-end)
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,samtools,jbrowse-cli,chain2paf,node,python -->

```bash
# Debian/Ubuntu
sudo apt install tabix samtools nodejs python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib samtools chain2paf nodejs \
  python
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,samtools,jbrowse-cli,chain2paf,node,python -->

## The data

We use UCSC's liftOver chains from hg38 (Kent et al. 2003), and chains from the
Progressive Cactus alignment (Armstrong et al. 2020) of the telomere-to-telomere
ape genomes (Yoo et al. 2025).

You don't need to download these files, because the track configs read copies we
have indexed.

| What it is                                                                                          | File                                                                              |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| UCSC's liftOver folder for hg38, one `hg38To<Genome>.over.chain.gz` per genome                      | [liftOver/](https://hgdownload.soe.ucsc.edu/goldenPath/hg38/liftOver/)            |
| Chains between every pair of genomes in the ape alignment, one `<genome>_vs_<genome>.chain.gz` each | [chains/](https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/8-t2t-apes-2023v2/chains/) |

<details>
<summary>The liftOver chains as indexed alignments (no download needed)</summary>

| What it is                                                             | File                                                                                            |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Chimpanzee, [panTro6](https://genomes.jbrowse.org/ucsc/panTro6/)       | [hg38ToPanTro6.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPanTro6.over.pif.gz)   |
| Gorilla, [gorGor6](https://genomes.jbrowse.org/ucsc/gorGor6/)          | [hg38ToGorGor6.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToGorGor6.over.pif.gz)   |
| Orangutan, [ponAbe3](https://genomes.jbrowse.org/ucsc/ponAbe3/)        | [hg38ToPonAbe3.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPonAbe3.over.pif.gz)   |
| Rhesus macaque, [rheMac10](https://genomes.jbrowse.org/ucsc/rheMac10/) | [hg38ToRheMac10.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToRheMac10.over.pif.gz) |
| Marmoset, [calJac4](https://genomes.jbrowse.org/ucsc/calJac4/)         | [hg38ToCalJac4.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToCalJac4.over.pif.gz)   |
| Mouse, [mm39](https://genomes.jbrowse.org/ucsc/mm39/)                  | [hg38ToMm39.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToMm39.over.pif.gz)         |
| Dog, [canFam6](https://genomes.jbrowse.org/ucsc/canFam6/)              | [hg38ToCanFam6.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToCanFam6.over.pif.gz)   |
| Cow, [bosTau9](https://genomes.jbrowse.org/ucsc/bosTau9/)              | [hg38ToBosTau9.over.pif.gz](https://jbrowse.org/ucsc/hg38/liftOver/hg38ToBosTau9.over.pif.gz)   |

</details>

<details>
<summary>The ape chains as one indexed alignment (no download needed)</summary>

| What it is                                                 | File                                                                 |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| Human against each ape, and each ape against its neighbour | [apes.pif.gz](https://jbrowse.org/demos/t2t_apes_cactus/apes.pif.gz) |

</details>

## Load one chain

:::note If you are loading your own data

Index your chain ([Index a chain of your own](#index-a-chain-of-your-own)), load
each genome from its FASTA, and put your genomes' names in the configs
([how](#composing-the-chains-into-one-track)).

If you are following along with our genomes, names such as `panTro6` and
`GCF_028858775.2` are hubs: ready-made assemblies with gene tracks, which
[genomes.jbrowse.org](https://genomes.jbrowse.org) has for many published
genomes.

:::

JBrowse opens a chain file without converting it. A UCSC file name gives the
target genome first and the query second. `assemblyNames` lists the query first:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "hg38_panTro6_chain",
  "name": "hg38 to panTro6 (liftOver chain)",
  "assemblyNames": ["panTro6", "hg38"],
  "adapter": {
    "type": "ChainAdapter",
    "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg38/liftOver/hg38ToPanTro6.over.chain.gz",
    "queryAssembly": "panTro6",
    "targetAssembly": "hg38"
  }
}
```

The track opens in a
[linear synteny view](/docs/user_guides/linear_synteny_view) or a
[dotplot](/docs/user_guides/dotplot_view). JBrowse reads the whole chain before
it draws, so index a large one, or one you will stack.

## Index a chain of your own

`make-pif` indexes an alignment by position in both genomes, so JBrowse fetches
only the region on screen. It reads PAF, which `chain2paf` writes from an
uncompressed chain:

```bash
gzip -dc genomeA.genomeB.over.chain.gz > genomeA_genomeB.chain
chain2paf -i genomeA_genomeB.chain > genomeA_genomeB.paf
# --csi writes the .csi index that "csi": true in the track below reads
jbrowse make-pif genomeA_genomeB.paf --csi
```

A Cactus alignment of your own is a HAL file. Cactus's `cactus-hal2chains`
writes one chain from the query genome to each other genome in it
([Cactus documentation](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/progressive.md#chains-export)):

```bash
# ./js is a scratch folder for Cactus's job files
cactus-hal2chains ./js alignment.hal chains-dir --queryGenomes genomeA
```

## Stack many genomes under one reference {#composing-the-chains-into-one-track}

One `SyntenyTrack` holds an indexed chain per genome, in a
`MultiPairwiseSyntenyAdapter`. This config has three of the eight genomes in the
[hosted config](https://jbrowse.org/demos/hg38_vertebrates/config.json):

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "hg38_liftover_multiway",
  "name": "hg38 vs the great apes (liftOver chains)",
  "assemblyNames": ["hg38", "panTro6", "gorGor6", "ponAbe3"],
  "adapter": {
    "type": "MultiPairwiseSyntenyAdapter",
    "subadapters": [
      {
        "type": "PIFAdapter",
        "uri": "https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPanTro6.over.pif.gz",
        "csi": true,
        "assemblyNames": ["panTro6", "hg38"]
      },
      {
        "type": "PIFAdapter",
        "uri": "https://jbrowse.org/ucsc/hg38/liftOver/hg38ToGorGor6.over.pif.gz",
        "csi": true,
        "assemblyNames": ["gorGor6", "hg38"]
      },
      {
        "type": "PIFAdapter",
        "uri": "https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPonAbe3.over.pif.gz",
        "csi": true,
        "assemblyNames": ["ponAbe3", "hg38"]
      }
    ]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "height": 600
    }
  ]
}
```

To add a genome of your own:

- Add its name to the track's `assemblyNames`.
- Add an entry to `subadapters` with your `.pif.gz` as the `uri` and
  `"csi": true`, for the index that `--csi` wrote. `assemblyNames` there is the
  query, then the target: `["genomeB", "genomeA"]` for a chain named as UCSC
  names them, `["genomeA", "genomeB"]` for the `cactus-hal2chains` command
  above.
- Load its FASTA, compressed with `bgzip` and indexed with `samtools faidx`:

```json addassembly
{
  "name": "genomeB",
  "uri": "genomeB.fa.gz"
}
```

## Open the stack at the chromosome 2 fusion

We open the track on hg38 across the fusion site. JBrowse draws a lane per
genome under the human axis, fitted to the stretch that aligns to the window.

- `rows.field` splits each ape into a lane per chromosome, since a lane shows
  one chromosome
- `rows.kept` picks the three apes

```json session config=https://jbrowse.org/demos/hg38_vertebrates/config.json
{
  "defaultSession": {
    "name": "Chromosome 2 fusion across the apes",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hg38",
        "loc": "chr2:112,100,000-115,100,000",
        "tracks": [
          "hg38-ncbiRefSeq",
          {
            "trackId": "hg38_liftover_multiway",
            "type": "MultiWaySyntenyDisplay",
            "rows": {
              "field": "refName",
              "kept": ["panTro6", "gorGor6", "ponAbe3"],
              "sort": ["panTro6", "gorGor6", "ponAbe3"]
            },
            "height": 700
          }
        ]
      }
    ]
  }
}
```

In the track menu, **Lanes → One lane per copy** makes the same split and
**Lanes → Choose lanes...** picks the genomes.

<Tour name="hg38_vertebrates/chr2_fusion_copies" caption="Split the apes into their chromosomes yourself, with each menu pointed out in JBrowse." />

Every ribbon joins a lane to hg38, red where the ape chromosome runs the same
way and blue where it runs the other way. JBrowse draws a reversed lane flipped,
so its ribbons stay straight
([reading a lane header](/docs/user_guides/multiway_synteny_display#reading-a-lane-header)).

## Stack each genome against its neighbour

Chains against human alone cannot show where two apes differ from each other. A
Cactus alignment holds every pair, so each lane can be compared with the lane
above it. We put human against each ape, and each ape against the next one down
the family tree, into one file.

JBrowse tells the genomes apart by a PanSN prefix on each sequence name
(`genome#haplotype#contig`), which we add as we convert each chain. `chain2paf`
writes the query (`genomeB`) first and the target (`genomeA`) second:

<!-- from: scripts/build_t2t_apes_cactus_multiway.sh -->

```bash
gzip -dc genomeA_vs_genomeB.chain.gz > pair.chain
# the prefix is the assembly name JBrowse knows each genome by
chain2paf -i pair.chain \
  | awk -F'\t' -v q=genomeB -v t=genomeA 'BEGIN { OFS = "\t" } { $1 = q "#0#" $1; $6 = t "#0#" $6; print }' \
  >> apes.paf
```

One index covers every pair. `make-pif` warns about the pairs the file lacks,
which no two neighbouring lanes use:

<!-- from: scripts/build_t2t_apes_cactus_multiway.sh -->

```bash
jbrowse make-pif apes.paf --out apes.pif.gz
```

A `PIFAdapter` finds each genome by its prefix, and `rows.sort` stacks the lanes
in tree order:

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

We open the track at _MAPT_ on 17q21.31, a region that has flipped more than
once during great ape evolution
([Zody et al. 2008](https://doi.org/10.1038/ng.193)):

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

<Figure caption="MAPT on hg38 over the T2T ape lanes, each compared with the lane above. The block over MAPT changes color against its flanks at chimpanzee and again at siamang." src="/img/multiway_synteny/t2t_apes_cactus_mapt.png" />

- **Blue ribbon:** the lane runs against the lane above it. Flipping a lane does
  not change its colors.
- **Wide block colored unlike its flanks:** an inversion against them.
- **Thin crossing ribbons:** duplicated copies.

This window lies inside a larger inversion, about 41 Mb of chr17 that chimpanzee
and bonobo have reversed against human. So human's ribbons to chimpanzee are
blue on both sides of _MAPT_ and red over it.

Compared with human, the lanes from chimpanzee to Bornean orangutan have _MAPT_
inverted within its flanks, and siamang has it the human way round.

## Reproduce it end to end

The first script writes the config for the stack under hg38:

- drop any genome without a hub config and an indexed chain on jbrowse.org
- write the assemblies, their gene tracks, and one track with a chain per genome

`GENOMES`, a space-separated list of UCSC genome names, selects a different set:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_hg38_liftover_multiway.sh
bash build_hg38_liftover_multiway.sh   # writes ./hg38_vertebrates_build/config.json
GENOMES="panTro6 mm39" bash build_hg38_liftover_multiway.sh my_stack/config.json
```

The second script builds the ape stack:

- download the chains for human against each ape and each ape against the next
- convert them to PAF with PanSN names, and index them as one file
- write the config, with the lanes stacked in tree order

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_t2t_apes_cactus_multiway.sh
bash build_t2t_apes_cactus_multiway.sh   # writes ./t2t_apes_cactus_build/config.json
```

## See also

- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/tutorials/genomes_synteny)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/pangenome_cactus)

## External links

- UCSC Genome Browser downloads: https://hgdownload.soe.ucsc.edu/downloads.html
- Cactus T2T ape alignments: https://cglgenomics.ucsc.edu/february-2024-t2t-apes
- The T2T primates project: https://github.com/marbl/Primates

## Citations

- Armstrong et al. (2020).
  [Progressive Cactus is a multiple-genome aligner for the thousand-genome era](https://doi.org/10.1038/s41586-020-2871-y)
- IJdo et al. (1991).
  [Origin of human chromosome 2: an ancestral telomere-telomere fusion](https://doi.org/10.1073/pnas.88.20.9051)
- Kent et al. (2003).
  [Evolution's cauldron: duplication, deletion, and rearrangement in the mouse and human genomes](https://doi.org/10.1073/pnas.1932072100)
- Yoo et al. (2025).
  [Complete sequencing of ape genomes](https://doi.org/10.1038/s41586-025-08816-3)
- Zody et al. (2008).
  [Evolutionary toggling of the MAPT 17q21.31 inversion region](https://doi.org/10.1038/ng.193)
