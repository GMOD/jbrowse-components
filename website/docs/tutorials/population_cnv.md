---
title: CNV across a population (1000 Genomes)
description:
  Read k-mer depth copy number for every individual in the 1000 Genomes panel,
  and pack the whole panel into one Zarr store
guide_category: Tutorials
tutorial_category: Copy number
---

Most of the genome comes in two copies, but some stretches are duplicated in one
person and deleted in the next. A panel of thousands of genomes shows how common
each version is. We draw copy number for every individual in the 1000 Genomes
panel at once, one row per person, over the chemokine genes at _CCL3L1_.

<Figure caption="Every individual from one Zarr store, clustered. Red is a gain, blue a loss and white two copies, over CCL3L1 and CCL4L1." src="/img/cnv1000g/zarr_cohort.png" />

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
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,node,bedGraphToBigWig -->

## The data

The data are QuicK-mer2 copy-number estimates over the 30x 1000 Genomes panel,
from the Kidd lab at the University of Michigan
([Shen and Kidd 2020](https://doi.org/10.3390/genes11020141)).

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) fetches them to
rebuild those results, and [On your own files](#your-own-samples) takes a cohort
of your own.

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
copy of a duplicated sequence. Every individual's estimates are one bigWig,
following the `kidd_lab_cnv/<population>/<sample>.qm2.CN.1k.bw` pattern above.

We start with six PUR (Puerto Rican) individuals spanning the range of copy
number at _CCL3L1_, a chemokine gene with a variable number of copies. The track
draws step lines on one pinned axis, so each plateau lines up with a copy count:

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

<Figure caption="Six individuals' copy number on one shared axis, the CCL3L1 copy unit shaded (hg38 names its genes CCL3L3 and CCL4L2). Over the unit the plateaus step down from HG01177 at the top to none in HG00553 at the bottom." src="/img/cnv1000g/ccl3l1_ladder.png" />

## Scale up to the whole panel with one Zarr store {#a-zarr-store-for-the-whole-panel}

Step lines stop being readable past a handful of individuals, so the next track
draws each person as one row of color. Each bigWig needs several reads to find
and fetch a region's values, so a track that lists every individual's file gets
slower with each one. A [Zarr](https://zarr.dev/) v3 store holds the whole panel
as one array of samples by bins, in chunk files on static hosting, so a window
takes two metadata requests and a few chunks.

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

In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
`encoding.color` is a color scale and `encoding.y` the y scale, which these
settings turn into a copy-number heatmap:

- [`mark`](/docs/config/linearwiggledisplay/#slot-mark) `rect` gives each sample
  one strip of color.
- [`origin`](/docs/config/linearwiggledisplay/#slot-origin) `2` puts white at
  the diploid baseline, and [`encoding.color`](/docs/config/wigglecolor/)'s
  `scale.range` names the two colors it fades to: losses toward the first, gains
  toward the second.
- [`encoding.y.scale.domainMin`](/docs/config/yscale/#slot-domainmin) and
  [`encoding.y.scale.domainMax`](/docs/config/yscale/#slot-domainmax) pin the
  scale, so two copies are the same color in every window. Keep the bounds
  **symmetric around the origin**, because the ramp divides both sides by the
  longer one: 0 to 4 lets both extremes saturate, and gains past 4 clamp.

Turn off the six-individual track, open `chr17:35,975,000-36,675,000`, and run
**Clustering → Cluster rows by score...** from the track menu, then **Run
clustering**, which brings individuals with similar copy number together. That
is the figure at the top of the page.

<Tour name="population_cnv/cluster_by_copy_number" caption="Cluster the 2,504 rows yourself, with each menu pointed out in JBrowse." />

## Sort the panel by which deletion alleles each person carries {#a-deletion-with-two-alleles-on-chr3-sorted-by-clustering}

The Zarr store covers chr3:162.5-163.2 Mb, where one deletion has a long and a
short allele. Clustering the rows groups individuals by the alleles they carry.
The long-read assembly calls of the Human Genome Structural Variation Consortium
([Logsdon et al. 2025](https://doi.org/10.1038/s41586-025-09140-6)) place both
alleles. We:

- turn off the genes, and go to `chr3:162,730,000-162,930,000`
- run **Clustering → Cluster rows by score...** again from the copy-number
  track's menu

Then we add the HGSVC3 calls as a variant track:

```json addtrack loc=chr3:162,730,000-162,930,000
{
  "type": "VariantTrack",
  "trackId": "hgsvc3_sv_insdel",
  "name": "HGSVC3 structural variants, 5 kb and longer",
  "assemblyNames": ["hg38"],
  "uri": "https://jbrowse.org/demos/cnv1000g/hgsvc3/variants_GRCh38_sv_insdel_sym_HGSVC2024v1.0.vcf.gz"
}
```

The HGSVC3 track holds every insertion and deletion, so **Filter by → Edit
filters...** in its track menu takes a `filter` that drops the records under 5
kb:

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

<Figure caption="HGSVC3 calls, two individuals' reads and every individual's copy number over the two-allele deletion, clustered. HG00637 has almost no reads across the long allele; HG00554's depth halves over the short one, and the heatmap's wide and narrow blue blocks sort the panel by allele." src="/img/cnv1000g/two_allele_reads.png" />

## On your own files {#your-own-samples}

Run [QuicK-mer2](https://github.com/KiddLab/QuicK-mer2) over your aligned reads.
The lab's
[tutorial](https://github.com/KiddLab/QuicK-mer2/blob/master/tutorial.md) takes
one 30x 1000 Genomes CRAM through `count` and `est`, and the GRCh38 k-mer index
is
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

The converter reads BigWigs by URL and fails on a file path. For files on your
own disk, leave `npx http-server -p 8080` running in their folder, and list them
as `name` and `url` columns:

```bash
for bw in *.bw; do
  printf '%s\thttp://localhost:8080/%s\n' "${bw%%.*}" "$bw"
done >samples.tsv
```

An optional `group` column between the two labels and groups the rows. The
hosted store has the population there:

```text
HG01177	PUR	https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv/PUR/HG01177.qm2.CN.1k.bw
```

Then build the store, with your own windows and bin sizes:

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
hold _UGT2B17_ and _RHD_, which this page does not draw. The build sets three
features of a store:

- **`--levels`** sets the resolution pyramid, one samples-by-bins array per
  entry, with coarser ones averaged from the finest. The adapter reads the
  coarsest level whose bins are no wider than a screen pixel, so a
  whole-chromosome view takes the same couple of requests. List the input's bin
  size first, then steps of roughly 3x such as `10000,30000,100000`; a 10x gap
  leaves a view fetching 10x the bins it can draw.
- **`--region`** limits the build to the windows you pass. The converter holds
  the finest level in memory and derives the rest from it, so without `--region`
  this panel takes a few GB at 10 kb bins and tens of GB at the 1 kb of the
  BigWigs; start a whole-genome pyramid coarse. The converter prints the finest
  level's size and exits if the build needs more than half your RAM.
- **Summary levels** above the finest store the minimum and maximum of the bins
  they average alongside the mean.
  [`encoding.y.field`](/docs/config/yfieldchannel/#slot-field) picks which a
  view draws, so an amplification narrower than a bin is visible as `maxScore`
  and averaged away as `score`.

The output is a folder of files, which any static host with CORS enabled can
serve to a track. The plugin's
[store format](https://github.com/cmdcolin/jbrowse-plugin-zarr/blob/main/docs/store-format.md)
gives the layout for writing a store from something other than BigWigs.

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
