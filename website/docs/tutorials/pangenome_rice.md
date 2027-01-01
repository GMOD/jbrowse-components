---
title: 'Rice pangenome: from a missing piece to a short plant'
sidebar_label: Pangenome (rice)
description:
  Find the Green Revolution deletion in rice assemblies, trace a seed-width scan
  to three alleles of one gene, and open the insertion behind phosphorus
  tolerance
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

The Green Revolution's short rice has a piece missing from one gene. _SD1_ makes
an enzyme for gibberellin, the hormone that lengthens the stem.

- **IR64**, a semi-dwarf
  ([Mackill and Khush 2018](https://doi.org/10.1186/s12284-018-0208-3)), lacks a
  stretch from the middle of the gene's first exon to the start of its second.
- **Kasalath**, a tall landrace, has the whole gene, and grows about a third
  shorter when _SD1_ is knocked out
  ([Hu et al. 2019](https://doi.org/10.1038/s41598-019-55757-9)).

<Figure caption="SD1, in red, in three rice assemblies. A gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/rice_rows_sd1.png" />

We find this deletion in rice assemblies, cultivated, weedy and wild, along with
two more variants breeders have tracked:

- deletions upstream of the grain-width gene _qSW5_
- the _Pup1_ insertion, which lets some varieties grow in phosphorus-poor soil

`minigraph` aligned the assemblies into a graph on AGIS-1.0, the
telomere-to-telomere assembly of the japonica variety Nipponbare. The graph
track draws its bubbles, the places where the assemblies' sequences split and
rejoin. A callset lists each assembly's allele at each bubble, one VCF column
per assembly.

Nipponbare has the derived allele at some of these loci, so the callset shows
the ancestral allele there as an insertion.

We:

- sort the callset by genotype at _SD1_, and tell three grain-width alleles
  apart at _qSW5_
- load a seed-width association scan, and a diversity panel's genotypes colored
  by seed width
- color the 3K Rice Genomes by _qSW5_ allele, over an LD triangle
- open the _Pup1_ insertion as lanes, one per assembly, on the track that also
  draws the figure above
- load the tracks in your own JBrowse, and build them from the NCBI assemblies

The [rice graph page](https://genomes.jbrowse.org/pangenomes/rice) launches the
JBrowse 5 development build until JBrowse 5 ships.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin, for the `GraphTrack` below. It needs JBrowse 5,
  which until release is the
  [development build](https://jbrowse.org/code/jb2/main/). The
  [rice graph page](https://genomes.jbrowse.org/pangenomes/rice) already loads
  the plugin; in your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store)
- to build the graph and the callset:
  [`minigraph`](https://github.com/lh3/minigraph), the `k8` JavaScript shell
  that runs minigraph's `mgutils` scripts, bcftools, htslib (`bgzip`, `tabix`),
  gfatools, [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix),
  [`seqtk`](https://github.com/lh3/seqtk) and NCBI's `datasets`
- to build the lanes: `minimap2`,
  [Liftoff](https://github.com/agshumate/Liftoff),
  [`miniprot`](https://github.com/lh3/miniprot) and the `jbrowse` CLI
- to load a scan or a panel of your own: htslib (`bgzip`, `tabix`)

<!-- BEGIN GENERATED TUTORIAL_INSTALL minigraph,k8,bcftools,htslib,gfatools,gfa-to-tabix@6.9.0+,seqtk,datasets,minimap2,liftoff,miniprot,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix seqtk minimap2 miniprot nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minigraph k8 bcftools htslib \
  gfatools seqtk ncbi-datasets-cli minimap2 liftoff miniprot nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 6.9.0 or later
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL minigraph,k8,bcftools,htslib,gfatools,gfa-to-tabix@6.9.0+,seqtk,datasets,minimap2,liftoff,miniprot,node,jbrowse-cli -->

## The data

The reference is AGIS-1.0 (GCF_034140825.1) from UCSC GenArk, and the assemblies
are NCBI GenBank records, listed with their accessions in the
[README](https://jbrowse.org/demos/rice_pangenome/README.txt) beside the files.

The track configs below read the files by URL. To use your own assemblies, see
[Build the rice graph](#build-the-rice-graph),
[Make the callset](#make-the-callset) and [Make the lanes](#make-the-lanes). For
your own scan or panel, each grain-width step gives the file format it reads.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                    | File                                                                                                                                                                        |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AGIS-1.0, as 2bit                                                                             | [GCF_034140825.1.2bit](https://genome-browser.s3.amazonaws.com/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.2bit)                                                   |
| The graph, as rGFA                                                                            | [rice-agis1-minigraph.rgfa.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.rgfa.gz)                                                                       |
| Each assembly's walk through the graph, filed by its place on AGIS-1.0                        | [rice-agis1-minigraph.parted.Nipponbare.walks.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.parted.Nipponbare.walks.gz)                                 |
| Each assembly's walk without its changes under 1,000 bp, for wide views                       | [rice-agis1-minigraph.parted.Nipponbare.walks.gz.paths.events.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.parted.Nipponbare.walks.gz.paths.events.gz) |
| Bubbles, where the assemblies' paths split and rejoin                                         | [rice-agis1-minigraph.bubbles.bed.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.bubbles.bed.gz)                                                         |
| The callset, each assembly's allele at every bubble                                           | [rice-agis1-minigraph.vcf.gz](https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.vcf.gz)                                                                         |
| The lanes, each assembly aligned to the one above it                                          | [rice-agis1-minigraph.lanes.pif.gz](https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.lanes.pif.gz)                                                       |
| Kasalath's genes, lifted from AGIS-1.0, and PSTOL1                                            | [rice-agis1-minigraph.Kasalath.genes.gff3.gz](https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.Kasalath.genes.gff3.gz)                                   |
| The seed-width scan of the 44K panel (Zhao et al. 2011), one line per SNP, lifted to AGIS-1.0 | [rice_gwas.seedwidth.bed.gz](https://jbrowse.org/demos/rice/rice_gwas.seedwidth.bed.gz)                                                                                     |
| The 44K panel's genotypes at qSW5                                                             | [rice_gwas.rdp1.vcf.gz](https://jbrowse.org/demos/rice/rice_gwas.rdp1.vcf.gz)                                                                                               |
| The 44K panel's samples table: subpopulation and seed width                                   | [rice_gwas.rdp1_samples.tsv](https://jbrowse.org/demos/rice/rice_gwas.rdp1_samples.tsv)                                                                                     |
| The 3K Rice Genomes' SNPs at qSW5                                                             | [rice_gse5.3k.vcf.gz](https://jbrowse.org/demos/rice/rice_gse5.3k.vcf.gz)                                                                                                   |
| The 3K samples table: subpopulation and each accession's qSW5 allele                          | [rice_gse5.3k_samples.tsv](https://jbrowse.org/demos/rice/rice_gse5.3k_samples.tsv)                                                                                         |
| LD (r²) between the 3K indica SNPs and alleles at qSW5                                        | [rice_gse5.ld.gz](https://jbrowse.org/demos/rice/rice_gse5.ld.gz)                                                                                                           |

</details>

## Open SD1 on the rice graph page

To see the graph in the figures, open
[this tutorial's config at SD1](https://jbrowse.org/code/jb2/main/?config=test_data/graphgenomeview/pangenome_rice.json&assembly=GCF_034140825.1&loc=chr1:39,002,696-39,025,818&tracks=GCF_034140825.1-ncbiRefSeq,rice_pangenome_vcf,rice_minigraph_walks),
which already has the callset, and skip the two steps below.

The rice graph page opens AGIS-1.0 with its RefSeq genes and a
[Minigraph-Cactus graph](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_rice_pangenome_cactus.sh)
of the same panel, a different graph from the `minigraph` one built here. To
start from it:

- Open the [rice graph page](https://genomes.jbrowse.org/pangenomes/rice/), type
  `sd1` in its **Gene or region** box, press **Show**, then press **Open in
  JBrowse**.
- Add the callset below to the session JBrowse opens.

The callset has a record for each bubble where AGIS-1.0's own call is the
reference allele, and one haploid genotype per assembly. Its alleles are
symbolic (`<X:1>`, `<X:2>`), and `ALEN` lists their lengths, the reference's
first. The display config:

- `rows.field: "haplotype"` draws one row per assembly. A site's commonest
  alternate allele is blue and any other red, or each allele has its own color
  when one multiallelic site is the only one in view
- `encoding.color` compares `ALEN`'s two lengths at a site with one alternate
  allele, and paints a shorter allele orange, a deletion, and a longer one
  purple, an insertion. A site with several alternate alleles returns no color
  and keeps its blue and red
- `records.labels.name.show: false` hides each record's ID, which names the
  bubble's end segments
- `records.labels.description` labels each record with its allele lengths. The
  share of assemblies with an alternate allele follows

```json addtrack loc=chr1:39,008,001-39,020,000
{
  "type": "VariantTrack",
  "trackId": "rice_pangenome_vcf",
  "name": "Rice pangenome callset",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.vcf.gz"
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": { "field": "haplotype" },
      "encoding": {
        "color": {
          "field": "jexl:feature.ALT[1] ? '' : feature.INFO.ALEN[1] < feature.INFO.ALEN[0] ? '#ff7f00' : '#800080'",
          "scale": {
            "type": "identity",
            "domain": ["#ff7f00", "#800080"],
            "names": ["Deletion", "Insertion"]
          },
          "legend": { "title": "Against AGIS-1.0" }
        }
      },
      "records": {
        "labels": {
          "name": { "show": false },
          "description": "jexl:join(', ', feature.INFO.ALEN) + ' bp'"
        }
      }
    }
  ]
}
```

:::note Reading the callset

- **SNPs and short indels are left out.** `minigraph` adds sequence only where
  an assembly departs from the graph for 50 bp or more (`-L`), so the records
  are structural variants.
- **Near-identical alleles stay separate.** An allele is the list of segments a
  walk takes through the bubble, so two lists that differ by one short segment
  are two alleles, like the two 39 bp alleles at _Pup1_ below.
- **Build order matters.** Each assembly is aligned to the graph built so far,
  so another order can split a bubble differently.

:::

## Sort the callset by genotype at SD1

_SD1_ encodes an oxidase of gibberellin biosynthesis. Monna et al. (2002) found
that the allele from the Taiwanese variety Dee-geo-woo-gen, sd1-d, is a 383 bp
deletion that starts in the middle of exon 1 and shifts the frame. RefSeq names
_SD1_ by its gene ID, LOC4325003:

- Type `chr1:39,008,001-39,020,000` into the location box.
- Right-click the 383 bp record in the callset and pick **Sort rows by genotype
  here**, which moves the assemblies with the deletion to the top.
- In the graph track's menu, open **Graph settings...** and set **Bubble
  spread** to **Compress lengths**, so the kb and bp segments fit one pane.

<Figure caption="SD1 (LOC4325003) with one row per assembly, sorted at the 383 bp record. Orange rows at the top have the sd1-d deletion. The taller orange column at the left is another deletion, of 237 bp. In the graph below, the arc marked 383 bp skips the deleted segment." src="/img/pangenome/rice_sd1.png" />

## Tell three grain-width alleles apart at qSW5

A deletion upstream of the grain-width gene _qSW5_ (_GW5_, LOC4338011) lowers
its expression and widens the grain. Lee et al. (2015) distinguished three
alleles:

- Kasalath's, with no deletion
- an indica allele, with a 950 bp deletion
- Nipponbare's, with a 1,212 bp deletion

AGIS-1.0 has the 1,212 bp deletion, so the other two are alternate alleles of
one callset record. The record's label gives the length left in each: 504 bp in
AGIS-1.0, 1,715 bp with no deletion and 766 bp with the 950 bp one.

- Type `chr5:5,374,001-5,390,000` into the location box.
- Right-click the record at `chr5:5,379,833` and pick **Sort rows by genotype
  here**.

<Figure caption="qSW5 (LOC4338011) with the callset sorted at the record upstream of the gene: blue rows have no deletion, red rows the 950 bp deletion and grey rows AGIS-1.0's 1,212 bp deletion. In the graph below, the 950 bp deletion is the 766 bp loop." src="/img/pangenome/rice_qsw5.png" />

## Load the seed-width scan as a Manhattan track

An association scan finds the same locus from the trait. Zhao et al. (2011)
scanned seed width in 413 accessions of the Rice Diversity Panel 1, genotyped on
a 44K SNP array.

Their p-values are published on IRGSP-1.0, another assembly of Nipponbare, so
the build script lifts each SNP to AGIS-1.0.

The scan is a BED-like table, one line per SNP, with a `-log10(p)` column for
the whole panel and one for each subpopulation. A SNP with `.` in a column has
no p-value there. The track skips it, and counts those it skipped in its corner:

```text
#chrom  start  end    name       score  strand  neg_log_pvalue  indica  aus  temperate_japonica  tropical_japonica
chr1    18548  18549  id1000001  .      .       0.2345          0.2791  .    .                   0.9978
```

A table of your own needs the first three columns and a score column, sorted by
position, compressed with `bgzip` and indexed with `tabix`:

<!-- from: scripts/build_rice_gwas.sh -->

```bash
# the # header line sorts first under LC_ALL=C, and names the score columns
LC_ALL=C sort -k1,1 -k2,2n scan.bed | bgzip > scan.bed.gz
# -C: a CSI index, which the track configs below name with "csi": true
tabix -C -p bed scan.bed.gz
```

A `GWASTrack` draws one score column as a Manhattan plot
([GWAS track guide](/docs/config_guides/gwas_track)). The whole panel's column
is `neg_log_pvalue`, the adapter's default; `scoreColumn` picks the indica scan
from the same file:

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "rice_gwas_seedwidth",
  "name": "Seed width scan, 44K panel (Zhao et al. 2011)",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "GWASAdapter",
    "uri": "https://jbrowse.org/demos/rice/rice_gwas.seedwidth.bed.gz",
    "csi": true
  }
}
```

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "rice_gwas_seedwidth_indica",
  "name": "Seed width scan, indica only (Zhao et al. 2011)",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "GWASAdapter",
    "uri": "https://jbrowse.org/demos/rice/rice_gwas.seedwidth.bed.gz",
    "csi": true,
    "scoreColumn": "indica"
  }
}
```

Open both scans over the twelve chromosomes: type
`chr1 chr2 chr3 chr4 chr5 chr6 chr7 chr8 chr9 chr10 chr11 chr12` into the
location box.

<Figure caption="The seed-width scans of the whole 44K panel (top) and of its indica accessions (bottom) over the twelve chromosomes. Both peak highest at qSW5 on chr5, shaded." src="/img/pangenome/rice_seedwidth_scan.png" />

## Color the 44K panel's genotypes by seed width at qSW5

The panel's genotypes show which accessions have which allele under the peak.
They come from two files:

- a VCF of the panel's SNPs at _qSW5_
- a samples table with each accession's subpopulation and seed width, binned
  into four classes. The first column, `name`, matches the VCF's sample IDs, and
  every other column becomes a row attribute

```text
name  label           country  subpopulation  seed_width_mm  seed_width
1     Agostano        Italy    TEJ            3.685183333    3.4-4.0 mm
3     Ai-Chiao-Hong   China    IND            2.951458333    2.6-3.0 mm
```

A VCF of your own needs `bgzip` and an index:

<!-- from: scripts/build_rice_gwas.sh -->

```bash
bgzip panel.vcf
tabix -C -p vcf panel.vcf.gz
```

In the track config:

- `samplesTsvLocation` reads the samples table
- `facet` splits the rows into one band per subpopulation
- `rows.color` tints each row by its seed-width class
- `variantLayout: "columns"` gives each SNP an equal-width column, so the 44K's
  sparse SNPs fill the window

```json addtrack loc=chr5:5,180,001-5,600,000
{
  "type": "VariantTrack",
  "trackId": "rice_gwas_rdp1",
  "name": "44K panel genotypes at qSW5, by subpopulation and seed width",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/rice/rice_gwas.rdp1.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/rice/rice_gwas.rdp1_samples.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "facet": {
        "field": "subpopulation",
        "sort": ["IND", "AUS", "TRJ", "TEJ", "AROMATIC", "ADMIX"]
      },
      "rows": {
        "color": {
          "field": "seed_width",
          "scale": {
            "domain": ["2.2-2.6 mm", "2.6-3.0 mm", "3.0-3.4 mm", "3.4-4.0 mm"],
            "range": ["#fed976", "#fd8d3c", "#e31a1c", "#800026"]
          }
        }
      },
      "variantLayout": "columns"
    }
  ]
}
```

To tint the rows by another column, pick it from the track menu, as in **Color
by → Subpopulation**. <!-- menu-path-ok -->

Open the indica scan over the panel at `chr5:5,370,001-5,400,000`, where the
scan's lead SNP, chr5:5,384,075, is the panel's only SNP:

- Right-click the panel's column and pick **Sort rows by genotype here**.

<Figure caption="The 44K panel at the indica scan's lead SNP, one row per accession in bands by subpopulation. The strip at the left is seed width, darker for wider. In the indica band (IND), accessions with the alternate allele, blue, have wider seeds than those with the reference, grey." src="/img/pangenome/rice_qsw5_panel.png" />

<Tour name="pangenome_rice/sort_by_lead_snp" caption="Sort the accessions yourself, with each step pointed out in JBrowse." />

## Color the 3K Rice Genomes by their qSW5 allele

The 3K Rice Genomes resequenced 3,024 accessions, enough to call _qSW5_ alleles
from the reads. Duan et al. (2017), who named the gene _GSE5_, describe three:

- **GSE5** has no deletion
- **DEL1+IN1** pairs the 950 bp deletion with a 367 bp insertion further along
- **DEL2** is the 1,212 bp deletion

`build_rice_gse5_haplotypes.sh` aligns each accession's reads to each allele and
writes the call into the samples table's `GW5/GSE5 haplotype` column. The VCF
holds the 3K's own SNPs.

`rows.color` colors the three alleles. `scale.unknown` paints every other call,
such as an insertion without its deletion, grey under **Other** in the legend:

```json addtrack loc=chr5:5,374,001-5,392,000
{
  "type": "VariantTrack",
  "trackId": "rice_gse5_3k",
  "name": "3K Rice Genomes at qSW5, by subpopulation and qSW5 allele",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/rice/rice_gse5.3k.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/rice/rice_gse5.3k_samples.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "facet": {
        "field": "subpopulation",
        "sort": [
          "XI-1A",
          "XI-1B",
          "XI-2",
          "XI-3",
          "XI-adm",
          "cA (Aus)",
          "cB (Bas)",
          "GJ-trp",
          "GJ-sbtrp",
          "GJ-tmp",
          "GJ-adm",
          "admix"
        ]
      },
      "rows": {
        "color": {
          "field": "GW5/GSE5 haplotype",
          "scale": {
            "domain": ["GSE5", "DEL1+IN1", "DEL2"],
            "range": ["#00b894", "#f47230", "#6a4ce2"],
            "unknown": "#c8c8c8"
          }
        }
      },
      "records": { "labels": { "name": { "show": false } }, "height": 40 },
      "variantLayout": "columns"
    }
  ]
}
```

An LD triangle over the 3K's indica accessions shows which SNPs travel with the
alleles. The table is PLINK's `--r2` output with the alleles entered as
variants, so `DEL1` and `IN1` have columns of their own. `44K_lead_id5002721` is
the 3K SNP at the indica scan's highest point:

```json addtrack
{
  "type": "LDTrack",
  "trackId": "rice_gse5_ld",
  "name": "LD at qSW5, 3K indica (r²)",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "PlinkLDTabixAdapter",
    "uri": "https://jbrowse.org/demos/rice/rice_gse5.ld.gz",
    "csi": true
  },
  "displayDefaults": {
    "variantLayout": "columns",
    "legend": { "show": true },
    "labels": { "name": { "show": true } },
    "connectors": { "height": 90 }
  }
}
```

Open the genes, the 3K rows and the LD triangle at `chr5:5,374,001-5,392,000`:

- Right-click the 3K record at chr5:5,384,075, the 44K lead SNP, and pick **Sort
  rows by genotype here**.

<Figure caption="The 3K Rice Genomes at qSW5, tinted by allele at the left and sorted at the 44K lead SNP, over an LD triangle of the indica accessions. In every indica band, rows with the lead's alt allele, mostly DEL1+IN1 (orange), sort above those with GSE5 (green)." src="/img/pangenome/rice_gse5_3k.png" />

The lead SNP's r² is 0.73 with DEL1 and 0.87 with IN1.

The build script writes each allele's share of the called accessions to
`rice_gse5.freq.tsv`, shown here beside Duan et al.'s. The table leaves out the
admixed groups (XI-adm and GJ-adm) and accessions with mixed calls. Other calls
make up the rest of each row:

| Group                       | Called | GSE5 (%) | DEL1+IN1 (%) | DEL2 (%) |
| --------------------------- | ------ | -------- | ------------ | -------- |
| 3K indica                   | 1,138  | 51.5     | 43.2         | 0.6      |
| Duan et al. (2017) indica   | 141    | 48.2     | 46.1         | 5.7      |
| 3K temperate japonica       | 279    | 12.5     | 1.1          | 80.3     |
| 3K japonica, all            | 759    | 36.0     | 5.9          | 45.8     |
| Duan et al. (2017) japonica | 91     | 11.0     | 7.7          | 81.3     |

## Open the Pup1 insertion as lanes

Kasalath's _Pup1_ locus, for tolerance of phosphorus-poor soil, holds the
protein kinase gene _PSTOL1_. The gene is absent from the reference genome and
from other phosphorus-starvation-intolerant modern varieties (Gamuyao et al.
2012). It lies in an insertion of about 90 kb that Nipponbare lacks (Heuer et
al. 2009).

The callset has one record at the insertion point. Its alleles are the
reference's 39 bp, a second 39 bp sequence, and insertions of 46 to 89 kb.

We'll open the insertion as lanes, one assembly per lane, each in its own
coordinates and with its own genes. This tutorial's config already has the lanes
and their assemblies. Elsewhere, load each assembly from its chromosome sizes,
and its genes as a track, built as in [Make the lanes](#make-the-lanes):

```json addassembly
{
  "name": "IR64",
  "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.IR64.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_lane_genes_IR64",
  "name": "IR64 genes (AGIS-1.0 RefSeq lifted over by Liftoff, and PSTOL1)",
  "assemblyNames": ["IR64"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.IR64.genes.gff3.gz",
    "csi": true
  }
}
```

```json addassembly
{
  "name": "Kasalath",
  "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.Kasalath.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_lane_genes_Kasalath",
  "name": "Kasalath genes (AGIS-1.0 RefSeq lifted over by Liftoff, and PSTOL1)",
  "assemblyNames": ["Kasalath"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.Kasalath.genes.gff3.gz",
    "csi": true
  }
}
```

```json addassembly
{
  "name": "PI653432",
  "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.PI653432.chrom.sizes"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_lane_genes_PI653432",
  "name": "PI653432 genes (AGIS-1.0 RefSeq lifted over by Liftoff, and PSTOL1)",
  "assemblyNames": ["PI653432"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.PI653432.genes.gff3.gz",
    "csi": true
  }
}
```

The lanes track reads `minimap2` alignments:

- Each assembly is aligned to AGIS-1.0, which places its lane under the window,
  and to the assembly above it, which gives the ribbons between the two lanes.
- The `PIFAdapter` reads every pair from one indexed PAF, whose sequence names
  (`Kasalath#1#chr12`) name each assembly.
- `assemblyNameToPanSN` maps AGIS-1.0 to its name there, `Nipponbare`.
- `rows.sort` gives the lane order.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "rice_lanes",
  "name": "Rice assemblies as lanes, aligned to AGIS-1.0 and to the lane above",
  "assemblyNames": ["GCF_034140825.1", "IR64", "Kasalath", "PI653432"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome_lanes/rice-agis1-minigraph.lanes.pif.gz",
    "csi": true,
    "assemblyNameToPanSN": { "GCF_034140825.1": "Nipponbare" }
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "rows": { "sort": ["IR64", "Kasalath", "PI653432"] }
    }
  ]
}
```

To open the insertion:

- Type `chr12:15,760,001-15,980,000` into the location box.
- Turn on **Rice assemblies as lanes, aligned to AGIS-1.0 and to the lane
  above** in the track selector, and turn off the graph and gene tracks: the
  lanes' top row draws AGIS-1.0's genes.

<Figure caption="Pup1 with IR64, Kasalath and PI653432 as lanes under AGIS-1.0. PSTOL1 is in the Kasalath and PI653432 lanes, inside a stretch of Kasalath with almost no ribbons to IR64. IR64 and AGIS-1.0 lack the gene." src="/img/pangenome/rice_pup1.png" />

## Load the genome, the graph and the bubbles in your own JBrowse

The assembly comes from the GenArk hub, and the graph and bubbles are this
tutorial's `minigraph` files. The rice graph page reads its Minigraph-Cactus
graph from `rice-agis1-mc.*` beside them.

The hub's alias table maps the RefSeq names (`NC_089035.1`) to the graph's
names, `chr1` to `chr12`. `refNameColumnHeaderName` makes the view show `chr1`:

```json
{
  "name": "GCF_034140825.1",
  "displayName": "Japanese rice (2023)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_034140825.1-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://genome-browser.s3.amazonaws.com/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.2bit",
      "chromSizes": "https://genome-browser.s3.amazonaws.com/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://genome-browser.s3.amazonaws.com/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.chromAlias.txt"
    }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "GCF_034140825.1-ncbiRefSeq",
  "name": "NCBI RefSeq genes (AGIS-1.0)",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://genome-browser.s3.amazonaws.com/hubs/GCF/034/140/825/GCF_034140825.1/bbi/GCF_034140825.1_ASM3414082v1.ncbiRefSeq.bb",
    "aggregateField": "name2"
  }
}
```

The graph track draws these genes too, outlining each exon in gold along the
reference's path, with the gene's name beside it.

The graph track reads the [walk file](#make-the-walk-file), which lists each
assembly's route through the graph:

- `walksUri` is the file's full address without `.walks.gz`. For a file beside
  `config.json`, replace it with
  `"walksLocation": { "uri": "rice-agis1-minigraph.parted.Nipponbare.walks.gz" }`
  and
  `"walksIndex": { "uri": "rice-agis1-minigraph.parted.Nipponbare.walks.gz.idx" }`
- `eventsLocation` names a file made [from the walk file](#make-the-walk-file):
  each assembly's route without its changes under 1,000 bp. The track draws a
  view wider than 5 Mb from it, up to a whole chromosome. Yours is
  `rice.Nipponbare.walks.gz.events.gz`
- `assemblyNameToPanSN` maps the assembly to `Nipponbare#1`, the prefix of the
  reference's sequences in the graph (`Nipponbare#1#chr1`)

Swap them for your own build's:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "rice_minigraph_walks",
  "name": "Rice assemblies through the pangenome, read from the walk file",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.parted.Nipponbare",
    "eventsLocation": {
      "uri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.parted.Nipponbare.walks.gz.paths.events.gz"
    },
    "assemblyNameToPanSN": { "GCF_034140825.1": "Nipponbare#1" }
  }
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "rice_minigraph_bubbles",
  "name": "Rice pangenome bubbles",
  "assemblyNames": ["GCF_034140825.1"],
  "adapter": {
    "type": "MinigraphBubbleAdapter",
    "uri": "https://jbrowse.org/demos/rice_pangenome/rice-agis1-minigraph.bubbles.bed.gz",
    "csi": true,
    "assemblyNameToPanSN": { "GCF_034140825.1": "Nipponbare" }
  }
}
```

## Build the rice graph

We'll first rename each assembly's sequences to PanSN,
`sample#haplotype#contig`, so the graph's segments name the assembly they came
from:

```bash
# prefix every sequence name in IR64.fa with IR64#1#
sed 's/^>/>IR64#1#/' IR64.fa > IR64.pansn.fa
```

JBrowse and the callset strip the reference's prefix, and the names left
(`chr1`) must be sequence names or aliases of the JBrowse assembly. The build
script renames from each assembly's NCBI sequence report, so every assembly has
`chr1` to `chr12`.

One `minigraph` run takes every assembly's chromosomes. The reference goes
first, so that its segments take rank 0, the earliest build order:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -xggs: incremental graph construction, adding each genome in turn
# -c: base-level alignment, which minigraph recommends for graph generation
minigraph -cxggs -t 8 Nipponbare.pansn.fa SL001.pansn.fa ... Wuyunjing8.pansn.fa > rice.rgfa
```

The later steps read the graph bgzipped:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -k: keep rice.rgfa beside rice.rgfa.gz
bgzip -k rice.rgfa
```

The bubbles track reads gfatools' bubbles:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
gfatools bubble rice.rgfa | sort -k1,1 -k2,2n | bgzip > rice.bubbles.bed.gz
tabix -C -p bed rice.bubbles.bed.gz
```

## Make the callset

The graph's rGFA has no path lines, so the callset comes from mapping each
assembly back onto the graph. `minigraph --call` writes the walk one assembly
takes through every bubble. Run it once per assembly, including the reference,
whose call becomes allele 0:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -c: base-level alignment, which --call reads
# -xasm: the assembly-to-graph preset
# --call: one line per bubble, in the same order for every assembly
minigraph -cxasm --call -t 8 rice.rgfa.gz IR64.pansn.fa > IR64.call.bed
```

Two scripts in minigraph's
[`misc/`](https://github.com/lh3/minigraph/tree/master/misc) folder merge the
calls into a VCF. The bioconda package leaves them out, so fetch them at the
revision the hosted callset was built with:

```bash
MGUTILS=https://raw.githubusercontent.com/lh3/minigraph/2f569ebe3071fcb242f1bf0eabbb917941b47239/misc
curl -fsSL -o mgutils.js "$MGUTILS/mgutils.js"
curl -fsSL -o mgutils-es6.js "$MGUTILS/mgutils-es6.js"
```

`merge2vcf` copies the `##` lines of its input into the VCF header. We'll put
these in `header.txt`:

- a `##contig` line per reference chromosome
- the `END` and `AN` tags, which `merge2vcf` writes without declaring. Without
  them, `bcftools view -s` stops on "Undefined tags in the header"

`ref.chrom.sizes` lists each reference chromosome's name, as the VCF spells it,
and its length:

```bash
# from the reference's FASTA before the PanSN rename, its sequences named chr1
#   to chr12 as in the graph
awk '/^>/ { if (n) print n "\t" len; n = substr($1, 2); len = 0; next }
  { len += length($0) } END { print n "\t" len }' Nipponbare.fa > ref.chrom.sizes
```

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
{
  awk '{ printf "##contig=<ID=%s,length=%d>\n", $1, $2 }' ref.chrom.sizes
  echo '##INFO=<ID=END,Number=1,Type=Integer,Description="End of the bubble">'
  echo '##INFO=<ID=AN,Number=1,Type=Integer,Description="Number of called alleles">'
} > header.txt
```

`mgutils.js merge` pastes the call files into one row per bubble, behind the
header:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# samples.txt: one name per line, in the order of the call files, the
#   reference's first
# sed: drop the PanSN prefix on the graph's sequence names, so CHROM is chr1
paste Nipponbare.call.bed IR64.call.bed Kasalath.call.bed \
  | k8 mgutils.js merge -s samples.txt - \
  | sed 's/^Nipponbare#1#//' | cat header.txt - > merged.bed
```

`mgutils-es6.js merge2vcf` turns that into the VCF, with the reference's column
as allele 0:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -r0: the first column is the reference
# -a: the most alternate alleles a record lists, here one per assembly; a
#   smaller cap merges the rarer alleles into the last one
# annotate --set-id: the bubble's end segments as the record ID
# view -i: keep the records where the reference's own call is allele 0
# view -s ^Nipponbare: drop the reference's own column
k8 mgutils-es6.js merge2vcf -r0 -a "$(wc -l < samples.txt)" merged.bed \
  | bcftools annotate --set-id '%INFO/VS%INFO/VE' -Ou \
  | bcftools view -i 'GT[0]="ref"' -Ou \
  | bcftools view -s ^Nipponbare -Ou \
  | bcftools sort -Oz -o rice.vcf.gz
tabix -p vcf rice.vcf.gz
```

## Make the walk file

The walk file comes from mapping each assembly onto the graph once more. `--vc`
writes each alignment's path as segment ids, and `gfa-to-tabix from-gaf` turns
each alignment into one walk, which ends where the alignment does.

An insertion or deletion of 50 bp or more that only the alignment has is added
to the walk file's graph, an insertion as a node with a length and no bases.

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# --vc: the path as segment ids, which from-gaf reads
minigraph -cxasm --vc -t 8 rice.rgfa.gz IR64.pansn.fa > IR64.gaf
# the gaps in the assemblies, runs of 10 N or more
seqtk gap -l 10 IR64.pansn.fa > gaps.bed
seqtk gap -l 10 Kasalath.pansn.fa >> gaps.bed
# one GAF per assembly, the reference left out: its walk comes from the
# rGFA's own tags
gfa-to-tabix from-gaf rice.rgfa.gz IR64.gaf Kasalath.gaf --gaps gaps.bed -o walks.gfa.gz
# --walks: write rice.Nipponbare.walks.gz and its index, in AGIS-1.0's
#   coordinates
gfa-to-tabix walks.gfa.gz --walks --refs Nipponbare --gaps gaps.bed -o rice
# events: write rice.Nipponbare.walks.gz.events.gz and its index, each
#   assembly's route without its changes under 1,000 bp, for wide views
gfa-to-tabix events rice.Nipponbare.walks.gz
```

A run of N is a gap in an assembly, and an insertion or deletion beside one says
nothing about the strain. With `--gaps`, a walk stops there and the walk file
marks the gap. If `gaps.bed` comes out empty, leave both `--gaps` out.

## Make the lanes

Each lane's assembly is aligned to AGIS-1.0 and to the assembly above it. PanSN
names let one indexed PAF hold every pair. We align chromosome to chromosome,
since a whole-genome asm20 run outgrew 24 GB:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# one FASTA per chromosome, named for the part after #1#: IR64.chr1.fa
for name in IR64 Kasalath; do
  awk -v d=$name '/^>/ { if (f) close(f); f = d "." substr($1, index($1, "#1#") + 3) ".fa" } { print > f }' \
    $name.pansn.fa
done
# --eqx: =/X CIGAR operations, which the lanes draw mismatches from
for chrom in chr{1..12}; do
  minimap2 -cx asm20 --eqx -t 8 IR64.$chrom.fa Kasalath.$chrom.fa
done > IR64.Kasalath.paf
```

Do the same for AGIS-1.0 against each lane, and for each lane against the one
above it, five pairs in all here. `jbrowse make-pif` indexes the pairs, each one
under both of its assemblies:

```bash
cat Nipponbare.IR64.paf Nipponbare.Kasalath.paf IR64.Kasalath.paf \
  Nipponbare.PI653432.paf Kasalath.PI653432.paf > lanes.paf
jbrowse make-pif lanes.paf --out rice.lanes.pif.gz --csi
```

NCBI does not annotate these assemblies, so Liftoff places AGIS-1.0's RefSeq
genes on each one. `Nipponbare.fa` and `Kasalath.fa` are the FASTAs without the
PanSN prefix, and `Nipponbare.gff` is the RefSeq GFF with its sequences renamed
to `chr1` to `chr12`, as in the script:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
# -chroms: a file of chr1,chr1 lines, so each chromosome's genes are lifted onto
#   the same chromosome only
liftoff -g Nipponbare.gff -o Kasalath.liftoff.gff3 -u Kasalath.unmapped.txt \
  -p 8 -chroms chroms.txt Kasalath.fa Nipponbare.fa
```

AGIS-1.0 lacks _PSTOL1_, so `miniprot` aligns Kasalath's PSTOL1 protein (GenBank
BAK26566.1, named OsPupK46-2 there) to each assembly instead. An assembly
without the gene still gets a hit, on a related kinase, so keep only hits 90%
identical or more:

<!-- from: scripts/build_rice_pangenome.sh -->

```bash
curl -o PSTOL1.faa "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=protein&id=BAK26566.1&rettype=fasta&retmode=text"
# --gff: the hits as GFF3 mRNA and CDS lines
# --outs=0.8: only hits scoring 80% of the best
# awk: each kept hit under a gene named PSTOL1, which the lane labels
miniprot -t 8 --gff --outs=0.8 Kasalath.fa PSTOL1.faa |
  awk -F'\t' -v OFS='\t' '
    $3 == "mRNA" {
      keep = match($9, /Identity=[0-9.]+/) && +substr($9, RSTART + 9, RLENGTH - 9) >= 0.9
      if (!keep) next
      gene = "PSTOL1-" ++n
      print $1, "miniprot", "gene", $4, $5, $6, $7, ".", "ID=" gene ";Name=PSTOL1"
      sub(/^ID=[^;]+/, "&;Parent=" gene ";Name=PSTOL1", $9)
      print
    }
    $3 == "CDS" && keep { print }' > Kasalath.pstol1.gff3
```

The two GFF3 files, sorted and indexed, are the lane's gene track:

```bash
cat Kasalath.liftoff.gff3 Kasalath.pstol1.gff3 > Kasalath.genes.gff3
jbrowse sort-gff Kasalath.genes.gff3 | bgzip > Kasalath.genes.gff3.gz
tabix -C -p gff Kasalath.genes.gff3.gz
```

## Reproduce it end to end

[`build_rice_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_rice_pangenome.sh)
builds the graph, callset, walk file and lanes. It needs Linux, for GNU tools,
and most of a day:

- `minigraph` took 5.5 hours on 8 threads to build the graph
- each assembly's call loads the graph's index, 16 to 19 GB of RAM.
  `CALL_MAX_GB` (24 by default) caps that memory, and a call that outgrows it
  stops the script with an error

The script:

- downloads the assemblies and their sequence reports from NCBI, and keeps each
  one's chromosomes, renamed to PanSN
- builds the graph and its bubbles, and stops if the segment names or ids are
  wrong or the rank-0 segments are not AGIS-1.0's full chromosomes
- maps each assembly back onto the graph for the callset, and again for the walk
  file
- aligns the lanes, and places AGIS-1.0's genes and PSTOL1 on them

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_rice_pangenome.sh
bash build_rice_pangenome.sh rice_pangenome   # writes ./rice_pangenome/
```

Point each track's `uri` at the files it writes to open your own run.

Two more scripts build the grain-width tracks, with the tools in
[`rice_gwas.environment.yml`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/rice_gwas.environment.yml).
[`build_rice_gwas.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_rice_gwas.sh):

- aligns IRGSP-1.0 to AGIS-1.0 chromosome by chromosome, for a chain between
  them
- fetches the 44K scan's p-values, the panel's genotypes and phenotypes, and the
  3K's SNPs at _qSW5_ with Wang et al. (2018)'s subpopulations
- writes the scan table, the two VCFs and their samples tables, lifted to
  AGIS-1.0

[`build_rice_gse5_haplotypes.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_rice_gse5_haplotypes.sh)
then:

- fetches each 3K accession's reads over _qSW5_ from the public BAMs, about
  3,000 range requests in all
- calls each accession's allele, and checks the calls against the reads spanning
  each deletion's junction
- writes the samples table, the allele shares and the LD table

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/rice_gwas.environment.yml
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_rice_gwas.sh
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_rice_gse5_haplotypes.sh
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/plot_rice_gse5_shares.py
micromamba create -y -f rice_gwas.environment.yml
micromamba run -n rice-gwas bash build_rice_gwas.sh rice_gwas   # writes ./rice_gwas/
JOBS=8 micromamba run -n rice-gwas bash build_rice_gse5_haplotypes.sh rice_gwas
```

## See also

- [](/docs/tutorials/pangenome_fly)
- [](/docs/tutorials/pangenome_tomato)
- [](/docs/tutorials/pangenome_cattle)
- [](/docs/tutorials/pangenome_prepare_graph)
- [](/docs/tutorials/pangenome_celegans)

## Citations

- Li et al. (2020).
  [The design and construction of reference pangenome graphs with minigraph](https://doi.org/10.1186/s13059-020-02168-z)
- Monna et al. (2002).
  [Positional cloning of rice semidwarfing gene, sd-1: rice "green revolution gene" encodes a mutant enzyme involved in gibberellin synthesis](https://doi.org/10.1093/dnares/9.1.11)
- Lee et al. (2015).
  [Influence of multi-gene allele combinations on grain size of rice and development of a regression equation model to predict grain parameters](https://doi.org/10.1186/s12284-015-0066-1)
- Zhao et al. (2011).
  [Genome-wide association mapping reveals a rich genetic architecture of complex traits in Oryza sativa](https://doi.org/10.1038/ncomms1467)
- Duan et al. (2017).
  [Natural variation in the promoter of GSE5 contributes to grain size diversity in rice](https://doi.org/10.1016/j.molp.2017.03.009)
- Wang et al. (2018).
  [Genomic variation in 3,010 diverse accessions of Asian cultivated rice](https://doi.org/10.1038/s41586-018-0063-9)
- Gamuyao et al. (2012).
  [The protein kinase Pstol1 from traditional rice confers tolerance of phosphorus deficiency](https://doi.org/10.1038/nature11346)
- Heuer et al. (2009).
  [Comparative sequence analyses of the major quantitative trait locus phosphorus uptake 1 (Pup1) reveal a complex genetic structure](https://doi.org/10.1111/j.1467-7652.2009.00415.x)
