---
title: Overlapping genes in a circular virus
sidebar_label: Overlapping genes (hepatitis B)
description:
  Draw the hepatitis B virus from its GenBank record, lay its overlapping genes
  out across the origin, and read two proteins from the same bases
guide_category: Tutorials
tutorial_category: Genes & annotation
---

Hepatitis B virus fits four genes into 3,182 bases by overlapping them. Every
base codes for protein, and half of them code for two proteins at once. We'll
draw the genome as a ring, lay it out flat with its origin in the middle, and
zoom in to read two proteins off the same bases.

<Figure src="/img/hepatitis_b/ring.png" caption="The hepatitis B virus genome as a ring, colored by gene. P, the polymerase, overlaps the other three, and P and S cross the origin at the top." />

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

NC_003977.2 is NCBI's reference sequence of hepatitis B virus, strain ayw
(Galibert et al. 1979). Its GenBank record holds the sequence and its genes.

| What it is                        | File                                                                                                                                |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| The sequence and its genes, 16 KB | [efetch.fcgi](https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=NC_003977.2&rettype=gbwithparts&retmode=text) |

## Download the genome

Download the GenBank record. For another virus, put its accession after `id=`:

```bash
curl -o hbv.gb "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=NC_003977.2&rettype=gbwithparts&retmode=text"
```

List its coding sequences:

```bash
grep '^     CDS' hbv.gb
```

```text output
     CDS             join(2309..3182,1..1625)
     CDS             join(2850..3182,1..837)
     CDS             join(3174..3182,1..837)
     CDS             157..837
     CDS             1376..1840
     CDS             1816..2454
     CDS             1903..2454
```

The first three are written as a `join` of a part that ends at base 3,182 and a
part that starts at base 1. JBrowse draws each as one unbroken stretch, since
the record's `LOCUS` line says the genome is circular.

## Load the genome and the genes

`hbv.gb` is the assembly:

```json addassembly
{
  "name": "hbv",
  "displayName": "Hepatitis B virus (NC_003977.2)",
  "uri": "hbv.gb"
}
```

It is also the gene track:

- `filter` keeps genes and transcripts, and leaves out the record's notes of
  bases where another published sequence differs.
- `encoding.color` gives each gene a color.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hbv_genes",
  "name": "NCBI genes",
  "assemblyNames": ["hbv"],
  "adapter": {
    "type": "GenbankAdapter",
    "uri": "hbv.gb"
  },
  "displayDefaults": {
    "filter": ["geneLike"],
    "encoding": { "color": "gene" },
    "legend": { "show": false },
    "height": 250
  }
}
```

## Draw the genome as a ring

Open the assembly in a circular view with the gene track:

```json session config=test_data/hbv/config.json
{
  "defaultSession": {
    "name": "Hepatitis B virus as a circle",
    "views": [
      {
        "type": "CircularView",
        "assembly": "hbv",
        "legend": { "show": true },
        "tracks": ["hbv_genes"]
      }
    ]
  }
}
```

The ring is the figure at the top of the page. _S_ makes three envelope proteins
that start at different places and end at the same one, and _C_ makes two
proteins the same way.

The gray band is the pregenomic RNA (`pgRNA`), which the virus copies back into
DNA. It is 3,295 bases long, so it goes all the way round and covers bases 1,820
to 1,932 a second time. The ring draws those bases once.

## Lay the genes out across the origin

A linear view opens at base 1, which cuts _P_ and _S_ in two. Type two regions
in the location box to put the end of the sequence before its start:

```text
NC_003977.2:2300-3182 NC_003977.2:1-2299
```

```json session config=test_data/hbv/config.json
{
  "defaultSession": {
    "name": "Hepatitis B virus across its origin",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hbv",
        "loc": "NC_003977.2:2300-3182 NC_003977.2:1-2299",
        "tracks": ["hbv_genes"]
      }
    ]
  }
}
```

<Figure src="/img/hepatitis_b/across_origin.png" caption="The whole genome with its origin at the dark line. S lies inside P from end to end." />

_P_ and _S_ each draw as one gene across the origin. _X_ overlaps the end of
_P_, and _C_ overlaps the end of _X_ and the start of _P_.

## Read two proteins from the same bases

Two genes can share bases by reading them in different frames. To see the frames
of _P_ and _S_:

1. Type the 21 bases on each side of the origin in the location box:

   ```text
   NC_003977.2:3162-3182 NC_003977.2:1-21
   ```

2. Open the reference sequence track.
3. Turn on **Show → Show CDS reading frame colors** in the view menu.

```json session config=test_data/hbv/config.json
{
  "defaultSession": {
    "name": "Two reading frames at the hepatitis B origin",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hbv",
        "loc": "NC_003977.2:3162-3182 NC_003977.2:1-21",
        "translation": { "frame": true },
        "tracks": ["hbv-ReferenceSequenceTrack", "hbv_genes"]
      }
    ]
  }
}
```

<Figure src="/img/hepatitis_b/origin_codon.png" caption="The bases on each side of the origin. P and S read them one base apart, and the origin splits P's codon E292." />

- **Two frames:** the codons of _S_ start one base after those of _P_, so the
  same bases give the polymerase `H289 A290 V291` and the large envelope protein
  `M109 Q110 W111`.
- **A second start:** `M109` of the large envelope protein is also `M1` of the
  middle one, which starts nine bases before the origin.
- **A split codon:** the codon of `E292` in the polymerase is base 3,182 and
  bases 1 and 2, so a part of it draws on each side, in red.
- **Colors that change at the origin:** frames are counted from base 1, and
  3,182 is not a multiple of three, so each gene takes another color where the
  count starts over. Each gene matches the color of its row in the reference
  sequence track.

## See also

- [](/docs/tutorials/organelle_map)
- [](/docs/user_guides/gene_track)
- [](/docs/user_guides/sequence_track)
- [](/docs/user_guides/circular_view)

## External links

- [NC_003977.2 at NCBI](https://www.ncbi.nlm.nih.gov/nuccore/NC_003977.2)

## Citations

- Galibert et al. (1979).
  [Nucleotide sequence of the hepatitis B virus genome (subtype ayw) cloned in _E. coli_](https://doi.org/10.1038/281646a0)
