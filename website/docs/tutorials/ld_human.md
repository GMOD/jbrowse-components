---
title: Linkage disequilibrium from your own VCF (LCT)
sidebar_label: Linkage disequilibrium
description:
  Correlate a VCF's variants with PLINK, find the edges of an LD block around a
  human selective sweep, then scale up to a mosquito inversion half a chromosome
  arm long
guide_category: Tutorials
tutorial_category: Cohorts and populations
---

Variants close together on a chromosome are often inherited together, which is
called linkage disequilibrium (LD). In Europeans, the mutation that lets adults
digest milk spread fast and its neighbours spread with it, leaving a long block
of LD at the lactase gene _LCT_. We draw that block from 1000 Genomes data and
find its edges.

<Figure src="/img/ld/lct_pooled_vs_panel.png" caption="LD across LCT in Europeans (bottom triangle) and in all populations together (top triangle), under the genes and the recombination rate. Each cell is one pair of variants, and red is a strong correlation."/>

## Prerequisites

- a JBrowse to load the tracks in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- `bcftools` built with libcurl, and htslib (`bgzip`, `tabix`)
- [PLINK 1.9](https://www.cog-genomics.org/plink/) and
  [PLINK 2.0](https://www.cog-genomics.org/plink/2.0/)[^plink19]
- the [JBrowse CLI](/docs/cli), for sorting PLINK 2's table
- `bedGraphToBigWig`, for the [build script](#reproduce-it-end-to-end)

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,htslib,plink,plink2,node,jbrowse-cli,bedGraphToBigWig -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools htslib plink plink2 nodejs \
  ucsc-bedgraphtobigwig
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib,plink,plink2,node,jbrowse-cli,bedGraphToBigWig -->

## The data

The 1000 Genomes 30x release from NYGC
([Byrska-Bishop et al. 2022](https://doi.org/10.1016/j.cell.2022.08.004)), on
GRCh38. The tracks below read hosted results, so you need these files only to
rebuild them.

| What it is                                    | File                                                                                                                                                                                                                                                                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phased chromosome 2                           | [1kGP_high_coverage_Illumina.chr2.filtered.SNV_INDEL_SV_phased_panel.vcf.gz](https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/1kGP_high_coverage_Illumina.chr2.filtered.SNV_INDEL_SV_phased_panel.vcf.gz) |
| The 2,504 unrelated samples                   | [1000G_2504_high_coverage.sequence.index](https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/1000G_2504_high_coverage.sequence.index)                                                                                                                 |
| Population and superpopulation of each sample | [20130606_g1k_3202_samples_ped_population.txt](https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/20130606_g1k_3202_samples_ped_population.txt)                                                                                                       |

## Cut the region out of the VCF

List the unrelated samples, and the Europeans among them:

```bash
# one sample ID per line; a few SAMPLE_NAME cells (column 10) end in a space,
# and bcftools skips an ID that keeps it
curl -f https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/1000G_2504_high_coverage.sequence.index |
  awk -F'\t' '!/^#/ {sub(/ +$/, "", $10); print $10}' |
  sort -u > unrelated.samples

curl -f https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/20130606_g1k_3202_samples_ped_population.txt |
  awk 'NR == FNR {ok[$1]; next} $7 == "EUR" && ($2 in ok) {print $2}' \
    unrelated.samples - | sort > panel.samples
```

Cut the region for all the unrelated samples, then for the Europeans (the
panel):

<!-- from: scripts/build_lct_ld.sh -->

```bash
# -r fetches the 3.4 Mb region by range request from the 2.5 GB chromosome file
# -e drops symbolic SV records, which are spans; PLINK correlates allele
# indicators
bcftools view -r chr2:133800000-137200000 -S unrelated.samples \
  -e 'ALT[0]~"<"' -Oz -o pooled.vcf.gz \
  https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/1kGP_high_coverage_Illumina.chr2.filtered.SNV_INDEL_SV_phased_panel.vcf.gz
tabix -f -C -p vcf pooled.vcf.gz

bcftools view -S panel.samples -Oz -o panel.vcf.gz pooled.vcf.gz
tabix -f -C -p vcf panel.vcf.gz
```

## Correlate every pair of variants with PLINK

First reduce each slice to biallelic SNVs, one record per position, with the IDs
dropped:

<!-- from: scripts/build_lct_ld.sh -->

```bash
bcftools view -m2 -M2 -v snps panel.vcf.gz | bcftools norm -d both |
  bcftools annotate -x ID -Oz -o panel.snvs.vcf.gz
```

Then pick the common variants and correlate every pair. The table has one row
per pair, so a minor allele frequency (MAF) floor keeps it small enough to draw.

<!-- from: scripts/build_lct_ld.sh -->

```bash
# 0.35 is a high MAF floor, to keep the variants that tag the block
plink2 --vcf panel.snvs.vcf.gz --double-id --allow-extra-chr --output-chr chrM \
  --set-missing-var-ids @:# --maf 0.35 --chr chr2 --write-snplist --out sel

# dprime adds D' beside r2
# --ld-window-r2 0 keeps the uncorrelated pairs, drawn as white cells
# raise both --ld-window and --ld-window-kb, or the defaults clip this block at
# 10 variants or 1 Mb
plink --vcf panel.snvs.vcf.gz --double-id --allow-extra-chr --output-chr chrM \
  --set-missing-var-ids @:# --extract sel.snplist \
  --r2 dprime --ld-window 999999 --ld-window-kb 4000 --ld-window-r2 0 \
  --out lct_1kg38_chr2_eur

# tabix needs tab-separated columns and a commented header; plink pads with
# spaces
awk 'NR==1{$1=$1; print "#" $0; next} {$1=$1; print}' OFS='\t' \
  lct_1kg38_chr2_eur.ld | bgzip > lct_1kg38_chr2_eur.ld.gz
tabix -C -s 1 -b 2 -e 2 -f lct_1kg38_chr2_eur.ld.gz
```

For the pooled table, run both steps again with `panel` changed to `pooled` and
`eur` to `pooled` in the file names.

## Draw the triangle

The tables are on GRCh38, so the tracks go on that assembly:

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

An [`LDTrack`](/docs/config/ldtrack) draws the r² (squared correlation) of each
pair of variants. Red pairs are inherited together, white pairs are independent,
and a cell further from the top edge is a pair further apart:

```json addtrack loc=chr2:134,400,000-136,900,000
{
  "type": "LDTrack",
  "trackId": "kgp_lct_ld",
  "name": "LCT lactase-persistence LD, 1000G European panel (r²)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "PlinkLDTabixAdapter",
    "uri": "https://jbrowse.org/demos/popgen/lct_1kg38_chr2_eur.ld.gz",
    "csi": true
  },
  "displayDefaults": {
    "variantLayout": "genomic",
    "legend": { "show": true },
    "height": 360
  }
}
```

The table also holds D', a second LD measure. To color by it, set
[`encoding.color.field`](/docs/config/ldcolor/#slot-field) to `dprime` under
`displayDefaults`.

## Find the edges of the block

A block ends where recombination has broken it up. Load the genes and the
[deCODE recombination rate](https://doi.org/10.1126/science.aau1043), which was
counted from crossovers in families and so does not depend on LD:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg38-ncbiRefSeqCurated",
  "name": "NCBI RefSeq - RefSeq Curated",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "gffGzLocation": {
      "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeqCurated.gff.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeqCurated.gff.gz.csi"
      }
    }
  }
}
```

```json addtrack
{
  "trackId": "decode_recomb",
  "name": "deCODE recombination rate (cM/Mb, pedigree)",
  "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/recombRate/recombAvg.bw",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 100 } } }
  }
}
```

The second triangle is the same region in all the populations together:

```json addtrack
{
  "type": "LDTrack",
  "trackId": "kgp_lct_pooled",
  "name": "All 1000 Genomes populations pooled (r²)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "PlinkLDTabixAdapter",
    "uri": "https://jbrowse.org/demos/popgen/lct_1kg38_chr2_pooled.ld.gz",
    "csi": true
  },
  "displayDefaults": {
    "variantLayout": "genomic",
    "legend": { "show": true },
    "height": 360
  }
}
```

Turn on the genes, the recombination rate and both triangles, and open
`chr2:134,000,000-137,150,000`, the window of the figure at the top of the page:

- In Europeans, one block covers _LCT_ and its neighbours. It stops at a peak in
  the recombination rate on each side
- In all populations together, the block breaks up over _LCT_, because the other
  populations have other haplotypes there. Compute LD in one population at a
  time

## See the haplotypes under the block {#clustering-lct-haplotypes-by-genotype}

A haplotype is the run of alleles on one chromosome. A variant track draws one
haplotype per row and one variant per equal-width column:

```json addtrack loc=chr2:134,400,000-136,900,000
{
  "type": "VariantTrack",
  "trackId": "kgp_lct_haplotypes",
  "name": "1000 Genomes haplotypes across LCT (one row per haplotype)",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/popgen/lct_1kg38_chr2_6pop.vcf.gz",
  "csi": true,
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "variantLayout": "columns",
      "rows": "haplotype",
      "filter": [{ "field": "minorAlleleFrequency", "gte": 0.35 }],
      "forceLoad": true,
      "height": 700
    }
  ]
}
```

That VCF holds 150 people, few enough that each row stays visible. `sub.samples`
lists the first 25 unrelated sample IDs in each of six populations, picked by
[`build_lct_haploblock.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_lct_haploblock.sh):

<!-- from: scripts/build_lct_haploblock.sh -->

```bash
bcftools view -S sub.samples --force-samples -Oz -o lct_1kg38_chr2_6pop.vcf.gz pooled.vcf.gz
```

The lactase-persistence variant, `rs4988235`, is below the frequency floor and
has no column. UCSC's ClinVar track marks it, filtered to lactase persistence:

```json addtrack
{
  "trackId": "hg38-clinvarMain",
  "name": "ClinVar Variants - ClinVar SNVs",
  "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/bbi/clinvar/clinvarMain.bb",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "filter": ["jexl:feature.phenotypeList=='LACTASE PERSISTENCE'"]
  }
}
```

Clustering orders the rows by the variants in view, so run it over a narrow
window at _LCT_:

1. Turn off the pooled triangle and the recombination rate, and turn on the
   haplotypes and ClinVar
2. Go to _LCT_ and its neighbour _MCM6_ at `chr2:135,787,850-135,876,467`
3. In the haplotype track's menu, choose **Clustering → Cluster rows by
   genotype...** and click **Run clustering**
4. Open `chr2:134,400,000-136,900,000`, which keeps the row order

A session does the same with
[`runClustering` and `clusterRegion`](/docs/models/treesidebarmixin/).

<Figure src="/img/ld/lct_haploblock.png" caption="Clustered by genotype, the lactase-persistence haplotype forms one uniform block of rows across LCT; every other haplotype is a mosaic. Grey lines tie each column to its position under the triangle."/>

<Tour name="ld/cluster_lct_haplotypes" caption="Cluster the haplotypes over LCT and then widen the window, with each step pointed out in JBrowse." />

## Thin a whole chromosome arm to a grid

The table grows with the square of the number of variants, so for a block tens
of megabases long, keep about one variant per 50 kb.

Our example is the 21 Mb inversion 2La of the malaria mosquito _Anopheles
gambiae_. Crossing over between its two arrangements is suppressed, so it is one
block of LD wherever both are common.

`common` is a PLINK fileset of common variants on arm 2L, at most one per 4 kb,
from the _Anopheles_ 1000 Genomes project
([2020](https://doi.org/10.1101/gr.262790.120)). Fetch it and list the Cameroon
samples:

```bash
# 3 MB; the build script made it from the project's phased haplotypes
for f in common.bed common.bim common.fam samples.meta.txt; do
  curl -fO https://jbrowse.org/demos/ag1000g/$f
done
# plink's --keep takes family and sample ID, here the same
awk -F'\t' '$3 == "CMgam" {print $1 "\t" $1}' samples.meta.txt > keep.CMgam.txt
```

Then thin the variants to a grid and correlate what is left:

<!-- from: scripts/build_ag1000g_ld.sh -->

```bash
# the display uploads n(n-1)/2 cells, and a thinned grid across an arm already
# reaches screen resolution, so keep roughly one variant per 50 kb
# the awk reads the position from the end of variant ids shaped like 2L_<pos>
plink2 --bfile common --allow-extra-chr --keep keep.CMgam.txt --maf 0.2 \
  --chr 2L --write-snplist --out sel
awk -F'_' -v g=50000 '{p=$NF+0; if (p >= nxt) {print $0; nxt = p + g}}' \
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

The track goes on the mosquito genome, which genomes.jbrowse.org hosts as
[anoGam3](https://genomes.jbrowse.org/ucsc/anoGam3/). Open it there, or run
`jbrowse add-assembly --genome anoGam3` to add this entry, plus some metadata,
to your own config:

```json
{
  "name": "anoGam3",
  "displayName": "A. gambiae (anoGam3)",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "anoGam3-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/anoGam3/bigZips/anoGam3.2bit",
      "chromSizes": "https://jbrowse.org/ucsc/anoGam3/anoGam3.chrom.sizes"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "NcbiSequenceReportAliasAdapter",
      "uri": "https://jbrowse.org/ucsc/anoGam3/anoGam3.sequence_report.tsv"
    }
  },
  "circularRefNames": ["chrM"],
  "geneticCodes": { "chrM": 5 }
}
```

```json addtrack loc=chr2L:1-49,000,000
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

To see which mosquitoes have the inversion, load it as one `<INV>` record with a
genotype per mosquito. `facet` splits the rows by the karyotype in the sample
sheet:

```json addtrack loc=chr2L:20,524,000-20,524,200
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

For Gabon's two tracks (`ag1000g_2l_gagam` and `ag1000g_2la_karyotype_gagam`),
replace `CMgam` with `GAgam` in the file names. One more track marks the
inversion and the insecticide-target gene _Vgsc_:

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

Open `chr2L` in a view on anoGam3 with that track on top and both pairs under
it:

<Figure src="/img/ld/anopheles_2la.png" caption="Arm 2L in two populations. LD spans the 2La inversion in Cameroon, where both arrangements are common, and not in Gabon, where almost every mosquito has two standard copies."/>

## On your own files

- Take one population at a time, and drop close relatives, who share long
  haplotypes whether or not anything was selected
- For a region of a few megabases, use the commands for _LCT_ and lower `--maf`
  until the triangle has as much detail as you need
- For a chromosome or an inversion, reduce your VCF to `calls.snvs.vcf.gz` as
  for _LCT_, convert it with the command below, and use the grid with your
  chromosome in `--chr` and your sample list in `--keep`, or no `--keep`
- The [`PlinkLDTabixAdapter`](/docs/config/plinkldtabixadapter) reads the output
  of either PLINK. Swap `uri` for your indexed table, with its `.csi` beside it

```bash
# names each variant <chromosome>_<position>, the shape the grid's awk reads
plink2 --vcf calls.snvs.vcf.gz --double-id --allow-extra-chr \
  --set-all-var-ids @_# --make-bed --out common
```

## Reproduce it end to end

[`build_lct_ld.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_lct_ld.sh)
builds the two _LCT_ triangles and a config that opens them. It:

- keeps the release's unrelated samples and splits them into Europeans and
  everyone else
- cuts a region wide enough to reach past both edges of the block, and prints
  mean r² against the lactase-persistence variant along it
- correlates the variants common in each group with PLINK
- adds a track of Fst, the allele frequency difference at each variant between
  the Europeans and everyone else

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_lct_ld.sh
bash build_lct_ld.sh                  # builds ./lct_ld_build/jbrowse2
npx --yes serve lct_ld_build/jbrowse2 # then open the printed URL
```

[`build_lct_haploblock.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_lct_haploblock.sh)
builds the haplotype rows from the same number of people in each population, and
[`build_ag1000g_ld.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ag1000g_ld.sh)
builds the mosquito tables, scoring each mosquito's karyotype from the variants
that mark the inversion
([Love et al. 2019](https://doi.org/10.1534/g3.119.400445)):

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ag1000g_ld.sh
bash build_ag1000g_ld.sh              # writes ./ag1000g_ld_build/jbrowse2
```

## See also

- [](/docs/tutorials/population_genomics)
- [](/docs/tutorials/analyze_trio)
- [](/docs/user_guides/variant_track)
- [](/docs/user_guides/multivariant_track)
- [](/docs/config_guides/variant_track)

## Citations

- 1000 Genomes Project Consortium (2015).
  [A global reference for human genetic variation](https://doi.org/10.1038/nature15393)
- Byrska-Bishop et al. (2022).
  [High-coverage whole-genome sequencing of the expanded 1000 Genomes Project cohort including 602 trios](https://doi.org/10.1016/j.cell.2022.08.004)
- Anopheles gambiae 1000 Genomes Consortium (2020).
  [Genome variation and population structure among 1142 mosquitoes of the African malaria vector species Anopheles gambiae and Anopheles coluzzii](https://doi.org/10.1101/gr.262790.120)
- Love et al. (2019).
  [In silico karyotyping of chromosomally polymorphic malaria mosquitoes in the Anopheles gambiae complex](https://doi.org/10.1534/g3.119.400445)
- Halldorsson et al. (2019).
  [Characterizing mutagenic effects of recombination through a sequence-level genetic map](https://doi.org/10.1126/science.aau1043)

[^plink19]:
    The page runs both programs. plink2 gained `--r2-phased` in its a6 alphas,
    so on earlier builds use PLINK 1.9 for r².
