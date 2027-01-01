---
title: Gene track
description:
  Transcript display modes, collapsing introns, color by CDS reading frame,
  coloring transcripts from a file attribute, genes inside operons, peptide
  lettering, and mature peptides on gene/transcript tracks
guide_category: Track types
search_tags: gff gff3 gtf bed annotation
---

A gene track draws the exons, UTRs and coding sequence (CDS) of each transcript
in a GFF3, GTF, BED12 or GenBank file. It can also show one transcript per gene,
fold away the introns, color by a value in the file, and draw the amino acids.

## Choosing which transcripts to show

**Gene glyph** in the track menu, or the chip in the track's bottom-right
corner, sets how many transcripts of each gene to draw:

- **Auto** (default) draws every transcript zoomed in, up to what fits the
  track's height, and one per gene zoomed out.
- **All transcripts** draws every one, and scrolls when they do not fit.
- **Representative transcript** draws one per gene.

<Figure caption="TP53 searched for on hg38 (top), and the two controls over its transcripts, labeled (bottom)." src="/img/genomes_basics/search_tp53.png" />

Click **+N more** beside a gene's name to see all of that gene, and **show
fewer** to go back. The chip names the rule in use, such as `Isoforms trimmed`
or `MANE Select`, and its tooltip gives the details.

The representative transcript is the one the annotation tags: `RefSeq Select` or
`MANE Select` from NCBI, `MANE_Select` or `Ensembl_canonical` from Ensembl and
GENCODE. With no tag, it is the one with the longest protein, or the longest
span for a gene that codes for none. To use another tag, set
[`transcripts.field` and `transcripts.sort`](/docs/config/featuretranscripts).

## Collapsing introns

Right-click a gene and choose **Collapse introns...** to see its exons side by
side.

- Right-click a single transcript to start with its exons alone. The dialog also
  has a menu of the gene's transcripts.
- **Number of bp around splice site to include** keeps some intron at each edge.
- To go back, click **Undo** on the notice, or click the chromosome name on the
  ruler and choose **Show the whole span**. The **1 feature** chip on the track
  brings back the other genes.

On an [RNA-seq track](/docs/tutorials/rnaseq), the arcs of spliced reads then
join neighboring exons.

<Figure caption="Collapsing introns on PTEN. Top: the right-click menu. Bottom: the exons side by side, the aggregate arcs spanning between them." src="/img/gene_track_collapse_introns.png" />

## Display density and labels

These are in the track menu:

- **Feature height:** _Normal_, _Compact_ or _Super-compact_, and _Collapsed_,
  every feature on one row with its labels hidden
- **Subfeature labels:** each transcript's name on its row, placed _Auto_,
  _Below_ or _Overlay_, or _Off_
- **Show → Show chevrons:** strand chevrons along the intron lines (on by
  default)
- **Show → Show gene bars:** a bar as long as the gene behind its name, for a
  gene drawn as several rows (off by default)
- **Filter by → Genes:** _Only genes_ hides non-gene features, and _Hide genes_
  hides the genes

## Grouping features into sections

**Group by** in the track menu splits the track into labelled sections:

- **Strand** puts the forward-strand genes above the reverse-strand ones.
- **Attribute...** makes a section per value of a field in the file, such as
  `biotype` or `source`. Features with no value go last.

Each section is colored too, with a key, unless the track already has a color.

<Figure caption="NCBI RefSeq genes grouped and colored by strand." src="/img/gene_track_group_by_strand.png" />

- **Reorder:** drag a section's chip onto another section. **Reset section
  order** in the track menu undoes it.
- **Hide:** click the × on a chip. The **Show N hidden** chip at the top of the
  track brings the sections back.
- **Pick from a list:** choose **Sections...** in the track menu.

What you need: a gene track whose file has the field you group by. The video's
is NCBI RefSeq's GFF3, which has `gene_biotype` on each gene.

<Video src="/media/ui/gene_track_sections.mp4" caption="NCBI RefSeq genes grouped and colored by gene_biotype from Group by, then the protein_coding chip dragged to the top." />

To open a track already grouped, set `facet` in its config to the name of a
field, `strand`, or a path into a structured field such as `INFO.SVTYPE`. `sort`
lists the values to put first:

```json addtrack
{
  "trackId": "ncbi_refseq_hg38",
  "name": "NCBI RefSeq genes",
  "uri": "https://example.com/GCF_000001405.40.gff.gz",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "facet": {
      "field": "gene_biotype",
      "sort": ["protein_coding", "lncRNA", "pseudogene"]
    }
  }
}
```

### Writing the grouping as text

**Advanced → Edit plot...** in the track menu opens the grouping, color and
filter as text ([](/docs/user_guides/edit_plot)). The Group by and Color by
attribute dialogs have a button for it too. Write one of these in place of the
settings it names, and keep the rest, since a setting missing from the text
returns to its default:

| Text                                                                             | What you get                           |
| -------------------------------------------------------------------------------- | -------------------------------------- |
| `{ "facet": "strand" }`                                                          | One section per strand                 |
| `{ "facet": { "field": "gene_biotype", "sort": ["protein_coding", "lncRNA"] } }` | A section per biotype, these two first |
| `{ "encoding": { "color": "source" } }`                                          | One color per source                   |
| `{ "encoding": { "color": "strand" } }`                                          | Forward strand red, reverse blue       |
| `{ "encoding": { "color": { "value": "#1f77b4" } } }`                            | One color for everything               |
| `{ "filter": ["geneLike"] }`                                                     | Genes only                             |
| `{ "filter": ["jexl:feature.score > 100"] }`                                     | Scores above 100                       |
| `{ "facet": null, "encoding": null }`                                            | Ungrouped, default color               |

This one groups by biotype in a chosen order, and gives the colors out in the
same order:

```json
{
  "facet": {
    "field": "gene_biotype",
    "sort": ["protein_coding", "snoRNA", "lncRNA", "pseudogene"]
  },
  "encoding": {
    "color": {
      "field": "gene_biotype",
      "scale": {
        "domain": ["protein_coding", "snoRNA", "lncRNA", "pseudogene"]
      }
    }
  }
}
```

<Video src="/media/ui/gene_track_channel_spec.mp4" caption="Edit plot from the Group by dialog, the spec above pasted in, and the sections in the facet's sort order." />

To choose the colors, add a `range` beside the `domain`, one color per value
listed. Any other value takes a color of its own:

```json
{
  "encoding": {
    "color": {
      "field": "gene_biotype",
      "scale": {
        "domain": ["protein_coding", "lncRNA"],
        "range": ["#1f77b4", "#ff7f0e"]
      }
    }
  }
}
```

A transcript takes its gene's value where it has none.

## Color by CDS

**Show → Show CDS reading frame colors**, in the view's ☰ menu, colors each
part of a CDS by the frame it is read in, with the same color for a frame across
the view. The setting applies to every gene track in the view, and JBrowse
remembers it.

<Figure caption="Color by CDS on BRCA1. Top: the menu toggle. Bottom: each codon tinted by reading frame with its amino acid drawn over it." src="/img/gene_track_color_by_cds.png" />

## Color transcripts by a value in the file

**Color by → Attribute...** in the track menu colors by a field of the file. To
choose the scale, set [`encoding.color`](/docs/config/featurecolor) in the
track's config to the field and a scale, such as:

- **`ordinal`** gives each value a color.
- **`threshold`** colors a number by the interval it falls in. `scale.domain`
  lists the cut points, and `scale.range` one color per interval.
- **`linear`**, **`log`** or **`symlog`** runs a number along a color ramp.

Three things to know:

- JBrowse lowercases GFF3 attribute names, so `dIF=0.79` is the field `dif`.
- A transcript with no value draws grey, and the key lists it as `(no value)`.
- A UTR takes its transcript's color unless `utrs.encoding.color` sets another.

For a rule no scale can express, `encoding.color` takes a
[jexl expression](/docs/config_guides/jexl) as its `value`.

<Figure caption="ATP5F1C with muscle and liver RNA-seq coverage over GENCODE transcripts colored by satuRn's isoform-fraction change." src="/img/dtu/dtu_colored_gene_glyph.png" links="Open this view=dtu/dtu_colored_gene_glyph" />

The [differential transcript usage tutorial](/docs/tutorials/dtu) has the track
configuration behind that figure and the pipeline that writes the attributes.

## Peptide lettering

Zoom in on a coding exon and the track shades each codon, then draws its amino
acid as a letter, in line with the reference sequence track. To turn this off,
untick **Show → Show amino acids when zoomed in** in the view's ☰ menu, which
also stops the view from fetching the reference for it.

A codon split across two exons is translated whole. The track also follows the
annotation:

- **Genetic code:** a CDS with `transl_table` uses that NCBI table, such as
  `transl_table=2` for vertebrate mitochondria.
- **Start codon:** the first codon shows as `M` when it is a valid start in that
  table, `GTG` and `TTG` included.
- **Exceptions:** a `transl_except`, such as selenocysteine `U`, is applied and
  highlighted. So are the selenocysteine rows of a GENCODE or Ensembl file.

<Figure caption="GPX1 on hg19, its transl_except codon drawn as a highlighted U. The sequence track's six-frame translation above shows a stop there." src="/img/gene_track_selenocysteine.png" />

## Genes inside operons

A GFF3 file can put an `operon` row above its genes, each gene naming the operon
as its `Parent`. The operon and its genes then draw as separate features, and a
gene keeps its own name, color, filters and details:

```text
chr  .       operon  1316383  1323108  .  -  .  ID=operon-trp;Name=trpLEDCBA
chr  RefSeq  gene    1316416  1317222  .  -  .  ID=gene-b1260;Parent=operon-trp;Name=trpA
chr  RefSeq  CDS     1316416  1317222  .  -  0  ID=cds-NP_415776.1;Parent=gene-b1260
```

<Figure caption="The trp operon of E. coli K-12, with the operon and each of its genes drawn as separate features." src="/img/gene_track_operon.png" />

- **A shared transcript**, an mRNA whose `Parent` lists several genes, draws
  once, and each gene keeps the coding sequence inside it
- **Short tracks** name the genes first. Drag the track taller to see the
  operon's name too
- **A file with an `operon` attribute and no operon row** has no operon to draw.
  **Group by → Attribute...** packs one section per operon instead

Many annotations do not mark operons at all, and JBrowse does not infer them
from the spacing of genes.

## Mature peptides (polyproteins)

Many viral genomes encode one polyprotein that is cut into mature peptides.
Where a CDS has `mature_protein_region` or `mature_protein_region_of_CDS`
children, the track draws each peptide on a row of its own, in its own color.
The `mat_peptide` and `sig_peptide` features of a GenBank conversion draw the
same way.

- Coding bases that belong to no peptide, such as the stop codon, draw in the
  CDS color on the first row.
- The track names each row by its `product` attribute, which NCBI writes in
  place of a Name, and falls back to the track's `labels.name`.
- **Subfeature labels** in the track menu sets the placement
  ([`labels.subfeatures`](/docs/config/featuresubfeaturelabels)). `Auto` names
  cleavage products only; `Off`, `Below` and `Overlay` apply to every part,
  transcripts included.

<Figure caption="An enterovirus polyprotein's mature peptides, each on its own row in its own color." src="/img/gene_track_mature_peptides.png" />

## Reading a feature's protein sequence

Click the gene, and its details panel shows the protein, CDS, cDNA or genomic
sequence. See [](/docs/user_guides/feature_sequence).

## Using gene tracks with the Protein3d plugin

With the [Protein3d plugin](/docs/user_guides/protein_views), right-click a gene
to open its protein in 3D beside the genome, from AlphaFold, the PDB or a file
of your own. Hovering over either one highlights the same place in the other.

## Gene density across a chromosome

Zoomed out far enough, a gene track stops fetching and shows a "region too
large" message with a **Force load** button. A bigWig of feature counts per
kilobase, built once from the file and added as a separate track, shows where
the genes are at any width.

<Figure src="/img/gene_density_chr1.png" caption="Chromosome 1 with RefSeq genes and three RepeatMasker families, each as features per kilobase." />

`jbrowse make-density` writes the bigWig beside the file:

```bash
jbrowse make-density genes.gff3.gz --chrom-sizes hg38.chrom.sizes
# extent "none" draws each bin's mean alone; most kilobases hold no gene or one,
# so the min-max band around it would fill every zoomed-out pixel
jbrowse add-track genes.gff3.density.bw --load copy \
  --displayDefaults '{"mark":{"extent":"none"}}'
```

A GFF3 counts one per gene however many transcripts and exons hang under it, and
a BED or VCF counts every record. [](/docs/tutorials/new_genome) counts genes
and repeats this way with a bin chosen for a smaller chromosome.

## See also

- [](/docs/user_guides/sequence_track)
- [](/docs/user_guides/feature_sequence)
- [](/docs/config_guides/grouping_and_ordering)
- [RNA-seq tutorial](/docs/tutorials/rnaseq)
- [Track configuration](/docs/config_guides/tracks)
