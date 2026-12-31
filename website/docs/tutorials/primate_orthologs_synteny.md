---
title: Synteny from gene symbols in RefSeq annotations (primates)
sidebar_label: Synteny (gene symbols)
description:
  Stack the great apes, a gibbon and a macaque under a human locus by joining
  their RefSeq annotations on the gene symbol, with no alignment
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

NCBI gives an orthologous gene the same symbol in every species it annotates, so
the gene names pair two genomes with no alignment. We join eight primate
annotations that way and look at the neighbourhood of _TP53_.

For bacteria, whose annotations need other settings, see
[](/docs/tutorials/ecoli_orthologs_synteny).

<Figure caption="The TP53 neighbourhood on human chr17 over seven other primates. A ribbon joins genes with the same symbol, blue where two lanes run opposite ways." src="/img/multiway_synteny/primate_tp53_lanes.png" />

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

The data are RefSeq annotations, fetched by accession: human, the six
telomere-to-telomere apes of Yoo et al. (2025) and the rhesus macaque.

The sessions below read
[our hosted copy](https://jbrowse.org/demos/primate_orthologs/config.json), so
you can follow them without these files.

| What it is                   | File                                                                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Human, GRCh38.p14            | [GCF_000001405.40_GRCh38.p14/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/405/GCF_000001405.40_GRCh38.p14/)                         |
| Chimpanzee                   | [GCF_028858775.2_NHGRI_mPanTro3-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/858/775/GCF_028858775.2_NHGRI_mPanTro3-v2.1_pri/) |
| Bonobo                       | [GCF_029289425.2_NHGRI_mPanPan1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/029/289/425/GCF_029289425.2_NHGRI_mPanPan1-v2.1_pri/) |
| Gorilla                      | [GCF_029281585.2_NHGRI_mGorGor1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/029/281/585/GCF_029281585.2_NHGRI_mGorGor1-v2.1_pri/) |
| Sumatran orangutan           | [GCF_028885655.2_NHGRI_mPonAbe1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/885/655/GCF_028885655.2_NHGRI_mPonAbe1-v2.1_pri/) |
| Bornean orangutan            | [GCF_028885625.2_NHGRI_mPonPyg2-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/885/625/GCF_028885625.2_NHGRI_mPonPyg2-v2.1_pri/) |
| Siamang                      | [GCF_028878055.3_NHGRI_mSymSyn1-v2.1_pri/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/028/878/055/GCF_028878055.3_NHGRI_mSymSyn1-v2.1_pri/) |
| Rhesus macaque, T2T-MMU8v2.0 | [GCF_049350105.2_T2T-MMU8v2.0/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/049/350/105/GCF_049350105.2_T2T-MMU8v2.0/)                       |

## Join the annotations on gene names {#an-ortholog-table-joined-on-gene-names}

An ortholog table in the `.blocks` format has a row per orthologous group, a
column per genome and a gene id in each cell. Human _TP53_ is also _TP53_ in
NCBI's chimpanzee and gorilla annotations, so the table is a join on the `Name`
attribute of each GFF3.

List the genomes, each with the name its column will take:

```bash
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
```

The join needs only the annotations. This downloads a GFF3 and a sequence report
per genome, 290 MB that unpacks to about 7 GB:

<!-- from: scripts/build_primate_orthologs.sh -->

```bash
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

This writes the table and a BED of each genome's protein-coding genes, and
prints the column order and how much of each column it filled:

<!-- from: scripts/build_primate_orthologs.sh -->

```bash
# --anchor names the genome whose genes are the rows; every other column is
# the ortholog of that gene, or a dot
orthologs2jbrowse symbols --anchor human -o primates.blocks \
  human=human.gff.gz chimp=chimp.gff.gz bonobo=bonobo.gff.gz gorilla=gorilla.gff.gz \
  sumatran=sumatran.gff.gz bornean=bornean.gff.gz siamang=siamang.gff.gz macaque=macaque.gff.gz
gzip -kf primates.blocks ./*.bed
```

The join ignores case and handles these cases:

- **A gene named with an NCBI `LOC` placeholder** is left out of the join.
- **A symbol shared by several genes in one genome** gets a row per copy, such
  as a pseudoautosomal gene annotated on both X and Y. Past four copies
  (`--max-copies`), that genome's cell is left empty.
- **Open reading frame genes** are spelled differently in the other primates
  (human _C1orf35_ is chimp _C1H1orf35_) and get the human spelling back.

## Load each genome and its genes

A lane draws genes and no sequence, so a genome needs only its chromosomes'
names and lengths, which the GFF3 header has. This adds each genome and its gene
track to a `config.json` in the current folder:

```bash
while read -r name acc; do
  gzip -dc $name.gff.gz | awk -v OFS='\t' \
    '$1 == "##sequence-region" && $2 ~ /^NC_/ {print $2, $4}' > $name.chrom.sizes
  jbrowse add-assembly $name.chrom.sizes --name $name --load inPlace
  jbrowse sort-gff $name.gff.gz | bgzip > $name.sorted.gff.gz
  tabix -p gff $name.sorted.gff.gz
  jbrowse add-track $name.sorted.gff.gz -a $name --trackId ${name}_genes \
    --name "$name genes" --load inPlace
done < genomes.txt
```

:::note If you are loading your own data

The commands above are all you need. To see the sequence as well, give
`jbrowse add-assembly` your genome's FASTA
([adding a genome](/docs/quickstart_web)).

If you are following along in our hosted copy, its genomes are hubs: ready-made
assemblies with gene tracks, which
[genomes.jbrowse.org](https://genomes.jbrowse.org) has for many published
genomes. Two things differ there:

- its genomes are named `hg38` and by accession, such as `GCF_028858775.2` for
  chimpanzee
- its chromosomes are `chr17`, where the GFF3s say `NC_000017.11`

`jbrowse add-assembly --genome GCF_028858775.2` adds a hub's assembly to a
config of yours.

:::

## Load the multi-genome ortholog track

One `SyntenyTrack` lists every genome. `genomeColumns` gives each table column's
genome and BED, in the order `orthologs2jbrowse symbols` printed.
`encoding.color` set to `cluster` colors each gene by its ortholog group
([color encodings](/docs/config_guides/mark_display)):

- A conserved gene is one color down the whole stack, and a lane missing it
  breaks the column.
- A gene in no group is grey.
- A key names the groups once the window holds few enough to list. Untick **Show
  → Show legend** in the track menu to hide it.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "primate_orthologs",
  "name": "Primate orthologs by gene symbol (8 genomes, RefSeq)",
  "assemblyNames": [
    "human",
    "chimp",
    "bonobo",
    "gorilla",
    "sumatran",
    "bornean",
    "siamang",
    "macaque"
  ],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "primates.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "human", "bedLocation": "human.bed.gz" },
      { "assemblyName": "chimp", "bedLocation": "chimp.bed.gz" },
      { "assemblyName": "bonobo", "bedLocation": "bonobo.bed.gz" },
      { "assemblyName": "gorilla", "bedLocation": "gorilla.bed.gz" },
      { "assemblyName": "sumatran", "bedLocation": "sumatran.bed.gz" },
      { "assemblyName": "bornean", "bedLocation": "bornean.bed.gz" },
      { "assemblyName": "siamang", "bedLocation": "siamang.bed.gz" },
      { "assemblyName": "macaque", "bedLocation": "macaque.bed.gz" }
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

In a linear genome view on human, the track draws a lane per primate, each in
that genome's coordinates:

- The
  [lane header](/docs/user_guides/multiway_synteny_display#reading-a-lane-header)
  names the chromosome and span, with `reversed vs` where the lane runs against
  human.
- Ribbons are colored by strand (**Color by → Strand**, under **Ribbons** on the
  track menu): red where the two lanes agree, blue where they run opposite ways.

This session opens the _TP53_ neighbourhood on the hosted copy, the figure at
the top of the page. In your own build, go to `NC_000017.11:7,400,000-7,700,000`
on `human`:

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

The siamang lane is drawn opposite, so its blue ribbons still run straight.

Where a genome has the window's genes on two contigs, the lane shows the contig
with more of them. To switch, pick **Show ⟨contig⟩ in this lane** on the header
menu.

Navigate to `chr17:34,000,000-38,000,000` on 17q, where the ribbons differ in
three ways:

- A band blue from end to end joins two lanes that run opposite ways across the
  whole window.
- A block colored unlike the rest of its band is inverted against it.
- A paler ribbon skips a lane that lacks its gene.

<Figure caption="17q over the other primates, ribbons colored by strand. The AATF to HNF1B block changes color against its neighbours at Sumatran orangutan, siamang and rhesus." src="/img/multiway_synteny/primate_chr17_inversions.png" />

## Reproduce it end to end

The script:

- downloads the eight annotations and keeps the genes on assembled chromosomes,
  so no lane has a gene on an unplaced scaffold
- joins them on gene symbol into one table anchored on human
- writes the config, taking each assembly and gene track from the genome's hub,
  and adds the ortholog track

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_primate_orthologs.sh
bash build_primate_orthologs.sh
```

## See also

- [](/docs/tutorials/ecoli_orthologs_synteny)
- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/hg38_vertebrates_synteny)

## External links

- NCBI Datasets: https://www.ncbi.nlm.nih.gov/datasets/

## Citations

- Yoo et al. (2025).
  [Complete sequencing of ape genomes](https://doi.org/10.1038/s41586-025-08816-3)
- O'Leary et al. (2016).
  [Reference sequence (RefSeq) database at NCBI: current status, taxonomic expansion, and functional annotation](https://doi.org/10.1093/nar/gkv1189)
