---
title: Synteny from gene ids shared between annotations (Arabidopsis accessions)
sidebar_label: Synteny (shared gene ids)
description:
  Join annotations that share gene ids into one synteny track, and see which of
  27 accessions lack a disease resistance gene
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

Some genes are in every accession of a species, others in a few. When every
annotation gives a gene the same id, joining them on that id shows which genomes
lack it. We join 27 _Arabidopsis thaliana_ accessions and look at _RPS5_, a
disease-resistance gene that some lack.

<Figure caption="RPS5 (AT1G12220) on Col-0, with a lane for each of eight accessions. Genes that all 27 accessions have are grey, and genes that some lack are orange. The lower four lanes lack RPS5." src="/img/pangenes/rps5_lanes.png" />

## Prerequisites

- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse)
- `bgzip` and `tabix`, from htslib
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL orthologs2jbrowse,htslib,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib nodejs
# any platform
pip install git+https://github.com/cmdcolin/orthologs2jbrowse
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL orthologs2jbrowse,htslib,node,jbrowse-cli -->

## The data

The gene annotations of 27 accessions from Igolkina et al., made on one
pan-genome coordinate system, so a gene has the same id in every accession that
has it. They found 13% of genes missing from some of the 27 (Fig. 6b), more of
them near the centromeres (Fig. 6f).

You don't need these files to follow the page, whose sessions read a hosted copy
of all 27. The commands below use four, or a GFF3 per genome of your own.

| What it is                                              | File                                                                                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Col-0's consensus annotation (one per accession, by id) | [genes_v05_6909.gff.gz](https://1001genomes.org/data/1001Gp/27genomes/releases/current/annotations/genes_v05_6909.gff.gz)   |
| Sq-1's, accession 6966                                  | [genes_v05_6966.gff.gz](https://1001genomes.org/data/1001Gp/27genomes/releases/current/annotations/genes_v05_6966.gff.gz)   |
| Nyl-7's, accession 6069                                 | [genes_v05_6069.gff.gz](https://1001genomes.org/data/1001Gp/27genomes/releases/current/annotations/genes_v05_6069.gff.gz)   |
| Tnz-1's, accession 10024                                | [genes_v05_10024.gff.gz](https://1001genomes.org/data/1001Gp/27genomes/releases/current/annotations/genes_v05_10024.gff.gz) |

## Join the annotations on their gene ids

Each GFF3 names a gene by the id it has in every accession:

```text
6909_Chr1  Consensus  gene  4148358  4151027  .  +  .  ID=AT1Gr10000615;Name=AT1G12220
```

Where the accessions' gene models disagreed, the authors took a majority vote.

For assemblies of your own, [Liftoff](https://github.com/agshumate/Liftoff)
copies one annotation onto each and keeps its ids. A gene that annotation lacks
is then missing from the table. A gene Liftoff could not place on an assembly
reads as absent there, so search the assembly before you call it lost.

Download our copies of the four annotations, about 2.6 MB each:

```bash
for id in 6909 6966 6069 10024; do
  curl -fO "https://jbrowse.org/demos/arabidopsis_pangenome/1001genomes/annotations/genes_v05_$id.gff.gz"
done
```

`orthologs2jbrowse pangenes` takes one `name=GFF3` per genome:

```bash
# --anchor is the genome whose genes come first and place the matrix;
# --key is the gene attribute every genome shares;
# stdout lists the table's genome columns in order
orthologs2jbrowse pangenes --anchor Col-0.6909 --key ID -o pangenes.blocks \
  Col-0.6909=genes_v05_6909.gff.gz Sq-1=genes_v05_6966.gff.gz \
  Nyl-7=genes_v05_6069.gff.gz Tnz-1=genes_v05_10024.gff.gz >columns.txt
```

It writes:

- `pangenes.blocks`, the table: a row per gene that two or more genomes have,
  and a column per genome. Two more columns are `presence`, how many genomes
  have the gene, and `pangene`, its class.
- `<name>.bed`, the position of each gene in that genome
- `<name>.pangenes.gff3`, the GFF3 with `presence` and `pangene` on its genes
- `pangenes.pav.bed`, the presence/absence matrix: a line per genome for each
  gene of the anchor, `present` or `absent`. Genes the anchor lacks are left
  out.

A gene's class is `core` in all the genomes, `dispensable` in some and `private`
in one, counting only the genomes you join. _RPS5_ is `dispensable` among these
four because Nyl-7 lacks it; without Nyl-7 it would be `core`.

Compress the table and index the matrix:

<!-- from: scripts/build_arabidopsis_pangenes.sh -->

```bash
gzip -f pangenes.blocks
bgzip -f pangenes.pav.bed
tabix -f -p bed pangenes.pav.bed.gz
```

Then each genome's BED and annotated GFF3:

```bash
for f in *.pangenes.gff3; do
  jbrowse sort-gff "$f" | bgzip > "$f.gz" && tabix -f -p gff "$f.gz"
done
gzip *.bed
```

## Load the gene tracks and the pan-gene table

Add each genome as an assembly, named as in the command above:

- A lane draws no sequence, so the names and lengths of its chromosomes are
  enough.
- The GFF3s call Col-0's chromosomes `6909_Chr1` to `6909_Chr5`, which an alias
  file matches to `Chr1` to `Chr5`.
- If you are loading your own data, give `jbrowse add-assembly` each genome's
  FASTA. It needs no alias file where its names match the GFF3's.

```bash
for name in Col-0.6909 Sq-1 Nyl-7 Tnz-1; do
  # <name>.chrom.sizes: a chromosome and its length per line
  # <name>.aliases.txt: a chromosome and its other name per line
  curl -fO "https://jbrowse.org/demos/arabidopsis_pangenes/$name.chrom.sizes"
  curl -fO "https://jbrowse.org/demos/arabidopsis_pangenes/$name.aliases.txt"
  jbrowse add-assembly "$name.chrom.sizes" --name "$name" \
    --refNameAliases "$name.aliases.txt" --load inPlace
done
```

Load each accession's annotated GFF3 as a gene track colored by its `pangene`
attribute, here Col-0's:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "Col-0.6909_pangenes",
  "name": "Col-0.6909 genes, by pan-gene class",
  "assemblyNames": ["Col-0.6909"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "Col-0.6909.pangenes.gff3.gz"
  },
  "displays": [
    {
      "type": "LinearBasicDisplay",
      "displayId": "Col-0.6909_pangenes-LinearBasicDisplay",
      "encoding": {
        "color": {
          "field": "pangene",
          "scale": {
            "domain": ["core", "dispensable", "private"],
            "range": ["#b8c4d0", "#e6550d", "#6a51a3"]
          }
        }
      }
    }
  ]
}
```

The table loads as one synteny track:

- `genomeColumns` lists the genomes in the order printed to `columns.txt`. The
  hosted
  [config.json](https://jbrowse.org/demos/arabidopsis_pangenes/config.json)
  lists all 27.
- `laneGeneTracks` names the gene track drawn in each lane.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "pangenes_1001g",
  "name": "Pan-genes, 1001G+ consensus annotation",
  "assemblyNames": ["Col-0.6909", "Sq-1", "Nyl-7", "Tnz-1"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "pangenes.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "Col-0.6909", "bedLocation": "Col-0.6909.bed.gz" },
      { "assemblyName": "Sq-1", "bedLocation": "Sq-1.bed.gz" },
      { "assemblyName": "Nyl-7", "bedLocation": "Nyl-7.bed.gz" },
      { "assemblyName": "Tnz-1", "bedLocation": "Tnz-1.bed.gz" }
    ],
    "attributeColumns": ["presence", "pangene"]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "displayId": "pangenes_1001g-MultiWaySyntenyDisplay",
      "laneGeneTracks": ["{assembly}_pangenes"],
      "encoding": {
        "color": {
          "field": "pangene",
          "scale": {
            "domain": ["core", "dispensable", "private"],
            "range": ["#b8c4d0", "#e6550d", "#6a51a3"]
          }
        }
      },
      "ribbons": {
        "encoding": {
          "color": {
            "field": "pangene",
            "scale": {
              "domain": ["core", "dispensable", "private"],
              "range": ["#b8c4d0", "#e6550d", "#6a51a3"]
            }
          }
        }
      }
    }
  ]
}
```

The matrix is a feature track on the anchor, a row per `sample`:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "pangenes_pav",
  "name": "Pan-gene presence/absence on Col-0, one row per accession",
  "assemblyNames": ["Col-0.6909"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "pangenes.pav.bed.gz"
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "displayId": "pangenes_pav-LinearMultiRowFeatureDisplay",
      "rows": "sample",
      "encoding": {
        "color": {
          "field": "state",
          "scale": {
            "domain": ["present", "absent"],
            "range": ["#3f4b5b", "#e3e3e3"]
          }
        }
      }
    }
  ]
}
```

## Color each accession's genes at RPS5

We'll open Col-0 at _RPS5_ (AT1G12220) with the accessions as lanes under its
genes. Tian et al. found that balancing selection has long kept both states,
with and without the gene.

- Navigate to `Chr1:4,128,000-4,174,000` on Col-0.6909 and turn on **Col-0.6909
  genes, by pan-gene class**.
- Turn on **Pan-genes, 1001G+ consensus annotation**, which opens as lanes.
- In its track menu, pick the accessions under **Lanes → Choose lanes...**. The
  session below puts those with _RPS5_ above those without it, with `rows.sort`.

```json session config=https://jbrowse.org/demos/arabidopsis_pangenes/config.json
{
  "defaultSession": {
    "name": "RPS5 as lanes",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "Col-0.6909",
        "loc": "Chr1:4,128,000-4,174,000",
        "tracks": [
          "Col-0.6909_pangenes",
          {
            "trackId": "pangenes_1001g",
            "type": "MultiWaySyntenyDisplay",
            "rows": {
              "kept": [
                "Sq-1",
                "Fly2-2",
                "Qar-8a",
                "Tnz-1",
                "KBS-Mac-74",
                "Nyl-7",
                "IP-Gra-0",
                "Taz-0"
              ],
              "sort": [
                "Sq-1",
                "Fly2-2",
                "Qar-8a",
                "Tnz-1",
                "KBS-Mac-74",
                "Nyl-7",
                "IP-Gra-0",
                "Taz-0"
              ]
            },
            "height": 560
          }
        ]
      }
    ]
  }
}
```

This is the view at the top of the page. In the lanes without _RPS5_, the genes
on either side of it sit next to each other.

## Draw every accession's presence or absence

We'll turn on the matrix, one row per accession:

- Navigate to `Chr1:4,114,500-4,174,000`.
- Turn on **Pan-gene presence/absence on Col-0, one row per accession**.
- Order the rows by listing accessions in `rows.sort`, those with _RPS5_ first.

```json session config=https://jbrowse.org/demos/arabidopsis_pangenes/config.json
{
  "defaultSession": {
    "name": "RPS5 presence/absence matrix",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "Col-0.6909",
        "loc": "Chr1:4,114,500-4,174,000",
        "tracks": [
          "Col-0.6909_pangenes",
          {
            "trackId": "pangenes_pav",
            "rows": {
              "field": "sample",
              "sort": [
                "Col-0.6909",
                "Sq-1",
                "TueWa1-2",
                "HSm",
                "Fly2-2",
                "T690",
                "IP-Ven-0",
                "Qar-8a",
                "Noveg-3",
                "Areeiro-1",
                "ET-86.4",
                "Rabacal-1",
                "Tnz-1",
                "10015",
                "KBS-Mac-74",
                "Stiav-1",
                "Nyl-7",
                "TRA-01",
                "Angit-1",
                "Lerik1-4",
                "IP-Cum-1",
                "IP-Pva-1",
                "IP-Gra-0",
                "35-1",
                "85-3",
                "Elh-2",
                "Taz-0"
              ]
            },
            "height": 420
          }
        ]
      }
    ]
  }
}
```

<Figure caption="Col-0's genes around RPS5 above a row per accession, dark where the accession has the gene. The lower rows lack both RPS5 and the small AT1G12211 beside it." src="/img/pangenes/rps5_matrix.png" />

The 13 rows without _RPS5_ are the 13 accessions whose assemblies lack it in
[](/docs/tutorials/pangenome_arabidopsis). Accession 10015 has a row here but no
assembly there.

## Stack four accessions along chromosome 5

We'll stack Col-0 and three accessions in a linear synteny view, keeping only
the ribbons of dispensable genes:

- Open **Add → Linear synteny view** and choose **Pan-genes, 1001G+ consensus
  annotation** under **Quick start**.
- Check Col-0.6909, Sq-1, Nyl-7 and Tnz-1, and click **Launch**.
- Navigate every row to `Chr5`.
- The session's `filter` keeps only the dispensable genes' ribbons.

```json session config=https://jbrowse.org/demos/arabidopsis_pangenes/config.json
{
  "defaultSession": {
    "name": "Chromosome 5 stack",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          { "assembly": "Col-0.6909", "loc": "Chr5" },
          { "assembly": "Sq-1", "loc": "Chr5" },
          { "assembly": "Nyl-7", "loc": "Chr5" },
          { "assembly": "Tnz-1", "loc": "Chr5" }
        ],
        "tracks": ["pangenes_1001g"],
        "encoding": {
          "color": {
            "field": "pangene",
            "scale": { "domain": ["dispensable"], "range": ["#e6550d"] }
          },
          "opacity": 0.9
        },
        "filter": [{ "field": "pangene", "equal": "dispensable" }],
        "legend": { "show": false },
        "collapseEmptyRows": true
      }
    ]
  }
}
```

<Figure caption="Chromosome 5 of Col-0, Sq-1, Nyl-7 and Tnz-1, one ribbon per dispensable gene. They are densest from about 10 to 16 Mb, around the chromosome's centromere." src="/img/pangenes/chr5_stack.png" />

## Reproduce it end to end

[`build_arabidopsis_pangenes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_arabidopsis_pangenes.sh)
does this for all 27 accessions and writes a `config.json`:

- Download each accession's consensus GFF3 and the chromosome sizes of its
  assembly.
- Join the 27 on their gene ids, with Col-0 as the anchor.
- Compress and index the table, the BEDs, the annotated GFF3s and the matrix.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_arabidopsis_pangenes.sh
bash build_arabidopsis_pangenes.sh
npx @jbrowse/cli@next create jbrowse2
cp -r arabidopsis_pangenes/* jbrowse2/
npx --yes serve jbrowse2   # then open the printed URL
```

## See also

- [](/docs/tutorials/syri_synteny)
- [](/docs/tutorials/pangenome_arabidopsis)
- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/config/mcscanblocksadapter)
- [](/docs/config/multiwaysyntenydisplay)
- [](/docs/config/linearmultirowfeaturedisplay)

## Citations

- Igolkina et al. (2025).
  [A comparison of 27 Arabidopsis thaliana genomes and the path toward an unbiased characterization of genetic polymorphism](https://doi.org/10.1038/s41588-025-02293-0)
- Tian et al. (2002).
  [Signature of balancing selection in Arabidopsis](https://doi.org/10.1073/pnas.172203599)
