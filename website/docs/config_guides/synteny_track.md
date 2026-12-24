---
title: Synteny track
description: Synteny track config for dotplot and linear synteny views
guide_category: Track types
---

A `SyntenyTrack` pairs two assemblies from an alignment file and draws in both
the dotplot and linear synteny views. Pick the adapter by alignment format (PAF
for minimap2). `assemblyNames` is `[query, target]`, the reverse of the order
minimap2 takes its inputs.

## Choosing an adapter

<!-- BEGIN GENERATED FILE_TYPES synteny -->

<!-- prettier-ignore -->
| Format | Adapter | Track type | Notes |
| --- | --- | --- | --- |
| BLAST tabular | [](/docs/config/blasttabularadapter) | [](/docs/config/syntenytrack) |  |
| Chain (UCSC liftOver / lastz) | [](/docs/config/chainadapter) | [](/docs/config/syntenytrack) |  |
| Delta (MUMmer / nucmer) | [](/docs/config/deltaadapter) | [](/docs/config/syntenytrack) |  |
| Indexed PAF (PIF) | [](/docs/config/pifadapter) | [](/docs/config/syntenytrack) | Built by `jbrowse make-pif`; fetches only the visible region |
| MashMap | [](/docs/config/mashmapadapter) | [](/docs/config/syntenytrack) |  |
| MCScan anchors | [](/docs/config/mcscananchorsadapter) | [](/docs/config/syntenytrack) | Gene-level synteny; also needs one BED per assembly |
| MCScan blocks | [](/docs/config/mcscanblocksadapter) | [](/docs/config/syntenytrack) | Multi-genome, reference-anchored; also needs one BED per genome column |
| MCScan simple anchors | [](/docs/config/mcscansimpleanchorsadapter) | [](/docs/config/syntenytrack) | Gene-level synteny; also needs one BED per assembly |
| PAF | [](/docs/config/pafadapter) | [](/docs/config/syntenytrack) | Loaded entirely into memory; convert to PIF for large alignments |
| Several pairwise alignments sharing one genome | [](/docs/config/multipairwisesyntenyadapter) | [](/docs/config/syntenytrack) | One anchor genome aligned to each of N others, as N pairwise files |

<!-- END GENERATED FILE_TYPES synteny -->

### Which tutorial fits your file {#tutorial-by-file}

<!-- The tutorials landing page puts each row on its card (src/lib/tutorial-by-file.ts) -->

| You have                                               | Tutorial                                              |
| ------------------------------------------------------ | ----------------------------------------------------- |
| Genome assemblies of one species, or a PAF or delta    | [](/docs/tutorials/synteny_visualization)             |
| Genome assemblies of distant species, with annotations | [](/docs/tutorials/mcscan_synteny_grape_peach)        |
| Both haplotypes of one genome                          | [](/docs/tutorials/hg002_haplotypes)                  |
| UCSC or Cactus chains, or a Cactus HAL                 | [](/docs/tutorials/hg38_vertebrates_synteny)          |
| SyRI output                                            | [](/docs/tutorials/syri_synteny)                      |
| MCScan `.anchors` or `.blocks`, or MCScanX output      | [](/docs/tutorials/mcscan_synteny_grape_peach)        |
| OrthoFinder results, or a protein FASTA per genome     | [](/docs/tutorials/orthofinder_synteny)               |
| A list of matching genes from anywhere else            | [](/docs/tutorials/brassica_ancestral_blocks_synteny) |
| RefSeq annotations and no alignment                    | [](/docs/tutorials/primate_orthologs_synteny)         |
| Annotations that give a gene the same id               | [](/docs/tutorials/pangenome_arabidopsis_genes)       |
| An odp `.rbh` table                                    | [](/docs/tutorials/odp_linkage_groups_synteny)        |
| One polyploid genome                                   | [](/docs/tutorials/homoeolog_synteny)                 |
| No file, and published genomes to compare              | [](/docs/tutorials/genomes_synteny)                   |

## Alignment format glossary

Every format records which stretch of one genome matches which stretch of the
other. The **query** and **target** roles and the **CIGAR** are shared across
them, and
[query, target, and CIGAR](/docs/user_guides/linear_synteny_view#query-target-and-cigar)
explains them.

- **PAF** a plain text table, one row per matching region, from minimap2, wfmash
  and most modern aligners
- **PIF** JBrowse's indexed PAF, made with
  [`jbrowse make-pif`](/docs/cli#jbrowse-make-pif). The browser fetches only the
  region on screen, which makes a whole-genome alignment usable
- **pairwise vs multi-genome** a pairwise file compares two genomes. A
  multi-genome file holds many, aligned all-vs-all or each against one
  reference, which lets a linear synteny view stack more than two rows. Its
  sequence names have a [PanSN](https://github.com/pangenome/PanSN-spec) prefix
  (`sample#haplotype#contig`, e.g. `K12#1#chr`) so the adapter can tell which
  genome each row belongs to; `make-pif` passes names through unchanged, so the
  naming comes first
  ([aligning every strain in one run](/docs/tutorials/synteny_visualization#align-every-strain-in-one-run))
- **chain** UCSC's format, from lastz and liftOver. Prefer `*.over.chain.gz` or
  `*.rbest.chain.gz` over a raw `*.all.chain.gz`, which also holds every match
  driven by repeats and gene copies and fills the view with clutter
- **delta** MUMmer and nucmer's format
- **BLAST tabular** BLAST's `-outfmt 6`, one row per high-scoring pair
- **MashMap** the approximate mapper's output: where long segments correspond,
  with no base-by-base alignment
- **anchors** MCScan's gene-level format, which pairs matching genes by name.
  Small files that still find synteny between distant species, with no
  base-by-base detail; the adapters need a BED per genome to place the genes.
  `.anchors.simple` collapses each run of anchors into one block, and **blocks**
  is MCScan's multi-genome table, one column per genome anchored to a reference
  column

## Quick start: PAF from minimap2

```bash
minimap2 -cx asm20 target.fa query.fa > alignment.paf
```

`asm5`, `asm10` and `asm20` suit about 0.1%, 1% and 5% divergence. Measure it
before choosing: align one chromosome with `asm20` and read the `de:f` tag,
minimap2's per-alignment divergence. D. simulans against D. mauritiana, sister
species, reads 2.4%, and `asm5` splits their largest chromosome into thousands
of records where `asm20` gives a few hundred.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "alignment",
  "assemblyNames": ["query", "target"],
  "name": "alignment",
  "adapter": {
    "type": "PAFAdapter",
    "uri": "alignment.paf",
    "queryAssembly": "query",
    "targetAssembly": "target"
  }
}
```

Opened from **Quick start**, a linear synteny view has the query on the top row
and the target on the bottom one, and a dotplot has the target on its horizontal
axis and the query on the vertical one.

<Figure src="/img/config_guides/synteny_paf.png" caption="A peach-to-grape PAF in a linear synteny view, peach as the query on the top row and grape as the target below, each over its gene track. Ribbons are colored by strand."/>

<!-- BEGIN GENERATED GOTCHA PAFAdapter -->

:::caution Gotcha

`assemblyNames` is `[query, target]`, which is the **reverse** of the order
minimap2 and nucmer take their inputs (`minimap2 target.fa query.fa`). Getting
it backwards draws every alignment against the wrong assembly, and the adapter
raises no error. Set the named `queryAssembly` and `targetAssembly` fields
instead and the ordering can't be misread.

:::

:::caution Gotcha

Two assemblies with no `assemblyNameToPanSN` read by column, even from PanSN
names, as a two-genome pggb file needs. To read a two-genome PanSN file by name,
set `assemblyNameToPanSN`, e.g. `{ grape: 'grape', peach: 'peach' }`.

:::

:::caution Gotcha

A file read by name strips the PanSN prefix, so an assembly whose own refNames
keep it (`HG002#1#chr1`) draws nothing. Give that assembly `refNameAliases`
naming `chr1` as an alias of `HG002#1#chr1`.

:::

<!-- END GENERATED GOTCHA PAFAdapter -->

## Adapter reference

Each adapter's config page lists its slots. Across all of them:

- **`assemblyNames` on a pairwise adapter** is exactly `[query, target]`. Most
  also take `queryAssembly`/`targetAssembly`, which cannot be read in the wrong
  order; the MCScan anchors adapters take only `assemblyNames`. A PanSN-named
  PAF or PIF listing three or more genomes, or setting `assemblyNameToPanSN`,
  takes them in any order, and on `MCScanBlocksAdapter` it is an optional
  narrowing of `genomeColumns` rather than an ordered pair
- **Every adapter except `PIFAdapter` reads the whole file into memory.**
  Convert a large alignment to PIF and use `PIFAdapter`;
  `MultiPairwiseSyntenyAdapter` reads no file itself and inherits whichever
  behaviour its children have
- **Whole-file adapters take gzip; indexed adapters need bgzip.** A whole-file
  adapter takes plain `gzip`, so `.paf.gz` works with no index. The two indexed
  adapters need bgzip plus a tabix index, as `jbrowse make-pif` writes; a plain
  `gzip` file has no blocks to seek into and fails outright. `csi: true` selects
  a `.csi` index over `.tbi`
- **The MCScan anchors adapters take one BED per assembly** (`bed1`, `bed2`),
  intermediate outputs of the
  [MCScan workflow](<https://github.com/tanghaibao/jcvi/wiki/MCscan-(Python-version)>).
  `MCScanBlocksAdapter` describes N genomes, so each of its `genomeColumns`
  entries names a column's genome and its `bedLocation`, in the table's column
  order
- **A BED row's ribbon spans its coding region where the row has one**: columns
  7–8 (`thickStart`/`thickEnd`) when they span anything, columns 2–3 otherwise.
  A gene span takes in every UTR isoform, which can reach over a neighboring
  gene

### Gene id matching in the MCScan adapters {#gene-ids-are-the-join-in-the-mcscan-adapters}

The MCScan adapters place a feature by looking its gene id up in a BED, so the
two files have to agree on those ids byte for byte.

<!-- BEGIN GENERATED GOTCHA MCScanAnchorsAdapter -->

:::caution Gotcha

The anchors file has no coordinates: the adapter places a gene by matching its
id against column 4 of a BED, byte for byte. A row naming a gene neither BED has
is dropped, so a partial mismatch draws fewer ribbons than the file holds rather
than erroring, and only a file where no row resolves fails the track. Ids get
mangled by isoform suffixes, by BLAST truncating a FASTA header at the first
space, and by jcvi stripping suffixes unless run with `--no_strip_names`. BED
column 1 has to match the assembly's reference sequence names too, and a name
the assembly does not have draws nothing at all.

:::

<!-- END GENERATED GOTCHA MCScanAnchorsAdapter -->

<!-- BEGIN GENERATED GOTCHA MCScanSimpleAnchorsAdapter -->

:::caution Gotcha

A block row names four genes, the first and last on each side, and the adapter
places all four by matching column 4 of a BED byte for byte. A row with any of
the four missing is dropped, so a partial mismatch draws fewer blocks than the
file holds rather than erroring, and only a file where no row resolves fails the
track. Ids get mangled by isoform suffixes and by jcvi stripping suffixes unless
run with `--no_strip_names`. BED column 1 has to match the assembly's reference
sequence names too, and a name the assembly does not have draws nothing at all.

:::

<!-- END GENERATED GOTCHA MCScanSimpleAnchorsAdapter -->

<!-- BEGIN GENERATED GOTCHA MCScanBlocksAdapter -->

:::caution Gotcha

`genomeColumns` is positional against the table's own columns, which is not
necessarily the order `assemblyNames` lists or the order the genomes were given
to whatever wrote the table. Get it wrong and every gene is looked up in another
genome's BED; the track fails with the column order named, rather than drawing
empty. The table has no coordinates, so the adapter places each gene by matching
its id against column 4 of its column's BED, byte for byte. One column whose BED
places none of its ids fails the track naming that column, since the rest still
resolve and only the bands touching that genome would have been empty. BED
column 1 has to match the assembly's reference sequence names, which is the one
mismatch that still draws nothing rather than erroring.

:::

<!-- END GENERATED GOTCHA MCScanBlocksAdapter -->

The [MCScan anchors](/docs/tutorials/mcscan_synteny_grape_peach) and
[OrthoFinder orthogroups](/docs/tutorials/orthofinder_synteny) tutorials build
these files and check the ids before loading anything.

### Coloring MCScan gene pairs by block {#block-fields}

A `.anchors` file separates its blocks with `###` lines, and
`MCScanAnchorsAdapter` puts two fields on every gene pair from them: `block`,
the block the pair belongs to, and `blockSpan`, the number of genes that block
spans on its shorter side. Both appear under **Color by value**. `blockSpan` is
the size `screen --minspan=30` tests, so a filter on it leaves the pairs of the
blocks in `.anchors.simple`:

```json session config=https://jbrowse.org/demos/grape_peach_cacao/config.json
{
  "defaultSession": {
    "name": "Peach against grape chr8, by block",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "GCF_000346465.2",
        "loc": "chrG7:8,400,000-15,200,000",
        "tracks": [
          {
            "trackId": "grape_peach_anchors",
            "type": "MultiWaySyntenyDisplay",
            "rows": { "kept": ["{GCF_030704535.1}chr8"] },
            "ribbons": {
              "encoding": { "color": "block", "opacity": 0.6 },
              "filter": [{ "field": "blockSpan", "gte": 30 }]
            },
            "height": 300
          }
        ]
      }
    ]
  }
}
```

<Figure src="/img/mcscan_synteny/blocks.png" links="By strand=mcscan_synteny/blocks_by_strand,By block=mcscan_synteny/blocks_by_block" caption="Peach chrG7 against grape chr8. Top: gene pairs colored by strand, which mixes inside a block. Bottom: one color per block." />

### PanSN depth: sample or haplotype

`PAFAdapter` and `PIFAdapter` match a JBrowse assembly to PAF records by the
PanSN prefix on each sequence name, assuming the assembly name is the sample
name. Where the two differ, `assemblyNameToPanSN` maps one to the other, and the
prefix may name a whole sample (`grape`) or a single haplotype (`grape#1`):

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_haps_ava",
  "name": "Grape/peach haplotypes all-vs-all",
  "assemblyNames": ["grape_hap1", "grape_hap2", "peach_hap1", "peach_hap2"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "all_vs_all.paf",
    "assemblyNames": ["grape_hap1", "grape_hap2", "peach_hap1", "peach_hap2"],
    "assemblyNameToPanSN": {
      "grape_hap1": "grape#1",
      "grape_hap2": "grape#2",
      "peach_hap1": "peach#1",
      "peach_hap2": "peach#2"
    }
  }
}
```

- **Mapping to `grape`** makes the sample one assembly, and an alignment between
  its haplotypes then reads as paralogy
- **Mapping to `grape#1`** puts each haplotype in a separate row, so hap1
  against hap2 becomes a synteny band, kept even where the two are identical.
  Only a true self-diagonal, one PanSN sequence against itself at the same
  coordinates, is dropped
- **A prefix matches only at a `#` boundary**, so `grape` cannot pick up
  `grapefruit#1#chr1`, and mates are labelled at the depth you listed

## Three or more genomes

One `SyntenyTrack` naming every genome draws them as rows of a linear synteny
view, or as [](/docs/config/multiwaysyntenydisplay): one lane per genome under a
linear genome view, whose own assembly is the anchor on top. Three kinds of
input feed it, each shown below with a `displays` entry that opens the track as
lanes. For every one:

- **Declare every lane's genome as an assembly.** A lane whose genome the
  session lacks still draws from the alignment, but shows no gene models, and on
  an all-vs-all PAF its gutters stay empty and name the assembly to add
- **The first `displays` entry the view draws is the one the track opens as.**
  Without the entry, a linear genome view opens the track as
  [](/docs/config/lgvsyntenydisplay), and **Display types → Multi-way synteny
  display** in the track menu switches it. A `displayDefaults.type` routes
  settings to a display, and leaves the one the track opens as unchanged
- **Each lane draws gene models from a gene track on its assembly** (GFF3, GTF,
  BigBed or BED);
  [`laneGeneTracks`](/docs/config/multiwaysyntenydisplay#slot-lanegenetracks)
  picks one where an assembly has several

Which lanes each kind's ribbons join, and the lane menus, are in the
[multi-way synteny display guide](/docs/user_guides/multiway_synteny_display);
the display's `rows` config is in
[grouping and lane order](/docs/config_guides/grouping_and_ordering#multiway-synteny).

### From an ortholog table

An MCScan `.blocks` table, or another tool's output
[converted to one](#building-a-table-for-mcscanblocksadapter), with a BED per
genome:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_cacao_orthologs",
  "name": "Grape, peach and cacao orthologs",
  "assemblyNames": ["grape", "peach", "cacao"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "grape.blocks",
    "genomeColumns": [
      { "assemblyName": "grape", "bedLocation": "grape.bed" },
      { "assemblyName": "peach", "bedLocation": "peach.bed" },
      { "assemblyName": "cacao", "bedLocation": "cacao.bed" }
    ]
  },
  "displays": [{ "type": "MultiWaySyntenyDisplay" }]
}
```

- `genomeColumns` names the table's columns in file order, each with its genome
  and its BED
- [Gene id matching](#gene-ids-are-the-join-in-the-mcscan-adapters) covers the
  ids a BED has to share with the table

<Figure src="/img/config_guides/synteny_blocks_lanes.png" caption="The grape, peach and cacao ortholog table opened as lanes under grape's gene track. A ribbon joins an ortholog pair in adjacent lanes."/>

### From pairwise alignments against one genome

One PAF, PIF, chain or delta file per genome, each aligned to the same
reference:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_vs_others",
  "name": "Grape vs peach and cacao",
  "assemblyNames": ["grape", "peach", "cacao"],
  "adapter": {
    "type": "MultiPairwiseSyntenyAdapter",
    "subadapters": [
      {
        "type": "PAFAdapter",
        "uri": "peach_on_grape.paf",
        "assemblyNames": ["peach", "grape"]
      },
      {
        "type": "PAFAdapter",
        "uri": "cacao_on_grape.paf",
        "assemblyNames": ["cacao", "grape"]
      }
    ]
  },
  "displays": [{ "type": "MultiWaySyntenyDisplay" }]
}
```

- Each child's `assemblyNames` is `[query, target]`:
  `minimap2 -cx asm20 grape.fa peach.fa` writes peach as the query, so its child
  reads `["peach", "grape"]`
- The reference is the one genome every child names. Open the view on it, and
  each lane draws against it
- A large alignment goes in a `PIFAdapter` child, built with `jbrowse make-pif`;
  [stacking UCSC liftOver chains](/docs/tutorials/hg38_vertebrates_synteny#composing-the-chains-into-one-track)
  composes one such track

### From one multi-genome PAF

One file holding every genome, all-vs-all or each against one reference, its
sequence names PanSN-prefixed (`peach#1#chr1`), indexed with
`jbrowse make-pif all.paf`:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_cacao_pangenome",
  "name": "Grape, peach and cacao alignments",
  "assemblyNames": ["grape", "peach", "cacao"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "all.pif.gz"
  },
  "displays": [{ "type": "MultiWaySyntenyDisplay" }]
}
```

- Each PanSN sample must match an assembly name;
  [PanSN depth](#pansn-depth-sample-or-haplotype) maps names that differ, and
  lists each haplotype where `grape#1` and `grape#2` should be separate lanes
- A file aligning each genome to one reference needs the indexed form, which
  reads the reference from the index. `PAFAdapter` reads it as all-vs-all and
  draws only the gutters touching the reference
- An unindexed all-vs-all file loads in `PAFAdapter` with `uri` pointing at the
  `.paf`

## Building a table for MCScanBlocksAdapter

`MCScanBlocksAdapter` needs two inputs:

- a tab-delimited table, one row per orthogroup and one column per genome, each
  cell holding a single gene id (`.` or an empty cell for no ortholog)
- one BED per column whose fourth field holds those same gene ids

A second copy of a gene goes in one of two places:

- a repeated row, `grape02 peach02a` then `grape02 peach02b`, as
  `orthologs2jbrowse orthofinder` writes
- a second column for the same genome, as `mcscan --iter=2` writes. Name that
  column `peach` in `genomeColumns` too, with the same BED; the track's
  `assemblyNames` still lists peach once

[The grape, peach and cacao tutorial](/docs/tutorials/mcscan_synteny_grape_peach#producing-the-data)
builds the table and the BEDs with jcvi.
[orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse) converts the
output of other tools, one command per tool:

```bash
pip install git+https://github.com/cmdcolin/orthologs2jbrowse
```

### From MCScanX {#from-mcscanx}

[MCScanX](https://github.com/wyp1125/MCScanX) writes one `.collinearity` file
that holds every block, within and between species, and tells genomes apart by a
two-letter tag on each chromosome name. With two species,
`orthologs2jbrowse mcscanx` splits it into the `.anchors`, `.anchors.simple` and
BED files that
[the MCScan tutorial](/docs/tutorials/mcscan_synteny_grape_peach#loading-both-tracks)
loads:

```bash
# --species order is the anchors column order, so it is the track's
# assemblyNames order too
orthologs2jbrowse mcscanx --gff xyz.gff --collinearity xyz.collinearity \
  --species vv=grape --species pp=peach --strand-gff3 peach=peach.gff3.gz
```

- `--strand-gff3 peach=peach.gff3.gz` takes each gene's strand from the
  annotation, so an inverted pair is drawn as inverted
- `--chr-prefix peach=chrG` prepends to the sequence names, and `--keep-chr-tag`
  keeps MCScanX's tag, which is stripped by default (`vv1` becomes `1`)
- `--fai peach=peach.fa.fai` checks the sequence names against the assembly,
  since JBrowse draws nothing on a name it does not know

With a single species the converter keeps the blocks duplicated within that
genome, which [](/docs/tutorials/homoeolog_synteny) draws. With a third species
it writes a table anchored on the first, with ties resolved to the best-scoring
block:

```bash
orthologs2jbrowse mcscanx --gff xyz.gff --collinearity xyz.collinearity \
  --species vv=grape --species pp=peach --species tc=cacao --blocks-score
```

[GrainGenes](https://wheat.pw.usda.gov) publishes MCScanX runs in this form for
its
[wheat pangenome](https://avena.pw.usda.gov/GG3pangenome/wheat/ABD/pan_synteny.php).

`--blocks-score` appends the weakest pairing in each row as a trailing column,
which `attributeColumns` on the adapter names. Each named column becomes a
feature attribute and an entry in the palette button menu:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_cacao_scored",
  "name": "Grape / peach / cacao (MCScanX, scored)",
  "assemblyNames": ["grape", "peach", "cacao"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "grape.blocks",
    "genomeColumns": [
      { "assemblyName": "grape", "bedLocation": "grape.bed" },
      { "assemblyName": "peach", "bedLocation": "peach.bed" },
      { "assemblyName": "cacao", "bedLocation": "cacao.bed" }
    ],
    "attributeColumns": ["score"]
  }
}
```

### From OrthoFinder

[`orthologs2jbrowse orthofinder`](/docs/tutorials/orthofinder_synteny#producing-the-blocks-table)
reduces `Orthogroups.tsv` to one gene id per cell, with the columns in the order
of its `--bed` arguments, which is the order `genomeColumns` lists. The
OrthoFinder tutorial runs it end to end.

### From Ensembl Compara

Compara publishes one homology TSV per species, so the table is a download:

```bash
orthologs2jbrowse compara Compara.116.protein_default.homologies.tsv.gz \
  --reference sorghum_bicolor=sorghum --species triticum_aestivum=wheat \
  --bed sorghum=sorghum.bed --bed wheat=wheat.bed
```

`attributeColumns` can name `identity`, `homology_identity` and `goc_score` the
way the scored table above names `score`. For a partner species the export
lacks, it writes no table and exits without an error, so check each `--species`
name against the `homology_species` column in the file.

### From gene symbols

NCBI's RefSeq pipelines name a gene after its ortholog, so for RefSeq
annotations the table is a join on each GFF3's gene names, with no alignment.
`orthologs2jbrowse symbols` writes the table and a BED per genome, and prints
the column order:

```bash
# --anchor names the genome whose genes are the rows
orthologs2jbrowse symbols --anchor human -o primates.blocks \
  human=human.gff.gz chimp=chimp.gff.gz macaque=macaque.gff.gz
```

[](/docs/tutorials/primate_orthologs_synteny) runs it on eukaryotic annotations,
and closes on the flags bacterial (PGAP) annotations need, for genes named by
locus tag and genes renamed between releases.

### From odp

`orthologs2jbrowse odp` converts an [odp](https://github.com/conchoecia/odp)
`.rbh` table, and passes named columns such as `gene_group` and `color` through
as attributes to color by. [](/docs/tutorials/odp_linkage_groups_synteny) runs
it.

### From reciprocal best BLAST hits

Reduce each direction of an all-vs-all `blastp` or DIAMOND run (`-outfmt 6`) to
its best hit per query, then keep the pairs that agree both ways:

```bash
# sort by bitscore (column 12) descending, keep the first hit per query
sort -k1,1 -k12,12gr grape_vs_peach.tsv | awk '!seen[$1]++ {print $1 "\t" $2}' > g2p
sort -k1,1 -k12,12gr peach_vs_grape.tsv | awk '!seen[$1]++ {print $1 "\t" $2}' > p2g
# keep a pair only where the two genes are each other's best hit
awk 'NR == FNR {best[$1] = $2; next} best[$2] == $1' p2g g2p > grape_peach.rbh
```

`grape_peach.rbh` is a two-column table, loadable as-is with a `genomeColumns`
entry for grape, then one for peach. For more genomes, run the same reduction
against one reference genome and outer-join the results on the reference gene:

```bash
export LC_ALL=C  # join and sort must agree on collation
# -a1 -a2 keep a one-sided grape gene, -e . fills the gap; -o lists the join
# field then column 2 of each file: grape gene, peach ortholog, cacao ortholog
join -t $'\t' -a1 -a2 -e . -o 0,1.2,2.2 \
  <(sort -k1,1 grape_peach.rbh) <(sort -k1,1 grape_cacao.rbh) > grape.blocks
```

### BED files

The adapter reads the first six BED fields. From a GFF3:

```bash
# column 3 is the feature type; only gene rows become BED features
awk -F'\t' -v OFS='\t' '$3 == "gene" && match($9, /ID=[^;]+/) {
  id = substr($9, RSTART + 3, RLENGTH - 3)  # strip the leading "ID="
  sub(/^gene:/, "", id)
  # BED start is 0-based, so the 1-based GFF3 start shifts down by one
  print $1, $4 - 1, $5, id, 0, $7
}' grape.gff3 > grape.bed
```

Ensembl namespaces its GFF3 ids (`ID=gene:VIT_00000001`); the `sub` strips that.

Column 1 must use the sequence names the JBrowse assembly uses, and column 4
must match the gene ids in the table
([gene id matching](#gene-ids-are-the-join-in-the-mcscan-adapters) covers how
ids get mangled; `--no_strip_names` stops jcvi dropping isoform suffixes).
Column 6 is strand.

## In the circular view

A `SyntenyTrack` opens in a [circular view](/docs/user_guides/circular_view)
too, as [](/docs/config/chordsyntenydisplay): each alignment is a ribbon between
the span it covers on one side and the span its mate covers on the other, with
the block's own extent on both arcs and an inversion drawn as a twist — a
Circos-style picture of where a genome's blocks land. Clicking one opens the
same synteny feature details panel the linear views open.

The view draws an alignment only when the circle includes both of its ends.

**A self-alignment** — a genome against itself, segmental duplications, a
whole-genome-duplication PAF — names one assembly on both sides and needs
nothing special: open the circular view on that assembly and turn the track on.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "volvox_self",
  "name": "Volvox self-alignment",
  "assemblyNames": ["volvox", "volvox"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "volvox_self.paf",
    "queryAssembly": "volvox",
    "targetAssembly": "volvox"
  },
  "displays": [
    {
      "type": "ChordSyntenyDisplay",
      "displayId": "volvox_self-ChordSyntenyDisplay"
    }
  ]
}
```

**Two assemblies** need both on the circle, which is a list in the view's
`assembly`: each one lays its contigs out in turn, so hg38 takes one arc and
mm39 the next and every ribbon crosses between them. The import form's Quick
start opens that circle from the track, and as a view it is:

```json
{
  "type": "CircularView",
  "assembly": ["hg38", "mm39"],
  "regions": ["chr1", "chr2", "chr3"],
  "tracks": ["hg38_vs_mm39"],
  "autoDiagonalize": true,
  "encoding": { "color": "query" }
}
```

A `regions` list is resolved against each assembly in turn, which keeps a few
named chromosomes of both genomes on the circle instead of every unplaced contig
of either; `[{ "assembly": "mm39", "refNames": ["chr1", "chr2"] }]` restricts
one genome and leaves the other whole. `encoding.color`, `encoding.opacity` and
`filter` are the linear synteny view's settings; `"color": "query"` paints each
ribbon in its first-genome chromosome's ideogram color.

## See also

- [](/docs/user_guides/linear_synteny_view)
- [](/docs/user_guides/dotplot_view)
- [](/docs/config_guides/grouping_and_ordering)
- [Synteny visualization tutorial](/docs/tutorials/synteny_visualization)
