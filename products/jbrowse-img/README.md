# @jbrowse/img

Draws a JBrowse view to SVG, PNG or PDF from the command line. It needs no
browser and no JBrowse installation.

## Setup

```bash
npm install -g @jbrowse/img@next
```

- That puts the `jb2export` command on your PATH.
- It runs on Node.js 22.15 or later (23.5 or later on the 23 line).
- PNG and PDF output also needs `rsvg-convert`: `sudo apt install librsvg2-bin`,
  or `brew install librsvg`.

## Quickstart

One gene in a [hosted genome](#hosted-assemblies-genomesjbrowseorg), with
nothing to download first:

<!-- jb2export: gene_name_search -->

```bash
jb2export --genome hg19 --track ncbiRefSeqCurated --loc BRCA1 --width 1200 \
  --out gene_name_search.png
```

![The BRCA1 gene, reached by typing its name](https://jbrowse.org/jb2-figures/jbrowse-img/gene_name_search.80f4600e5c85.png)

Your own files, each with its index beside it:

```bash
samtools faidx yourfile.fa
samtools index yourfile.bam
jb2export yourfile.fa yourfile.bam --loc chr1:1,000,000-1,001,000 --out file.svg
```

- A FASTA, 2bit or `.chrom.sizes` is the genome. Any other file is a track,
  typed by its name, and tracks draw in the order you write them.
- Options after a track change it, as in `yourfile.bam color:strand height:400`:
  [Track modifiers](#track-modifiers).
- `--out` ends in `.svg`, `.png` or `.pdf`, and `--width` sets the width in
  pixels: [Output formats](#output-formats).
- `jb2export list hg38 clinvar` prints the tracks of a hosted genome that match
  a word.

The rest of this page is for looking things up: a [gallery](#track-gallery) of
each track type with its command, [comparative views](#comparative-views),
[every modifier](#track-modifiers) and [every flag](#parameters).

## Where the data comes from

### Local and remote files

Local paths and URLs work the same way. A typed flag such as `--fasta`, `--bam`
or `--bigwig` sets the type of a file with an unrecognized name;
`jb2export --help` lists them.

The files below name chromosome 1 three ways: `1` in the FASTA, `chr1` in the
BigBed and `NC_000001.10` in the GFF. The genome's `aliases:` file matches them
up:

<!-- jb2export: remote_files -->

```bash
jb2export https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz aliases:https://jbrowse.org/genomes/hg19/hg19_aliases.txt https://genome-browser.s3.amazonaws.com/gbdb/hg19/bbi/clinvar/clinvarMain.bb https://jbrowse.org/genomes/hg19/ncbi_refseq/GRCh37_latest_genomic.sort.gff.gz https://jbrowse.org/genomes/hg19/reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.bam.regions.bw \
  --loc 1:48,683,542-48,907,531 --width 1200 --out remote_files.png
```

![ClinVar variants above NCBI RefSeq genes, every file streamed from a public URL](https://jbrowse.org/jb2-figures/jbrowse-img/remote_files.8e674d415f46.png)

### Hosted assemblies (genomes.jbrowse.org)

`--genome <name>` opens an assembly from
[genomes.jbrowse.org](https://genomes.jbrowse.org) with its sequence, cytobands,
refName aliases and tracks. `<name>` is a UCSC database name (`hg19`, `hg38`,
`mm10`, ...) or a GenArk accession (`GCA_...`/`GCF_...`):

```bash
## refName aliasing comes from the hosted config: "1" resolves to chr1
jb2export --genome hg19 --loc 1:1,000,000-1,100,000 --out out.svg

## a GenArk accession
jb2export --genome GCA_964188535.1 --loc OZ077242.1:1-100000 --out out.svg
```

`--track` shows one of its tracks. Repeat it for more, each with its own
[modifiers](#track-modifiers):

<!-- jb2export: hub_tracks -->

```bash
jb2export --genome hg19 --track hg19-ncbiRefSeqCurated \
  --track hg19-clinvarMain --loc chr1:1,020,000-1,040,000 --width 1200 \
  --out hub_tracks.png
```

![NCBI RefSeq genes and ClinVar variants at the start of hg19 chromosome 1, both named by trackId from the hosted hg19 hub](https://jbrowse.org/jb2-figures/jbrowse-img/hub_tracks.552139f6401b.png)

- `--track` takes a trackId, the id without its assembly prefix
  (`ncbiRefSeqCurated` for `hg19-ncbiRefSeqCurated`) or the track's display
  name, in any case. A name that matches nothing is an error listing the closest
  trackIds.
- `--loc` takes a gene name, looked up in the config's text index with the view
  going to the top hit and a fifth of its length each side, an ordinary location
  (`chr1:1-10000`, `1:1,000,000-1,100,000`) or `all`.
- `--config` takes the URL of any other JBrowse `config.json` the same way.

The `list` subcommand prints genome names and trackIds:

```bash
## the UCSC assemblies on genomes.jbrowse.org (name — organism — description)
jb2export list

## every track in a genome (trackId, type, name)
jb2export list hg19

## just the tracks whose id or name matches a filter
jb2export list hg19 refseq
```

## Opening the same view in JBrowse Desktop

[JBrowse Desktop](https://jbrowse.org/jb2/docs/quickstart_desktop/) takes these
arguments too, and opens the view in a window to explore:

```bash
jbrowse-desktop yourfile.fa yourfile.bam --loc chr1:1,000,000-1,001,000
jbrowse-desktop --genome hg19 --track ncbiRefSeqCurated --loc BRCA1
```

- `jbrowse-desktop` stands for the binary's full path, which
  [differs per platform](https://jbrowse.org/jb2/docs/user_guides/desktop/#launching-from-the-command-line).
- Desktop skips display modifiers such as `height:` and `color:` for now, and
  image flags such as `--width`, and names what it skipped.

## Output formats

The extension of `--out` picks the format: `.svg`, `.png` or `.pdf`. With no
`--out`, the SVG goes to stdout.

- `--width 1200` sets the view's width in pixels (default 1500).
- `--pageWidth 183mm`, or `7in`, sizes the whole figure for a journal page
  instead: the text and tracks are laid out for that width, and a PNG is written
  at 300 dpi. `--textSize` sets its track labels in points (default 7). Both
  work on linear, synteny and breakpoint views.
- The pileup, coverage and Hi-C layers are images inside the SVG, to keep files
  small. `--noRasterize` writes them as vectors, which are larger and fully
  editable.

```bash
jb2export yourfile.fa yourfile.bam --loc chr1:1,000,000-1,001,000 \
  --pageWidth 183mm --out figure.pdf
```

### Converting SVG to PNG manually

The tool runs `rsvg-convert` automatically when `--out` ends in `.png`.
Alternatively, you can convert an SVG yourself:

```bash
## with inkscape

sudo apt install inkscape
inkscape --export-type png --export-filename out.png -w 2048 out.svg

## with librsvg

sudo apt install librsvg2-bin
rsvg-convert -w 2048 out.svg -o out.png

## with imagemagick

sudo apt install imagemagick
convert -size 2048x out.svg out.png

```

## Track gallery

Each command draws the image beside it. The other files are public URLs, but the
`data/` paths are in
[this package's source](https://github.com/GMOD/jbrowse-components/tree/main/products/jbrowse-img),
so run those from a checkout of it. [Track modifiers](#track-modifiers) lists
the per-track options.

### Several tracks from public files

NCBI RefSeq genes, ClinGen gene-disease mapping, phyloP conservation and SKBR3
nanopore reads at the IFFO2 / ALDH4A1 locus in hg19. The `geneLike` filter
leaves out the RefSeq GFF's records that are not genes (`region`, `match`,
`biological_region`), which would draw as unnamed rows above the genes:

![A multi-track hg19 view: NCBI RefSeq genes, ClinGen gene-disease mapping, phyloP conservation, and SKBR3 nanopore reads](https://jbrowse.org/jb2-figures/jbrowse-img/1.96e26a8bfd9c.png)

<!-- jb2export: 1 -->

```bash
jb2export https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz aliases:https://jbrowse.org/genomes/hg19/hg19_aliases.txt https://s3.amazonaws.com/jbrowse.org/genomes/hg19/ncbi_refseq/GRCh37_latest_genomic.sort.gff.gz '{"filter":["geneLike"]}' \
  --bigbed https://jbrowse.org/genomes/hg19/clinGen/clinGenGeneDisease.bb \
  --bigwig https://genome-browser.s3.amazonaws.com/goldenPath/hg19/phyloP100way/hg19.100way.phyloP100way.bw \
  --cram https://s3.amazonaws.com/jbrowse.org/genomes/hg19/reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.cram junctions.show=false \
  --loc 1:19,190,000-19,240,000 --width 1200 --out 1.png
```

### Alignments tracks

A `--bam`/`--cram` track renders a coverage histogram over a read pileup, with
mismatches highlighted:

<!-- jb2export: alignments_pileup -->

```bash
jb2export --fasta data/volvox/volvox.fa --bam data/volvox/volvox-sorted.bam \
  --loc ctgA:1-20000 --width 1200 --out alignments_pileup.png
```

![A coverage histogram over a read pileup, with mismatches highlighted](https://jbrowse.org/jb2-figures/jbrowse-img/alignments_pileup.249770373e34.png)

`sort:base` orders the pileup by the base each read has at the center position.
Here it puts every HG008-T PacBio HiFi read with a ~1.8 kb somatic deletion in
_CUZD1_ into one band, under the coverage dip:

<!-- jb2export: alignments_readgroup -->

```bash
jb2export --genome hg38 --track hg38-ncbiRefSeqCurated height:55 \
  --bam https://jbrowse.org/demos/cgiab/HG008-T_chr10_CUZD1_deletion.bam sort:base height:420 \
  --loc chr10:122,831,700-122,840,800 --width 1200 \
  --out alignments_readgroup.png
```

![PacBio HiFi reads over CUZD1, sorted by the base at the center position](https://jbrowse.org/jb2-figures/jbrowse-img/alignments_readgroup.7919d04d7a3d.png)

`facet=tags.HP` splits the pileup into one section per haplotype. In these HG002
ultralong nanopore reads (hg19), grouped and colored by the `HP` tag, the
heterozygous deletion is in one haplotype and not the other:

<!-- jb2export: alignments_haplotype -->

```bash
jb2export --fasta https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz \
  --bam https://jbrowse.org/demos/hg002/HG002.ONTrel2.HP.hs37d5.demo_slices.bam facet=tags.HP encoding.color.field=tags.HP height:400 \
  --loc 1:63,005,675-63,007,432 --width 1200 --out alignments_haplotype.png
```

![Reads grouped and colored by the HP tag](https://jbrowse.org/jb2-figures/jbrowse-img/alignments_haplotype.2174ae68b5dd.png)

`baseColor:methylation` paints the per-base CpG methylation calls of a BAM or
CRAM with `MM`/`ML` tags, methylated cytosines red and unmethylated blue. In
these COLO829 nanopore reads (hg38), the larger CpG island in the track above is
unmethylated and the sequence around it is methylated. `legend.show=true` draws
the color key, which is off by default.

<!-- jb2export: methylation -->

```bash
jb2export https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz aliases:https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/hg38_aliases.txt https://jbrowse.org/ucsc/hg38/cpgIslandExt.bed.gz index:https://jbrowse.org/ucsc/hg38/cpgIslandExt.bed.gz.csi \
  --bam https://jbrowse.org/demos/ont/COLO829_tumor.ht.chr20_18.5Mb.bam baseColor:methylation legend.show=true height:350 \
  --loc chr20:18,503,000-18,509,000 --width 1200 --out methylation.png
```

![COLO829 nanopore reads colored by per-base CpG methylation over a CpG island](https://jbrowse.org/jb2-figures/jbrowse-img/methylation.173bb45d1820.png)

A sashimi plot, here strand-specific paired-end RNA-seq over _B2M_ (hg19), takes
three modifiers:

- `junctions:auto` draws one arc per splice junction on the coverage band, sized
  by the number of reads spanning it.
- `coverage.height=` makes the band tall enough to read the arcs.
- `coverage.encoding.y.scale.type=log` keeps low exons visible. Depth here spans
  three orders of magnitude, so on a linear axis only the tallest exon shows.

<!-- jb2export: rnaseq_junctions -->

```bash
jb2export --genome hg19 --track hg19-ncbiRefSeqCurated height:90 \
  --bam https://s3.amazonaws.com/jbrowse.org/genomes/hg19/paired_end_rnaseq/Pairend_StrandSpecific_51mer_Human_hg19.bam junctions:auto coverage.height=170 coverage.encoding.y.scale.type=log featureHeight:super-compact height:420 \
  --loc B2M --width 1400 --out rnaseq_junctions.png
```

![RNA-seq sashimi plot over B2M: splice-junction arcs on the coverage band sized by junction read depth, over the spliced read pileup](https://jbrowse.org/jb2-figures/jbrowse-img/rnaseq_junctions.54e2fe8e3758.png)

Three modifiers draw the ~1.2 kb chr1 inversion in the 1000 Genomes nanopore
sample HG00151:

- **`arcs:below`** (or `arcs:overlay`, `arcs:above`) draws one arc per split
  read, joining its two alignment segments, colored by the junction's
  orientation. Here blue and green arcs join the inversion's two breakpoints.
- **`unit=chain`** puts each read's split segments on one row, colored by
  mapping strand, red forward and blue reverse. The inversion is the middle
  segment in the other color from its flanks.
- **`facet=split`** puts those reads in a labelled section above the rest.

<!-- jb2export: sv_read_arcs -->

```bash
jb2export --genome hg38 \
  --bam https://jbrowse.org/demos/ont/HG00151-ONT-hg38.chr1_inversion.bam arcs:below unit=chain facet=split coverage.height=80 height:560 \
  --loc chr1:197,786,900-197,789,700 --width 1400 --out sv_read_arcs.png
```

![ONT reads over a chr1 inversion grouped on SA-tag presence, the split reads in their own section under the junction arcs](https://jbrowse.org/jb2-figures/jbrowse-img/sv_read_arcs.9298e1502885.png)

### Breakpoint split views

The `breakpoint` subcommand stacks both sides of a junction and draws a curve
for each read that has alignments in two panels.

- Each `--loc` is a panel. A space inside one quoted `--loc` puts two windows in
  that panel.
- A grey connector, keyed "Split read (skips parts out of view)", joins two
  segments of a read that has another segment between them, at a locus that is
  not on screen. It means a panel is missing, so add that panel. COLO829's
  der(3) joins three chromosomes, so the figure below needs the chr10 panel
  between the other two.

For a somatic call, render the tumor and its matched normal separately, with the
same `--loc` list and `--width` and one `--track` each. The curves are drawn per
track, so the tumor render has them and the normal render has none.

<!-- jb2export: sv_review_tumor -->

```bash
jb2export breakpoint --config https://jbrowse.org/demos/cancer_sv/config.json \
  --assembly hg38 \
  --track COLO829_tumor_ont height:167 force:true featureHeight:super-compact \
  --loc chr3:25,358,511-25,359,711 --loc chr10:58,716,962-58,718,162 \
  --loc chr12:72,272,512-72,273,712 --width 1000 --out sv_review_tumor.png
```

![COLO829's der(3) loci, chr3 then chr10 then chr12, in the tumour nanopore reads](https://jbrowse.org/jb2-figures/jbrowse-img/sv_review_tumor.47d7149878b7.png)

Then the same command with the other sample's track:

<!-- jb2export: sv_review_normal -->

```bash
jb2export breakpoint --config https://jbrowse.org/demos/cancer_sv/config.json \
  --assembly hg38 \
  --track COLO829BL_normal_ont height:167 force:true featureHeight:super-compact \
  --loc chr3:25,358,511-25,359,711 --loc chr10:58,716,962-58,718,162 \
  --loc chr12:72,272,512-72,273,712 --width 1000 --out sv_review_normal.png
```

![The three der(3) loci in the matched normal, with no connecting curves in any panel](https://jbrowse.org/jb2-figures/jbrowse-img/sv_review_normal.d40a8401d782.png)

Both commands take two modifiers:

- **`force:true`** overrides the size limit, which 1.2 kb of 200x nanopore reads
  exceeds. Without it the chr3 panel draws a "too large" message in place of
  reads.
- **`featureHeight:super-compact`** draws each read 1 px tall.

Once the junctions have been resolved into a derivative contig, the three loci
are in order on one axis. That contig is an assembly in the same config, so
`--assembly` opens it in a linear view:

<!-- jb2export: sv_review_derivative -->

```bash
jb2export --config https://jbrowse.org/demos/cancer_sv/config.json \
  --assembly der3_RARB_BICC1_TRHDE --track der3_segments height:128 \
  --track reads_vs_der3 height:441 --loc der3_RARB_BICC1_TRHDE:1-39,549 \
  --width 1000 --out sv_review_derivative.png
```

![The COLO829 der(3) allele as one contig, with the reads realigned to it](https://jbrowse.org/jb2-figures/jbrowse-img/sv_review_derivative.79c9524e3aba.png)

### A whole callset

`jb2export batch` draws one image per record of a VCF or BEDPE, with the
record's windows side by side:

```bash
jb2export batch --sites calls.vcf.gz ref.fa tumor.bam --outDir figs --flank 1000
```

The
[SV callset review tutorial](https://jbrowse.org/jb2/docs/tutorials/sv_callset_review/)
uses it on a real callset, and `jb2export batch --help` lists its options.

### More alignment recipes

```bash
## color by splice strand (XS tag), sort by haplotype (HP tag)
jb2export --fasta ref.fa --bam reads.bam encoding.color.field=tags.XS sort:tag:HP --loc chr1:1-10000

## color by base modifications (MM/ML tags) in super-compact layout
jb2export --fasta ref.fa --bam reads.bam baseColor:modifications featureHeight:super-compact \
  --loc chr1:1-10000

## methylation over reads tinted by haplotype, in two quiet colors
jb2export --fasta ref.fa --bam reads.bam encoding.color.field=tags.HP encoding.color.scale.domain=1,2 encoding.color.scale.range=#d9c9a3,#b7c4b1 \
  baseColor:methylation legend.show=true --loc chr1:1-10000

## color by insert size + orientation to highlight structural variants
jb2export --fasta ref.fa --bam reads.bam color:insertSizeAndOrientation --loc chr1:1-10000

## read-cloud SV view — the cloud draws in its own band below the coverage band,
## sized by readConnections.height. With readConnections.placement=overlay it overlays
## the coverage band instead, sized by coverage.height.
jb2export --fasta ref.fa --bam reads.bam arcs:cloud readConnections.height=300 \
  readConnections.encoding.strokeWidth.value=2 height:600 --loc chr1:1-50000

## view as pairs / link supplementary alignments: mates and split segments of one
## read share a row, each link a connector colored by its kind, curved where it
## is discordant or crosses displayed regions. pileup.connectors.show=true draws
## the same connectors over an ordinary pileup.
jb2export --fasta ref.fa --bam linked.bam unit=chain --loc chr1:1-50000
```

### BigWig / quantitative tracks

`--loc all` shows the whole genome. Here the read coverage of the SKBR3 breast
cancer cell line (hg19), as points on a log axis with a fixed range, shows its
amplifications and deletions:

<!-- jb2export: skbr3_cov -->

```bash
jb2export --loc all --fasta https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz \
  --bigwig https://jbrowse.org/genomes/hg19/reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.bam.regions.bw encoding.y.scale.type=log mark=point data.resolution=100 height:400 color:purple encoding.y.scale.domainMin=1 encoding.y.scale.domainMax=1024 \
  --width 1900 --out skbr3_cov.png
```

![SKBR3 read coverage genome-wide on a log scale](https://jbrowse.org/jb2-figures/jbrowse-img/skbr3_cov.c66e1a53ec12.png)

The axis clips outliers by default, stopping short of a spike that would flatten
the rest of the view; `encoding.y.scale.fenceQuantile=1` follows the extremes
instead:

```bash
jb2export --loc all \
  --bigwig coverage.bw encoding.y.scale.fenceQuantile=1 mark=point data.resolution=100 height:400 color:purple \
  --assembly hg19 \
  --config data/config.json
```

### MultiWiggle (many BigWigs in one track)

`--multiwig` stacks many BigWig files as the rows of one track, on one shared
scale so the rows compare. It takes a comma-separated list of files or URLs, or
a `.json` file with an array of them, where an object per row sets its `name`,
`color` and `group`:

```bash
## quick shorthand: a comma-separated file list, one row per file
jb2export --genome hg38 --multiwig a.bw,b.bw,c.bw height:300 --loc GAPDH --out multi.png

## curated rows: a JSON sources file (name/color/group per subtrack)
jb2export --genome hg38 --multiwig sources.json height:520 --loc GCG --out multi.png
```

Here are 16 human cell types from the CATlas single-cell ATAC atlas (Zhang et
al 2021) over the glucagon gene _GCG_, named, colored and grouped in
[`data/scatac_catlas.json`](https://github.com/GMOD/jbrowse-components/blob/main/products/jbrowse-img/data/scatac_catlas.json).
The gene is most open in the pancreatic alpha cells, the **Alpha (glucagon)**
row, and less so in the **Delta/Gamma** row:

<!-- jb2export: scatac_multiwiggle -->

```bash
jb2export --genome hg38 --track hg38-ncbiRefSeqCurated height:60 \
  --multiwig data/scatac_catlas.json 'name:CATlas single-cell ATAC (accessibility by cell type)' height:440 \
  --loc chr2:162,000,000-162,300,000 --width 1400 --out scatac_multiwiggle.png
```

![CATlas single-cell ATAC across 16 cell types over GCG](https://jbrowse.org/jb2-figures/jbrowse-img/scatac_multiwiggle.a5842c333519.png)

### Variant tracks

A VCF track draws each variant with its reference-to-alternate change:

<!-- jb2export: variants -->

```bash
jb2export data/volvox/volvox.fa data/volvox/volvox.filtered.vcf.gz \
  --loc ctgA:1-20000 --width 1200 --out variants.png
```

![A variant track drawing each SNV with its reference-to-alternate change](https://jbrowse.org/jb2-figures/jbrowse-img/variants.0f00b27165fd.png)

### Multi-sample variant matrix

A VCF with many samples renders as a genotype matrix, one row per sample, and
`variantLayout=columns` gives every variant the same width. Here are the 2,504
samples of 1000 Genomes phase 3 over the β-globin gene _HBB_, under the NCBI
RefSeq genes. A common variant is a solid vertical band, a rare one a few
specks:

<!-- jb2export: multisample_variants -->

```bash
jb2export --genome hg19 \
  --track hg19-ncbiRefSeqCurated https://jbrowse.org/genomes/hg19/1000genomes/ALL.chr11.phase3_v5b.HBB_5.2-5.3Mb.vcf.gz height:450 force:true \
  --loc chr11:5,246,000-5,251,000 --width 1200 --out multisample_variants.png
```

![The 1000 Genomes phase 3 chr11 callset (2,504 samples) as a multi-sample genotype matrix over the HBB locus, with the NCBI RefSeq gene track above](https://jbrowse.org/jb2-figures/jbrowse-img/multisample_variants.b19162ae0e9f.png)

### Hi-C tracks

A `--hic` track draws the contact matrix as a triangular heatmap, here with the
TADs along hg19 chr1 under the NCBI RefSeq genes:

<!-- jb2export: hic -->

```bash
jb2export --genome hg19 --track hg19-ncbiRefSeqCurated \
  --hic https://jbrowse.org/genomes/hg19/intra_nofrag_30.hic height:400 \
  --loc 1:2,500,000-12,500,000 --width 1200 --out hic.png
```

![A Hi-C contact matrix as a triangular heatmap along hg19 chr1](https://jbrowse.org/jb2-figures/jbrowse-img/hic.6111238c6dda.png)

`color:viridis` on a `--hic` track sets the color ramp for the counts, any
[scheme HicColor takes](https://jbrowse.org/jb2/docs/config/hiccolor/#slot-scalescheme),
and `encoding.color.scale.type=log` maps each count's log2 onto the ramp.

### Gene tracks and the reference sequence

Feature tracks (GFF, BigBed, BED, or a hosted `--track`) draw labeled glyphs,
and `--refseq` adds the reference sequence. Zoomed to base level, it shows the
bases and the six-frame translation, start codons green and stops red. Here an
intron of _TP53_, the thin line, meets a coding exon, the solid block:

<!-- jb2export: gene_track -->

```bash
jb2export --genome hg38 \
  --track hg38-ncbiRefSeqCurated height:60 '{"filter":["geneLike"],"transcripts":{"mode":"representative"}}' \
  --refseq --loc chr17:7,675,018-7,675,098 --width 1500 --out gene_track.png
```

![A TP53 intron/CDS boundary at base level: the sequence track and its six-frame translation above the NCBI RefSeq genes](https://jbrowse.org/jb2-figures/jbrowse-img/gene_track.7e6794ba6c38.png)

### Themes

`--themeName` selects a palette (`default`, `stock` or `minimal`) and
`--themeMode` draws it `light` or `dark`. `default` is the config's own theme
where its `configuration` sets one.

<!-- jb2export: dark_theme -->

```bash
jb2export --genome hg38 --track hg38-ncbiRefSeqCurated height:100 \
  --track hg38-phyloP100way height:140 --loc chr10:87,860,000-87,975,000 \
  --themeName stock --themeMode dark --width 1200 --out dark_theme.png
```

![The hg38 PTEN locus: NCBI RefSeq genes over phyloP conservation, rendered with the stock palette drawn dark](https://jbrowse.org/jb2-figures/jbrowse-img/dark_theme.d838d476ceed.png)

## Track modifiers

Per-track settings use a colon-based syntax that follows the track file
argument, e.g. `--bam reads.bam color:strand height:400`. This is the full list
of named modifiers. Any other display setting is a
[slot write](#any-display-setting-slotpathvalue), spelled as the display spells
the slot.

They are grouped below by track type.

- A modifier the track's display has no setting for prints a warning naming
  both, as `junctions:overlay` does on a BigWig. `force:` is the exception: a
  display with no size limit, such as a BigWig's or a Hi-C map's, ignores it.
- A value the modifier can't use, such as `arcs:upp`, `height:8o` or
  `force:ture`, is an error, and no image is written.
- GWAS, MAF, LD, marks, synteny and sequence tracks take only the all-tracks
  modifiers and [slot writes](#any-display-setting-slotpathvalue).
- The bare form `force` means `force:true`.

**All tracks**

| Modifier        | Example               | Description                                          |
| --------------- | --------------------- | ---------------------------------------------------- |
| `height:N`      | `height:400`          | Track height in pixels                               |
| `force:true`    | `force:true`          | Render even if region is too large                   |
| `display:value` | `display:marks`       | Pick a non-default display for the track (see below) |
| `name:label`    | `name:"Tumor"`        | Track label (defaults to the filename)               |
| `index:path`    | `index:reads.bam.csi` | Index file, when it isn't a sibling of the data file |

A track is identified by its filename, so two inputs with the same filename
(`--bam tumor/sample.bam --bam normal/sample.bam`) would both be labelled
`sample.bam`. Both render, but pass `name:` to tell them apart in the figure.

With no `index:`, a **local** file's index is whichever of these siblings is
actually there, opened as the type it is:

<!-- INJECT_INDEX_SPELLINGS START: auto-filled from indexSpellings in packages/add-track-core/src/indexCandidates.ts by website/scripts/generate-img-doc.ts -->

| Spelling                                                | Written by                                                     |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `<file>.tbi`, `<file>.bai`, `<file>.crai`, `<file>.fai` | samtools, tabix                                                |
| `<file>.csi`                                            | htslib, for a reference over 512 Mb and on request at any size |
| `reads.bai` beside `reads.bam`                          | Picard, GATK                                                   |

<!-- INJECT_INDEX_SPELLINGS END -->

The tool does not probe a remote file, because checking costs a request. A
hosted `.csi` therefore needs an explicit `index:`.

By default each track uses its primary display. `display:value` selects an
alternate one. This alias is recognized (any other value is passed through
verbatim as a display state-model name):

| `display:` value | Selected display    | Use                                             |
| ---------------- | ------------------- | ----------------------------------------------- |
| `marks`          | `LinearMarkDisplay` | bars, points, spans, text and links you declare |

**Alignment tracks (BAM/CRAM)**

Reads & coloring:

| Modifier                       | Example                      | Description                                                                                |
| ------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------ |
| `color:field`                  | `color:strand`               | Color reads by a field (see fields below), or paint them all one CSS color                 |
| `baseColor:field`              | `baseColor:methylation`      | Draw a per-base layer over the reads, whatever `color:` fills them with (see fields below) |
| `sort:field` or `sort:tag:TAG` | `sort:strand`, `sort:tag:RG` | Sort reads (`position`, `strand`, `base`, or `tag:<TAG>`)                                  |

The modifiers below choose which reads are drawn, and a read must pass every one
given.

- `flags:`, `mapq:` and `filterTag:` also remove a read from the coverage band.
- `svSignal:`, `split:`, `alone:` and `spliced:` each name a read category:
  `only` keeps it, `exclude` drops it, and `all` clears what the track's config
  sets. They hide rows and leave the coverage counting every read, so for a
  category's own depth give it a section (`facet=split`, say).

| Modifier                 | Example                             | Description                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `flags:include:exclude`  | `flags::UNMAP,SECONDARY,QCFAIL,DUP` | SAM flag masks, `samtools -f` then `-F`. Each half is a number or samtools' flag names, comma-separated (`PAIRED`, `PROPER_PAIR`, `UNMAP`, `MUNMAP`, `REVERSE`, `MREVERSE`, `READ1`, `READ2`, `SECONDARY`, `QCFAIL`, `DUP`, `SUPPLEMENTARY`). The two masks replace every flag filter the track's config sets, defaults included, and an empty half is 0, so `flags::SECONDARY` alone also keeps unmapped, QC-failed and duplicate reads |
| `mapq:N`                 | `mapq:20`                           | Keep only reads with a mapping quality of at least N, `samtools -q`. A read with MAPQ 255 (none reported) is kept                                                                                                                                                                                                                                                                                                                        |
| `filterTag:TAG:value`    | `filterTag:HP:1`                    | Keep only reads whose tag has this value, or, with no value, reads with the tag. It replaces the condition the track's config sets on that tag. Repeated on one tag, a read passes with any of the values; on different tags, it must pass each                                                                                                                                                                                          |
| `svSignal:only\|exclude` | `svSignal:only`                     | SV evidence, and the rest of the read's pair in the same window: a split read, an insertion or deletion of 50 bp or more, or a paired read the aligner did not call concordant (no 0x2, a mate unmapped or on another chromosome, or a pair not facing FR). `mapq:` judges each read alone                                                                                                                                               |
| `split:only\|exclude`    | `split:only`                        | Reads the aligner gave a supplementary segment (SAM flag 0x800), read off the SA tag                                                                                                                                                                                                                                                                                                                                                     |
| `alone:only\|exclude`    | `alone:exclude`                     | Reads with no mate or split segment in the window                                                                                                                                                                                                                                                                                                                                                                                        |
| `spliced:only\|exclude`  | `spliced:only`                      | Reads whose CIGAR has a reference skip (N), an intron in RNA-seq                                                                                                                                                                                                                                                                                                                                                                         |

Overlays & subtracks:

| Modifier         | Example             | Description                                                                                       |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| `arcs:mode`      | `arcs:cloud`        | Read-connection arcs / read-cloud panel (`off`, `overlay`, `above`, `below`, `cloud`)             |
| `junctions:mode` | `junctions:overlay` | Splice, gapped-deletion and split-read junction arcs (`off`, `overlay`, `above`, `below`, `auto`) |

Layout & sizing:

| Modifier                  | Example                                          | Description                                                                                                                 |
| ------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `featureHeight:preset\|N` | `featureHeight:super-compact`, `featureHeight:4` | Per-read height (spacing between reads is derived from it). Presets: `normal` (7px), `compact` (3px), `super-compact` (1px) |

Settings written as slots, spelled as the display spells them:

| Write                                          | Description                                                                                                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `facet=strand`                                 | Group reads into in-track stacked sections: `strand`, `firstOfPairStrand`, `pairOrientation`, `pairing`, `split`, `spliced`, `svKind`, `mapq`, `tags.HP` |
| `unit=chain`                                   | What one row stands for: a `read`, or its mate and split segments chained                                                                                |
| `legend.show=true`                             | Draw the color key. Off by default in the app, where the reader can open the track menu instead                                                          |
| `pileup.softclips.show=true`                   | Show soft-clipped bases                                                                                                                                  |
| `coverage.show=false`                          | Hide the coverage subtrack                                                                                                                               |
| `pileup.show=false`                            | Hide the pileup; the bands above it fill the track height                                                                                                |
| `coverage.height=200`                          | Height of the coverage subtrack, and of `arcs:overlay` arcs drawn over it                                                                                |
| `readConnections.height=120`                   | Height of the arcs' or read cloud's band, under `arcs:above`, `arcs:below` and `arcs:cloud`, or `arcs:overlay` with `coverage.show=false`                |
| `readConnections.encoding.strokeWidth.value=2` | Stroke width for read-connection arcs and lines                                                                                                          |
| `junctions.height=120`                         | Height of the junction arcs' own strip, under `junctions:above`, `junctions:below` and `junctions:auto`                                                  |
| `pileup.maxLayoutHeight=4000`                  | Row cap for the pileup, in pixels. Raise it when the export shows the "Max height reached" notice                                                        |

A filter field takes no `key=value` write, since `filter` is one list: write the
list in a raw-JSON settings bag, as
`'{"filter":[{"field":"junction.reads","gte":3}]}'` for the minimum reads a
splice junction needs before its arc draws. The list merges with the display's
defaults by field.

Available `color:` fields, except `tags.<TAG>`, which is an
`encoding.color.field=` write. Anything else is a CSS color, painting every read
with it:

| Field                      | Description                                             |
| -------------------------- | ------------------------------------------------------- |
| `strand`                   | Forward/reverse strand                                  |
| `firstOfPairStrand`        | Strand of the first read in the pair                    |
| `mapq`                     | MAPQ                                                    |
| `insertSizeAndOrientation` | Combined insert size + orientation                      |
| `mateRefName`              | Reference the mate maps to                              |
| `alignedRefNames`          | References a read, its mate and its split pieces are on |
| `mateAssembly`             | Assembly the mate maps to, for synteny reads            |
| `tags.<TAG>`               | Color by any BAM tag, as `encoding.color.field=tags.HP` |

Available `baseColor:` fields:

| Field           | Description                                           |
| --------------- | ----------------------------------------------------- |
| `modifications` | Base modifications via MM/ML tags                     |
| `methylation`   | CpG methylation via MM/ML tags                        |
| `bisulfite`     | Methylation from C→T conversion, no MM/ML tags needed |
| `baseQuality`   | Per-base quality                                      |
| `base`          | Per-base letters                                      |

**Feature tracks (GFF3/BED/BigBed) and VCF tracks**

Feature and VCF tracks share one display base, so every modifier below applies
to both. `facet=<field>` stacks the track into one labelled section per value:
`strand`, an attribute, or a dotted path such as `INFO.SVTYPE`.
`encoding.color.field=<attribute>` colors by one.

| Modifier                            | Example                 | Description                                                                                                                                                                                                       |
| ----------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `color:value`                       | `color:magenta`         | Glyph fill: any CSS color, or `strand` to color by feature strand (tomato forward, cornflowerblue reverse)                                                                                                        |
| `featureHeight:preset`              | `featureHeight:compact` | Display mode (`normal`, `compact`, `super-compact`)                                                                                                                                                               |
| `heightMode:<fixed\|grow\|fit>[:N]` | `heightMode:fit:200`    | Track-height strategy: `fixed` scrolls to see all features, `grow` resizes the track to fit every feature, `fit` shrinks glyphs so every row fits without scrolling; an optional number sets the track height too |

**BigWig tracks**

A BigWig's score axis is the `encoding.y` setting. A BAM/CRAM track's coverage
band spells its axis `coverage.encoding.y`, where
`coverage.encoding.y.scale.type=log` is the usual setting for RNA-seq. `mark`
sets how the scores are drawn: `bar`, `point`, `line` or `span`.

| Write                                                           | Description                              |
| --------------------------------------------------------------- | ---------------------------------------- |
| `encoding.y.scale.domainMin=0` `encoding.y.scale.domainMax=100` | Manual score range                       |
| `encoding.y.scale.type=log`                                     | Scale type (`linear`, `log` or `symlog`) |
| `encoding.y.axis.grid=true`                                     | Draw gridlines                           |
| `mark=point`                                                    | `bar`, `point`, `line` or `span`         |
| `data.resolution=100`                                           | Points per pixel the fetch asks for      |
| `color:purple`                                                  | Fill color (any CSS color)               |

Two tracks read against each other need one axis, and an image has no menu to
open, so give both the same `encoding.y.scale.share` and they share a domain:

```bash
jb2export --fasta ref.fa \
  --bigwig tumor.bw encoding.y.scale.share=cov height:120 \
  --bigwig normal.bw encoding.y.scale.share=cov height:120 \
  --loc chr17:7,660,000-7,690,000 --out pair.svg
```

### Any display setting (`slot.path=value`)

A modifier written `slot.path=value` sets any setting in the
[config docs](https://jbrowse.org/jb2/docs/config/). Paths nest with dots.

- A path into a setting, such as `encoding.color.scale.domain`, changes that one
  member and keeps the rest of what the track's config or a named modifier gave.
- A value written to the setting itself replaces it, so beside such a path write
  a field as `encoding.color.field=strand`, not `encoding.color=strand`.

```bash
## a numeric tag on a color ramp
jb2export --fasta ref.fa --bam reads.bam encoding.color.field=tags.NM \
  encoding.color.scale.type=linear encoding.color.scale.range=white,darkred \
  --loc chr1:1-10000 --out out.svg

## haplotype in two declared colors, methylation over it, a log coverage axis
jb2export --fasta ref.fa --bam reads.bam encoding.color.field=tags.HP \
  encoding.color.scale.domain=1,2 encoding.color.scale.range=#d9c9a3,#b7c4b1 \
  baseColor:methylation coverage.encoding.y.scale.type=log \
  --loc chr1:1-10000 --out out.svg
```

- `true` and `false` are booleans and a number is a number, while `001` stays
  text, as do `1.10` and `4E10` in a list
- a comma makes a list, and a trailing comma a list of one:
  `encoding.color.scale.range=tan,`
- a digit segment indexes a list, so `encoding.color.scale.range.0=tan` changes
  the first color of a range, and `encoding.color.scale.range=tan,teal` sets the
  whole range. An index has to be one the list already reaches, so fill `0`
  before `1`
- a `jexl:` item keeps the commas inside brackets and quotes, so
  `filter=jexl:get(feature,'score')>5,` is a list of one filter, and a location
  keeps the commas grouping its digits, so
  `clusterRegion=chr2:135,787,850-135,876,467` is one region
- a slot the display does not declare, or a key its object refuses, fails the
  export with the message the display reports

### Declaring what to draw (`display:marks`)

`display:marks` opens the track's
[mark display](https://jbrowse.org/jb2/docs/config_guides/mark_display/), which
draws the marks you declare in place of the track type's glyphs: a list of bars,
points, spans, text or links, each naming the feature fields it reads. It opens
over a BAM, CRAM, VCF, GFF3, BED, BigBed, BigWig, MultiWiggle, MAF or synteny
track, and the fields differ:

- a read's `score` is its MAPQ
- a variant has `QUAL` and no `score`
- a BigWig has `score`, `minScore` and `maxScore`, which are the mean, least and
  greatest of a zoom level's bin once zoomed out, and one value before that

A whole plot is a list of objects, so state it as one JSON modifier, which has
the structure the track's config or a session spec holds. Here one BigWig draws
three marks in one plot: each bin's mean as bars, and its least and greatest
value as points.

```bash
jb2export --fasta ref.fa --bigwig conservation.bw display:marks height:300 \
  '{"marks":[{"mark":"bar","encoding":{"y":"score","color":{"value":"#9aa89a"}}},{"mark":"point","encoding":{"y":"minScore","color":{"value":"#3c7ea8"}}},{"mark":"point","encoding":{"y":"maxScore","color":{"value":"#c1553b"}}}]}' \
  --loc chr1:1-100000 --out out.svg
```

A mark has a `transform` list run before it draws, which nests the same way. A
binned count is two steps, and the aggregate's `ops` is a list inside the
second:

```bash
jb2export ref.fa genes.gff.gz display:marks height:160 \
  '{"marks":[{"mark":"bar","encoding":{"y":"count"},"transform":[{"type":"bin","step":100000},{"type":"aggregate","groupby":["start","end"],"ops":[{"op":"count"}]}]}]}' \
  --loc chr1:1-10,000,000 --out density.svg
```

Where the track's config already declares the plot, a path changes one mark and
leaves the rest: `marks.1.encoding.color.value=red` repaints the second.

A mark the display cannot draw as declared, such as a bar naming no `y` or a `y`
the data does not have, fails the export with the reason, and no image is
written. `jbrowse validate` checks a config's marks by the same rules.

### Raw display settings (JSON)

A modifier that starts with `{` is parsed as JSON. Use it for a list of objects
such as `marks`, or a value a path cannot hold, such as a color that contains
commas. A JSON key sets its whole setting, so an `encoding` object here replaces
the one in the track's config. Write it as one shell token, in single quotes:

```bash
jb2export --fasta ref.fa --bam reads.bam '{"encoding":{"color":{"scale":{"range":["rgb(217,201,163)"]}}}}' \
  encoding.color.field=tags.HP --loc chr1:1-10000 --out out.svg
```

## Comparative views

### Compare two assemblies (dotplot / synteny)

The `dotplot` and `synteny` subcommands compare two assemblies.

- Each assembly is a `--fasta` or `--chromSizes`, with its region as a `loc:`
  modifier. One without `loc:` shows whole.
- The alignment between them is a `--paf`, `--delta`, `--chain` or `--blasttab`.
  Which assembly comes first depends on the format:
  [query and target](#query-and-target).

The examples below use the public yeast comparison (S. cerevisiae R64 vs the
YJM1447 strain) and reproduce as-is with network access.

The dotplot below is whole-genome, with every query contig on x and every target
contig on y. `--view` writes settings on the view, by the names a session spec
gives them; `autoDiagonalize=true` reorders the target contigs so the main
alignment forms a clean diagonal:

<!-- jb2export: yeast_dotplot -->

```bash
jb2export dotplot \
  --fasta https://s3.amazonaws.com/jbrowse.org/genomes/yeast/r64_vs_yjm1447/yjm1447.fa \
  --fasta https://s3.amazonaws.com/jbrowse.org/genomes/yeast/r64_vs_yjm1447/r64.fa \
  --paf https://s3.amazonaws.com/jbrowse.org/genomes/yeast/r64_vs_yjm1447/r64_vs_yjm1447.paf \
  --view autoDiagonalize=true --width 1100 --out yeast_dotplot.png
```

![Whole-genome dotplot of two yeast assemblies (R64 vs the YJM1447 strain)](https://jbrowse.org/jb2-figures/jbrowse-img/yeast_dotplot.54cc2ec9cbb8.png)

The linear synteny ribbon below joins one chromosome in each assembly (here
YJM1447 chr `I` vs R64 chr `I`, accession `NC_001133.9`).
`mark.interpolate=bump` draws the ribbon as a curve instead of straight
trapezoids:

<!-- jb2export: yeast_synteny -->

```bash
jb2export synteny \
  --fasta https://s3.amazonaws.com/jbrowse.org/genomes/yeast/r64_vs_yjm1447/yjm1447.fa loc:I \
  --fasta https://s3.amazonaws.com/jbrowse.org/genomes/yeast/r64_vs_yjm1447/r64.fa loc:NC_001133.9 \
  --paf https://s3.amazonaws.com/jbrowse.org/genomes/yeast/r64_vs_yjm1447/r64_vs_yjm1447.paf \
  --view mark.interpolate=bump --width 1400 --out yeast_synteny.png
```

![Linear synteny ribbon between YJM1447 chr I and R64 chr I](https://jbrowse.org/jb2-figures/jbrowse-img/yeast_synteny.43ecc1f89e09.png)

`--view` takes any setting the view's session spec does; the table below lists
the ones for busy comparisons.

### Multi-way synteny (three or more assemblies)

Repeat the assembly flag for each genome, top to bottom, and put each alignment
file between the two assemblies it compares.

Use `--chromSizes` instead of `--fasta` for a whole-genome comparison: it builds
the assembly from a `chrom.sizes` file (two tab-separated columns,
`name<TAB>length`), skipping the multi-GB sequence a genome-wide dotplot never
draws.

The flags alternate, and the position of each flag determines its role:

```text
--chromSizes a.chrom.sizes    assembly 1, the top row
--paf        a_vs_b.paf       the ribbon between rows 1 and 2
--chromSizes b.chrom.sizes    assembly 2
--paf        b_vs_c.paf       the ribbon between rows 2 and 3
--chromSizes c.chrom.sizes    assembly 3, the bottom row
```

As a command:

```bash
jb2export synteny \
  --chromSizes a.chrom.sizes \
  --paf a_vs_b.paf \
  --chromSizes b.chrom.sizes \
  --paf b_vs_c.paf \
  --chromSizes c.chrom.sizes \
  --out synteny.svg
```

Per-assembly options attach to the assembly flag as `key:value` modifiers, e.g.
`--fasta a.fa loc:chr1 aliases:a.aliases.txt`. The settings for busy comparisons
go on `--view`:

| `--view` setting                             | Effect                                                               |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `autoDiagonalize=true`                       | Reorders each lower assembly's chromosomes for least overlap         |
| `filter.0.field=length filter.0.gte=500000`  | Hides alignments shorter than 500 kb, the main declutter option      |
| `encoding.color.field=query`                 | Tints each ribbon by its query chromosome                            |
| `encoding.opacity=0.4`                       | Ribbon opacity (0–1); lower values reveal overlap density            |
| `mark.interpolate=bump`                      | Curved ribbons instead of straight trapezoids                        |
| `levelHeights=300` or `levelHeights=300,200` | Pixel height of every level, or of each level in turn                |
| `indels.encoding.opacity=1`                  | CIGAR indels in their op colors; `indels.show=false` draws one block |

#### Query and target

- PAF and BLAST list the query first, so the assembly written above the
  alignment is the query.
- A chain or delta file maps target to query (a UCSC
  `targetToQuery.over.chain`), so the assembly above is the target.

#### From a config or a session spec

`synteny --config` stacks the config's assemblies in the order they are listed
and places each SyntenyTrack by its `assemblyNames`. A pairwise track goes in
the gap between its two genomes, and a track listing three or more, such as an
[all-vs-all PAF](#all-vs-all-alignments-pggb-minimap2--x) or an
[MCScan blocks file](https://jbrowse.org/jb2/docs/tutorials/mcscan_synteny_grape_peach/),
in every gap whose pair it covers. A track covering no adjacent pair, such as an
A-vs-C alignment in an A/B/C stack, is reported and skipped.

`--spec` states the view itself, with its assemblies and tracks in `--config`:

```bash
jb2export --config jbrowse.json --spec spec.json --out synteny.svg
```

- The file is a
  [session spec](https://jbrowse.org/jb2/docs/urlparams/#linear-synteny-view-multi-way)
  with one view, or the view object alone. The view's `type` picks the kind of
  image, so no subcommand is needed.
- `sessionAssemblies` and `sessionTracks` beside the view join the ones in
  `--config`. A `layout` or `sessionName` changes nothing.
- A second view or any other top-level key is refused.
  [jb2capture](https://jbrowse.org/jb2/docs/jbrowse-capture/) takes a whole
  session in its own `--spec`.

#### Whole-genome examples

Peach against grape:

<!-- jb2export: grape_peach_synteny -->

```bash
jb2export synteny --chromSizes data/comparative/peach.chrom.sizes \
  --paf https://s3.amazonaws.com/jbrowse.org/genomes/synteny/peach_grape.paf.gz \
  --chromSizes data/comparative/grape.chrom.sizes \
  --view autoDiagonalize=true encoding.color.field=query encoding.opacity=0.4 levelHeights=350 mark.interpolate=bump \
  --width 1400 --out grape_peach_synteny.png
```

![Whole-genome synteny, grape vs peach, diagonalized and colored by query chromosome](https://jbrowse.org/jb2-figures/jbrowse-img/grape_peach_synteny.a249f4b48ca2.png)

Human (hs1, T2T) against mouse (mm39), from their liftOver chain, with
alignments under 500 kb hidden:

<!-- jb2export: hs1_mm39_synteny -->

```bash
jb2export synteny --chromSizes data/comparative/hs1.chrom.sizes \
  --chain https://jbrowse.org/demos/hs1ToMm39/hs1ToMm39.over.chain.gz \
  --chromSizes data/comparative/mm39.chrom.sizes \
  --view filter.0.field=length filter.0.gte=500000 autoDiagonalize=true encoding.color.field=query encoding.opacity=0.4 levelHeights=350 mark.interpolate=bump \
  --width 1400 --out hs1_mm39_synteny.png
```

![Mammalian-scale synteny, human (hs1) vs mouse (mm39)](https://jbrowse.org/jb2-figures/jbrowse-img/hs1_mm39_synteny.d8b3a2266017.png)

hg38, hs1 and mm39 stacked, each UCSC liftOver `.chain` between the two
assemblies it relates:

<!-- jb2export: hg38_hs1_mm39_synteny -->

```bash
jb2export synteny --chromSizes data/comparative/hg38.chrom.sizes \
  --chain data/comparative/hg38ToHs1.over.chain.gz \
  --chromSizes data/comparative/hs1.chrom.sizes \
  --chain https://jbrowse.org/demos/hs1ToMm39/hs1ToMm39.over.chain.gz \
  --chromSizes data/comparative/mm39.chrom.sizes \
  --view filter.0.field=length filter.0.gte=500000 autoDiagonalize=true encoding.color.field=query encoding.opacity=0.4 levelHeights=300 mark.interpolate=bump \
  --width 1400 --out hg38_hs1_mm39_synteny.png
```

![Three-level synteny stack: hg38, hs1, and mm39](https://jbrowse.org/jb2-figures/jbrowse-img/hg38_hs1_mm39_synteny.0fe6f4b1fdfa.png)

### Hosted genomes

A `--genome` is a row too, so genomes from
[genomes.jbrowse.org](https://genomes.jbrowse.org) stack with no files. Each
hosted config lists the liftOver comparisons between its genome and others, and
`jb2export` draws one for each pair of adjacent rows:

<!-- jb2export: hosted_synteny -->

```bash
jb2export synteny --genome hg38 loc:chr7:27000000-27300000 \
  --genome mm39 loc:chr6:52000000-52300000 --view mark.interpolate=bump \
  --width 1400 --out hosted_synteny.png
```

![Synteny between the HOXA cluster in hg38 and mm39, from the hosted liftOver track](https://jbrowse.org/jb2-figures/jbrowse-img/hosted_synteny.289565dc9f61.png)

- A `--genome` row takes `loc:`; its hosted config supplies the rest.
- Genome files and `--genome` rows mix in one stack. A comparison file between
  two rows replaces the hosted comparison, and a pair no hosted config covers
  needs one.

### All-vs-all alignments (PGGB, minimap2 -X)

An all-vs-all PAF holds every genome aligned against every other, from
[PGGB](https://github.com/pangenome/pggb) or from `minimap2 -X` over
[PanSN](https://github.com/pangenome/PanSN-spec)-named contigs. It is one track
that fills every gap in the stack.

The config lists every assembly the file covers. `PAFAdapter` (or `PIFAdapter`
for a `make-pif` index) reads the PanSN prefixes that say which genome each
record belongs to:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_ava",
  "name": "E. coli pangenome (all-vs-all PAF)",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "all_vs_all.paf.gz",
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

The
[E. coli synteny tutorial](https://jbrowse.org/jb2/docs/tutorials/synteny_visualization/)
builds this track and the five strain assemblies it names.

Where a config holds more than one such track, a `--spec` names the one to
stack. The hosted config below has the five strains aligned four ways (minimap2,
pggb/wfmash, cactus and untangle):

```json
{
  "type": "LinearSyntenyView",
  "views": [
    { "assembly": "K12" },
    { "assembly": "Sakai" },
    { "assembly": "CFT073" },
    { "assembly": "NCTC86" },
    { "assembly": "IAI39" }
  ],
  "tracks": ["ecoli_ava"],
  "filter": [{ "field": "length", "gte": 10000 }],
  "levelHeights": [130, 130, 130, 130]
}
```

The one `tracks` entry goes in all four gaps, and `levelHeights` has a height
for each. The `length` filter hides minimap2's short alignments, which otherwise
bury the shared backbone.

<!-- jb2export: ecoli_ava_synteny -->

```bash
jb2export --config https://jbrowse.org/demos/ecoli_pangenome/config.json \
  --spec data/comparative/ecoli_ava.spec.json --width 1400 \
  --out ecoli_ava_synteny.png
```

![Five E. coli strains stacked from one all-vs-all PAF, every band served by the same track](https://jbrowse.org/jb2-figures/jbrowse-img/ecoli_ava_synteny.74683779d501.png)

Ribbons are sequence the two neighbouring strains share, and the gaps between
them are where they differ. The crossings in the bottom band are IAI39's
inversions.

### Circular view (chord plot)

The `circular` subcommand draws one assembly as a ring, with a chord between the
two breakends of each rearrangement in a VCF.

- It shows the whole genome, so it takes no `--loc`.
- Name the tracks to draw when you use a `--genome` or a large `--config`. A run
  that names none opens them all.
- `force:true` draws a track whose size limit stopped it. Any other modifier is
  reported as having no effect, so put other settings in the track's config or a
  `--spec`.

```bash
jb2export circular ref.fa sv.vcf.gz --out circular.svg
```

Long-read Sniffles SV calls of the SKBR3 breast cancer cell line on hg19. A
chord between two chromosomes is a translocation:

<!-- jb2export: circular_chords -->

```bash
jb2export circular https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz https://jbrowse.org/genomes/hg19/SKBR3/reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.bam.sniffles1kb_auto_l8_s5_noalt.filtered.vcf.gz \
  --width 800 --out circular_chords.png
```

![SKBR3 structural variants on hg19 as a circular view, each chord joining one variant's two breakpoints](https://jbrowse.org/jb2-figures/jbrowse-img/circular_chords.03b9f5b1bb3f.png)

Run `jb2export circular --help` for the full list of options.

Two genomes on one circle come from a config and a session spec. Here are human
and mouse liftOver blocks as ribbons, inside a ring of genes per 100 kb, from
the
[circular view guide](https://jbrowse.org/jb2/docs/user_guides/circular_view/)'s
config:

<!-- jb2export: circular_synteny -->

```bash
jb2export --config https://jbrowse.org/demos/circular_synteny/config.json \
  --spec data/comparative/hg38_mm39_circular.spec.json --width 800 \
  --out circular_synteny.png
```

![Human chromosomes 1, 2 and X against their mouse counterparts on one circle, liftOver ribbons inside a gene density ring for both genomes](https://jbrowse.org/jb2-figures/jbrowse-img/circular_synteny.ed7af5b6c134.png)

## Configs and sessions

### Use with a jbrowse config.json

`--config` takes a config.json, and track flags such as `--bam` add to it:

```bash
jb2export --config data/config.json \
  --assembly hg19 \
  --bam custom_bam.bam \
  --loc 1:1,000,000-1,100,000
```

A relative `uri` or `localPath` in a config on disk is read from the config's
own folder, so a config the [jbrowse CLI](https://jbrowse.org/jb2/docs/cli/)
wrote works as it is. This one names its VCF `"localPath": "volvox.dup.vcf.gz"`,
a file in `data/volvox/`:

<!-- jb2export: volvox_config -->

```bash
jb2export --config data/volvox/config.json --assembly volvox --track volvox_sv \
  --loc ctgA:1-50,000 --width 1200 --out volvox_config.png
```

![Structural-variant calls over 50 kb of volvox ctgA, read from a config whose VCF is a localPath](https://jbrowse.org/jb2-figures/jbrowse-img/volvox_config.b23b7b662fc1.png)

### Use a session file exported from jbrowse

**File → Export session** in the app saves a session file for `--session`. Pass
`--assembly` too, since without it jb2export takes the config's first assembly:

<!-- jb2export: skbr3_session -->

```bash
jb2export --config data/config.json --session data/skbr3/session.json \
  --assembly hg19 --width 1400 --out skbr3_session.png
```

![SKBR3 whole-genome read coverage, restored from a saved session file](https://jbrowse.org/jb2-figures/jbrowse-img/skbr3_session.bebeaa62617d.png)

The session names its tracks by trackId, so the `--config` you pass has to be
the one those ids come from. Here that is `data/config.json`, which defines hg19
and the `ngmlr_cov` coverage track that `data/skbr3/session.json` opens.

`data/skbr3/session.json` shows the short way to write a session by hand. A view
sets the locus and the tracks to open with settings written directly on it, and
each track entry holds its display settings inline:

```json
{
  "session": {
    "name": "SKBR3 whole-genome coverage",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hg19",
        "tracks": [
          {
            "trackId": "ngmlr_cov",
            "height": 275,
            "mark": "point"
          }
        ]
      }
    ]
  }
}
```

Omitting `loc` shows the whole genome. The inline track keys use the vocabulary
of the track's config, so a session can set anything the track menu can.

## Overriding render defaults

### Force render a large region

A track that would fetch more than its size limit over the region draws "Region
too large to render" in place of its data. `force:true` after the track draws it
anyway:

```bash
jb2export --bam file.bam force:true --loc 1:1,100,000-1,200,000 --fasta hg19.fa
```

### Render only the SNPCoverage track of an alignments track

`pileup.show=false` reduces the alignments display to coverage, which fills the
track height `height:N`, whatever `coverage.height` states:

<!-- jb2export: snpcov -->

```bash
jb2export --fasta data/volvox/volvox.fa \
  --bam data/volvox/volvox-sorted.bam pileup.show=false height:200 \
  --loc ctgA:1-20000 --width 1200 --out snpcov.png
```

![The bundled volvox alignments as a coverage histogram alone, with the read pileup hidden](https://jbrowse.org/jb2-figures/jbrowse-img/snpcov.c3cc9ecf4583.png)

## Parameters

Flags take their value as the next argument (`--width 1200`) or inline with an
equals sign (`--width=1200`).

### Assembly params

- a genome file — path or URL to an indexed FASTA (`.fa`, `.fa.gz`), a `.2bit`
  or a `.chrom.sizes`, typed by its name. `--fasta <file>` opens a file with any
  other name as an indexed FASTA. Two modifiers may follow it:
  - `aliases:<file>` — tab-separated refname aliases; column 1 matches the
    FASTA, other columns are aliases (e.g. maps `1` → `chr1`). An NCBI
    `sequence_report.tsv` or `_assembly_report.txt` is read as it is
  - `cytobands:<file>` — a cytoband BED file for the assembly
- `--genome` — a genomes.jbrowse.org assembly to pull the whole config from: a
  UCSC db name (`hg19`, `mm10`) or GenArk accession (`GCA_...`/`GCF_...`);
  supplies sequence, cytobands, and refName aliasing (see
  [Hosted assemblies](#hosted-assemblies-genomesjbrowseorg))

### Track params

A data file (local path or URL) opens as a track of the type its name says, e.g.
`file1.bam file2.bam`. A flag names the format of a file whose name does not:

- `--bam`, `--cram`, `--bigwig`, `--bigbed`, `--hic`, `--vcf`, `--gff`, `--bed`:
  - `--gff` also opens a GTF file, and `--bed` a bedGraph or BEDPE file, typed
    by its name; a file named for another flag's format is an error
  - `--vcf`, `--gff` and `--bed` open a `.gz` name, or a file given `index:`,
    through the bgzipped, tabix-indexed adapter
- `--multiwig` — many BigWigs as one multi-row `MultiQuantitativeTrack`; the
  argument is a comma-separated BigWig file list (local paths or URLs) or a
  `.json` sources file (an array of BigWig paths/URLs, or of subadapter objects
  with per-row `name`/`color`/`group`); see
  [MultiWiggle](#multiwiggle-many-bigwigs-in-one-track)

### Config file params (optional)

- `--assembly` — the name of an assembly in `--config` or `--genome` to open
- `--trackConfigs` — an array of JBrowse 2 track configs (e.g.
  [data/tracks.json](data/tracks.json))
- `--session` — a JBrowse 2 session JSON exported from File → Export session
- `--config` — a full JBrowse 2 config.json, or its URL (e.g.
  [data/config.json](data/config.json))
- `--track` — show a trackId already in the config (from `--genome`/`--config`),
  e.g. `--track hg19-ncbiRefSeqCurated`; repeatable, and accepts the same
  display modifiers as the track-type flags
- `--defaultSession` — use the `defaultSession` embedded in `--config`

`--trackConfigs`, `--session` and `--config`, like `--spec`, each take a path to
the JSON, the JSON itself inline, or `-` to read it from stdin; only one flag
can read stdin.

### Output params

- `--loc` — location string to render, e.g. `chr1:1-10000` or `all`; also a gene
  name when the config has a text-search index (e.g. from `--genome`)
- `--out` — output file path; `.svg`, `.png`, or `.pdf`
- `--width` — view width in pixels (default: 1500)
- `--pageWidth` — width of the whole figure in `mm` or `in`, in place of
  `--width`, with `--textSize` in points for its track labels
- `--noRasterize` — render everything as SVG vectors instead of rasterizing
  canvas layers (pileup, coverage, hic); results in larger files

### Appearance params

- `--themeName` — palette: `default`, `stock`, or `minimal`
- `--themeMode` — draw the palette `light` or `dark`
- `--showGridlines` — draw genomic coordinate gridlines
- `--trackLabels` — label position: `offset`, `overlapping`, `left`, or `hidden`

## Full command-line help

Run `jb2export --help` for the full option list, or
`jb2export <subcommand> --help` (e.g. `jb2export dotplot --help`) for a
subcommand's options. The complete output:

<!-- INJECT_HELP START: auto-filled from buildFullHelp() by website/scripts/generate-img-doc.ts; run `pnpm autogen img` to refresh -->

```text
Usage: jb2export [options]
       jb2export <dotplot|synteny|circular|breakpoint> [options]
       jb2export batch --sites <file> [options]
       jb2export list [genome] [filter]

Options:
  --fasta           Genome FASTA or 2bit, for a name the file does not say; takes aliases: and cytobands: modifiers naming those files
  --chromSizes      Path to a chrom.sizes file (whole-genome assembly, no sequence). Repeat for each assembly in a comparative view
  --assembly        Which of the config's assemblies to open, by name
  --genome          Pull a whole config from genomes.jbrowse.org: a UCSC db name (hg19, mm10) or GenArk accession (GCA_/GCF_...). Gives cytobands, refName aliasing, and hosted trackIds (see --track)
  --track           Show a trackId already in the config (from --genome/--config), e.g. --track hg19-ncbiRefSeqCurated (the hg19- prefix is optional). Repeatable; accepts the same display modifiers as track flags (height:, color:, ...)
  --config          JBrowse config.json (path, URL, the JSON inline, or "-" for stdin)
  --session         Session JSON (path, the JSON inline, or "-" for stdin)
  --loc             Location to render (e.g., chr1:1-1000, or "all" for the whole genome: the chromosomes where an NCBI sequence report names them, else every sequence), or a gene name when the config has a text-search index (e.g. from --genome). Several regions draw side by side
  --view            Settings written on the view, by the names a session spec gives them: path=value or a JSON object, e.g. --view mark.interpolate=bump encoding.opacity=0.3 for a synteny view
  --out             Output file path, -o for short (SVG, PNG, or PDF by extension). Omit it to write the SVG to stdout
  --width           Width of the view in pixels. An SVG adds its margins and label gutter to it; a PNG or PDF is the SVG scaled down to this width [default: 1500]
  --pageWidth       Width of the whole figure with its unit, such as 183mm or 7in, in place of --width: the view is laid out to fill it, the SVG states that size, and a PNG or PDF is written at it (PNG at 300 dpi)
  --textSize        Point size the track labels print at in a --pageWidth figure; the ruler, axes and features scale with it [default: 7]
  --noRasterize     Disable rasterization of pileup/coverage [default: false]
  --defaultSession  Use default session from config [default: false]
  --trackConfigs    JSON array of track configs (path, the JSON inline, or "-" for stdin); added to the config's tracks, replacing any with the same trackId
  --themeName       Palette for rendering: default, stock, or minimal
  --themeMode       Draw that palette light or dark
  --fontFamily      Font family for all text (serif, sans-serif, monospace, or a named family) [default: serif]
  --showGridlines   Show genomic coordinate gridlines in the output [default: false]
  --trackLabels     Track label position: offset, overlapping, left, or hidden
  --refseq          Show the reference sequence track [default: false]
  --spec            Session-spec JSON (inline, path to .json, or "-" for stdin) holding one view, as a batch manifest's spec column or a &session=spec- URL writes it, and any sessionTracks and sessionAssemblies it opens; see urlparams.md
  --help            Show help
  --version         Print version

Examples:
  jb2export ref.fa reads.bam --loc chr1:1-10000 --out out.svg
      Render BAM alignments to SVG; each file is typed by its name
  jb2export ref.fa --vcf variants.txt.gz --loc chr1:1-50000 --out out.png
      Name a file's format with a flag when its name does not say it
  jb2export ref.fa reads.bam height:80 color:strand --loc chr1:1-10000 --out out.svg
      Custom track height and strand coloring
  jb2export --genome hg19 --track hg19-ncbiRefSeqCurated --loc chr1:1-100000 --out out.svg
      Pull the hg19 config from genomes.jbrowse.org and show a hosted track
  jb2export --config jbrowse.json --assembly hg38 --trackConfigs tracks.json --loc chr1:1-100000 --out out.svg
      Render from config with a JSON tracks file
  jb2export ref.fa.gz cytobands:cytobands.bed signal.bw --loc chr1 --out out.svg
      Render BigWig with cytobands

Track options: --bam, --cram, --bigwig, --bigbed, --hic, --vcf, --gff, --bed, --multiwig

Other views (run "jb2export <view> --help" for its options): dotplot, synteny, circular, breakpoint

Whole callsets: "jb2export batch --sites calls.vcf.gz" writes one image per record (run "jb2export batch --help")

Discovery: "jb2export list" lists genomes.jbrowse.org assemblies; "jb2export list <genome> [filter]" lists a genome's tracks

Usage: jb2export dotplot [options]

Options:
  --fasta           Genome FASTA or 2bit, for a name the file does not say; takes aliases: and cytobands: modifiers naming those files
  --chromSizes      Path to a chrom.sizes file (whole-genome assembly, no sequence). Repeat for each assembly in a comparative view
  --genome          Pull a whole config from genomes.jbrowse.org: a UCSC db name (hg19, mm10) or GenArk accession (GCA_/GCF_...). Gives cytobands, refName aliasing, and hosted trackIds (see --track)
  --config          JBrowse config.json (path, URL, the JSON inline, or "-" for stdin)
  --session         Session JSON (path, the JSON inline, or "-" for stdin)
  --view            Settings written on the view, by the names a session spec gives them: path=value or a JSON object, e.g. --view mark.interpolate=bump encoding.opacity=0.3 for a synteny view
  --out             Output file path, -o for short (SVG, PNG, or PDF by extension). Omit it to write the SVG to stdout
  --width           Width of the view in pixels. An SVG adds its margins and label gutter to it; a PNG or PDF is the SVG scaled down to this width [default: 1500]
  --noRasterize     Disable rasterization of pileup/coverage [default: false]
  --defaultSession  Use default session from config [default: false]
  --trackConfigs    JSON array of track configs (path, the JSON inline, or "-" for stdin); added to the config's tracks, replacing any with the same trackId
  --themeName       Palette for rendering: default, stock, or minimal
  --themeMode       Draw that palette light or dark
  --fontFamily      Font family for all text (serif, sans-serif, monospace, or a named family) [default: serif]
  --spec            Session-spec JSON (inline, path to .json, or "-" for stdin) holding one view, as a batch manifest's spec column or a &session=spec- URL writes it, and any sessionTracks and sessionAssemblies it opens; see urlparams.md

Examples:
  jb2export dotplot --fasta a.fa --fasta b.fa --paf a_vs_b.paf --out out.svg
      Whole-genome dotplot of two assemblies via a PAF
  jb2export synteny --fasta a.fa loc:chr1 --paf a_vs_b.paf --fasta b.fa loc:chr1 --out out.svg
      Linear synteny of a region in each assembly (loc: rides on the assembly flag)
  jb2export synteny --chromSizes a.sizes --paf a_b.paf --chromSizes b.sizes --chain b_c.chain --chromSizes c.sizes --out out.svg
      Multi-way (3+) synteny: repeat the assembly flag, put each alignment between the pair it compares
  jb2export synteny --fasta a.fa --paf a_b.paf --fasta b.fa --view mark.interpolate=bump encoding.color.field=query filter.0.field=length filter.0.gte=10000 --out out.svg
      Curved ribbons colored by query chromosome, alignments under 10 kb hidden
  jb2export synteny --config jbrowse.json --spec spec.json --out out.svg
      N-way synteny from a config + session-spec JSON (see urlparams.md)

Comparison track options: --paf, --blasttab, --chain, --delta

Usage: jb2export synteny [options]

Options:
  --fasta           Genome FASTA or 2bit, for a name the file does not say; takes aliases: and cytobands: modifiers naming those files
  --chromSizes      Path to a chrom.sizes file (whole-genome assembly, no sequence). Repeat for each assembly in a comparative view
  --genome          Pull a whole config from genomes.jbrowse.org: a UCSC db name (hg19, mm10) or GenArk accession (GCA_/GCF_...). Gives cytobands, refName aliasing, and hosted trackIds (see --track)
  --config          JBrowse config.json (path, URL, the JSON inline, or "-" for stdin)
  --session         Session JSON (path, the JSON inline, or "-" for stdin)
  --view            Settings written on the view, by the names a session spec gives them: path=value or a JSON object, e.g. --view mark.interpolate=bump encoding.opacity=0.3 for a synteny view
  --out             Output file path, -o for short (SVG, PNG, or PDF by extension). Omit it to write the SVG to stdout
  --width           Width of the view in pixels. An SVG adds its margins and label gutter to it; a PNG or PDF is the SVG scaled down to this width [default: 1500]
  --pageWidth       Width of the whole figure with its unit, such as 183mm or 7in, in place of --width: the view is laid out to fill it, the SVG states that size, and a PNG or PDF is written at it (PNG at 300 dpi)
  --textSize        Point size the track labels print at in a --pageWidth figure; the ruler, axes and features scale with it [default: 7]
  --noRasterize     Disable rasterization of pileup/coverage [default: false]
  --defaultSession  Use default session from config [default: false]
  --trackConfigs    JSON array of track configs (path, the JSON inline, or "-" for stdin); added to the config's tracks, replacing any with the same trackId
  --themeName       Palette for rendering: default, stock, or minimal
  --themeMode       Draw that palette light or dark
  --fontFamily      Font family for all text (serif, sans-serif, monospace, or a named family) [default: serif]
  --showGridlines   Show genomic coordinate gridlines in the output [default: false]
  --trackLabels     Track label position: offset, overlapping, left, or hidden
  --spec            Session-spec JSON (inline, path to .json, or "-" for stdin) holding one view, as a batch manifest's spec column or a &session=spec- URL writes it, and any sessionTracks and sessionAssemblies it opens; see urlparams.md

Examples:
  jb2export dotplot --fasta a.fa --fasta b.fa --paf a_vs_b.paf --out out.svg
      Whole-genome dotplot of two assemblies via a PAF
  jb2export synteny --fasta a.fa loc:chr1 --paf a_vs_b.paf --fasta b.fa loc:chr1 --out out.svg
      Linear synteny of a region in each assembly (loc: rides on the assembly flag)
  jb2export synteny --chromSizes a.sizes --paf a_b.paf --chromSizes b.sizes --chain b_c.chain --chromSizes c.sizes --out out.svg
      Multi-way (3+) synteny: repeat the assembly flag, put each alignment between the pair it compares
  jb2export synteny --fasta a.fa --paf a_b.paf --fasta b.fa --view mark.interpolate=bump encoding.color.field=query filter.0.field=length filter.0.gte=10000 --out out.svg
      Curved ribbons colored by query chromosome, alignments under 10 kb hidden
  jb2export synteny --config jbrowse.json --spec spec.json --out out.svg
      N-way synteny from a config + session-spec JSON (see urlparams.md)

Comparison track options: --paf, --blasttab, --chain, --delta

Usage: jb2export circular [options]

Options:
  --fasta           Genome FASTA or 2bit, for a name the file does not say; takes aliases: and cytobands: modifiers naming those files
  --chromSizes      Path to a chrom.sizes file (whole-genome assembly, no sequence). Repeat for each assembly in a comparative view
  --assembly        Which of the config's assemblies to open, by name
  --genome          Pull a whole config from genomes.jbrowse.org: a UCSC db name (hg19, mm10) or GenArk accession (GCA_/GCF_...). Gives cytobands, refName aliasing, and hosted trackIds (see --track)
  --track           Show a trackId already in the config (from --genome/--config), e.g. --track hg19-ncbiRefSeqCurated (the hg19- prefix is optional). Repeatable; accepts the same display modifiers as track flags (height:, color:, ...)
  --config          JBrowse config.json (path, URL, the JSON inline, or "-" for stdin)
  --session         Session JSON (path, the JSON inline, or "-" for stdin)
  --view            Settings written on the view, by the names a session spec gives them: path=value or a JSON object, e.g. --view mark.interpolate=bump encoding.opacity=0.3 for a synteny view
  --out             Output file path, -o for short (SVG, PNG, or PDF by extension). Omit it to write the SVG to stdout
  --width           Width of the view in pixels. An SVG adds its margins and label gutter to it; a PNG or PDF is the SVG scaled down to this width [default: 1500]
  --noRasterize     Disable rasterization of pileup/coverage [default: false]
  --defaultSession  Use default session from config [default: false]
  --trackConfigs    JSON array of track configs (path, the JSON inline, or "-" for stdin); added to the config's tracks, replacing any with the same trackId
  --themeName       Palette for rendering: default, stock, or minimal
  --themeMode       Draw that palette light or dark
  --fontFamily      Font family for all text (serif, sans-serif, monospace, or a named family) [default: serif]
  --spec            Session-spec JSON (inline, path to .json, or "-" for stdin) holding one view, as a batch manifest's spec column or a &session=spec- URL writes it, and any sessionTracks and sessionAssemblies it opens; see urlparams.md

Examples:
  jb2export circular ref.fa sv.vcf.gz --out out.svg
      Circular (chord) view of structural variants

Track options: --bam, --cram, --bigwig, --bigbed, --hic, --vcf, --gff, --bed, --multiwig

Usage: jb2export breakpoint [options]

Options:
  --fasta           Genome FASTA or 2bit, for a name the file does not say; takes aliases: and cytobands: modifiers naming those files
  --chromSizes      Path to a chrom.sizes file (whole-genome assembly, no sequence). Repeat for each assembly in a comparative view
  --assembly        Which of the config's assemblies to open, by name
  --genome          Pull a whole config from genomes.jbrowse.org: a UCSC db name (hg19, mm10) or GenArk accession (GCA_/GCF_...). Gives cytobands, refName aliasing, and hosted trackIds (see --track)
  --track           Show a trackId already in the config (from --genome/--config), e.g. --track hg19-ncbiRefSeqCurated (the hg19- prefix is optional). Repeatable; accepts the same display modifiers as track flags (height:, color:, ...)
  --config          JBrowse config.json (path, URL, the JSON inline, or "-" for stdin)
  --session         Session JSON (path, the JSON inline, or "-" for stdin)
  --loc             Location to render (e.g., chr1:1-1000, or "all" for the whole genome: the chromosomes where an NCBI sequence report names them, else every sequence), or a gene name when the config has a text-search index (e.g. from --genome). Several regions draw side by side
  --view            Settings written on the view, by the names a session spec gives them: path=value or a JSON object, e.g. --view mark.interpolate=bump encoding.opacity=0.3 for a synteny view
  --out             Output file path, -o for short (SVG, PNG, or PDF by extension). Omit it to write the SVG to stdout
  --width           Width of the view in pixels. An SVG adds its margins and label gutter to it; a PNG or PDF is the SVG scaled down to this width [default: 1500]
  --pageWidth       Width of the whole figure with its unit, such as 183mm or 7in, in place of --width: the view is laid out to fill it, the SVG states that size, and a PNG or PDF is written at it (PNG at 300 dpi)
  --textSize        Point size the track labels print at in a --pageWidth figure; the ruler, axes and features scale with it [default: 7]
  --noRasterize     Disable rasterization of pileup/coverage [default: false]
  --defaultSession  Use default session from config [default: false]
  --trackConfigs    JSON array of track configs (path, the JSON inline, or "-" for stdin); added to the config's tracks, replacing any with the same trackId
  --themeName       Palette for rendering: default, stock, or minimal
  --themeMode       Draw that palette light or dark
  --fontFamily      Font family for all text (serif, sans-serif, monospace, or a named family) [default: serif]
  --showGridlines   Show genomic coordinate gridlines in the output [default: false]
  --trackLabels     Track label position: offset, overlapping, left, or hidden
  --spec            Session-spec JSON (inline, path to .json, or "-" for stdin) holding one view, as a batch manifest's spec column or a &session=spec- URL writes it, and any sessionTracks and sessionAssemblies it opens; see urlparams.md

Examples:
  jb2export breakpoint --fasta ref.fa --bam tumor.bam --loc chr1:1,000,000-1,001,000 --loc chr5:2,000,000-2,001,000 --out sv.png
      Both sides of one breakend, with the reads that cross it drawn between
  jb2export breakpoint --genome hg38 --bam tumor.bam --loc chr3:25,358,000-25,361,000 --loc chr10:58,716,500-58,718,500 --loc chr12:72,272,000-72,275,000 --out chain.png
      A multi-hop chain: one panel per locus, in the order the reads cross them
  jb2export breakpoint --fasta ref.fa --bam tumor.bam --loc "chr9:28,030,000-28,032,000 chr9:28,058,000-28,060,000" --loc chr9:28,059,000-28,061,000 --out fb.png
      Quote one --loc to put several windows in a single panel

Track options: --bam, --cram, --bigwig, --bigbed, --hic, --vcf, --gff, --bed, --multiwig

Usage: jb2export batch --sites <file> [options]

Renders one image per record, a linear view of its windows side by side:
the two ends of a deletion, a duplication, an inversion or a junction
between contigs, or one window where --flank reaches from one end to the
other. Windows on one contig are adjacent, in genome order. An event of
many loci puts all its windows in the one row, so pass a wider --width to
give each window more room.

The reads joining an image's windows are drawn between them as arcs, and
the manifest counts them. Each alignments track lays out its SV evidence
first: split reads, then reads with an insertion or deletion of 50 bases
or more, then discordant pairs, unless the track sets arcs: or sort=
itself.

Where a record on one contig spells out its alleles, or is a symbolic
<DEL> or <INS>, the manifest also counts the reads with the ALT at its
variant: an SNV at its base, a deletion at its first deleted base, an
insertion at the base after it, and an insertion of 50 bases or more
wherever in the window the aligner placed it. A deletion of 50 bases or
more is a gap of half its length or more. In an image of one window
every alignments track that sets no sort= is sorted there and a
band marks the bases the record changes. Such a track also grows to hold
its pileup, up to 250 px, so rows are the same height on every image and
a deep pileup stops there with the variant reads on top; a height:,
heightMode: or growMaxHeight= set on the track wins.

The module graph loads once for the whole callset, so this is much faster
than a shell loop running "jb2export" once per record.

Options:
  --fasta           Genome FASTA or 2bit, for a name the file does not say; takes aliases: and cytobands: modifiers naming those files
  --chromSizes      Path to a chrom.sizes file (whole-genome assembly, no sequence). Repeat for each assembly in a comparative view
  --assembly        Which of the config's assemblies to open, by name
  --genome          Pull a whole config from genomes.jbrowse.org: a UCSC db name (hg19, mm10) or GenArk accession (GCA_/GCF_...). Gives cytobands, refName aliasing, and hosted trackIds (see --track)
  --track           Show a trackId already in the config (from --genome/--config), e.g. --track hg19-ncbiRefSeqCurated (the hg19- prefix is optional). Repeatable; accepts the same display modifiers as track flags (height:, color:, ...)
  --config          JBrowse config.json (path, URL, the JSON inline, or "-" for stdin)
  --view            Settings written on the view, by the names a session spec gives them: path=value or a JSON object, e.g. --view mark.interpolate=bump encoding.opacity=0.3 for a synteny view
  --width           Width of the view in pixels. An SVG adds its margins and label gutter to it; a PNG or PDF is the SVG scaled down to this width [default: 1500]
  --pageWidth       Width of the whole figure with its unit, such as 183mm or 7in, in place of --width: the view is laid out to fill it, the SVG states that size, and a PNG or PDF is written at it (PNG at 300 dpi)
  --textSize        Point size the track labels print at in a --pageWidth figure; the ruler, axes and features scale with it [default: 7]
  --noRasterize     Disable rasterization of pileup/coverage [default: false]
  --defaultSession  Use default session from config [default: false]
  --trackConfigs    JSON array of track configs (path, the JSON inline, or "-" for stdin); added to the config's tracks, replacing any with the same trackId
  --themeName       Palette for rendering: default, stock, or minimal
  --themeMode       Draw that palette light or dark
  --fontFamily      Font family for all text (serif, sans-serif, monospace, or a named family) [default: serif]
  --showGridlines   Show genomic coordinate gridlines in the output [default: false]
  --trackLabels     Track label position: offset, overlapping, left, or hidden
  --refseq          Show the reference sequence track [default: false]
  --sites           The records to render, one image each: a VCF (plain or bgzipped), a BCF, or a BEDPE (.bedpe or .bedpe.gz) for anything a VCF cannot express (a LINX TSV reshaped by awk)
  --outDir          Directory to write the images to [default: jb2export-batch]
  --flank           bp of context around each locus [default: 50 for a variant whose alleles are under 50 bp, 500 otherwise]
  --limit           Render only the first N rows
  --format          Output format: png, svg, or pdf [default: png]
  --passOnly        Skip VCF records whose FILTER is neither PASS nor "." [default: false]
  --resume          Skip a record whose image is already in --outDir, so an interrupted run picks up where it stopped [default: false]
  --manifest        Also write manifest.tsv to --outDir: one row per image with its file, loci, name, line in the input, EVENT, the reads joining its windows, the reads with the ALT at its variant, the view as a session spec and status [default: false]
  --dryRun          Print the file and loci each record would render, and render nothing [default: false]
  --jobs            Processes to render in, each about a gigabyte. The default is half the cores, up to 4 and to what memory allows; 1 renders in this process

Examples:
  jb2export batch --sites calls.vcf.gz ref.fa tumor.bam --outDir figs --flank 1000
      A contact sheet of every junction in a callset
  jb2export batch --sites calls.vcf.gz --genome hg38 tumor.bam --limit 20
      The first 20, to check the framing before committing to the whole run
  jb2export batch --sites snvs.vcf.gz --genome hg38 tumor.bam --passOnly
      Small variants at base resolution, reads with each variant sorted to the top
  jb2export batch --sites linx_links.bedpe --genome hg38 tumor.bam
      The same from a BEDPE, for a caller whose output is not a VCF

The ALT grammar is parsed by @gmod/vcf, so inserted sequence at the
junction and upper-cased mate contigs are handled; reciprocal breakend
pairs are merged, so each junction is queued once.

Every track is drawn as if given force:true, since a window is only a flank
wide and a "Region too large" panel cannot be clicked through on an image;
force:false on a track restores its size limit.

Records a caller files under one VCF EVENT are also drawn together, as
event_<n>_<label>, when the event visits more than two loci, its contigs
in the order the VCF header lists them.

A manifest row's spec opens its view as a session spec: its windows,
its band, and the --track tracks with the settings they were drawn with.
Passed as --spec beside the same genome and track files it opens that
view, without the sort and arcs a batch gives the file-flag tracks.
```

<!-- INJECT_HELP END -->

## Troubleshooting

### `ENOENT: ... .fa.fai` (or `.bai` / `.tbi` / `.crai`)

Data files are read alongside their index, so generate the index next to the
file first:

```bash
samtools faidx yourfile.fa     # -> yourfile.fa.fai
samtools index yourfile.bam    # -> yourfile.bam.bai
tabix -p vcf yourfile.vcf.gz   # -> yourfile.vcf.gz.tbi
```

### `unknown reference sequence name in location ...`

The name in `--loc` is not in the FASTA. Use it exactly as the FASTA spells it,
or give the genome an `aliases:` file that matches up `1`, `chr1` and
`NC_000001.10`: [Local and remote files](#local-and-remote-files).

### A track says "Region too large to render"

Zoom in, or add `force:true` after the track. See
[Force render a large region](#force-render-a-large-region).

## See also

- [@jbrowse/capture](https://jbrowse.org/jb2/docs/jbrowse-capture/) screenshots
  the whole app in a real browser, menus and dialogs included, and takes a
  session of several views.
- [Using JBrowse with AI agents](https://jbrowse.org/jb2/docs/agents/) for the
  loop these tools fit into.
