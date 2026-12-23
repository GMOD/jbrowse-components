---
title: ChIP-seq, ATAC-seq and CUT&RUN signal and peaks
sidebar_label: ChIP-seq (signal and peaks)
description:
  Draw treatment and control signal on one axis with the called peaks under it,
  compare two conditions, and find a peak the control explains
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

ChIP-seq and CUT&RUN find where a protein sits on the genome, and ATAC-seq finds
where the DNA is open. Each gives a signal along the genome and a list of called
peaks. We look at the glucocorticoid receptor (GR), which binds DNA once a
steroid activates it, in lung cells before and one hour after dexamethasone. The
drug brings it to _PER1_, a gene it switches on, and another call close by turns
out to be background.

<Figure src="/img/chipseq_peaks/per1_dex_vs_untreated.png" caption="GR ChIP (red) over input (grey) at PER1, with and without dexamethasone, on one axis. Below, one row per set of peaks, darker for a larger fold over background." />

## Prerequisites

- A web browser, to follow along: the tracks read hosted files.
- To index peak files of your own: htslib (`bgzip`, `tabix`).
- For the [build script](#reproduce-it-end-to-end): also `curl`, samtools,
  bedtools, MACS3, `bedGraphToBigWig` and `node`.

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,samtools,bedtools,macs3,bedGraphToBigWig,node -->
<!-- END GENERATED TUTORIAL_INSTALL htslib,samtools,bedtools,macs3,bedGraphToBigWig,node -->

## The data

GR ChIP-seq in the A549 lung cell line, from a time course by Tim Reddy's lab in
ENCODE ([McDowell et al. 2018](https://doi.org/10.1101/gr.233346.117)). Each
condition has an input: chromatin from the same cells, sequenced without the
antibody. You don't need these files to follow the page: the hosted tracks hold
chromosome 17, with the replicates of each condition pooled.

| What it is                         | File                                                                  |
| ---------------------------------- | --------------------------------------------------------------------- |
| GR ChIP, one hour of dexamethasone | [ENCSR919OXR](https://www.encodeproject.org/experiments/ENCSR919OXR/) |
| Input, one hour of dexamethasone   | [ENCSR548SPY](https://www.encodeproject.org/experiments/ENCSR548SPY/) |
| GR ChIP, untreated                 | [ENCSR516IVY](https://www.encodeproject.org/experiments/ENCSR516IVY/) |
| Input, untreated                   | [ENCSR838ZAU](https://www.encodeproject.org/experiments/ENCSR838ZAU/) |

## Draw the ChIP over its input on one axis

Load hg38 and its RefSeq genes:

```json addassembly genome=hg38
{
  "name": "hg38",
  "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/hg38/bigZips/hg38.2bit",
  "refNameAliases": {
    "uri": "https://jbrowse.org/ucsc/hg38/hg38.sequence_report.tsv"
  },
  "cytobands": "https://jbrowse.org/ucsc/hg38/hg38.cytoBand.txt.gz"
}
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "hg38-ncbiRefSeqSelect",
  "name": "NCBI RefSeq Select genes",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeqSelect.gff.gz",
    "csi": true
  }
}
```

Whether a ChIP signal is high depends on its control. This track reads four
bigWigs. `group` puts each ChIP and its input in one row, and all rows share one
y axis:

```json addtrack loc=chr17:8,146,000-8,178,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "gr_signal",
  "name": "GR ChIP over input, fragments per million",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "source": "Dexamethasone GR ChIP",
        "group": "Dexamethasone",
        "color": "#c0392b",
        "uri": "https://jbrowse.org/demos/chipseq_peaks/gr_dex.chr17.bw"
      },
      {
        "type": "BigWigAdapter",
        "source": "Dexamethasone input",
        "group": "Dexamethasone",
        "color": "#7f8c8d",
        "uri": "https://jbrowse.org/demos/chipseq_peaks/input_dex.chr17.bw"
      },
      {
        "type": "BigWigAdapter",
        "source": "Untreated GR ChIP",
        "group": "Untreated",
        "color": "#c0392b",
        "uri": "https://jbrowse.org/demos/chipseq_peaks/gr_untreated.chr17.bw"
      },
      {
        "type": "BigWigAdapter",
        "source": "Untreated input",
        "group": "Untreated",
        "color": "#7f8c8d",
        "uri": "https://jbrowse.org/demos/chipseq_peaks/input_untreated.chr17.bw"
      }
    ]
  },
  "displayDefaults": {
    "rows": {
      "field": "group"
    },
    "encoding": {
      "y": {
        "scale": {
          "fenceQuantile": 1
        }
      }
    }
  }
}
```

The four files are in the same unit, fragments covering each base per million
mapped reads, so their heights compare. The untreated input was sequenced to
more than twice the depth of its ChIP, and raw counts would draw it higher
everywhere. [Check the unit](#check-the-unit-of-your-bigwigs) of your own files
before you overlay them.

`fenceQuantile: 1` lets the axis reach the top of the tallest peak. By default a
signal track cuts off spikes that would stretch its axis, and in these assays
the spike is the peak.

## Put the called peaks under the signal

MACS3 writes a `.narrowPeak` file for each sample. This track stacks three of
them, one per row: the two conditions, each called against its input, and the
dexamethasone sample called again with no input. The input is what `-c` names:

<!-- from: scripts/build_chipseq_peaks.sh -->

```bash
# writes sample_peaks.narrowPeak. -g hs is the human genome size, and -q the
# false discovery rate
macs3 callpeak -t chip.bam -c input.bam -f BAM -g hs -q 0.05 -n sample
```

```json addtrack loc=chr17:8,146,000-8,178,000
{
  "type": "FeatureTrack",
  "trackId": "gr_peaks",
  "name": "GR peaks (MACS3)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BedTabixAdapter",
        "source": "Dexamethasone",
        "uri": "https://jbrowse.org/demos/chipseq_peaks/gr_dex_peaks.narrowPeak.gz"
      },
      {
        "type": "BedTabixAdapter",
        "source": "Untreated",
        "uri": "https://jbrowse.org/demos/chipseq_peaks/gr_untreated_peaks.narrowPeak.gz"
      },
      {
        "type": "BedTabixAdapter",
        "source": "Dex, no input",
        "uri": "https://jbrowse.org/demos/chipseq_peaks/gr_dex_no_input_peaks.narrowPeak.gz"
      }
    ]
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "source",
      "height": 80,
      "encoding": {
        "color": {
          "field": "signalValue",
          "scale": {
            "type": "linear",
            "domainMin": 1,
            "domainMax": 15,
            "range": ["#f5c6a5", "#7b1e10"]
          },
          "legend": {
            "title": "Fold over background"
          }
        }
      }
    }
  ]
}
```

Click a peak to see the caller's numbers. A `.narrowPeak` file has no header, so
JBrowse names the columns from the file's extension:

- `signalValue`: fold over background at the summit
- `pValue` and `qValue`: −log10, so 1.3 is 0.05 and larger is stronger
- `peak`: how far the summit is from the start of the peak, in bases

## Compare the two conditions

Type `chr17:8,150,000-8,157,000` into the location box to see the start of
_PER1_. After dexamethasone, the ChIP stands far above its input at two sites,
one just inside the gene and one upstream of it. Without the drug it is as low
as the input, and MACS3 calls no peak.
[Reddy et al. 2012](https://doi.org/10.1128/mcb.00062-12) traced the response of
_PER1_ in these cells to a single GR binding site. The third peak, between the
two, is weaker, but ENCODE's separate analysis of the same replicates calls it
too.

One locus is an example, not a test. To list the sites that differ across the
genome, count each replicate's reads in the peaks and test the counts with
DiffBind or DESeq2. nf-core/chipseq and nf-core/atacseq write that count table.
The list of sites loads here as a BED file.

## Find a peak the input explains

With no input to compare against, MACS3 calls two more peaks in this window. Go
to the one at _SNORD118_, `chr17:8,170,000-8,177,000`, 20 kb from the real
sites.

<Figure src="/img/chipseq_peaks/snord118_input_peak.png" caption="The same tracks over SNORD118. In the box, the input (grey) rises almost as high as the ChIP (red), and MACS3 calls a peak only when it is not given the input." />

The axis follows the data in view, so this bump fills the row as a real peak
would. Two things show that it is background: the input has the same bump, and
the top of the axis is a small fraction of what it was at _PER1_. Open chromatin
breaks more easily than the rest when it is sheared, so it is enriched in the
input too ([Auerbach et al. 2009](https://doi.org/10.1073/pnas.0905443106)).

Check any peak you plan to follow up:

- **Is it in the control?** For CUT&RUN the control is IgG. ATAC-seq usually has
  none, which leaves the other three checks.
- **Is it in every replicate?** Add each replicate's bigWig to the track, with
  the condition as its `group`.
- **Is it in cells that lack the protein**, or where it is inactive? A peak that
  stays in a knockout is not your protein.
- **Is it on ENCODE's blacklist**, the regions with high signal in every
  experiment? Open
  `https://hgdownload.soe.ucsc.edu/gbdb/hg38/problematic/encBlacklist.bb` as a
  track. Both peaks MACS3 calls in the untreated cells on chromosome 17 are on
  it.

## Load your own files

**Signal.** Open **File → Open track...**, pick **Add multi-row track** at the
top of the form, and paste one bigWig URL per line or drop the files in. Each
file gets a row, and all rows share one axis. Then, in the track menu, open **Y
axis...** and untick **Clip extreme outliers**.

To overlay each sample on its control, paste the `subadapters` list above with
your URLs into the same box, `[` and `]` included, and pick **Plot type → Rows
by group → Bar plot** in the track menu.

<Figure src="/img/chipseq_peaks/rows_by_group.png" caption="The signal track with a row per file. Rows by group in the Plot type menu lays each ChIP over its input." />

**Peaks.** A `.narrowPeak` or `.broadPeak` file opens as it is. Pasting several
into the **Add multi-row track** box stacks them, one row per file. To put a
large one on a server, compress and index it:

<!-- from: scripts/build_chipseq_peaks.sh -->

```bash
# tabix needs the peaks sorted by position, and bgzip rather than gzip
sort -k1,1 -k2,2n sample_peaks.narrowPeak | bgzip > sample_peaks.narrowPeak.gz
tabix -p bed sample_peaks.narrowPeak.gz
```

ENCODE's peak files are named `.bed.gz`. Rename one to `.narrowPeak.gz` and
JBrowse names its columns too. The numbers come from another peak caller, so
`signalValue` there is a score, and −1 marks a value the caller did not give.

### Check the unit of your bigWigs {#check-the-unit-of-your-bigwigs}

Two bigWigs belong on one axis only if they hold the same unit:

| File                                           | What it holds                                   | Overlay with a control?                                             |
| ---------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------- |
| nf-core/chipseq and nf-core/atacseq bigWig     | Coverage per million mapped reads               | Yes                                                                 |
| nf-core/cutandrun bigWig                       | Coverage scaled by the spike-in DNA, by default | Yes, within one run                                                 |
| deepTools `bamCoverage`, no `--normalizeUsing` | Raw coverage                                    | No: deeper libraries draw higher                                    |
| ENCODE "fold change over control"              | ChIP divided by control                         | No: the control is already in it                                    |
| ENCODE "signal p-value"                        | −log10 p-value against control                  | No, and it grows with depth, so do not compare conditions by height |

Scaling per million assumes that most of the genome did not change. After a
treatment that raises or lowers binding everywhere, such as degrading the
protein, it hides the change, and you need spike-in DNA.

To make a bigWig in this unit from an alignment of single-end reads:

<!-- from: scripts/build_chipseq_peaks.sh -->

```bash
# every aligned read in the library, not only those in the region of interest
n=$(samtools view -c -F 4 sample.bam)
# -fs extends each read to the fragment length. For paired-end reads, use -pc
bedtools genomecov -ibam sample.bam -bg -fs 200 -scale "$(awk "BEGIN {print 1e6/$n}")" |
  sort -k1,1 -k2,2n > sample.bedGraph
bedGraphToBigWig sample.bedGraph hg38.chrom.sizes sample.bw
```

## Reproduce it end to end

[`build_chipseq_peaks.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_chipseq_peaks.sh)
builds these tracks from ENCODE's alignments. It:

- Downloads the alignments (7.5 GB) and pools the replicates of each condition.
- Calls peaks against the input, and once without it.
- Writes each sample's coverage per million mapped reads as a bigWig.
- Cuts the results to chromosome 17 and adds them to a JBrowse.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_chipseq_peaks.sh
bash build_chipseq_peaks.sh                    # builds ./chipseq_peaks_build/jbrowse2
npx --yes serve chipseq_peaks_build/jbrowse2   # then open the printed URL
```

## See also

- [](/docs/user_guides/quantitative_track)
- [](/docs/config_guides/quantitative_track)
- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/tutorials/mappability_qc)

## Citations

- McDowell et al. (2018).
  [Glucocorticoid receptor recruits to enhancers and drives activation by motif-directed binding](https://doi.org/10.1101/gr.233346.117)
- Reddy et al. (2012).
  [The hypersensitive glucocorticoid response specifically regulates period 1 and expression of circadian genes](https://doi.org/10.1128/mcb.00062-12)
- Amemiya et al. (2019).
  [The ENCODE Blacklist: identification of problematic regions of the genome](https://doi.org/10.1038/s41598-019-45839-z)
- Auerbach et al. (2009).
  [Mapping accessible chromatin regions using Sono-Seq](https://doi.org/10.1073/pnas.0905443106)
- Zhang et al. (2008).
  [Model-based analysis of ChIP-Seq (MACS)](https://doi.org/10.1186/gb-2008-9-9-r137)
