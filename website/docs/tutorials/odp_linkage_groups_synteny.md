---
title: Synteny from an odp table (sponge, comb jelly, jellyfish)
sidebar_label: Synteny (odp linkage groups)
description:
  Load the ortholog tables odp colors by ancestral linkage group, sort each
  genome's chromosomes against the other's, and follow the groups across animal
  genomes
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

Ancestral linkage groups are sets of genes that have stayed together on a
chromosome since before animals existed. The program
[odp](https://github.com/conchoecia/odp) pairs the genes of two genomes and
writes the group each pair belongs to.

We load its tables for six animals. A jellyfish and a sponge keep nearly every
group on a single chromosome, and the comb jellies have the groups mixed.

<Figure caption="Six animal genomes, ribbons colored by linkage group. Most groups run as one bundle from the jellyfish down, and each comb jelly chromosome mixes many." src="/img/linkage_groups/alg_stack.png" />

If you already have odp's `.rbh` tables, start at
[Convert a table to a `.blocks` file](#convert-a-table-to-a-blocks-file).

## Prerequisites

- A web browser, to fetch two files from Dryad by hand
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse)
- `samtools`
- `curl` and `tar`
- `node`, for the [JBrowse CLI](/docs/cli)
- [odp](https://github.com/conchoecia/odp), with
  [conda](https://conda-forge.org/download/) for its environment, for
  [your own genomes](#run-odp-on-your-own-genomes) only
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,node,jbrowse-cli,orthologs2jbrowse -->

```bash
# Debian/Ubuntu
sudo apt install samtools nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools nodejs
# any platform
pip install git+https://github.com/cmdcolin/orthologs2jbrowse
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,node,jbrowse-cli,orthologs2jbrowse -->

## Download the data

The genomes and ortholog tables are the CC0 Dryad deposit behind Schultz et
al. 2023.

Dryad has no direct download URL, so download the two tarballs in a browser, 2.6
GB and 5.7 GB. The [build script](#reproduce-it-end-to-end) extracts what the
page uses and fetches the _Ephydatia_ assembly.

| What it is                                                                             | File                                                                                                       |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Both tarballs, `genomes.tar.gz` and `supplementary_information.tar.gz`                 | [dryad.dncjsxm47](https://datadryad.org/dataset/doi:10.5061/dryad.dncjsxm47)                               |
| The _Ephydatia_ assembly, which a script in the deposit fetches from the original host | [Emu_genome_v1.fa.gz](https://bitbucket.org/EphydatiaGenome/ephydatiagenome/downloads/Emu_genome_v1.fa.gz) |

## Produce the ortholog table with odp

Simakov et al. 2022 named a set of gene families the BCnS linkage groups. odp
searches each proteome against protein models of those families, then writes
each ortholog's group, or `None`, in a column a synteny track can read.

| Code   | Species                                | Used in           |
| ------ | -------------------------------------- | ----------------- |
| `RES`  | jellyfish _Rhopilema esculentum_       | dotplot and stack |
| `EMU`  | freshwater sponge _Ephydatia muelleri_ | dotplot and stack |
| `HCA`  | comb jelly _Hormiphora californensis_  | stack only        |
| `BIN`  | comb jelly _Bolinopsis microptera_     | stack only        |
| `BFL`  | amphioxus _Branchiostoma floridae_     | stack only        |
| `CLAa` | cladorhizid sponge                     | stack only        |

The deposit's group database was built from five genomes, three of them on this
page: the jellyfish, _Ephydatia_ and amphioxus. The comb jellies and the
cladorhizid are not in it.

The deposit has one table per pair of genomes, listing every reciprocal best
protein hit. A row has the gene pair, its group, where each gene sits, and a
color:

```text
rbh                    EMU_gene      RES_gene       gene_group  EMU_scaf  EMU_pos  RES_scaf  RES_pos   ...  color
rbh2way_EMU_RES_964    Em0019g38a    mRNA.RE04286   A1a         EMU19     180964   RES2      13815510  ...  #C23D51
rbh2way_EMU_RES_4123   Em0019g57a    mRNA.RE14076   None        EMU19     290216   RES8      13037026  ...  #000000
```

### Run odp on your own genomes

For your own genomes, odp takes three files per genome:

- a protein FASTA
- a genome FASTA
- a `.chrom` file, tab-separated: protein id, scaffold, strand, and the least
  and greatest CDS coordinates

Name each genome by a short code, which becomes its assembly name in JBrowse.

odp needs older versions of snakemake and pandas than conda picks by default:

```bash
# odp breaks under pandas 3 and snakemake 9; diamond, blast and hmmer are the
# searches it runs
conda create -n odp -c conda-forge -c bioconda python=3.11 \
  'snakemake-minimal>=7,<9' 'pandas<3' numpy matplotlib networkx scipy \
  seaborn biopython pyyaml diamond blast hmmer
```

Clone odp into the directory that will hold `config.yaml`:

```bash
conda activate odp
git clone https://github.com/conchoecia/odp.git
```

For an NCBI genome, the protein FASTA is `protein.faa`, the genome FASTA is
`genomic.fna`, and a script in odp writes the `.chrom` from the GFF:

```bash
python3 odp/scripts/NCBIgff2chrom.py genomic.gff > SP.chrom
```

odp writes the colored tables only when the clone has a linkage-group database
unpacked. The BCnS database builds in about a minute on 16 cores:

```bash
# odp refuses an LG_db directory whose name has '_', and a bare make also
# unpacks BCnS_LGs, so build this database alone
make -C odp BCnSSimakov2022
```

List the genomes in `config.yaml`:

```yaml
# config.yaml; plot_LGs adds the gene_group and color columns from each
# installed linkage-group database, and diamond searches faster than blastp,
# odp's default
plot_LGs: True
diamond_or_blastp: diamond
species:
  EMU:
    proteins: EMU.pep
    chrom: EMU.chrom
    genome: EMU.fa
  RES:
    proteins: RES.pep
    chrom: RES.chrom
    genome: RES.fa
```

```bash
odp/bin/odp run --config config.yaml
```

Two RefSeq genomes, _Nematostella_ and amphioxus, took about 20 minutes on 16
cores. The colored tables, one per pair, are in
`odp/step2-figures/synteny_coloredby_BCnSSimakov2022/`.

An older odp made the deposit, so its tables are under `synteny_analysis/` and
have `BCnS_LGs` in their names. The group names are the same, the `color`
palette differs, and the conversion below reads both.

### Convert a table to a `.blocks` file

The command takes a table, yours from the last step or the deposit's, and the
two `.chrom` files. The deposit keeps them in:

- `supplementary_information.tar.gz`: the table, under
  `synteny_coloredby_BCnS_LGs/`
- `genomes.tar.gz`: the `.chrom` files, under `for_odp/rhopilema_li/` and
  `for_odp/ephydatia/`

<!-- from: scripts/build_odp_linkage_groups_synteny.sh -->

```bash
# --species sets the column order, anchor first, which the track then follows
# --chrom gives each species' genes their real start and stop, since the table
#   has one coordinate per gene
# --attributes names the columns that pass through after the gene ids
orthologs2jbrowse odp EMU_RES_xy_reciprocal_best_hits.coloredby_BCnS_LGs.plotted.rbh \
  -o RES_EMU.blocks --bed-dir RES_EMU \
  --species RES EMU --chrom RES=RES.chrom EMU=EMU.chrom \
  --attributes gene_group color break_FET
```

The command prints how many of each genome's gene ids it found in the `.chrom`
file. An ortholog in no group gets `.`, which JBrowse draws in grey.

A `.blocks` row is the two gene ids, then the attribute columns:

```text
mRNA.RE04286  Em0019g38a  A1a  #C23D51  4.1411820197020265e-230
mRNA.RE14076  Em0019g57a  .    #000000  524.9999053847149
```

## Set up the jellyfish and sponge assemblies

<!-- No genomes.jbrowse.org hubs: EMU and BFL match portal assemblies, but the
Dryad copies rename every sequence, so hub tracks would not line up, and RES
and BIN are different assemblies from the portal's. -->

The dotplot needs two assemblies. Each genome FASTA needs a `.fai` beside it
(`samtools faidx`), and its sequence names must match the table's scaffold
columns. The stack adds four more assemblies the same way.

```json addassembly
{
  "name": "RES",
  "displayName": "Rhopilema (jellyfish)",
  "uri": "RES.fa"
}
```

```json addassembly
{
  "name": "EMU",
  "displayName": "Ephydatia (sponge)",
  "uri": "EMU.fa"
}
```

## Load the jellyfish-sponge table as a synteny track

`attributeColumns` exposes the last three columns of the `.blocks` file:

- `gene_group` becomes a color-by mode of that name.
- `color` is the color odp chose for each group, which the `gene_group` mode
  uses.
- `break_FET` is odp's test of the row's chromosome pair, which sets opacity in
  the stack below.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "RES_EMU",
  "name": "RES vs EMU orthologs, colored by BCnS linkage group",
  "assemblyNames": ["RES", "EMU"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "RES_EMU.blocks",
    "genomeColumns": [
      { "assemblyName": "RES", "bedLocation": "RES_EMU/RES.bed" },
      { "assemblyName": "EMU", "bedLocation": "RES_EMU/EMU.bed" }
    ],
    "attributeColumns": ["gene_group", "color", "break_FET"]
  }
}
```

The build script adds one such track per pair.

## Open jellyfish against sponge as a dotplot

To open the table as a dotplot from the menus:

1. In **Add → Dotplot view**, choose the table's track and click **Swap axes**,
   which puts the jellyfish on the horizontal axis.
2. Click **Launch**. JBrowse sorts the sponge's chromosomes to follow the
   jellyfish's, so the blocks fall on a diagonal.
3. Pick **gene_group** under **Color by value** on the palette button in the
   view header, which also opens the legend.

The session below does the same and leaves the sponge's unplaced scaffolds off
its axis. Its `encoding.color` maps the `gene_group` field to colors, in
[grammar-of-graphics](/docs/config_guides/mark_display) terms:

```json session config=https://jbrowse.org/demos/odp_linkage_groups/config.json
{
  "defaultSession": {
    "name": "Ancestral linkage groups",
    "views": [
      {
        "type": "DotplotView",
        "displayName": "Rhopilema (jellyfish) vs Ephydatia (sponge)",
        "views": [
          { "assembly": "RES" },
          { "assembly": "EMU", "regions": ["EMU*"] }
        ],
        "tracks": ["RES_EMU"],
        "encoding": { "color": "gene_group" },
        "autoDiagonalize": true,
        "lineWidth": 4,
        "height": 860
      }
    ]
  }
}
```

<Figure caption="Jellyfish against sponge, each ortholog colored by its ancient linkage group. Most groups fill one block, on one chromosome in each animal. Grey dots are orthologs outside any group." src="/img/linkage_groups/alg_dotplot_res_emu.png" />

## Narrow the dotplot to two fusions

The jellyfish's RES10 holds J1 and Qa, and the sponge's EMU23 holds J2 and K.
We'll draw those two chromosomes and the four they pair with:

- `regions` lists the chromosomes on each axis, in the order drawn. Leaving out
  `autoDiagonalize` keeps that order.
- `filter` keeps the orthologs that have a group, so the legend names only the
  four drawn.

```json session config=https://jbrowse.org/demos/odp_linkage_groups/config.json
{
  "defaultSession": {
    "name": "Two fusions",
    "views": [
      {
        "type": "DotplotView",
        "displayName": "Two fusions, one in each genome",
        "views": [
          {
            "assembly": "RES",
            "regions": ["RES10", "RES11", "RES15"]
          },
          {
            "assembly": "EMU",
            "regions": ["EMU5", "EMU2", "EMU23"]
          }
        ],
        "tracks": ["RES_EMU"],
        "encoding": { "color": "gene_group" },
        "filter": [{ "field": "gene_group", "valid": true }],
        "lineWidth": 6,
        "height": 700
      }
    ]
  }
}
```

<Figure caption="Three jellyfish chromosomes against three sponge chromosomes. Each fused chromosome pairs with two in the other animal." src="/img/linkage_groups/alg_fusions.png" />

## Stack the genomes, ribbons colored by linkage group

A linear synteny view stacks the same tables, one row per genome, with one
pair's track in each band between rows. The rows are two comb jellies, the
jellyfish, amphioxus and two sponges.

The stack fades orthologs on chromosome pairs that share no more of them than
chance would give:

- `break_FET` is a Fisher's exact test of each chromosome pair, multiplied by
  the number of pairs, so a value can pass 1.
- `encoding.opacity` cuts `break_FET` at 0.05, and draws orthologs below it at
  opacity 0.8 and the rest at 0.15.

Each setting in the session has a menu route except `render` and the
`encoding.opacity` mapping:

- `autoDiagonalize` sorts each row against its neighbour, outward from
  `diagonalizeAnchorRow`. Rows count from 0, so 2 is the jellyfish. **Re-order
  chromosomes...** in the header's ⋮ menu runs the same sort and asks for that
  row.
- `filter` drops alignments with no `gene_group`, as **Hide unlabelled rows** on
  the palette menu does.
- `mark` is **Curved lines** on the sliders button.
- `render.antialias` turns off the fade on sub-pixel ribbons, so their colors
  show at whole-genome scale.
- `encoding.opacity` is the mapping above. **Opacity** on the sliders button
  scales both opacities together.
- `levelHeights` is each band's height. Dragging the bar under a band resizes
  every band together.
- `collapseEmptyRows` draws a genome row that has no track as a bare scale bar,
  as **Rows → Show ruler only in all rows** on the header's ⋮ menu does.

```json session config=https://jbrowse.org/demos/odp_linkage_groups/config.json
{
  "defaultSession": {
    "name": "Ancestral linkage groups, six genomes",
    "views": [
      {
        "type": "LinearSyntenyView",
        "displayName": "Comb jellies, jellyfish, amphioxus, sponges",
        "views": [
          { "assembly": "BIN", "regions": ["BIN*"] },
          { "assembly": "HCA", "regions": ["HCA*"] },
          { "assembly": "RES", "regions": ["RES*"] },
          { "assembly": "BFL", "regions": ["BFL*"] },
          { "assembly": "EMU", "regions": ["EMU*"] },
          { "assembly": "CLAa", "regions": ["CLA*_hapA"] }
        ],
        "tracks": [
          ["BIN_HCA"],
          ["RES_HCA"],
          ["RES_BFL"],
          ["BFL_EMU"],
          ["EMU_CLAa"]
        ],
        "encoding": {
          "color": "gene_group",
          "opacity": {
            "field": "break_FET",
            "scale": {
              "type": "threshold",
              "domain": [0.05],
              "range": [0.8, 0.15]
            }
          }
        },
        "filter": [{ "field": "gene_group", "valid": true }],
        "autoDiagonalize": true,
        "diagonalizeAnchorRow": 2,
        "mark": { "interpolate": "bump" },
        "render": { "antialias": false },
        "levelHeights": [130, 130, 130, 130, 130],
        "collapseEmptyRows": true
      }
    ]
  }
}
```

The session draws the figure at the top of the page. From the jellyfish down,
most groups run as one solid bundle between single chromosomes. In the two comb
jellies, every chromosome has a mix of groups.

## Reproduce it end to end

Download `genomes.tar.gz` and `supplementary_information.tar.gz` from
[the Dryad page](https://datadryad.org/dataset/doi:10.5061/dryad.dncjsxm47) into
`~/Downloads` first. The script needs the tools under
[Prerequisites](#prerequisites) and works in three steps:

- Unpack the genomes and pair tables from the tarballs, and fetch the
  _Ephydatia_ assembly, which the deposit does not redistribute, from its
  original host.
- Convert each pair's table into a `.blocks` table and two BEDs.
- Write the assemblies, one track per pair, and a session with the dotplot and
  the stack.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_odp_linkage_groups_synteny.sh
DRYAD_DIR=~/Downloads bash build_odp_linkage_groups_synteny.sh
```

## See also

- [](/docs/tutorials/brassica_ancestral_blocks_synteny)
- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/user_guides/linear_synteny_view)

## External links

- odp, the oxford dot plot toolkit: https://github.com/conchoecia/odp

## Citations

- Schultz et al. (2023).
  [Ancient gene linkages support ctenophores as sister to other animals](https://doi.org/10.1038/s41586-023-05936-6)
- Simakov et al. (2022).
  [Deeply conserved synteny and the evolution of metazoan chromosomes](https://doi.org/10.1126/sciadv.abi5884)
