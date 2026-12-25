---
title: Low-mappability regions (SMN)
sidebar_label: Low-mappability regions
description:
  Check whether a locus can support the calls made on it, using the mappability,
  coverage and problematic-region tracks genomes.jbrowse.org already publishes
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

Where the genome has two near-identical copies of a sequence, the aligner cannot
tell which copy a read came from, and a variant called there may belong to the
other one. We check whether the spinal muscular atrophy gene _SMN1_, which has
such a copy in _SMN2_, can support the calls made on it.

<Figure src="/img/qc/smn1_mapq_coverage.png" caption="NA12878's reads over SMN1 (left) and an ordinary window of the same width (right), as one coverage band per mapping quality. Both have the same depth in total." />

## Prerequisites

- a JBrowse to open the hosted hg38 config in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- `samtools` and `bigWigToBedGraph`, for the counts at your own locus
- the tools under [Reproduce it end to end](#reproduce-it-end-to-end), for the
  script

## The data

The tracks read hosted files, most of them already in the
[genomes.jbrowse.org](https://genomes.jbrowse.org) hg38 config. The short reads
are from the 1000 Genomes high-coverage release, and the long reads from its ONT
release ([Gustafson et al. 2024](https://doi.org/10.1101/gr.279273.124)).

The [build script](#reproduce-it-end-to-end) streams two more files for its
counts:

| What it is                                                                               | File                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GM18501 ONT long reads aligned to GRCh38 (no CORS headers, so it cannot load as a track) | [GM18501-ONT-hg38-R9-LSK110-guppy-sup-5mC.phased.bam](https://s3.amazonaws.com/1000g-ont/PROCESSED_DATA/ALIGNED_TO_HG38/MINIMAP2_ALIGNED_BAMS/GM18501-ONT-hg38-R9-LSK110-guppy-sup-5mC.phased.bam)    |
| The same sample aligned to T2T-CHM13                                                     | [GM18501-ONT-chm13-R9-LSK110-guppy-sup-5mC.phased.bam](https://s3.amazonaws.com/1000g-ont/PROCESSED_DATA/ALIGNED_TO_CHM13/MINIMAP2_ALIGNED_BAMS/GM18501-ONT-chm13-R9-LSK110-guppy-sup-5mC.phased.bam) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                  | File                                                                                                                                          |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Umap k100 multi-read mappability                            | [k100.Umap.MultiTrackMappability.bw](https://genome-browser.s3.amazonaws.com/gbdb/hg38/hoffmanMappability/k100.Umap.MultiTrackMappability.bw) |
| gnomAD v3 mean genome coverage                              | [gnomad.coverage.mean.bw](https://genome-browser.s3.amazonaws.com/gbdb/hg38/gnomAD/coverage/v3-genome/gnomad.coverage.mean.bw)                |
| GIAB's low-mappability and segmental-duplication regions    | [alllowmapandsegdupregions.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/problematic/GIAB/alllowmapandsegdupregions.bb)               |
| ENCODE's blacklist                                          | [encBlacklist.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/problematic/encBlacklist.bb)                                              |
| The GRC's exclusion list                                    | [grcExclusions.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/problematic/grcExclusions.bb)                                            |
| UCSC's problematic-regions comments                         | [comments.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/problematic/comments.bb)                                                      |
| The DGV merged CNV catalogue                                | [dgvMerged.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/dgv/dgvMerged.bb)                                                            |
| The 1000 Genomes ONT long-read SV callset                   | [1kgOnt.bb](https://genome-browser.s3.amazonaws.com/gbdb/hg38/lrSv/1kgOnt.bb)                                                                 |
| NA12878 at 30x, GRCh38, the read track added to the session | [NA12878.final.cram](https://s3.amazonaws.com/1000genomes/1000G_2504_high_coverage/data/ERR3239334/NA12878.final.cram)                        |

</details>

## Load mappability, coverage and reads across SMN1 and SMN2 {#mappability-coverage-and-read-tracks-across-the-smn1-and-smn2-region}

_SMN1_ and _SMN2_ sit about 900 kb apart on chromosome 5 and are roughly 99.9%
identical. A 150 bp read from either copy usually fits both equally well, so the
aligner gives it mapping quality 0 (MAPQ 0): no confidence in the position it
chose.[^mapq]

[^mapq]:
    MAPQ is `-10 log10 Pr{mapping position is wrong}`
    ([SAM specification](https://samtools.github.io/hts-specs/SAMv1.pdf)).

Open the hosted hg38 config at
[genomes.jbrowse.org](https://genomes.jbrowse.org) and turn on these tracks in
the track selector:

- **NCBI RefSeq - RefSeq Curated**, the genes
- **gnomAD v3 Genome Coverage - Mean Coverage**, averaged over the gnomAD
  genomes. The depths come from gnomAD's variant caller, which skips reads with
  a low mapping quality.
- **GIAB Problematic Regions - LowMap+SegDup**, the hard-to-map and duplicated
  sequence where GIAB scores variant calls separately

Add two more with the configs below, since the hosted config has each only as
one row of a larger track:

- **Multi-read mappability - Umap M100**, the fraction of overlapping 100-mers
  at each position that are unique in the reference. It is blank where none are.
- **Long-read SVs - 1KG Vienna ONT SVs**, a long-read callset, which has almost
  no calls in the duplicated block

The Umap config draws the lowest score in each bin on a 0 to 1 axis. To set that
on a track you already have:

- **Resolution → Bin summary → Minimum**, with **Show min and max** unchecked
- **Y axis... → Min** and **Max** at 0 and 1

Read this track zoomed in: across 2.5 Mb the minimum is 0 everywhere.

```json addtrack
{
  "trackId": "hg38-umap100Quantitative",
  "name": "Multi-read mappability - Umap M100",
  "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/hoffmanMappability/k100.Umap.MultiTrackMappability.bw",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "mark": { "extent": "none" },
    "encoding": {
      "y": {
        "field": "minScore",
        "scale": { "domainMin": 0, "domainMax": 1 }
      }
    }
  }
}
```

```json addtrack loc=chr5:71,500,000-71,600,000
{
  "trackId": "hg38-lrSv1kgOnt",
  "name": "Long-read SVs - 1KG Vienna ONT SVs",
  "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/lrSv/1kgOnt.bb",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "svType",
        "scale": {
          "type": "ordinal",
          "domain": ["DEL", "INS", "CPX"],
          "range": ["rgb(200,0,0)", "rgb(0,0,200)", "rgb(140,0,200)"],
          "names": ["Deletion", "Insertion", "Complex"]
        },
        "legend": { "title": "SV type" }
      }
    }
  }
}
```

On a JBrowse without the hosted config, load the hg38 assembly and the other
three tracks as well:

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

The gene track:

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

gnomAD coverage, as the mean alone on a fixed 0 to 40 axis. Each bin's maximum
would otherwise fill in the low-coverage block at this zoom:

```json addtrack
{
  "trackId": "hg38-gnomad3MeanCoverage",
  "name": "gnomAD v3 Genome Coverage - Mean Coverage",
  "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/gnomAD/coverage/v3-genome/gnomad.coverage.mean.bw",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "mark": { "extent": "none" },
    "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 40 } } }
  }
}
```

GIAB's flagged regions:

```json addtrack
{
  "trackId": "hg38-alllowmapandsegdupregions",
  "name": "GIAB Problematic Regions - LowMap+SegDup",
  "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/problematic/GIAB/alllowmapandsegdupregions.bb",
  "assemblyNames": ["hg38"]
}
```

In either case, add the NA12878 reads, cut from the 1000 Genomes CRAM around
_SMN1_ and a control window by
[`build_1000g_tutorial_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_1000g_tutorial_slices.sh).

- `encoding.color` colors each read by its `mapq` field, as
  [the grammar of graphics guide](/docs/config_guides/mark_display) describes.
- `fenceQuantile` stops one spike, about 1,600 reads deep beside _SMN1_, from
  setting the coverage axis. The menu equivalent is **Clip extreme outliers** in
  **Advanced → Coverage axis...**.

```json addtrack loc=chr5:70,889,000-70,989,000
{
  "trackId": "na12878_qc_reads",
  "name": "NA12878, 30x Illumina (1000 Genomes)",
  "uri": "https://jbrowse.org/demos/1000g_slices/NA12878.chr5_SMN1_control.cram",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": { "color": "mapq" },
    "coverage": {
      "encoding": { "y": { "scale": { "fenceQuantile": 0.99 } } }
    },
    "junctions": { "show": false }
  }
}
```

Then open two views:

- `chr5:69,200,000-71,700,000`, the whole region
- `chr5:70,889,000-70,989,000`, _SMN1_ and its neighbors, for the reads

<Figure src="/img/qc/smn_block_and_reads.png" caption="Top: gnomAD coverage drops across the block around SMN2 and SMN1, which GIAB flags; the red band marks the window below. Bottom: 100 kb around SMN1, one read per row, mostly dark blue (MAPQ 0)." links="Open the wide view=qc/smn_problematic_regions,Open the zoomed view=qc/smn1_evidence" />

Dark blue is MAPQ 0, and yellow is MAPQ 30 and above. **Advanced → Edit
plot...** on the reads track shows this `encoding.color` as text. Edit it and
press **Apply**.

### Coverage split by mapping quality

The coverage band above the reads counts every read, whatever its MAPQ. To split
it, in the track menu:

1. **Group by → Mapping quality** gives each MAPQ bin a coverage band
2. **Show → Show pileup**, turned off, leaves only the bands, on one scale

As a track config, that is a `facet` on the `mapq` field:

```json addtrack loc=chr5:70,889,000-70,989,000
{
  "trackId": "na12878_qc_depth",
  "name": "NA12878, coverage by mapping quality",
  "uri": "https://jbrowse.org/demos/1000g_slices/NA12878.chr5_SMN1_control.cram",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "facet": "mapq",
    "coverage": {
      "encoding": { "y": { "scale": { "fenceQuantile": 0.99 } } }
    },
    "pileup": { "show": false },
    "junctions": { "show": false }
  }
}
```

Compare the bands with a control: a window of the same width, from the same
sample, outside any large flagged block. Type both into the location box,
separated by a space:

```text
chr5:70,889,000-70,989,000 chr5:71,455,000-71,555,000
```

This is the figure at the top of the page. Both windows have about the same
number of reads, so depth alone gives no warning:

- Over _SMN1_, about four reads in five are at MAPQ 0
- In the control, about one in a hundred

Do not trust a short-read call at _SMN1_ without a method that separates the two
copies.

<Tour name="mappability_qc/depth_by_mapping_quality" caption="Group the reads by mapping quality and hide the pileup yourself, with each menu pointed out in JBrowse." />

Longer reads help, but a newer reference does not. In nanopore reads from
another 1000 Genomes sample, GM18501, 47% of the records over _SMN1_ are at
MAPQ 0. The share is the same on T2T-CHM13, because that genome has both copies
too.

## On your own files

The check runs on any hg38 locus:

1. Turn on the tracks above, with the same Umap settings
2. Swap the `uri` in the read track configs for your BAM or CRAM, with its index
   beside it. JBrowse decodes a CRAM against the hg38 assembly.
3. Open a control window beside your locus: same width, same sample, outside any
   large flagged block

For numbers, count the reads in each window with `samtools`, where `-q` is a
minimum MAPQ. Set `CRAM` to your own file, and write the chromosome as it does:
`samtools` prints 0 and a warning for a name the file lacks.

<!-- from: scripts/scan_mappability_qc.sh -->

```bash
CRAM=https://jbrowse.org/demos/1000g_slices/NA12878.chr5_SMN1_control.cram
samtools view -c "$CRAM" chr5:70,889,000-70,989,000        # every read
samtools view -c -q 1 "$CRAM" chr5:70,889,000-70,989,000   # MAPQ above 0
samtools view -c -q 60 "$CRAM" chr5:70,889,000-70,989,000  # MAPQ 60, the highest bwa mem gives
```

```text output
23766
4434
228
```

This command measures how much of _SMN1_ has any Umap value, reading the bigWig
by URL:

<!-- from: scripts/scan_mappability_qc.sh -->

```bash
# positions with no unique 100-mer are absent from the file
bigWigToBedGraph -chrom=chr5 -start=70924940 -end=70953012 \
  https://genome-browser.s3.amazonaws.com/gbdb/hg38/hoffmanMappability/k100.Umap.MultiTrackMappability.bw smn1.bg &&
  awk -v s=70924940 -v e=70953012 \
    '{cov += $3 - $2} END {printf "%.1f%% has a value\n", 100 * cov / (e - s)}' smn1.bg
```

```text output
13.1% has a value
```

Run both on the control window too.

## Reproduce it end to end

[`scan_mappability_qc.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/scan_mappability_qc.sh)
measures the SMN region from the files in the figures:

- **Each gene against controls.** For _SMN1_, _SMN2_, _BDP1_ and _ACTB_: the
  share with a Umap value, gnomAD's mean depth, and NA12878's reads at MAPQ 0.
- **The flagged block.** Which problematic-region tracks cover it, and where
  gnomAD's depth recovers.
- **Long reads.** GM18501's records over _SMN1_ at MAPQ 0 and MAPQ 60, aligned
  to GRCh38 and to T2T-CHM13 by the same pipeline.
- **SV catalogues.** Calls inside the block and in a flank on either side, and
  the share of chr5 calls whose midpoint is in a flagged region.

The script needs kent tools (`bigWigInfo`, `bigWigToBedGraph`, `bigBedToBed`),
`bedtools`, `samtools`, `curl` and `awk`.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/scan_mappability_qc.sh
bash scan_mappability_qc.sh
```

To measure another locus, add it to the `LOCI` list in the script.

## See also

- [](/docs/tutorials/variant_interpretation)
- [](/docs/tutorials/sv_multisamples)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/user_guides/alignments_track)
- [](/docs/tutorials/genomes_synteny)
- [](/docs/config_guides/mark_display_examples)
- [](/docs/tutorials/chipseq_peaks)

## Citations

- Li et al. (2009).
  [The Sequence Alignment/Map format and SAMtools](https://doi.org/10.1093/bioinformatics/btp352).
- Li et al. (2008).
  [Mapping short DNA sequencing reads and calling variants using mapping quality scores](https://doi.org/10.1101/gr.078212.108),
  which introduced mapping quality.
- Karimzadeh et al. (2018).
  [Umap and Bismap: quantifying genome and methylome mappability](https://doi.org/10.1093/nar/gky677),
  the source of the k100 mappability track.
- Gustafson et al. (2024).
  [High-coverage nanopore sequencing of samples from the 1000 Genomes Project to build a comprehensive catalog of human genetic variation](https://doi.org/10.1101/gr.279273.124),
  the source of the long reads the script counts on GRCh38 and T2T-CHM13.
- Schloissnig et al. (2025).
  [Structural variation in 1,019 diverse humans based on long-read sequencing](https://doi.org/10.1038/s41586-025-09290-7),
  the source of the long-read SV callset in the wide figure.
