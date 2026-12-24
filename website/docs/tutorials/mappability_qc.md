---
title: Low-mappability regions (SMN)
sidebar_label: Low-mappability regions
description:
  Check whether a locus can support the calls made on it, using the mappability,
  coverage and problematic-region tracks genomes.jbrowse.org already publishes
guide_category: Tutorials
tutorial_category: Reviewing variant calls
---

A pileup looks the same whether its reads came from the locus or were placed
there by the aligner. Where the genome has two near-identical copies of a
sequence, the aligner cannot tell which copy a read came from, and a variant
called there may belong to the other one. We check whether the spinal muscular
atrophy gene _SMN1_, which has such a copy in _SMN2_, can support the calls made
on it.

<Figure src="/img/qc/smn1_mapq_coverage.png" caption="NA12878's reads over SMN1 (left) and an ordinary window of the same width (right), as one coverage band per mapping quality. Both have the same depth in total." />

## Prerequisites

- a JBrowse to open the hosted hg38 config in ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop))
- `samtools` and `bigWigToBedGraph`, for the counts at your own locus, and the
  tools listed under [Reproduce it end to end](#reproduce-it-end-to-end) for the
  script

## The data

The hosted tracks are files that the
[genomes.jbrowse.org](https://genomes.jbrowse.org) hg38 config already lists.
The reads come from the 1000 Genomes high-coverage short-read release and its
ONT long-read release
([Gustafson et al. 2024](https://doi.org/10.1101/gr.279273.124)).

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) streams them to
take its counts. [On your own files](#on-your-own-files) runs the same check on
your own locus and reads.

| What it is                                                                                                                         | File                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GM18501 ONT long reads aligned to GRCh38, which the script counts; the bucket serves no CORS headers, so it cannot load as a track | [GM18501-ONT-hg38-R9-LSK110-guppy-sup-5mC.phased.bam](https://s3.amazonaws.com/1000g-ont/PROCESSED_DATA/ALIGNED_TO_HG38/MINIMAP2_ALIGNED_BAMS/GM18501-ONT-hg38-R9-LSK110-guppy-sup-5mC.phased.bam)    |
| The same sample aligned to T2T-CHM13                                                                                               | [GM18501-ONT-chm13-R9-LSK110-guppy-sup-5mC.phased.bam](https://s3.amazonaws.com/1000g-ont/PROCESSED_DATA/ALIGNED_TO_CHM13/MINIMAP2_ALIGNED_BAMS/GM18501-ONT-chm13-R9-LSK110-guppy-sup-5mC.phased.bam) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                  | File                                                                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Umap k100 multi-read mappability                            | [k100.Umap.MultiTrackMappability.bw](https://hgdownload.soe.ucsc.edu/gbdb/hg38/hoffmanMappability/k100.Umap.MultiTrackMappability.bw) |
| GnomAD v3 mean genome coverage                              | [gnomad.coverage.mean.bw](https://hgdownload.soe.ucsc.edu/gbdb/hg38/gnomAD/coverage/v3-genome/gnomad.coverage.mean.bw)                |
| GIAB's low-mappability and segmental-duplication regions    | [alllowmapandsegdupregions.bb](https://hgdownload.soe.ucsc.edu/gbdb/hg38/problematic/GIAB/alllowmapandsegdupregions.bb)               |
| ENCODE's blacklist                                          | [encBlacklist.bb](https://hgdownload.soe.ucsc.edu/gbdb/hg38/problematic/encBlacklist.bb)                                              |
| The GRC's exclusion list                                    | [grcExclusions.bb](https://hgdownload.soe.ucsc.edu/gbdb/hg38/problematic/grcExclusions.bb)                                            |
| UCSC's problematic-regions comments                         | [comments.bb](https://hgdownload.soe.ucsc.edu/gbdb/hg38/problematic/comments.bb)                                                      |
| The DGV merged CNV catalogue                                | [dgvMerged.bb](https://hgdownload.soe.ucsc.edu/gbdb/hg38/dgv/dgvMerged.bb)                                                            |
| The 1000 Genomes ONT long-read SV callset                   | [1kgOnt.bb](https://hgdownload.soe.ucsc.edu/gbdb/hg38/lrSv/1kgOnt.bb)                                                                 |
| NA12878 at 30x, GRCh38, the read track added to the session | [NA12878.final.cram](https://s3.amazonaws.com/1000genomes/1000G_2504_high_coverage/data/ERR3239334/NA12878.final.cram)                |

</details>

## Load mappability, coverage and reads across SMN1 and SMN2 {#mappability-coverage-and-read-tracks-across-the-smn1-and-smn2-region}

_SMN1_ and _SMN2_ sit about 900 kb apart on chromosome 5 and are roughly 99.9%
identical. An aligner given a 150 bp read from either copy has two equally good
places to put it and reports mapping quality 0 (MAPQ 0). MAPQ is
`-10 log10 Pr{mapping position is wrong}`
([SAM specification](https://samtools.github.io/hts-specs/SAMv1.pdf)), so MAPQ 0
means the aligner puts no confidence in the chosen position.

Turn these tracks on from the track selector of the hosted hg38 config at
[genomes.jbrowse.org](https://genomes.jbrowse.org), or add them with the configs
below to any JBrowse that has the hg38 assembly. The Umap and GIAB files below
are on hg38 coordinates. The hosted config holds Umap M100 only as one row of
**Multi-read mappability - Umap (multi)**, and the 1KG Vienna ONT SVs only as
one row of **Long-read SVs - by cohort**, so add those two with the configs
below. On another JBrowse, load the hg38 assembly first:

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

The tracks:

- **Multi-read mappability - Umap M100**, the fraction of overlapping 100-mers
  at each position that are unique in the genome, computed from the reference
  alone. The file omits positions with no unique 100-mer, so the track is blank
  there.
  - **Resolution → Bin summary → Minimum**, with **Show min and max** unchecked,
    draws the worst position in each bin
  - **Y axis... → Min** and **Max** pin the axis at 0 to 1
  - In the 2.5 Mb frame, at about a kilobase per pixel, even the **Minimum**
    line is at 0 everywhere, so read this track in the zoomed view
- **gnomAD v3 Genome Coverage - Mean Coverage**, averaged over the gnomAD
  genomes. The depths come from gnomAD's variant caller, which skips reads with
  a low mapping quality, so this track is low where the Umap track is blank.
- **GIAB Problematic Regions - LowMap+SegDup**, the hard-to-map and duplicated
  sequence where GIAB scores variant calls separately.
- **Long-read SVs - 1KG Vienna ONT SVs**, the long-read callset.
- **NCBI RefSeq - RefSeq Curated**, the gene track in the figures.

The gene track, for a JBrowse without the hosted config:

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

The Umap config holds the **Minimum** score mode and the 0 to 1 axis:

```json addtrack
{
  "trackId": "hg38-umap100Quantitative",
  "name": "Multi-read mappability - Umap M100",
  "uri": "https://hgdownload.soe.ucsc.edu/gbdb/hg38/hoffmanMappability/k100.Umap.MultiTrackMappability.bw",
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

The coverage track shows the mean alone, with the axis fixed at 0 to 40, so a
bin's minimum and maximum do not fill the low-coverage block at this zoom:

```json addtrack
{
  "trackId": "hg38-gnomad3MeanCoverage",
  "name": "gnomAD v3 Genome Coverage - Mean Coverage",
  "uri": "https://hgdownload.soe.ucsc.edu/gbdb/hg38/gnomAD/coverage/v3-genome/gnomad.coverage.mean.bw",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "mark": { "extent": "none" },
    "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 40 } } }
  }
}
```

```json addtrack
{
  "trackId": "hg38-alllowmapandsegdupregions",
  "name": "GIAB Problematic Regions - LowMap+SegDup",
  "uri": "https://hgdownload.soe.ucsc.edu/gbdb/hg38/problematic/GIAB/alllowmapandsegdupregions.bb",
  "assemblyNames": ["hg38"]
}
```

```json addtrack
{
  "trackId": "hg38-lrSv1kgOnt",
  "name": "Long-read SVs - 1KG Vienna ONT SVs",
  "uri": "https://hgdownload.soe.ucsc.edu/gbdb/hg38/lrSv/1kgOnt.bb",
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

Then add the NA12878 reads, cut around _SMN1_ and a control window from its 1000
Genomes CRAM by
[`build_1000g_tutorial_slices.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_1000g_tutorial_slices.sh).
The CRAM needs its `.crai` beside it, and JBrowse decodes it against hg38; for
your own sample, swap the `uri`. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, the track's
`encoding.color` is a color scale on the `mapq` field. About 1,600 misplaced
reads pile up on a few bases beside _SMN1_, and `fenceQuantile` keeps that spike
from setting the height of the whole coverage axis. On a track without it, turn
on **Clip extreme outliers** in **Advanced → Coverage axis...**:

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

Type `chr5:69,200,000-71,700,000` into the location box for the whole region,
and open a second view at `chr5:70,889,000-70,989,000`, the SMN cassette, for
the reads.

<Figure src="/img/qc/smn_block_and_reads.png" caption="Top: across the duplicated block around SMN2 and SMN1, gnomAD coverage drops and GIAB flags the whole stretch; the red band marks the window below. Below: that 100 kb around SMN1, one read per row, colored by mapping quality: most reads are dark blue, MAPQ 0." links="Open the wide view=qc/smn_problematic_regions,Open the zoomed view=qc/smn1_evidence" />

Dark blue is MAPQ 0; yellow is MAPQ 30 and above. **Advanced → Edit plot...** on
the reads track shows this `encoding.color` as text and applies edits live.

The color shows each read's MAPQ, but the coverage band above the reads still
includes every read. **Group by → Mapping quality** in the track menu gives each
MAPQ bin a section with a separate coverage band, and with **Show → Show
pileup** turned off, only the bands remain, drawn on one scale. In the track
config that is a `facet` on the `mapq` field:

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

Read those bands beside a control: a window of the same width, from the same
sample, outside any large flagged block. Type both into the location box,
separated by a space:

```text
chr5:70,889,000-70,989,000 chr5:71,455,000-71,555,000
```

That is the figure at the top of the page. The two windows have about the same
number of reads, so the depth alone gives no warning. Over _SMN1_ about four in
five are at MAPQ 0, and in the control about one in a hundred. Do not trust a
short-read call at _SMN1_ without a method that separates the two copies.

<Tour name="mappability_qc/depth_by_mapping_quality" caption="Group the reads by mapping quality and hide the pileup yourself, with each menu pointed out in JBrowse." />

Longer reads help and a newer reference does not. In the nanopore reads of
another 1000 Genomes sample, GM18501, 47% of the records over _SMN1_ are at MAPQ
0, and the share is the same on T2T-CHM13, which is finished across this block.
Both genomes have the two copies, so a read still has two places to go.

## On your own files

The check runs on any hg38 locus and your own reads, against a control window:

- Turn on the tracks above, with the same Umap settings
- Add your reads with the `uri` in the read track config swapped for your BAM or
  CRAM, colored by mapping quality, then grouped by it with the pileup hidden
- Open a second window of the same width, from the same sample and outside any
  large flagged block, beside the first

In numbers, the comparison is three `samtools` counts per window, with `-q` a
minimum MAPQ:

<!-- from: scripts/scan_mappability_qc.sh -->

```bash
CRAM=https://jbrowse.org/demos/1000g_slices/NA12878.chr5_SMN1_control.cram
samtools view -c "$CRAM" chr5:70,889,000-70,989,000        # every read
samtools view -c -q 1 "$CRAM" chr5:70,889,000-70,989,000   # MAPQ above 0
samtools view -c -q 60 "$CRAM" chr5:70,889,000-70,989,000  # MAPQ 60, the highest bwa mem gives
```

The Umap track's value over _SMN1_ is one command, which reads the same bigWig
by URL:

<!-- from: scripts/scan_mappability_qc.sh -->

```bash
# positions with no unique 100-mer are absent from the file, so the share of
# the span that has any value is the number to read
bigWigToBedGraph -chrom=chr5 -start=70924940 -end=70953012 \
  https://hgdownload.soe.ucsc.edu/gbdb/hg38/hoffmanMappability/k100.Umap.MultiTrackMappability.bw smn1.bg &&
  awk -v s=70924940 -v e=70953012 \
    '{cov += $3 - $2} END {printf "%.1f%% has a value\n", 100 * cov / (e - s)}' smn1.bg
```

Run both on the control window too, at the same width.

## Reproduce it end to end

[`scan_mappability_qc.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/scan_mappability_qc.sh)
measures the SMN region from the files in the figures. It tests whether a read
can be placed at a locus several ways, and compares each result with a control:

- Over _SMN1_, _SMN2_ and two controls (_BDP1_ and _ACTB_), it measures how much
  of each window the Umap track has a value for, gnomAD's mean depth, and the
  share of NA12878's reads at MAPQ 0.
- The script lists which problematic-region tracks flag the region, and bins the
  gnomAD track across it to find where the depth recovers.
- The script counts GM18501's long-read records over _SMN1_ at MAPQ 0 and MAPQ
  60, once on each reference. The release aligned that sample to both with the
  same pipeline, so the two counts are comparable.
- The script counts each SV catalogue's calls inside the region and in a flank
  of about the same width on either side, and across chr5 the share of calls
  whose midpoint falls in a flagged region.

The script needs kent tools (`bigWigInfo`, `bigWigToBedGraph`, `bigBedToBed`),
`bedtools`, `samtools`, `curl` and `awk`.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/scan_mappability_qc.sh
bash scan_mappability_qc.sh
```

The script measures a locus added to its `LOCI` list the same way.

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
  [The Sequence Alignment/Map format and SAMtools](https://doi.org/10.1093/bioinformatics/btp352),
  and the current
  [SAM specification](https://samtools.github.io/hts-specs/SAMv1.pdf), which
  defines MAPQ as `-10 log10 Pr{mapping position is wrong}`.
- Li et al. (2008).
  [Mapping short DNA sequencing reads and calling variants using mapping quality scores](https://doi.org/10.1101/gr.078212.108),
  which introduced that estimator.
- Karimzadeh et al. (2018).
  [Umap and Bismap: quantifying genome and methylome mappability](https://doi.org/10.1093/nar/gky677),
  the source of the k100 mappability track.
- Gustafson et al. (2024).
  [High-coverage nanopore sequencing of samples from the 1000 Genomes Project to build a comprehensive catalog of human genetic variation](https://doi.org/10.1101/gr.279273.124),
  the source of the long reads the script counts on GRCh38 and T2T-CHM13.
- Schloissnig et al. (2025).
  [Structural variation in 1,019 diverse humans based on long-read sequencing](https://doi.org/10.1038/s41586-025-09290-7),
  the source of the long-read SV callset in the wide figure.
