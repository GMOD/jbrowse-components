---
title: Methylation (bisulfite)
description:
  Align bisulfite or EM-seq reads into a BAM, color them by CpG, CHG and CHH
  methylation, and compare a gene with a silenced transposon
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

Bisulfite sequencing finds methylated cytosines with ordinary short reads: a
chemical turns every unmethylated C into T and leaves the methylated ones as C.
(Enzymatic kits, EM-seq, give reads of the same kind.) JBrowse compares each
read with the genome as it draws, so an aligned BAM is all it needs. Plants use
methylation to silence transposons, and we look at an _Arabidopsis_ gene and a
transposon next to each other, where the marks differ.

<Figure caption="An Arabidopsis gene (left) and an LTR transposon (right). The gene is methylated at CpG sites only, and the transposon in all three contexts, in the per-site rows and in the reads." src="/img/methylation/arabidopsis_wgbs_contexts.png" />

## Prerequisites

- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI, and `wget`
- [Trim Galore](https://www.bioinformatics.babraham.ac.uk/projects/trim_galore/)
  (with cutadapt)
- [bwameth](https://github.com/brentp/bwa-meth)
- [samtools](http://www.htslib.org/)
- `curl`, `unzip` and `python3`, which the build script uses
- `node`, for the [JBrowse CLI](/docs/cli)
- [MethylDackel](https://github.com/dpryan79/MethylDackel), for the
  [conversion-rate check](#check-the-bisulfite-conversion-rate) and the optional
  aggregate track
- UCSC's `bedGraphToBigWig`, for the optional aggregate track only

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,bedGraphToBigWig,datasets,trim-galore,bwameth,methyldackel -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs trim-galore
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib nodejs \
  ucsc-bedgraphtobigwig ncbi-datasets-cli trim-galore bwameth methyldackel
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/bedGraphToBigWig ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,bedGraphToBigWig,datasets,trim-galore,bwameth,methyldackel -->

## The data

TAIR10 (RefSeq `GCF_000001735.4`) and one wild-type Col-0 WGBS run from the
European Nucleotide Archive, `DRR029742` (paired-end 150 bp).

The page's commands build local files from these, and the tracks over those read
them from disk; every other track reads a hosted copy. The
[build script](#reproduce-it-end-to-end) fetches everything itself. To produce
the BAM, supply your own bisulfite FASTQ and reference.

| What it is                                                                            | File                                                                                                            |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| The TAIR10 reference the reads align to, fetched by accession with the `datasets` CLI | [GCF_000001735.4_TAIR10.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/735/GCF_000001735.4_TAIR10.1/) |
| The WGBS run's paired-end reads (3.3 GB)                                              | [DRR029742/](https://ftp.sra.ebi.ac.uk/vol1/fastq/DRR029/DRR029742/)                                            |

## Align the reads into a BAM

The [reproduce script](#reproduce-it-end-to-end) trims the reads of
[`DRR029742`](https://www.ebi.ac.uk/ena/browser/view/DRR029742) with Trim Galore
and aligns them with [bwameth](https://github.com/brentp/bwa-meth), which C→T
converts reads and reference in silico and runs `bwa mem`. The BAM holds the
original read sequences, so the C→T changes are still there for JBrowse to find;
Bismark BAMs of a directional library work the same way.

Fetch the reference:

<!-- from: scripts/build_arabidopsis_wgbs.sh -->

```bash
datasets download genome accession GCF_000001735.4 --include genome --filename tair10.zip
unzip -o tair10.zip -d tair10_ncbi
cp tair10_ncbi/ncbi_dataset/data/*/*.fna tair10.fa
```

Then trim and align. `R1.fastq.gz` and `R2.fastq.gz` are any pair of WGBS or
EM-seq FASTQs, such as the two files of `DRR029742`:

<!-- from: scripts/build_arabidopsis_wgbs.sh -->

```bash
trim_galore --paired R1.fastq.gz R2.fastq.gz
# index once per reference: bwameth aligns against a C->T copy of it
bwameth.py index tair10.fa
# the BAM keeps the original read sequences for JBrowse to compare
bwameth.py --reference tair10.fa -t 8 R1_val_1.fq.gz R2_val_2.fq.gz \
  | samtools sort -o arabidopsis_wgbs.bam -
samtools index arabidopsis_wgbs.bam
```

`bwameth.py index` writes the converted reference beside the original, so that
directory has to be writable.

### Check the bisulfite conversion rate

An unconverted cytosine is indistinguishable from a methylated one, so measure
the library's conversion rate first. The chloroplast is unmethylated, which
makes it the control:

<!-- from: scripts/build_arabidopsis_wgbs.sh -->

```bash
MethylDackel extract --CHH -r NC_000932.1 -o conversion \
  tair10.fa arabidopsis_wgbs.bam
# columns 5 and 6 count the methylated and unmethylated calls at each cytosine
awk 'NR > 1 { m += $5; u += $6 }
  END { printf "%.2f%% converted\n", 100 * u / (m + u) }' conversion_CHH.bedGraph
```

Column 4 of `conversion_CHH.bedGraph` is the methylated percentage at each
cytosine, which on an unmethylated sequence is the fraction the conversion
missed. For an organism with no plastid, use the library's spike-in, usually
unmethylated lambda or pUC19, added to the reference as an extra contig.

## Load the TAIR10 assembly and the WGBS BAM

TAIR10 is a genome hub on [genomes.jbrowse.org](https://genomes.jbrowse.org),
whose `config.json` holds the 2bit sequence, an alias table and the NCBI RefSeq
genes. The view loads its assembly and gene track from there, and the BAM and
the optional bigWigs go in beside them:

```bash
# a GenArk hub's path is its accession cut into threes
curl -fO https://jbrowse.org/hubs/genark/GCF/000/001/735/GCF_000001735.4/config.json
```

The [reproduce script](#reproduce-it-end-to-end) keeps the hub's assembly entry
as written, adding `tair10` as an alias so a session can still name it that way.

The hub has the same TAIR10.1 sequence the reads were aligned to, which JBrowse
uses to tell each cytosine's context. Its alias table maps `NC_003070.9`, `1`,
`Chr1` and `chr1` to one chromosome, so the BAM keeps the RefSeq names bwameth
wrote.

The BAM goes in beside the hub assembly:

<!-- from: scripts/build_arabidopsis_wgbs.sh -->

```bash
jbrowse add-track arabidopsis_wgbs.bam --assemblyNames GCF_000001735.4 \
  --name "Arabidopsis WGBS (bwameth)" --load copy
```

A track added this way opens uncolored. This config, in place of the command,
opens the track on its methylated cytosines in every context:

```json addtrack
{
  "trackId": "arabidopsis_wgbs",
  "name": "Arabidopsis WGBS (bwameth)",
  "uri": "arabidopsis_wgbs.bam",
  "assemblyNames": ["GCF_000001735.4"],
  "displayDefaults": {
    "pileup": {
      "bases": {
        "show": true,
        "encoding": { "color": "bisulfite" },
        "filter": [{ "field": "context" }]
      }
    }
  }
}
```

The [`filter`](/docs/config/pileupbases/#slot-filter) picks which cytosines are
colored. A plant methylates C in three contexts, CpG, CHG and CHH, where H is A,
C or T:

- `{ "field": "context" }` paints all three: `CG`, `CHG` and `CHH`.
- `"oneOf": ["CG"]` keeps CpG only, and `["CHG", "CHH"]` keeps non-CpG.

## Summarize methylation per context with MethylDackel

Beside the reads, a per-position fraction summarizes all the reads at each site,
and a bigWig of it is drawn at any zoom. The track is optional, and the
reproduce script leaves it out.
[MethylDackel](https://github.com/dpryan79/MethylDackel) calls that fraction in
all three plant contexts, one bedGraph each, which becomes a bigWig once the
header line is dropped and the percentage column kept:

```bash
# CpG is emitted always; --CHG --CHH add the two plant contexts.
# -o fixes the output prefix, which the loop below reads back.
MethylDackel extract --CHG --CHH -o arabidopsis_wgbs \
  tair10.fa arabidopsis_wgbs.bam
samtools faidx tair10.fa
cut -f1,2 tair10.fa.fai > tair10.chrom.sizes  # two columns, not the .fai itself
for ctx in CpG CHG CHH; do
  # tail drops MethylDackel's track line; cut keeps the percentage column
  tail -n +2 arabidopsis_wgbs_${ctx}.bedGraph | cut -f1-4 |
    sort -k1,1 -k2,2n > ${ctx}.bg
  bedGraphToBigWig ${ctx}.bg tair10.chrom.sizes arabidopsis_wgbs_${ctx}.bw
done
```

A `MultiQuantitativeTrack` with a subadapter per context draws the three bigWigs
as labeled rows, the Aggregate methylation track in the figure at the top of the
page.

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "arabidopsis_wgbs_methyldackel",
  "name": "Aggregate methylation (MethylDackel)",
  "assemblyNames": ["GCF_000001735.4"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "CpG",
        "color": "#d62728",
        "uri": "arabidopsis_wgbs_CpG.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "CHG",
        "color": "#ff7f0e",
        "uri": "arabidopsis_wgbs_CHG.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "CHH",
        "color": "#1f77b4",
        "uri": "arabidopsis_wgbs_CHH.bw"
      }
    ]
  },
  "displayDefaults": {
    "mark": "bar",
    "encoding": {
      "y": {
        "scale": { "domainMin": 0, "domainMax": 100 },
        "axis": { "title": "% methylated" }
      }
    }
  }
}
```

## Compare a gene with a transposon by context

**Color by → Bisulfite / EM-seq** in the alignments track menu sets
`pileup.bases` to the `bisulfite` field, which paints each read's methylated
cytosines red. Two more rows refine it:

- **Color by → Cytosine context** picks **CpG**, **CHG**, **CHH**, **Non-CpG
  (CHG + CHH)** or **All cytosines**
- **Color by → Show unmethylated in blue** also paints converted sites blue.
  Without it an unmethylated cytosine draws nothing, like a position with no
  cytosine, so a read with no red cannot be told from a read with no cytosine in
  that context. The page's figure and clip leave it off

Plants methylate genes and transposons in different contexts:

| Pattern                         | CpG | CHG | CHH |
| ------------------------------- | --- | --- | --- |
| Gene body methylation (gbM)     | yes | no  | no  |
| Transposon and repeat silencing | yes | yes | yes |

Open `config.json` in JBrowse Desktop with **File → Session → Open config.json
or .jbrowse file...**, or serve the folder and
[point a JBrowse Web at its config](/docs/config_guides/deploying#serve-a-config-apart-from-the-app).

Type `chr1:4,398,000-4,412,000` into the location box for a window containing
one of each: the gene _AT1G12930_ on the left, and a transposon on the right.

To identify the element on the right, turn on the hub's **RepeatMasker** track.
It labels the element `META1_LTR#LTR/Copia`, an LTR retrotransposon.

**Filter by...** in the RepeatMasker track menu takes a `filter`. Enter
`jexl:feature.end-feature.start>1000` to keep repeats longer than 1 kb. The
short simple repeats in the window drop out and the LTR element stays.

With **All cytosines** picked as the cytosine context, one pileup draws every
context, and the per-context rows above it show which. That is the figure at the
top of the page: the gene is methylated in the CpG row only, and the silenced
transposon in all three.

<Video src="/media/epigenomics/bisulfite_contexts.mp4" caption="One WGBS pileup recolored CpG, then CHG, then CHH from the track menu." />

## Reproduce it end to end

The whole pipeline is wrapped in one script,
[`build_arabidopsis_wgbs.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_arabidopsis_wgbs.sh).
It:

- downloads the TAIR10 reference and the DRR029742 WGBS run, then trims and
  aligns them with bwameth
- downloads JBrowse and writes a `config.json` with the hub's TAIR10 assembly
  and its RefSeq gene and RepeatMasker tracks and the pileup pre-colored
  Bisulfite / CpG, opening on the window above
- with MethylDackel on `PATH`, prints the conversion rate and the per-context
  fractions

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_arabidopsis_wgbs.sh
bash build_arabidopsis_wgbs.sh          # builds ./arabidopsis_wgbs_build/jbrowse2
npx --yes serve arabidopsis_wgbs_build/jbrowse2 # then open the printed URL
```

On Debian/Ubuntu, `apt install wget curl unzip python3 samtools` covers several
[prerequisites](#prerequisites); the rest install from the pages linked there.
The alignment step downloads a full WGBS run, so allow time and disk.

## See also

- [](/docs/tutorials/methylation)
- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/alignments_track)

## External links

- [Methylation (bisulfite) in R](https://github.com/GMOD/ggjbrowse/blob/main/docs/tutorials/bisulfite.md),
  the same analysis written for ggjbrowse
