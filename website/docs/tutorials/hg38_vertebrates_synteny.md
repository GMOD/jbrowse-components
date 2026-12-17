---
title: Synteny from liftOver chains (hg38 and other vertebrates)
sidebar_label: Synteny (liftOver lanes, vertebrates)
description:
  Stack UCSC genomes under a human locus from the liftOver chains UCSC already
  publishes, one indexed alignment per genome composed into one track
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

We look at one human locus across other genomes at once, from alignments that
already exist. UCSC publishes a liftOver chain from hg38 to each genome it
hosts, and jbrowse.org keeps each chain as an indexed alignment file. The same
config works for any set of pairwise chains that share one genome. We look at
the site where two ancestral chromosomes fused into human chromosome 2, and at
the _PMP22_ segmental duplications, where the alignments break into many blocks.
We:

- index a chain as PIF, and compose the chains into one multi-way synteny track,
  with the RefSeq gene models from each genome's UCSC hub in its lane
- open the track in a linear genome view at the chromosome 2 fusion, with the
  lanes in tree order, then split each ape's lane by chromosome
- pin and flip lanes from the lane header menu near _PMP22_

## Prerequisites

- htslib (`tabix`), to read a hosted index without downloading the alignment
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- for a chain of your own,
  [chain2paf](https://github.com/AndreaGuarracino/chain2paf) and the
  [JBrowse CLI](/docs/cli), for `jbrowse make-pif`

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,jbrowse-cli -->

## The data

UCSC's pairwise liftOver chains from hg38 (Kent et al. 2003), each converted to
an indexed PAF and rehosted beside the hub configs
[genomes.jbrowse.org](https://genomes.jbrowse.org) serves, and the UCSC genome
hubs of the genomes stacked, whose assembly entry and NCBI RefSeq gene track are
used verbatim for each lane.

You don't need these files to follow the page: the track config below reads the
hosted indexed copies. To index a chain of your own, convert it with `chain2paf`
and `make-pif`, as _Index each liftOver chain as PIF_ shows.

| What it is                                                                     | File                                                                   |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| UCSC's liftOver folder for hg38, one `hg38To<Genome>.over.chain.gz` per genome | [liftOver/](https://hgdownload.soe.ucsc.edu/goldenPath/hg38/liftOver/) |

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

## Index each liftOver chain as PIF

A liftOver chain maps each stretch of one genome to a position in another,
whether or not a gene lies there, so JBrowse draws each lane from the chain
alone. Each UCSC chain aligns hg38 to one other genome, so every ribbon joins a
lane to hg38, whichever lane sits above it.

Each hosted file is a chain converted to PAF and indexed with
`jbrowse make-pif`. To index a chain of your own, convert it to PAF with
[chain2paf](https://github.com/AndreaGuarracino/chain2paf), which reads an
uncompressed chain, then run `make-pif`:

```bash
gzip -dc genomeA.genomeB.over.chain.gz > genomeA_genomeB.chain
chain2paf -i genomeA_genomeB.chain > genomeA_genomeB.paf
# --csi writes the .csi index that "csi": true in the track below reads
jbrowse make-pif genomeA_genomeB.paf --csi
```

`make-pif` can write a coarser tier beside the per-base one, for
whole-chromosome zooms. Coarse-tier sequence names are upper-case, so `tabix`
lists a file's tiers from its index without downloading the alignment:

<!-- from: scripts/build_hg38_liftover_multiway.sh -->

```bash
# the #pif header, if the file was built recently enough to have one
tabix -H https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPanTro6.over.pif.gz | awk 'NR==1'
```

```text output
#pif	version:i:2	tiers:Z:fine,coarse	coarse:i:10000	cigars:Z:all
```

<!-- from: scripts/build_hg38_liftover_multiway.sh -->

```bash
# how many coarse-tier sequences the index holds; zero means one tier
tabix -l https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPanTro6.over.pif.gz | grep -c '^[TQ]'
```

```text output
922
```

## Compose the chains into one track {#composing-the-chains-into-one-track}

One `SyntenyTrack` names hg38 and every genome stacked under it. Its adapter, a
`MultiPairwiseSyntenyAdapter`, holds one `PIFAdapter` per chain:

- Each child names its two assemblies as `query,target`, with the genome the
  chain lifts to first. The anchor is the one assembly every chain names.
- The config below is cut to a few genomes for the page, and the hosted config
  has all of them. genomes.jbrowse.org serves the same kind of track over every
  hg38 chain, which
  [Stack many genomes under hg38](/docs/tutorials/genomes_synteny#many-genomes-at-once)
  turns on.
- The assemblies and their gene tracks come from the hub configs unchanged, and
  each lane shows the gene track from that genome's hub, so this track is the
  only addition to the hub entries.

A genome of your own loads from its FASTA instead:

```json addassembly
{
  "name": "myGenome",
  "uri": "myGenome.fa.gz"
}
```

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "hg38_liftover_multiway",
  "name": "hg38 vs 8 UCSC genomes (liftOver chains)",
  "assemblyNames": ["hg38", "panTro6", "rheMac10", "mm39"],
  "adapter": {
    "type": "MultiPairwiseSyntenyAdapter",
    "adapters": [
      {
        "type": "PIFAdapter",
        "uri": "https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPanTro6.over.pif.gz",
        "csi": true,
        "assemblyNames": ["panTro6", "hg38"]
      },
      {
        "type": "PIFAdapter",
        "uri": "https://jbrowse.org/ucsc/hg38/liftOver/hg38ToRheMac10.over.pif.gz",
        "csi": true,
        "assemblyNames": ["rheMac10", "hg38"]
      },
      {
        "type": "PIFAdapter",
        "uri": "https://jbrowse.org/ucsc/hg38/liftOver/hg38ToMm39.over.pif.gz",
        "csi": true,
        "assemblyNames": ["mm39", "hg38"]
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

**Level of detail** in the track menu sets which stored tier is read at each
zoom, as on a pairwise synteny track. The menu offers it once every child has a
coarse tier, which the `tabix -l` line above checks on each file.

## Stack the genomes at the chromosome 2 fusion and PMP22

Human chromosome 2 formed when two ancestral chromosomes fused end to end
([IJdo et al. 1991](https://doi.org/10.1073/pnas.88.20.9051)), and the other
great apes keep them apart, as chromosomes 2A and 2B in the chimpanzee, gorilla
and orangutan assemblies. We'll open the track on hg38 across the fusion site.
JBrowse draws a lane per genome under the human axis, each fitted to wherever
its chain places the window, and each lane header names the chromosome and the
span the lane shows, with `[rev]` where that chromosome runs the other way
relative to hg38. In the session, `rows.sort` sets the lane order down the tree
from human, the apes first and the cow last.

```json session config=https://jbrowse.org/demos/hg38_vertebrates/config.json
{
  "defaultSession": {
    "name": "Chromosome 2 fusion across nine vertebrates",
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
            "ribbons": { "encoding": { "color": "strand" } },
            "rows": {
              "sort": [
                "panTro6",
                "gorGor6",
                "ponAbe3",
                "rheMac10",
                "calJac4",
                "mm39",
                "canFam6",
                "bosTau9"
              ]
            },
            "height": 700
          }
        ]
      }
    ]
  }
}
```

The ribbons are colored by strand, the default `ribbons.encoding.color` (**Color
by → Strand**, under **Ribbons** in the track menu). Each ribbon has the strand
of the chain record it comes from, red where the lane runs the same way as hg38
and blue where it runs reversed.

<Figure caption="The chromosome 2 fusion site on hg38 over eight UCSC genome lanes in tree order, ribbons colored by strand. Each ape's ribbons start just right of the fusion site: its lane draws chromosome 2B, and its header names 2A, which holds the left side." src="/img/multiway_synteny/hg38_vertebrates_chr2.png" />

A lane shows one chromosome per genome. To give each chromosome holding part of
the window its own lane, in the track menu:

- pick **Lanes → Choose lanes...** and tick the chimpanzee, gorilla and
  orangutan
- tick **Lanes → One lane per copy**

<Figure caption="The same window with a lane per ape chromosome: in each ape, chromosome 2A holds the window left of the fusion site and 2B the right." src="/img/multiway_synteny/hg38_vertebrates_chr2_copies.png" />

Untick **Lanes → One lane per copy**, pick **Lanes → Show every lane**,
and <!-- menu-path-ok --> navigate to `chr17:15,200,000-16,400,000`, near
_PMP22_. The region is a hotspot of segmental duplications (long repeated copies
of sequence): every genome aligns to it in several blocks, and many of those
blocks run the other way against their neighbours. JBrowse follows three rules
when it draws them in a lane:

- **A lane whose blocks mostly run backwards** along hg38 is drawn flipped, so
  its ribbons run straight on screen while the strand color still marks each of
  them as an inversion.
- **Inside a lane**, a ribbon crosses where one block runs against its
  neighbour, as in the dog and cow lanes.
- **A lane shows one stretch of its chromosome at a time.** Where the window
  aligns to two stretches a window or more apart, JBrowse draws the one holding
  more of the window, and the lane header names the other after `also at`. The
  marmoset lane shows the reversed block aligned to the right of the window, and
  its header names the forward chain aligned to the left.

The gorilla lane header names chr17 beside chr5, the chromosome drawn in the
lane. Part of the window aligns to chr17, the homologous chromosome, so the chr5
frame leaves out some of the aligned sequence. The lane header menu sets the
frame:

- **Show chr17 in this lane** pins the lane onto chr17.
- **Show ⟨stretch⟩ in this lane**, on the marmoset lane, pins it onto the
  stretch its header names after `also at`.
- **Flip lane** turns the lane the other way on the same contig, for a lane
  whose blocks split about evenly between the two orientations.
- **Unpin orientation on ⟨contig⟩** restores the automatic orientation.

<Figure caption="The same lanes near the PMP22 duplications. The chimp lane is drawn flipped, so its blue ribbons run straight; in the dog lane a block reversed against its neighbours crosses itself." src="/img/multiway_synteny/hg38_vertebrates_17p_strand.png" />

## Reproduce it end to end

The script writes one config in three steps:

- probe which of the listed genomes have both a hub config and an indexed chain
  with its `.csi` on jbrowse.org, and drop the rest
- report the tiers each chain file holds, since **Level of detail** needs a
  coarse tier in every child
- write each kept genome's hub entry and gene track, and one composed track with
  a child per chain

`GENOMES`, a space-separated list of UCSC genome names, selects a different set
to stack:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_hg38_liftover_multiway.sh
bash build_hg38_liftover_multiway.sh   # writes ./hg38_vertebrates_build/config.json
GENOMES="panTro6 mm39" bash build_hg38_liftover_multiway.sh my_stack/config.json
```

## See also

- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/tutorials/pangenome_hprc_haplotypes)
- [](/docs/tutorials/primate_orthologs_synteny)
- [](/docs/tutorials/t2t_apes_cactus_synteny)
- [](/docs/tutorials/genomes_synteny)
- [](/docs/tutorials/allvsall_synteny)
- [](/docs/tutorials/circular_synteny)

## External links

- UCSC Genome Browser downloads: https://hgdownload.soe.ucsc.edu/downloads.html

## Citations

- IJdo et al. (1991).
  [Origin of human chromosome 2: an ancestral telomere-telomere fusion](https://doi.org/10.1073/pnas.88.20.9051)
- Kent et al. (2003).
  [Evolution's cauldron: duplication, deletion, and rearrangement in the mouse and human genomes](https://doi.org/10.1073/pnas.1932072100)
