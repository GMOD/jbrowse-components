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
the reads from one person show both states. We draw them for the reference
individual HG002, then separate the two copies.

<Figure caption="HG002 at the SNRPN CpG island. The reads of one parental copy (HP: 1) are methylated, red, and those of the other (HP: 2) are not, blue." src="/img/methylation/hg002_snrpn_combined.png" />

## Prerequisites

- a JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- for your own data, long reads in a BAM or CRAM with `MM`/`ML` modification
  tags. Dorado writes them when the basecalling command names a modified-base
  model, such as `sup,5mCG_5hmCG`
- [samtools](http://www.htslib.org/) and htslib (`bgzip`, `tabix`), for the
  commands on your own reads
- [modkit](https://github.com/nanoporetech/modkit/releases) 0.6 or later, Oxford
  Nanopore's single-binary tool for tallying per-read calls into per-CpG
  methylation fractions, for the aggregate and two-sample sections
- [WhatsHap](https://whatshap.readthedocs.io/), to haplotag reads of your own
  that have no `HP` tag

<!-- BEGIN GENERATED TUTORIAL_INSTALL whatshap -->

```bash
pip install whatshap
```

<!-- END GENERATED TUTORIAL_INSTALL whatshap -->

## The data

Region slices of HG002 reads and modkit output from the public
[ONT open data](https://labs.epi2me.io/dataindex/) on the `ont-open-data` S3
bucket.

You don't need these files to follow the page: the track configs below read
slices we host, cut from them. Reads of your own with `MM` and `ML` tags load by
swapping `uri`, as
[Color each read by its methylation calls](#color-each-read-by-its-methylation-calls)
shows.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                                                                                                                              | File                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The HP1 bedMethyl (per-CpG methylation fractions) from the `wf-human-variation` sup run on HG002, restricted to `m` (5mC) rows and cut to the SNRPN locus, and to chr15:22,000,000-27,000,000 for the smoothing section | [SAMPLE.wf_mods.1.bedmethyl.gz](https://ont-open-data.s3.amazonaws.com/giab_2025.01/analysis/wf-human-variation/sup/HG002/PAW70337/output/SAMPLE.wf_mods.1.bedmethyl.gz) |
| The HP2 bedMethyl from that same run                                                                                                                                                                                    | [SAMPLE.wf_mods.2.bedmethyl.gz](https://ont-open-data.s3.amazonaws.com/giab_2025.01/analysis/wf-human-variation/sup/HG002/PAW70337/output/SAMPLE.wf_mods.2.bedmethyl.gz) |
| The reads, from the HG002 sup basecalls, sliced to the same locus and haplotagged with `whatshap haplotag` against the phased SNP calls from that same `wf-human-variation` run                                         | [PAO83395.pass.cram](https://ont-open-data.s3.amazonaws.com/giab_2023.05/analysis/hg002/sup/PAO83395.pass.cram)                                                          |

</details>

## Load the GRCh38 assembly

The track's `assemblyNames` has to name the assembly the reads were aligned to,
GRCh38.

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

Every view below is at `chr15:24,948,000-24,962,000`, the _SNRPN_ imprinting
center, until the smoothing section widens it. Load the modBAM as an alignments
track. For your own reads, swap `uri` for a sorted modBAM or CRAM with the
`.bai` or `.crai` beside it, aligned to the same assembly:

```json addtrack loc=chr15:24,948,000-24,962,000
{
  "trackId": "HG002_snrpn_5mC_reads",
  "name": "HG002 ONT reads (5mC, haplotagged)",
  "uri": "https://jbrowse.org/demos/methylation/HG002_SNRPN_5mC_haplotagged.bam",
  "assemblyNames": ["hg38"]
}
```

**File → Open track...** also opens the file by URL and infers the `.bai`.

**Color by → Modifications** in the track menu colors each read by its 5mC
calls:

- On its own it colors red each position the `MM` tag lists as modified
- **Show unmethylated in blue** (IGV's "2-color" scheme) marks every CpG,
  including the implicit ones absent from the tag, and colors blue each one more
  likely unmodified than modified, so an unmethylated region is solid blue

The
[alignments track guide](/docs/user_guides/alignments_track#modifications-and-methylation)
covers both modes and the probability and cytosine-context filters.

<Video src="/media/methylation/open_modbam.mp4" caption="The modBAM opened by URL and colored from its track menu." />

## Tally the calls into a bedMethyl track with modkit

[modkit pileup](https://nanoporetech.github.io/modkit/) tallies the per-read
calls into a bedMethyl file with one row per CpG per modification type, each
holding the fraction of reads that were modified. The file is much smaller than
the reads.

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

Two `modkit pileup` options set the output:

- `--combine-mods` combines 5mC and 5hmC into a single fraction
  (bisulfite-equivalent). Pass `--modified-bases 5mC 5hmC` without it to keep
  separate rows per modification type (`m` for 5mC, `h` for 5hmC)
- `--phased` writes one file per haplotype from the reads' `HP` tags, and this
  dataset uses it

With `--phased` the output argument is a directory, which gets `hp1.bedmethyl`,
`hp2.bedmethyl` and `combined.bedmethyl`:

```bash
modkit pileup sample.bam hp_bedmethyl/ --ref reference.fa \
  --cpg --combine-strands --combine-mods --modified-bases C --phased
for f in hp_bedmethyl/*.bedmethyl; do
  bgzip "$f"
  tabix -p bed "$f.gz"
done
```

bedMethyl is a BED file with a numeric score column, so it loads as a
`MultiQuantitativeTrack` (see the
[multi-quantitative track config guide](/docs/config_guides/quantitative_track)).
JBrowse reads the modification type from the `name` column (`C` after
`--combine-mods`) and draws one subtrack per type, with a vertical bar per CpG
on a percent-methylation axis:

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

Pick **Group by → Tag...** in the track menu and enter `HP`. The pileup then
stacks into:

- one band per haplotype, one methylated over the island and the other
  unmethylated
- an `HP: none` band for the reads the haplotagging could not assign

The dialog also offers to color reads by the tag. Leave that box unchecked,
which keeps the methylation colors.

<Video src="/media/methylation/group_by_hp.mp4" caption="Group by → Tag... with HP, splitting the pileup by haplotype." />

The two per-haplotype bedMethyl files from `--phased` load as one track above
the reads, with a row per file. With the axis pinned at 0 to 100, both rows
share one scale, so an unmethylated row stays flat:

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

With both tracks open, the view matches the figure at the top of the page.

For reads without an `HP` tag, `whatshap haplotag` writes one from a phased VCF.
If your variant calls are not phased yet, `whatshap phase` phases them from the
same reads:

```bash
whatshap phase --reference reference.fa -o phased.vcf.gz calls.vcf.gz reads.bam
tabix -p vcf phased.vcf.gz
```

The [alignments track guide](/docs/user_guides/alignments_track#grouping-reads)
covers the Group-by dialog:

```bash
# add --ignore-read-groups if the BAM has no read group naming the VCF's sample
whatshap haplotag --reference reference.fa -o haplotagged.bam phased.vcf.gz reads.bam
samtools index haplotagged.bam
```

## Smooth each haplotype around SNRPN

A single CpG's fraction rests on the few reads covering it, so per-site values
scatter from 0 to 100 and a difference spread over many sites is hard to see. A
`window` step averages each CpG with a fixed number of neighbouring CpGs, so a
CpG island counts as many sites as it holds. We'll load both haplotypes around
_SNRPN_, each in a row with its raw values under a moving average:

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

The `line` mark plots `meth`, which the `window` step writes: each CpG's mean
over the 50 CpGs on either side, weighted by `n_valid_cov`, the read depth
modkit counted there.

Three more settings configure the track:

- **`groupby: ["source"]`** in the `window` step averages each haplotype over
  that haplotype's CpGs
- **`rows: "source"`** gives each haplotype a row whose label names it, so
  `legend.show` is off
- **`fetchSizeLimit`**, raised, lets JBrowse read the whole slice when zoomed
  out

Turn off the reads and the other methylation tracks, which cover only part of
this window, then type `chr15:24,800,000-25,200,000` into the location box to
see the _SNRPN_ promoter and the stretch of _SNHG14_ downstream of it:

<Figure caption="HG002 5mC by haplotype, each CpG in grey under its moving average. HP2 drops at the SNRPN promoter, then stays high for some 150 kb downstream, where HP1 is lower." src="/img/methylation/hg002_imprinted_smoothed.png" />

## Compare the methylation of two samples

Per-CpG files also answer the more common question, which regions differ between
two samples, such as a tumor and normal tissue. `modkit dmr pair` takes one
bedMethyl file per sample and a BED of regions to test, such as CpG islands or
promoters. Give it the files `modkit pileup` wrote, unedited: it rejects ones
cut to the 5mC rows, as the hosted slices on this page are.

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

The output is a BED with one row per region, and column 5 is its score, higher
where the two samples differ more. List the top regions:

```bash
sort -k5,5gr dmr.bed | head
```

Add `dmr.bed` with **File → Open track...** above the two samples' bedMethyl
rows, loaded like the two haplotypes above. Its boxes all draw alike, so type a
region from the top of the list into the location box to see the values behind
its score.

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
