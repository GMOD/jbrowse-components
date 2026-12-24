---
title: A selected haplotype (Dog10K)
sidebar_label: Dog10K (selected haplotype)
description:
  Scan toy against giant breeds for allele-frequency differences, open the peak
  at IGF1, and cluster the dogs there by genotype
guide_category: Tutorials
tutorial_category: Cohorts and populations
tutorial_subcategory: Dog10K
---

Dogs differ in body size more than any other mammal. A gene behind the
difference has one version common in small breeds and another in large ones, so
comparing allele frequencies between the two groups along the genome finds it.
We scan toy against giant breeds in the Dog10K collection and open the peak at
the growth factor gene _IGF1_.

<Figure caption="Fst, the difference in allele frequency between toy and giant breeds, across the genome (top) and in finer windows around IGF1 (bottom). The red line is the 99.9th percentile." src="/img/dog10k-size-fst-scan.png" links="Whole genome=dog10k-size-fst-scan-genome,IGF1 window=dog10k-size-fst-scan-igf1" />

## Prerequisites

- the `UU_Cfam_GSD_1.0` dog assembly (UCSC's canFam4), loaded below. The
  [canFam4 hub on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/canFam4/)
  is a config that loads it with its gene and repeat tracks, and the
  [assemblies guide](/docs/config_guides/assemblies) shows how to build one by
  hand.
- `bcftools` built with libcurl
- `curl`
- `python3`
- htslib (`tabix`)
- [PLINK 2.0](https://www.cog-genomics.org/plink/2.0/) (`plink2`), for a scan of
  your own VCF

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,htslib,plink2 -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools htslib plink2
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib,plink2 -->

The scripts write local files, which [JBrowse Desktop](/docs/quickstart_desktop)
opens by path and JBrowse Web opens through **File → Open track...**.

## The data

The files come from the Dog10K consortium's public share
([Meadows et al. 2023](https://doi.org/10.1186/s13059-023-03023-7)). The two
callsets are streamed and never downloaded. The genome-wide scan reads the whole
6.4 GB imputation panel.

The tracks below read local files that the
[build script](#reproduce-it-end-to-end) writes from these, so run it first, or
rerun the scan and the slice with groups and regions of your own, as
[On your own files](#on-your-own-files) lists. It writes them to
`dog10k_size_fst_build/` and `dog10k_igf1_build/`. Each `uri` below is relative
to `config.json`, so copy the files next to yours.

| What it is                                                                             | File                                                                                                                                                            |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The phased imputation panel, scored window by window for the Fst scan                  | [AutoAndXPAR.Dog10K.phased.bcf](https://kiddlabshare.med.umich.edu/dog10K/phased-imputation-panel/AutoAndXPAR.Dog10K.phased.bcf)                                |
| The SNV/indel callset the _IGF1_ window is sliced from                                 | [AutoAndXPAR.SNPs.vqsr99.vcf.gz](https://kiddlabshare.med.umich.edu/dog10K/SNP_and_indel_calls_2021-10-17/AutoAndXPAR.SNPs.vqsr99.vcf.gz)                       |
| The sample table, which the scripts derive the breed groups and the wolf outgroup from | [dog10K-alignment-sample-table.2022-02-23-v7.txt](https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt) |

## Load the UU_Cfam_GSD_1.0 dog assembly

The tracks name `UU_Cfam_GSD_1.0`, the Dog10K reference that UCSC calls canFam4.
We load it from UCSC's 2bit, with the alias file that maps the `chr` names to
GenBank accessions:

```json addassembly
{
  "name": "UU_Cfam_GSD_1.0",
  "aliases": ["canFam4"],
  "sequence": {
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.2bit"
    }
  },
  "refNameAliases": {
    "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.chromAlias.txt"
  }
}
```

The figures also show NCBI's RefSeq genes as a track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "canFam4_ncbi_refseq",
  "name": "NCBI RefSeq genes (canFam4)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz.csi"
      }
    }
  }
}
```

## Scan the genome for toy-versus-giant Fst peaks {#scanning-the-genome-for-toy-versus-giant-fst-peaks}

Body size is the trait, so the two groups are breeds from its extremes: every
animal of 14 toy or small breeds against every animal of 11 giant breeds. Hudson
Fst ([Hudson et al. 1992](https://doi.org/10.1093/genetics/132.2.583)) scores
how far apart the two groups' allele frequencies sit, computed per window over
the Dog10K phased imputation panel as a ratio of averages
([Bhatia et al. 2013](https://doi.org/10.1101/gr.154831.113)).
[`build_dog10k_size_fst.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_size_fst.sh)
writes one BED line per window.

A Manhattan track expects a `-log10(p)` column, and this file has an Fst column.
`GWASAdapter` takes the column to read as the score
([`scoreColumn`](/docs/config/gwasadapter/#slot-scorecolumn)) and the transform
to apply to it
([`scoreTransform`](/docs/config/gwasadapter/#slot-scoretransform)) as separate
settings, so naming the column is enough: Fst is already on the scale the plot
draws.

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "dog10k_size_fst",
  "name": "Fst, toy/small vs giant breeds (200 kb windows)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "GWASAdapter",
    "uri": "dog10k_size_fst.bed.gz",
    "csi": true,
    "columnNames": ["chrom", "chromStart", "chromEnd", "name", "fst", "sites"],
    "scoreColumn": "fst"
  },
  "displayDefaults": {
    "encoding": {
      "y": {
        "axis": { "title": "Hudson Fst" },
        "rules": [
          {
            "value": 0.295,
            "color": "rgb(200,60,60)",
            "label": "99.9th percentile"
          }
        ]
      }
    }
  }
}
```

Opening the assembly with no location shows all of its regions at once, so the
display lays the autosomes out side by side. The red line is a rule on
`encoding.y`, the y scale; **Y axis... → Reference lines** adds one to a track
already open.

This is the upper half of the figure at the top of the page. _HMGA2_ on chr10 is
the highest peak, and _IGF1_ is the only window off chr10 above the line.

To rebin one region, as in the lower half, set `WINDOW`, `REGIONS` and `OUTBED`.
`WINDOW` is the bin width, `REGIONS` any `bcftools -r` target, and `OUTBED` the
output name. This run uses the same panel and estimator at 20 kb over two
megabases:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_dog10k_size_fst.sh
WINDOW=20000 REGIONS=chr15:40600000-42600000 \
  OUTBED=dog10k_size_fst_igf1_20kb.bed \
  bash build_dog10k_size_fst.sh
```

The output is `dog10k_size_fst_build/dog10k_size_fst_igf1_20kb.bed.gz`. Load it
with the config above, under a `trackId` and `uri` of its own and without
`rules`. Turn on that track and the genes, and go to
`chr15:40,600,000-42,600,000`.

Fst has no p-value, so the cutoff is a
[reference line](/docs/config/ychannel/#slot-rules) at the 99.9th percentile of
the scan's windows, which the build script prints beside the ranked
windows.[^drift] The percentile depends on the window size, so a rebinned scan
needs a new one.

## Slice the IGF1 locus out of the SNV callset

Small breeds share a haplotype at _IGF1_ that large breeds largely lack
([Sutter et al. 2007](https://doi.org/10.1126/science.1137045)). The samples are
the two groups the scan compared plus the Greek gray wolves, taken from the
Dog10K sample table by breed name.

`igf1.samples` lists one sample name per line, the first column of the samples
TSV that the build script writes, without its header:

```bash
tail -n +2 dog10k_igf1_samples.tsv | cut -f1 > igf1.samples
```

The SNV callset is a single large VCF over every sequenced canid with a tabix
index beside it, and `bcftools` reads only the window:

<!-- from: scripts/build_dog10k_igf1.sh -->

```bash
SNVS=https://kiddlabshare.med.umich.edu/dog10K/SNP_and_indel_calls_2021-10-17/AutoAndXPAR.SNPs.vqsr99.vcf.gz
# --force-samples: proceed even if a name in igf1.samples isn't in the VCF's
# sample list, instead of exiting
# -f PASS: keep only sites that passed every quality filter
# -q 0.05:minor (second pass): drop sites where the minor allele is under 5%
# frequency in these samples, since most sites in a callset this size are rare
bcftools view -r chr15:41350000-41750000 -S igf1.samples --force-samples \
  -f PASS "$SNVS" \
  | bcftools view -q 0.05:minor -Oz -o dog10k_igf1.vcf.gz
tabix -C -p vcf dog10k_igf1.vcf.gz
```

A site that is reference in every animal is drawn as an empty column, so the
second `bcftools view` drops it.

## Load the IGF1 slice with a sample-metadata TSV

The display draws one row per sample. For this many samples, point the adapter
at a TSV whose first column is the sample name and whose other columns are
attributes; the display colors and orders rows by any of them:

```text
name	breed	size
CHIH000005	Chihuahua	Toy/small
STBD000001	Saint Bernard	Giant
CLUPGR000001	Greek gray wolf	Gray wolf
```

`rows.color` is a color scale on each row's label bar. Its `field` names the
column whose values color the swatch, and `scale` pairs each value with a color
that no genotype uses:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "dog10k_igf1_haplotype",
  "name": "Dog10K SNVs across IGF1 (toy, giant, wolf)",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "dog10k_igf1.vcf.gz",
    "csi": true,
    "samplesTsvLocation": { "uri": "dog10k_igf1_samples.tsv" }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": {
        "color": {
          "field": "size",
          "scale": {
            "domain": ["Toy/small", "Giant", "Gray wolf"],
            "range": ["#7B3294", "#E69F00", "#D62728"]
          }
        }
      },
      "height": 760
    }
  ]
}
```

## Cluster the IGF1 rows by genotype

The build script prints which sites separate the two size classes. Frame the
view on that span with a margin of undifferentiated sequence on each side, as
`chr15:41,348,000-41,752,000` does, so Fst drops back to near zero at both
edges.

Rows start in the VCF's order, which is the order the sample list was built in,
so they start out grouped by breed. Clustering reads the region on screen, and
over the whole window the undifferentiated sites dilute the separating columns,
so we cluster the core first:

- In the track menu choose **Layout → Genotype matrix**, which gives each
  variant a column of equal width.
- Zoom to the core, `chr15:41,440,000-41,580,000`.
- Choose **Clustering → Cluster rows by genotype...**, then **Run clustering**.
  The rows reorder by genotype similarity and a dendrogram appears in the
  sidebar.
- Widen back out to see how far the block runs.

The display applies the size-class color from the sample table after clustering,
so the order comes from genotypes alone.

<Video src="/media/dog10k/igf1_cluster_route.mp4" caption="Clustering the rows from the track menu over the peak's core. In this clip toy and small dogs are blue and giants orange." />

## Add per-site Fst above the clustered rows

The build script also scores Fst one site at a time over the slice, with the
scan's estimator and size classes, and writes it as `dog10k_igf1_fst.bed.gz`. It
loads like the genome scan:

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "dog10k_igf1_fst",
  "name": "Fst per site, toy/small vs giant breeds",
  "assemblyNames": ["UU_Cfam_GSD_1.0"],
  "adapter": {
    "type": "GWASAdapter",
    "uri": "dog10k_igf1_fst.bed.gz",
    "csi": true,
    "columnNames": [
      "chrom",
      "chromStart",
      "chromEnd",
      "name",
      "fst",
      "freqToySmall",
      "freqGiant"
    ],
    "scoreColumn": "fst"
  },
  "displayDefaults": {
    "encoding": {
      "y": { "axis": { "title": "Hudson Fst" } }
    }
  }
}
```

Put that Fst track above the clustered variant track and zoom to
`chr15:41,478,000-41,572,000`, the stretch where Fst stays high. This session
opens that view, and `clusterRegion` sets the region `runClustering` reads:

```json session
{
  "defaultSession": {
    "name": "IGF1 haplotypes",
    "views": [
      {
        "id": "igf1_lgv",
        "type": "LinearGenomeView",
        "assembly": "UU_Cfam_GSD_1.0",
        "loc": "chr15:41,478,000-41,572,000",
        "tracks": [
          "canFam4_ncbi_refseq",
          "dog10k_igf1_fst",
          {
            "trackId": "dog10k_igf1_haplotype",
            "variantLayout": "columns",
            "runClustering": true,
            "clusterRegion": "chr15:41,440,000-41,580,000"
          }
        ]
      }
    ]
  }
}
```

<Figure caption="Clustered by genotype, the toy and small dogs (purple swatch) carry the alternate allele across the high-Fst stretch of IGF1, most on both copies (dark blue); the giants (orange) mostly carry the reference (grey). Wolves are red." src="/img/dog10k-igf1-haplotype.png" />

The Fst track has one point per matrix column with a single alternate allele.
The matrix gives each record equal width and the Fst track keeps genomic
spacing, so sloped lines tie each column to its coordinate.

## On your own files

plink2 scores Fst per variant between any two groups in a VCF. It takes
`calls.vcf.gz`, your VCF with both groups in it, and `groupA.samples` and
`groupB.samples`, which list each group's sample names, one per line:

```bash
# plink2 takes the two groups as one categorical phenotype, with FID beside IID
{ printf '#FID\tIID\tGROUP\n'
  awk '{print $1"\t"$1"\tA"}' groupA.samples
  awk '{print $1"\t"$1"\tB"}' groupB.samples; } > fst_groups.txt
# --dog: 38 autosomes; plink2 assumes a human and rejects chr23 and up as
# autosomes without it. Other species have a flag too, or take --autosome-num
# method=wc is Weir and Cockerham; leave it out for Hudson, plink2's default and
# the estimator of the scan above. The two give different numbers
plink2 --dog --vcf calls.vcf.gz --double-id --output-chr chrM \
  --pheno fst_groups.txt \
  --fst GROUP method=wc report-variants vcols=chrom,pos,fst --out fst_site
```

The scores are in `fst_site.A.B.fst.var`, one line per variant:

```text
#CHROM	POS	ID	WC_FST
chr15	41350031	.	0.211164
chr15	41350853	.	0.00290534
```

To load them as a track, write a BED with an `fst` column and index it. Scores
below zero are estimator noise, so this sets them to zero:

```bash
awk 'BEGIN { OFS = "\t" }
  NR > 1 && $4 != "nan" { print $1, $2 - 1, $2, $3, ($4 < 0 ? 0 : $4) }' \
  fst_site.A.B.fst.var | bgzip > fst_site.bed.gz
tabix -C -p bed fst_site.bed.gz
```

The [per-site Fst config](#add-per-site-fst-above-the-clustered-rows) loads it,
with `columnNames` ending at `fst`.

The Dog10K scripts below also take other groups and regions:

- To scan another trait, edit the `SMALL` and `GIANT` breed lists in the scan
  script's panel step.
- To slice a new peak, change the `-r` region in the `bcftools` command above.
- Add a column to the samples TSV to color the rows by.

## Reproduce it end to end

Two scripts, in order:

- [`build_dog10k_size_fst.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_size_fst.sh)
  runs the scan. It corrects Fst for each class's sample size, so the unequal
  classes do not tilt the score, skips windows with too few sites to score, and
  prints the percentiles behind the reference line.
- [`build_dog10k_igf1.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog10k_igf1.sh)
  slices the _IGF1_ window for those samples and scores each site with the
  scan's estimator.

The two scripts take their breed groups from the Dog10K sample table by breed
name.

```bash
BASE=https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts
curl -fO $BASE/build_dog10k_size_fst.sh
curl -fO $BASE/build_dog10k_igf1.sh
bash build_dog10k_size_fst.sh   # writes ./dog10k_size_fst_build/
bash build_dog10k_igf1.sh       # writes ./dog10k_igf1_build/
```

## See also

- [](/docs/tutorials/dog10k_svs)
- [](/docs/tutorials/local_ancestry)
- [](/docs/tutorials/dog10k_roh)
- [](/docs/tutorials/population_genomics)
- [](/docs/tutorials/bxd_qtl)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/gwas_track)
- [](/docs/config_guides/variant_track)

## Citations

- Bhatia et al. (2013).
  [Estimating and interpreting FST: the impact of rare variants](https://doi.org/10.1101/gr.154831.113)
- Hudson et al. (1992).
  [Estimation of levels of gene flow from DNA sequence data](https://doi.org/10.1093/genetics/132.2.583)
- Sutter et al. (2007).
  [A single IGF1 allele is a major determinant of small size in dogs](https://doi.org/10.1126/science.1137045)
- Meadows et al. (2023).
  [Genome sequencing of 2000 canids by the Dog10K consortium advances the understanding of demography, genome function and architecture](https://doi.org/10.1186/s13059-023-03023-7)

[^drift]:
    Breeds are closed populations, so drift (random change in allele frequency)
    inside one large breed raises Fst just as differentiation between the groups
    does. Pooling many breeds on each side dilutes drift in any one breed.
