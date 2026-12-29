---
title: Copy number at a resistance locus (soybean Rhg1)
sidebar_label: Copy number (soybean Rhg1)
description:
  Count the copies of Rhg1 in 123 resequenced soybean runs from read depth, sort
  the rows by copy number, and see which lines pair it with the resistant Rhg4
guide_category: Tutorials
tutorial_category: Copy number
search_tags: cnv
---

Soybean cyst nematode is a root parasite, and most varieties that resist it
carry extra copies of _Rhg1_, a 31 kb segment of chromosome 18 with four genes.
Most susceptible varieties have one copy, as does the Williams 82 reference, so
a variety's reads pile up there in proportion to its copies.

<Figure caption="Read depth across Rhg1 in four varieties rated resistant and two rated susceptible, in copies of the Williams 82 segment. The depth steps up where the repeat starts and back down where it ends." src="/img/soybean/rhg1_copies_by_variety.png" />

The ratings are the USDA collection's, for race 3 of the nematode, and the two
types of _Rhg1_ are named for PI 88788 (purple) and Peking (blue). We:

- open three assemblies over _Rhg1_ as a synteny view, each copy of the repeat a
  box
- count the copies in 123 sequencing runs of about 115 lines, one row per run,
  and sort the rows by copy number
- recover [Cook et al. 2014](https://doi.org/10.1104/pp.114.235952)'s two
  resistant classes: Peking-type lines at 3 copies, PI 88788-type lines mostly
  higher (3 to 12 here, against Cook's 7 to 10)
- load the SoySNP50K chip genotypes of 1,500 accessions with Fst and LD around
  the repeat
- set the same rows' _Rhg4_ copy number and allele under Peking's two _Rhg4_
  copies, which is [Patil et al. 2019](https://doi.org/10.1111/pbi.13086)'s
  pairing of Peking-type _Rhg1_ with the resistant _Rhg4_ allele of _GmSHMT08_

## Prerequisites

- a JBrowse instance, or [JBrowse Web](https://jbrowse.org/code/jb2/main/), to
  open the session links in
- `minimap2`, `samtools` and `htslib` (`bgzip`, `tabix`), to
  [align your own lines](#repeat-it-on-your-own-files)
- `vcftools` and `plink`, for Fst and LD on your own VCF

<!-- BEGIN GENERATED TUTORIAL_INSTALL minimap2,samtools,htslib,vcftools,plink,bcftools,bedGraphToBigWig,datasets,sra-tools -->

```bash
# Debian/Ubuntu
sudo apt install minimap2 samtools tabix vcftools bcftools sra-toolkit
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minimap2 samtools htslib vcftools \
  plink bcftools ucsc-bedgraphtobigwig ncbi-datasets-cli sra-tools
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/bedGraphToBigWig ~/.local/bin/datasets ~/.local/bin/dataformat
```

<!-- END GENERATED TUTORIAL_INSTALL minimap2,samtools,htslib,vcftools,plink,bcftools,bedGraphToBigWig,datasets,sra-tools -->

## The data

Every track reads a hosted result. You don't need these files to follow the
page; [Repeat it on your own files](#repeat-it-on-your-own-files) gives the
commands for your own lines, and the [build script](#reproduce-it-end-to-end)
rebuilds the hosted files.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                             | File                                                                                        |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| Copy number from read depth in 1 kb bins over the repeat, one line per row (columns `sample` and `cn`) | [soybean_rhg1_depth.bed.gz](https://jbrowse.org/demos/soybean/soybean_rhg1_depth.bed.gz)    |
| One row per line: its copy type and its GRIN race 3 rating                                             | [soybean_rhg1_rows.tsv](https://jbrowse.org/demos/soybean/soybean_rhg1_rows.tsv)            |
| SoySNP50K genotypes within 1 Mb of the repeat, 1,500 of the USDA collection's accessions               | [soybean_rhg1_chip.vcf.gz](https://jbrowse.org/demos/soybean/chip/soybean_rhg1_chip.vcf.gz) |
| One row per accession: species, Lee et al. 2015 haplotype, GRIN race 3 rating, the RAC SNP             | [chip_samples.tsv](https://jbrowse.org/demos/soybean/chip/chip_samples.tsv)                 |

</details>

## Open three assemblies over the repeat

The shared session stacks Jack (a PI 88788-type cultivar), Peking and Williams
82 (the reference, one copy) at _Rhg1_, each aligned to the one below it with
minimap2. Jack's assembly holds 3 of its roughly 11 copies.

- **Rhg1 repeat copies and their genes**, one track per assembly: each copy a
  box, with _GmAAT_, _GmSNAP18_ (alpha-SNAP), _PLAC8_ and _WI12_ placed on it
- **KASP markers for Rhg1 and Rhg4**:
  [Shi et al. 2015](https://doi.org/10.1186/s12864-015-1531-3)'s marker assays,
  placed by their primers

```json session config=https://jbrowse.org/demos/soybean/config.json
{
  "defaultSession": {
    "name": "Soybean Rhg1",
    "views": [
      {
        "type": "LinearSyntenyView",
        "tracks": ["soybean_rhg1_lanes"],
        "levelHeights": [35, 35],
        "views": [
          {
            "assembly": "Jack",
            "loc": "CM066140.1:1,629,547-1,757,532",
            "tracks": [{ "trackId": "soybean_rhg1_copies_Jack", "height": 66 }]
          },
          {
            "assembly": "Peking",
            "loc": "CM101198.1:1,709,059-1,837,044",
            "tracks": [
              { "trackId": "soybean_rhg1_copies_Peking", "height": 82 }
            ]
          },
          {
            "assembly": "GCF_000004515.6",
            "loc": "chr18:1,628,829-1,664,049",
            "tracks": [
              { "trackId": "soybean_rhg1_copies_Wm82", "height": 50 },
              { "trackId": "soybean_scn_kasp", "height": 30 }
            ]
          }
        ]
      }
    ]
  }
}
```

The top two rows show 128 kb and Williams 82's row 35 kb, so Williams 82's one
copy spans the width of the three above it.

<Figure src="/img/soybean/rhg1_assemblies.png" caption="Jack, Peking and Williams 82 at Rhg1, each copy of the repeat a box with its four genes. Each of Peking's copies carries an insertion in GmSNAP18, and all three copies map onto Williams 82's one." />

## Load read depth as one row per run

Every line's reads are aligned to Williams 82, which holds one copy, so a line
with ten copies piles ten times the flanks' depth onto the repeat.

- the BED holds one record per run per kilobase, with the ratio in a `cn` column
- the samples table names each line's type (Peking or PI 88788, from the reads
  at alpha-SNAP's codons and the RAC insertion) and its race 3 rating from GRIN
- `rows` gives each `sample` a row
- `encoding.color` bins `cn` into copy classes
- `rows.annotations` draws the type and the rating as strips beside the labels

```json addtrack config=https://jbrowse.org/demos/soybean/config.json loc=chr18:1,628,000-1,665,000
{
  "type": "FeatureTrack",
  "trackId": "rhg1_read_depth",
  "name": "Rhg1 copy number from read depth, one row per line",
  "assemblyNames": ["GCF_000004515.6"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/soybean/soybean_rhg1_depth.bed.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/soybean/soybean_rhg1_rows.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": {
        "field": "sample",
        "annotations": [
          {
            "field": "type",
            "scale": {
              "domain": ["Peking", "PI 88788", "unknown", "single copy"],
              "range": ["#2166ac", "#762a83", "#bdbdbd", "#f0f0f0"]
            },
            "legend": { "title": "Type" }
          },
          {
            "field": "grin_scn_race3",
            "scale": {
              "domain": [
                "Resistant",
                "Moderately Resistant",
                "Moderately Susceptible",
                "Susceptible"
              ],
              "range": ["#1a9850", "#a6d96a", "#fdae61", "#d73027"]
            },
            "legend": { "title": "GRIN SCN race 3" }
          }
        ]
      },
      "encoding": {
        "color": {
          "field": "cn",
          "scale": {
            "type": "threshold",
            "domain": [1.5, 2.5, 3.5, 5.5, 7.5, 9.5],
            "range": [
              "#f0f0f0",
              "#fee391",
              "#fec44f",
              "#fe9929",
              "#ec7014",
              "#cc4c02",
              "#662506"
            ],
            "names": ["1", "2", "3", "4 to 5", "6 to 7", "8 to 9", "10 or more"]
          },
          "legend": { "title": "Copies (read depth)" }
        }
      }
    }
  ]
}
```

The rows open in name order. Right-click any row inside the repeat, over _PLAC8_
at `chr18:1,645,500`, and the menu offers a sort on the value at that base:

<Figure src="/img/soybean/rhg1_depth_menu.png" caption="Rhg1 read depth, one row per line in name order, with the right-click menu open over PLAC8 and its sort item outlined." />

## Sort the rows by copy number

Click **Sort rows by cn here**, which orders the rows by the copy number each
line has at that base, highest first:

<Figure src="/img/soybean/rhg1_depth_sorted.png" caption="The same rows sorted by copy number at PLAC8. The Type strip shows PI 88788-type lines (purple) leading, Peking-type lines (blue) next at three copies, and single-copy lines last." />

<Tour name="soybean/sort_by_copy_number" caption="Sort the rows yourself: the right-click at PLAC8 and the menu item, pointed out in JBrowse." />

Each row is one run. **Edit colors/arrangement...** in the track menu opens a
**Color by** picker, which colors the rows by any column of the samples table.

## Read the chip panel around the repeat

The SoySNP50K chip genotyped the USDA soybean collection
([Song et al. 2015](https://doi.org/10.1534/g3.115.019000)). Three tracks read
it:

- **SoySNP50K within 1 Mb of Rhg1**: 1,500 accessions, ordered by a tree over
  their genotypes in the block
  [Lee et al. 2015](https://doi.org/10.1111/mec.13138) found around the repeat,
  with strips for species, Lee's haplotype, race 3 rating and Bayless et al.
  2019's RAC SNP
- **Fst per SNP, single- vs multi-copy**: 103 lines typed by the read depth
  above, 76 more by Lee's Table S1
- **r2 between SoySNP50K SNPs**: LD between every pair of SNPs in the window

```json session config=https://jbrowse.org/demos/soybean/config.json
{
  "defaultSession": {
    "name": "Soybean Rhg1 chip panel",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "GCF_000004515.6",
        "loc": "chr18:630,829-2,662,049",
        "tracks": [
          { "trackId": "soybean_rhg1_chip", "height": 480 },
          { "trackId": "soybean_rhg1_chip_fst_typed", "height": 100 },
          { "trackId": "soybean_rhg1_chip_ld", "height": 300 }
        ]
      }
    ]
  }
}
```

The figure keeps the Fst track alone: at this width the genotype rows draw as
stripes too fine to read, so zoom in on the repeat to read them.

<Figure src="/img/soybean/rhg1_chip.png" caption="Fst between single- and multi-copy lines over 2 Mb around Rhg1, the repeat shaded. The three tallest bars sit just past the repeat's right end." />

## Set Rhg4 beside the same rows

_Rhg4_, on chromosome 8, is _GmSHMT08_
([Liu et al. 2012](https://doi.org/10.1038/nature11651)). Peking's assembly
holds two copies of a 35.7 kb unit where Williams 82 holds one.

The **Rhg4 copy number from read depth** track keeps the _Rhg1_ rows' order.
Each label gives that line's _Rhg1_ copies, and a strip gives its _GmSHMT08_
allele, called from reads at Liu et al.'s two codons:

```json session config=https://jbrowse.org/demos/soybean/config.json
{
  "defaultSession": {
    "name": "Soybean Rhg4",
    "views": [
      {
        "type": "LinearSyntenyView",
        "tracks": ["soybean_rhg4_lanes"],
        "levelHeights": [45],
        "views": [
          {
            "assembly": "Peking",
            "loc": "CM101188.1:8,462,408-8,554,246",
            "tracks": [
              { "trackId": "soybean_rhg4_copies_Peking", "height": 40 }
            ]
          },
          {
            "assembly": "GCF_000004515.6",
            "loc": "chr8:8,345,470-8,385,174",
            "tracks": [
              { "trackId": "soybean_rhg4_copies_Wm82", "height": 30 },
              { "trackId": "soybean_rhg4_genes", "height": 60 },
              { "trackId": "soybean_scn_kasp", "height": 30 },
              { "trackId": "soybean_rhg4_depth", "height": 740 }
            ]
          }
        ]
      }
    ]
  }
}
```

<Figure src="/img/soybean/rhg4.png" caption="Peking's two Rhg4 copies over Williams 82's one, then Rhg4 read depth in the Rhg1 rows' order, with most single-copy lines hidden. Peking-type rows (blue strip) that carry Rhg4-a (black strip) nearly all read extra Rhg4 depth, darker orange for more copies." />

15 of the 23 called Peking-type rows carry Rhg4-a; no PI 88788-type row does.

## What does not reproduce

- Lee et al. 2015's Fig. 4a (Tajima's D and π around _Rhg1_) does not: the
  repeat's best window ranks 1,089th of 8,214 windows even with Lee's 10-SNP
  windows. The hosted config keeps the scan as the **Tajima's D, SoySNP50K**
  track, named for that result
- PI 597387 reads single copy where its chip haplotype and Patil et al. call it
  PI 88788-type
- _Rhg4_ copy number reads low for the multi-copy lines: Peking reads 1.6 to 1.8
  against Patil's 2.3, a mapping artefact over part of the unit
- Patil et al.'s threshold of 5.6 PI 88788-type copies is their hypothesis; the
  rows show which lines carry which alleles in a panel chosen for nematode work,
  not a dose response

## Repeat it on your own files

You need, on the same reference:

- reads for each line, or a BAM per line
- a samples table, a TSV whose first column names each row and whose other
  columns become strips and **Color by** choices
- a VCF of your panel for the chip steps

Align each line to the reference. `-Y` soft-clips supplementary alignments, so a
read crossing into an insertion keeps its bases:

<!-- from: scripts/build_soybean_cn_locus.sh omits: -T -->

```bash
minimap2 -Y -ax sr reference.fa line_1.fq.gz line_2.fq.gz | samtools sort -m 1G -o line.bam -
samtools index -c line.bam
```

A line's copy number in a 1 kb bin is its depth there over the median depth of
the bins beside the repeat. This writes a BED line per bin per line, for every
BAM in the folder:

```bash
# bins over the repeat, chr18:1,630,829-1,662,049, and its own width each side
awk 'BEGIN { OFS = "\t"; for (s = 1600000; s < 1694000; s += 1000) print "chr18", s, s + 1000 }' >bins.bed

# the track finds the sample and cn columns by these names
printf '#chrom\tstart\tend\tname\tsample\tcn\n' >depth.bed
for bam in *.bam; do
  samtools bedcov bins.bed "$bam" >coverage.txt
  # the median bin outside the repeat counts as one copy
  one=$(awk '$3 <= 1630000 || $2 >= 1663000 { print $4 }' coverage.txt | sort -n |
    awk '{ depth[NR] = $1 } END { print depth[int((NR + 1) / 2)] }')
  # the BAM's name is the sample name, as in the first column of the samples table
  awk -v one="$one" -v sample="${bam%.bam}" '{ cn = $4 / one
    printf "%s\t%s\t%s\t%.1f\t%s\t%.2f\n", $1, $2, $3, cn, sample, cn }' coverage.txt >>depth.bed
done
```

Then sort, compress and index it, and put it and your samples table in the
[track above](#load-read-depth-as-one-row-per-run):

<!-- from: scripts/build_soybean_cn_locus.sh -->

```bash
LC_ALL=C sort -k1,1 -k2,2n depth.bed | bgzip >depth.bed.gz
tabix -C -p bed depth.bed.gz
```

For a stack of your own assemblies, align each one to the one below it. A
`PAFAdapter` reads one PAF for the whole stack, so each sequence name carries
its assembly first, as `Jack#1#chr18`. Run this for each neighbouring pair, and
join the PAFs with `cat`:

<!-- from: scripts/build_soybean_cn_locus.sh -->

```bash
# -c writes the CIGAR the view draws indels from; --eqx splits matches from
# mismatches
minimap2 -c --eqx -x asm20 --secondary=no lower.fa upper.fa >adjacent.paf
```

Fst between two groups of samples, one name per line in each file:

<!-- from: scripts/build_soybean_rhg1_chip.sh -->

```bash
vcftools --gzvcf panel.vcf.gz --weir-fst-pop single_copy.txt --weir-fst-pop multi_copy.txt --out rhg1
```

vcftools writes `rhg1.weir.fst`. A bigWig of it loads as a quantitative track:

```bash
# awk: 1-based positions to a 0-based bedGraph, without the sites with no value
awk -v OFS='\t' 'NR > 1 && $3 !~ /nan/ { print $1, $2 - 1, $2, $3 }' rhg1.weir.fst |
  LC_ALL=C sort -k1,1 -k2,2n > rhg1_fst.bedGraph
samtools faidx reference.fa   # writes reference.fa.fai, which has the lengths
cut -f1,2 reference.fa.fai > chrom.sizes
bedGraphToBigWig rhg1_fst.bedGraph chrom.sizes rhg1_fst.bw
```

r² between every pair of SNPs in a region, which an `LDTrack` reads as a
`PlinkLDAdapter`:

<!-- from: scripts/build_soybean_rhg1_chip.sh -->

```bash
# --ld-window-r2 0 keeps every pair, so weak LD draws too
plink --vcf region.vcf.gz --allow-extra-chr --double-id --r2 --ld-window 99999 --ld-window-kb 3000 --ld-window-r2 0 --out rhg1_ld
```

## Reproduce it end to end

The three scripts build the hosted files; each checks for the tools it needs and
names any that is missing:

- `build_soybean_cn_locus.sh` fetches the Jack, Peking and Williams 82
  assemblies, aligns them over _Rhg1_, streams each line's reads from the SRA
  and keeps those near the repeat, and writes the depth rows and types
- `build_soybean_rhg1_chip.sh` takes the SoySNP50K VCF from SoyBase and writes
  the chip rows, Fst and LD; it also needs the Python package `msprime`
- `build_soybean_rhg4.sh` reuses the first script's reference and reads to draw
  _Rhg4_ and call each line's _GmSHMT08_ allele

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_soybean_cn_locus.sh
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_soybean_rhg1_chip.sh
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_soybean_rhg4.sh
bash build_soybean_cn_locus.sh soybean_cn_locus
bash build_soybean_rhg1_chip.sh soybean_cn_locus
bash build_soybean_rhg4.sh soybean_cn_locus
```

## See also

- [](/docs/user_guides/multirow_feature_track)
- [](/docs/tutorials/population_cnv)
- [](/docs/tutorials/ld_human)

## Citations

- Cook et al. (2012).
  [Copy number variation of multiple genes at Rhg1 mediates nematode resistance in soybean](https://doi.org/10.1126/science.1228746)
- Cook et al. (2014).
  [Distinct copy number, coding sequence, and locus methylation patterns underlie Rhg1-mediated soybean resistance to soybean cyst nematode](https://doi.org/10.1104/pp.114.235952)
- Lee et al. (2015).
  [Evolution and selection of Rhg1, a copy-number variant nematode-resistance locus](https://doi.org/10.1111/mec.13138)
- Bayless et al. (2019).
  [The rhg1-a (Rhg1 low-copy) nematode resistance source harbors a copia-family retrotransposon within the Rhg1-encoded alpha-SNAP gene](https://doi.org/10.1002/pld3.164)
- Patil et al. (2019).
  [Whole-genome re-sequencing reveals the impact of the interaction of copy number variants of the rhg1 and Rhg4 genes on broad-based resistance to soybean cyst nematode](https://doi.org/10.1111/pbi.13086)
- Liu et al. (2012).
  [A soybean cyst nematode resistance gene points to a new mechanism of plant resistance to pathogens](https://doi.org/10.1038/nature11651)
- Song et al. (2015).
  [Fingerprinting soybean germplasm and its utility in genomic research](https://doi.org/10.1534/g3.115.019000)
- Shi et al. (2015).
  [SNP identification and marker assay development for high-throughput selection of soybean cyst nematode resistance](https://doi.org/10.1186/s12864-015-1531-3)
