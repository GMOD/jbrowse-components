---
title: Structural variants (1000 Genomes)
sidebar_label: SVs (1000 Genomes)
description:
  Read one whole-gene deletion across the 1000 Genomes cohort, then check the
  genotypes against the reads that produced them
guide_category: Tutorials
tutorial_category: Cohorts and populations
---

A structural-variant callset for a cohort gives every person a genotype at every
call, and each genotype rests on that person's reads. We take one call from the
1000 Genomes cohort, a deletion of the whole blood-group gene _RHD_, see who has
it, and check three people's genotypes against their reads.

<Figure caption="Reads over RHD (banded) in three people, on one coverage axis: one with the deletion on both copies, one on a single copy, and one with neither copy deleted." src="/img/multisv_rhd_dosage.png" />

## Prerequisites

- a JBrowse instance to add tracks to (see the
  [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- a multi-sample SV VCF, bgzip-compressed and tabix-indexed, with a `.tbi` or
  `.csi` beside it
- CRAMs aligned to the same assembly, each with its `.crai` beside it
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

The page reads the 1000 Genomes 2022 high-coverage ensemble SV callset
([Byrska-Bishop et al., 2022](https://doi.org/10.1016/j.cell.2022.08.004))
against reads cut from the CRAMs of three samples and QuicK-mer2 copy number for
the whole cohort.

Nothing to download: the track configs below read these files by URL. Your own
VCF and CRAM swap in by `uri`, as _Load the callset, the reads and the
copy-number store_ shows.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                                                                                                                 | File                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The ensemble SV callset, 3202 samples. EBI publishes it with no mirror, so the demo reads a byte-for-byte copy on jbrowse.org[^ebi]                                                                        | [1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz](https://jbrowse.org/demos/1000g/1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz) |
| HG00113 (homozygous alt) reads around RHD, cut from [HG00113.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240129/HG00113.final.cram)                                 | [HG00113.chr1_RHD.cram](https://jbrowse.org/demos/1000g_slices/HG00113.chr1_RHD.cram)                                                        |
| HG00096 (heterozygous) reads around RHD, cut from [HG00096.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240114/HG00096.final.cram)                                   | [HG00096.chr1_RHD.cram](https://jbrowse.org/demos/1000g_slices/HG00096.chr1_RHD.cram)                                                        |
| HG00097 (homozygous reference) reads around RHD, cut from [HG00097.final.cram](https://1000genomes.s3.amazonaws.com/1000G_2504_high_coverage/data/ERR3240115/HG00097.final.cram)                           | [HG00097.chr1_RHD.cram](https://jbrowse.org/demos/1000g_slices/HG00097.chr1_RHD.cram)                                                        |
| QuicK-mer2 copy number for the cohort, the store the [copy-number tutorial](/docs/tutorials/population_cnv) also reads. A directory of chunks that 404s at its root, and the adapter takes it as its `uri` | [qm2_cn_1kb.zarr](https://jbrowse.org/demos/1000g/qm2_cn_1kb.zarr)                                                                           |

</details>

## Load the callset, the reads and the copy-number store

JBrowse decodes the CRAMs against the assembly's sequence, so it must be the
GRCh38 sequence the reads were aligned to. This FASTA names the chromosome `1`
and the VCF and CRAMs name it `chr1`, which the alias file maps:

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

The figures also show NCBI's RefSeq genes as a track:

```json addtrack
{
  "trackId": "ncbi_refseq_109_hg38",
  "name": "NCBI RefSeq analysis set (GFF3Tabix)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz",
  "assemblyNames": ["hg38"]
}
```

We'll add the callset as a variant track. Swap `uri` for your own VCF, which
needs per-sample genotype columns and an index beside it:

```json addtrack loc=chr1:25,200,000-25,400,000
{
  "type": "VariantTrack",
  "trackId": "kgp_ensemble_sv",
  "name": "1KGP ensemble SV calls, 3202 samples",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/1000g/1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz"
}
```

One alignments track per sample comes next, here HG00113, the homozygous alt,
read from its CRAM cut around _RHD_ by
[`build_1000g_tutorial_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_1000g_tutorial_slices.sh).
Swap `uri` for your own CRAM, with its `.crai` beside it. The other two samples
differ only in the file, `HG00096.chr1_RHD.cram` and `HG00097.chr1_RHD.cram`
beside it. Each slice is one `samtools` call over the sample's CRAM:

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

The track over HG00113's slice:

```json addtrack loc=chr1:25,200,000-25,400,000
{
  "type": "AlignmentsTrack",
  "trackId": "hg00113_cram",
  "name": "HG00113 high coverage",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/1000g_slices/HG00113.chr1_RHD.cram"
}
```

The copy-number track reads the Zarr store through
[`jbrowse-plugin-zarr`](https://github.com/cmdcolin/jbrowse-plugin-zarr), which
the config names by its plugin store name:

```json
{
  "plugins": [{ "storePlugin": "Zarr" }]
}
```

The track below reads the store, drawing one heatmap row per individual with
white at two copies; the
[copy-number tutorial](/docs/tutorials/population_cnv#building-a-zarr-store-from-per-sample-bigwigs)
explains these settings and builds a store from your own BigWigs:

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

Navigate to `chr1:25,200,000-25,400,000`. The callset track draws each sample as
a row at the variant's genomic span, so `HGSV_1821`, the _RHD_ deletion, is a
wide block, and rows start in the callset's order:

- Click the deletion to open the feature details panel, whose **SAMPLES**
  section lists every sample's genotype (`GT`), the copy number estimated from
  read depth (`RD_CN`) and other fields.
- Right-click the deletion and pick **Sort rows by genotype here** to order rows
  by genotype at that call, then by how far each keeps matching its neighbours.
- **Clustering → Cluster rows by genotype...** in the track menu clusters rows
  by genotypes across the whole window instead, with a dendrogram.
- On the copy-number track, run **Clustering → Cluster rows by score...**, then
  **Run clustering**, to group its rows as in the figure.

If a track says there is too much data to show, click **Force load**.

The records band above the rows shows each call with its id, class and size, and
**Color by → SV type** shows the class in the cells too, as the
[multi-variant track guide](/docs/user_guides/multivariant_track) shows. The
figure draws both tracks over the hosted config's **NCBI RefSeq genes**.

<Figure caption="Sorted at the RHD deletion HGSV_1821, the samples carrying it stack at the top. The copy-number heatmap below, clustered on its own 2,504 rows, is blue (under two copies) over the same span." src="/img/multisv_rhd.png" />

<Video src="/media/sv/multisample_sort.mp4" caption="Right-clicking the deletion sorts the cohort by its genotype there." />

## Check the RHD genotypes against read coverage

Navigate to `chr1:25,200,000-25,470,000`, which also takes in the neighbouring
gene _RHCE_. Open three samples' alignments, one per genotype: HG00113
homozygous alt, HG00096 heterozygous, HG00097 homozygous reference. Two settings
make them comparable:

- Set **Read height → Super-compact** in the track menu, so the pileup fits at
  this width.
- Share one axis from **Advanced → Coverage axis... → Share axis with**, ticking
  the other two tracks, so the samples compare by height.

That is the figure at the top of the page.

HG00113's coverage over the deleted span is near zero apart from a few patches.
_RHCE_ is nearly identical to _RHD_, so some _RHCE_ reads map to the empty _RHD_
footprint.

## On your own files

A multi-sample VCF from any SV caller loads the same way. Check the genotypes of
a call you intend to use, in one sample of each class:

- a deletion or a duplication changes the read depth, as here
- an inversion leaves the depth alone and changes the orientation of the read
  pairs, and a complex call can change both. The reads track's
  [SV channels preset](/docs/user_guides/sv_visualization#sv-channels) puts each
  kind of evidence in its own band
- a gene with a near-identical copy elsewhere, such as _RHCE_ here, collects
  that copy's reads. [](/docs/tutorials/mappability_qc) has the check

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
    The file EBI publishes is at
    https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20210124.SV_Illumina_Integration/1KGP_3202.Illumina_ensemble_callset.freeze_V1.vcf.gz
    and the jbrowse.org copy is byte-for-byte that. The `final.cram` URLs are
    the Registry of Open Data mirror of the same 1000 Genomes ftp tree.
