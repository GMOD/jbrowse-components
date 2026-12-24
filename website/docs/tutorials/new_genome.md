---
title: A browser for a newly assembled genome
sidebar_label: New genome (assembly to shared browser)
description:
  Build a browser for your own assembly, check its gene models against RNA-seq
  reads and a relative's genes, and share it as a folder or a link
guide_category: Tutorials
tutorial_category: Genes & annotation
---

A newly assembled genome is in no public browser, and a file of gene models does
not show which of them are wrong. We build a browser for the large bitter-cress,
_Cardamine amara_, and check its published genes against RNA-seq reads and the
genes of its relative _Arabidopsis_. The result is a folder you can open on your
computer or put on your lab's site.

<Figure src="/img/new_genome/merged_gene.png" caption="Large bitter-cress, chromosome 2. One published gene covers two Arabidopsis genes, NdhO and ARR15, and no RNA-seq read joins them." />

## Prerequisites

- samtools and htslib (`bgzip`, `tabix`), to index the files
- `bedGraphToBigWig` from the
  [UCSC utilities](https://hgdownload.soe.ucsc.edu/admin/exe/), which
  `jbrowse make-density` runs
- `liftoff`, from conda, to place a relative's genes on your genome
- `bedtools`, to compare the two sets of genes
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,bedGraphToBigWig,liftoff,bedtools,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix bedtools nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib \
  ucsc-bedgraphtobigwig liftoff bedtools nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,bedGraphToBigWig,liftoff,bedtools,node,jbrowse-cli -->

## Download the data

The first four files are _C. amara_ and the last two _Arabidopsis_. For your own
genome, use your files and an annotated relative's genome and genes.

- **Genome:** one haplotype of a diploid _C. amara_ plant from Czechia
  ([Sandean et al. 2026](https://doi.org/10.1038/s41597-026-08540-1)), `chr1` to
  `chr8`, with no chloroplast or mitochondrial genome
- **RNA-seq:** another plant, sequenced by the Darwin Tree of Life project, that
  the authors' annotation did not use

```bash
wget -c https://jbrowse.org/demos/new_genome/genome.fa.gz    # 60 MB, the assembly, compressed with bgzip
wget -c https://jbrowse.org/demos/new_genome/genes.gff3.gz   # 7 MB, its published gene models
wget -c https://jbrowse.org/demos/new_genome/rnaseq.bam      # 15 MB, RNA-seq reads on 1 Mb of chr2
wget -c https://jbrowse.org/demos/new_genome/repeats.out.gz  # 5 MB, RepeatMasker's .out file
wget -c https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.fa.gz        # 36 MB, Arabidopsis
wget -c https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.genes.gff.gz # 28 MB, its RefSeq genes
```

## Load the assembly

Download JBrowse Web into the folder `jbrowse2`, where every later step adds a
file:

<!-- from: scripts/build_new_genome.sh -->

```bash
jbrowse create jbrowse2
```

Index the genome, so that JBrowse fetches only the stretch on screen, and add
it:

<!-- from: scripts/build_new_genome.sh -->

```bash
# a genome compressed with plain gzip, as NCBI serves it, fails here; first run
#   gzip -dc genome.fna.gz | bgzip > genome.fa.gz
samtools faidx genome.fa.gz
jbrowse add-assembly genome.fa.gz --name cardamine_amara --load copy --out jbrowse2
```

## Load the gene models

Gene finders such as Helixer, MAKER and BRAKER (run with `--gff3`) write GFF3,
which needs to be sorted, compressed and indexed:

<!-- from: scripts/build_new_genome.sh -->

```bash
gzip -dc genes.gff3.gz | jbrowse sort-gff | bgzip > genes.sorted.gff3.gz
# a chromosome over 512 Mb needs tabix -C, and samtools index -c for a BAM
tabix genes.sorted.gff3.gz
jbrowse add-track genes.sorted.gff3.gz --trackId genes --name "Published genes" \
  --load copy --out jbrowse2
```

To repeat an `add-` command later, give it `--force`.

Serve the folder, and leave this running while you work in a second terminal:

```bash
npx --yes serve jbrowse2
```

1. Open the URL it prints and click **Open**, then **Open track selector**.
2. Tick **Published genes**.
3. Type `chr2:24,229,500-24,233,400` into the location box to see one gene,
   `ACYSMY_006539`, with eleven exons.

## Check a gene against RNA-seq reads

RNA-seq reads cover the exons of expressed genes, and a read across a splice
junction joins two exons. We made `rnaseq.bam` with HISAT2, so skip this block
if you downloaded it. For your own reads, install `hisat2` from conda or apt and
give it your uncompressed genome:

<!-- from: scripts/build_new_genome_inputs.sh -->

```bash
hisat2-build -q -p 8 genome.fa idx
# --dta: accepts a new splice site only on a longer match, so there are fewer
#   false ones
# --max-intronlen: 20 kb is longer than nearly every intron in a genome this
#   size, and keeps a read from joining two distant copies of a gene
hisat2 -p 8 -x idx --dta --max-intronlen 20000 --no-unal \
  -1 reads_1.fastq -2 reads_2.fastq |
  samtools sort -o rnaseq.bam -
```

Index it and add it as a track:

<!-- from: scripts/build_new_genome.sh -->

```bash
samtools index rnaseq.bam
jbrowse add-track rnaseq.bam --trackId rnaseq --name "RNA-seq" \
  --load copy --out jbrowse2
```

Reload the page and tick **RNA-seq**. Each arc over the gray coverage is an
intron that reads skip. In `ACYSMY_006539` only the longest intron, in the
middle, has no arc, and no read lies in its center. The reads support two genes,
one on each side of it.

## Load the repeats

RepeatMasker writes the repeats it finds to a `.out` file. Convert it to BED,
with a header line naming the columns:

<!-- from: scripts/build_new_genome.sh -->

```bash
{
  printf '#genoName\tgenoStart\tgenoEnd\tname\tstrand\trepFamily\trepClass\n'
  gzip -dc repeats.out.gz | awk 'BEGIN { OFS = "\t" }
    # a data row starts with a bare integer, its score; positions are 1-based,
    # the strand column writes minus as "C", and "LTR/Gypsy" is class/family
    $1 ~ /^[0-9]+$/ {
      n = split($11, cf, "/")
      print $5, $6 - 1, $7, $10, ($9 == "C") ? "-" : "+", (n > 1) ? cf[2] : cf[1], cf[1]
    }'
} > repeats.bed
```

Then sort, index and add it, colored by the class column:

<!-- from: scripts/build_new_genome.sh -->

```bash
jbrowse sort-bed repeats.bed | bgzip > repeats.bed.gz
tabix -p bed repeats.bed.gz
jbrowse add-track repeats.bed.gz --trackId repeats --name "Repeats" \
  --displayDefaults '{"encoding":{"color":{"field":"repClass"}}}' \
  --load copy --out jbrowse2
```

- A gene model inside a long repeat is often the transposon's gene, not the
  plant's.
- Our repeat library was a quick one that masks 39% of the genome, where the
  authors' masks 68%, so the repeat counts below are low.
- To give each class of repeat a row, see
  [](/docs/user_guides/multirow_feature_track).

## See genes and repeats along a whole chromosome

A gene is too small to see at the width of a chromosome, so count the genes in
fixed windows and write the counts to a bigWig:

<!-- from: scripts/build_new_genome.sh -->

```bash
# --bin 100000: counts per 100 kb, which gives a chromosome of this genome
#   about 270 bars; the default, 1 kb, suits a closer view
# --assembly: the genome's .fai, beside the FASTA, supplies chromosome lengths
jbrowse make-density genes.sorted.gff3.gz --assembly genome.fa.gz --bin 100000
jbrowse add-track genes.sorted.gff3.density.bw --trackId genes_density \
  --name "Genes per 100 kb" --load copy --out jbrowse2
```

Count one class of repeat, the LTR retrotransposons, the same way:

<!-- from: scripts/build_new_genome.sh -->

```bash
gzip -dc repeats.bed.gz | awk -F'\t' '/^#/ || $7 == "LTR"' | bgzip > ltr.bed.gz
jbrowse make-density ltr.bed.gz --assembly genome.fa.gz --bin 100000
jbrowse add-track ltr.bed.density.bw --trackId ltr_density \
  --name "LTR retrotransposons per 100 kb" --load copy --out jbrowse2
```

Reload the page, untick the other tracks, tick the two density tracks and type
`chr2` into the location box.

<Figure src="/img/new_genome/density.png" caption="Chromosome 2 with its genes and its LTR retrotransposons counted per 100 kb. Genes thin out toward the centromere, where the retrotransposons are densest." />

A long stretch with almost none of either is worth a look in a new assembly:

- **Ribosomal RNA genes** fill the last 8 Mb of `chr3`. Go to
  `chr3:28,000,000-28,060,000`, tick **Repeats** and click a repeat: its
  `repClass` is `rRNA`.
- **A satellite array** can leave a gap too, as at `chr6:9,400,000-9,600,000`,
  where the class is `Unknown`.

## Compare with a second annotation

Liftoff aligns a relative's genes to your genome and writes a GFF3 of where they
land, under the relative's gene names. _Arabidopsis_ is in the same family as
_C. amara_, and about four in five of its protein-coding genes find a place.

<!-- from: scripts/build_new_genome.sh -->

```bash
liftoff -g TAIR10.genes.gff.gz -o liftoff.gff3 -p 8 genome.fa.gz TAIR10.fa.gz
jbrowse sort-gff liftoff.gff3 | bgzip > liftoff.sorted.gff3.gz
tabix liftoff.sorted.gff3.gz
jbrowse add-track liftoff.sorted.gff3.gz --trackId liftoff \
  --name "Arabidopsis genes (Liftoff)" --load copy --out jbrowse2
```

Liftoff takes a few minutes here and up to 8 GB of memory. Afterwards you can
delete its 2 GB of working files: `*.mmi`, `*_db`, `intermediate_files` and
`liftoff.gff3`.

For the view at the top of the page:

1. Reload the page and go back to `chr2:24,229,500-24,233,400`.
2. Untick the density tracks and **Repeats**.
3. Tick **Published genes**, **Arabidopsis genes (Liftoff)** and **RNA-seq**.

The one published model covers two unrelated _Arabidopsis_ genes: _NdhO_, for a
subunit of a chloroplast enzyme, and _ARR15_, for a regulator in the response to
the hormone cytokinin.

To list other models to check, count the _Arabidopsis_ genes inside each
published gene:

<!-- from: scripts/build_new_genome.sh -->

```bash
gzip -dc genes.sorted.gff3.gz | awk '$3 == "gene"' > a.gff3
# matches NCBI's gene_biotype= and Ensembl's biotype=; for a file with neither,
#   such as Phytozome's, use $3 == "gene" alone
gzip -dc liftoff.sorted.gff3.gz |
  awk '$3 == "gene" && /biotype=protein_coding/' > b.gff3
# -s: on the same strand; -F 0.5: at least half of the Arabidopsis gene inside
bedtools intersect -c -s -F 0.5 -a a.gff3 -b b.gff3 |
  awk -F'\t' '$NF > 1 { print $1 ":" $4 "-" $5, $NF }' > check.txt
```

Each line of `check.txt` is a locus to paste into the location box and the
number of _Arabidopsis_ genes there. If the file is empty, make sure `b.gff3` is
not. Look at the reads before splitting a model:

- **Reads on both genes and none joining them**, as here, suggest two genes.
- **Too few reads on either gene** says nothing about the join. The sample
  `rnaseq.bam` has reads on `chr2:23,700,000-24,700,000` only.
- **Copies of one gene family, and genes that overlap,** are listed too, and may
  be right as they are.

The [gene-review-portal](https://github.com/cmdcolin/gene-review-portal) makes a
page of the models a second annotation disagrees with, with a picture and a
JBrowse link for each.

With no annotated relative, a second gene finder such as
[Helixer](https://github.com/weberlab-hhu/Helixer) can take Liftoff's place.

## Find a gene by name

Index the names and ids in both sets of genes:

<!-- from: scripts/build_new_genome.sh -->

```bash
jbrowse text-index --out jbrowse2
```

Reload the page and type `ARR15` into the location box. That name comes from
_Arabidopsis_, since the published models have only ids such as `ACYSMY_006539`.

## Share the folder or a link

To choose what a visitor sees first, save this as `session.json`:

```json
{
  "name": "NdhO and ARR15",
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "cardamine_amara",
      "loc": "chr2:24,229,500-24,233,400",
      "tracks": ["genes", "liftoff", "rnaseq", "repeats"]
    }
  ]
}
```

<!-- from: scripts/build_new_genome.sh -->

```bash
jbrowse set-default-session --session session.json --out jbrowse2
```

Open the plain URL from `serve` to see it, since a reload keeps the session you
had. Then share the folder in one of these ways:

- **On a web server:** copy the folder to your lab's site
  ([](/docs/quickstart_web#put-it-on-your-web-server)).
- **As a link to a gene:** once it is on a server, list the gene and tracks in
  the URL:
  `https://your-server/jbrowse2/?assembly=cardamine_amara&loc=ARR15&tracks=genes,liftoff,rnaseq`
- **As a file:** zip the folder and send it. A collaborator opens its
  `config.json` in
  [](/docs/user_guides/desktop#open-a-folder-the-jbrowse-cli-built).
- **Inside a page of your own:** see
  [](/docs/tutorials/embed_linear_genome_view).

For a genome that is not public yet, see [](/docs/config_guides/authentication).

## Reproduce it end to end

[`build_new_genome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_new_genome.sh)
runs the commands above. It:

- downloads the six files
- indexes and adds the genome, both sets of genes, the reads and the repeats
- counts genes and LTR retrotransposons per 100 kb
- indexes the gene names and sets the opening view

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_new_genome.sh
bash build_new_genome.sh                    # builds ./new_genome_build/jbrowse2
npx --yes serve new_genome_build/jbrowse2   # then open the printed URL
```

[`build_new_genome_inputs.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_new_genome_inputs.sh)
makes the files it downloads from the public archives, with HISAT2,
RepeatModeler and RepeatMasker.

## See also

- [](/docs/quickstart_web)
- [](/docs/tutorials/prokka_genbank)
- [](/docs/tutorials/embed_linear_genome_view)
- [](/docs/tutorials/rnaseq)
- [](/docs/tutorials/protein_domains)
- [](/docs/user_guides/gene_track)
- [](/docs/config_guides/deploying)

## External links

- [GCA_056512385.1 at NCBI](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_056512385.1/)
- [ERR17338134 at ENA](https://www.ebi.ac.uk/ena/browser/view/ERR17338134)

## Citations

- Sandean et al. (2026).
  [A haplotype-resolved genome assembly of Cardamine amara](https://doi.org/10.1038/s41597-026-08540-1)
- Shumate and Salzberg (2021).
  [Liftoff: accurate mapping of gene annotations](https://doi.org/10.1093/bioinformatics/btaa1016)
- Kim et al. (2019).
  [Graph-based genome alignment and genotyping with HISAT2 and HISAT-genotype](https://doi.org/10.1038/s41587-019-0201-4)
- Flynn et al. (2020).
  [RepeatModeler2 for automated genomic discovery of transposable element families](https://doi.org/10.1073/pnas.1921046117)
