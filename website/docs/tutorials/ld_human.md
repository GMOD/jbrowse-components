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

Variants that sit close together on a chromosome are often inherited together,
which is called linkage disequilibrium (LD). In Europeans, the mutation that
lets adults digest milk became common so fast that everything around it came
along, leaving one long block of LD at the lactase gene _LCT_. We draw that
block from the genotypes of the 1000 Genomes participants and find where it
ends.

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
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib,plink,plink2,node,jbrowse-cli,bedGraphToBigWig -->

## The data

The 1000 Genomes 30x release from NYGC
([Byrska-Bishop et al. 2022](https://doi.org/10.1016/j.cell.2022.08.004)), on
GRCh38. You don't need these files to follow the page: the track configs below
read the hosted results. The [build script](#reproduce-it-end-to-end) fetches
them to rebuild those results.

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

Cut the region twice: over the whole release, and over its European samples (the
panel, where the sweep happened).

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

PLINK correlates allele indicators, so we first reduce each slice to biallelic
SNVs, one record per position, with the IDs dropped:

<!-- from: scripts/build_lct_ld.sh -->

```bash
bcftools view -m2 -M2 -v snps panel.vcf.gz | bcftools norm -d both |
  bcftools annotate -x ID -Oz -o panel.snvs.vcf.gz
```

Then we pick common variants per cohort and correlate every pair. PLINK's table
has one row per pair, so we apply a minor allele frequency (MAF) floor to keep
it small enough for a browser to draw. The same reduction on `pooled.vcf.gz`
gives `pooled.snvs.vcf.gz` for the pooled table.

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

In the triangle, red means two variants are inherited together and white means
independent. The triangle is a matrix turned on its corner, so the vertical axis
is the distance between the two variants.

Point an [`LDTrack`](/docs/config/ldtrack) at the r² table (squared correlation
per variant pair) PLINK wrote:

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

In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
`encoding.color` is a color scale, and
[`encoding.color.field`](/docs/config/ldcolor/#slot-field), set under the
track's `displayDefaults`, sets its input to r² or D' (a second LD measure),
which this table both holds. For your own table, swap `uri` for the `.ld.gz`
that `tabix` indexed, with its `.csi` beside it.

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
  "uri": "https://hgdownload.soe.ucsc.edu/gbdb/hg38/recombRate/recombAvg.bw",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 100 } } }
  }
}
```

The second triangle is the same region in all the populations together, from the
table PLINK wrote for `pooled.snvs.vcf.gz`:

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

Open `chr2:134,000,000-137,150,000`, the window of the figure at the top of the
page. In Europeans one block covers _LCT_ and its neighbours, and it stops at a
peak in the recombination rate on each side. Pooled with everyone else, the
block breaks up over _LCT_, because the other populations have other haplotypes
there. Compute LD in one population at a time.

## See the haplotypes under the block {#clustering-lct-haplotypes-by-genotype}

The triangle summarises haplotypes, the variants on each chromosome along the
block. A variant track over the multi-population VCF shows them below it in
equal-width columns, one row per chromosome:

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

A subsample of the same size per population keeps each haplotype row visible.
`sub.samples` lists the first 25 unrelated sample IDs in each of six
populations, which
[`build_lct_haploblock.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_lct_haploblock.sh)
picks:

<!-- from: scripts/build_lct_haploblock.sh -->

```bash
bcftools view -S sub.samples --force-samples -Oz -o lct_1kg38_chr2_6pop.vcf.gz pooled.vcf.gz
```

The lactase-persistence variant, `rs4988235`, falls below the matrix's frequency
floor, so the figure marks it with UCSC's ClinVar track, filtered to the records
whose phenotype is lactase persistence:

```json addtrack
{
  "trackId": "hg38-clinvarMain",
  "name": "ClinVar Variants - ClinVar SNVs",
  "uri": "https://hgdownload.soe.ucsc.edu/gbdb/hg38/bbi/clinvar/clinvarMain.bb",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "filter": ["jexl:feature.phenotypeList=='LACTASE PERSISTENCE'"]
  }
}
```

Turn off the pooled triangle and the recombination rate. **Clustering → Cluster
rows by genotype...** in the track menu orders the rows by the variants in view,
so go to _LCT_ and its neighbour at `chr2:135,787,850-135,876,467`, run it
there, and then open `chr2:134,400,000-136,900,000`, which keeps the order. A
session does the same with the [`runClustering`](/docs/models/treesidebarmixin/)
and [`clusterRegion`](/docs/models/treesidebarmixin/) model properties:

<Figure src="/img/ld/lct_haploblock.png" caption="Clustered by genotype, the lactase-persistence haplotype forms one uniform block of rows across LCT; every other haplotype is a mosaic. Grey lines tie each column to its position under the triangle."/>

<Tour name="ld/cluster_lct_haplotypes" caption="Cluster the haplotypes over LCT and then widen the window, with each step pointed out in JBrowse." />

## Thin a whole chromosome arm to a grid

A table has a row for every pair, so it grows with the square of the number of
variants. For a block that is tens of megabases long, keep about one variant per
50 kb. The 2La inversion of the malaria mosquito _Anopheles gambiae_ is 21 Mb
long, and crossing over between its two arrangements is suppressed, so it is one
block of LD wherever both are common.

`common` is a PLINK fileset of the common variants on arm 2L from the
_Anopheles_ 1000 Genomes project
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

The track goes on the mosquito genome, which genomes.jbrowse.org hosts as
[anoGam3](https://genomes.jbrowse.org/ucsc/anoGam3/). Open it there, or run
`jbrowse add-assembly --genome anoGam3` to add this entry to your own config:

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
      "type": "NcbiSequenceReportAliasAdapter",
      "uri": "https://jbrowse.org/ucsc/anoGam3/anoGam3.sequence_report.tsv"
    }
  },
  "circularRefNames": ["chrM"],
  "geneticCodes": { "chrM": 5 }
}
```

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

To see which mosquitoes have the inversion, load it as one `<INV>` record with a
genotype per mosquito. A sample sheet gives each one's karyotype, and `facet`
splits the rows by it:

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

Gabon's two tracks are the same configs with `CMgam` replaced by `GAgam` in the
trackIds and file names (`ag1000g_2l_gagam` and `ag1000g_2la_karyotype_gagam`).
One more track marks the inversion and the insecticide-target gene _Vgsc_, with
both features written in the config:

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
  for _LCT_, convert it with the command below, and use the grid
- The [`PlinkLDTabixAdapter`](/docs/config/plinkldtabixadapter) reads the output
  of either PLINK. Swap `uri` for your indexed table, with its `.csi` beside it

```bash
# names each variant <chromosome>_<position>, which the grid's awk splits on _
plink2 --vcf calls.snvs.vcf.gz --double-id --allow-extra-chr \
  --set-all-var-ids @_# --make-bed --out common
```

## Reproduce it end to end

[`build_lct_ld.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_lct_ld.sh)
builds the two _LCT_ triangles and writes a ready-to-serve config. It:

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
    PLINK 1.9 and PLINK 2.0 are separate programs, and the page runs both.
    plink2 gained `--r2-phased` in its a6 alphas, so on earlier builds the r²
    step needs PLINK 1.9. The
    [`PlinkLDTabixAdapter`](/docs/config/plinkldtabixadapter) reads the column
    names of either program from the header, so output from either loads.
