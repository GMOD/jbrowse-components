---
title: Copy number in one tumor (Cancer GIAB)
sidebar_label: Copy number (one tumor, Cancer GIAB)
description:
  Read a tumor's losses, gains and copy-neutral loss of heterozygosity from read
  depth and allele frequency, and compare four published callsets
guide_category: Tutorials
tutorial_category: Copy number
---

A tumor gains and loses whole stretches of chromosome, and some of the changes
cannot be seen in read depth alone. When one parental copy is lost and the other
doubled, the depth is normal but every difference between the two copies is
gone. We read depth and allele frequency together along chromosome 17 of the
pancreatic tumor HG008-T, then at three genes often altered in pancreatic
tumors.

<Figure caption="Chromosome 17 of HG008-T: copy ratio, read depth, B-allele frequency and the benchmark's copy number. A normal stretch has two copies and a B-allele frequency of 1/2." src="/img/sv_cgiab/cnv_chr17_loh.png" />

## Prerequisites

- a JBrowse to load the tracks in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop)). The hosted
  [C-GIAB demo](https://jbrowse.org/code/jb2/latest/?config=https://jbrowse.org/demos/cgiab/config.json)
  already has the assembly and the benchmark
- for depth and allele frequency from your own reads,
  [HiFiCNV](https://github.com/PacificBiosciences/HiFiCNV) 1.0 or later,
  bcftools, samtools and tabix 1.21 or later, and `bedGraphToBigWig`
- minimap2 and Node.js, for the [build script](#reproduce-it-end-to-end)

<!-- BEGIN GENERATED TUTORIAL_INSTALL bcftools,htslib,bedGraphToBigWig,hificnv,samtools,minimap2,node -->

```bash
# Debian/Ubuntu
sudo apt install bcftools tabix samtools minimap2 nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge bcftools htslib \
  ucsc-bedgraphtobigwig hificnv samtools minimap2 nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
```

<!-- END GENERATED TUTORIAL_INSTALL bcftools,htslib,bedGraphToBigWig,hificnv,samtools,minimap2,node -->

## The data

HG008-T is the tumor of the matched pair the Cancer Genome in a Bottle project
([C-GIAB](https://www.nist.gov/programs-projects/cancer-genome-bottle))
publishes. It has 35 chromosomes, down from 46, so most of its changes are
losses ([Wagner et al. 2026](https://doi.org/10.64898/2026.05.01.722316)). The
tracks below read copies on jbrowse.org. The table lists what the commands under
[On your own files](#on-your-own-files) take, for this tumor.

| What it is                                                    | File                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C-GIAB's GRCh38 (`GRCh38.fa`)                                 | [GRCh38_GIABv3_no_alt_analysis_set_maskedGRC_decoys_MAP2K3_KMT2C_KCNJ18.fasta.gz](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/release/references/GRCh38/GRCh38_GIABv3_no_alt_analysis_set_maskedGRC_decoys_MAP2K3_KMT2C_KCNJ18.fasta.gz) |
| The tumor reads, PacBio HiFi at 116x, 110 GB (`HG008-T.cram`) | [HG008-T_PacBio-HiFi-Revio_20240125_116x_GRCh38-GIABv3.bam](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/PacBio_Revio_20240125/HG008-T_PacBio-HiFi-Revio_20240125_116x_GRCh38-GIABv3.bam)                     |
| Clair3's small-variant calls in the tumor                     | [merge_output_tumor.vcf.gz](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/NIH_HiFi_Wakhan-CNA_20240308/vcf_inputs/merge_output_tumor.vcf.gz)                                                          |
| The normal's germline calls                                   | [HG008-N-P.GRCh38.deepvariant.phased.vcf.gz](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/PacBio_Revio_20240125/pacbio-wgs-wdl_germline_20240206/HG008-N-P.GRCh38.deepvariant.phased.vcf.gz)         |
| NYGC's BIC-seq2 copy ratio                                    | [HG008-T--HG008-N.bicseq2.txt](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/NYGC-somatic-pipeline_20240412/GRCh38-GIABv3/HG008-T--HG008-N.bicseq2.txt)                                               |

## Load the benchmark, the copy ratio, the depth and the allele frequency

All of the tracks are on C-GIAB's build of GRCh38:

```json addassembly
{
  "name": "GRCh38_GIABv3",
  "uri": "https://jbrowse.org/demos/cgiab/GRCh38_GIABv3.fa.gz"
}
```

C-GIAB's draft benchmark gives each segment a copy number, in total and for each
parental copy. `total_copy_number` sets the color, and the label shows both, as
in `CN 2 (2|0)`:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg008t_somatic_cnv",
  "name": "HG008-T somatic CNV",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BedAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/giab/GRCh38_HG008-T-V0.5_somatic-CNV_PASS.draftbenchmark.calls.bed",
    "columnNames": [
      "chrom",
      "start",
      "end",
      "total_copy_number",
      "hap1_copy_number",
      "hap2_copy_number",
      "name"
    ]
  },
  "displayDefaults": {
    "labels": {
      "name": "jexl:'CN '+feature.total_copy_number+' ('+feature.hap1_copy_number+'|'+feature.hap2_copy_number+')'"
    },
    "encoding": {
      "color": {
        "field": "total_copy_number",
        "scale": {
          "type": "threshold",
          "domain": [1, 2, 3, 4],
          "range": ["#2166ac", "#92c5de", "#e0e0e0", "#f4a582", "#b2182b"],
          "names": ["CN 0", "CN 1", "CN 2", "CN 3", "CN 4+"]
        },
        "legend": { "title": "Copy number" }
      }
    }
  }
}
```

Every callset on this page uses the same colors: blue for a loss, red for a
gain, grey for two copies.

The copy ratio compares the tumor's depth with the normal's, in segments. The
two samples are normalized to the same number of reads. This tumor has less DNA
to spread them over, so its two-copy regions sit near 0.4 and not 0. `origin`
moves the baseline of the bars there:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "hg008t_bicseq2",
  "name": "HG008-T copy ratio, segmented (NYGC BIC-seq2, log2 T/N)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BedGraphAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/HG008-T_bicseq2_log2ratio.bedgraph"
  },
  "displayDefaults": {
    "mark": "bar",
    "origin": 0.4,
    "encoding": {
      "color": { "scale": { "range": ["#2166ac", "#b2182b"] } },
      "y": {
        "scale": { "domainMin": -1.6, "domainMax": 2.4 },
        "axis": { "grid": true, "title": "log2 tumor/normal" }
      }
    }
  }
}
```

The depth is the tumor's mean read depth in bins of 2 kb:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "hg008_depth",
  "name": "HG008-T HiFiCNV depth",
  "uri": "https://jbrowse.org/demos/cgiab/HG008-T.hificnv.depth.bw",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": {
    "mark": { "type": "point", "extent": "none" },
    "encoding": {
      "size": 1,
      "color": { "value": "#444444" },
      "y": { "scale": { "domainMin": 0, "domainMax": 200 } }
    }
  }
}
```

The B-allele frequency (BAF) is the fraction of tumor reads with the alternate
allele, at each site where the normal has two different alleles:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "hg008_baf",
  "name": "HG008-T B-allele frequency (BAF)",
  "uri": "https://jbrowse.org/demos/cgiab/HG008-T_baf.bcftools.bw",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": {
    "data": { "resolution": 1000 },
    "mark": "point",
    "encoding": {
      "size": 1,
      "color": { "value": "#444444" },
      "y": { "scale": { "domainMin": -0.05, "domainMax": 1.05 } }
    }
  }
}
```

At the scale of a chromosome a bigWig answers with summaries, which would paint
a split band as a solid block. `data.resolution` asks for the values at each
site.

## Read loss and copy-neutral loss along chromosome 17

Open chromosome 17 whole, `chr17:1-83,257,441`, as in the figure at the top of
the page. The first 40 Mb and the rest differ in depth, and the BAF is split to
0 and 1 along all of it:

- up to 40 Mb, which includes _TP53_, the depth is half. One copy is gone
- from 40 Mb on, the depth is back at two copies, but the BAF says they are the
  same copy twice. This is copy-neutral loss of heterozygosity (LOH)

The combinations of depth and BAF give the state of any region:

| Depth  | BAF             | State                            |
| ------ | --------------- | -------------------------------- |
| normal | one band at 1/2 | two copies, one from each parent |
| half   | 0 and 1         | one copy lost                    |
| normal | 0 and 1         | copy-neutral LOH                 |
| raised | 1/3 and 2/3     | one copy gained                  |
| none   | no sites        | both copies lost                 |

Where one parent's copy is gone, BAF bands that stop short of 0 and 1 usually
mean that some of the cells are normal or lack the change. HG008-T is a cell
line, so its bands are sharp.

## Read a gain at KRAS

Add the gene track the next figures use, and open `chr12:23,000,000-27,500,000`:

```json addtrack
{
  "trackId": "mane_hg38",
  "name": "MANE Select (NCBI RefSeq 1.4)",
  "uri": "https://jbrowse.org/genomes/GRCh38/mane/MANE.GRCh38.v1.4.refseq.bb",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": { "labels": { "name": "geneSymbol" } }
}
```

<Figure caption="A gain over KRAS: the copy ratio and the depth step up over the same 2 Mb, and the BAF splits into two bands between 0 and 1." src="/img/sv_cgiab/driver_kras_gain.png" />

_KRAS_ is the oncogene that drives most pancreatic tumors. The benchmark has
`CN 3 (2|1)`: two copies from one parent and one from the other, which is why
the bands are at 1/3 and 2/3.

## Follow the loss at SMAD4 to its breakpoint

Open `chr18:21,500,000-80,373,285`:

<Figure caption="The loss of 18q, SMAD4 included. Depth and copy ratio step down at 28.45 Mb and stay down to the end of the arm, and the BAF splits at the same place." src="/img/sv_cgiab/driver_smad4_loh.png" />

A copy-number change starts at a break in the chromosome. This one starts at
28,449,940, and what it removed is one parent's copy of the rest of the arm. The
copy that is left is broken too, 31 kb further on, where it exchanged arms with
chrX. That exchange moved sequence without losing it, so the depth does not
change there. [](/docs/tutorials/sv_visualization_cgiab) checks it in the reads.

## Compare four callsets at CDKN2A

Callers divide the genome into segments in different ways, so a short deletion
can be in one callset and missing from the next. Three more groups published
copy number for this tumor, from different reads and in different units:

| Callset                                               | Called from                   | Each segment has                     |
| ----------------------------------------------------- | ----------------------------- | ------------------------------------ |
| NYGC ([BIC-seq2](https://doi.org/10.1093/nar/gkw491)) | Illumina                      | a copy ratio                         |
| DRAGEN                                                | Illumina                      | a copy number and an LOH class       |
| [Wakhan](https://github.com/KolmogorovLab/Wakhan)     | PacBio HiFi, phased with Hi-C | a copy number for each parental copy |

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
        "field": "log2",
        "scale": {
          "type": "threshold",
          "domain": [-2, -0.1, 0.7],
          "range": ["#2166ac", "#92c5de", "#e0e0e0", "#b2182b"],
          "names": ["Both copies lost", "Loss", "Two copies", "Gain"]
        },
        "legend": { "title": "Copy ratio" }
      }
    },
    "labels": { "name": "jexl:feature.type+' '+feature.cytoband" }
  }
}
```

NYGC's own `type` column says `DUP` for every segment above 0, which in this
tumor includes the two-copy ones, so the color comes from the ratio and its cuts
sit either side of 0.4.

DRAGEN's record IDs hold the class (`DRAGEN:CNLOH:chr9:22631070-22939213`), so
the label and the color both read it from there:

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
    "genotypes": { "show": false },
    "records": { "labels": { "name": "jexl:split(feature.name,':')[1]" } },
    "encoding": {
      "color": {
        "field": "jexl:split(feature.name,':')[1]",
        "scale": {
          "type": "ordinal",
          "domain": ["LOSS", "REF", "CNLOH", "GAIN", "GAINLOH"],
          "range": ["#2166ac", "#e0e0e0", "#762a83", "#b2182b", "#b2182b"],
          "names": [
            "Loss",
            "No change",
            "Copy-neutral LOH",
            "Gain",
            "Gain with LOH"
          ]
        },
        "legend": { "title": "Call" }
      }
    }
  }
}
```

Wakhan's file has a row per parental copy, so `rows` gives each one a row of its
own:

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

The reads show which callset is right:

```json addtrack
{
  "trackId": "hg008_t_reads_cdkn2a",
  "name": "HG008-T PacBio HiFi reads",
  "uri": "https://jbrowse.org/demos/cgiab/HG008-T_PacBio-HiFi-Revio_116x.demo_slices.bam",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": { "unit": "chain", "sort": "svSignal" }
}
```

```json addtrack
{
  "trackId": "hg008_n_reads_cdkn2a",
  "name": "HG008-N PacBio HiFi reads",
  "uri": "https://jbrowse.org/demos/cgiab/HG008-N-P_PacBio-HiFi-Revio_35x.demo_slices.bam",
  "assemblyNames": ["GRCh38_GIABv3"]
}
```

Turn off the copy ratio, depth and allele frequency tracks, which leave no room
for reads, and open `chr9:21,930,000-21,990,000`. The figure's gene track is the
hosted demo's **NCBI RefSeq genes (hg38)**; the MANE track also has _CDKN2A_.

<Figure caption="Four callsets over CDKN2A, then the tumor and normal reads. The benchmark and NYGC end a segment at each side of the gap in the tumor's reads." src="/img/sv_cgiab/driver_cdkn2a_deletion.png" />

The tumor has no reads over 20 kb that includes two of _CDKN2A_'s three exons,
so both copies are gone. The benchmark and NYGC call it. DRAGEN and Wakhan each
run one long segment straight over it. Wakhan also gives the copy that remains a
count of two, in pale red, where the reads on both sides of the gap are at the
depth of one copy, as the benchmark has it.

## On your own files

The depth track is HiFiCNV's output, from a tumor's long reads:

<!-- from: scripts/build_sv_visualization_cgiab.sh -->

```bash
# C-GIAB publishes no index for the VCF, so make one first
tabix -f -C -p vcf merge_output_tumor.vcf.gz
# the depth output is <prefix>.<sample>.depth.bw, named for the --bam sample,
#   so this run writes hificnv.<sample>.depth.bw
# the hosted demo renames it HG008-T.hificnv.depth.bw, the uri above
# --maf: the Clair3 tumor small-variant VCF from the C-GIAB Wakhan run;
#   HiFiCNV reads AD from it for the allele-frequency output
# --bam: the reads, for depth
hificnv --bam HG008-T.cram --ref GRCh38.fa --maf merge_output_tumor.vcf.gz \
  --output-prefix hificnv
```

For the BAF, count the tumor's alleles at the sites where the normal has two:

<!-- from: scripts/build_sv_visualization_cgiab.sh -->

```bash
# het sites come from the normal, because LOH sites are homozygous in the tumor
# -v snps: an indel site would read as 0, which looks like LOH
bcftools view -g het -v snps -Oz -o hets.vcf.gz \
  HG008-N-P.GRCh38.deepvariant.phased.vcf.gz
tabix -f -C -p vcf hets.vcf.gz
samtools faidx GRCh38.fa   # writes GRCh38.fa.fai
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

To draw the depth of any BAM without a copy-number caller, make a coverage
bigWig with deepTools' `bamCoverage`, as [](/docs/tutorials/scrna_pseudobulk)
does, and load it with the depth track's config.

With short reads, take the depth from your copy-number caller, and use the same
BAF commands with `-Q 20` in place of `-Q 0`. BIC-seq2's segments become a
bedGraph with one command:

<!-- from: scripts/build_sv_visualization_cgiab.sh -->

```bash
# column 9 is log2.copyRatio; $2-1 converts the 1-based start to 0-based
awk 'NR>1 {printf "%s\t%d\t%d\t%.4f\n", $1, $2-1, $3, $9}' \
  HG008-T--HG008-N.bicseq2.txt > HG008-T_bicseq2_log2ratio.bedgraph
```

The baseline of that track is a property of the sample. To find it, read the
copy ratio over a region whose BAF is one band at 1/2, and set `origin` to that.

## Reproduce it end to end

[`build_sv_visualization_cgiab.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_sv_visualization_cgiab.sh)
builds the depth and BAF tracks above. It downloads over 200 GB of reads and
needs about 1.5 TB of disk. The script:

- fetches C-GIAB's GRCh38, the reads and the published calls
- runs the commands above, and aligns the tumor assembly to GRCh38
- downloads JBrowse and writes a `config.json` with the tracks loaded

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_sv_visualization_cgiab.sh
bash build_sv_visualization_cgiab.sh   # builds ./cgiab_build/jbrowse2
npx --yes serve cgiab_build/jbrowse2
```

## See also

- [](/docs/tutorials/sv_visualization_cgiab)
- [](/docs/tutorials/tcga_cohort_cnv)
- [](/docs/tutorials/population_cnv)
- [](/docs/user_guides/quantitative_track)

## Citations

- Diesh et al. (2023).
  [JBrowse 2: A Modular Genome Browser with Views of Synteny and Structural Variation](https://doi.org/10.1186/s13059-023-02914-z)
- McDaniel et al. (2025).
  [Development and Extensive Sequencing of a Broadly-Consented Genome in a Bottle Matched Tumor-Normal Pair](https://doi.org/10.1038/s41597-025-05438-2)
- Wagner et al. (2026).
  [A near-complete human pancreatic cancer genome](https://doi.org/10.64898/2026.05.01.722316)
