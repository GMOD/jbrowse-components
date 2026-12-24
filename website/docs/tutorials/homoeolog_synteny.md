---
title: Synteny from homoeolog gene pairs (oat against itself)
sidebar_label: Synteny (polyploid subgenomes)
description:
  Draw a polyploid against itself from its duplicated gene pairs, colored by how
  far each pair of copies has diverged (dS or dN/dS)
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

Oat has three near-complete copies of its genome, A, C and D, one from each
grass that hybridized to make it, so most of its genes exist three times. How
far the copies of a gene have diverged shows which of the three ancestors were
most closely related. We pair up the copies, measure the divergence of every
pair, and draw oat against itself with each pair colored by it.

<Figure caption="Oat against itself over chromosome groups 4, 5 and 7, each gene pair colored by silent-site divergence (dS). Pairs between A and D are darker than pairs with C." src="/img/homoeolog_synteny/oat_ds.png" links="Open this view=homoeolog_synteny/oat_ds" />

## Prerequisites

- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- [jcvi](https://github.com/tanghaibao/jcvi)
- [DIAMOND](https://github.com/bbuchfink/diamond)
- `gffread`, for the CDS and proteins of your own genomes
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse), and
  python3 with [biopython](https://biopython.org/)
- `wget`
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL gffread,diamond,node,jbrowse-cli,jcvi,biopython,python,orthologs2jbrowse -->

```bash
# Debian/Ubuntu
sudo apt install gffread diamond-aligner nodejs python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge gffread diamond nodejs python
# any platform
pip install jcvi biopython git+https://github.com/cmdcolin/orthologs2jbrowse
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL gffread,diamond,node,jbrowse-cli,jcvi,biopython,python,orthologs2jbrowse -->

jcvi compiles C extensions as it installs, which fails on some Python versions.
If `pip install jcvi` fails, `uv venv --python 3.12` followed by
`uv pip install jcvi biopython` gives an interpreter it builds on.

## The data

Oat cultivar Williams
([GCA_951802345.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_951802345.1/)),
assembled and annotated by the PanOat consortium
([Avni et al. 2025](https://doi.org/10.1038/s41586-025-09676-7)), from its
release on [GrainGenes](https://graingenes.org/GG3/PanOat).

The session reads a hosted copy, so you need no files to follow it. The track
configs name local files that the [build script](#reproduce-it-end-to-end)
writes from about 3.3 GB of downloads. For your own genome, start from a GFF3
and a FASTA.

| What it is                                                   | File                                                                                                                                                                                         |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The gene annotation (GFF3 and proteins)                      | [williams.tgz](https://graingenes.org/ggds/graingenes_downloads/panoat/williams.tgz)                                                                                                         |
| The genome each CDS and the chromosome lengths are read from | [230404_williams_pseudomolecules_v1+unanchored_contigs.fasta.gz](https://graingenes.org/GG3/sites/default/files/panoat-fasta/230404_williams_pseudomolecules_v1+unanchored_contigs.fasta.gz) |

## Extract gene positions and proteins {#produce-the-homoeolog-table}

jcvi turns the GFF3 into a BED with one transcript per gene. JBrowse reads the
same BED later to place each gene. GrainGenes names the chromosomes `chr1A`, and
the build script shortens them to `1A` in every file:

<!-- from: scripts/build_oat_homoeologs.sh -->

```bash
python -m jcvi.formats.gff bed --type=mRNA --key=ID \
  --primary_only oat.gff3.gz -o oat.all.bed
# keep the 21 chromosomes; change the pattern to match your names
awk -F'\t' '$1 ~ /^[1-7][ACD]$/' oat.all.bed > oat.bed
```

gffread writes the coding sequence and protein of every transcript, named by the
same GFF3 ID, and a `.fai` index that has the chromosome lengths:

```bash
# -x: the CDS of each transcript; -y: its translation; -S: stops written as *
# gffread reads both inputs uncompressed
gffread -S oat.gff3 -g oat.fa -x oat.cds.fa -y oat.pep
gzip oat.cds.fa
awk -F'\t' '$1 ~ /^[1-7][ACD]$/ {print $1 "\t" $2}' oat.fa.fai > oat.chrom.sizes
```

## Pair the copies with a protein self-alignment

DIAMOND aligns every oat protein against every other, and jcvi keeps a pair only
where its neighbours pair up in the same order. That removes most hits between
members of a gene family:

<!-- from: scripts/build_oat_homoeologs.sh -->

```bash
diamond makedb --in oat.pep -d oat.pep
# over an hour on every core for a genome this size
diamond blastp --threads 14 --query oat.pep --db oat.pep --out oat.oat.last \
  --max-target-seqs 20 --evalue 1e-10 --outfmt 6
# the same prefix twice makes a self-comparison, which reads oat.oat.last
# --no_strip_names: keeps the ids byte-identical to the BED
# --self_remove: discards hits at or above this percent identity, 98 by default;
#   oat's A-D copies sit above that, so this run sets 100
python -m jcvi.compara.catalog ortholog --no_strip_names --dbtype prot \
  --align_soft diamond_blastp --self_remove 100 --no_dotplot oat oat
```

A self-comparison also pairs duplicates within one subgenome, so we keep the
pairs whose chromosomes end in different subgenome letters. Adapt that test to
your chromosome names:

```bash
# oat.bed maps each gene id (column 4) to its chromosome (column 1); the ###
# lines between blocks are skipped, and so are genes off the chromosomes
awk 'NR == FNR {chrom[$4] = $1; next}
  !/^#/ && ($1 in chrom) && ($2 in chrom) &&
  substr(chrom[$1], length(chrom[$1])) != substr(chrom[$2], length(chrom[$2])) {
    print $1 "\t" $2
  }' oat.bed oat.oat.anchors > oat.pairs.tsv
```

Read `oat.oat.anchors` here. jcvi adds looser pairs to `oat.oat.lifted.anchors`,
many of them older duplicates.

## Measure dN and dS on each pair {#dn-and-ds}

A substitution in a coding sequence is synonymous when the codon changes and the
amino acid does not.

- **dS**, the rate at synonymous sites, is close to the mutation rate, so it
  grows with the time since two copies split.
- **dN**, the rate at sites that change the protein, depends on selection too.
- **dN/dS** below 1 means that selection has removed protein changes, as it does
  in most genes. A ratio above 1 suggests selection for change, but a short or
  conserved gene can pass 1 by chance.

`orthologs2jbrowse kaks` aligns each pair as protein, turns the alignment back
into codons, and counts both rates by the Nei-Gojobori method:

<!-- from: scripts/build_oat_homoeologs.sh -->

```bash
# --key record: look each CDS up by its transcript id
# --min-syn-subs: drop pairs with fewer synonymous differences than this, whose
#   dN/dS divides by almost nothing
orthologs2jbrowse kaks oat.pairs.tsv oat.cds.fa.gz \
  --key record --min-syn-subs 3 -o oat.homoeologs.blocks
gzip -kf oat.homoeologs.blocks oat.bed
```

Each row of the table holds two gene ids, dN, dS, the synonymous substitution
count, and the p-value of a Fisher exact test on dN against dS. Read a high
dN/dS together with its p-value: almost none of the oat pairs above 1 have a
p-value below 0.05.

## Load the pairs as a track

The view needs only sequence names and lengths, so the assembly loads from a
file with a name and a length per line:

```json addassembly
{ "name": "oat", "uri": "oat.chrom.sizes" }
```

Both gene columns are oat, so the track names one assembly twice, in
`genomeColumns` and in `assemblyNames`. `attributeColumns` names the columns
after the two gene ids:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "oat_homoeologs",
  "name": "Oat homoeologs (dN/dS)",
  "assemblyNames": ["oat", "oat"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "oat.homoeologs.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "oat", "bedLocation": "oat.bed.gz" },
      { "assemblyName": "oat", "bedLocation": "oat.bed.gz" }
    ],
    "attributeColumns": ["dn", "ds", "syn_subs", "fisher_p"]
  }
}
```

## Color the dotplot by dS {#coloring-by-ds}

Open **Add → Dotplot view**, choose the oat track under **Quick start** and
click **Launch**, which puts oat on both axes. **Color by value → ds**
<!-- menu-path-ok --> on the palette button then colors each pair by dS.

The session below also fixes the two ends of the color ramp, so a color means
the same dS at every zoom:

```json session config=https://jbrowse.org/demos/oat_homoeologs/config.json
{
  "defaultSession": {
    "name": "Oat homoeologs by dS",
    "views": [
      {
        "type": "DotplotView",
        "views": [
          {
            "assembly": "oat",
            "regions": ["4A", "4C", "4D", "5A", "5C", "5D", "7A", "7C", "7D"]
          },
          {
            "assembly": "oat",
            "regions": ["4A", "4C", "4D", "5A", "5C", "5D", "7A", "7C", "7D"]
          }
        ],
        "tracks": ["oat_homoeologs"],
        "encoding": {
          "color": {
            "field": "ds",
            "scale": { "domainMin": 0, "domainMax": 0.25 },
            "legend": { "title": "dS" }
          }
        }
      }
    ]
  }
}
```

The session draws the figure at the top of the page. The A and D copies of a
gene have a lower dS than either has with the C copy, so the A and D ancestors
split more recently. Many segments sit away from the diagonal of their group,
more often in pairs with C, where a piece of one chromosome has moved to
another.

**dN/dS** in the same submenu colors each pair by the ratio, and hovering over a
pair shows its dN, dS, substitution count and p-value.

## Compare two species the same way

For the ratio between two species, make a BED, CDS and proteins for each as
above, then give DIAMOND and jcvi one proteome and one BED each. The query is
the first species jcvi names, and reversing them ends the run with
`A total of 0 anchor was found`:

```bash
diamond makedb --in genomeB.pep -d genomeB.pep
diamond blastp --query genomeA.pep --db genomeB.pep \
  --out genomeA.genomeB.last --max-target-seqs 20 --evalue 1e-10 --outfmt 6
python -m jcvi.compara.catalog ortholog --no_strip_names --dbtype prot \
  --align_soft diamond_blastp --no_dotplot genomeA genomeB
awk '!/^#/ && NF >= 2 {print $1 "\t" $2}' genomeA.genomeB.anchors > pairs.tsv
cat genomeA.cds.fa genomeB.cds.fa > both.cds.fa
# true orthologs share one divergence time, so their dS values cluster; --max-ds
# drops pairs far above the cluster, which are older duplicates
orthologs2jbrowse kaks pairs.tsv both.cds.fa \
  --key record --min-syn-subs 3 --max-ds 0.3 -o genomeA_genomeB.blocks
gzip -kf genomeA_genomeB.blocks genomeA.bed genomeB.bed
```

Load an assembly for each genome, from its FASTA or its chromosome sizes, then
the table as a track whose columns name the two:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "genomeA_genomeB",
  "name": "Genome A / genome B orthologs (dN/dS)",
  "assemblyNames": ["genomeA", "genomeB"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "genomeA_genomeB.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "genomeA", "bedLocation": "genomeA.bed.gz" },
      { "assemblyName": "genomeB", "bedLocation": "genomeB.bed.gz" }
    ],
    "attributeColumns": ["dn", "ds", "syn_subs", "fisher_p"]
  }
}
```

NCBI names the sequences of its CDS FASTA by protein accession (`XP_`, `NP_`)
and a BED from its GFF3 uses transcripts (`XM_`, `NM_`), so cut the CDS from the
genome with gffread as above. Two species need enough divergence to measure: for
human against chimpanzee, dS is near zero in most genes.

## Reproduce it end to end

[`build_oat_homoeologs.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_oat_homoeologs.sh)
runs everything above and writes a `config.json` with the assembly, the track
and a dotplot session of all 21 chromosomes, colored by dN/dS:

- Cut each transcript's CDS out of the genome (in Python, where the page uses
  gffread), turn the GFF3 into a BED of one transcript per gene on the 21
  chromosomes, and translate the CDS.
- Align the proteome against itself with DIAMOND and chain the hits with jcvi,
  with `--self_remove 100` so the A-D copies are kept.
- Keep the pairs whose two genes sit on different subgenomes, and measure dN and
  dS on each.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_oat_homoeologs.sh
bash build_oat_homoeologs.sh
npx --yes serve oat_homoeologs_build/jbrowse2  # then open the printed URL
```

## See also

- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/tutorials/hg002_haplotypes)

## Citations

- Avni et al. (2025).
  [A pangenome and pantranscriptome of hexaploid oat](https://doi.org/10.1038/s41586-025-09676-7)
- Nei and Gojobori (1986).
  [Simple methods for estimating the numbers of synonymous and nonsynonymous nucleotide substitutions](https://doi.org/10.1093/oxfordjournals.molbev.a040410)
- Tang et al. (2024).
  [jcvi: A versatile toolkit for comparative genomics analysis](https://doi.org/10.1002/imt2.211)
