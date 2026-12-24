---
title: GWAS / Manhattan track
description:
  Visualize genome-wide association study results as an interactive Manhattan
  plot
guide_category: Track types
---

The GWAS track renders results as a Manhattan plot: -log₁₀(p-value) on the Y
axis, genomic position on the X axis. Points support LocusZoom-style r² LD
coloring to show linkage to an index SNP.

<Figure caption="A GWAS track as a Manhattan plot, each point a variant at its -log₁₀(p)." src="/img/gwas/manhattan.png" />

The embedded
[Pan-UKB GWAS example](https://jbrowse.org/storybook/lgv/pan-ukb-gwas/) browses
the Pan-UK Biobank catalog of ~7,200 phenotypes, reading each trait's summary
statistics from the Pan-UKBB public S3 bucket.

## Example file

To try the track without preparing anything, paste this hg19 BMI GWAS summary
statistics file (with `neg_log_pvalue` as the score column) into the
[Add track](#adding-a-gwas-track) form:

```text
https://s3.amazonaws.com/jbrowse.org/genomes/hg19/gwas/summary_stats.txt.gz
```

Its peaks include FTO at chr16:53.8 Mb, TMEM18, MC4R and SEC16B. The file has no
LD data; the LD-colored demo below pairs `gwas_giant-bmi_meta_women-only.gz`
with a PLINK table, both under `jbrowse.org/demos/gwas/`.

## Public data sources

Public GWAS repositories use differing column layouts. A table with one position
column loads as it is once bgzipped and tabix-indexed; the
[config guide](/docs/config_guides/gwas_track) has the preprocessing pipeline.

| Source                                                                  | Notes                                                                |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| [GWAS Catalog](https://www.ebi.ac.uk/gwas/downloads/summary-statistics) | Harmonized TSV; needs bgzip + tabix                                  |
| [Pan-UKB](https://pan.ukbb.broadinstitute.org)                          | GRCh37 bgzipped TSV; loads with `scoreColumn: neglog10_pval_meta_hq` |
| [FinnGen](https://finngen.fi/en/access_results)                         | tabix-indexed TSV; loads with `scoreColumn: mlogp`                   |
| [Open GWAS](https://gwas.mrcieu.ac.uk)                                  | VCF format; not directly compatible                                  |

FinnGen writes chromosome X as `23`, so the assembly's
[`refNameAliases`](/docs/config_guides/assemblies) must name it.

## LD data

With an LD file loaded, the track colors points by r² to an index SNP, marking
the nearby variants in linkage with the lead signal. JBrowse picks the index as
described under [Adding a GWAS track](#adding-a-gwas-track).

<Figure caption="LD coloring at STAT4: the lead SNP is the diamond, and other points shade by their r² to it." src="/img/gwas/locuszoom_ld.png" />

The embedded
[LocusZoom-style LD example](https://jbrowse.org/storybook/lgv/locus-zoom-ld/)
runs this r² coloring live in a React app, over an LD triangle. The triangle is
a separate track drawing r² between every pair of nearby variants as a heatmap,
read from a PLINK LD file; the
[linkage disequilibrium tutorial](/docs/tutorials/ld_human) builds one.

LD data must be a PLINK LD table, 1.9's `.ld` or 2.0's `.vcor`, bgzipped or not.
Generate it from:

- **Your own cohort:**
  `plink2 --r2-unphased --ld-window-kb 1000 --ld-window-r2 0`, or 1.9's
  `plink --r2 --ld-window 99999 --ld-window-kb 1000 --ld-window-r2 0` (1.9
  otherwise pairs each variant with only its next 9).[^ld-snp]
- **A reference panel:** 1000 Genomes phase 3 at
  `ftp.1000genomes.ebi.ac.uk/vol1/ftp/release/20130502/`, subset to EUR, AFR,
  EAS, AMR or SAS. Point `bcftools` at the `.bcf` files under
  `supporting/bcf_files/`; a remote region of the `.vcf.gz` beside them fails
  with "Illegal seek".

[^ld-snp]:
    A table written with `--ld-snp` holds r² to the SNPs it lists, so only those
    can be the index, and the track names them when another SNP is picked.

## Clumping the peak

A peak is one signal smeared across every variant in LD with the causal one.
`plink2 --clump` groups the variants by signal into clumps, each an index
variant plus the variants whose signal it accounts for. The clumps load as an
interval track under the Manhattan lane.

The reference panel is a region of 1000 Genomes, fetched over HTTP without
downloading the file:

```bash
BCF=https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/release/20130502/supporting/bcf_files/ALL.chr16.phase3_shapeit2_mvncall_integrated_v5.20130502.genotypes.bcf
curl -fsSLO https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/release/20130502/integrated_call_samples_v3.20130502.ALL.panel
awk 'NR>1 && $3=="EUR"{print $1}' integrated_call_samples_v3.20130502.ALL.panel > eur.samples

# -r is a region request, so 900 kb costs 900 kb rather than the 450 MB chromosome
bcftools view -r 16:53400000-54300000 -S eur.samples -m2 -M2 -v snps \
  -q 0.01:minor -Oz -o fto.vcf.gz "$BCF"

# --set-missing-var-ids is not optional: plink2 refuses a dataset where the ID
# '.' appears twice, and an unnamed variant is common in a reference panel
plink2 --vcf fto.vcf.gz --double-id --set-missing-var-ids @:# \
  --rm-dup force-first --make-bed --out fto
```

`--clump` then reads the summary statistics themselves. The columns are named
rather than positional, and `--clump-log10 input-only` tells plink2 the p-value
column is already -log10, as `neg_log_pvalue` is:

```bash
# plink2 reads the header, so the leading '#' on '#chrom' has to go
gzip -dc summary_stats.txt.gz | sed '1s/^#//' > stats.txt

plink2 --bfile fto --clump stats.txt --clump-log10 input-only \
  --clump-p-field neg_log_pvalue --clump-id-field rsid \
  --clump-log10-p1 7.3 --clump-log10-p2 2 --clump-r2 0.2 --clump-kb 500 --out fto

# clump to BED: SP2 names the members, and the .bim says where each one is, so
# the span is their lowest and highest position
awk 'NR==FNR{pos[$2]=$4; next} FNR>1 {n=split($11,m,","); lo=$2; hi=$2
    for(i=1;i<=n;i++){p=pos[m[i]]; if(p){if(p<lo)lo=p; if(p>hi)hi=p}}
    printf "%s\t%d\t%d\t%s (%d variants)\n", $1, lo-1, hi, $3, $5}' \
  fto.bim fto.clumps | sort -k2,2n > clumps.bed
```

Over the example file that gives three clumps at FTO, and the big one shows what
the peak is tagging: index `rs1121980`, 51 variants, spanning 51 kb of FTO's
first intron. Load `clumps.bed` through a
[`BedAdapter`](/docs/config/bedadapter) beside the GWAS track.

## Adding a GWAS track

Open the track selector, choose **Add track...** in its ☰ menu, and give the
GWAS file, plus its tabix index unless it sits at `<file>.tbi`.

- A `.txt.gz` or `.txt.bgz` opens as a GWAS track. For a `.bed.gz` or `.tsv.gz`,
  choose **GWAS adapter** under **Adapter type**, which offers it below the
  field.
- _Score column_ and _Score transform_ name the column and how it maps onto
  -log₁₀(p) (the [`scoreColumn`](/docs/config/gwasadapter/#slot-scorecolumn) and
  [`scoreTransform`](/docs/config/gwasadapter/#slot-scoretransform) slots). The
  [dog selection tutorial](/docs/tutorials/dog10k_selection#scanning-the-genome-for-toy-versus-giant-fst-peaks)
  plots an Fst column this way.
- _PLINK LD table_ (optional) takes a `.ld` or `.vcor`, bgzipped or not. A
  bgzipped one gets a field for its tabix index.

With an LD table the track opens colored by r² to an index SNP. JBrowse picks
the highest-scoring SNP on screen; right-click any point or use the track menu's
**LD** submenu to change it. A session spec can
[name the index SNP](/docs/config_guides/gwas_track#example) to open on.

With several GWAS tracks open, each picks its own index. Right-click a point and
choose **Color all GWAS tracks by LD to ...** to set one index on every track in
the view that has an LD file. Where two studies share a signal, the same high-r²
SNPs then top both peaks.

To compare many studies, stack them as rows of one track: select the GWAS tracks
in the track selector, open the selection cart and choose **Create multi-row
track...**. The stack has one index SNP and one axis. The config guide shows
[a stack written as config](/docs/config_guides/gwas_track#several-studies),
with a significance line.

## See also

- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/variant_track)
- [Linkage disequilibrium tutorial](/docs/tutorials/ld_human)
- [](/docs/tutorials/bxd_qtl)
- [GWAS track configuration](/docs/config_guides/gwas_track)
- [GWASAdapter config schema](/docs/config/gwasadapter)
