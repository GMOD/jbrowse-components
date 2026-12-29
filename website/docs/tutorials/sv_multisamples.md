---
title: Structural variants (1000 Genomes)
sidebar_label: SVs (1000 Genomes)
description:
  Read one whole-gene deletion across the 1000 Genomes cohort, then check the
  genotypes against the reads that produced them
guide_category: Tutorials
tutorial_category: Cohorts and populations
---

A structural-variant callset gives every person in a cohort a genotype at each
call. We take one call from the 1000 Genomes cohort, a deletion of the whole
blood-group gene _RHD_, see who has it, and check three people's genotypes
against their reads.

<Figure caption="Reads over RHD (banded) in three people, on one coverage axis: deleted on both copies, on one copy, and on neither." src="/img/multisv_rhd_dosage.png" />

## Prerequisites

- a JBrowse instance to add tracks to (see the
  [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- `samtools`, to cut a slice from a CRAM of your own

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools -->

```bash
# Debian/Ubuntu
sudo apt install samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools
```

<!-- END GENERATED TUTORIAL_INSTALL samtools -->

## The data

Nothing to download. The track configs below read these by URL:

- SV calls: the 1000 Genomes 2022 high-coverage ensemble callset
  ([Byrska-Bishop et al., 2022](https://doi.org/10.1016/j.cell.2022.08.004))
- reads: slices of three samples' CRAMs
- copy number: QuicK-mer2 estimates for the cohort

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                                                                                       | File                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The ensemble SV callset, 3202 samples, copied from EBI[^ebi]                                                                                                                     | [1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz](https://jbrowse.org/demos/1000g/1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz) |
| HG00113 (homozygous alt) reads around RHD, cut from [HG00113.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240129/HG00113.final.cram)       | [HG00113.chr1_RHD.cram](https://jbrowse.org/demos/1000g_slices/HG00113.chr1_RHD.cram)                                                        |
| HG00096 (heterozygous) reads around RHD, cut from [HG00096.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240114/HG00096.final.cram)         | [HG00096.chr1_RHD.cram](https://jbrowse.org/demos/1000g_slices/HG00096.chr1_RHD.cram)                                                        |
| HG00097 (homozygous reference) reads around RHD, cut from [HG00097.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240115/HG00097.final.cram) | [HG00097.chr1_RHD.cram](https://jbrowse.org/demos/1000g_slices/HG00097.chr1_RHD.cram)                                                        |
| QuicK-mer2 copy number, 2504 samples. A directory of chunks, so its URL opens only in the adapter, not in a browser                                                              | [qm2_cn_1kb.zarr](https://jbrowse.org/demos/1000g/qm2_cn_1kb.zarr)                                                                           |

</details>

## Load the callset, the reads and the copy-number store

JBrowse decodes a CRAM with the assembly's sequence, so load the GRCh38 the
reads were aligned to. This FASTA names the chromosome `1`, and the alias file
maps it to the `chr1` of the VCF and CRAMs:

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

The cohort figure's genes are **NCBI RefSeq genes**, a track in its hosted
config. This one is similar:

```json addtrack
{
  "trackId": "ncbi_refseq_109_hg38",
  "name": "NCBI RefSeq analysis set (GFF3Tabix)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz",
  "assemblyNames": ["hg38"]
}
```

The callset, as a variant track:

```json addtrack loc=chr1:25,200,000-25,400,000
{
  "type": "VariantTrack",
  "trackId": "kgp_ensemble_sv",
  "name": "1KGP ensemble SV calls, 3202 samples",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/1000g/1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz"
}
```

The reads get one alignments track per sample. Each opens a slice around _RHD_,
which one `samtools` call cuts from the sample's CRAM:

<!-- from: scripts/build_1000g_tutorial_slices.sh -->

```bash
# -C writes CRAM; -T is the GRCh38 reference the 1000 Genomes CRAMs use, saved
# as GRCh38.fa (3.3 GB). UCSC's hg38 fails the CRAM's checksum. Download it from
# https://1000genomes.s3.amazonaws.com/technical/reference/GRCh38_reference_genome/GRCh38_full_analysis_set_plus_decoy_hla.fa
samtools view -C -T GRCh38.fa -o HG00113.chr1_RHD.cram \
  https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240129/HG00113.final.cram \
  chr1:25160000-25510000
samtools index HG00113.chr1_RHD.cram
```

The track for HG00113, the homozygous alt. For the other two samples, change the
file to `HG00096.chr1_RHD.cram` and `HG00097.chr1_RHD.cram`, and the `trackId`
and `name` to match:

```json addtrack loc=chr1:25,200,000-25,400,000
{
  "type": "AlignmentsTrack",
  "trackId": "hg00113_cram",
  "name": "HG00113 high coverage",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/1000g_slices/HG00113.chr1_RHD.cram"
}
```

The copy-number track needs the
[Zarr plugin](https://github.com/cmdcolin/jbrowse-plugin-zarr), which the config
loads by its plugin store name:

```json
{
  "plugins": [{ "storePlugin": "Zarr" }]
}
```

The copy-number track draws one heatmap row per individual, white at two copies.
The
[copy-number tutorial](/docs/tutorials/population_cnv#building-a-zarr-store-from-per-sample-bigwigs)
explains the settings and builds a store from your own BigWigs:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "cnv_1000g_zarr",
  "name": "1000 Genomes copy number, 2504 individuals",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleZarrAdapter",
    "uri": "https://jbrowse.org/demos/1000g/qm2_cn_1kb.zarr"
  },
  "displayDefaults": {
    "mark": "rect",
    "origin": 2,
    "encoding": {
      "y": { "scale": { "domainMin": 0, "domainMax": 4 } },
      "color": {
        "scale": { "range": ["#2166ac", "#b2182b"] },
        "legend": { "title": "Copy number" }
      }
    }
  }
}
```

## Sort the cohort by genotype at the RHD deletion

Turn on the callset, the copy-number track and the genes, and navigate to
`chr1:25,200,000-25,400,000`. In the callset, the records band on top shows each
call with its id, class and size. Below it, each sample is a row, in the
callset's order. `HGSV_1821`, the _RHD_ deletion, is the wide block.

- Right-click the deletion and pick **Sort rows by genotype here**. Rows with
  the same genotype then group by how well they match at nearby calls.
- Click the deletion to list every sample's genotype (`GT`) and the copy number
  estimated from read depth (`RD_CN`), under **SAMPLES** in the details panel.
- On the copy-number track, run **Clustering → Cluster rows by score...**, then
  **Run clustering**, to group its rows as in the figure.

If a track says there is too much data to show, click **Force load**.

Two other settings suit a window with many calls:

- **Clustering → Cluster rows by genotype...** in the callset's track menu
  orders rows by every call in view and adds a dendrogram.
- **Color by → SV type** colors the cells by class
  ([multi-variant track guide](/docs/user_guides/multivariant_track)).

<Figure caption="Samples with the RHD deletion HGSV_1821 sorted to the top. The copy-number heatmap below, clustered separately, is blue (under two copies) over the same span." src="/img/multisv_rhd.png" />

What you need for your own cohort: one VCF with a genotype column per sample,
bgzipped and tabix-indexed (`.vcf.gz` and `.vcf.gz.tbi`), open in a multi-sample
variant display.

<Video src="/media/sv/multisample_sort.mp4" caption="Right-clicking the deletion sorts the cohort by its genotype there." />

## Check the RHD genotypes against read coverage

1. Navigate to `chr1:25,200,000-25,470,000`, which takes in the neighbouring
   gene _RHCE_.
2. Turn on the genes and the three alignments tracks: HG00113 (homozygous alt),
   HG00096 (heterozygous) and HG00097 (homozygous reference).
3. Set **Read height → Super-compact** in each track menu, so the pileups fit.
4. In one track's menu, open **Advanced → Coverage axis... → Share axis with**
   and tick the other two, so coverage heights compare across samples.

The result is the figure at the top of the page. Over the deletion, HG00097 has
full depth, HG00096 about half, and HG00113 almost none apart from a few
patches. _RHCE_ is nearly identical to _RHD_, so some _RHCE_ reads map to the
empty _RHD_ footprint.

## On your own files

Swap your files in by `uri` in the track configs above:

- a multi-sample SV VCF with genotype columns, bgzipped, with its `.tbi` or
  `.csi` beside it
- CRAMs aligned to the same assembly, each with its `.crai` beside it

Before you use a call, check its genotypes in one sample of each class:

- **Deletion or duplication:** the read depth changes, as here.
- **Inversion:** the depth stays the same and the read pairs change orientation.
  The [SV channels preset](/docs/user_guides/sv_visualization#sv-channels) puts
  each kind of evidence in its own band.
- **Complex call:** depth and orientation can both change.
- **Gene with a near-identical copy**, such as _RHCE_ here: reads from the copy
  map to it. [](/docs/tutorials/mappability_qc) has the check.

## See also

- [](/docs/tutorials/mappability_qc)
- [](/docs/user_guides/sv_inspector_view)
- [](/docs/user_guides/sv_visualization)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/clustering)
- [](/docs/tutorials/analyze_trio)
- [](/docs/tutorials/dog10k_svs)
- [](/docs/tutorials/population_cnv)
- [](/docs/tutorials/sv_visualization_cgiab)

[^ebi]:
    The jbrowse.org copy is byte-for-byte
    [EBI's file](https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20210124.SV_Illumina_Integration/1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz).
    The `final.cram` URLs are the Registry of Open Data mirror of the 1000
    Genomes FTP tree.
