---
title: CNV across a population (1000 Genomes)
sidebar_label: Copy number (population, 1000 Genomes)
description:
  Read k-mer depth copy number for every individual in the 1000 Genomes panel,
  and pack the whole panel into one Zarr store
guide_category: Tutorials
tutorial_category: Copy number
search_tags: cnv
---

Most of the genome comes in two copies, but some stretches are duplicated in one
person and deleted in the next. We draw copy number for all 2,504 individuals in
the 1000 Genomes panel at once, one row per person, over the chemokine genes at
_CCL3L1_.

<Figure caption="Copy number over CCL3L1 and CCL4L1, one row per individual, clustered. Red is a gain, blue a loss and white two copies." src="/img/cnv1000g/zarr_cohort.png" />

## Prerequisites

- a JBrowse instance to paste a track into (see the
  [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- the zarr plugin, for [the Zarr store](#a-zarr-store-for-the-whole-panel). In
  your own JBrowse, load it from the plugin store
- `node` 24 or newer, to
  [build a Zarr store](#building-a-zarr-store-from-per-sample-bigwigs)
- QuicK-mer2 and a 30x alignment, to add
  [samples of your own](#your-own-samples)
- `samtools` and `bedGraphToBigWig`, to turn QuicK-mer2's output into a bigWig

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,node,bedGraphToBigWig -->

```bash
# Debian/Ubuntu
sudo apt install samtools nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools nodejs \
  ucsc-bedgraphtobigwig
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://genome-browser.s3.amazonaws.com/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,node,bedGraphToBigWig -->

## The data

The data are QuicK-mer2 copy-number estimates over the 30x 1000 Genomes panel,
from the Kidd lab at the University of Michigan
([Shen and Kidd 2020](https://doi.org/10.3390/genes11020141)).

You don't need these files to follow the page, since the tracks below read
hosted copies. To use a cohort of your own, see
[On your own files](#your-own-samples).

| What it is                                     | File                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The sample list, from the lab's UCSC track hub | [kmer-1kg.trackDb.txt](https://raw.githubusercontent.com/KiddLab/kmer_1KG/master/kmer-1kg.trackDb.txt) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                                                                                                           | File                                                                                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The per-sample bigWigs, one individual's copy number in 1 kb bins, re-hosted unmodified. Each file sits under its population, so HG00551 and HG00553 are under PUR/ (Puerto Rican)                   | [HG00551.qm2.CN.1k.bw](https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00551.qm2.CN.1k.bw)<br>[HG00553.qm2.CN.1k.bw](https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00553.qm2.CN.1k.bw) |
| The same values packed into one Zarr store for the [whole panel](#a-zarr-store-for-the-whole-panel). The store is a directory of chunks that 404s at its root, and an adapter takes the URL as `uri` | [qm2_cn_1kb.zarr](https://jbrowse.org/demos/1000g/qm2_cn_1kb.zarr)                                                                                                                                               |
| HG00637's and HG00554's 30x reads around the chr3 deletion, cut from the 1000 Genomes CRAMs                                                                                                          | [HG00637.cnv_windows.cram](https://jbrowse.org/demos/cnv1000g/HG00637.cnv_windows.cram)<br>[HG00554.cnv_windows.cram](https://jbrowse.org/demos/cnv1000g/HG00554.cnv_windows.cram)                               |

</details>

## Load the hg38 assembly

The copy-number bins are on GRCh38, so the tracks attach to hg38:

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

The figures also show RefSeq genes. The six-individual figure uses NCBI's GFF:

```json addtrack
{
  "trackId": "ncbi_refseq_109_hg38_latest",
  "name": "NCBI RefSeq (GFF3Tabix)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/ncbi_refseq/GRCh38_latest_genomic.sort.gff.gz",
  "assemblyNames": ["hg38"]
}
```

The whole-panel figure uses UCSC's copy:

```json addtrack
{
  "trackId": "ncbi_refseq_hg38",
  "name": "NCBI RefSeq genes",
  "type": "FeatureTrack",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz",
    "csi": true
  }
}
```

## Count copies at CCL3L1 in a few individuals

[QuicK-mer2](https://github.com/KiddLab/QuicK-mer2) counts k-mers that occur
exactly once in the reference, so each estimate belongs to one _paralog_, one
copy of a duplicated sequence. Each individual's estimates are one bigWig.

We start with six PUR (Puerto Rican) individuals spanning the range of copy
number at _CCL3L1_. The track draws step lines on one pinned axis, so each
plateau lines up with a copy count:

```json addtrack loc=chr17:36,080,000-36,270,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "pur_cnv_ladder",
  "name": "PUR copy number, six individuals",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "HG01177",
        "uri": "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01177.qm2.CN.1k.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "HG01083",
        "uri": "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01083.qm2.CN.1k.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "HG01070",
        "uri": "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01070.qm2.CN.1k.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "HG01395",
        "uri": "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01395.qm2.CN.1k.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "HG00731",
        "uri": "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00731.qm2.CN.1k.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "HG00553",
        "uri": "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00553.qm2.CN.1k.bw"
      }
    ]
  },
  "displayDefaults": {
    "mark": "line",
    "encoding": {
      "y": {
        "scale": { "domainMin": 0, "domainMax": 12 },
        "axis": { "title": "Copy number", "grid": true }
      }
    }
  }
}
```

<Figure caption="Six individuals' copy number on one axis scale, from HG01177 with the most copies to HG00553 with none. The CCL3L1 copy unit is shaded; hg38 names its genes CCL3L3 and CCL4L2." src="/img/cnv1000g/ccl3l1_ladder.png" />

## Scale up to the whole panel with one Zarr store {#a-zarr-store-for-the-whole-panel}

Step lines stop being readable past a handful of individuals, so the next track
draws each person as one row of color.

A track over one bigWig per person also gets slower with each file. A
[Zarr](https://zarr.dev/) v3 store holds the whole panel as one array of samples
by bins, so a window takes two metadata requests and a few chunks.

[`jbrowse-plugin-zarr`](https://github.com/cmdcolin/jbrowse-plugin-zarr) adds a
`MultiWiggleZarrAdapter` that reads such a store with the same display settings
as the BigWig track. Install `Zarr` from the
[plugin store](/docs/user_guides/plugin_store), or name it in `config.json`:

```json
{
  "plugins": [{ "storePlugin": "Zarr" }]
}
```

With the plugin loaded, the adapter's `uri` names the store:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "cnv_1000g_zarr",
  "name": "1000 Genomes copy number",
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

These settings make the heatmap:

- [`mark`](/docs/config/linearwiggledisplay/#slot-mark) `rect` gives each sample
  one strip of color.
- [`origin`](/docs/config/linearwiggledisplay/#slot-origin) `2` puts white at
  two copies.
- [`encoding.color`](/docs/config/wigglecolor/)'s `scale.range` names the loss
  color, then the gain color.
- [`encoding.y.scale.domainMin`](/docs/config/yscale/#slot-domainmin) and
  [`encoding.y.scale.domainMax`](/docs/config/yscale/#slot-domainmax) pin the
  scale, so a color means the same copy number in every window. Gains past 4
  clamp.

Keep the bounds **symmetric around the origin**. The ramp divides both sides by
the longer one, so an uneven range leaves the shorter side pale.

To make the figure at the top of the page:

1. Turn off the six-individual track.
2. Open `chr17:35,975,000-36,675,000`.
3. Run **Clustering → Cluster rows by score...** from the track menu, then **Run
   clustering**. Individuals with similar copy number move together.

<Tour name="population_cnv/cluster_by_copy_number" caption="Cluster the 2,504 rows yourself, with each menu pointed out in JBrowse." />

## Sort the panel by which deletion alleles each person carries {#a-deletion-with-two-alleles-on-chr3-sorted-by-clustering}

The Zarr store also covers chr3:162.5-163.2 Mb, where one deletion has a long
and a short allele. Clustering the rows groups individuals by the alleles they
carry:

1. Turn off the genes, and go to `chr3:162,730,000-162,930,000`.
2. Run **Clustering → Cluster rows by score...** again from the copy-number
   track's menu.

Next, add the long-read assembly calls of the Human Genome Structural Variation
Consortium ([Logsdon et al. 2025](https://doi.org/10.1038/s41586-025-09140-6)),
which place both alleles:

```json addtrack loc=chr3:162,730,000-162,930,000
{
  "type": "VariantTrack",
  "trackId": "hgsvc3_sv_insdel",
  "name": "HGSVC3 insertions and deletions",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/cnv1000g/hgsvc3/variants_GRCh38_sv_insdel_sym_HGSVC2024v1.0.vcf.gz"
}
```

The track holds every insertion and deletion. To drop those under 5 kb, open
**Filter by → Edit filters...** in its track menu and enter:

```jexl
jexl:alleleLength(feature)>=5000
```

Then click the × on the **Genotypes** chip at the left of the track, which
leaves the calls alone.

The reads show the same deletions. HG00637 has the long allele on both copies of
chr3:

```json addtrack loc=chr3:162,730,000-162,930,000
{
  "type": "AlignmentsTrack",
  "trackId": "hg00637_cram",
  "name": "HG00637 high coverage",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/cnv1000g/HG00637.cnv_windows.cram"
}
```

Add HG00554, who has the short allele on one copy, the same way from
`https://jbrowse.org/demos/cnv1000g/HG00554.cnv_windows.cram`, as **HG00554 high
coverage**:

<Figure caption="HGSVC3 calls, two individuals' reads and every individual's copy number, clustered. HG00637 has no reads across the long allele, and HG00554's depth halves over the short one. Wide blue blocks are the long allele, narrow ones the short." src="/img/cnv1000g/two_allele_reads.png" />

## On your own files {#your-own-samples}

Run [QuicK-mer2](https://github.com/KiddLab/QuicK-mer2) over your aligned reads.
The lab's
[tutorial](https://github.com/KiddLab/QuicK-mer2/blob/master/tutorial.md) takes
one 30x CRAM through `count` and `est`. Its GRCh38 k-mer index is
[prebuilt](https://kiddlabshare.med.umich.edu/QuicK-mer/QuicK-mer2-refs/GRCh38/),
a 28 GB download that `count` loads into about 50 GB of memory.

`est` writes copy number in 1 kb windows, and its four columns are bedGraph once
the decoy and EBV contigs are dropped:

```bash
# bedGraphToBigWig needs byte order, chr10 before chr2
grep -v decoy sample.qm2.CN.1k.bed | grep -v chrEBV |
  LC_ALL=C sort -k1,1 -k2,2n >sample.bedgraph
# GRCh38_BSM.fa: the reference FASTA that the k-mer index was built on
samtools faidx GRCh38_BSM.fa
cut -f1,2 GRCh38_BSM.fa.fai >GRCh38_BSM.chrom.sizes
bedGraphToBigWig sample.bedgraph GRCh38_BSM.chrom.sizes sample.qm2.CN.1k.bw
```

For up to about a hundred samples, list the bigWigs in one track.
[`bigWigs`](/docs/config/multiwiggleadapter/#slot-bigwigs) takes a plain list of
URLs and names each row from its file:

```json addtrack loc=chr17:36,080,000-36,270,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "pur_copynumber_1000g",
  "name": "PUR copy number (1000 Genomes)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "bigWigs": [
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00551.qm2.CN.1k.bw",
      "https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG00553.qm2.CN.1k.bw"
    ]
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

A copy ratio from another caller works the same way: put `origin` at the value
that means no change, and keep the scale symmetric around it. For a larger
panel, build a store.

### Build a Zarr store from your BigWigs {#building-a-zarr-store-from-per-sample-bigwigs}

[`build_signal_zarr.ts`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_signal_zarr.ts)
turns a list of BigWigs into one store, and imports two npm packages:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_signal_zarr.ts
npm install @gmod/bbi generic-filehandle2
```

List your BigWigs with a name and a path, or a URL, in two columns:

```bash
for bw in *.bw; do
  printf '%s\t%s\n' "${bw%%.*}" "$bw"
done >samples.tsv
```

Each name is the file name up to its first dot. Edit `samples.tsv` if two files
get the same name.

An optional group column goes between the name and the file, and groups the
rows. The hosted store has the population there:

```text
HG01177	PUR	https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01177.qm2.CN.1k.bw
```

Then build the store, with your own bin sizes and windows, one window per
chromosome:

<!-- from: scripts/build_1000g_cnv_zarr.sh -->

```bash
node build_signal_zarr.ts \
  --samples samples.tsv \
  --out qm2_cn_1kb.zarr \
  --region chr17:35000000-37500000 \
  --region chr4:68000000-69000000 \
  --region chr1:25150000-25450000 \
  --region chr3:162500000-163200000 \
  --levels 1000,10000
```

The hosted store was built this way from every sample. Its chr4 and chr1 windows
hold _UGT2B17_ and _RHD_, which this page does not draw.

**`--levels`** lists the bin sizes, finest first:

- Start at the input's bin size. Coarser levels are averaged from the finest.
- The adapter reads the coarsest level whose bins are no wider than a screen
  pixel, so a zoomed-out view stays a few requests.
- Step by about 3x, such as `10000,30000,100000`. A 10x gap can fetch 10x the
  bins a view can draw.

**`--region`** limits the build to the windows you pass:

- Spell the chromosome as your BigWigs do. The converter writes an empty window
  for a name they lack.
- The finest level is held in memory. Without `--region` this panel takes a few
  GB at 10 kb bins and tens of GB at 1 kb, so start a whole-genome build coarse.
- The converter prints the finest level's size, and exits if the build needs
  more than half your RAM.

Levels above the finest also store each bin's minimum and maximum. Set
[`encoding.y.field`](/docs/config/yfieldchannel/#slot-field) to `maxScore` to
see an amplification narrower than a bin, which the mean in `score` averages
away.

The output is a folder of files, which any static host with CORS enabled can
serve to a track. To write a store from something other than BigWigs, follow the
[store format](https://github.com/cmdcolin/jbrowse-plugin-zarr/blob/main/docs/store-format.md).

## Reproduce it end to end

[`build_1000g_cnv_zarr.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_1000g_cnv_zarr.sh)
builds the store above. The script:

- Derives the full sample list, `samples.tsv`, from the Kidd lab `trackDb`.
- Fetches the converter and its two npm packages.
- Runs the converter over the tutorial's windows, or over every main contig with
  `--whole-genome`.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_1000g_cnv_zarr.sh
bash build_1000g_cnv_zarr.sh                # the tutorial's windows, 1kb base, into ./1000g_cnv_build
bash build_1000g_cnv_zarr.sh --whole-genome # every main contig, 10kb base and five levels
```

## See also

- [](/docs/user_guides/quantitative_track)
- [](/docs/tutorials/tcga_cohort_cnv)
- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/tutorials/sv_multisamples)
- [](/docs/user_guides/clustering)
- [](/docs/tutorials/soybean_rhg1)

## External links

- [KiddLab/kmer_1KG](https://github.com/KiddLab/kmer_1KG), the Kidd lab track
  hub these files come from, and
  [KiddLab/QuicK-mer2](https://github.com/KiddLab/QuicK-mer2), the caller that
  produced them
- [The QuicK-mer2 tutorial](https://github.com/KiddLab/QuicK-mer2/blob/master/tutorial.md),
  one sample from CRAM to copy number, with the lab's own output to check
  against
- [Zarr v3 specification](https://zarr-specs.readthedocs.io/en/latest/v3/core/index.html)

## Citations

- Shen & Kidd (2020).
  [Rapid, Paralog-Sensitive CNV Analysis of 2457 Human Genomes Using QuicK-mer2](https://doi.org/10.3390/genes11020141)
- Logsdon et al. (2025).
  [Complex genetic variation in nearly complete human genomes](https://doi.org/10.1038/s41586-025-09140-6)
