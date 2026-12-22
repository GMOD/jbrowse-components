---
title: LD across an inversion (mosquitoes)
sidebar_label: LD at an inversion (mosquitoes)
description:
  Read precomputed PLINK LD over an inversion, and load the same inversion
  genotyped per mosquito
guide_category: Tutorials
tutorial_category: Population genomics
---

<!-- ld_human and ld_mosquitoes stay two pages: the mosquito inversion is past
what live LD computation reaches. -->

The 2La chromosomal inversion of the malaria mosquito _Anopheles gambiae_
suppresses crossing over between the inverted and standard arrangements, so
linkage disequilibrium (LD, the correlation between variants) runs across it as
one block in a population where both arrangements segregate. PLINK writes every
pair of variants, so the variants are thinned to a grid first. On arm 2L in
Cameroon and Gabon, we:

- load a thinned PLINK r² table for each population as an LD track
- load the inversion as one structural-variant record, genotyped per mosquito,
  and facet the rows by karyotype from a sample sheet
- open the whole arm with each population's LD track over its karyotype rows

## Prerequisites

- a JBrowse to paste the tracks into ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- [PLINK 2.0](https://www.cog-genomics.org/plink/2.0/) (`plink2`)
- htslib (`bgzip`, `tabix`)
- `curl`
- `python3`
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,node,jbrowse-cli,plink2 -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib nodejs plink2
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,node,jbrowse-cli,plink2 -->

## The data

Ag1000G phase 2 AR1
([Anopheles gambiae 1000 Genomes Consortium 2020](https://doi.org/10.1101/gr.262790.120)).

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) starts from small
extracts of the haplotypes, hosted on jbrowse.org, and with `FROM_RELEASE=1`
rebuilds the extracts from the files below. The PLINK steps take your own VCF in
place of the Ag1000G slice.

| What it is                                                                                                                                                                          | File                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| The phased haplotypes and their sample list for chromosome arm 2L, which the commands subset to one population at a time                                                            | [shapeit/](https://ngs.sanger.ac.uk/production/ag1000g/phase2/AR1/haplotypes/main/shapeit/)                    |
| The sample metadata the population lists come from, `CMgam` (Cameroon) and `GAgam` (Gabon)                                                                                          | [samples.meta.txt](https://ngs.sanger.ac.uk/production/ag1000g/phase2/AR1/samples/samples.meta.txt)            |
| The 2La tag SNPs, whose allele marks which arrangement a chromosome has, which each mosquito's karyotype is scored from ([Love et al. 2019](https://doi.org/10.1534/g3.119.400445)) | [2La_targets.txt](https://raw.githubusercontent.com/rrlove/compkaryo/master/compkaryo/targets/2La_targets.txt) |

## Load the anoGam3 assembly and genes

The Ag1000G calls are on the AgamP4 reference, whose arms 2L, 2R, 3L, 3R and X
have the same sequence as UCSC's anoGam3 (AgamP3), so the tracks go on anoGam3.
The
[anoGam3 page on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/anoGam3/)
opens that assembly with its Ensembl gene track, ready for the tracks below. On
another JBrowse, load the hub's assembly:

```json
{
  "name": "anoGam3",
  "displayName": "A. gambiae (anoGam3)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "anoGam3-refseq",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/anoGam3/bigZips/anoGam3.2bit",
      "chromSizes": "https://jbrowse.org/ucsc/anoGam3/anoGam3.chrom.sizes"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "uri": "https://jbrowse.org/ucsc/anoGam3/anoGam3.chromAlias.txt"
    }
  },
  "circularRefNames": ["chrM"],
  "geneticCodes": { "chrM": 5 }
}
```

The LD table and the inversion calls name the arm `2L`, and the alias table maps
that to anoGam3's `chr2L`. The gene track is the hub's too:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "anoGam3-ensGene",
  "name": "Ensembl Genes",
  "assemblyNames": ["anoGam3"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "https://jbrowse.org/ucsc/anoGam3/ensGene.gff.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/anoGam3/ensGene.gff.gz.csi"
      }
    }
  }
}
```

## Precompute 2L LD with PLINK

JBrowse draws LD from a precomputed table: PLINK correlates the variants and
[`PlinkLDTabixAdapter`](/docs/config/plinkldtabixadapter) reads its output.
PLINK reads a binary fileset, so we first convert the common variants' phased
VCF with `--double-id`, which sets each family id to the sample id. The build
script writes `common.vcf` from the SHAPEIT haplotypes when run with
`FROM_RELEASE=1`, and otherwise downloads the converted fileset:

<!-- from: scripts/build_ag1000g_ld.sh -->

```bash
plink2 --vcf common.vcf --double-id --allow-extra-chr --make-bed --out common
```

Then we thin the variants, correlate them and index the table. `keep.CMgam.txt`
lists the Cameroon samples in two tab-separated columns of the same sample id,
the family/individual pair plink asks for:

```bash
awk -F'\t' '$3=="CMgam"{print $1"\t"$1}' samples.meta.txt | sort -u > keep.CMgam.txt
```

<!-- from: scripts/build_ag1000g_ld.sh -->

```bash
# the display uploads n(n-1)/2 cells, and a thinned grid across an arm already
# reaches screen resolution, so keep roughly one variant per 50 kb
# the awk reads the position from variant ids shaped like 2L_<pos>
plink2 --bfile common --allow-extra-chr --keep keep.CMgam.txt --maf 0.2 \
  --chr 2L --write-snplist --out sel
awk -F'_' -v g=50000 '{p=$2+0; if (p >= nxt) {print $0; nxt = p + g}}' \
  sel.snplist > grid.snplist

# --r2-phased estimates r2 from haplotype frequencies, the statistic the
# display draws
# dprimeabs adds D' as a magnitude, the form the display reads
# --ld-window-r2 0 keeps the uncorrelated pairs
# PLINK 1.9 spells the pair `--r2 dprime`, with the columns at the same offsets
plink2 --bfile common --allow-extra-chr --keep keep.CMgam.txt \
  --extract grid.snplist \
  --r2-phased cols=chrom,pos,id,dprimeabs \
  --ld-window 999999 --ld-window-kb 1000000 --ld-window-r2 0 \
  --out ag1000g_2L_CMgam

# plink2 writes tabs and a commented header, which `tabix -H` returns
# sort-bed runs `sort -k1,1 -k2,2n` under LC_ALL=C and keeps the `#` line on
# top; this table sorts on the same first two columns
jbrowse sort-bed < ag1000g_2L_CMgam.vcor |
  bgzip > ag1000g_2L_CMgam.vcor.gz
tabix -C -s 1 -b 2 -e 2 -f ag1000g_2L_CMgam.vcor.gz
```

The track over that file is an [`LDTrack`](/docs/config/ldtrack). In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, its
`encoding.color` is a color scale, and `encoding.color.field` picks r² or D',
the two metric columns, as its input:

```json addtrack
{
  "type": "LDTrack",
  "trackId": "ag1000g_2l_cmgam",
  "name": "Cameroon, both arrangements segregating (r²)",
  "assemblyNames": ["anoGam3"],
  "adapter": {
    "type": "PlinkLDTabixAdapter",
    "uri": "https://jbrowse.org/demos/popgen/ag1000g_2L_CMgam.vcor.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LDTrackDisplay",
      "encoding": { "color": "r2" },
      "variantLayout": "genomic",
      "legend": { "show": true },
      "height": 340
    }
  ]
}
```

## Load the 2La genotypes, faceted by karyotype

The 2La inversion also loads as one `<INV>` record, genotyped across every
mosquito, that spans the breakpoints. The
[variant display at genomic positions](/docs/user_guides/multivariant_track#regular-best-for-full-sv-detail)
draws each genotype at the call's true span. `END` is the far breakpoint and
each sample column holds one `GT`:

```text
#CHROM  POS       ID   REF  ALT    QUAL  FILTER  INFO                     FORMAT  AN0007-C  AN0009-C
2L      20524058  2La  N    <INV>  .     PASS    SVTYPE=INV;END=42165532  GT      0/0       0/1
```

The build script writes the `<INV>` call at the published 2La extent
([Sharakhov et al. 2006](https://doi.org/10.1073/pnas.0509683103),
[White et al. 2007](https://doi.org/10.4269/ajtmh.2007.76.334)) and scores each
mosquito's karyotype as its mean alternate-allele count across the tag SNPs,
rounded to a genotype, as MalariaGEN does for its Ag3 release.

The samples TSV has a `name` column matching the VCF sample ids and a
`karyotype` column naming each mosquito's pair of arrangements: `2L+a/2L+a`,
`2La/2L+a`, `2La/2La`, the `+` marking the non-inverted arrangement.

Load each population as a `VariantTrack` whose adapter includes the samples TSV,
with a `LinearVariantDisplay`:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "ag1000g_2la_karyotype_cmgam",
  "name": "Cameroon, one row per mosquito",
  "assemblyNames": ["anoGam3"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/popgen/ag1000g_2La_CMgam.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/popgen/ag1000g_2La_CMgam_samples.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "facet": {
        "field": "karyotype",
        "sort": ["2L+a/2L+a", "2La/2L+a", "2La/2La"]
      },
      "rows": { "color": "karyotype" }
    }
  ]
}
```

[`facet`](/docs/config/linearvariantdisplay/#slot-facet) splits the display into
one section per `karyotype` value, `facet.sort` orders them by dosage, and
`rows.color` is a color scale on each row's label bar. With
[`genotypes.reference.show`](/docs/config/linearvariantdisplay/#slot-genotypes)
off, the default, the rows are filled grey and alt cells are drawn over them.

The display draws a row for every sample in the file and divides the track
height among them, so each population goes in a separate track. Gabon's two
tracks are the same configs with `CMgam` replaced by `GAgam` in the trackIds and
file names:

- `https://jbrowse.org/demos/popgen/ag1000g_2L_GAgam.vcor.gz`
- `https://jbrowse.org/demos/popgen/ag1000g_2La_GAgam.vcf.gz`
- `https://jbrowse.org/demos/popgen/ag1000g_2La_GAgam_samples.tsv`

## Compare the 2La LD block with the karyotypes {#reading-the-2la-ld-block-against-the-karyotype-rows}

The figure also shows the extents of 2La and _Vgsc_ as a feature track, whose
two features sit inline in the config:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "ag1000g_2l_loci",
  "name": "2L loci",
  "assemblyNames": ["anoGam3"],
  "adapter": {
    "type": "FromConfigAdapter",
    "adapterId": "ag1000g_2l_loci",
    "features": [
      {
        "uniqueId": "vgsc",
        "refName": "chr2L",
        "start": 2358158,
        "end": 2431617,
        "name": "Vgsc",
        "type": "gene"
      },
      {
        "uniqueId": "two_la",
        "refName": "chr2L",
        "start": 20524058,
        "end": 42165532,
        "name": "2La",
        "type": "inversion"
      }
    ]
  }
}
```

Open `chr2L` with that track on top and the r² track of each population over the
karyotype track of the same population.

<Figure src="/img/ld/anopheles_2la.png" caption="Arm 2L in two populations. In Cameroon, where both arrangements of the 2La inversion are common, LD spans the inversion; in Gabon, where almost every mosquito has two standard copies, it does not. The corner at the left is LD near Vgsc, in both."/>

## Reproduce it end to end

[`build_ag1000g_ld.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ag1000g_ld.sh)
uses the published 2La span only as a test window, and prints the evidence for
each choice it makes from there:

- Each panel is one population, since correlation pooled across populations
  shows linkage that is absent within each one. The script prints, per
  population, mean D' between variants more than 5 Mb apart inside the test
  window and outside it, because only a population with both arrangements can
  show the block.
- Common variants are kept, thinned to a grid, and written as each panel's r²
  and D' table.
- Each mosquito's karyotype is scored from the tag SNPs, and the score histogram
  is printed, which has to come out with three peaks. The `<INV>` calls and a
  `config.json` opening on the inversion are written.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ag1000g_ld.sh
bash build_ag1000g_ld.sh              # writes ./ag1000g_ld_build/jbrowse2
# or start from the release's haplotypes, a 470 MB download
# FROM_RELEASE=1 bash build_ag1000g_ld.sh
npx --yes serve ag1000g_ld_build/jbrowse2
```

## See also

- [](/docs/tutorials/ld_human)
- [](/docs/tutorials/population_genomics)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/variant_track)
- [](/docs/config_guides/variant_track)
- [](/docs/config_guides/grouping_and_ordering)

## Citations

- Anopheles gambiae 1000 Genomes Consortium (2020).
  [Genome variation and population structure among 1142 mosquitoes of the African malaria vector species Anopheles gambiae and Anopheles coluzzii](https://doi.org/10.1101/gr.262790.120)
- Love et al. (2019).
  [In silico karyotyping of chromosomally polymorphic malaria mosquitoes in the Anopheles gambiae complex](https://doi.org/10.1534/g3.119.400445)
- Sharakhov et al. (2006).
  [Breakpoint structure reveals the unique origin of an interspecific chromosomal inversion (2La) in the Anopheles gambiae complex](https://doi.org/10.1073/pnas.0509683103)
- White et al. (2007).
  [Molecular karyotyping of the 2La inversion in Anopheles gambiae](https://doi.org/10.4269/ajtmh.2007.76.334)
