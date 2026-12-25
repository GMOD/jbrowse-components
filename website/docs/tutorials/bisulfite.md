---
title: Methylation (bisulfite)
description:
  Align bisulfite or EM-seq reads into a BAM, color them by CpG, CHG and CHH
  methylation, and compare a gene with a silenced transposon
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

Bisulfite sequencing turns every unmethylated C into T and leaves methylated
ones as C. Enzymatic kits (EM-seq) give reads of the same kind. JBrowse compares
each aligned read with the genome to find the methylated sites.

Plants use methylation to silence transposons. In _Arabidopsis_, we compare a
gene with the transposon beside it.

<Figure caption="An Arabidopsis gene (left) and an LTR transposon (right), with methylation per site in three rows and red in the reads. The gene is methylated at CpG only, and the transposon in all three contexts." src="/img/methylation/arabidopsis_wgbs_contexts.png" />

## Prerequisites

- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI, `unzip` and `curl`
- [Trim Galore](https://www.bioinformatics.babraham.ac.uk/projects/trim_galore/)
  (with cutadapt), [bwameth](https://github.com/brentp/bwa-meth) and
  [samtools](http://www.htslib.org/)
- `node`, for the [JBrowse CLI](/docs/cli)
- [MethylDackel](https://github.com/dpryan79/MethylDackel), for the
  [conversion-rate check](#check-the-bisulfite-conversion-rate) and the optional
  aggregate track
- UCSC's `bedGraphToBigWig`, for the aggregate track only
- `wget` and `python3`, for the build script

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,bedGraphToBigWig,datasets,trim-galore,bwameth,methyldackel -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs trim-galore
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib nodejs \
  ucsc-bedgraphtobigwig ncbi-datasets-cli trim-galore bwameth methyldackel
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig \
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

The [build script](#reproduce-it-end-to-end) fetches both. To follow the steps
on your own data, supply a reference and bisulfite FASTQs.

| What it is                                                                            | File                                                                                                            |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| The TAIR10 reference the reads align to, fetched by accession with the `datasets` CLI | [GCF_000001735.4_TAIR10.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/735/GCF_000001735.4_TAIR10.1/) |
| The WGBS run's paired-end reads (3.3 GB)                                              | [DRR029742/](https://ftp.sra.ebi.ac.uk/vol1/fastq/DRR029/DRR029742/)                                            |

## Align the reads into a BAM

[bwameth](https://github.com/brentp/bwa-meth) aligns C→T converted reads to a
C→T converted reference, but writes the original read sequences to the BAM.
JBrowse needs those to find the C→T changes. Bismark BAMs of a directional
library work the same way.

Fetch the reference:

<!-- from: scripts/build_arabidopsis_wgbs.sh -->

```bash
datasets download genome accession GCF_000001735.4 --include genome --filename tair10.zip
unzip -o tair10.zip -d tair10_ncbi
cp tair10_ncbi/ncbi_dataset/data/*/*.fna tair10.fa
```

Trim and align `R1.fastq.gz` and `R2.fastq.gz`, a pair of WGBS or EM-seq FASTQs
such as the two files of
[`DRR029742`](https://www.ebi.ac.uk/ena/browser/view/DRR029742):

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

An unconverted cytosine looks the same as a methylated one, so measure the
library's conversion rate first. The chloroplast is unmethylated, so it is the
control:

<!-- from: scripts/build_arabidopsis_wgbs.sh -->

```bash
MethylDackel extract --CHH -r NC_000932.1 -o conversion \
  tair10.fa arabidopsis_wgbs.bam
# columns 5 and 6 count the methylated and unmethylated calls at each cytosine
awk 'NR > 1 { m += $5; u += $6 }
  END { printf "%.2f%% converted\n", 100 * u / (m + u) }' conversion_CHH.bedGraph
```

For an organism with no plastid, use the library's spike-in, usually
unmethylated lambda or pUC19, added to the reference as an extra contig.

## Load the TAIR10 assembly and the WGBS BAM

The TAIR10 hub on [genomes.jbrowse.org](https://genomes.jbrowse.org) has a
`config.json` with the sequence, NCBI RefSeq genes and RepeatMasker track:

```bash
# a GenArk hub's path is its accession cut into threes
curl -fO https://jbrowse.org/hubs/genark/GCF/000/001/735/GCF_000001735.4/config.json
```

Its sequence is the one the reads were aligned to, which JBrowse needs to tell
each cytosine's context. Its alias table maps `NC_003070.9`, `1`, `Chr1` and
`chr1` to one chromosome, so the BAM can keep its RefSeq names. Searching by
gene name and a few of the hub's other tracks do not work from this copy,
because their files sit beside the original.

Add the BAM to that config:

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
colored. The contexts are CpG, CHG and CHH, where H is A, C or T:

- `{ "field": "context" }` paints all three: `CG`, `CHG` and `CHH`.
- `"oneOf": ["CG"]` keeps CpG only, and `["CHG", "CHH"]` keeps non-CpG.

## Summarize methylation per context with MethylDackel

This optional track shows the percentage of reads methylated at each site, at
any zoom. The build script leaves it out.
[MethylDackel](https://github.com/dpryan79/MethylDackel) writes one bedGraph per
context, and each becomes a bigWig:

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

A `MultiQuantitativeTrack` draws the three bigWigs as labeled rows:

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

**Color by → Bisulfite / EM-seq** in the alignments track menu paints each
read's methylated cytosines red. Two more rows refine it:

- **Color by → Cytosine context** picks **CpG**, **CHG**, **CHH**, **Non-CpG
  (CHG + CHH)** or **All cytosines**.
- **Color by → Show unmethylated in blue** also paints converted sites. Without
  it, an unmethylated cytosine looks like a position with no cytosine. The
  figure and clip leave it off.

Plants methylate genes and transposons in different contexts:

| Pattern                         | CpG | CHG | CHH |
| ------------------------------- | --- | --- | --- |
| Gene body methylation (gbM)     | yes | no  | no  |
| Transposon and repeat silencing | yes | yes | yes |

Open `config.json` in JBrowse Desktop with **File → Session → Open config.json
or .jbrowse file...**, or serve the folder and
[point a JBrowse Web at its config](/docs/config_guides/deploying#serve-a-config-apart-from-the-app).

Type `chr1:4,398,000-4,412,000` into the location box. In the track selector,
turn on:

- **NCBI RefSeq - RefSeq All**, where the gene _AT1G12930_ is on the left
- **RepeatMasker**, which labels the element on the right `META1_LTR#LTR/Copia`,
  an LTR retrotransposon
- **Arabidopsis WGBS (bwameth)**, the reads
- **Aggregate methylation (MethylDackel)**, if you made it

To hide the short simple repeats, choose **Filter by → Edit filters...** in the
RepeatMasker track menu and enter `feature.end-feature.start>1000`, which keeps
repeats longer than 1 kb.

Pick **All cytosines** as the cytosine context to get the figure at the top of
the page. In the aggregate track's rows, the gene is methylated at CpG only, and
the silenced transposon in all three contexts.

<Video src="/media/epigenomics/bisulfite_contexts.mp4" caption="One WGBS pileup recolored CpG, then CHG, then CHH from the track menu." />

## Reproduce it end to end

[`build_arabidopsis_wgbs.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_arabidopsis_wgbs.sh)
downloads a full WGBS run and can take hours. It:

- downloads the reference and reads, then trims and aligns them
- downloads JBrowse and writes a `config.json` with the hub's assembly, genes
  and RepeatMasker track, and the reads colored at CpG
- prints the conversion rate and the methylation of the gene and transposon in
  each context, if MethylDackel is installed

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_arabidopsis_wgbs.sh
bash build_arabidopsis_wgbs.sh          # builds ./arabidopsis_wgbs_build/jbrowse2
npx --yes serve arabidopsis_wgbs_build/jbrowse2 # then open the printed URL
```

## See also

- [](/docs/tutorials/methylation)
- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/alignments_track)

## External links

- [Methylation (bisulfite) in R](https://github.com/GMOD/ggjbrowse/blob/main/docs/tutorials/bisulfite.md),
  the same analysis written for ggjbrowse
