---
title: Pangenome (Arabidopsis)
description:
  Load a Minigraph-Cactus graph of 26 Arabidopsis thaliana accessions on TAIR10,
  then find the accessions that lack the RPM1 and RPS5 disease resistance genes
  and follow them through the graph
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Some _Arabidopsis thaliana_ accessions carry the disease resistance genes _RPM1_
and _RPS5_, which recognize proteins that the bacterium _Pseudomonas syringae_
injects into plant cells, and others have lost one or both outright. We find
both deletions in 26 accessions of the 1001 Genomes Plus project, aligned with
Minigraph-Cactus into a graph on TAIR10, the assembly of the Columbia (Col-0)
accession. The walk file lists each accession's route through the graph, filed
by its place on TAIR10, and JBrowse draws those routes as lanes, one per
accession, or as colored threads through the graph. We:

- load TAIR10, its RefSeq genes, the graph, its bubbles and the walk file's
  lanes as tracks in JBrowse
- follow the two accessions that lack _RPM1_ as threads around the gene
- find the 13 accessions that lack _RPS5_ from their lanes, and the accessions
  where a lane's length misleads
- build the graph and the walk file from the 1001 Genomes assemblies

The Arabidopsis graph page on
[genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/arabidopsis/) opens
the same graph in the JBrowse 5 development build, until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below, which needs JBrowse 5;
  until JBrowse 5 ships, that is the
  [development build](https://jbrowse.org/code/jb2/main/). In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the
  [Arabidopsis graph page](https://genomes.jbrowse.org/pangenomes/arabidopsis/)
  already loads it
- to build the graph: `apptainer`, for the cactus image, NCBI's `datasets` for
  TAIR10, `samtools`, `minimap2`, to split the one accession with a
  translocation, and [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) for
  the walk file
- for the [whole build](#reproduce-it-end-to-end): curl, unzip, python3, GNU awk
  (gawk), bgzip and tabix from htslib, git, and GNU time, which the script runs
  as /usr/bin/time

<!-- BEGIN GENERATED TUTORIAL_INSTALL apptainer,datasets,samtools,minimap2,gfa-to-tabix@5.3.0 -->

```bash
# Debian/Ubuntu
sudo apt install samtools minimap2
# or conda, which has every tool above
conda install -c bioconda -c conda-forge apptainer ncbi-datasets-cli \
  samtools minimap2
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 5.3.0, the one release the build script runs
cargo install gfa-to-tabix --version 5.3.0
```

<!-- END GENERATED TUTORIAL_INSTALL apptainer,datasets,samtools,minimap2,gfa-to-tabix@5.3.0 -->

## The data

The reference is TAIR10 (`GCF_000001735.4`) from NCBI RefSeq, its five nuclear
chromosomes named `Chr1` to `Chr5`. The other genomes are the 26 PacBio
assemblies of the 1001 Genomes Plus Phase 1 release (Igolkina et al. 2025), each
one haplotype, named `<name>#1` in the graph, chromosomes 1 to 5 only. One of
them, Col-0.6909, is a new assembly of the reference's own accession. The
[README](https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.README.txt)
beside the files lists how they were built, and the
[minigraph build's README](https://jbrowse.org/demos/arabidopsis_pangenome/README.txt)
lists each accession's id and country.

Nothing to download: the track configs below read the files by URL.
[Build the graph](#build-the-graph-with-cactus-pangenome) and
[Make the walk file](#make-the-walk-file-and-the-coarse-tier) build them from
assemblies of your own.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                            | File                                                                                                                                                       |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TAIR10, bgzipped FASTA                                                | [TAIR10.fa.gz](https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.fa.gz)                                                                               |
| TAIR10's RefSeq genes                                                 | [TAIR10.genes.gff.gz](https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.genes.gff.gz)                                                                 |
| The graph, as GFA with a W line per accession, 662 MB                 | [arabidopsis-tair10-mc.gfa.gz](https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.gfa.gz)                                               |
| Each accession's walk through the graph, filed by its place on TAIR10 | [arabidopsis-tair10-mc.TAIR10.walks.gz](https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.TAIR10.walks.gz)                             |
| The graph with variants under 10 kb folded, drawn when zoomed out     | [arabidopsis-tair10-mc.joined.fold10000.graph.bed.gz](https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.joined.fold10000.graph.bed.gz) |
| Bubbles, where the accessions' paths split and rejoin                 | [arabidopsis-tair10-mc.bubbles.bed.gz](https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.bubbles.bed.gz)                               |

</details>

## Load TAIR10, the graph and the walk file

We'll load TAIR10 and its RefSeq genes from the files beside the graph. The
alias file maps RefSeq's names (`NC_003070.9`) and lowercase `chr1` onto `Chr1`
and the rest:

```json addassembly
{
  "name": "TAIR10",
  "uri": "https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.fa.gz",
  "refNameAliases": {
    "uri": "https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.aliases.txt"
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "TAIR10_genes",
  "name": "TAIR10 genes (NCBI RefSeq)",
  "assemblyNames": ["TAIR10"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.genes.gff.gz",
    "csi": true
  }
}
```

The graph track reads the walk file, as
[Make the walk file](#make-the-walk-file-and-the-coarse-tier) shows. `walksUri`
is the file's prefix. Cactus names the reference's sequences `TAIR10#0#Chr1`, so
`assemblyNameToPanSN` maps the assembly to that prefix, and `coarse` reads the
folded graph when a window is too wide for every node. Swap the prefixes for
your own build's:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "arabidopsis_mc_walks",
  "name": "Arabidopsis accessions through the pangenome, read from the walk file",
  "assemblyNames": ["TAIR10"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.TAIR10",
    "coarse": {
      "uri": "https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.joined.fold10000",
      "format": 2,
      "aboveBpPerPx": 1000
    },
    "assemblyNameToPanSN": { "TAIR10": "TAIR10#0" }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "arabidopsis_mc_bubbles",
  "name": "Arabidopsis pangenome bubbles",
  "assemblyNames": ["TAIR10"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.bubbles.bed.gz"
  }
}
```

The walk file also draws each accession as a lane under TAIR10. An accession
with no assembly in the session is still a lane, named by its walk's PanSN
prefix (`KBS-Mac-74#1`), so the track needs TAIR10 alone. `rows.kept` keeps five
accessions and `rows.sort` orders them; leave both out for all 26:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "arabidopsis_mc_lanes",
  "name": "Arabidopsis accessions vs TAIR10, read from the walk file",
  "assemblyNames": ["TAIR10"],
  "adapter": {
    "type": "GfaWalksSyntenyAdapter",
    "walksUri": "https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.TAIR10",
    "assemblyNames": ["TAIR10"],
    "assemblyNameToPanSN": { "TAIR10": "TAIR10#0" }
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "height": 460,
      "rows": {
        "sort": [
          "Col-0.6909#1",
          "TueWa1-2#1",
          "KBS-Mac-74#1",
          "Nyl-7#1",
          "IP-Cum-1#1"
        ],
        "kept": [
          "Col-0.6909#1",
          "TueWa1-2#1",
          "KBS-Mac-74#1",
          "Nyl-7#1",
          "IP-Cum-1#1"
        ]
      }
    }
  ]
}
```

## Follow the accessions without RPM1 as threads

_RPM1_ recognizes AvrRpm1, from _P. syringae_ pv. _maculicola_, and AvrB, from
pv. _glycinea_. Grant et al. (1998) found that susceptible accessions lack the
whole gene, with a short segment of other sequence in its place. TAIR10 has
_RPM1_ (AT3G07040) on the minus strand of chromosome 3.

- Type `Chr3:2,223,001-2,232,000` into the location box.
- Turn on the gene track and **Arabidopsis accessions through the pangenome,
  read from the walk file**.
- Press the button beside **Haplotypes** in the graph track's key, and check
  `TAIR10`, `Col-0.6909#1`, `KBS-Mac-74#1` and `Elh-2#1`.

<Figure caption="RPM1 on TAIR10 with Col-0.6909 and two accessions as threads. Col-0.6909's thread runs beside TAIR10's through the gene; KBS-Mac-74's and Elh-2's leave it past RPM1's 3′ end and rejoin it just upstream of its start, skipping the whole gene." src="/img/pangenome/arabidopsis_rpm1_threads.png" />

Threads side by side pass through the same nodes, and a thread that leaves the
others takes a route they skip. KBS-Mac-74 and Elh-2 are the two accessions
whose walks skip `Chr3:2,225,729-2,229,594`, 3,866 bp of TAIR10, and both run
through the same nodes, 186 bp, in its place. The skipped stretch holds all of
_RPM1_, from 126 bp past its 3′ end to 39 bp upstream of its start, and the last
240 bp of the 3′ UTR of _NSN1_, the next gene upstream, none of its coding
sequence. The other 24 accessions keep the gene's sequence, though Nyl-7's
carries 224 bp in place of 129 bp inside its coding sequence.

## Find the accessions without RPS5 from their lanes

_RPS5_ (AT1G12220) recognizes the AvrPphB protein of _P. syringae_. Tian et al.
(2002) found that accessions either have it or lack it, and that the two alleles
are old, held in the species by balancing selection. Henk et al. (1999) found a
192 bp insertion at the deletion's breakpoint, with the marks of repair by
nonhomologous end joining. [](/docs/tutorials/pangenome_arabidopsis_genes) reads
the same presence or absence from the accessions' gene annotations.

- Type `Chr1:4,131,001-4,157,000` into the location box.
- Turn on **Arabidopsis accessions vs TAIR10, read from the walk file**, whose
  top row draws TAIR10's genes.

<Figure caption="RPS5 on TAIR10 over five accessions as lanes. A white wedge wide on TAIR10's side is TAIR10 sequence the accession lacks: RPS5 in KBS-Mac-74, Nyl-7 and IP-Cum-1. A wedge wide on the accession's side is sequence TAIR10 lacks, as in TueWa1-2's three." src="/img/pangenome/arabidopsis_rps5_lanes.png" />

Thirteen accessions skip `Chr1:4,143,736-4,147,725`, 3,990 bp of TAIR10, and run
through 192 or 193 bp in its place: 35-1, 85-3, Angit-1, Elh-2, IP-Cum-1,
IP-Gra-0, IP-Pva-1, KBS-Mac-74, Lerik1-4, Nyl-7, Stiav-1, TRA-01 and Taz-0.
Leave out `rows.kept` to see all 26 lanes; 13 show the wedge. The skipped
stretch starts 0.5 kb upstream of _RPS5_ and runs through the end of its coding
sequence, leaving the last 214 bp of its 3′ UTR. It also takes all 249 bp of the
coding sequence of AT1G12211, the small gene beside _RPS5_.

A lane's net length does not tell which accessions lack _RPS5_ here:

| Accession      | Change against TAIR10 in the window                          | Net     | _RPS5_ |
| -------------- | ------------------------------------------------------------ | ------- | ------ |
| `Col-0.6909#1` | none                                                         | none    | kept   |
| `TueWa1-2#1`   | 6.2 kb in place of 53 bp at _RPS5_'s 3′ end, 1.6 kb upstream | +7.7 kb | kept   |
| `KBS-Mac-74#1` | the deletion                                                 | −3.8 kb | lost   |
| `Nyl-7#1`      | the deletion, and 3.6 kb inside _RFL1_ upstream              | −0.2 kb | lost   |
| `IP-Cum-1#1`   | the deletion, and 3.1 kb 12 kb upstream                      | −0.7 kb | lost   |

Nyl-7's and IP-Cum-1's lanes come out within a kilobase of TAIR10's length,
since each inserts about as much elsewhere in the window as it loses at _RPS5_.

## Follow RPS5's alleles as threads

- Type `Chr1:4,139,001-4,150,000` into the location box and turn on
  **Arabidopsis accessions through the pangenome, read from the walk file**.
- Check `TAIR10`, `Col-0.6909#1`, `KBS-Mac-74#1` and `TueWa1-2#1` under
  **Haplotypes**.

<Figure caption="RPS5 with Col-0.6909 and two accessions as threads. KBS-Mac-74's thread bypasses the gene; TueWa1-2's runs through it, then loops through 6.2 kb at its 3′ end, after small loops in RFL1 and upstream of it." src="/img/pangenome/arabidopsis_rps5_threads.png" />

TueWa1-2 keeps _RPS5_, and its 6,237 bp loop replaces 53 bp where the gene's
coding sequence ends. Its smaller loops are the 555 bp and 1,069 bp insertions
of the table's 1.6 kb.

## Build the graph with cactus-pangenome

To build a graph like this one, we'll first fetch TAIR10 with the NCBI
`datasets` CLI and keep its five nuclear chromosomes, renamed `Chr1` to `Chr5`,
leaving out the organelles:

<!-- from: scripts/build_arabidopsis_pangenome.sh -->

```bash
datasets download genome accession GCF_000001735.4 --include genome,gff3 \
  --filename tair10.zip --no-progressbar
unzip -o -q tair10.zip -d tair10.ncbi
```

Then we fetch each accession's assembly from the 1001 Genomes data centre, which
names its chromosomes `<id>_Chr1` to `<id>_Chr5` (KBS-Mac-74 is id 1741), and
rename them `<name>#1#Chr1` and on, the PanSN names cactus writes into the
graph:

<!-- from: scripts/build_arabidopsis_pangenome.sh -->

```bash
P=https://1001genomes.org/data/1001Gp/27genomes/releases/current/assemblies
for ext in "" .fai .gzi; do
  curl -fsSL -o 1741.fa.gz$ext $P/1741.scaffolds_corrected.v2.1.fasta.gz$ext
done
for c in 1 2 3 4 5; do
  samtools faidx 1741.fa.gz 1741_Chr$c | sed "1s/.*/>KBS-Mac-74#1#Chr$c/"
done >KBS-Mac-74.pansn.fa
```

Cactus assigns each contig to one TAIR10 chromosome. In 85-3, chromosomes 3 and
5 carry a reciprocal translocation, each holding an end of the other, so the
swapped ends would be dropped. We align each to TAIR10 with `minimap2` and cut
it where its alignment switches chromosome, into `Chr5_in_Chr3` and `Chr3`, and
`Chr5` and `Chr3_in_Chr5`:

<!-- from: scripts/split_mixed_molecules.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/split_mixed_molecule.py
# asm5: alignment presets for genomes of one species
minimap2 -x asm5 TAIR10.pansn.fa 85-3.Chr3.fa >85-3.Chr3.paf
python3 -I split_mixed_molecule.py split 85-3.Chr3.paf 85-3.Chr3.fa \
  85-3.Chr3.split.tsv >85-3.Chr3.pieces.fa
```

These snippets show single steps, and the
[build script](#reproduce-it-end-to-end) chains them: it writes
`TAIR10.pansn.fa` and `85-3.Chr3.fa`, and puts every genome's FASTA in `mc/`,
where the seqfile below reads them as `/data/mc/`.

[Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)
(`cactus-pangenome`) takes a seqfile, one `name<TAB>path` line per genome, the
reference first and unsuffixed. A name `<sample>.<haplotype>` becomes
`<sample>#<haplotype>` in the graph, and cactus reads the haplotype from the
last dot, so a dotted name like `Col-0.6909` is written `Col-0.6909.1`:

```text
TAIR10	/data/mc/TAIR10.pansn.fa
35-1.1	/data/mc/35-1.pansn.fa
85-3.1	/data/mc/85-3.pansn.fa
Col-0.6909.1	/data/mc/Col-0.6909.pansn.fa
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
# --reference: TAIR10 is the minigraph backbone and the path every output is
#   decomposed against
# --refContigs: the reference's chromosomes; --otherContig: the name for the rest
# --gfa clip full: the clipped graph, which drops long stretches that align
#   to nothing, and the full one
# --vcf: write the VCF too; --validate: run cactus's checks on its outputs
mkdir -p tmp   # Toil's --workDir must exist
in_cactus cactus-pangenome /data/js /data/seqfile.txt \
  --outDir /data/out --outName arabidopsis-tair10-mc \
  --reference TAIR10 --refContigs Chr1 Chr2 Chr3 Chr4 Chr5 \
  --otherContig chrOther --gfa clip full --vcf --validate \
  --maxMemory 90G --maxCores 20 --workDir /data/tmp
```

The clipped graph, `out/arabidopsis-tair10-mc.gfa.gz`, holds each accession's
walk through the graph as one W line per chromosome. The clip step left out 1.9%
of the input, long stretches that align to nothing, and no whole contig.

## Make the walk file and the coarse tier

`gfa-to-tabix` turns the W lines into the walk file the graph and lanes tracks
read, filed by each walk's place on TAIR10:

<!-- from: scripts/build_minigraph_cactus.sh -->

```bash
# --walks --refs TAIR10: write arabidopsis-tair10-mc.TAIR10.walks.gz and its
#   .idx, in TAIR10's coordinates
gfa-to-tabix out/arabidopsis-tair10-mc.gfa.gz --walks --refs TAIR10 \
  -o arabidopsis-tair10-mc
```

The coarse tier folds variants under 10 kb into the reference:

<!-- from: scripts/build_minigraph_cactus.sh -->

```bash
# --below: fold variants under 10 kb into the reference
# --layout anchored: each segment under the reference its bubble hangs from
# --drop-n-skips: leave out links that jump an assembly gap in the reference
gfa-to-tabix fold --below 10000 --reference TAIR10 --layout anchored --drop-n-skips \
  --out arabidopsis-tair10-mc.fold10000 out/arabidopsis-tair10-mc.gfa.gz
```

The bubbles track reads the top-level snarls of cactus's raw VCF:

<!-- from: scripts/build_minigraph_cactus.sh -->

```bash
gfa-to-tabix bubbles --snarls out/arabidopsis-tair10-mc.raw.vcf.gz \
  -o arabidopsis-tair10-mc
```

## Reproduce it end to end

[`build_arabidopsis_pangenome_cactus.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_arabidopsis_pangenome_cactus.sh)
runs every step on this page on Linux. The hosted build took 4 hours 1 minute of
cactus on 20 cores. The script:

- downloads TAIR10 from NCBI and the 26 assemblies from the 1001 Genomes data
  centre, keeps chromosomes 1 to 5 under PanSN names, splits 85-3's chromosomes
  3 and 5, and refuses any input whose FASTA differs from the one the hosted
  build used
- runs `cactus-pangenome`, then writes the walk file, the coarse tier, the
  bubbles and the VCF of structural variants
- stops if a genome loses over 20% of its input to the clip step, if cactus
  writes a WARNING file, or if a reference path's length differs from its TAIR10
  chromosome's

The script refuses any `gfa-to-tabix` but the release the hosted build used,
which the [install block](#prerequisites) pins:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_arabidopsis_pangenome_cactus.sh
bash build_arabidopsis_pangenome_cactus.sh arabidopsis_pangenome   # writes ./arabidopsis_pangenome/
```

`MEM_GB` and `CORES` (90 and 20 by default) set cactus's memory and cores. Toil
schedules jobs in parallel, so a rebuild can number the graph's nodes
differently. Point each track's URL at the files it writes to open your own run.

## See also

The same 26 accessions, two other ways:

- [](/docs/tutorials/syri_synteny), SyRI's syntenic, inverted, translocated and
  duplicated regions of each accession against Col-0
- [](/docs/tutorials/pangenome_arabidopsis_genes), the accessions' gene
  annotations joined into pan-genes

And the other Minigraph-Cactus graphs:

- [](/docs/tutorials/pangenome_cactus)
- [](/docs/tutorials/pangenome_dog)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_prepare_graph)

## External links

- [Arabidopsis pangenome](https://genomes.jbrowse.org/pangenomes/arabidopsis/)
- [README](https://jbrowse.org/demos/arabidopsis_pangenome/arabidopsis-tair10-mc.README.txt)
  of the hosted build, with the 85-3 split and the share of each accession's
  sequence the clip step left out
- [1001 Genomes Plus assemblies](https://1001genomes.org/data/1001Gp/27genomes/releases/current/)
- [Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)

## Citations

- Hickey et al. (2024).
  [Pangenome graph construction from genome alignments with Minigraph-Cactus](https://doi.org/10.1038/s41587-023-01793-w)
- Igolkina et al. (2025).
  [A comparison of 27 Arabidopsis thaliana genomes and the path toward an unbiased characterization of genetic polymorphism](https://doi.org/10.1038/s41588-025-02293-0)
- Grant et al. (1998).
  [Independent deletions of a pathogen-resistance gene in Brassica and Arabidopsis](https://doi.org/10.1073/pnas.95.26.15843)
- Tian et al. (2002).
  [Signature of balancing selection in Arabidopsis](https://doi.org/10.1073/pnas.172203599)
- Henk et al. (1999).
  [A new Ac-like transposon of Arabidopsis is associated with a deletion of the RPS5 disease resistance gene](https://doi.org/10.1093/genetics/151.4.1581)
