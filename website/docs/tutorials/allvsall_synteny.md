---
title: Synteny from an all-vs-all minimap2 alignment (E. coli strains)
sidebar_label: Synteny (all-vs-all minimap2)
description: Stack strains in a linear synteny view from one all-vs-all PAF
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

Strains of one bacterial species share most of their chromosome and differ by
gene islands one strain picked up and by stretches that flipped. One minimap2
run aligns every strain against every other and writes a single all-vs-all PAF,
so the strains can be stacked in any order from one file. With five _E. coli_
strains, at Sakai's Shiga-toxin prophage, the phenylacetate (paa) operon some
strains lack, and IAI39's inversions, we:

- align the strains with `minimap2 -X` and load the all-vs-all PAF as a synteny
  track with `MultiGenomePAFAdapter`
- stack the assemblies as rows of a linear synteny view, from the import form or
  a session
- add a gene track per strain to see what a gap in the ribbons holds
- read one strain against the rest in a linear genome view, grouped by mate
  strain and drawn as percent identity
- launch a stacked synteny view from a selection at one locus

## Prerequisites

- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI
- `minimap2`
- `samtools`
- htslib (`bgzip`, `tabix`)
- `unzip`
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,minimap2,node,jbrowse-cli,datasets -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix minimap2 nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib minimap2 nodejs \
  ncbi-datasets-cli
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,minimap2,node,jbrowse-cli,datasets -->

## The data

Five _E. coli_ RefSeq assemblies, each fetched by accession with the `datasets`
CLI.

The page's commands build local files from these, so run the
[build script](#reproduce-it-end-to-end) first, or follow the same commands on
assemblies of your own. The tracks with a hosted URL, such as the identity
track, read jbrowse.org's copy.

| What it is | File                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------- |
| K12        | [GCF_000005845.2_ASM584v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/005/845/GCF_000005845.2_ASM584v2/)       |
| Sakai      | [GCF_000008865.2_ASM886v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/008/865/GCF_000008865.2_ASM886v2/)       |
| CFT073     | [GCF_000007445.1_ASM744v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/007/445/GCF_000007445.1_ASM744v1/)       |
| NCTC86     | [GCF_002007705.1_ASM200770v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/002/007/705/GCF_002007705.1_ASM200770v1/) |
| IAI39      | [GCF_000026345.1_ASM2634v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/026/345/GCF_000026345.1_ASM2634v1/)     |

## Align the strains into one all-vs-all PAF

[minimap2](https://github.com/lh3/minimap2) aligning
[PanSN](https://github.com/pangenome/PanSN-spec)-named genomes against
themselves writes an all-vs-all PAF, as does the mapping step of
[PGGB](https://github.com/pangenome/pggb), the PanGenome Graph Builder. PanSN
names every sequence `sample#haplotype#contig`, e.g. `K12#1#chr`.

The [script](#reproduce-it-end-to-end) reduces each assembly to one `chr`
record. The JBrowse assemblies use the strain FASTAs as they are; only the
concatenated copy minimap2 aligns has PanSN names, with haplotype `1`
throughout. The loop keeps each record's name as the contig, so a strain FASTA
with several contigs works the same way, and its assembly keeps those names:

<!-- from: scripts/build_ecoli_pangenome_synteny.sh -->

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  # '>chr' -> '>K12#1#chr', keeping each contig's own name
  awk -v s="$strain" '/^>/{print ">" s "#1#" substr($1, 2); next} {print}' "$strain.fa"
done > all.fa

# -c: emit the base-level CIGAR the linear synteny view needs
# -X: skip self-alignments and the reciprocal half of every pair
minimap2 -c -x asm20 -X all.fa all.fa > all_vs_all.paf
```

## Set up each strain as an assembly

Each strain FASTA becomes an assembly whose name matches an entry in
`assemblyNames` on the track:

<!-- from: scripts/build_ecoli_pangenome_synteny.sh -->

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  bgzip -f "$strain.fa"
  samtools faidx "$strain.fa.gz"   # writes the .fai and .gzi JBrowse needs
  jbrowse add-assembly "$strain.fa.gz" --name "$strain" --load copy
done
```

The `jbrowse add-assembly` step for one strain, as a config or in Desktop:

```json addassembly
{
  "name": "K12",
  "uri": "K12.fa.gz"
}
```

An assembly whose refNames still have the PanSN prefix is drawn empty. The
[assemblies configuration guide](/docs/config_guides/assemblies) has more.

## Load the PAF with MultiGenomePAFAdapter

List every assembly the file covers in `assemblyNames`; the adapter reads the
records whose PanSN prefixes match the two rows a band joins:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_ava",
  "name": "E. coli pangenome (all-vs-all PAF)",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "MultiGenomePAFAdapter",
    "uri": "all_vs_all.paf",
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

The config sets the adapter type to `MultiGenomePAFAdapter` because a `.paf`
extension makes JBrowse guess the pairwise `PAFAdapter`, which reads two
assembly names. An assembly name that differs from its PanSN sample prefix needs
a map.[^pansn]

`MultiGenomePAFAdapter` reads the whole PAF into memory. For many samples, index
it with `jbrowse make-pif` and switch to `MultiGenomeIndexedPAFAdapter`,
fetching only the region in view:

```bash
# produces all_vs_all.pif.gz and all_vs_all.pif.gz.tbi
jbrowse make-pif all_vs_all.paf
```

`make-pif` prints the `add-track` command for the samples it found:

```bash
jbrowse add-track all_vs_all.pif.gz --adapterType MultiGenomeIndexedPAFAdapter \
  -a CFT073,IAI39,K12,NCTC86,Sakai --load copy
```

Only the `adapter` block differs from the un-indexed version:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_ava_indexed",
  "name": "E. coli all-vs-all (indexed)",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "MultiGenomeIndexedPAFAdapter",
    "uri": "all_vs_all.pif.gz",
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

`make-pif` also writes a coarse copy of the alignments for zoomed-out
views.[^coarse]

## Stack the strains {#stacking-the-genomes}

### Stack the strains from the import form {#from-the-ui}

- **Add → Linear synteny view** opens the form in **Quick start**.
- Choose `ecoli_ava`, whose assemblies become rows.
- Click **Launch**.

**Manual** mode builds the stack by hand: **Add row** per strain, and the
connector button between each pair to pick its track.

<Figure caption="The all-vs-all Quick start in the import form, the ecoli_ava track filling in its assemblies as rows." src="/img/multiway_synteny/ecoli_import_form.png" />

### Stack the strains in a defaultSession

A `defaultSession` holding a `LinearSyntenyView` opens the stack on load:

```json session config=https://jbrowse.org/demos/ecoli_pangenome/config.json
{
  "defaultSession": {
    "name": "E. coli 5-strain pangenome",
    "views": [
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
        "collapseEmptyRows": true
      }
    ]
  }
}
```

- `tracks` names the track once, and the view puts it on every band whose two
  rows its `assemblyNames` cover
- `collapseEmptyRows` gives each trackless row a bare scale bar

Row order is a free choice with an all-vs-all PAF, since the file contains an
alignment for every pair.

<Figure caption="Five E. coli strains stacked from one minimap2 all-vs-all PAF, short alignments filtered out by length." src="/img/multiway_synteny/ecoli_pangenome.png" />

## Add gene tracks to see what a gap holds

Each strain's GFF becomes a gene track attached to that strain's assembly:

<!-- from: scripts/build_ecoli_pangenome_synteny.sh -->

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  jbrowse sort-gff "$strain.gff" | bgzip > "$strain.gff.gz"
  tabix "$strain.gff.gz"
  # -a "$strain": attach the track to that one assembly, so it stays with that row
  jbrowse add-track "$strain.gff.gz" -a "$strain" --name "$strain genes" --load copy
done
```

Navigate the K-12 row to `chr:1,026,000-1,126,000` and the Sakai row to
`chr:1,205,000-1,305,000`. The gap right of the ribbon holds _stx2A_ and
_stx2B_, the Shiga-toxin subunits, on one of the Sakai prophages that
[Hayashi et al. (2001)](https://doi.org/10.1093/dnares/8.1.11) found absent from
K-12.

<Figure caption="K-12 (top) and Sakai (bottom) with their gene tracks at the Sp5 prophage. The ribbon runs out where the shared backbone ends." src="/img/multiway_synteny/ecoli_stx_island.png" />

## Read one strain against all the others

The stack shows each strain against its neighbours. To read one strain against
every other, open it in a linear genome view and turn on the `ecoli_ava` track.
With no second row naming a target assembly, JBrowse draws the viewed strain
against every other strain in the file, and clicking an alignment can launch a
synteny view against its mate, the strain it aligns to.

**Group by** in the track menu is a facet: it splits the track into stacked
sections, one per value of a field. Three track-menu items set the pileup up for
reading strain by strain:

- pick **Group by → Mate assembly** to give each strain a section, then untick
  **Show → Show groups as one row** to stack every section, or expand one from
  its label
- tick **Group by → Hide self-alignment lane** to drop the section for the
  strain you're viewing, as in the figures below
- tick **Show → Show coverage** to add a histogram of how many other strains
  cover each base

The figure below shows K-12's phenylacetate (paa) operon, where some strains
stop at the shaded edge and NCTC86 runs through, with a track of the segments of
a minigraph graph of the same strains above the sections. The
[E. coli pangenome](/docs/tutorials/pangenome_ecoli) build script writes that
graph beside its pggb one.

<Figure caption="Above, K-12 against every other sample in the file, grouped by mate assembly. Below, the same window as a graph." src="/img/multiway_synteny/ecoli_one_vs_all.png" />

To read one strain against the rest in the stack, at whole-chromosome zoom, put
the sections on the K-12 row:

- List IAI39 second in the session's `views`.
- Add `ecoli_ava` to the K-12 row from that row's track selector.
- Pick **Strand** from the palette button, so an inversion is blue in both
  halves.

<Figure caption="The one-vs-all sections on the K-12 row of the strain stack, colored by strand." src="/img/multiway_synteny/ecoli_one_vs_all_whole_genome.png" />

A strain with no alignment to the backbone is a white gap on the K-12 axis. With
**Display types → Multi-way synteny display**, JBrowse redraws each lane in the
coordinates of the strain it shows, one ribbon per PAF record
([multi-way synteny display](/docs/user_guides/multiway_synteny_display)).

### Draw each strain's alignments as percent identity {#percent-identity-per-strain}

With **Display types → Marks** in the track menu, JBrowse draws each `ecoli_ava`
alignment as a line at its identity, one row per strain, with nothing to
configure. The plot is the percent identity plot
[PipMaker](https://doi.org/10.1101/gr.10.4.577) drew for a pair of genomes.

In [grammar-of-graphics](/docs/config_guides/mark_display) terms, the config
below writes the same display out: `rows` assigns one row per
`mate.assemblyName`, `filter` drops records, `encoding.y` is the y scale, and
the `mark` is the shape drawn. In it:

- `identity` comes from minimap2's `de` divergence tag
- `filter` drops K-12's alignments to itself, which otherwise take a separate
  row
- `encoding.y.scale.zero` is `false`, so the autoscaled axis spans the
  identities alone

**Advanced → Edit plot...** in the same menu shows these keys as text and
applies edits live.

```json addtrack config=https://jbrowse.org/demos/ecoli_pangenome/config.json loc=chr
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_ava_identity",
  "name": "K-12 against each strain, identity",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "MultiGenomePAFAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/all_vs_all.paf.gz",
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "ecoli_ava_identity-LinearMarkDisplay",
      "rows": "mate.assemblyName",
      "filter": ["jexl:feature.mate.assemblyName != 'K12'"],
      "encoding": { "y": { "scale": { "zero": false } } },
      "marks": [
        { "mark": "rule", "encoding": { "y": "identity", "strokeWidth": 2 } }
      ]
    }
  ]
}
```

<Figure caption="K-12 against each other strain, one row per strain, each alignment a line at its identity." src="/img/multiway_synteny/ecoli_identity_rows.png" />

## Launch a stacked view at one locus

Drag-select a region on the scale bar and pick **Launch → Linear synteny
view...**. The dialog lists every assembly aligning to that region as a panel,
top to bottom, with arrows to reorder them and a checkbox to drop one; **Replace
current view** or **Open in new view** launches the stack. A ribbon joins two
neighbouring rows.

Right-clicking a single alignment offers three routes under **Launch**:

- **Linear synteny view with Sakai** (or whichever strain the alignment names)
  opens that one pair.
- **Linear synteny view, all assemblies here** opens the same multi-strain
  dialog.
- **Open Sakai at the matching region** opens a linear genome view of Sakai at
  that region.

<Figure caption="Right-clicking one alignment in the one-vs-all lanes opens the Launch submenu." src="/img/multiway_synteny/ecoli_alignment_menu.png" />

<Figure caption="A rubberband selection, the Launch → Linear synteny view... entry it raises, and the stack it opens." src="/img/multiway_synteny/ecoli_launch_from_selection.png" links="Selection=multiway_synteny/ecoli_launch_selection,Result=multiway_synteny/ecoli_launch_result" />

<Video src="/media/synteny/allvsall_launch_from_selection.mp4" caption="From the lanes to the stack for one locus: a scale-bar selection raises Launch, and the dialog's arrows reorder the panels before launch." />

A launched view is a few kilobases wide, so it draws each indel from the CIGAR
`minimap2 -c` wrote, as see-through gaps. **CIGAR indels** in the settings menu
offers to paint them instead, or to draw each alignment as one block.

## Reproduce it end to end

[`build_ecoli_pangenome_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ecoli_pangenome_synteny.sh)
runs everything on this page, download and preparation included, and needs the
tools under [Prerequisites](#prerequisites):

- download the five RefSeq assemblies with their annotation and keep each
  chromosome as `chr`, so the plasmids drop out and every row reads the same
  name
- concatenate the strains under PanSN names and align them with `minimap2 -X`,
  so each pair is aligned once and no strain aligns to itself
- rename each GFF's chromosome features to `chr` too, so the genes load on that
  strain's row
- write the config with the assemblies, the gene tracks, the all-vs-all track
  and the session

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_pangenome_synteny.sh
bash build_ecoli_pangenome_synteny.sh          # builds ./ecoli_pangenome_build/jbrowse2
npx --yes serve ecoli_pangenome_build/jbrowse2 # then open the printed URL
```

## See also

- [](/docs/tutorials/pangenome_ecoli)
- [](/docs/tutorials/primate_orthologs_synteny)
- [](/docs/tutorials/pangenome_cactus)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/multiway_synteny_grape_peach_cacao)
- [](/docs/user_guides/dotplot_view)
- [](/docs/config_guides/synteny_track)
- [](/docs/config/multigenomepafadapter)
- [](/docs/config/multigenomeindexedpafadapter)
- [](/docs/developer_guides/pif_format)
- [](/docs/jbrowse_anywidget)
- [](/docs/jbrowser)

## Citations

- Hayashi et al. (2001).
  [Complete genome sequence of enterohemorrhagic _Escherichia coli_ O157:H7 and genomic comparison with a laboratory strain K-12](https://doi.org/10.1093/dnares/8.1.11)

[^pansn]:
    `assemblyNameToPanSN` maps such a name, e.g. `{ "Ecoli_K12": "K12" }`. A
    haplotype-resolved pangenome can map each haplotype to a separate assembly
    with a `sample#haplotype` prefix; see
    [PanSN depth](/docs/config_guides/synteny_track#pansn-depth-sample-or-haplotype).

[^coarse]:
    `--coarse` sets how many bp a coarse row may stray from the real alignment,
    and the file's header raises the adapter's
    [`coarseBpPerPxThreshold`](/docs/config/multigenomeindexedpafadapter#slot-coarsebpperpxthreshold)
    to match. `--csi` swaps the TBI index for sequences over ~512 Mb.
