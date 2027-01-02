---
title: Methylation (long-read)
description:
  Color nanopore reads by their methylation calls, split them by parental copy,
  and see that only one copy of SNRPN is methylated
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

A mother's and a father's copy of a gene can be marked differently. At _SNRPN_,
one copy has methyl groups on its DNA and is silent, and the other has none and
is on. Long-read sequencers read those methyl groups along with the bases, so
one person's reads show both states, here in the reference individual HG002.

<Figure caption="HG002 at the SNRPN CpG island. The reads of one parental copy (HP: 1) are methylated, red, and those of the other (HP: 2) are not, blue." src="/img/methylation/hg002_snrpn_combined.png" />

## Prerequisites

- a JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- for your own data, long reads in a BAM or CRAM with `MM`/`ML` modification
  tags. Dorado writes them when its command names a modified-base model, such as
  `sup,5mCG_5hmCG`
- [samtools](http://www.htslib.org/) and htslib (`bgzip`, `tabix`), for the
  commands on your own reads
- [modkit](https://github.com/nanoporetech/modkit/releases) 0.6 or later, to
  tally the calls and compare samples
- [WhatsHap](https://whatshap.readthedocs.io/), for reads without an `HP` tag

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,whatshap -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib
# any platform
pip install whatshap
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,whatshap -->

## The data

The track configs below read slices we host, cut from HG002 reads and modkit
output in the public [ONT open data](https://labs.epi2me.io/dataindex/), so
there is nothing to download.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                                                                                | File                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HP1 bedMethyl (per-CpG methylation fractions) from the `wf-human-variation` sup run, cut to its `m` (5mC) rows at SNRPN, and at chr15:22,000,000-27,000,000 for smoothing | [SAMPLE.wf_mods.1.bedmethyl.gz](https://ont-open-data.s3.amazonaws.com/giab_2025.01/analysis/wf-human-variation/sup/HG002/PAW70337/output/SAMPLE.wf_mods.1.bedmethyl.gz) |
| HP2 bedMethyl from the same run, cut the same way                                                                                                                         | [SAMPLE.wf_mods.2.bedmethyl.gz](https://ont-open-data.s3.amazonaws.com/giab_2025.01/analysis/wf-human-variation/sup/HG002/PAW70337/output/SAMPLE.wf_mods.2.bedmethyl.gz) |
| HG002 sup reads at SNRPN, haplotagged with `whatshap haplotag` from that run's phased SNP calls                                                                           | [PAO83395.pass.cram](https://ont-open-data.s3.amazonaws.com/giab_2023.05/analysis/hg002/sup/PAO83395.pass.cram)                                                          |

</details>

## Load the GRCh38 assembly

The reads are aligned to GRCh38, so each track's `assemblyNames` is `hg38`:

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

The figures also show UCSC's CpG islands and the NCBI RefSeq genes:

```json addtrack loc=chr15:24,948,000-24,962,000
{
  "type": "FeatureTrack",
  "trackId": "cpgisland_ucsc_hg38",
  "name": "UCSC CpG islands",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "bedGzLocation": {
      "uri": "https://jbrowse.org/ucsc/hg38/cpgIslandExt.bed.gz"
    },
    "index": {
      "indexType": "CSI",
      "location": {
        "uri": "https://jbrowse.org/ucsc/hg38/cpgIslandExt.bed.gz.csi"
      }
    }
  }
}
```

```json addtrack loc=chr15:24,948,000-24,962,000
{
  "trackId": "ncbi_refseq_109_hg38_latest",
  "name": "NCBI RefSeq (GFF3Tabix)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/ncbi_refseq/GRCh38_latest_genomic.sort.gff.gz",
  "assemblyNames": ["hg38"],
  "displayDefaults": { "filter": ["geneLike"] }
}
```

## Color each read by its methylation calls

Load the modBAM as an alignments track at `chr15:24,948,000-24,962,000`, the
_SNRPN_ imprinting center. For your own reads, swap `uri` for a sorted modBAM or
CRAM with its `.bai` or `.crai` beside it:

```json addtrack loc=chr15:24,948,000-24,962,000
{
  "trackId": "HG002_snrpn_5mC_reads",
  "name": "HG002 ONT reads (5mC, haplotagged)",
  "uri": "https://jbrowse.org/demos/methylation/HG002_SNRPN_5mC_haplotagged.bam",
  "assemblyNames": ["hg38"]
}
```

**File → Open track...** also opens the file by URL and infers the `.bai`.

In the track menu, **Color by** has two settings for the 5mC calls:

- **Modifications** colors each modified position by its most likely call, 5mC
  red and 5hmC magenta
- **Show unmethylated in blue** (IGV's "2-color" scheme) also colors blue each
  CpG more likely unmodified than modified, including those absent from the tag

The
[alignments track guide](/docs/user_guides/alignments_track#modifications-and-methylation)
covers both modes and the probability and cytosine-context filters.

<Video src="/media/methylation/open_modbam.mp4" caption="The modBAM opened by URL and colored from its track menu." />

## Tally the calls into a bedMethyl track with modkit

[modkit pileup](https://nanoporetech.github.io/modkit/) tallies the calls into a
bedMethyl file, much smaller than the reads. Each row is one CpG and
modification type, with the fraction of reads modified there.

```bash
# modkit reads the reference through its .fai index
samtools faidx reference.fa
# --cpg: count at CpG sites only
# --combine-strands: one row per CpG, the two strands summed
# --combine-mods with --modified-bases C: 5mC and 5hmC summed into one fraction
modkit pileup sample.bam output.bedmethyl --ref reference.fa \
  --cpg --combine-strands --combine-mods --modified-bases C
bgzip output.bedmethyl
tabix -p bed output.bedmethyl.gz
```

`--combine-mods` gives one bisulfite-equivalent fraction. For separate `m` (5mC)
and `h` (5hmC) rows, leave it out and pass `--modified-bases 5mC 5hmC`.

If your reads have `HP` tags, `--phased` writes one file per haplotype. The
output is then a directory holding `hp1.bedmethyl`, `hp2.bedmethyl` and
`combined.bedmethyl`:

```bash
modkit pileup sample.bam hp_bedmethyl/ --ref reference.fa \
  --cpg --combine-strands --combine-mods --modified-bases C --phased
for f in hp_bedmethyl/*.bedmethyl; do
  bgzip "$f"
  tabix -p bed "$f.gz"
done
```

A bedMethyl file loads as a
[`MultiQuantitativeTrack`](/docs/config_guides/quantitative_track), with a bar
per CpG on a percent-methylation axis. JBrowse draws one subtrack per
modification type in the `name` column (`C` after `--combine-mods`):

```json addtrack loc=chr15:24,948,000-24,962,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "HG002_snrpn_modkit_hp1",
  "name": "HG002 methylation HP1 (modkit)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/methylation/HG002_SNRPN_hp1.modkit.bed.gz"
  }
}
```

## Split the alleles apart

Each long read is one DNA molecule, so reads with an `HP` haplotype tag (from
WhatsHap, HiPhase or ONT's `wf-human-variation`) separate by parental copy.

Pick **Group by → Tag...** in the track menu and enter `HP`. Leave the box that
also colors reads by the tag unchecked, which keeps the methylation colors. The
pileup splits into:

- one band per haplotype, methylated over the island in one and unmethylated in
  the other
- an `HP: none` band for reads the haplotagging could not assign

What you need for your own reads: an indexed BAM or CRAM whose reads have `HP`
tags, and `MM`/`ML` tags for the methylation colors.

<Video src="/media/methylation/group_by_hp.mp4" caption="Group by → Tag... with HP, splitting the pileup by haplotype." />

The two haplotypes' bedMethyl files load as one track with a row each. Pinning
the axis at 0 to 100 gives both rows one scale, so an unmethylated row stays
flat:

```json addtrack loc=chr15:24,948,000-24,962,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "HG002_snrpn_modkit_multi",
  "name": "HG002 5mC by haplotype (modkit)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BedTabixAdapter",
        "name": "HP1",
        "color": "#d62728",
        "uri": "https://jbrowse.org/demos/methylation/HG002_SNRPN_hp1.modkit.bed.gz"
      },
      {
        "type": "BedTabixAdapter",
        "name": "HP2",
        "color": "#1f77b4",
        "uri": "https://jbrowse.org/demos/methylation/HG002_SNRPN_hp2.modkit.bed.gz"
      }
    ]
  },
  "displayDefaults": {
    "mark": "bar",
    "encoding": {
      "y": {
        "scale": { "domainMin": 0, "domainMax": 100 },
        "axis": { "title": "% 5mC" }
      }
    }
  }
}
```

With this track above the reads, the view matches the figure at the top of the
page.

For reads without an `HP` tag, `whatshap haplotag` writes one from a phased VCF.
If your variant calls are not phased yet, phase them from the same reads, adding
`--ignore-read-groups` if the BAM has no read group naming the VCF's sample:

```bash
whatshap phase --reference reference.fa -o phased.vcf.gz calls.vcf.gz reads.bam
tabix phased.vcf.gz
```

Then tag the reads:

```bash
# add --ignore-read-groups if the BAM has no read group naming the VCF's sample
whatshap haplotag --reference reference.fa -o haplotagged.bam phased.vcf.gz reads.bam
samtools index haplotagged.bam
```

## Smooth each haplotype around SNRPN

A single CpG's fraction rests on few reads, so per-site values scatter from 0 to
100 and hide a difference spread over many sites. A `window` step averages each
CpG with its neighbours. This track draws each haplotype's raw values under that
moving average:

```json addtrack loc=chr15:24,800,000-25,200,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "HG002_imprinted_5mC_smoothed",
  "name": "HG002 5mC by haplotype, moving average",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BedTabixAdapter",
        "name": "HP1",
        "color": "#d62728",
        "uri": "https://jbrowse.org/demos/methylation/HG002_chr15_imprinted_hp1.modkit.bed.gz"
      },
      {
        "type": "BedTabixAdapter",
        "name": "HP2",
        "color": "#1f77b4",
        "uri": "https://jbrowse.org/demos/methylation/HG002_chr15_imprinted_hp2.modkit.bed.gz"
      }
    ]
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "HG002_imprinted_5mC_smoothed-LinearMarkDisplay",
      "rows": "source",
      "legend": { "show": false },
      "fetchSizeLimit": 5000000,
      "encoding": {
        "y": {
          "scale": { "domainMin": 0, "domainMax": 100 },
          "axis": { "title": "% 5mC" }
        }
      },
      "marks": [
        {
          "mark": "point",
          "encoding": {
            "y": "score",
            "color": { "value": "#bbbbbb" },
            "size": 2
          }
        },
        {
          "mark": { "type": "line", "interpolate": "linear" },
          "transform": [
            {
              "type": "window",
              "groupby": ["source"],
              "frame": [-50, 50],
              "ops": [
                {
                  "op": "mean",
                  "field": "score",
                  "weight": "n_valid_cov",
                  "as": "meth"
                }
              ]
            }
          ],
          "encoding": {
            "y": "meth",
            "color": {
              "field": "source",
              "scale": {
                "domain": ["HP1", "HP2"],
                "range": ["#d62728", "#1f77b4"]
              }
            },
            "strokeWidth": 2
          }
        }
      ]
    }
  ]
}
```

The `line` mark plots `meth`, each CpG's mean over the 50 CpGs on either side.
The settings that shape it:

- **`weight: "n_valid_cov"`** weights each CpG by the read depth modkit counted
- **`groupby: ["source"]`** averages each haplotype separately
- **`rows: "source"`** gives each haplotype a labeled row, so `legend.show` is
  off
- **`fetchSizeLimit`**, raised, lets JBrowse read the whole slice when zoomed
  out

### Subtract one haplotype from the other

A second track plots HP1 minus HP2, so a region where the two copies differ
stands off the axis:

```json addtrack loc=chr15:24,800,000-25,200,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "HG002_imprinted_5mC_difference",
  "name": "HG002 5mC, HP1 minus HP2, moving average",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BedTabixAdapter",
        "name": "HP1",
        "uri": "https://jbrowse.org/demos/methylation/HG002_chr15_imprinted_hp1.modkit.bed.gz"
      },
      {
        "type": "BedTabixAdapter",
        "name": "HP2",
        "uri": "https://jbrowse.org/demos/methylation/HG002_chr15_imprinted_hp2.modkit.bed.gz"
      }
    ]
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "HG002_imprinted_5mC_difference-LinearMarkDisplay",
      "legend": { "show": false },
      "fetchSizeLimit": 5000000,
      "encoding": {
        "y": {
          "scale": { "domainMin": -100, "domainMax": 100 },
          "axis": { "title": "% 5mC difference" }
        }
      },
      "marks": [
        {
          "mark": "bar",
          "transform": [
            {
              "type": "formula",
              "expr": "jexl:feature.source == 'HP1' ? feature.score : -feature.score",
              "as": "signed"
            },
            {
              "type": "aggregate",
              "groupby": ["start", "end"],
              "ops": [
                { "op": "sum", "field": "signed", "as": "difference" },
                { "op": "distinct", "field": "source", "as": "haplotypes" }
              ]
            },
            { "type": "filter", "expr": "jexl:feature.haplotypes == 2" },
            {
              "type": "window",
              "frame": [-50, 50],
              "ops": [{ "op": "mean", "field": "difference", "as": "smoothed" }]
            }
          ],
          "encoding": {
            "y": "smoothed",
            "color": {
              "field": "smoothed",
              "scale": {
                "type": "threshold",
                "domain": [0],
                "range": ["#1f77b4", "#d62728"]
              }
            }
          }
        }
      ]
    }
  ]
}
```

Its steps, in order:

- **`formula`** negates HP2's values
- **`aggregate`** adds the two haplotypes at each CpG, which subtracts them
- **`filter`** keeps the CpGs both haplotypes have a value for. A CpG covered in
  one alone would read as a difference
- **`window`** averages each CpG with the 50 on either side

Turn off the reads and the other methylation tracks, which cover only part of
this window, then type `chr15:24,800,000-25,200,000` into the location box to
see the _SNRPN_ promoter and the stretch of _SNHG14_ downstream of it:

<Figure caption="HG002 5mC by haplotype, each CpG in grey under its moving average, with HP1 minus HP2 below: red where HP1 is more methylated, blue where HP2 is." src="/img/methylation/hg002_imprinted_smoothed.png" />

## Compare the methylation of two samples

`modkit dmr pair` ranks the regions that differ between two samples, such as a
tumor and normal tissue. It takes:

- one bedMethyl file per sample, unedited from `modkit pileup`. It rejects files
  cut to the 5mC rows, as this page's hosted slices are
- a BED of regions to test, such as CpG islands or promoters

For CpG islands on hg38, cut UCSC's table to its first four columns, since
modkit cannot parse the rest:

```bash
curl -s https://jbrowse.org/ucsc/hg38/cpgIslandExt.bed.gz | gzip -dc |
  grep -v '^#' | cut -f1-4 > regions.bed
```

Then score each region:

```bash
# -a and -b: each sample's bedMethyl, bgzipped with its .tbi beside it; repeat
#   either flag for replicates
# -r: regions to score; without it modkit scores every CpG on its own
# --base C: the base that carries the modification
modkit dmr pair -a normal.bedmethyl.gz -b tumor.bedmethyl.gz \
  -r regions.bed --ref reference.fa --base C -o dmr.bed
```

Each row of the output BED is a region, and column 5 is its score, higher where
the samples differ more. List the top regions:

```bash
sort -t$'\t' -k5,5gr dmr.bed | head
```

Add `dmr.bed` with **File → Open track...** above the two samples' bedMethyl
rows, loaded like the two haplotypes above. Then type a region from the top of
the list into the location box to see the values behind its score.

## See also

- [](/docs/user_guides/alignments_track#modifications-and-methylation)
- [](/docs/tutorials/bisulfite)
- [](/docs/tutorials/analyze_trio)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/tutorials/rnaseq)
- [](/docs/user_guides/quantitative_track)

## External links

- [modkit documentation](https://nanoporetech.github.io/modkit/)
- [Methylation (long-read) in R](https://github.com/GMOD/ggjbrowse/blob/main/docs/tutorials/methylation.md),
  the same analysis written for ggjbrowse
