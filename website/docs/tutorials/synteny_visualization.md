---
title: Synteny from genome assemblies, or a PAF you have (E. coli strains)
sidebar_label: Synteny (minimap2)
description:
  Align two or more assemblies with minimap2, find the inversions between them
  in a dotplot, and stack every strain from one alignment file
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Whole-genome alignments
---

Two assemblies of one species mostly line up from end to end, and the breaks
show where they differ: a stretch that flipped, or genes only one strain has. We
align the laboratory strain _E. coli_ K-12 to a clinical strain, IAI39, and find
the stretches that run backwards. Then we add three more strains and look at the
Shiga toxin genes that one of them, Sakai, has and K-12 lacks.

<Figure caption="K-12 (x) against IAI39 (y), colored by strand. Red runs along the diagonal line up in both strains; blue runs are inverted." src="/img/align_assemblies/dotplot.png" />

The same commands work on any assemblies close enough to align as DNA. If you
already have a PAF, start at
[Load the assemblies and the alignment](#load-the-assemblies-and-the-alignment).
For distant species, pair their genes instead
([which tutorial fits your file](/docs/config_guides/synteny_track#tutorial-by-file)).

## Prerequisites

- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- [minimap2](https://github.com/lh3/minimap2)
- `samtools`
- htslib (`bgzip`, `tabix`)
- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI and `unzip`, for the build script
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

The sessions read a hosted copy, so you need no files to follow them. The
commands run on assemblies of your own, and the
[build script](#reproduce-it-end-to-end) runs them on these.

| What it is | File                                                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------------- |
| K12        | [GCF_000005845.2_ASM584v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/005/845/GCF_000005845.2_ASM584v2/)       |
| Sakai      | [GCF_000008865.2_ASM886v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/008/865/GCF_000008865.2_ASM886v2/)       |
| CFT073     | [GCF_000007445.1_ASM744v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/007/445/GCF_000007445.1_ASM744v1/)       |
| NCTC86     | [GCF_002007705.1_ASM200770v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/002/007/705/GCF_002007705.1_ASM200770v1/) |
| IAI39      | [GCF_000026345.1_ASM2634v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/026/345/GCF_000026345.1_ASM2634v1/)     |

## Align two assemblies with minimap2 {#align-the-assemblies}

minimap2 takes the target genome first and the query second, and writes a PAF
with one row per aligned block:

```bash
# -x asm20: the preset for assemblies up to about 5% apart
# -c: write the base-level alignment, which JBrowse draws indels from
# --eqx: tell matching bases from mismatches in it
minimap2 -c -x asm20 --eqx K12.fa IAI39.fa > K12_vs_IAI39.paf
```

## Load the assemblies and the alignment

Each FASTA becomes an assembly. JBrowse reads a bgzipped copy with its index
files beside it, and the sequence names have to be the ones in the PAF. Do this
for K-12, then the same for IAI39:

```bash
# -k keeps the plain FASTA, which a later step reads
bgzip -k K12.fa
# writes K12.fa.gz.fai and K12.fa.gz.gzi
samtools faidx K12.fa.gz
```

```json addassembly
{
  "name": "K12",
  "uri": "K12.fa.gz"
}
```

The alignment goes on as a synteny track that names both assemblies:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "K12_vs_IAI39",
  "name": "K-12 vs IAI39",
  "assemblyNames": ["IAI39", "K12"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "K12_vs_IAI39.paf",
    "queryAssembly": "IAI39",
    "targetAssembly": "K12"
  }
}
```

`assemblyNames` lists the query first, the reverse of the minimap2 command. If
the band between two genomes stays empty and a warning icon appears in the view
header, the two names are probably swapped.

JBrowse also loads [MUMmer](https://github.com/mummer4/mummer) `.delta` files,
and [](/docs/tutorials/hg38_vertebrates_synteny) loads `.chain` files.

## Find the inversions in a dotplot

**Add → Dotplot view** opens the import form in **Quick start**. With the track
above, click **Launch**, and K-12 is on the horizontal axis. The hosted track
holds five strains, so there switch to **Manual** and pick `K12` for the X axis
and `IAI39` for the Y axis before you launch.

On the plot's header buttons, pick **Strand** from the palette, and raise **Min
length** on the sliders to drop short repeats. The session below has both set:

```json session config=https://jbrowse.org/demos/ecoli_pangenome/config.json
{
  "defaultSession": {
    "name": "K-12 against IAI39",
    "views": [
      {
        "type": "DotplotView",
        "views": [{ "assembly": "K12" }, { "assembly": "IAI39" }],
        "tracks": ["ecoli_ava"],
        "encoding": { "color": "strand" },
        "filter": [{ "field": "length", "gte": 5000 }]
      }
    ]
  }
}
```

A stretch in the same order in both strains runs along the diagonal, and an
inverted one runs across it. The largest inversion here surrounds the point
where the chromosome finishes replicating, as large inversions in bacteria often
do ([Eisen et al. 2000](https://doi.org/10.1186/gb-2000-1-6-research0011)), and
a piece in its middle has flipped back. The one near the start of the axis has
uninverted sequence on both sides, so we open that one next.

## Open one inversion with its genes

Drag a box over the inversion and choose **Linear synteny view** from the menu
that appears. Then turn on the gene track in each row
([loading your own](#open-the-shiga-toxin-island) comes later), and pick **Color
by → Attribute...** in its menu with `gene` as the field to give each gene
symbol one color in both strains. Hundreds of genes fit in this window, so the
session below colors four of them, by naming them in the color scale's `domain`:

```json session config=https://jbrowse.org/demos/ecoli_pangenome/config.json
{
  "defaultSession": {
    "name": "One inversion between K-12 and IAI39",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          {
            "assembly": "K12",
            "loc": "chr:150,000-570,000",
            "tracks": [
              {
                "trackId": "K12_genes",
                "filter": ["geneLike"],
                "compactness": "compact",
                "encoding": {
                  "color": {
                    "field": "gene",
                    "scale": {
                      "domain": ["ecpC", "lacZ", "sbcC", "dxs"],
                      "unknown": "lightgrey"
                    }
                  }
                }
              }
            ]
          },
          {
            "assembly": "IAI39",
            "loc": "chr:140,000-560,000",
            "tracks": [
              {
                "trackId": "IAI39_genes",
                "filter": ["geneLike"],
                "compactness": "compact",
                "encoding": {
                  "color": {
                    "field": "gene",
                    "scale": {
                      "domain": ["ecpC", "lacZ", "sbcC", "dxs"],
                      "unknown": "lightgrey"
                    }
                  }
                }
              }
            ]
          }
        ],
        "tracks": ["ecoli_ava"],
        "encoding": { "color": "strand" },
        "filter": [{ "field": "length", "gte": 5000 }],
        "offscreen": { "show": false }
      }
    ]
  }
}
```

<Figure caption="One inversion between K-12 and IAI39. The ribbons cross, and the four colored genes run in the opposite order in the two strains." src="/img/align_assemblies/inversion.png" />

<Video src="/media/synteny/dotplot_box_launch.mp4" caption="A box dragged over the inversion on the dotplot, and the synteny view its menu opens." />

## Align every strain in one run

One minimap2 run can align every strain against every other, and the strains can
then be stacked in any order from the one file. JBrowse tells the strains apart
by a [PanSN](https://github.com/pangenome/PanSN-spec) prefix on each sequence
name, `strain#haplotype#contig`, so the combined FASTA gets those names:

<!-- from: scripts/build_ecoli_pangenome_synteny.sh -->

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  # '>chr' -> '>K12#1#chr', keeping each contig's own name
  awk -v s="$strain" '/^>/{print ">" s "#1#" substr($1, 2); next} {print}' "$strain.fa"
done > all.fa

# -X: skip each sequence's match to itself along its whole length, and the
# reciprocal half of every pair
minimap2 -c -x asm20 -X all.fa all.fa > all_vs_all.paf
```

The assemblies keep the plain names, so load each strain's own FASTA as before:

<!-- from: scripts/build_ecoli_pangenome_synteny.sh -->

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  bgzip -f "$strain.fa"
  samtools faidx "$strain.fa.gz"   # writes the .fai and .gzi JBrowse needs
  # --force: replace K12 and IAI39 if you loaded them above
  jbrowse add-assembly "$strain.fa.gz" --name "$strain" --load copy --force
done
```

One track covers every pair. Each name in `assemblyNames` is a strain's
prefix[^pansn]:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_ava",
  "name": "E. coli pangenome (all-vs-all PAF)",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "all_vs_all.paf",
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

An all-vs-all file of only two strains also needs
`"assemblyNameToPanSN": { "K12": "K12", "IAI39": "IAI39" }` in the adapter.
Without it JBrowse reads the file as an ordinary pair, and the band is empty.

## Stack the strains {#stacking-the-genomes}

In **Add → Linear synteny view**, choose the track, tick the strains to stack
and click **Launch**. As a session:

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

<Figure caption="Five E. coli strains stacked from one all-vs-all PAF. White gaps have no long alignment between the two neighbouring strains." src="/img/multiway_synteny/ecoli_pangenome.png" />

To stack the strains at one locus, open the same track in a linear genome view
of any strain, drag across the scale bar and choose **Launch → Linear synteny
view...**. The dialog lists the strains that align there, and its arrows set
their order:

<Video src="/media/synteny/allvsall_launch_from_selection.mp4" caption="One locus selected on K-12, IAI39 moved up under it in the dialog, and the five-strain stack that opens." />

A stack compares each strain with its neighbours. To read K-12 against all the
others, open a second view of K-12 over IAI39: in **Add → Linear synteny view**,
tick `IAI39`, untick `Sakai` and click **Launch**. Then:

- open the track selector of the K-12 row and turn the same track on
- in that track's menu, pick **Group by → Mate assembly**, then **Group by →
  Hide self-alignment lane**
- pick **Strand** from the palette button in the view header

<Figure caption="K-12 against each other strain, one lane per strain, above the band to IAI39. Blue stretches in the IAI39 lane are the inversions the band shows crossing." src="/img/multiway_synteny/ecoli_one_vs_all_whole_genome.png" />

## Open the Shiga toxin island

Each strain's genes load as a track on that strain's assembly:

<!-- from: scripts/build_ecoli_pangenome_synteny.sh -->

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  jbrowse sort-gff "$strain.gff" | bgzip > "$strain.gff.gz"
  tabix "$strain.gff.gz"
  jbrowse add-track "$strain.gff.gz" -a "$strain" --name "$strain genes" --load copy
done
```

Open a third view, of K-12 over Sakai, which are the two strains **Add → Linear
synteny view** starts with ticked. Turn on the gene track in both rows, and type
`chr:1,026,000-1,146,000` into the K-12 row's location box and
`chr:1,205,000-1,325,000` into the Sakai row's. The gap in the ribbons on Sakai
holds _stx2A_ and _stx2B_, the subunits of a Shiga toxin, on one of the Sakai
prophages (viruses integrated in the chromosome) that
[Hayashi et al. (2001)](https://doi.org/10.1093/dnares/8.1.11) found absent from
K-12.

<Figure caption="K-12 above Sakai. The shared sequence breaks off at the left ribbon and resumes at the right one, with the Shiga toxin genes in between." src="/img/multiway_synteny/ecoli_stx_island.png" />

## Index a large alignment

`PAFAdapter` reads the whole file before it draws, which suits bacteria. For
larger genomes, `make-pif` writes an indexed copy, and JBrowse then fetches only
the region in view:

```bash
# produces all_vs_all.pif.gz and all_vs_all.pif.gz.tbi, and prints the
# add-track command for the strains it found
jbrowse make-pif all_vs_all.paf
```

In the track, change the adapter's `type` to `PIFAdapter` and its `uri` to the
`.pif.gz` file ([](/docs/developer_guides/pif_format)).

## Reproduce it end to end

[`build_ecoli_pangenome_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ecoli_pangenome_synteny.sh)
builds the five-strain set:

- download the assemblies with their annotation, and keep each chromosome under
  the name `chr`, without the plasmids
- concatenate the strains under PanSN names and align them with `minimap2 -X`
- rename each annotation's sequences to `chr`, so the genes load on that
  strain's row
- write the config with the assemblies, the gene tracks, the alignment and the
  stacked session

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_pangenome_synteny.sh
bash build_ecoli_pangenome_synteny.sh          # builds ./ecoli_pangenome_build/jbrowse2
npx --yes serve ecoli_pangenome_build/jbrowse2 # then open the printed URL
```

## See also

- [](/docs/config_guides/synteny_track)
- [](/docs/user_guides/dotplot_view)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/tutorials/syri_synteny)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/tutorials/genomes_synteny)
- [](/docs/tutorials/pangenome_ecoli)

## Citations

- Eisen et al. (2000).
  [Evidence for symmetric chromosomal inversions around the replication origin in bacteria](https://doi.org/10.1186/gb-2000-1-6-research0011)
- Hayashi et al. (2001).
  [Complete genome sequence of enterohemorrhagic _Escherichia coli_ O157:H7 and genomic comparison with a laboratory strain K-12](https://doi.org/10.1093/dnares/8.1.11)

[^pansn]:
    `assemblyNameToPanSN` maps an assembly name that differs from the prefix,
    e.g. `{ "Ecoli_K12": "K12" }`. For an assembly per haplotype, see
    [PanSN depth](/docs/config_guides/synteny_track#pansn-depth-sample-or-haplotype).
