---
title: Selection pressure between two genomes (dN/dS)
sidebar_label: Synteny (dN/dS)
description:
  Color an ortholog track by the ratio of non-synonymous to synonymous
  substitution, and read selection pressure off a gene neighborhood
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

The ratio of non-synonymous to synonymous substitution rates, dN/dS, measures
the selection pressure on a protein-coding gene between two species. We:

- build a human against rhesus macaque ortholog table with jcvi, and measure dN
  and dS on every pair with `orthologs2jbrowse kaks`
- load both genomes and genes, and the table as a synteny track
- color each ortholog link by the ratio
- open the lysozyme (_LYZ_) neighborhood on human chromosome 12

## Prerequisites

- a JBrowse to open the files in: [Desktop](/docs/quickstart_desktop) takes a
  local file by path, [Web](/docs/quickstart_web) through **Add track**
- [jcvi](https://github.com/tanghaibao/jcvi)
- [DIAMOND](https://github.com/bbuchfink/diamond)
- `gffread`, for the CDS and proteins of your own genomes
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse), and
  python3 with [biopython](https://biopython.org/)
- htslib (`bgzip`, `tabix`)
- the
  [NCBI datasets CLI](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/command-line-tools/download-and-install/)
- `node`, for the [JBrowse CLI](/docs/cli)

jcvi compiles C extensions at install time, and the compile fails on some Python
versions. If `pip install jcvi` fails, `uv venv --python 3.12` followed by
`uv pip install jcvi biopython` gives an interpreter it builds on.

<!-- BEGIN GENERATED TUTORIAL_INSTALL gffread,htslib,diamond,datasets,node,jbrowse-cli,jcvi,biopython,python,orthologs2jbrowse -->

```bash
# Debian/Ubuntu
sudo apt install gffread tabix diamond-aligner nodejs python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge gffread htslib diamond \
  ncbi-datasets-cli nodejs python
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install jcvi biopython git+https://github.com/cmdcolin/orthologs2jbrowse
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL gffread,htslib,diamond,datasets,node,jbrowse-cli,jcvi,biopython,python,orthologs2jbrowse -->

## The data

Each genome is an NCBI RefSeq assembly, and the script fetches its GFF3, CDS
FASTA and sequence report together with `datasets download genome accession`.

You don't need these files to follow the session at the end of the page, which
reads a hosted copy. The track configs before it name local files that the
[build script](#reproduce-it-end-to-end) writes, so run it first (it needs about
3 GB of memory), or follow
[the same steps](#producing-the-human-rhesus-ortholog-table-and-its-rates) on a
GFF3 and a CDS FASTA per genome of your own.

| What it is                   | File                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| Human, GRCh38.p14            | [GCF_000001405.40](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000001405.40/) |
| Rhesus macaque, T2T-MMU8v2.0 | [GCF_049350105.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_049350105.2/)   |

## Produce the human-rhesus ortholog table and its rates {#producing-the-human-rhesus-ortholog-table-and-its-rates}

A coding substitution is synonymous (the codon changes, the amino acid does not)
or non-synonymous.

- **dS** is the synonymous rate. Selection acts weakly on synonymous changes, so
  dS approximates the mutation rate.
- **dN** is the non-synonymous rate, which reflects the selection acting on
  those changes.
- **dN/dS below 1** indicates purifying selection, where most genes sit, and a
  ratio **above 1** suggests positive selection, if enough substitutions stand
  behind it: a short or conserved gene can pass 1 by chance.

dS has to be large enough to estimate and small enough not to saturate. Rhesus
macaque sits in that window against human.[^chimp]

### Call human-rhesus orthologs with jcvi

jcvi takes a BED and a proteome per genome under one set of ids. The BED comes
from the GFF3, one transcript per gene on the assembled chromosomes, and the
adapter reads the same file. jcvi writes one from any GFF3:

```bash
# --primary_only keeps one mRNA per gene; --key=ID names it by its GFF3 ID,
# which every GFF3 has
python -m jcvi.formats.gff bed --type=mRNA --key=ID \
  --primary_only human.gff3 -o human.bed
```

gffread cuts the CDS and the protein of every transcript out of the genome under
the same IDs:

```bash
# -x: the CDS of each transcript; -y: its translation; -S: stops written as *
# gffread reads both inputs uncompressed
gffread -S human.gff3 -g human.fa -x human.cds.fa -y human.pep
```

Run both for each genome, naming the files for it.

The [end-to-end script](#reproduce-it-end-to-end) skips those commands and does
the work for each NCBI download in Python, keeping each protein-coding gene's
longest-CDS mRNA under its RefSeq accession, renaming each chromosome to the
sequence report's name, and translating each CDS into `human.pep` and
`rhesus.pep` under the same ids. DIAMOND aligns human against rhesus, and jcvi
chains the hits:

<!-- from: scripts/build_primate_selection.sh -->

```bash
diamond makedb --in rhesus.pep -d rhesus.pep
# set --threads to your core count
diamond blastp --threads 14 --query human.pep --db rhesus.pep \
  --out human.rhesus.last --max-target-seqs 20 --evalue 1e-10 --outfmt 6
python -m jcvi.compara.catalog ortholog --no_strip_names --dbtype prot \
  --align_soft diamond_blastp --no_dotplot human rhesus
```

Two input mistakes leave jcvi with no orthologs:

- the alignment file has to be **query = the first species, subject = the
  second**. Reversed, jcvi looks up every id in the wrong BED and the run ends
  with `A total of 0 anchor was found`
- NCBI's CDS FASTA is keyed on the **protein** accession (`XP_`, `NP_`) and the
  BED on the transcript (`XM_`, `NM_`), so nothing matches until the two are
  joined. A CDS row in the GFF3 has both, and the script joins on it

### Measure dN and dS on each pair {#dn-and-ds}

The pair list is the two gene columns of `human.rhesus.anchors`. The script
skips `human.rhesus.lifted.anchors`, where jcvi adds extra pairs recruited near
an established syntenic block, and keeps the chained pairs.

<!-- from: scripts/build_primate_selection.sh -->

```bash
# skip the ### lines that separate blocks
awk '!/^#/ && NF >= 2 {print $1 "\t" $2}' human.rhesus.anchors > pairs.tsv
# one CDS file for both genomes, whose RefSeq accessions are distinct
cat human.cds.fa rhesus.cds.fa > both.cds.fa
```

<!-- from: scripts/build_primate_selection.sh -->

```bash
# true orthologs share one divergence time, so their dS values cluster; a pair
# well above the cluster is a paralog the aligner preferred
# --max-ds drops every pair whose dS exceeds its value
# a table sorted by dN/dS tops out in pairs with almost nothing to divide by
# --min-syn-subs drops every pair with fewer synonymous differences than its
# value
orthologs2jbrowse kaks pairs.tsv both.cds.fa \
  --key record --min-syn-subs 3 --max-ds 0.3 -o primate.blocks
gzip -kf primate.blocks human.bed rhesus.bed
```

[`orthologs2jbrowse kaks`](https://github.com/cmdcolin/orthologs2jbrowse) aligns
each pair as protein, back-translates to codons so that nothing shifts frame,
and runs Nei-Gojobori.

Every row also has that count and a two-sided Fisher exact p, the test
[MEGA](https://www.megasoftware.net/web_help_12/Analysis_Preferences_Fisher_s_Exact_Test.htm)
prescribes for small substitution counts. The track config below lists both in
`attributeColumns`, so clicking a link shows the evidence behind its color.

## Load the human and rhesus genomes and genes

A gene-level synteny view needs only sequence names and lengths, so each
assembly is a `.chrom.sizes` file (a name and a length per line) that the script
writes from the sequence report. We load human here and rhesus the same way
under the name `rhesus`:

```json addassembly
{ "name": "human", "uri": "human.chrom.sizes" }
```

The view draws each panel's genes from a track on that panel's assembly. The
script writes `human.genes.gff3.gz` and `rhesus.genes.gff3.gz`, bgzipped and
CSI-indexed. For your own annotation the GFF3 needs the same refNames as the
assembly, and the track needs a sorted, bgzipped, indexed copy:

```bash
jbrowse sort-gff genes.gff3 | bgzip > genes.gff3.gz
tabix -C -p gff genes.gff3.gz
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "human_genes",
  "name": "human genes",
  "assemblyNames": ["human"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "human.genes.gff3.gz",
    "csi": true
  }
}
```

Add the rhesus track the same way, with `rhesus_genes` under `rhesus`.

## Load the ortholog table as a synteny track

`primate.blocks` lists each pair's two gene ids, then dN, dS, the synonymous
substitution count and the Fisher p, the `.blocks` format
[`MCScanBlocksAdapter`](/docs/config_guides/synteny_track) reads.
`attributeColumns` names the columns after the two gene columns, and the detail
panel lists each as a feature attribute:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "primate_orthologs",
  "name": "Human / rhesus orthologs (dN/dS)",
  "assemblyNames": ["human", "rhesus"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "primate.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "human", "bedLocation": "human.bed.gz" },
      { "assemblyName": "rhesus", "bedLocation": "rhesus.bed.gz" }
    ],
    "attributeColumns": ["dn", "ds", "syn_subs", "fisher_p"]
  }
}
```

**Color by value → dN/dS** in the palette button menu sets the view's
`encoding.color`, a color scale that reads `dn` and `ds`, on a ramp with 1 at
the middle and 2 at the top.

Two view settings matter for a view this sparse:

- **Opacity** on the sliders button in the view header sets `encoding.opacity`,
  which starts low for whole-genome views where ribbons overlap, and at 0.95 the
  color shows unfaded.
- **Curved lines** on the same menu sets `mark: { interpolate: 'bump' }`, which
  separates stacked neighbours.

## Open the LYZ neighborhood colored by dN/dS

The session below opens, from the hosted copy, the stretch around lysozyme
(_LYZ_) on human chromosome 12 where gene order matches rhesus, colored by
dN/dS. The build script's default session is the same view.

```json session config=https://jbrowse.org/demos/primate_selection/config.json
{
  "defaultSession": {
    "name": "Selection pressure across a primate gene neighbourhood",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          {
            "assembly": "human",
            "loc": "12:67,835,000-70,835,000",
            "tracks": ["human_genes"]
          },
          {
            "assembly": "rhesus",
            "loc": "11:74,978,000-77,959,000",
            "tracks": ["rhesus_genes"]
          }
        ],
        "tracks": [["primate_orthologs"]],
        "encoding": { "color": "dnds", "opacity": 0.95 },
        "mark": { "interpolate": "bump" }
      }
    ]
  }
}
```

<Figure caption="The session zoomed to 600 kb around LYZ, each ribbon an ortholog pair colored by dN/dS. LYZ is the one orange ribbon among blue neighbours." src="/img/selection_pressure/lysozyme.png" />

Messier and Stewart (1997) found an adaptive episode in lysozyme on the lineage
leading to the common ancestor of the hominoids. This one pair is weak evidence
of it: _LYZ_'s dN/dS of 1.56 rests on 3.5 synonymous changes, and its Fisher p
is 0.80.

Click a ribbon for its synonymous count and Fisher p in the detail panel.

## Reproduce it end to end

[`build_primate_selection.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_primate_selection.sh)
runs everything above and writes a `config.json` with both assemblies, both gene
tracks, the ortholog track and a session opening the locus:

- download each genome's annotation from NCBI, and turn it into a BED, a CDS
  file and a proteome keyed on one transcript per gene
- align human against rhesus with DIAMOND and chain the hits with jcvi, keeping
  the chained anchors and not the lifted ones
- measure dN and dS on each pair, dropping pairs with too few synonymous
  differences or a dS far above the cluster
- print dN/dS and dS for every pair around _LYZ_, and write the config

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_primate_selection.sh
bash build_primate_selection.sh
npx --yes serve primate_selection_build/jbrowse2  # then open the printed URL
```

## See also

- [](/docs/tutorials/homoeolog_synteny)
- [](/docs/tutorials/multiway_synteny_grape_peach_cacao)
- [](/docs/tutorials/mcscan_synteny_grape_peach)

## Citations

- Messier and Stewart (1997).
  [Episodic adaptive evolution of primate lysozymes](https://doi.org/10.1038/385151a0)
- Nei and Gojobori (1986).
  [Simple methods for estimating the numbers of synonymous and nonsynonymous nucleotide substitutions](https://doi.org/10.1093/oxfordjournals.molbev.a040410)
- Tang et al. (2024).
  [jcvi: A versatile toolkit for comparative genomics analysis](https://doi.org/10.1002/imt2.211)

[^chimp]: Against chimpanzee, dS is near zero for most genes.
