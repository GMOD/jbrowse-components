---
title: 'Structural variants (Cancer GIAB) part 2: copy number'
sidebar_label: SVs (Cancer GIAB pt 2, copy number)
description:
  Load published copy-number callsets and a depth and B-allele frequency track
  for a hypodiploid tumor, and check copy number at driver genes
guide_category: Tutorials
tutorial_category: Cancer genomics
---

A tumor gains and loses whole stretches of chromosome, and the gains and losses
that cover a cancer gene drive the tumor's progression. HG008-T, the tumor of
the C-GIAB matched pair, is hypodiploid: 35 chromosomes down from 46, with
widespread arm-level loss
([Wagner et al. 2026](https://doi.org/10.64898/2026.05.01.722316)). Starting
from the assembly, reads and benchmark that
[part 1](/docs/tutorials/sv_visualization_cgiab) loads, we read its copy number
from four published callsets, the read depth and the B-allele frequency, at the
pancreatic cancer drivers _CDKN2A_, _TP53_, _SMAD4_ and _KRAS_. We:

- load four copy-number callsets as tracks: DRAGEN's segments, NYGC's segments
  and log2 ratio, Wakhan's copy number per haplotype as a multi-row feature
  track, and the benchmark's absolute copy number
- build binned depth from the reads with HiFiCNV and B-allele frequency with
  bcftools, and load both as scatter tracks beside the callsets
- load tumor and matched-normal coverage as one multi-wiggle track, drawn as
  overlapping scatter
- navigate to each driver gene and read its copy-number call against depth and
  B-allele frequency

## Prerequisites

The walkthroughs also run on the hosted
[C-GIAB demo](https://jbrowse.org/code/jb2/latest/?config=https://jbrowse.org/demos/cgiab/config.json).
Building your own instance needs:

- The JBrowse instance, the `GRCh38_GIABv3` assembly, CRAMs and benchmark tracks
  that [part 1](/docs/tutorials/sv_visualization_cgiab) builds
- The command-line tools below, with the minimum versions in parentheses:
  - [megadepth](https://github.com/ChristopherWilks/megadepth) (v1.2.0 or
    later), for the coverage tracks
  - [HiFiCNV](https://github.com/PacificBiosciences/HiFiCNV) (v1.0 or later),
    for the binned depth track
  - [bcftools](http://www.htslib.org/) (v1.21 or later), for the B-allele
    frequency track
  - [tabix](http://www.htslib.org/doc/tabix.html) (v1.21 or later), to index the
    heterozygous sites
  - `bedGraphToBigWig` from the
    [UCSC utilities](https://hgdownload.soe.ucsc.edu/admin/exe/)

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,htslib,bedGraphToBigWig,megadepth,hificnv -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools htslib \
  ucsc-bedgraphtobigwig megadepth hificnv
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib,bedGraphToBigWig,megadepth,hificnv -->

Without conda, megadepth and HiFiCNV install from their release binaries:

```bash
wget https://github.com/ChristopherWilks/megadepth/releases/download/1.2.0/megadepth
chmod +x megadepth && sudo mv megadepth /usr/local/bin/
# --strip-components=1: drop the top-level folder of the release tarball
# --wildcards '*/hificnv': extract the binary alone
curl -L https://github.com/PacificBiosciences/HiFiCNV/releases/download/v1.0.1/hificnv-v1.0.1-x86_64-unknown-linux-gnu.tar.gz \
  | tar xz --strip-components=1 -C /usr/local/bin --wildcards '*/hificnv'
```

## The data

The copy-number call sets are on the C-GIAB FTP, and the tracks over them read
copies of the files on jbrowse.org by URL. The depth, B-allele frequency and
coverage tracks read local files that the commands below write from the CRAMs of
part 1, so run
[the build script](/docs/tutorials/sv_visualization_cgiab#reproduce-it-end-to-end)
first, or follow the same commands on your own reads. The script keeps C-GIAB's
long file names, such as
`HG008-T_PacBio-HiFi-Revio_20240125_116x_GRCh38-GIABv3.cram.all.bw`, and adds
tracks over them, where the configs below use shorter names.

| What it is                                                                       | File                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The V0.5 draft benchmark SV and CNV calls                                        | [NIST_HG008-T_somatic-stvar-CNV_DraftBenchmark_V0.5-20260318/](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/NIST_HG008-T_somatic-stvar-CNV_DraftBenchmark_V0.5-20260318/)                    |
| DRAGEN's somatic SV and CNV calls (Illumina)                                     | [standard/](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/DRAGEN-v4.2.4_ILMN-WGS_20240312/standard/)                                                                                          |
| NYGC's somatic SVs, annotated CNV segments and BIC-seq2 log2 ratio (Illumina)    | [GRCh38-GIABv3/](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/NYGC-somatic-pipeline_20240412/GRCh38-GIABv3/)                                                                                 |
| Wakhan's haplotype-specific copy number and LOH segments (HiFi phased with Hi-C) | [bed_output/](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/NIH_HiFi-HiC_Wakhan-CNA_20240424/bed_output/)                                                                                     |
| The earlier Wakhan run's Clair3 tumor small-variant calls                        | [merge_output_tumor.vcf.gz](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/NIH_HiFi_Wakhan-CNA_20240308/vcf_inputs/merge_output_tumor.vcf.gz)                                                  |
| The normal's germline calls                                                      | [HG008-N-P.GRCh38.deepvariant.phased.vcf.gz](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/PacBio_Revio_20240125/pacbio-wgs-wdl_germline_20240206/HG008-N-P.GRCh38.deepvariant.phased.vcf.gz) |

## Load the three further copy-number callsets

C-GIAB publishes copy-number calls on this pair from four groups, each reporting
a different quantity:

| Callset                                                                                                                                  | Called from                           | Each segment has                                                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| NIST V0.5 draft benchmark                                                                                                                | assembly comparison plus read support | absolute total and per-haplotype copy number                                                     |
| [Wakhan](https://github.com/KolmogorovLab/Wakhan)                                                                                        | PacBio HiFi, phased with Hi-C         | copy number per parental haplotype, with loss-of-heterozygosity (LOH) intervals in a second file |
| NYGC somatic pipeline, [BIC-seq2](https://doi.org/10.1073/pnas.1110574108)                                                               | Illumina WGS                          | log2 tumor-versus-normal copy ratio, and the genes the segment covers                            |
| [DRAGEN](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/DRAGEN-v4.2.4_ILMN-WGS_20240312/) | Illumina WGS                          | integer copy number, minor-haplotype copy number and minor allele frequency                      |

Read the other callsets against the benchmark CNV BED that
[part 1](/docs/tutorials/sv_visualization_cgiab#the-benchmark-sv-and-cnv-calls)
adds, whose copy numbers are absolute, so CN 2 marks a diploid region.

### Load DRAGEN's copy-number segments

DRAGEN's CNV calls load as an indexed VCF, one record per segment. Record IDs
read `DRAGEN:CNLOH:chr9:22631070-22939213` (copy-neutral loss of
heterozygosity), so the label shows the class from the second field:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "hg008t_dragen_cnv",
  "name": "HG008-T DRAGEN somatic CNV (Illumina)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/giab/dragen_4.2.4_HG008-mosaic_tumor.cnv.vcf.gz"
  },
  "displayDefaults": {
    "records": { "labels": { "name": "jexl:split(feature.name,':')[1]" } }
  }
}
```

### Load NYGC's segments and log2 copy ratio

C-GIAB publishes the NYGC CNV output in two forms.
`HG008-T--HG008-N.cnv.annotated.v7.final.bed` loads as is, because the adapter
reads column names from its `#` header line.

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg008t_nygc_cnv",
  "name": "HG008-T NYGC CNV calls, annotated (BIC-seq2)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BedAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/giab/HG008-T--HG008-N.cnv.annotated.v7.final.bed"
  },
  "displayDefaults": {
    "compactness": "compact",
    "encoding": {
      "color": {
        "field": "type",
        "scale": {
          "domain": ["DEL", "DUP"],
          "range": ["#2166ac", "#b2182b"],
          "names": ["Loss (DEL)", "Gain (DUP)"]
        },
        "legend": { "title": "Call" }
      }
    },
    "labels": { "name": "jexl:feature.type+' '+feature.cytoband" }
  }
}
```

`HG008-T--HG008-N.bicseq2.txt` is the same segmentation with one log2 ratio per
segment, which one `awk` command converts to a bedGraph:

<!-- from: scripts/build_sv_visualization_cgiab.sh -->

```bash
# column 9 is log2.copyRatio; $2-1 converts the 1-based start to 0-based
awk 'NR>1 {printf "%s\t%d\t%d\t%.4f\n", $1, $2-1, $3, $9}' \
  HG008-T--HG008-N.bicseq2.txt > HG008-T_bicseq2_log2ratio.bedgraph
```

We'll plot it as bars from zero on a fixed axis, so a step means the same thing
from one window to the next. A homozygous deletion has almost no reads, so its
ratio, near -8, runs off the bottom of the axis. A balanced region sits above
zero because BIC-seq2 normalizes on total read counts and HG008-T is
hypodiploid.

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "hg008t_bicseq2",
  "name": "HG008-T copy ratio, segmented (NYGC BIC-seq2, log2 T/N)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BedGraphAdapter",
    "uri": "HG008-T_bicseq2_log2ratio.bedgraph"
  },
  "displayDefaults": {
    "mark": "bar",
    "encoding": {
      "y": {
        "scale": { "domainMin": -2, "domainMax": 2 },
        "axis": { "grid": true, "title": "log2 tumor/normal" }
      }
    }
  }
}
```

### Load Wakhan's copy number per haplotype

Wakhan's `HG008_HiFi_HiC_copynumbers_segments.bed` is long format, one row per
haplotype, with no `#` on its column-name line:

```text
chr	start	end	copynumber_state	coverage	haplotype
chr1	0	23750000	2	106.025	1
chr1	23750001	119650000	0.72	58.025	1
```

Each segment's row is in its `haplotype` column, so we use
[`LinearMultiRowFeatureDisplay`](/docs/config/linearmultirowfeaturedisplay) and
set [`rows`](/docs/config/linearmultirowfeaturedisplay/#slot-rows) to
`haplotype`. The adapter names its columns with
[`columnNames`](/docs/config/bedadapter/#slot-columnnames):

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg008t_wakhan_hifi_hic",
  "name": "HG008-T Wakhan copy number per haplotype (HiFi + Hi-C)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BedAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/giab/HG008_HiFi_HiC_copynumbers_segments.bed",
    "columnNames": [
      "chrom",
      "start",
      "end",
      "copynumber_state",
      "coverage",
      "haplotype"
    ]
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "haplotype",
      "encoding": {
        "color": {
          "field": "copynumber_state",
          "scale": {
            "type": "threshold",
            "domain": [0.5, 1.5],
            "range": ["#2166ac", "#bdbdbd", "#f4a582"],
            "names": ["Haplotype lost (0)", "One copy", "Two or more copies"]
          },
          "legend": { "title": "Copy number per haplotype" }
        }
      }
    }
  ]
}
```

A `copynumber_state` of `0` marks a haplotype lost across an arm (LOH), and `1`
is the normal single copy. The state is a fitted value, so read it beside the
row's `coverage`: on chr9 haplotype 1 has the same coverage on both arms, and
Wakhan gives it two copies on most of 9p and one on most of 9q, where the
benchmark calls one copy on nearly all of chr9. **Advanced → Edit plot...** in
the track menu shows `rows` and `encoding` as text and applies edits to the open
track.

## Build depth-per-bin and B-allele frequency tracks {#building-depth-per-bin-and-b-allele-frequency-tracks}

[HiFiCNV](https://github.com/PacificBiosciences/HiFiCNV) writes a binned depth
track from the tumor reads:

<!-- from: scripts/build_sv_visualization_cgiab.sh -->

```bash
# C-GIAB publishes no index for the VCF, so make one first
tabix -f -C -p vcf merge_output_tumor.vcf.gz
# the depth output is <prefix>.<sample>.depth.bw, named for the --bam sample,
#   so this run writes hificnv.<sample>.depth.bw
# the hosted demo renames it HG008-T.hificnv.depth.bw, the uri below
# --maf: the Clair3 tumor small-variant VCF from the C-GIAB Wakhan run;
#   HiFiCNV reads AD from it for the allele-frequency output
# --bam: the reads, for depth
hificnv --bam HG008-T.cram --ref GRCh38.fa --maf merge_output_tumor.vcf.gz \
  --output-prefix hificnv
```

We'll load the depth as bars:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "hg008_depth",
  "name": "HG008-T HiFiCNV depth",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "HG008-T.hificnv.depth.bw"
  },
  "displayDefaults": { "mark": "bar" }
}
```

To compare the depth with the callsets, give it a fixed axis from **Y axis... →
Min** and **Max**, so a halving in depth shows as a lower level. Open
`chr9:21,925,000-21,995,000`, around _CDKN2A_, with the depth above the four CNV
callsets:

<Figure caption="The tumor's depth falls to zero over a 20 kb deletion at CDKN2A. The benchmark and NYGC call it, DRAGEN and Wakhan do not; the CDKN2A figure below shows the reads." src="/img/sv_cgiab/cnv_callset_comparison.png" />

**B-allele frequency** (BAF) is the fraction of tumor reads with the alternate
allele, drawn unfolded. A balanced region is one band at 0.5, and a region with
LOH (one parental copy gone) splits into two bands at 0 and 1. Build it by
piling up the tumor reads at the sites the **normal** calls heterozygous and
taking the alt fraction:

<!-- from: scripts/build_sv_visualization_cgiab.sh -->

```bash
# het sites come from the normal, because LOH sites are homozygous in the tumor
# -v snps: an indel site would read as 0, which looks like LOH
bcftools view -g het -v snps -Oz -o hets.vcf.gz \
  HG008-N-P.GRCh38.deepvariant.phased.vcf.gz
tabix -f -C -p vcf hets.vcf.gz
cut -f1,2 GRCh38.fa.fai > GRCh38.chrom.sizes

# -q 1 drops multi-mapped reads, -Q 0 leaves HiFi base qualities alone
# -I skips indels, whose records repeat a position and stop bedGraphToBigWig
bcftools mpileup -I -f GRCh38.fa -T hets.vcf.gz -a AD -q 1 -Q 0 HG008-T.cram |
  bcftools query -f '%CHROM\t%POS\t[%AD]\n' |
  # unfolded alt fraction at sites with depth 10 or more
  awk -F'[\t,]' '{d=$3+$4; if (d>=10) printf "%s\t%d\t%d\t%.4f\n",$1,$2-1,$2,$4/d}' |
  LC_COLLATE=C sort -k1,1 -k2,2n > baf.bedgraph
bedGraphToBigWig baf.bedgraph GRCh38.chrom.sizes HG008-T_baf.bcftools.bw
```

Plot it as a scatter over a fixed range a little wider than 0 to 1, so points at
0 and 1 clear the track's edges. Zoomed out, the default bigWig summary paints
an LOH arm as a solid block of full height. A high
[`data.resolution`](/docs/config/wiggledata/), in points per pixel, fetches raw
per-site values at the zoom levels of these figures:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "HG008-T_baf",
  "name": "HG008-T B-allele frequency (BAF)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "HG008-T_baf.bcftools.bw"
  },
  "displayDefaults": {
    "data": { "resolution": 1000 },
    "mark": "point",
    "encoding": {
      "size": 1,
      "y": { "scale": { "domainMin": -0.05, "domainMax": 1.05 } }
    }
  }
}
```

The chromosome figures add UCSC's cytobands as a track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "grch38_cytobands",
  "name": "Cytobands (UCSC hg38)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BedAdapter",
    "uri": "https://jbrowse.org/ucsc/hg38/hg38.cytoBand.txt.gz",
    "columnNames": ["chrom", "chromStart", "chromEnd", "name", "gieStain"]
  }
}
```

Figures zoomed out to megabases draw depth and BAF without reads, since a pileup
does not draw at that zoom. They draw the depth as points, from **Plot type →
Scatter** in its track menu.

<Figure caption="Chromosome 3: the p-arm's depth halves and its BAF splits to 0 and 1, one copy lost with LOH; the q-arm holds two copies with BAF at 0.5." src="/img/sv_cgiab/cnv_depth_baf.png" />

## Check copy number at four pancreatic cancer drivers

We check copy number at _KRAS_, _CDKN2A_, _TP53_ and _SMAD4_. The _KRAS_, _TP53_
and _SMAD4_ figures below show the gene's MANE Select (standard reference)
transcript above the other tracks, from NCBI's MANE track labelled by gene
symbol:

```json addtrack
{
  "trackId": "mane_hg38",
  "name": "MANE Select (NCBI RefSeq 1.4)",
  "uri": "https://jbrowse.org/genomes/GRCh38/mane/MANE.GRCh38.v1.4.refseq.bb",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": { "labels": { "name": "geneSymbol" } }
}
```

For a first check, load the tumor and normal coverage from
[goleft indexcov](https://github.com/brentp/goleft/tree/master/indexcov) as one
multi-wiggle track, one bigWig per sample. indexcov scales each sample by its
median depth, so the two compare directly. It writes a per-sample table, so the
track below reads the demo's bigWig copies; swap each `uri` for your sample's
bigWig:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "hg008_cnv_indexcov",
  "name": "HG008 normal vs tumor coverage (indexcov)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "name": "HG008-N (normal)",
        "type": "BigWigAdapter",
        "bigWigLocation": {
          "uri": "https://jbrowse.org/demos/cgiab/HG008-N_indexcov.bw"
        }
      },
      {
        "name": "HG008-T (tumor)",
        "type": "BigWigAdapter",
        "bigWigLocation": {
          "uri": "https://jbrowse.org/demos/cgiab/HG008-T_indexcov.bw"
        }
      }
    ]
  }
}
```

**Plot type → Overlapping → Scatter** in its track menu draws the two samples as
points in one band, with a key naming each sample's color. **Y axis... → Min**
and **Max** at 0 and 3 stops indexcov's centromere spikes from flattening every
plateau.

Zoom to a region and open the benchmark CNV BED.

<Video src="/media/sv_cgiab/copy_number_layout.mp4" caption="Plot type → Overlapping → Scatter on the coverage track, drawing the two rows as one band of points." />

<Figure caption="Chromosome 5: on 5q the tumor's coverage falls below the normal's and the BAF splits to 0 and 1, one copy lost; on 5p the two overlap, with a small gain." src="/img/sv_cgiab/cnv_with_bed_track.png" />

### Find the homozygous deletion at CDKN2A

Navigate to `CDKN2A` on chr9.

megadepth writes each CRAM's per-base coverage as a bigWig:

<!-- from: scripts/build_sv_visualization_cgiab.sh -->

```bash
megadepth HG008-T.cram --bigwig
```

Load the tumor and matched normal per-base coverage as one
[multi-quantitative track](/docs/user_guides/quantitative_track), one row per
sample, with an explicit score range. The two bigWigs are the `megadepth`
outputs for each sample's CRAM; swap in yours:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "hg008_tn_perbase",
  "name": "HG008 tumor vs matched normal coverage (per-base)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "name": "HG008-T (tumor)",
        "type": "BigWigAdapter",
        "color": "#e41a1c",
        "bigWigLocation": { "uri": "HG008-T.cram.all.bw" }
      },
      {
        "name": "HG008-N (normal)",
        "type": "BigWigAdapter",
        "color": "#377eb8",
        "bigWigLocation": { "uri": "HG008-N.cram.all.bw" }
      }
    ]
  },
  "displayDefaults": {
    "mark": { "type": "bar", "extent": "none" },
    "encoding": {
      "y": {
        "scale": { "domainMin": 0, "domainMax": 80 },
        "axis": { "grid": false }
      }
    },
    "height": 280
  }
}
```

The figure adds the tumor's HiFi reads, from a slice of the CRAM part 1 loads,
with split reads in a section of their own:

```json addtrack
{
  "trackId": "hg008_t_reads_cdkn2a",
  "name": "HG008-T PacBio HiFi reads",
  "uri": "https://jbrowse.org/demos/cgiab/HG008-T_PacBio-HiFi-Revio_116x.demo_slices.bam",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": { "unit": "chain", "facet": "split" }
}
```

<Figure caption="The tumor has no reads over a 20 kb deletion that takes two of CDKN2A's three exons, while the normal's coverage is flat; the tumor's split reads join the two sides." src="/img/sv_cgiab/driver_cdkn2a_deletion.png" />

### Separate two kinds of LOH on chromosome 17

Open chromosome 17 whole with the depth track above the BAF.

<Figure caption="Chromosome 17 loses heterozygosity end to end (BAF at 0 and 1), but only the first 40 Mb, TP53 included, lose a copy; past 40 Mb the depth holds, two copies of one allele." src="/img/sv_cgiab/cnv_chr17_loh.png" />

Depth and BAF together separate the states: flat depth with one BAF band at 0.5
is balanced diploid, flat depth with BAF split to 0 and 1 is copy-neutral LOH,
halved depth with a split BAF is a single-copy loss with LOH, and raised depth
with BAF at 1/3 and 2/3 is an allelic gain.

The benchmark BED's `hap1_copy_number` and `hap2_copy_number` columns hold the
per-haplotype copy number. Click a CNV feature to see both.

### Read the KRAS gain and the SMAD4 loss

Navigate to _KRAS_ on chr12.

<Figure caption="A 2 Mb gain over KRAS: the copy ratio and depth step up, the BAF splits into bands near 1/3 and 2/3, and the benchmark calls CN 3 (2|1)." src="/img/sv_cgiab/driver_kras_gain.png" />

Navigate to _SMAD4_ on chr18. The copy-ratio track fills one color above its
`origin` of 0 and another below, on a symmetric axis, so a step down and a step
up fill equally.

<Figure caption="18q holds one copy (CN 1) from about 28.5 Mb to the end, SMAD4 included: there the tumor's coverage falls below the normal's and the BAF splits to 0 and 1, LOH." src="/img/sv_cgiab/driver_smad4_loh.png" />

## Reproduce it end to end

[`build_sv_visualization_cgiab.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_sv_visualization_cgiab.sh)
writes the coverage, depth and B-allele frequency files above as part of the run
that [part 1](/docs/tutorials/sv_visualization_cgiab#reproduce-it-end-to-end)
describes.

## See also

- [](/docs/tutorials/tcga_cohort_cnv)
- [](/docs/tutorials/population_cnv)
- [](/docs/user_guides/quantitative_track)

## Citations

- Diesh et al. (2023).
  [JBrowse 2: A Modular Genome Browser with Views of Synteny and Structural Variation](https://doi.org/10.1186/s13059-023-02914-z)
- McDaniel et al. (2025).
  [Development and Extensive Sequencing of a Broadly-Consented Genome in a Bottle Matched Tumor-Normal Pair](https://doi.org/10.1038/s41597-025-05438-2)
- Wagner et al. (2026).
  [A complete human pancreatic cancer genome](https://doi.org/10.64898/2026.05.01.722316)
