---
title: Synteny from MCScan output (grape, peach, cacao)
sidebar_label: Synteny (MCScan)
description:
  Load the gene pairs and blocks from a jcvi MCScan run, and stack three genomes
  from its ortholog table
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

Grape, peach and cacao have diverged too far to align base by base, but long
runs of their genes are still in the same order. MCScan pairs similar genes and
keeps the runs that line up, called blocks. We follow one block across all three
genomes to a gene that grape has several copies of.

<Figure caption="One MCScan block in peach, grape and cacao. Grey ribbons are one-to-one gene pairs; the orange fan joins neighbouring grape copies to a single gene in each of the others." src="/img/multiway_synteny/grape_peach_cacao_gene_orthologs.png" />

If you already have MCScan's `.anchors` or `.blocks` file and its BEDs, start at
[Load the gene pairs and the blocks](#loading-both-tracks).

## Prerequisites

- [jcvi](https://github.com/tanghaibao/jcvi) with the
  [LAST](https://gitlab.com/mcfrith/last) aligner
- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI
- [gffread](https://github.com/gpertea/gffread)
- `samtools` and `unzip`
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,gffread,jcvi,datasets,last,python -->

```bash
# Debian/Ubuntu
sudo apt install samtools gffread last-align python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools gffread ncbi-datasets-cli \
  last python
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install jcvi
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,gffread,jcvi,datasets,last,python -->

Output from MCScanX, a different program, converts to the files this page loads
([from MCScanX](/docs/config_guides/synteny_track#from-mcscanx)).

## The data

We use one RefSeq assembly and annotation per species. The grape is the
telomere-to-telomere PN40024 assembly
([Shi et al. 2023](https://doi.org/10.1093/hr/uhad061)).

- **To follow along**, open a session below or the link under a figure. Both
  read a hosted build of the files.
- **To make the files yourself**, run the commands below for grape, peach and
  cacao, or the [build script](#reproduce-it-end-to-end) for all seven genomes.
- **For your own genomes**, start from a GFF3 and a FASTA each.

| What it is  | File                                                                                                                                          |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Grape       | [GCF_030704535.1_ASM3070453v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/030/704/535/GCF_030704535.1_ASM3070453v1/)                       |
| Peach       | [GCF_000346465.2_Prunus_persica_NCBIv2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/346/465/GCF_000346465.2_Prunus_persica_NCBIv2/)     |
| Cacao       | [GCF_000208745.1_Criollo_cocoa_genome_V2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/208/745/GCF_000208745.1_Criollo_cocoa_genome_V2/) |
| Arabidopsis | [GCF_000001735.4_TAIR10.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/735/GCF_000001735.4_TAIR10.1/)                               |
| Poplar      | [GCF_000002775.5_P.trichocarpa_v4.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/002/775/GCF_000002775.5_P.trichocarpa_v4.1/)           |
| Tomato      | [GCF_036512215.1_SLM_r2.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/036/512/215/GCF_036512215.1_SLM_r2.1/)                               |
| Citrus      | [GCF_000493195.1_Citrus_clementina_v1.0/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/493/195/GCF_000493195.1_Citrus_clementina_v1.0/)   |

## Pair the genes and group them into blocks with jcvi {#producing-the-data}

This downloads grape, peach and cacao, about 340 MB zipped:

```bash
while read -r sp acc; do
  datasets download genome accession "$acc" --include genome,gff3 \
    --filename "$sp.zip"
  unzip -o "$sp.zip" -d "$sp"
  mv "$sp/ncbi_dataset/data/$acc"/*_genomic.fna "$sp.fa"
  mv "$sp/ncbi_dataset/data/$acc/genomic.gff" "$sp.ncbi.gff"
done <<EOF
grape GCF_030704535.1
peach GCF_000346465.2
cacao GCF_000208745.1
EOF
```

MCScan needs the coding sequence of every gene and a BED of gene positions:

<!-- from: scripts/build_grape_peach_cacao_synteny.sh omits: -v -->

```bash
for sp in grape peach cacao; do
  # drop chloroplast and mitochondrial genes: gffread stops on a trans-spliced
  # one, whose strand NCBI writes as ?, and leaves an empty CDS file
  awk -F'\t' '$3 == "region" && /genome=(chloroplast|mitochondrion)/ {skip[$1]}
    !($1 in skip)' "$sp.ncbi.gff" > "$sp.gff3"
  gffread "$sp.gff3" -g "$sp.fa" -x "$sp.cds.fa"
  # --key=ID writes each mRNA's GFF3 ID into BED column 4, the name gffread gave
  # its CDS; --primary_only keeps one transcript per gene
  python -m jcvi.formats.gff bed --type=mRNA --key=ID --primary_only \
    "$sp.gff3" -o "$sp.bed"
  python -m jcvi.formats.fasta format "$sp.cds.fa" "$sp.cds"
done
```

MCScan's outputs hold gene ids and no coordinates, so JBrowse looks each id up
in column 4 of the BED:

```text
NC_081805.1	37288	41411	rna-XM_019221872.2	0	+
NC_081805.1	53914	63050	rna-XM_010651756.3	0	+
```

- **Column 4** must match the ids in MCScan's output byte for byte
  ([gene id matching](/docs/config_guides/synteny_track#gene-ids-are-the-join-in-the-mcscan-adapters)).
- **Column 1** must name a sequence in the JBrowse assembly or its alias table.
- **On an NCBI annotation, use `--key=ID`.** With `--key=transcript_id` or
  `--key=Name`, jcvi writes placeholder ids such as `mrna_494685`, which match
  nothing.

These commands write the gene pairs to `grape.peach.anchors`, and one line per
block to `grape.peach.anchors.simple`:

<!-- from: scripts/build_grape_peach_cacao_synteny.sh -->

```bash
# --no_strip_names keeps the ids matching the BEDs; --no_dotplot skips jcvi's
# own PDF, which needs LaTeX
python -m jcvi.compara.catalog ortholog --no_strip_names --no_dotplot grape peach
# --minspan=30 keeps blocks of 30 genes or more
python -m jcvi.compara.synteny screen --minspan=30 --simple \
  grape.peach.anchors grape.peach.anchors.new
gzip -kf grape.peach.anchors grape.peach.anchors.simple grape.bed peach.bed
```

## Load the gene pairs and the blocks {#loading-both-tracks}

A genome of your own loads from its FASTA, with a `.fai` from `samtools faidx`
beside it:

```json addassembly
{ "name": "myGenome", "uri": "myGenome.fa" }
```

:::note If you are loading your own data

Load each genome from its FASTA as above, and put its name where the configs
below have an accession such as `GCF_030704535.1`.

If you are following along with our genomes, those accessions are hubs:
ready-made assemblies with gene tracks, which
[genomes.jbrowse.org](https://genomes.jbrowse.org) has for many published
genomes. A hub's chromosomes have names such as `chr9`. An assembly loaded from
the NCBI FASTA has only the `NC_` names, so type those instead.

:::

The track lists the genomes in the order of the anchor columns, grape first. The
files load plain, or gzipped as here:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_anchors",
  "name": "Grape peach synteny (MCScan, anchors)",
  "assemblyNames": ["GCF_030704535.1", "GCF_000346465.2"],
  "adapter": {
    "type": "MCScanAnchorsAdapter",
    "uri": "grape.peach.anchors.gz",
    "bed1": "grape.bed.gz",
    "bed2": "peach.bed.gz",
    "assemblyNames": ["GCF_030704535.1", "GCF_000346465.2"]
  }
}
```

The blocks load the same way through `MCScanSimpleAnchorsAdapter`:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_anchors_simple",
  "name": "Grape peach synteny (MCScan, simple anchors)",
  "assemblyNames": ["GCF_030704535.1", "GCF_000346465.2"],
  "adapter": {
    "type": "MCScanSimpleAnchorsAdapter",
    "uri": "grape.peach.anchors.simple.gz",
    "bed1": "grape.bed.gz",
    "bed2": "peach.bed.gz",
    "assemblyNames": ["GCF_030704535.1", "GCF_000346465.2"]
  }
}
```

## Compare the pairs with the blocks

1. Open **Add → Linear synteny view**, choose the gene-pair track and click
   **Launch**.
2. Type `chr9:1-11,300,000` into the grape row's location box and
   `chrG3:2,150,000-7,300,000` into the peach row's.
3. Click the track selector button in the view header, pick **grape → peach**,
   and turn on the block track too.

<Figure src="/img/mcscan_synteny/anchors_vs_simple.png" links="Gene pairs=mcscan_synteny/anchors,Blocks=mcscan_synteny/anchors_simple" caption="Grape chr9 against peach chrG3. Top: a ribbon per gene pair. Bottom: the blocks add a pale ribbon behind each run of pairs." />

The gene pairs can also be colored by block or filtered by block size
([block fields](/docs/config_guides/synteny_track#block-fields)).

## Find older copies in a dotplot

In **Add → Dotplot view**, choose the gene-pair track and click **Launch**. Each
gene pair is one point, and JBrowse orders the grape chromosomes to follow the
peach ones.

<Figure caption="Peach (x) against grape (y). The main diagonal is each stretch's best match, and the shorter runs off it are older copies of the same stretch." src="/img/mcscan_synteny/dotplot.png" />

The runs off the diagonal are left from a genome triplication before the grape
and peach lineages split
([Tang et al. 2008](https://doi.org/10.1101/gr.080978.108)). To see one beside
the best match:

1. Open peach in a linear genome view at `chrG7:18,290,000-18,660,000` and turn
   on the gene-pair track.
2. Pick **Display types → Multi-way synteny display** in its track menu, which
   draws a lane for grape chr11 and one for chr9.
3. In the same menu, under **Lanes → grape chr9**, click **Move up** twice, to
   put that lane above peach.

<Figure caption="A stretch of peach chrG7 between two grape copies, the chr9 lane moved above it. The best match on chr11 pairs with far more of its genes than the older copy on chr9." src="/img/mcscan_synteny/gamma_copies.png" />

<Tour name="mcscan_synteny/older_grape_copy" caption="Draw the lanes and move one yourself, with each menu pointed out in JBrowse." />

## Join three genomes into one table

For more than two genomes, we pair each one with grape and join the results into
a `.blocks` table, with a row per grape gene and a column per genome:

<!-- from: scripts/build_grape_peach_cacao_synteny.sh -->

```bash
for sp in peach cacao; do
  # writes grape.$sp.lifted.anchors, which mcscan reads
  python -m jcvi.compara.catalog ortholog --no_strip_names --no_dotplot grape "$sp"
  # --iter=1 keeps one block per grape gene, so one ortholog per genome
  python -m jcvi.compara.synteny mcscan grape.bed "grape.$sp.lifted.anchors" \
    --iter=1 -o "grape.$sp.i1.blocks"
done
# the join repeats the grape column for each pair; cut keeps it once
python -m jcvi.formats.base join grape.peach.i1.blocks grape.cacao.i1.blocks \
  --noheader | cut -f1,2,4 > grape.blocks
gzip -kf grape.blocks cacao.bed
```

A `.` marks a genome with no ortholog. The table has no header, so
`genomeColumns` names its columns in order, each with its BED:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "grape_peach_cacao_blocks",
  "name": "Grape / peach / cacao (MCScan blocks)",
  "assemblyNames": ["GCF_030704535.1", "GCF_000346465.2", "GCF_000208745.1"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "grape.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "GCF_030704535.1", "bedLocation": "grape.bed.gz" },
      { "assemblyName": "GCF_000346465.2", "bedLocation": "peach.bed.gz" },
      { "assemblyName": "GCF_000208745.1", "bedLocation": "cacao.bed.gz" }
    ]
  }
}
```

## Stack grape, peach and cacao

In **Add → Linear synteny view**, choose the blocks track (**Grape vs peach,
cacao, ...** in the hosted build) under **Quick start** and click **Launch** to
stack its three genomes. The session below orders the rows and colors each
ribbon by its cacao chromosome:

```json session config=https://jbrowse.org/demos/grape_peach_cacao/config.json
{
  "defaultSession": {
    "name": "Grape / Peach / Cacao multi-way synteny",
    "views": [
      {
        "type": "LinearSyntenyView",
        "displayName": "Peach - Cacao - Grape (MCScan blocks)",
        "views": [
          { "assembly": "GCF_000346465.2" },
          { "assembly": "GCF_000208745.1" },
          { "assembly": "GCF_030704535.1" }
        ],
        "tracks": ["grape_peach_cacao_blocks"],
        "encoding": { "color": "reference" },
        "autoDiagonalize": true,
        "collapseEmptyRows": true
      }
    ]
  }
}
```

<Figure caption="Peach, cacao and grape from one .blocks table, every ribbon colored by its cacao chromosome. Cacao chr3 (purple) runs mostly to one peach chromosome and to three in grape." src="/img/multiway_synteny/grape_peach_cacao.png" />

JBrowse joins a peach gene to a cacao gene only where both pair with the same
grape gene. With grape in the middle, as in the figure at the top, every ribbon
is a pair from the table. To reach that figure:

1. In **Add → Linear synteny view**, choose the blocks track, switch to
   **Manual**, and set the rows to peach, grape and cacao.
2. Click the arrow between each two rows and check that it has the blocks track,
   since a changed row resets it.
3. Click **Launch**, and navigate the rows to `chrG7:18,565,100-18,700,100`,
   `chr11:787,000-914,000` and `chr9:3,898,700-4,003,700`.
4. Turn on each genome's **NCBI RefSeq - RefSeq All** track, with **Filter by →
   Genes → Only genes**.
5. Pick **Color by value → Syntenic depth** on the palette button, which counts
   how many genes share each ortholog, and turn on **Curved lines** under the
   sliders button.

## Draw one grape locus over six genomes {#each-genome-in-its-own-coordinates}

The hosted table has four more columns, for poplar, citrus, arabidopsis and
tomato. In a linear genome view of the same grape locus, the track draws a lane
per column, each in the coordinates of its genome:

```json session config=https://jbrowse.org/demos/grape_peach_cacao/config.json
{
  "defaultSession": {
    "name": "Grape multi-way synteny track",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "GCF_030704535.1",
        "loc": "chr11:778,000-866,000",
        "tracks": [
          {
            "trackId": "GCF_030704535.1-ncbiRefSeq",
            "type": "LinearBasicDisplay",
            "filter": ["geneLike"],
            "compactness": "compact"
          },
          {
            "trackId": "grape_peach_cacao_blocks",
            "type": "MultiWaySyntenyDisplay",
            "rows": {
              "sort": [
                "GCF_000346465.2",
                "GCF_000208745.1",
                "poplar",
                "citrus",
                "arabidopsis",
                "tomato"
              ]
            },
            "height": 340
          }
        ]
      }
    ]
  }
}
```

<Figure caption="The grape locus over six genomes. A ribbon joins a gene to its ortholog in the next lane, blue where the two lanes run opposite ways." src="/img/multiway_synteny/lgv_track_lanes.png" />

Each lane's gene models come from a gene track on that genome's assembly
([lane options](/docs/user_guides/multiway_synteny_display)).

## Reproduce it end to end

[`build_grape_peach_cacao_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_grape_peach_cacao_synteny.sh)
builds the hosted files for all seven genomes:

- Download the genomes and annotations, and drop the organelle genes.
- Write a BED and a CDS file per genome, and pair each genome with grape.
- Write the grape and peach blocks, and join every pairing into `grape.blocks`.
- Write a `config.json` with the hub assemblies and gene tracks, the three
  MCScan tracks and a session.

`LANE_ONLY_SPECIES` in the script lists the four extra lanes. A genome added
there needs an NCBI accession with an annotation and a hub on
genomes.jbrowse.org.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_grape_peach_cacao_synteny.sh
bash build_grape_peach_cacao_synteny.sh
```

Open `grape_peach_cacao_build/config.json` in JBrowse Desktop with **File →
Session → Open config.json or .jbrowse file...**, or serve the folder and
[point a JBrowse Web at its config](/docs/config_guides/deploying#serve-a-config-apart-from-the-app).

## See also

- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/tutorials/homoeolog_synteny)
- [](/docs/tutorials/brassica_ancestral_blocks_synteny)
- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/config_guides/synteny_track)
- [](/docs/config/mcscananchorsadapter)
- [](/docs/config/mcscansimpleanchorsadapter)
- [](/docs/config/mcscanblocksadapter)

## Citations

- Shi et al. (2023).
  [The complete reference genome for grapevine (Vitis vinifera L.) genetics and breeding](https://doi.org/10.1093/hr/uhad061)
- Tang et al. (2008).
  [Unraveling ancient hexaploidy through multiply-aligned angiosperm gene maps](https://doi.org/10.1101/gr.080978.108)
- Tang et al. (2024).
  [jcvi: A versatile toolkit for comparative genomics analysis](https://doi.org/10.1002/imt2.211)
