---
title: Pangenome (dog)
description:
  Load a Minigraph-Cactus graph of dog, wolf and dingo assemblies on canFam4,
  then count the amylase gene's copies in each haplotype and find the two FGF4
  retrogene insertions behind short legs in the assemblies that have them
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Dogs differ from wolves in how many copies they have of _AMY2B_, the pancreatic
amylase gene whose enzyme digests starch, and some breeds owe their short legs
to a copy of the spliced _FGF4_ mRNA inserted elsewhere in the genome, on
chromosome 18 or chromosome 12. We find each one in 25 haplotypes of dog, wolf
and dingo assemblies from NCBI, aligned with Minigraph-Cactus into a graph on
canFam4 (`UU_Cfam_GSD_1.0`), the assembly of a German Shepherd. The walk file
lists each haplotype's route through the graph, filed by its place on canFam4,
and JBrowse draws those routes as lanes, one per haplotype, or as colored
threads through the graph. We:

- load canFam4, its RefSeq genes, the graph, its bubbles and the walk file's
  lanes as tracks in JBrowse
- read how many copies of _AMY2B_ each haplotype has from the length of its
  lane, then follow three haplotypes through the copies as threads
- highlight the haplotypes with the _FGF4_ retrogene on chromosome 18, then the
  one with the copy on chromosome 12
- open four more loci, for body size, coat color and ancestry, then read one
  mixed-breed dog across its loci
- build the graph and the walk file from the NCBI assemblies

The dog graph page on
[genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/dog/) opens the
same graph in the JBrowse 5 development build, until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below, which needs JBrowse 5;
  until JBrowse 5 ships, that is the
  [development build](https://jbrowse.org/code/jb2/main/). In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the
  [dog graph page](https://genomes.jbrowse.org/pangenomes/dog/) already loads it
- to build the graph: `apptainer`, for the cactus image, NCBI's `datasets`,
  `samtools`, and [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) for the
  walk file
- for the [whole build](#reproduce-it-end-to-end): `git`, `curl`, `unzip`,
  `python3`, GNU awk (gawk), GNU time, which the script runs as /usr/bin/time,
  and an `apptainer` that can build with `--fakeroot`

<!-- BEGIN GENERATED TUTORIAL_INSTALL apptainer,datasets,samtools,gfa-to-tabix@5.3.0 -->

```bash
# Debian/Ubuntu
sudo apt install samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge apptainer ncbi-datasets-cli \
  samtools
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 5.3.0, the one release the build script runs
cargo install gfa-to-tabix --version 5.3.0
```

<!-- END GENERATED TUTORIAL_INSTALL apptainer,datasets,samtools,gfa-to-tabix@5.3.0 -->

## The data

The reference is UCSC's canFam4, and the other haplotypes are NCBI GenBank
assemblies of 16 dogs, two wolves and two dingoes, five of them with both
haplotypes, listed with their accessions in the
[README](https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.README.txt)
beside the files.

Nothing to download: the track configs below read the files by URL.
[Build the graph](#build-the-graph-with-cactus-pangenome) and
[Make the walk file](#make-the-walk-file-and-the-coarse-tier) build them from
assemblies of your own.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                             | File                                                                                                                                 |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| canFam4 (`UU_Cfam_GSD_1.0`), as 2bit                                   | [canFam4.2bit](https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.2bit)                                              |
| The graph, as GFA with a W line per haplotype, 3.2 GB                  | [dog-canfam4-mc.gfa.gz](https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.gfa.gz)                                               |
| Each haplotype's walk through the graph, filed by its place on canFam4 | [dog-canfam4-mc.canFam4.walks.gz](https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.canFam4.walks.gz)                           |
| The graph with variants under 10 kb folded, drawn when zoomed out      | [dog-canfam4-mc.joined.fold10000.graph.bed.gz](https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.joined.fold10000.graph.bed.gz) |
| Bubbles, where the haplotypes' paths split and rejoin                  | [dog-canfam4-mc.bubbles.bed.gz](https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.bubbles.bed.gz)                               |

</details>

## Load canFam4, the graph and the walk file

We'll load canFam4 and its RefSeq genes from the UCSC hub on jbrowse.org, whose
alias table maps the NCBI names onto `chr6` and the rest:

```json addassembly genome=canFam4
{
  "name": "canFam4",
  "aliases": ["UU_Cfam_GSD_1.0"],
  "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.2bit",
  "refNameAliases": {
    "uri": "https://jbrowse.org/ucsc/canFam4/canFam4.chromAlias.txt"
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "canFam4_ncbiRefSeq_ucsc",
  "name": "NCBI RefSeq genes (canFam4)",
  "assemblyNames": ["canFam4"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz",
    "csi": true
  }
}
```

The graph track reads the walk file, as
[Make the walk file](#make-the-walk-file-and-the-coarse-tier) shows. `walksUri`
is the file's prefix. Cactus names the reference's sequences `canFam4#0#chr6`,
so `assemblyNameToPanSN` maps the assembly to that prefix, and `coarse` reads
the folded graph when a window is too wide for every node. Swap the prefixes for
your own build's:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "dog_mc_walks",
  "name": "Dog haplotypes through the pangenome, read from the walk file",
  "assemblyNames": ["canFam4"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.canFam4",
    "coarse": {
      "uri": "https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.joined.fold10000",
      "format": 2,
      "aboveBpPerPx": 1000
    },
    "assemblyNameToPanSN": { "canFam4": "canFam4#0" }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dog_mc_bubbles",
  "name": "Dog pangenome bubbles",
  "assemblyNames": ["canFam4"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.bubbles.bed.gz"
  }
}
```

The walk file also draws each haplotype as a lane under canFam4. A haplotype
with no assembly in the session is still a lane, named by its walk's PanSN
prefix (`Alfie#1`), so the track needs canFam4 alone. `rows.kept` keeps five
haplotypes and `rows.sort` orders them; leave both out for all 25:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "dog_mc_lanes",
  "name": "Dog haplotypes vs canFam4, read from the walk file",
  "assemblyNames": ["canFam4"],
  "adapter": {
    "type": "GfaWalksSyntenyAdapter",
    "walksUri": "https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.canFam4",
    "assemblyNames": ["canFam4"],
    "assemblyNameToPanSN": { "canFam4": "canFam4#0" }
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "height": 460,
      "rows": {
        "sort": [
          "Husky_Sorin#1",
          "Basenji_China#1",
          "Beagle_D2023-6-2#1",
          "Alfie#2",
          "Alfie#1"
        ],
        "kept": [
          "Husky_Sorin#1",
          "Basenji_China#1",
          "Beagle_D2023-6-2#1",
          "Alfie#2",
          "Alfie#1"
        ]
      }
    }
  ]
}
```

## Count AMY2B copies from each haplotype's lane

Axelsson et al. (2013) found that dogs have extra tandem copies of _AMY2B_,
which wolves lack, and tied them to digesting starch. RefSeq names the gene
LOC607460, a pancreatic alpha-amylase, on canFam4, which has one copy. In the
walk file the extra copies are one insertion, 1.2 kb upstream of the gene, about
14.85 kb long per copy.

- Type `chr6:47,340,001-47,440,000` into the location box.
- Turn on the gene track and **Dog haplotypes vs canFam4, read from the walk
  file**.

<Figure caption="AMY2B (LOC607460) on canFam4 over five haplotypes as lanes. Each wedge beside the gene is sequence canFam4 lacks: none in Husky_Sorin#1, and wider down the lanes from Basenji_China#1's one extra copy to Alfie#1's five." src="/img/pangenome/dog_amy2b_lanes.png" />

Each wedge's width is the haplotype's net gain over canFam4 in the walk file:

| Haplotype            | Net gain | Extra copies |
| -------------------- | -------- | ------------ |
| `Husky_Sorin#1`      | none     | 0            |
| `Basenji_China#1`    | 14.9 kb  | 1            |
| `Beagle_D2023-6-2#1` | 29.7 kb  | 2            |
| `Alfie#2`            | 44.7 kb  | 3            |
| `Alfie#1`            | 74.3 kb  | 5            |

Alfie has three extra copies on one haplotype and five on the other. Of the
haplotypes not drawn, Melody's two, Sonar#2, ShibaInu_2026 and Whippet_Lino
insert two copies and Labrador_ROS1 three, while Labrador_UMich and Cairn_CA611
insert about two extra copies, with a few kb more beside them. The dingoes, both
Bernese and Boxer_Tasha_canFam6 insert none. Wolf_GW's two haplotypes insert 6.4
kb just past the gene's 3′ end, shorter than a copy.

Lane length counts copies only where the extra sequence is _AMY2B_.
GreatDane_Zoey's haplotype swaps the gene's 22 kb for 20 kb with no _AMY2B_ in
it, the Mexican wolf's two haplotypes hold no exact copy though their walks
follow canFam4, MixedBreed_N25-0066's 70 kb holds five or six copies, depending
on which part of the coding sequence is matched, and Sonar#1's walk is
rearranged around the locus.

## Follow haplotypes through the AMY2B copies as threads

The graph track draws each haplotype's walk as a colored thread along the nodes
it passes through.

- Type `chr6:47,370,001-47,402,000` into the location box and turn on **Dog
  haplotypes through the pangenome, read from the walk file**.
- Press the button beside **Haplotypes** in the graph track's key, and check
  `canFam4`, `Husky_Sorin#1`, `Basenji_China#1` and `Alfie#1`.

<Figure caption="AMY2B with canFam4 and three haplotypes as threads. Husky_Sorin#1's thread runs beside canFam4's; Basenji_China#1's and Alfie#1's leave it upstream of the gene for loops of one and five copies." src="/img/pangenome/dog_amy2b_threads.png" />

Threads side by side pass through the same nodes, and a thread that leaves the
others takes a route they skip. The graph holds each haplotype's copies as a
loop of its own, and a haplotype with more copies runs a longer loop.

## Find the FGF4 retrogene on chromosome 18

Parker et al. (2009) tied the short legs of breeds such as the dachshund, corgi
and basset hound to an expressed _FGF4_ retrogene: a copy of the spliced _FGF4_
mRNA, inserted on chromosome 18. The parent gene sits at
`chr18:48,869,443-48,873,311`; canFam4 lacks the copy.

- Type `chr18:20,722,001-20,725,500` into the location box.
- Check `canFam4`, `Cairn_CA611#1`, `MixedBreed_N25-0066#1` and `Bernese_BD#1`
  under **Haplotypes**.

<Figure caption="The chromosome 18 FGF4 retrogene site with canFam4 and three haplotypes as threads. Cairn_CA611#1's and MixedBreed_N25-0066#1's threads run the 2.7 kb loop; Bernese_BD#1's stays on canFam4's." src="/img/pangenome/dog_fgf4_chr18_threads.png" />

Cairn_CA611 and MixedBreed_N25-0066 are the two haplotypes whose walks take a
2.66 kb insertion after `chr18:20,723,876`; the other 23 take canFam4's route.

## Find the FGF4 retrogene on chromosome 12

Brown et al. (2017) found a second _FGF4_ retrogene, 3.2 kb on chromosome 12,
behind the short legs and intervertebral disc disease of breeds such as the
beagle, dachshund and French bulldog.

- Type `chr12:33,932,001-33,938,000` into the location box.
- Check `canFam4`, `Beagle_D2023-6-2#1` and `Cairn_CA611#1` under
  **Haplotypes**.

<Figure caption="The chromosome 12 FGF4 retrogene site with canFam4 and two haplotypes as threads. Beagle_D2023-6-2#1's thread runs the 3.2 kb loop; Cairn_CA611#1's, which has the chromosome 18 copy, stays on canFam4's." src="/img/pangenome/dog_fgf4_chr12_threads.png" />

Beagle_D2023-6-2 is the only haplotype whose walk takes the 3,206 bp insertion
after `chr12:33,934,714`.

## Open four more loci

The dog graph page lists these as examples beside _AMY2B_ and the _FGF4_
retrogenes. To open one here, type its window into the location box and check
the haplotypes named under **Haplotypes**:

| Locus                             | Window                        | What the walks show                                                                                                                                       |
| --------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deletion past _SMAD2_             | `chr7:43,775,001-43,802,000`  | `Whippet_Lino#1` and `MixedBreed_N25-0066#1` skip 9.9 kb and, 1.3 kb before it, 5.7 kb                                                                    |
| Repeat upstream of _KITLG_        | `chr15:30,114,001-30,139,500` | one copy of a 5.7 kb element in `Husky_Sorin#1`, two in `Beagle_D2023-6-2#1`, three in canFam4, four in `Cairn_CA611#1`                                   |
| Hair cycle first exon of _ASIP_   | `chr24:23,891,201-23,892,600` | canFam4 and `Beagle_D2023-6-2#1` lack a 1.5 kb piece with the exon; `Wolf_GW#1`, `Dingo_Sandy#1` and `Whippet_Lino#1` have it and skip 223 bp just before |
| _EEF2_ retrocopy on chromosome 14 | `chr14:52,647,901-52,651,000` | only `Dingo_Sandy#1`, `Dingo_Cooinda#1`, `Melody#1` and `Melody#2` take a 3.2 kb insertion                                                                |

- **_SMAD2_:** Rimbault et al. (2013) found the 9.9 kb deletion, inherited
  together with the 5.7 kb one, in smaller breeds.
- **_KITLG_:** more copies go with more intense black or brown pigment (Weich et
  al. 2020). All 47 black Standard Poodles with squamous cell carcinoma of the
  digit that Karyadi et al. (2013) tested had four copies or more on at least
  one chromosome.
- **_ASIP_:** Bannasch et al. (2021) found the exon deleted in dogs with a black
  saddle, as in many German Shepherds and beagles. Yellow dogs and white Arctic
  wolves share another form, which our Greenland wolf (`Wolf_GW`) and the
  dingoes have, and which probably came from an extinct canid.
- **_EEF2_:** the insertion is a copy of the gene's spliced mRNA, as the _FGF4_
  retrogenes are. The dingoes and `Melody`, a New Guinea singing dog, share it.
  We found it in this graph and know of no paper that reports it or of any
  effect.

## Read one dog across its loci

`MixedBreed_N25-0066` is a mixed-breed dog, so its assembly names no breed to
expect a look from. Open each window with `canFam4` and `MixedBreed_N25-0066#1`
checked:

| Window                        | Its walk                                | What the variant goes with               |
| ----------------------------- | --------------------------------------- | ---------------------------------------- |
| `chr18:20,722,001-20,725,500` | takes the _FGF4_ retrogene              | short legs                               |
| `chr12:33,932,001-33,938,000` | stays on canFam4's route                | no second _FGF4_ retrogene               |
| `chr13:8,821,001-8,825,500`   | takes the _RSPO2_ furnishings insertion | a moustache and eyebrows (Cadieu et al.) |
| `chr7:43,775,001-43,802,000`  | skips the 9.9 kb past _SMAD2_           | smaller size                             |

Together they suggest a small, short-legged dog with a moustache. The assembly
holds one of the dog's two chromosome sets, so it cannot say whether the dog has
one copy of each variant or two, and we have no photo to check the guess
against.

## Build the graph with cactus-pangenome

To build a graph like this one, we'll first fetch each assembly with the NCBI
`datasets` CLI and keep chromosomes 1 to 38 and X, renamed `chr1` to `chr38` and
`chrX` from its sequence report, so every haplotype's chromosomes take canFam4's
names. Index each FASTA, which lists its sequences and their lengths:

<!-- from: scripts/build_dog_pangenome_cactus.sh -->

```bash
samtools faidx Alfie.1.fa
```

[Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)
(`cactus-pangenome`) takes a seqfile, one `name<TAB>path` line per haplotype,
the reference first and unsuffixed. A name `<sample>.<haplotype>` becomes
`<sample>#<haplotype>` in the graph, so a sample can have two haplotypes:

```text
canFam4	/data/inputs/canFam4.0.fa
Alfie.1	/data/inputs/Alfie.1.fa
Alfie.2	/data/inputs/Alfie.2.fa
Basenji_China.1	/data/inputs/Basenji_China.1.fa
```

`cactus-pangenome` runs inside the cactus v4.0.0 image, pinned by digest. Pull
it once and wrap `apptainer exec`, binding the working directory to `/data`, the
seqfile's paths:

```bash
apptainer pull cactus_v4.0.0.sif \
  docker://quay.io/comparative-genomics-toolkit/cactus@sha256:fb66c681fa7809c201c98c2fa1379c95620e9badf0423c8738c4fc90cc43696e
in_cactus() {
  apptainer exec --bind "$PWD":/data --pwd /data cactus_v4.0.0.sif "$@"
}
```

<!-- from: scripts/build_minigraph_cactus.sh -->

```bash
# /data/js: the Toil job store, which must not exist on a fresh run
# --reference: canFam4 is the minigraph backbone and the path every output is
#   decomposed against
# --refContigs: the reference's chromosomes, chr1 to chr38 and chrX;
#   --otherContig: the name for the rest
# --gfa clip full: the clipped graph, which drops long stretches that align
#   to nothing, and the full one
# --vcf: write the VCF too; --validate: run cactus's checks on its outputs
# cactus v4.0.0 aborts on this panel's chr3 (cactus issue 2120); the build
#   script patches it and resumes
mkdir -p tmp   # Toil's --workDir must exist
in_cactus cactus-pangenome /data/js /data/seqfile.txt \
  --outDir /data/out --outName dog-canfam4-mc \
  --reference canFam4 --refContigs $(printf 'chr%s ' {1..38} X) \
  --otherContig chrOther --gfa clip full --vcf --validate \
  --maxMemory 100G --maxCores 20 --workDir /data/tmp
```

The clipped graph, `out/dog-canfam4-mc.gfa.gz`, holds each haplotype's walk
through the graph as one W line per chromosome.

## Make the walk file and the coarse tier

`gfa-to-tabix` turns the W lines into the walk file the graph and lanes tracks
read, filed by each walk's place on canFam4:

<!-- from: scripts/build_minigraph_cactus.sh -->

```bash
# --walks --refs canFam4: write dog-canfam4-mc.canFam4.walks.gz and its .idx,
#   in canFam4's coordinates
gfa-to-tabix out/dog-canfam4-mc.gfa.gz --walks --refs canFam4 -o dog-canfam4-mc
```

The coarse tier folds variants under 10 kb into the reference:

<!-- from: scripts/build_minigraph_cactus.sh -->

```bash
# --below: fold variants under 10 kb into the reference
# --layout anchored: each segment under the reference its bubble hangs from
# --drop-n-skips: leave out links that jump an assembly gap in the reference
gfa-to-tabix fold --below 10000 --reference canFam4 --layout anchored --drop-n-skips \
  --out dog-canfam4-mc.fold10000 out/dog-canfam4-mc.gfa.gz
```

The bubbles track reads the top-level snarls of cactus's raw VCF:

<!-- from: scripts/build_minigraph_cactus.sh -->

```bash
gfa-to-tabix bubbles --snarls out/dog-canfam4-mc.raw.vcf.gz -o dog-canfam4-mc
```

## Reproduce it end to end

[`build_dog_pangenome_cactus.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog_pangenome_cactus.sh)
runs every step on this page on Linux. The hosted build took 15 hours 52 minutes
of cactus on 20 cores, with a 60 GB peak. The script:

- downloads canFam4 and the 25 haplotypes' assemblies from NCBI, refuses any
  whose FASTA differs from the one the hosted build used, and keeps chromosomes
  1 to 38 and X under canFam4's names
- stops unless every haplotype has chromosomes 1 to 38 once and the reference's
  chromosomes are canFam4's at their UCSC lengths
- builds `cactus_consolidated` with the fix for cactus issue 2120, an abort on
  chromosome 3 in cactus v4.0.0, and resumes cactus with it after that abort
- runs `cactus-pangenome`, then writes the walk file, the coarse tier, the
  bubbles and the VCF of structural variants

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_dog_pangenome_cactus.sh
bash build_dog_pangenome_cactus.sh dog_pangenome   # writes ./dog_pangenome/
```

`MEM_GB` and `CORES` (100 and 20 by default) set cactus's memory and cores. Toil
schedules jobs in parallel, so a rebuild can number the graph's nodes
differently. Point each track's URL at the files it writes to open your own run.

## See also

- [](/docs/tutorials/dog10k_svs)
- [](/docs/tutorials/pangenome_arabidopsis)
- [](/docs/tutorials/pangenome_cactus)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/tutorials/pangenome_prepare_graph)

## External links

- [Dog pangenome](https://genomes.jbrowse.org/pangenomes/dog/)
- [README](https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.README.txt) of
  the hosted build, with each haplotype's accession and the share of its
  sequence the clip step left out
- [Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)
- [cactus issue 2120](https://github.com/ComparativeGenomicsToolkit/cactus/issues/2120)

## Citations

- Hickey et al. (2024).
  [Pangenome graph construction from genome alignments with Minigraph-Cactus](https://doi.org/10.1038/s41587-023-01793-w)
- Axelsson et al. (2013).
  [The genomic signature of dog domestication reveals adaptation to a starch-rich diet](https://doi.org/10.1038/nature11837)
- Parker et al. (2009).
  [An expressed fgf4 retrogene is associated with breed-defining chondrodysplasia in domestic dogs](https://doi.org/10.1126/science.1173275)
- Brown et al. (2017).
  [FGF4 retrogene on CFA12 is responsible for chondrodystrophy and intervertebral disc disease in dogs](https://doi.org/10.1073/pnas.1709082114)
- Cadieu et al. (2009).
  [Coat variation in the domestic dog is governed by variants in three genes](https://doi.org/10.1126/science.1177808)
- Rimbault et al. (2013).
  [Derived variants at six genes explain nearly half of size reduction in dog breeds](https://doi.org/10.1101/gr.157339.113)
- Karyadi et al. (2013).
  [A copy number variant at the KITLG locus likely confers risk for canine squamous cell carcinoma of the digit](https://doi.org/10.1371/journal.pgen.1003409)
- Weich et al. (2020).
  [Pigment intensity in dogs is associated with a copy number variant upstream of KITLG](https://doi.org/10.3390/genes11010075)
- Bannasch et al. (2021).
  [Dog colour patterns explained by modular promoters of ancient canid origin](https://doi.org/10.1038/s41559-021-01524-x)
