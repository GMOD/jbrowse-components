---
title: Circular map of an organelle or plasmid
sidebar_label: Circular map (organelle or plasmid)
description:
  Draw a small circular genome as a ring from its NCBI accession, with its genes
  colored by type and split by strand
guide_category: Tutorials
tutorial_category: Genes & annotation
---

Plasmids, mitochondria and chloroplasts have circular genomes, usually drawn as
a ring with the genes along it. We'll draw the human mitochondrion from one
file, the GenBank record of its NCBI accession number. The same commands draw
any small circular genome that NCBI annotates.

<Figure src="/img/organelle_map/mito_ring.png" caption="The human mitochondrial genome as a ring, genes colored by type. The outer band is the forward strand and the inner band the reverse strand." />

## Prerequisites

- a JBrowse to open the sessions in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- [Node.js](https://nodejs.org/), which the JBrowse CLI runs on
- the [JBrowse CLI](/docs/cli), for `jbrowse add-assembly` and
  `jbrowse add-track`

<!-- BEGIN GENERATED TUTORIAL_INSTALL node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL node,jbrowse-cli -->

## The data

NC_012920.1 is the revised Cambridge Reference Sequence of the human
mitochondrion (Andrews et al. 1999). NCBI's GenBank record of it holds the
sequence and its genes.

| What it is                        | File                                                                                                                                |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| The sequence and its genes, 64 KB | [efetch.fcgi](https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=NC_012920.1&rettype=gbwithparts&retmode=text) |

## Download the genome

Set the accession once, and change it here to fetch your own organelle or
plasmid. Include the version (`.1`), which is part of the sequence's name:

```bash
ACC=NC_012920.1
```

Download its GenBank record:

```bash
# gbwithparts keeps the sequence in a long record, which gb can leave out
curl -o genome.gb "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=$ACC&rettype=gbwithparts&retmode=text"
```

Check two lines in `genome.gb`: the `LOCUS` line, which says the sequence is
circular, and the D-loop, the control region that crosses the origin:

```bash
grep -e '^LOCUS' -e 'D-loop' genome.gb
```

```text output
LOCUS       NC_012920              16569 bp    DNA     circular PRI 03-APR-2023
     D-loop          complement(join(16024..16569,1..576))
```

GenBank writes a feature that crosses the origin as a `join` of the part before
it and the part after. JBrowse draws the two as one feature, since the `LOCUS`
line says the sequence is circular. If yours says `linear`, as an assembler's or
Prokka's file can, list the sequence in the assembly's
[`circularRefNames`](/docs/tutorials/prokka_genbank#load-the-genome-and-the-genes).

## Load the genome and the genes

`genome.gb` is the assembly. The add-genome form has no field for
`geneticCodes`, so in JBrowse Desktop open the assembly from a
[CLI-built config.json](/docs/user_guides/desktop#open-a-folder-the-jbrowse-cli-built):

```json addassembly
{
  "name": "human_mito",
  "displayName": "Human mitochondrion (NC_012920.1)",
  "uri": "genome.gb",
  "geneticCodes": { "NC_012920.1": 2 }
}
```

- `geneticCodes` sets the code for the reference sequence track's six frames,
  here table 2, vertebrate mitochondrial.
- A gene's protein sequence uses the `/transl_table` of its CDS in the file,
  which is also 2 here.

For your own accession, put your sequence's name in `geneticCodes` and pick its
[NCBI genetic code](https://www.ncbi.nlm.nih.gov/Taxonomy/Utils/wprintgc.cgi)
(11 for a plastid or a bacterial plasmid).

`genome.gb` is also the gene track:

- `facet` gives each strand a band.
- `encoding.color` colors features by their GenBank type.
- `labels` takes the first attribute in the list that a feature has. The D-loop
  has no `gene`, `product` or `name`, so its label is its type.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "mito_genes",
  "name": "NCBI genes",
  "assemblyNames": ["human_mito"],
  "adapter": {
    "type": "GenbankAdapter",
    "uri": "genome.gb"
  },
  "displayDefaults": {
    "labels": {
      "name": "jexl:feature.gene || feature.product || feature.name || feature.type",
      "subfeatures": {
        "field": "jexl:feature.gene || feature.product || feature.name || feature.type"
      }
    },
    "facet": { "field": "strand" },
    "encoding": { "color": "type" },
    "height": 250
  }
}
```

## Open the genome as a circle

Open the assembly in a circular view with the gene track. The ring starts and
closes at position 1, with the sequence's name and length in the middle:

```json session config=test_data/human_mito/config.json
{
  "defaultSession": {
    "name": "Human mitochondrion as a circle",
    "views": [
      {
        "type": "CircularView",
        "assembly": "human_mito",
        "legend": { "show": true },
        "tracks": ["mito_genes"]
      }
    ]
  }
}
```

The track's menu, under **Tracks** in the circular view menu, also sets the
facet and color:

- **Strand** under **Group by** splits the ring into a section per strand
- **Color by → Attribute...** with `type` colors each feature by its GenBank
  type

The track's `height` sets how much of the circle's radius the track takes.

The result is the map at the top of the page. A line joins each name outside the
ruler to its feature, and _ND6_ is the only protein-coding gene in the inner
band.

## Reproduce it end to end

[`build_organelle_map.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_organelle_map.sh)
runs every step above. It:

- fetches the accession's GenBank record from NCBI
- writes a JBrowse with the record as the assembly and the gene track, and the
  circle as its default session

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_organelle_map.sh
bash build_organelle_map.sh                   # builds ./organelle_map_build/jbrowse2
npx --yes serve organelle_map_build/jbrowse2  # then open the printed URL
```

For another accession, such as a chloroplast, set the accession, genetic code
and names:

```bash
ACC=NC_000932.1 GENETIC_CODE=11 NAME=arabidopsis_chloroplast DISPLAY_NAME="Arabidopsis chloroplast (NC_000932.1)" bash build_organelle_map.sh chloroplast_build
npx --yes serve chloroplast_build/jbrowse2
```

## See also

- [](/docs/user_guides/circular_view)
- [](/docs/tutorials/hepatitis_b)
- [](/docs/tutorials/prokka_genbank)
- [](/docs/tutorials/new_genome)
- [](/docs/quickstart_web)

## External links

- [NC_012920.1 at NCBI](https://www.ncbi.nlm.nih.gov/nuccore/NC_012920.1)
- [The GenBank feature table](https://www.insdc.org/submitting-standards/feature-table/)

## Citations

- Andrews et al. (1999).
  [Reanalysis and revision of the Cambridge reference sequence for human mitochondrial DNA](https://doi.org/10.1038/13779)
