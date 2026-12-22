---
title: 'Pangenome (HPRC) part 3: repeat lengths across haplotypes'
sidebar_label: Pangenome (HPRC pt 3, repeat lengths)
description:
  Count kringle copies in LPA and tell their two repeat types apart, draw TRGT's
  read-based genotypes of the ABCA7 VNTR as tandem-repeat records, and count
  AMY1 gene copies across the amylase array
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: HPRC release 2
---

A tandem repeat is one sequence copied head to tail, and the number of copies
varies from person to person. An assembled haplotype spans the whole array, so
the Human Pangenome Reference Consortium's release 2 graph holds each
haplotype's repeat at its full length. We read two arrays off it, the kringle IV
type 2 copies in _LPA_ with their two repeat types and the _AMY1_ gene copies in
the amylase array, and draw a VNTR in an intron of _ABCA7_ as PacBio's TRGT
measured it from reads. We:

- follow haplotypes' walks through the array at _LPA_ as threads, and open a
  tandem-repeat record's copies by type
- draw TRGT's alleles at _ABCA7_ as a tandem-repeat record
- count _AMY1_ copies at amylase by stacking one haplotype per structure in a
  linear synteny view

:::caution Experimental

The graph view is a beta plugin. The
[HPRC page](https://genomes.jbrowse.org/pangenomes/) launches it on the JBrowse
5 development build until JBrowse 5 ships. We welcome your [feedback](/contact).

:::

## Prerequisites

- the GraphGenomeView plugin. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store); the HPRC
  page's launches and the hosted HPRC config the sessions below open already
  load it
- for your own samples: [TRGT](https://github.com/PacificBiosciences/trgt) and
  `bcftools`
- for [Tell KIV-2A from KIV-2B](#which-copy-is-which) and
  [Load TRGT's ABCA7 alleles as repeat records](#load-trgts-abca7-alleles-as-repeat-records):
  Node, to run our scripts
- for [Reproduce it end to end](#reproduce-it-end-to-end):
  [DuckDB](https://duckdb.org), and for its amylase build `samtools` built with
  libcurl, [`minimap2`](https://github.com/lh3/minimap2), `python3` and Node.js
  with `npm`

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,bcftools,minimap2,duckdb,node,trgt,htslib -->

```bash
# Debian/Ubuntu
sudo apt install samtools bcftools minimap2 nodejs tabix
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools bcftools minimap2 \
  duckdb-cli nodejs trgt htslib
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,bcftools,minimap2,duckdb,node,trgt,htslib -->

## The data

[HPRC release 2](https://doi.org/10.64898/2026.07.21.739710) and PacBio's TRGT
genotypes of a subset of its samples (Dolzhenko et al. 2024), most of which have
a call at _ABCA7_.

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) fetches them to
rebuild those results. The tandem-repeat VCF step takes a cut of your own graph
over your own array, and the TRGT step your own aligned HiFi reads and repeat
catalogue.

| What it is                                                                        | File                                                                                                                                                                 |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TRGT's genotypes over the Genome in a Bottle repeat catalogue, a TRGTdb           | [adotto_hprc.tdb.tar](https://zenodo.org/records/8329210/files/adotto_hprc.tdb.tar)                                                                                  |
| The catalogue itself                                                              | [adotto_repeats.hg38.bed.gz](https://zenodo.org/records/8329210/files/adotto_repeats.hg38.bed.gz)                                                                    |
| HG01361's paternal assembly, for the amylase build, streamed and never downloaded | [HG01361_pat_hprc_r2_v1.0.1.fa.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/working/HPRC/HG01361/assemblies/release2/HG01361_pat_hprc_r2_v1.0.1.fa.gz)   |
| HG00133's first haplotype, the same way                                           | [HG00133_hap1_hprc_r2_v1.0.1.fa.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/working/HPRC/HG00133/assemblies/release2/HG00133_hap1_hprc_r2_v1.0.1.fa.gz) |
| NA18608's second haplotype, the same way                                          | [NA18608_hap2_hprc_r2_v1.0.1.fa.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/working/HPRC/NA18608/assemblies/release2/NA18608_hap2_hprc_r2_v1.0.1.fa.gz) |
| HG00232's first haplotype, the same way                                           | [HG00232_hap1_hprc_r2_v1.0.1.fa.gz](https://s3-us-west-2.amazonaws.com/human-pangenomics/working/HPRC/HG00232/assemblies/release2/HG00232_hap1_hprc_r2_v1.0.1.fa.gz) |
| The graph cut over the KIV-2 array, eight haplotypes' walks with their bases      | [hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa](https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa)                                        |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                                                | File                                                    |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Our tabix index files cut from the release's rGFA graph and from its haplotype walks, with the build recorded beside them | [README.txt](https://jbrowse.org/demos/hprc/README.txt) |

</details>

## Read the LPA kringle repeat as a graph

_LPA_ contains a tandem array of kringle IV type 2 (KIV-2) copies, tied to
lipoprotein(a) levels, a heart-disease risk factor (Schmidt et al. 2016). We'll
open it from the HPRC page:

- Open the [HPRC page](https://genomes.jbrowse.org/pangenomes/hprc), type
  `chr6:160,525,000-160,655,000` into the **Gene or region** box, press
  **Show**, then **Open in JBrowse**.
- Tick **Show → Show bubble halos** in the graph track's menu.

<Figure caption="LPA over the force-directed graph track. The KIV-2 array is the haloed knot of loops on the right, and the boxed bubble is the array's record, 3 to 175 kb across the haplotypes." src="/img/pangenome/hprc_lpa_kiv2.png" />

Click the array's label, **3–175 kb repeat array (KIV-2)**, to lay the bubble's
segments out alone, with a button back to the window.

## Follow each haplotype's route through KIV-2 {#one-haplotypes-copies}

A **walk** is one haplotype's route through the graph, and the graph track reads
one per haplotype from the walk file. In the same window:

- Type `chr6:160,616,002-160,646,753`, the array.
- Take **Haplotypes → Chosen in Graph settings...** in the graph track's menu
  and choose `GRCh38`, `HG00097#1` and `HG00133#1`. Every haplotype's walks
  through the array tangle in a force-directed drawing, so three walks keep each
  haplotype's copies apart.
- Press the button beside **Haplotypes** in the track's key and check all three,
  then take **Track sizing → Fit whole loaded graph to track
  height** <!-- menu-path-ok --> in the track menu.

The track draws each checked walk as a thread in a separate color. Threads side
by side pass through the same copies, and a loop on one thread alone is copies
that only that haplotype has here.

<Figure caption="The KIV-2 cut with GRCh38, HG00097 and HG00133 highlighted from the boxed Haplotypes button. A loop in one color is copies on that haplotype's walk alone." src="/img/pangenome/graph_kiv2_walks.png" />

## Tell KIV-2A from KIV-2B {#which-copy-is-which}

KIV-2's copies are near-identical and the aligner matches each extra copy to an
arbitrary GRCh38 copy, so counting and telling the copies apart takes a record
that lists each haplotype's copies.

We host one as a track: a single VCF 4.5 `<CNV:TR>` record at the array over
every haplotype whose walk reaches both flanks. Each allele lists its runs of
one copy type and every copy's length, and a phased genotype puts each allele on
its haplotype:

```json addtrack loc=chr6:160,616,002-160,646,753
{
  "trackId": "hprc_kiv2_copies_all",
  "name": "LPA KIV-2 copies by unit, all HPRC haplotypes",
  "uri": "https://jbrowse.org/demos/hprc/hprc_kiv2_copies_all.vcf.gz",
  "assemblyNames": ["hg38"]
}
```

Turn the track on and click the record. A **Tandem repeat** card opens above the
details, each copy colored by its type. With this many haplotypes it starts on
**By allele**: one bar per allele, longest first, and hovering a copy gives that
allele's share of the haplotypes. **By haplotype** draws one bar per haplotype,
and hovering a copy names its haplotype. Clicking a bar fades the other bars and
narrows the **Samples** card to the samples with that allele.

<Figure caption="The KIV-2 record's Tandem repeat card, by haplotype: one bar per haplotype's array, longest first, from about 175 kb down to a few kb. The orange KIV-2B copies sit mostly at the left end, LPA's 3′ side, since LPA is on the minus strand." src="/img/pangenome/hprc_kiv2_copies.png" />

The track selector also holds `LPA KIV-2 copies by unit, eight HPRC haplotypes`,
few enough bars to label each by name.

To write a record like it for your own array, start from a cut of the graph over
the array: a GFA whose W lines are the walks across it, from the reference nodes
on either side, and whose S lines hold those nodes' bases. We host the cut for
the eight haplotypes:[^kiv2-cut]

```bash
curl -fO https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa
```

[`tandem-repeat-vcf.mjs`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/tandem-repeat-vcf.mjs)
splits each walk into copies wherever the reference array's first 24 bases
recur, and groups copies within 1% of each other into a unit. It takes the cut
and a BED row naming the array on the reference (chrom, start, end, name), and
`--unit-names` names the units, the one with the most copies first:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/tandem-repeat-vcf.mjs
```

```bash
printf 'chr6\t160616002\t160646753\tKIV-2\n' > arrays.bed
node tandem-repeat-vcf.mjs hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa \
  --bed arrays.bed --name KIV-2 \
  --unit-names KIV-2A,KIV-2B > kiv2.vcf
```

Given one copy's exons as BED rows with their strand, `--sites` reports where
the units differ inside each. At KIV-2 that is exon 1's positions 14, 41 and 86,
the three synonymous sites LPA studies use to tell KIV-2B from KIV-2A:

```bash
printf 'chr6\t160617116\t160617276\texon 1\t0\t-\nchr6\t160618483\t160618665\texon 2\t0\t-\n' > kiv2_exons.bed
node tandem-repeat-vcf.mjs hprc-v2.1-mc-grch38.kiv2.eight-haplotypes.gfa \
  --bed arrays.bed --name KIV-2 \
  --sites kiv2_exons.bed > /dev/null   # the sites report goes to stderr
```

JBrowse draws a repeat finder's output as these bars too once it is written as a
`<CNV:TR>` record with each allele's runs and copy lengths.

## Load TRGT's genotypes at the ABCA7 VNTR

An intron of _ABCA7_ holds a VNTR (variable-number tandem repeat) tied to
Alzheimer's disease risk (De Roeck et al. 2018). PacBio's
[TRGT](https://github.com/PacificBiosciences/trgt), a tandem repeat genotyper
for HiFi reads, measured it in HPRC samples. We host its _ABCA7_ call as this
track:

```json addtrack loc=chr19:1,049,000-1,050,500
{
  "trackId": "hprc_abca7_trgt",
  "name": "TRGT repeat genotypes at ABCA7, 94 HPRC samples",
  "uri": "https://jbrowse.org/demos/hprc/hprc_abca7_trgt.vcf.gz",
  "csi": true,
  "assemblyNames": ["hg38"]
}
```

TRGT writes the same fields for your own samples, one VCF each, joined by
`trgt merge`:

```bash
# one run per sample: HiFi reads aligned to GRCh38, and the repeat catalogue
trgt genotype --genome GRCh38.fa --reads sample.bam \
  --repeats adotto_repeats.hg38.bed --output-prefix sample
# genotype writes its VCF unsorted, and merge reads sorted, indexed input
bcftools sort -Oz -o sample.sorted.vcf.gz sample.vcf.gz
bcftools index -t sample.sorted.vcf.gz
trgt merge --vcf *.sorted.vcf.gz --genome GRCh38.fa --output-type z --output merged.vcf.gz
```

## Load TRGT's ABCA7 alleles as repeat records

TRGT writes each allele as its full sequence, so the details panel shows long
runs of `CCCCGTGAGC`. Our script rewrites the record as `<CNV:TR>` alleles, each
a run of the locus's motif:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/trgt-to-cnv-tr.mjs
```

```bash
curl -fO https://jbrowse.org/demos/hprc/hprc_abca7_trgt.vcf.gz
# the hosted record has no MS field, TRGT's per-run spans, so each allele
# becomes one run of the motif, its copies the allele's length over the motif's
node trgt-to-cnv-tr.mjs hprc_abca7_trgt.vcf.gz > hprc_abca7_cnvtr.vcf
```

[Sort, bgzip and index](/docs/quickstart_web#vcf) the output, then add it as a
track:

```json addtrack loc=chr19:1,049,000-1,050,500
{
  "trackId": "hprc_abca7_cnvtr",
  "name": "TRGT alleles at ABCA7 as repeat records, 94 HPRC samples",
  "uri": "https://jbrowse.org/demos/hprc/hprc_abca7_cnvtr.vcf.gz",
  "assemblyNames": ["hg38"]
}
```

Open `chr19:1,049,000-1,050,500` and click the record. The **Tandem repeat**
card starts on **By allele** here too. Hover a copy for its allele, that
allele's share and its length.

<Figure caption="The ABCA7 VNTR's Tandem repeat card, by allele: 167 alleles from 0.4 to 8.6 kb, longest first, and 158 of them longer than GRCh38's 689 bp, the thin vertical line." src="/img/pangenome/hprc_abca7_tandem_repeat_alleles.png" />

## Count AMY1 copies per haplotype {#amylase}

A gene array varies the same way a tandem repeat does, in whole gene copies.
Yilmaz et al. (2024) name each structure of the salivary amylase array by its
_AMY1_ count:

| Span against GRCh38's | _AMY1_ copies | Structure |
| --------------------- | ------------- | --------- |
| 94 kb shorter         | 1             | H1a       |
| 72 kb shorter         | 2, no _AMY2A_ | H2A0      |
| the same              | 3             | H3r       |
| 94 kb longer          | 5             | H5        |
| 188 kb longer         | 7             | H7        |

### Stack the amylase haplotypes in a synteny view {#amylase-stack}

A synteny stack of one haplotype per structure shows each haplotype's copies,
and which copy matches which copy of its neighbour. The commands below run on
any walk file that `gfa-to-tabix --walks --refs GRCh38` writes from a graph's W
lines, and any bgzipped, indexed assembly.

Fetch the script that reads a window's walks, then the walk reader it imports:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/walk_spans.mjs
```

```bash
# the majors walk_spans.mjs is written against; a new major can change the API
npm install @jbrowse/graph-walks@9 generic-filehandle2@2
```

Where a haplotype's walk crosses a single-copy window on either side of the
array gives its span across the locus, and the span places it in one of the
structures above. Get where every walk crosses each window, one line per walk
with its contig coordinates:

```bash
# the walk file is a path or a URL, with its .walks.gz.idx beside it
node walk_spans.mjs graph.GRCh38.walks.gz 'GRCh38#0#chr1' 103540000 103541000 > left.tsv
node walk_spans.mjs graph.GRCh38.walks.gz 'GRCh38#0#chr1' 103800000 103801000 > right.tsv
```

A haplotype whose two lines name one contig spans the locus on it, from its
`left.tsv` coordinate to its `right.tsv` coordinate.

Fetch two haplotypes' copies of the locus, streamed from the assemblies in the
data table:

<!-- from: scripts/build_amylase_haplotypes.sh -->

```bash
HPRC=https://s3-us-west-2.amazonaws.com/human-pangenomics/working/HPRC
samtools faidx $HPRC/HG00232/assemblies/release2/HG00232_hap1_hprc_r2_v1.0.1.fa.gz 'HG00232#1#CM089991.1:103491008-103991760' > HG00232.1.fa
samtools faidx $HPRC/NA18608/assemblies/release2/NA18608_hap2_hprc_r2_v1.0.1.fa.gz 'NA18608#2#CM089849.1:103796766-104203421' > NA18608.2.fa
```

Cut the three genes out of GRCh38 as `genes.fa`, one record per gene:

```bash
# AMY2B, AMY2A and AMY1A as GRCh38 holds them, each record renamed to its gene
samtools faidx GRCh38.fa chr1:103554644-103579534 | sed '1s/.*/>AMY2B/' > genes.fa
samtools faidx GRCh38.fa chr1:103616651-103625780 | sed '1s/.*/>AMY2A/' >> genes.fa
samtools faidx GRCh38.fa chr1:103655519-103664554 | sed '1s/.*/>AMY1/' >> genes.fa
```

Count gene copies, keeping hits over 90% of the gene at 97% identity:

<!-- from: scripts/build_amylase_haplotypes.sh omits: --eqx -->

```bash
minimap2 -c -x asm20 -N 50 -p 0.5 HG00232.1.fa genes.fa |
  awk '($4-$3)/$2>=0.9 && $10/$11>=0.97 { c[$1]++ } END { for (g in c) print g, c[g] }'
```

Align two haplotypes to draw them as synteny:

<!-- from: scripts/build_amylase_haplotypes.sh -->

```bash
# --secondary=no keeps the primary chain; the secondary ones are paralogous
# copies aligning to each other
minimap2 -c --eqx -x asm20 --secondary=no HG00232.1.fa NA18608.2.fa > regions.paf
```

The PAF counts from the start of each fetched slice. Move it onto the whole
contigs, reading the offset from each slice's name and the contig lengths from
the assemblies' `.fai` files:

```bash
curl -s $HPRC/HG00232/assemblies/release2/HG00232_hap1_hprc_r2_v1.0.1.fa.gz.fai \
  $HPRC/NA18608/assemblies/release2/NA18608_hap2_hprc_r2_v1.0.1.fa.gz.fai |
  cut -f1,2 > contig_lengths.tsv
# keeps alignments of 5 kb or more
awk -F'\t' -v OFS='\t' '
  NR == FNR { len[$1] = $2; next }
  $11 >= 5000 {
    split($1, q, ":"); split(q[2], qr, "-")
    split($6, t, ":"); split(t[2], tr, "-")
    $1 = q[1]; $2 = len[q[1]]; $3 += qr[1] - 1; $4 += qr[1] - 1
    $6 = t[1]; $7 = len[t[1]]; $8 += tr[1] - 1; $9 += tr[1] - 1
    print
  }' contig_lengths.tsv regions.paf > adjacent.paf
```

A synteny track reads it, with `assemblyNameToPanSN` matching each assembly to
the PanSN prefix in the PAF:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "amylase_pair",
  "name": "Amylase locus, two haplotypes (minimap2)",
  "assemblyNames": ["NA18608.2", "HG00232.1"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "adjacent.paf",
    "assemblyNames": ["NA18608.2", "HG00232.1"],
    "assemblyNameToPanSN": {
      "NA18608.2": "NA18608#2",
      "HG00232.1": "HG00232#1"
    }
  }
}
```

The session below opens the script's `config.json`; point `config=` at your
copy:

```json session config=test_data/amylase/config.json
{
  "defaultSession": {
    "name": "Amylase haplotypes from one AMY1 copy to seven, each aligned to the next",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          {
            "assembly": "HG01361.1",
            "loc": "CM089019.1:103,831,655-104,050,048",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "hprc_genes_HG01361_1", "height": 62 }]
          },
          {
            "assembly": "hg38",
            "loc": "chr1:103,520,894-103,832,637",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "hg38_ncbiRefSeq_ucsc", "height": 62 }]
          },
          {
            "assembly": "HG00133.1",
            "loc": "CM090045.1:103,669,666-103,981,330",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "hprc_genes_HG00133_1", "height": 62 }]
          },
          {
            "assembly": "NA18608.2",
            "loc": "CM089849.1:103,796,766-104,203,421",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "hprc_genes_NA18608_2", "height": 62 }]
          },
          {
            "assembly": "HG00232.1",
            "loc": "CM089991.1:103,491,008-103,991,760",
            "trackLabels": "hidden",
            "tracks": [{ "trackId": "hprc_genes_HG00232_1", "height": 62 }]
          }
        ],
        "tracks": ["amylase_adjacent"],
        "encoding": { "color": "strand" },
        "mark": { "interpolate": "bump" },
        "levelHeights": [50, 50, 50, 50]
      }
    ]
  }
}
```

<Figure caption="Haplotypes from the fewest AMY1 copies at the top to the most at the bottom: 1, 3 in GRCh38, 3, 5 and 7. Each row is aligned to the row below by minimap2; a pink ribbon joins a stretch to a forward-strand match and a blue one to a reverse-strand match." src="/img/multiway_synteny/hprc_amylase_stack.png" />

## Reproduce it end to end

Two builds have a script each: the _ABCA7_ TRGT VCF and the amylase session. The
KIV-2 and `<CNV:TR>` files come from the commands under their headings above.
PacBio publishes TRGT's calls for a subset of HPRC samples as a TRGTdb, and the
first build copies the _ABCA7_ locus's published calls into the VCF this page
loads. It:

- downloads the TRGTdb and the repeat catalogue
- reads the locus's alleles and every sample's calls out of the database
- writes one VCF record: each allele's sequence as an ALT, and per sample the
  genotype, each allele's length (`AL`) and the reads spanning it (`SD`)

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_hprc_abca7_trgt.sh
bash build_hprc_abca7_trgt.sh
```

The TRGTdb is a directory of Parquet tables, and DuckDB reads a locus's calls
straight out of it:

<!-- from: scripts/build_hprc_abca7_trgt.sh -->

```bash
# every sample's allele numbers and spanning-read counts at one locus
duckdb -json -c "
  select regexp_extract(filename, 'sample\.(.*)\.pq', 1) as sample,
    allele_number, spanning_reads
  from read_parquet('hprc_100.tdb/sample.*.pq', filename = true)
  where LocusID = (select LocusID from read_parquet('hprc_100.tdb/locus.pq')
    where chrom = 'chr19' and start = 1049407 and \"end\" = 1050096)
  order by sample"
```

The amylase build runs the commands under
[Stack the amylase haplotypes in a synteny view](#amylase-stack) for the
haplotypes in that session and hg38. It:

- reads where each haplotype's walk crosses a single-copy window on either side
  of the array, which gives its span and so its structure
- picks one haplotype per structure and fetches the locus from its assembly
- counts each haplotype's gene copies, and aligns it to its neighbour in the
  stack
- shifts each alignment back onto the whole contig's coordinates

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_amylase_haplotypes.sh
bash build_amylase_haplotypes.sh
```

## See also

- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_hprc_haplotypes)

## External links

- [ggbandage](https://github.com/GMOD/ggbandage), which draws
  [KIV-2](https://gmod.org/ggbandage/articles/gallery.html#kiv-2-copy-number-as-walk-rows)
  and
  [amylase](https://gmod.org/ggbandage/articles/gallery.html#amylase-haplotypes-from-146-to-474-kb)
  copy number as walk rows in ggplot2.
- [ggtubemap](https://github.com/GMOD/ggtubemap), which draws
  [a tandem repeat near LPA](https://github.com/GMOD/ggtubemap#from-a-walk-file)
  as a tube map in ggplot2.
- [panbandage](https://gmod.org/panbandage/)

## Citations

- Schmidt et al. (2016).
  [Structure, function, and genetics of lipoprotein(a)](https://doi.org/10.1194/jlr.R067314)
- De Roeck et al. (2018).
  [An intronic VNTR affects splicing of ABCA7 and increases risk of Alzheimer's disease](https://doi.org/10.1007/s00401-018-1841-z)
- Dolzhenko et al. (2024).
  [Characterization and visualization of tandem repeats at genome scale](https://doi.org/10.1038/s41587-023-02057-3)
- [TRGT repeat catalogues and HPRC genotypes](https://doi.org/10.5281/zenodo.8329210)
- [HPRC release 2](https://doi.org/10.64898/2026.07.21.739710)
- Yilmaz et al. (2024).
  [Reconstruction of the human amylase locus reveals ancient duplications seeding modern-day variation](https://doi.org/10.1126/science.adn0609)
- Li (2018).
  [Minimap2: pairwise alignment for nucleotide sequences](https://doi.org/10.1093/bioinformatics/bty191)

[^kiv2-cut]:
    `gbz-base-query --keep` cut it from HPRC's gbz-base database, and
    [README.txt](https://jbrowse.org/demos/hprc/README.txt) gives the command. A
    walk file holds node bases only when `gfa-to-tabix --walks --sequences`
    writes it.
