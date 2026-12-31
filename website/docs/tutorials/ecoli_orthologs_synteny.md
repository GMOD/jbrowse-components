---
title: Synteny from gene names in bacterial annotations (E. coli)
sidebar_label: Synteny (gene names, bacteria)
description:
  Join bacterial RefSeq annotations on their gene names, with no alignment, and
  compare the O-antigen genes of eight E. coli and Shigella strains
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

RefSeq gives the same gene the same name in most strains of a bacterium, so the
names pair the genes of many strains with no alignment. We join _E. coli_ and
_Shigella_ annotations that way and look at the O-antigen cluster, the genes
that build a strain's surface sugar chain.

<Figure caption="The O-antigen cluster on K-12 over seven strains of other serotypes. The genes left of gnd match from lane to lane, and the genes between gnd and the rfb genes differ." src="/img/multiway_synteny/ecoli_symbol_oantigen.png" />

## Prerequisites

- The
  [NCBI datasets CLI](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/command-line-tools/)
- htslib (`bgzip`, `tabix`)
- `unzip`
- `node`, for the [JBrowse CLI](/docs/cli)
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse)
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,datasets,orthologs2jbrowse,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib ncbi-datasets-cli nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install git+https://github.com/cmdcolin/orthologs2jbrowse
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,datasets,orthologs2jbrowse,node,jbrowse-cli -->

## The data

The commands use four RefSeq annotations, or a GFF3 per strain of your own. The
session at the end reads
[our hosted copy](https://jbrowse.org/demos/ecoli_orthologs/config.json) of 44
strains, whose accessions are in the [build script](#reproduce-it-end-to-end).

| What it is            | File                                                                                                            |
| --------------------- | --------------------------------------------------------------------------------------------------------------- |
| E. coli K-12 MG1655   | [GCF_000005845.2_ASM584v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/005/845/GCF_000005845.2_ASM584v2/) |
| E. coli O157:H7 Sakai | [GCF_000008865.2_ASM886v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/008/865/GCF_000008865.2_ASM886v2/) |
| E. coli CFT073        | [GCF_000007445.1_ASM744v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/007/445/GCF_000007445.1_ASM744v1/) |
| Shigella flexneri 301 | [GCF_000006925.2_ASM692v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/006/925/GCF_000006925.2_ASM692v2/) |

## Download the annotations and keep each chromosome

List the strains, each with the name its lane will take:

```bash
cat > strains.txt <<'END'
MG1655 GCF_000005845.2
Sakai GCF_000008865.2
CFT073 GCF_000007445.1
Sflexneri_301 GCF_000006925.2
END
cut -d' ' -f2 strains.txt > strain_accessions.txt
```

The join needs only the annotations:

<!-- from: scripts/build_ecoli_orthologs.sh -->

```bash
datasets download genome accession --inputfile strain_accessions.txt \
  --include gff3,seq-report --filename strains.zip
unzip -d ecoli strains.zip
```

Keep each strain's chromosome, and sort and index its GFF3 for the gene track:

```bash
while read -r name acc; do
  gff=ecoli/ncbi_dataset/data/$acc/genomic.gff
  # the longest sequence is the chromosome, and the others are plasmids
  awk -v OFS='\t' '$1 == "##sequence-region" {print $2, $4}' $gff |
    sort -k2,2nr | head -1 > $name.chrom.sizes
  awk 'NR == FNR {keep[$1]; next} !/^#/ && $1 in keep' $name.chrom.sizes $gff |
    sort -t $'\t' -k1,1 -k4,4n | bgzip > $name.gff.gz
  tabix -p gff $name.gff.gz
done < strains.txt
```

## Join the annotations on gene names

RefSeq's Prokaryotic Genome Annotation Pipeline (PGAP) writes a gene's locus tag
into its `Name` when it has no name for it, and those genes join nothing. Count
a strain's named genes first, since an annotation with few of them joins little:

<!-- from: scripts/build_ecoli_orthologs.sh -->

```bash
gzip -dc Sakai.gff.gz | awk -F'\t' '$3 == "gene" && $9 ~ /;gene=/' | wc -l
```

This writes the table, with a row per gene and a column per strain, and a BED of
each strain's genes:

<!-- from: scripts/build_ecoli_orthologs.sh -->

```bash
# --unnamed swaps the LOC pattern for the locus-tag shape PGAP falls back to,
# so a hypothetical protein joins nothing; --merge-cited joins a gene PGAP
# renamed to the gene it was annotated from; --pseudogenes keeps a gene NCBI
# writes as a pseudogene feature, such as K-12's wbbL
orthologs2jbrowse symbols --anchor MG1655 -o ecoli.blocks --unnamed '_RS[0-9]+$' --merge-cited --pseudogenes \
  MG1655=MG1655.gff.gz Sakai=Sakai.gff.gz CFT073=CFT073.gff.gz Sflexneri_301=Sflexneri_301.gff.gz
gzip -kf ecoli.blocks MG1655.bed Sakai.bed CFT073.bed Sflexneri_301.bed
```

PGAP notes on each CDS the protein it annotated the gene from, such as
`similar to AA sequence:RefSeq:NP_416533.1`, K-12's _gnd_. `--merge-cited` reads
that note to join _gnd_ to _gndA_, the name most strains have.

## Load the strains, their genes and the table

A lane draws no sequence, so a strain needs only the name and length in its
`.chrom.sizes`. This adds each strain and its gene track to a `config.json` in
the current folder:

```bash
while read -r name acc; do
  jbrowse add-assembly $name.chrom.sizes --name $name --load inPlace
  jbrowse add-track $name.gff.gz -a $name --trackId ${name}_genes \
    --name "$name genes" --load inPlace
done < strains.txt
```

The table loads as one synteny track. `genomeColumns` lists the strains in the
order of the join command, and `encoding.color` gives each group of matching
genes one color:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_orthologs",
  "name": "E. coli orthologs by gene name",
  "assemblyNames": ["MG1655", "Sakai", "CFT073", "Sflexneri_301"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "ecoli.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "MG1655", "bedLocation": "MG1655.bed.gz" },
      { "assemblyName": "Sakai", "bedLocation": "Sakai.bed.gz" },
      { "assemblyName": "CFT073", "bedLocation": "CFT073.bed.gz" },
      { "assemblyName": "Sflexneri_301", "bedLocation": "Sflexneri_301.bed.gz" }
    ]
  },
  "displays": [
    { "type": "MultiWaySyntenyDisplay", "encoding": { "color": "cluster" } }
  ]
}
```

## Compare the O-antigen genes across serotypes

The O-antigen cluster lies between _galF_ and _gnd_, and each serotype has a
different set of genes there. Go to `NC_000913.3:2,095,000-2,115,000` on
`MG1655` and turn on the track, or open eight of the 44 strains in the hosted
copy. This is the figure at the top of the page:

```json session config=https://jbrowse.org/demos/ecoli_orthologs/config.json
{
  "defaultSession": {
    "name": "The O-antigen cluster across eight serotypes",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "MG1655",
        "loc": "NC_000913.3:2,095,000-2,115,000",
        "tracks": [
          {
            "trackId": "ecoli_orthologs",
            "type": "MultiWaySyntenyDisplay",
            "rows": {
              "kept": [
                "MG1655",
                "Sakai",
                "CFT073",
                "UTI89",
                "APEC_O1",
                "E24377A",
                "IAI39",
                "Sflexneri_301"
              ]
            },
            "height": 560,
            "ribbons": {
              "encoding": { "color": { "value": "rgb(130,130,130)" } }
            }
          }
        ]
      }
    ]
  }
}
```

- **Colored genes** have a match in another strain. The genes left of _gnd_ run
  down every lane.
- **Grey genes** joined nothing: no other strain has them under that name, or
  PGAP gave them only a locus tag. Most lie inside the cluster.
- **The ribbons are grey** in this session, since strand color here mostly shows
  which way round each genome was deposited.

## Reproduce it end to end

The script builds the hosted copy of 44 strains:

- downloads each annotation and names its lane after the strain in the assembly
  report
- drops a genome the report lists as neither _E. coli_ nor _Shigella_, or that
  RefSeq no longer has as current
- keeps each genome's longest sequence as its chromosome, and sorts and indexes
  the GFF3
- joins the annotations with the flags above, and writes the config

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_orthologs.sh
bash build_ecoli_orthologs.sh
```

## See also

- [](/docs/tutorials/primate_orthologs_synteny)
- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/pangenome_ecoli)
- [](/docs/user_guides/multiway_synteny_display)

## Citations

- Li et al. (2021).
  [RefSeq: expanding the Prokaryotic Genome Annotation Pipeline reach with protein family model curation](https://doi.org/10.1093/nar/gkaa1105)
