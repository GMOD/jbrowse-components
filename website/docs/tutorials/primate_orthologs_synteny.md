---
title: Synteny from gene symbols in RefSeq annotations (primates, E. coli)
sidebar_label: Synteny (gene symbols)
description:
  Stack the great apes, a gibbon and a macaque under a human locus by joining
  their RefSeq annotations on the gene symbol, then run the same join over E.
  coli genomes
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

NCBI gives an orthologous gene the same symbol in every species it annotates, so
the gene names in two annotations already pair the genomes, with no alignment.
We join eight primate annotations that way and look at the neighbourhood of
_TP53_ in all of them at once. Bacterial annotations name fewer genes and rename
more, so the last section runs the same join on 44 _E. coli_ and _Shigella_
genomes.

<Figure caption="The TP53 neighbourhood on human chr17 over seven other primates. A ribbon joins genes with the same symbol, blue where two lanes run opposite ways." src="/img/multiway_synteny/primate_tp53_lanes.png" />

## Prerequisites

- The
  [NCBI datasets CLI](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/command-line-tools/)
- htslib (`bgzip`, `tabix`), for the E. coli genomes
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse)
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,datasets,orthologs2jbrowse -->

```bash
# Debian/Ubuntu
sudo apt install tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib ncbi-datasets-cli
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install git+https://github.com/cmdcolin/orthologs2jbrowse
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,datasets,orthologs2jbrowse -->

## The data

The data are the annotations and sequence reports of RefSeq assemblies, each
fetched by accession with the `datasets` CLI: the current human reference, the
six NHGRI telomere-to-telomere ape assemblies (Yoo et al. 2025) and the
telomere-to-telomere rhesus macaque. The E. coli section uses E. coli and
Shigella annotations anchored on K-12 MG1655, all pinned by accession in its
build script.

The sessions below read our hosted copies
([primates](https://jbrowse.org/demos/primate_orthologs/config.json),
[E. coli](https://jbrowse.org/demos/ecoli_orthologs/config.json)), so you can
follow them without these files. The track configs name the files the commands
below write.

| What it is                              | File                                                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Human, GRCh38.p14                       | [GCF_000001405.40_GRCh38.p14/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/405/GCF_000001405.40_GRCh38.p14/)                         |
| Chimpanzee                              | [GCF_028858775.2_NHGRI_mPanTro3-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/858/775/GCF_028858775.2_NHGRI_mPanTro3-v2.1_pri/) |
| Bonobo                                  | [GCF_029289425.2_NHGRI_mPanPan1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/029/289/425/GCF_029289425.2_NHGRI_mPanPan1-v2.1_pri/) |
| Gorilla                                 | [GCF_029281585.2_NHGRI_mGorGor1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/029/281/585/GCF_029281585.2_NHGRI_mGorGor1-v2.1_pri/) |
| Sumatran orangutan                      | [GCF_028885655.2_NHGRI_mPonAbe1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/885/655/GCF_028885655.2_NHGRI_mPonAbe1-v2.1_pri/) |
| Bornean orangutan                       | [GCF_028885625.2_NHGRI_mPonPyg2-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/885/625/GCF_028885625.2_NHGRI_mPonPyg2-v2.1_pri/) |
| Siamang                                 | [GCF_028878055.3_NHGRI_mSymSyn1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/878/055/GCF_028878055.3_NHGRI_mSymSyn1-v2.1_pri/) |
| Rhesus macaque, T2T-MMU8v2.0            | [GCF_049350105.2_T2T-MMU8v2.0/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/049/350/105/GCF_049350105.2_T2T-MMU8v2.0/)                       |
| E. coli K-12 MG1655, the E. coli anchor | [GCF_000005845.2_ASM584v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/005/845/GCF_000005845.2_ASM584v2/)                               |

## Join the annotations on gene names {#an-ortholog-table-joined-on-gene-names}

An ortholog table in the `.blocks` shape has one row per orthologous group, one
column per genome and a gene id in each cell. NCBI's eukaryotic annotation
pipeline names a gene after its ortholog, so human _TP53_ is chimpanzee _TP53_
and gorilla _TP53_, and for genomes it annotated the table is a join on the
`Name` attribute of each GFF3.

The join needs only the annotations. This downloads a GFF3 and a sequence report
per genome, 290 MB that unpacks to about 7 GB:

<!-- from: scripts/build_primate_orthologs.sh -->

```bash
# the name each column will take and the genome's RefSeq accession
cat > genomes.txt <<'END'
human GCF_000001405.40
chimp GCF_028858775.2
bonobo GCF_029289425.2
gorilla GCF_029281585.2
sumatran GCF_028885655.2
bornean GCF_028885625.2
siamang GCF_028878055.3
macaque GCF_049350105.2
END
cut -d' ' -f2 genomes.txt > accessions.txt
datasets download genome accession --inputfile accessions.txt \
  --include gff3,seq-report --filename genomes.zip
unzip genomes.zip
```

Compress each genome's GFF3 under its column name:

```bash
# NC_ keeps the chromosomes; human's alternate loci repeat genes, which would
# give IRF7 two rows and leave human out of the row of VPS52, a gene with six
# more copies there
while read -r name acc; do
  awk '/^#/ || /^NC_/' ncbi_dataset/data/$acc/genomic.gff | gzip > $name.gff.gz
done < genomes.txt
```

`orthologs2jbrowse symbols` reads each GFF3 once, writes a BED of its
protein-coding genes and the table, and prints the column order it used:

<!-- from: scripts/build_primate_orthologs.sh -->

```bash
# --anchor names the genome whose genes are the rows; every other column is
# the ortholog of that gene, or a dot
orthologs2jbrowse symbols --anchor human -o primates.blocks \
  human=human.gff.gz chimp=chimp.gff.gz bonobo=bonobo.gff.gz gorilla=gorilla.gff.gz \
  sumatran=sumatran.gff.gz bornean=bornean.gff.gz siamang=siamang.gff.gz macaque=macaque.gff.gz
gzip -kf primates.blocks ./*.bed
```

`orthologs2jbrowse symbols` joins on the case-folded symbol and handles these
cases:

- **A gene named with an NCBI `LOC` placeholder** is left out of the join.
- **A symbol shared by several genes in one genome** gets a row per copy, such
  as a pseudoautosomal gene annotated on both X and Y. Past four copies
  (`--max-copies`), that genome's cell is left empty.
- **Open reading frame genes** are spelled differently in the apes (human
  _C1orf35_ is chimp _C1H1orf35_), and `orthologs2jbrowse symbols` maps that
  spelling back to the human symbol.

`orthologs2jbrowse symbols` prints how much of each column it filled.

## Set up each lane's assembly from its hub

Each genome is also a hub on [genomes.jbrowse.org](https://genomes.jbrowse.org).
A hub's `config.json` holds a whole JBrowse assembly: the 2bit sequence, an
alias table that resolves the `NC_` names in the BEDs, and the NCBI RefSeq
genes. The assembly entry and gene track of each lane come from its hub, so the
ortholog table is the one file built here:

```bash
# a GenArk hub path is the accession cut into threes
curl -fO https://jbrowse.org/hubs/genark/GCF/028/858/775/GCF_028858775.2/config.json
```

Copy the hub's `assemblies` entry into your own config. The build also makes
these changes:

- `chromSizes` and the alias table are relative paths in the hub, so they become
  full URLs.
- `displayName` is the lane's label.
- `aliases` lets a session say `chimp`.

```json
{
  "name": "GCF_028858775.2",
  "displayName": "Chimpanzee (NHGRI_mPanTro3-v2.1)",
  "aliases": ["chimp"],
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_028858775.2-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/028/858/775/GCF_028858775.2/GCF_028858775.2.2bit",
      "chromSizes": "https://jbrowse.org/hubs/genark/GCF/028/858/775/GCF_028858775.2/GCF_028858775.2.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://jbrowse.org/hubs/genark/GCF/028/858/775/GCF_028858775.2/GCF_028858775.2.chromAlias.txt"
    }
  }
}
```

`refNameColumnHeaderName` makes the UCSC names canonical, so the lane headers
read `chr19`. Human is the exception: UCSC serves GRCh38 as `hg38` with no
GenArk hub, so the human lane is [hg38](https://genomes.jbrowse.org/ucsc/hg38/):

```json addassembly genome=hg38
{
  "name": "hg38",
  "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz",
  "refNameAliases": {
    "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
  },
  "cytobands": "https://jbrowse.org/genomes/GRCh38/cytoBand.txt"
}
```

Each lane's gene models come from a gene track on that lane's assembly, here the
hub's NCBI RefSeq track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "GCF_028858775.2-ncbiRefSeq",
  "name": "NCBI RefSeq - RefSeq All",
  "assemblyNames": ["GCF_028858775.2"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/028/858/775/GCF_028858775.2/bbi/GCF_028858775.2_NHGRI_mPanTro3-v2.1_pri.ncbiRefSeq.bb",
    "aggregateField": "name2"
  }
}
```

## Load the multi-genome ortholog track

One `SyntenyTrack` lists every assembly, and `genomeColumns` holds one entry per
table column, its genome and its BED, in the order `orthologs2jbrowse symbols`
printed. In [grammar-of-graphics](/docs/config_guides/mark_display) terms, the
display's `encoding.color` is a color scale, and the `cluster` field maps each
gene's ortholog group, named by its gene symbol, to a color:

- A conserved gene is one color down the whole stack, and a lane missing it
  breaks the column.
- A gene in no group is grey.
- A key naming the groups appears in the top right once the window holds few
  enough to list. Untick **Show → Show legend** in the track menu to hide it.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "primate_orthologs",
  "name": "Primate orthologs by gene symbol (8 genomes, RefSeq)",
  "assemblyNames": [
    "hg38",
    "GCF_028858775.2",
    "GCF_029289425.2",
    "GCF_029281585.2",
    "GCF_028885655.2",
    "GCF_028885625.2",
    "GCF_028878055.3",
    "GCF_049350105.2"
  ],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "primates.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "hg38", "bedLocation": "human.bed.gz" },
      { "assemblyName": "GCF_028858775.2", "bedLocation": "chimp.bed.gz" },
      { "assemblyName": "GCF_029289425.2", "bedLocation": "bonobo.bed.gz" },
      { "assemblyName": "GCF_029281585.2", "bedLocation": "gorilla.bed.gz" },
      { "assemblyName": "GCF_028885655.2", "bedLocation": "sumatran.bed.gz" },
      { "assemblyName": "GCF_028885625.2", "bedLocation": "bornean.bed.gz" },
      { "assemblyName": "GCF_028878055.3", "bedLocation": "siamang.bed.gz" },
      { "assemblyName": "GCF_049350105.2", "bedLocation": "macaque.bed.gz" }
    ]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "encoding": { "color": "cluster" }
    }
  ]
}
```

## Read a window across the primate lanes

In a linear genome view on human, the track draws a lane per primate under the
human axis, each in that genome's coordinates. Each lane's header names the
chromosome and span, with `reversed vs` where the lane runs against human
([lane headers](/docs/user_guides/multiway_synteny_display#reading-a-lane-header)).
The ribbons are colored by strand by default (**Color by → Strand**, under
**Ribbons** on the track menu), so each ribbon shows whether its two lanes agree
in orientation. The session below opens the _TP53_ neighbourhood:

```json session config=https://jbrowse.org/demos/primate_orthologs/config.json
{
  "defaultSession": {
    "name": "TP53 neighbourhood across eight primates",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hg38",
        "loc": "chr17:7,400,000-7,700,000",
        "tracks": [
          {
            "trackId": "primate_orthologs",
            "type": "MultiWaySyntenyDisplay",
            "height": 620
          }
        ]
      }
    ]
  }
}
```

The session draws the figure at the top of the page. The siamang lane is drawn
opposite, so its blue ribbons still run straight.

Where a genome has the window's genes on two contigs, the track shows the contig
with more of them in its lane and names the other in the lane header, and **Show
⟨contig⟩ in this lane** on the header menu switches the lane to that other
contig.

Navigate to `chr17:34,000,000-38,000,000` on 17q. In a band that is blue from
end to end, the two lanes run opposite ways across the whole window. A block
colored unlike the rest of its band is inverted against it, and a paler ribbon
skips a lane that lacks its gene:

<Figure caption="17q over the other primates, ribbons colored by strand. The AATF to HNF1B block changes color against its neighbours at the orangutans and at rhesus." src="/img/multiway_synteny/primate_chr17_inversions.png" />

## Rebuild the join over E. coli annotations {#e-coli}

The bacterial route starts the same way, here with four of the strains:

<!-- from: scripts/build_ecoli_orthologs.sh -->

```bash
cat > strains.txt <<'END'
MG1655 GCF_000005845.2
Sakai GCF_000008865.2
CFT073 GCF_000007445.1
Sflexneri_301 GCF_000006925.2
END
cut -d' ' -f2 strains.txt > strain_accessions.txt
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

RefSeq's Prokaryotic Genome Annotation Pipeline (PGAP) writes a gene's locus tag
into its `Name` when it has no symbol. Some annotations have locus tags alone
and join nothing, so count a strain's named genes first:

<!-- from: scripts/build_ecoli_orthologs.sh -->

```bash
gzip -dc strain.gff.gz | awk -F'\t' '$3 == "gene" && $9 ~ /;gene=/' | wc -l
```

The join is the same command with three flags for PGAP:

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

PGAP writes on each CDS the protein it annotated the gene from
(`similar to AA sequence:RefSeq:NP_416533.1`, the K-12 _gnd_ protein), and
`--merge-cited` reads that note to join K-12's _gnd_ to the _gndA_ most strains
have.

A lane draws no sequence, so a strain's assembly needs only the name and length
in its `.chrom.sizes`:

```json addassembly
{ "name": "MG1655", "uri": "MG1655.chrom.sizes" }
```

Its gene track reads the indexed GFF3:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "MG1655_genes",
  "name": "MG1655 genes (RefSeq)",
  "assemblyNames": ["MG1655"],
  "adapter": { "type": "Gff3TabixAdapter", "uri": "MG1655.gff.gz" }
}
```

The `SyntenyTrack` is the primate one with `ecoli.blocks.gz`, the strain names
and their BEDs.

The O-antigen cluster between _galF_ and _gnd_ holds the genes that build a
strain's surface sugar chain, a different set in each serotype. The session
opens it on the hosted config, which has every strain, with `rows.kept` picking
K-12 and seven strains of other serotypes and the ribbons grey, since their
strand color here mostly shows which way each genome was deposited:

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

<Figure caption="The O-antigen cluster on K-12 over seven strains of other serotypes. The genes left of gnd match from lane to lane, and the genes between gnd and the rfb genes differ." src="/img/multiway_synteny/ecoli_symbol_oantigen.png" />

## Reproduce it end to end

The primate script needs the tools under [Prerequisites](#prerequisites) and
works in three steps:

- Download the eight annotations and sequence reports, and keep the genes on the
  assembled chromosomes each report names, so no lane has a gene on an unplaced
  scaffold.
- Join the annotations on gene symbol into one table anchored on human.
- Write the config from each genome's hub entry and gene track, plus the
  ortholog track.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_primate_orthologs.sh
bash build_primate_orthologs.sh
```

The E. coli script also needs htslib, and works in three steps:

- Download each genome's annotation, sequence report and assembly report, name
  each lane after the report's strain field, and drop a genome whose report
  lists it as neither _E. coli_ nor _Shigella_.
- Keep each genome's longest sequence as its chromosome, so a lane follows one
  contig and no plasmid, and sort and index the GFF3 as in the
  [web quickstart](/docs/quickstart_web).
- Join the annotations on gene symbol with the PGAP flags, and write the config.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_orthologs.sh
bash build_ecoli_orthologs.sh
```

## See also

- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/hg38_vertebrates_synteny)
- [](/docs/tutorials/pangenome_ecoli)

## External links

- NCBI Datasets: https://www.ncbi.nlm.nih.gov/datasets/

## Citations

- Yoo et al. (2025).
  [Complete sequencing of ape genomes](https://doi.org/10.1038/s41586-025-08816-3)
- Li et al. (2021).
  [RefSeq: expanding the Prokaryotic Genome Annotation Pipeline reach with protein family model curation](https://doi.org/10.1093/nar/gkaa1105)
- O'Leary et al. (2016).
  [Reference sequence (RefSeq) database at NCBI: current status, taxonomic expansion, and functional annotation](https://doi.org/10.1093/nar/gkv1189)
