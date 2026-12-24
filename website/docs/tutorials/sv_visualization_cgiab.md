---
title: When structural-variant callers disagree (Cancer GIAB)
sidebar_label: SVs (Cancer GIAB, caller disagreement)
description:
  Take one tumor junction that long-read callers report and short-read callers
  miss, and settle it with the reads, the repeats and the tumor assembly
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

Run several structural-variant callers on one tumor and they will agree on most
calls and split on the rest. In the pancreatic tumor HG008-T, every callset has
a junction between chromosomes 18 and X. Three of the five have a second one a
kilobase away, and the two made from Illumina reads alone do not. We check the
second junction in the reads, and then on the assembled tumor genome.

<Figure caption="The chr18 and chrX ends of both junctions: five callsets, the repeats, and the tumor and normal reads. Curves join the pieces of reads that align to both chromosomes." src="/img/sv_cgiab/disputed_junction.png" />

## Prerequisites

- a JBrowse to open the hosted
  [C-GIAB demo](https://jbrowse.org/code/jb2/latest/?config=https://jbrowse.org/demos/cgiab/config.json)
  in ([Web](/docs/quickstart_web) or [Desktop](/docs/quickstart_desktop))
- samtools and minimap2, for cutting and realigning the reads around a call of
  your own

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,minimap2 -->

```bash
# Debian/Ubuntu
sudo apt install samtools minimap2
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools minimap2
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,minimap2 -->

## The data

The Cancer Genome in a Bottle project
([C-GIAB](https://www.nist.gov/programs-projects/cancer-genome-bottle))
publishes HG008-T, a pancreatic tumor cell line, and normal tissue from the same
person, with reads, callsets and a near-complete assembly of the tumor. The
tracks below read copies on jbrowse.org, so there is nothing to download for
this locus.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                 | File                                                                                                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| The C-GIAB callsets below, as published                                    | [HG008 analysis directory](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis/)                          |
| The tumor and normal PacBio HiFi reads the slices come from (116x and 35x) | [PacBio_Revio_20240125/](https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/PacBio_Revio_20240125/)               |
| The tumor assembly, v3.2                                                   | [HG008T_v3.2.fasta.gz](https://nist-giab.s3.us-east-1.amazonaws.com/giab_tumor-normal/analysis/HG008/NIST_asm_dev/HG008T_v3.2/HG008T_v3.2.fasta.gz) |

</details>

## Load the five callsets {#the-benchmark-sv-and-cnv-calls}

The calls are on C-GIAB's build of GRCh38. The hosted demo already has this
assembly and the benchmark track, so skip those two there. Any other JBrowse can
load them by URL:

```json addassembly
{
  "name": "GRCh38_GIABv3",
  "uri": "https://jbrowse.org/demos/cgiab/GRCh38_GIABv3.fa.gz"
}
```

The callsets differ in the reads they were made from:

| Callset                                                                                                | Called from                           |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| NIST V0.5 draft benchmark                                                                              | assembly comparison plus read support |
| [Severus](https://github.com/KolmogorovLab/Severus)                                                    | PacBio HiFi                           |
| [minda](https://github.com/KolmogorovLab/minda) ensemble                                               | HiFi, ONT and Illumina callers        |
| DRAGEN                                                                                                 | Illumina                              |
| NYGC ([Manta](https://github.com/Illumina/manta) and [GRIDSS](https://github.com/PapenfussLab/gridss)) | Illumina                              |

```json addtrack
{
  "trackId": "hg008t_benchmark_sv",
  "name": "HG008-T V0.5 draft benchmark somatic SVs",
  "uri": "https://jbrowse.org/demos/cgiab/GRCh38_HG008-T-V0.5_somatic-stvar_PASS.draftbenchmark.vcf.gz",
  "assemblyNames": ["GRCh38_GIABv3"]
}
```

```json addtrack config=https://jbrowse.org/demos/cgiab/config.json loc=chr18:28,479,400-28,484,600
{
  "trackId": "hg008t_severus_sv",
  "name": "HG008-T Severus somatic SVs (HiFi)",
  "uri": "https://jbrowse.org/demos/cgiab/giab/severus_somatic.vcf.gz",
  "assemblyNames": ["GRCh38_GIABv3"]
}
```

```json addtrack config=https://jbrowse.org/demos/cgiab/config.json loc=chr18:28,479,400-28,484,600
{
  "trackId": "hg008t_minda_sv",
  "name": "HG008-T minda ensemble SVs (HiFi, ONT, Illumina)",
  "uri": "https://jbrowse.org/demos/cgiab/giab/HG008_minda_ensemble.vcf",
  "assemblyNames": ["GRCh38_GIABv3"]
}
```

```json addtrack config=https://jbrowse.org/demos/cgiab/config.json loc=chr18:28,479,400-28,484,600
{
  "trackId": "hg008t_dragen_sv",
  "name": "HG008-T DRAGEN somatic SVs (Illumina)",
  "uri": "https://jbrowse.org/demos/cgiab/giab/dragen_4.2.4_HG008-mosaic_tumor.sv.vcf.gz",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": { "genotypes": { "show": false } }
}
```

NYGC's calls are paired-end BED, which holds a call's two ends in one line. This
config draws each as a curve between them:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "hg008t_nygc_sv",
  "name": "HG008-T NYGC somatic SVs (Manta, GRIDSS)",
  "assemblyNames": ["GRCh38_GIABv3"],
  "adapter": {
    "type": "BedpeAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/giab/HG008-T--HG008-N.sv.annotated.v7.somatic.high_confidence.final.bedpe"
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "marks": [
        {
          "mark": "link",
          "encoding": { "strokeWidth": 2 },
          "transform": [{ "type": "mate" }]
        }
      ]
    }
  ]
}
```

## Find a call that only some callers have

An ensemble caller such as minda has already compared the callers: each of its
records names the calls it was merged from, in `SUPP_VEC`. This lists the
junctions between chromosomes with no Illumina caller (`ILL_`) among them:

```bash
curl -fO https://jbrowse.org/demos/cgiab/giab/HG008_minda_ensemble.vcf
grep -v '^#' HG008_minda_ensemble.vcf | grep SVTYPE=BND | grep -v ILL_ | cut -f1,2,5
```

```text output
chr17	39887391	N]chrUn_KI270744v1:120025]
chr18	28482565	N]chrX:95810802]
chr19	38022545	N]chr20:28640515]
chr2	89324416	N]chrX:8495890]
```

Open both ends of the chr18 call by typing two regions, separated by a space,
into the location box:

```text
chr18:28,479,400-28,484,600 chrX:95,808,900-95,814,900
```

All five callsets have the left junction, between chr18:28,481,423 and
chrX:95,812,869. The benchmark, Severus and minda have the right one as well,
between chr18:28,482,566 and chrX:95,810,797. These are the benchmark's
positions, and the other callsets' are within 5 bp. (minda writes each junction
once, so its marks are on chr18 alone.)

## Read the junctions in the tumor and the normal

The tumor reads here are a slice of the published BAM:

```json addtrack config=https://jbrowse.org/demos/cgiab/config.json loc=chr18:28,479,400-28,484,600
{
  "trackId": "hg008t_chr18_chrx_reads",
  "name": "HG008-T tumor PacBio HiFi (116x, chr18 and chrX slice)",
  "uri": "https://jbrowse.org/demos/cgiab/HG008-T_PacBio-HiFi-Revio_116x.chr18_chrX.bam",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": { "unit": "chain" }
}
```

```json addtrack config=https://jbrowse.org/demos/cgiab/config.json loc=chr18:28,479,400-28,484,600
{
  "trackId": "hg008n_chr18_chrx_reads",
  "name": "HG008-N normal PacBio HiFi (35x, chr18 and chrX slice)",
  "uri": "https://jbrowse.org/demos/cgiab/HG008-N-P_PacBio-HiFi-Revio_35x.chr18_chrX.bam",
  "assemblyNames": ["GRCh38_GIABv3"],
  "displayDefaults": { "unit": "chain" }
}
```

`unit` puts the pieces of one read on one row, the split reads at the top. On a
track of your own, it is in the track menu, as **Read connections → View as
pairs/link supplementary alignments**.

The figure at the top of the page shows the result, and it settles the question.
In the tumor, every read that reaches either chr18 position stops there, and
nearly all continue on chrX. Between the two positions the tumor has no chr18
reads at all. The normal's reads run straight through both, so the second
junction is real and somatic.

The missing kilobase also says that no intact copy of this part of chr18 is
left. The copy-number benchmark agrees: the other parent's copy is gone from
28,449,940, 31 kb to the left of the exchange, to the end of the arm.
[](/docs/tutorials/cnv_cgiab) follows that loss to _SMAD4_.

## See why the short-read callers missed it

A read is evidence for a junction only if both of its pieces can be placed. Load
the repeats:

```json addtrack config=https://jbrowse.org/demos/cgiab/config.json loc=chrX:95,808,900-95,814,900
{
  "trackId": "repeats_hg38",
  "name": "Repeats",
  "uri": "https://jbrowse.org/genomes/GRCh38/repeats.bb",
  "assemblyNames": ["GRCh38_GIABv3"]
}
```

The second junction lands on chrX inside an L1HS, the youngest family of human
LINE elements, whose copies across the genome are nearly identical. An Illumina
read of 150 bases from inside it fits many of them equally well. A HiFi read is
long enough to reach unique sequence on the far side. The first junction's chrX
end is in an old repeat whose copies have diverged, so short reads place there
and all five callsets have it.

Look for a repeat first when only long-read callers make a call. When the flanks
of a disputed call are unique, look for another: too few supporting reads, or a
caller's filter.

## Confirm both junctions on the tumor assembly

The two readings of this locus differ. With the first junction alone, chr18
would be joined to chrX and the rest of 18q lost. With both, the chromosomes
exchanged arms, and the tumor should have two joined chromosomes. The tumor
assembly shows which. The hosted demo already has the assembly and the synteny
track:

```json addassembly
{
  "name": "HG008T_v3.2",
  "uri": "https://jbrowse.org/demos/cgiab/HG008T_v3.2.fasta.gz"
}
```

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "HG008T_v3.2_pif",
  "name": "HG008T v3.2",
  "assemblyNames": ["HG008T_v3.2", "GRCh38_GIABv3"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/HG008T_v3.2.pif.gz",
    "csi": true,
    "queryAssembly": "HG008T_v3.2",
    "targetAssembly": "GRCh38_GIABv3"
  }
}
```

To check the reads as well, this track has the same tumor reads aligned to the
assembly:

```json addtrack
{
  "type": "AlignmentsTrack",
  "trackId": "hg008t_chr18_chrx_reads_on_assembly",
  "name": "The same tumor reads aligned to the tumor assembly",
  "assemblyNames": ["HG008T_v3.2"],
  "adapter": {
    "type": "BamAdapter",
    "uri": "https://jbrowse.org/demos/cgiab/HG008-T_PacBio-HiFi-Revio_116x.HG008T_v3.2.chr18_chrX.bam",
    "csi": true
  }
}
```

Choose **Add → Linear synteny view**. The form lists HG008T_v3.2 on top, so
click **Reverse rows**, then **Launch**. Give the top row the two regions from
before, and the bottom row the two joined scaffolds:

```text
chr18_chrX_A_hap2:29,065,600-29,071,800 chr18_chrX_B_hap2:94,514,200-94,520,400
```

The button at the view's top left lists each row's track selector. Turn on the
benchmark and the tumor reads in the top row, and the realigned reads in the
bottom one:

<Figure caption="GRCh38's chr18 and chrX (top) against the two joined scaffolds of the tumor assembly (bottom). The reads that split on GRCh38 run unbroken across both joins." src="/img/sv_cgiab/disputed_junction_assembly.png" />

The assembly has both products of the exchange, one scaffold per junction. The
callers that reported the second junction were right.

## On your own files

Any disagreement between callsets takes the same steps:

- load every callset as a track and open both ends of the call
- load the tumor and normal reads there, and look for reads that split in the
  tumor alone
- load the repeats, or the [mappability](/docs/tutorials/mappability_qc) of the
  flanks, to see which caller could have placed its reads
- align the reads to an assembly of the sample, if you have one

To avoid opening whole-genome BAMs, cut out both ends of the call first:

<!-- from: scripts/build_demo_slices.sh -->

```bash
# each region needs a read length to spare on both sides of its breakpoint, or
# depth falls away at the cut
samtools view -b -o tumor.slice.bam tumor.bam chr18:28455000-28510000 chrX:95785000-95840000
samtools index tumor.slice.bam
```

Then align those reads to the assembly:

<!-- from: scripts/build_cgiab_reads_on_assembly.sh omits: -T -y -c -->

```bash
# -F 0x900: primary records only, which hold each read whole
samtools view -u -F 0x900 tumor.slice.bam | samtools fastq - |
  minimap2 -ax map-hifi --secondary=no assembly.fa - |
  samtools sort -o tumor.on_assembly.bam -
samtools index tumor.on_assembly.bam
```

minda builds an ensemble callset from several callers' VCFs. To look through one
caller's records in order, use the
[SV inspector](/docs/user_guides/sv_inspector_view), as
[](/docs/tutorials/sv_callset_review) does.

## Reproduce it end to end

[`build_demo_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_demo_slices.sh)
and
[`build_cgiab_reads_on_assembly.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_cgiab_reads_on_assembly.sh)
write the read files above, along with slices that other pages use. They:

- cut the tumor and normal reads out of C-GIAB's BAMs at both ends of the
  exchange
- align the tumor's reads to its assembly, which takes about 32 GB of memory

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_demo_slices.sh
bash build_demo_slices.sh   # writes ./demo_slices_build/
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_cgiab_reads_on_assembly.sh
bash build_cgiab_reads_on_assembly.sh   # writes ./cgiab_reads_on_assembly/
```

## See also

- [](/docs/tutorials/cnv_cgiab)
- [](/docs/tutorials/sv_callset_review)
- [](/docs/tutorials/cancer_sv)
- [](/docs/tutorials/mappability_qc)
- [](/docs/user_guides/sv_visualization)
- [](/docs/user_guides/linear_synteny_view)

## Citations

- McDaniel et al. (2025).
  [Development and Extensive Sequencing of a Broadly-Consented Genome in a Bottle Matched Tumor-Normal Pair](https://doi.org/10.1038/s41597-025-05438-2)
- Wagner et al. (2026).
  [A near-complete human pancreatic cancer genome](https://doi.org/10.64898/2026.05.01.722316)
