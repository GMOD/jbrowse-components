---
title: Selection scans (Drosophila DGRP)
sidebar_label: Selection scans (DGRP)
description:
  Compute Fst, diversity and Tajima's D from one VCF, find a recent sweep at an
  insecticide resistance gene, and compare lines with and without an inversion
guide_category: Tutorials
tutorial_category: Cohorts and populations
---

A strongly favored new mutation rises in frequency so fast that the sequence
around it rises too, leaving the population with almost no variation there. We
scan about 200 inbred lines of _Drosophila melanogaster_ for such a sweep at
_Cyp6g1_, an insecticide resistance gene
([Daborn et al. 2002](https://doi.org/10.1126/science.1074170)), starting from
one VCF.

<Figure src="/img/popgen/tajimad_cyp6g1.png" caption="Tajima's D, diversity (π) and the variant count around Cyp6g1. All three drop across the shaded window, the mark of a recent sweep."/>

## Prerequisites

- JBrowse [Desktop](/docs/quickstart_desktop) or [Web](/docs/quickstart_web)
- `curl`
- `node`, for the [JBrowse CLI](/docs/cli)
- [vcftools](https://vcftools.github.io/), for the windowed scans
- [bcftools](https://samtools.github.io/bcftools/), to read the VCF header and
  sample list
- [`bedGraphToBigWig`](https://hgdownload.soe.ucsc.edu/admin/exe/), to pack a
  bedGraph into a bigWig
- [htslib](https://www.htslib.org/) (`bgzip`, `tabix`), for the
  [build script](#reproduce-it-end-to-end)

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,vcftools,node,jbrowse-cli,bedGraphToBigWig,htslib -->

```bash
# Debian/Ubuntu
sudo apt install bcftools vcftools nodejs tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools vcftools nodejs \
  ucsc-bedgraphtobigwig htslib
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,vcftools,node,jbrowse-cli,bedGraphToBigWig,htslib -->

## The data

The [Drosophila Genetic Reference Panel](https://dgrpool.epfl.ch/) (DGRP) is a
set of inbred lines ([Mackay et al. 2012](https://doi.org/10.1038/nature10811)),
here with calls lifted to dm6.

- **To follow along**, download nothing: the track configs read hosted results.
- **To rebuild the results**, the [build script](#reproduce-it-end-to-end)
  fetches the files below.
- **To scan your own data**, bring a VCF and two sample lists.

| What it is                                                                       | File                                                                                                                                             |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| The DGRP freeze-2 genotype calls                                                 | [DGRP2.source_NCSU.dm6.final.SNPs_only.vcf.gz](https://resources.aertslab.org/DGRP2/NCSU/final/dm6/DGRP2.source_NCSU.dm6.final.SNPs_only.vcf.gz) |
| The `In(2L)t` inversion karyotype for each line, from DGRPool's phenotype record | [download](https://dgrpool.epfl.ch/phenotypes/1520/download)                                                                                     |

## Build Fst, π and Tajima's D bigWigs with vcftools

Fst compares two groups of lines: those with the `In(2L)t` inversion and those
with the standard arrangement. DGRPool
([Gardeux et al. 2023](https://doi.org/10.7554/eLife.88981)) lists each line's
type, harmonized from
[Huang et al. 2014](https://doi.org/10.1101/gr.171546.113):

- `0`: standard homozygote
- `1`: heterozygote, which we drop
- `2`: inverted homozygote

[`build_dgrp_popgen.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dgrp_popgen.sh)
writes the two sample lists, one name per line, and renames DGRPool's `DGRP_021`
to the VCF's `DGRP-021`.

Each scan is a vcftools run, an `awk` step that turns its table into a bedGraph,
and `bedGraphToBigWig`. Fst uses the Weir & Cockerham estimator[^hudson]
([Weir & Cockerham 1984](https://doi.org/10.2307/2408641)):

<!-- from: scripts/build_dgrp_popgen.sh -->

```bash
# chrom.sizes from the VCF header, so it uses the contig names of the scans
bcftools view -h dgrp2.vcf.gz |
  awk -F'[=,>]' '/^##contig/{print $3"\t"$5}' > dm6.chrom.sizes

# window equal to step, so windows tile the genome
vcftools --gzvcf dgrp2.vcf.gz \
  --weir-fst-pop In2Lt_INV.txt --weir-fst-pop In2Lt_STD.txt \
  --fst-window-size 2000 --fst-window-step 2000 --out fst_In2Lt
# BIN_START is 1-based here, hence -1
# negative Fst is an estimator artifact at low-differentiation sites; floor at 0
# $5 is WEIGHTED_FST, the ratio of summed variance components
# $6, MEAN_FST, averages per-site ratios and swings on a few uninformative sites
# BIN_END is the nominal window end, so the last window of a contig passes its
# end; clamp it, or bedGraphToBigWig refuses the whole file
awk -F'\t' 'NR==FNR{len[$1]=$2; next}
     FNR>1 && $5!="nan" && $5!="-nan" {
       v=$5+0; if (v<0) v=0
       end=$3; if (end>len[$1]) end=len[$1]
       if (end>$2-1) print $1"\t"($2-1)"\t"end"\t"v
     }' dm6.chrom.sizes fst_In2Lt.windowed.weir.fst |
  sort -k1,1 -k2,2n > fst_In2Lt.bedgraph
bedGraphToBigWig fst_In2Lt.bedgraph dm6.chrom.sizes fst_In2Lt.bw
```

For diversity (π), run `--window-pi` on the whole panel and on each arrangement:

<!-- from: scripts/build_dgrp_popgen.sh -->

```bash
vcftools --gzvcf dgrp2.vcf.gz --window-pi 2000 --out pi_all
vcftools --gzvcf dgrp2.vcf.gz --keep In2Lt_INV.txt --window-pi 2000 --out pi_INV
vcftools --gzvcf dgrp2.vcf.gz --keep In2Lt_STD.txt --window-pi 2000 --out pi_STD
```

Convert each table with the `awk` and `bedGraphToBigWig` steps above, changing
the column and naming the outputs `pi_all`, `pi_INV`, `pi_STD` and `sites_all`:

- π is the last column, `$NF`, of `pi_all.windowed.pi`. Its number depends on
  your version, since vcftools 0.1.17 added a column before it.
- The called-variant count is `$4` of the same table.

The VCF holds variant sites only, so `--window-pi` counts every missing position
as invariant. A window that lost sites to filtering therefore shows low
diversity.[^pixy]

Tajima's D ([Tajima 1989](https://doi.org/10.1093/genetics/123.3.585)) has a
different table layout, so it needs its own `awk`:

<!-- from: scripts/build_dgrp_popgen.sh -->

```bash
vcftools --gzvcf dgrp2.vcf.gz --TajimaD 2000 --out tajimad_all
# BIN_START is already 0-based, and there is no BIN_END
# build the end here and clamp it to the contig length
awk -F'\t' 'NR==FNR{len[$1]=$2; next}
     FNR>1 && $4!="nan" && $4!="-nan" {
       end=$2+2000; if (end>len[$1]) end=len[$1]
       if (end>$2) print $1"\t"$2"\t"end"\t"$4
     }' dm6.chrom.sizes tajimad_all.Tajima.D |
  sort -k1,1 -k2,2n > tajimad_all.bedgraph
bedGraphToBigWig tajimad_all.bedgraph dm6.chrom.sizes tajimad_all.bw
```

2 kb windows resolve a single-gene sweep like _Cyp6g1_; widen toward 5-10 kb for
genome-wide overviews.

## Load the scans in JBrowse

The bigWigs use the VCF's FlyBase-style names (`2L`), while UCSC's dm6 writes
`chr2L`. The assembly's alias file
[maps one to the other](/docs/developer_guides/refname_aliasing); without it,
JBrowse draws an empty track with a warning icon on its label.

```json addassembly genome=dm6
{
  "name": "dm6",
  "aliases": ["BDGP6"],
  "sequence": {
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/dm6/bigZips/dm6.2bit"
    }
  },
  "refNameAliases": {
    "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/dm6/bigZips/dm6.chromAlias.txt"
  }
}
```

The gene track is UCSC's curated RefSeq annotation of dm6:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "dm6-ncbiRefSeqCurated",
  "name": "NCBI RefSeq - RefSeq Curated",
  "assemblyNames": ["dm6"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "https://jbrowse.org/ucsc/dm6/ncbiRefSeqCurated.gff.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/dm6/ncbiRefSeqCurated.gff.gz.csi"
      }
    }
  }
}
```

Each scan is a quantitative track over its bigWig. To load your own, change
`uri` to your file, whose contig names must match the assembly or its aliases:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "fst_in2lt",
  "name": "Fst (In(2L)t vs standard, 2kb windows)",
  "assemblyNames": ["dm6"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "https://jbrowse.org/demos/popgen/fst_In2Lt.bw"
  }
}
```

## Add Tajima's D, π and variant counts at Cyp6g1

Turn off the Fst track and go to `chr2R:12,000,000-12,400,000`, which has
_Cyp6g1_ in the middle. Add three tracks, each computed over all the lines:
Tajima's D, π and the called-variant count per window.

```json addtrack loc=chr2R:12,000,000-12,400,000
{
  "type": "QuantitativeTrack",
  "trackId": "tajd_all",
  "name": "Tajima's D (whole panel)",
  "assemblyNames": ["dm6"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "https://jbrowse.org/demos/popgen/tajimad_all.bw"
  }
}
```

```json addtrack loc=chr2R:12,000,000-12,400,000
{
  "type": "QuantitativeTrack",
  "trackId": "pi_all",
  "name": "π (whole panel)",
  "assemblyNames": ["dm6"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "https://jbrowse.org/demos/popgen/pi_all.bw"
  }
}
```

```json addtrack loc=chr2R:12,000,000-12,400,000
{
  "type": "QuantitativeTrack",
  "trackId": "sites_all",
  "name": "Called variants per window",
  "assemblyNames": ["dm6"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "https://jbrowse.org/demos/popgen/sites_all.bw"
  }
}
```

To band the swept window, drag across `chr2R:12,130,000-12,200,000` on the
scalebar and pick **Highlight region**. This is the figure at the top of the
page.

## Compare In(2L)t genome-wide and within each arrangement {#the-inversion-genome-wide-and-within-each-arrangement}

Turn off the genes and the three scans, and turn the `In(2L)t` Fst track back
on. Type the six arms into the location box, separated by spaces, to lay them
out side by side:

```text
chr2L chr2R chr3L chr3R chr4 chrX
```

Mark the published extent of the inversion with a one-feature track above Fst:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "in2lt_inversion",
  "name": "In(2L)t inversion",
  "assemblyNames": ["dm6"],
  "adapter": {
    "type": "FromConfigAdapter",
    "features": [
      {
        "uniqueId": "in2lt",
        "refName": "chr2L",
        "start": 2225744,
        "end": 13154180,
        "name": "In(2L)t",
        "type": "inversion"
      }
    ]
  }
}
```

To compare π between the arrangements, pool the two π bedGraphs into 250 kb bins
and take log2 of inverted over standard. Zero means equal diversity:

<!-- from: scripts/build_dgrp_popgen.sh -->

```bash
# B: bin width; each bin's pi is the length-weighted mean of its 2 kb windows
awk -F'\t' -v OFS='\t' -v B=250000 '
  NR==FNR { len[$1]=$2; next }
  FNR==1 { g++ }
  { k=$1 SUBSEP int($2/B); w=$3-$2; s[g,k]+=$4*w; n[g,k]+=w; seen[k] }
  END {
    for (k in seen) if (s[1,k]>0 && s[2,k]>0) {
      split(k, a, SUBSEP); end=(a[2]+1)*B; if (end>len[a[1]]) end=len[a[1]]
      print a[1], a[2]*B, end, log((s[1,k]/n[1,k])/(s[2,k]/n[2,k]))/log(2)
    }
  }' dm6.chrom.sizes pi_INV.bedgraph pi_STD.bedgraph |
  sort -k1,1 -k2,2n > pi_ratio_In2Lt.bedgraph
bedGraphToBigWig pi_ratio_In2Lt.bedgraph dm6.chrom.sizes pi_ratio_In2Lt.bw
```

The track's [`encoding`](/docs/config_guides/mark_display) colors each bin by
its side of zero with a `threshold` scale, and pins the y scale to ±1.5:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "pi_ratio_in2lt",
  "name": "π, In(2L)t over standard (log2, 250 kb bins)",
  "assemblyNames": ["dm6"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "https://jbrowse.org/demos/popgen/pi_ratio_In2Lt.bw"
  },
  "displayDefaults": {
    "encoding": {
      "y": {
        "scale": { "domainMin": -1.5, "domainMax": 1.5 },
        "axis": { "title": "log2 ratio" }
      },
      "color": {
        "scale": {
          "type": "threshold",
          "domain": [0],
          "range": ["#e66100", "#1f78b4"],
          "names": ["inverted lower", "inverted higher"]
        },
        "legend": { "title": "π, In(2L)t vs standard" }
      }
    }
  }
}
```

To change the scales, open **Advanced → Edit plot...** in the track menu, edit
them and press **Apply**.

Open `chr2L` alone, with the π ratio track under Fst:

<Figure src="/img/popgen/in2lt_pi_ratio.png" caption="Top: Fst between In(2L)t and standard lines is high over the inversion and low on the other arms. Pale tops are each pixel's highest window. Bottom: inside the inversion, the π ratio is below zero (orange) in most bins, so the inverted lines have less diversity." links="Six arms=popgen/fst_in2lt_2L"/>

## Reproduce it end to end

[`build_dgrp_popgen.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dgrp_popgen.sh)
runs every step above:

- downloads the DGRP2 dm6 SNP VCF and the `In(2L)t` karyotypes
- splits the lines into inverted and standard groups, and writes each scan as a
  bigWig
- builds a one-record VCF of the inversion, with a genotype for every line
- downloads JBrowse and writes a `config.json` with dm6 and every track

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_dgrp_popgen.sh
bash build_dgrp_popgen.sh                  # builds ./dgrp_popgen_build/jbrowse2
npx --yes serve dgrp_popgen_build/jbrowse2 # then open the printed URL
```

The config opens on arm 2L. The `.bw` and `.vcf.gz` files are next to it, to
host elsewhere or
[open as local track files](/docs/user_guides/basic_usage#opening-tracks) in
JBrowse Desktop.

## See also

- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/gwas_track)
- [](/docs/config_guides/assemblies)
- [](/docs/tutorials/ld_human)
- [](/docs/tutorials/dog10k_selection)
- [](/docs/config_guides/grouping_and_ordering)
- [](/docs/jbrowse_anywidget)

## External links

- [Selection scans (Drosophila DGRP) in R](https://github.com/GMOD/ggjbrowse/blob/main/docs/tutorials/population_genomics.md),
  the same analysis written for ggjbrowse

## Citations

- Bhatia et al. (2013).
  [Estimating and interpreting FST: the impact of rare variants](https://doi.org/10.1101/gr.154831.113)
- Corbett-Detig & Hartl (2012).
  [Population genomics of inversion polymorphisms in Drosophila melanogaster](https://doi.org/10.1371/journal.pgen.1003056)
- Daborn et al. (2002).
  [A single P450 allele associated with insecticide resistance in Drosophila](https://doi.org/10.1126/science.1074170)
- Danecek et al. (2011).
  [The variant call format and VCFtools](https://doi.org/10.1093/bioinformatics/btr330)
- Gardeux et al. (2023).
  [DGRPool: A web tool leveraging harmonized Drosophila Genetic Reference Panel phenotyping data](https://doi.org/10.7554/eLife.88981)
- Huang et al. (2014).
  [Natural variation in genome architecture among 205 Drosophila melanogaster Genetic Reference Panel lines](https://doi.org/10.1101/gr.171546.113)
- Korunes & Samuk (2021).
  [pixy: Unbiased estimation of nucleotide diversity and divergence in the presence of missing data](https://doi.org/10.1111/1755-0998.13326)
- Mackay et al. (2012).
  [The Drosophila melanogaster Genetic Reference Panel](https://doi.org/10.1038/nature10811)
- Tajima (1989).
  [Statistical method for testing the neutral mutation hypothesis by DNA polymorphism](https://doi.org/10.1093/genetics/123.3.585)
- Weir & Cockerham (1984).
  [Estimating F-statistics for the analysis of population structure](https://doi.org/10.2307/2408641)

[^pixy]:
    [pixy](https://pixy.readthedocs.io/)
    ([Korunes & Samuk 2021](https://doi.org/10.1111/1755-0998.13326)) avoids
    this bias by reading an all-sites VCF. It reports π, dxy and Fst per window,
    and its output packs into a bigWig the same way.

[^hudson]:
    The inverted group is much smaller than the standard one. Hudson's estimator
    is the usual recommendation for such unequal groups
    ([Bhatia et al. 2013](https://doi.org/10.1101/gr.154831.113));
    [](/docs/tutorials/dog10k_selection) scans with it.
