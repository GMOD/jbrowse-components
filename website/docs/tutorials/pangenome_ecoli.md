---
title: 'Build a pangenome without a reference genome (pggb)'
sidebar_label: Pangenome (pggb)
description:
  Align every genome to every other with pggb, so that sequence which moved in
  one genome stays in the pangenome, and read the graph in JBrowse with odgi as
  rows, depth, alignments and variants
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Building a graph
---

Most pangenomes are built on one reference genome, and a stretch that another
genome has in a different place can drop out of them. pggb aligns every genome
to every other, so none of them is the backbone. We use it on five strains of
_E. coli_. Below are the _yih_ genes, for breaking down a sugar from plants,
which strain IAI39 has at another place on its chromosome and in reverse.

<Figure caption="The yih genes in five E. coli strains, one strain per row. A ribbon joins sequence that aligns between a row and the next; it is blue where one of them is inverted." src="/img/pangenome/pggb_rows_yih.png" />

The strains are those of the
[Minigraph-Cactus tutorial](/docs/tutorials/pangenome_cactus), whose graph,
built on strain K12, leaves IAI39 out here. We build the graph with pggb, stack
the strains as above, compare the two graphs, and use odgi to read inversions,
variants and an alignment from the pggb graph.
[Which builder to use](/docs/tutorials/pangenome_cactus#which-graph-builder)
says when each fits.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- `docker` or `singularity`, for the pggb image, which includes
  [odgi](https://github.com/pangenome/odgi) and bcftools
- `samtools`, htslib (`bgzip`, `tabix`), `python3` and `unzip`
- `bedGraphToBigWig` (UCSC kentUtils)
- `node`, for the [JBrowse CLI](/docs/cli)
- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI
- for [the graph track](#opening-the-graph-in-the-graph-genome-view):
  [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) and, in your own
  JBrowse, the GraphGenomeView plugin
  [from the plugin store](/docs/user_guides/plugin_store)

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,bedGraphToBigWig,datasets,gfa-to-tabix -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib nodejs \
  ucsc-bedgraphtobigwig ncbi-datasets-cli
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/bedGraphToBigWig ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 5.3.0 or later
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,bedGraphToBigWig,datasets,gfa-to-tabix -->

## The data

The five RefSeq assemblies are those
[listed in the Minigraph-Cactus tutorial](/docs/tutorials/pangenome_cactus#the-data).
Two steps of that page prepare them, and
[the build script](#reproduce-it-end-to-end) does both:

1. [Download each assembly](/docs/tutorials/pangenome_cactus#build-the-pangenome)
   and keep its chromosome as `$strain.fa`, with the sequence named `chr`.
2. [Load the strains and their genes](/docs/tutorials/pangenome_cactus#load-the-strains-and-their-genes)
   into JBrowse.

## Build the graph

pggb takes one FASTA of all the genomes, each sequence named
`sample#haplotype#contig`:

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  awk -v s="$strain" '/^>/{print ">" s "#1#chr"; next} {print}' "$strain.fa"
done > all.fa
bgzip all.fa
samtools faidx all.fa.gz
```

The pggb image includes every tool below, so wrap `docker run` once, then run
pggb:

```bash
in_pggb() {
  docker run --rm -u "$(id -u):$(id -g)" -w /data -v "$PWD":/data \
    ghcr.io/pangenome/pggb:202603141454453ade6b "$@"
}

# -n: haplotype count
# -c: mappings kept per segment, one fewer than -n
# -p: minimum identity; -s: segment length
# -V K12:10000: a VCF against the K12 path; -M: a MAF
in_pggb pggb -i /data/all.fa.gz -o /data/pggb \
  -n 5 -c 4 -p 90 -s 5000 -V K12:10000 -M -t "$(getconf _NPROCESSORS_ONLN)"
og=$(ls pggb/*.smooth.final.og)
```

Under singularity,
`singularity exec --bind "$PWD":/data --pwd /data docker://<image>` replaces the
wrapper's body.

## Stack the strains as rows {#synteny-projection}

pggb's first step aligns all the genomes with wfmash and leaves the alignments
as a PAF. Index it:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
cp pggb/*.alignments.wfmash.paf ecoli_pggb_ava.paf
jbrowse make-pif ecoli_pggb_ava.paf --csi
```

```json addtrack loc=chr:4,058,101-4,103,700
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_pggb_rows",
  "name": "pggb graph: strains as rows (wfmash)",
  "assemblyNames": ["K12", "CFT073", "Sakai", "NCTC86", "IAI39"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "ecoli_pggb_ava.pif.gz",
    "csi": true,
    "assemblyNames": ["K12", "CFT073", "Sakai", "NCTC86", "IAI39"]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "height": 440,
      "laneGeneTracks": ["{assembly}_genes"],
      "encoding": {
        "color": {
          "field": "jexl:substring(feature.name || '', 0, 3)",
          "scale": {
            "domain": ["yih", "frv", "rha"],
            "range": ["#d62728", "#1f77b4", "#ff7f0e"],
            "unknown": "#9a9a9a"
          },
          "legend": { "title": "Gene name" }
        }
      },
      "ribbons": {
        "encoding": {
          "color": {
            "field": "strand",
            "scale": {
              "domain": ["1", "-1"],
              "range": ["#a8a8a8", "cornflowerblue"],
              "names": ["Same direction", "Opposite direction"]
            }
          }
        }
      }
    }
  ]
}
```

The rows follow K12 to any location. For the figure at the top we copied the
track and fixed the stretch each row draws, so that all rows share one scale.
These lines in the display do it, where `[rev]` draws a row from right to left:

```json
{
  "rows": {
    "spans": {
      "K12": "chr:4058101-4097700",
      "CFT073": "chr:4583501-4617350",
      "Sakai": "chr:4854051-4897800",
      "NCTC86": "chr:4430351-4469900",
      "IAI39": "chr:3216701-3262300[rev]"
    }
  }
}
```

Click **Open or rebuild this view** under that figure, then **Open in JBrowse
Web**. It shows the copy, **Strains as rows at the yih genes (pggb)**.

- **CFT073 has other genes** where K12 has _yihO_ to _yihT_, and lacks the _frv_
  genes.
- **IAI39 has every gene**, at 3.22 to 3.26 Mb of its chromosome where K12 has
  them at 4.06 to 4.10 Mb. Its ribbon is blue because the stretch is inverted.

To see what the other graph has here, open the track selector with the list
button at the top left of the view. Turn off this track, turn on **MC graph:
strains as rows (halSynteny)** and stay at the same place. It draws four rows.
IAI39 has none, though its genes are in its assembly.

## Compare the two graphs with odgi depth {#pangenome-depth-projection-core-vs-accessory}

[`odgi depth`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_depth.html)
counts how many times the genomes pass over each stretch of K12 in the graph. It
is 5 where all five strains align, 1 where K12 is alone, and more than 5 where
pggb laid the copies of a repeat on top of each other:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
reflen=$(awk -v p="K12#1#chr" '$1 == p {print $2}' all.fa.gz.fai)
awk -v p="K12#1#chr" -v len="$reflen" -v w=500 \
  'BEGIN { for (s = 0; s < len; s += w) { e = s + w; if (e > len) e = len
           print p "\t" s "\t" e } }' > depth_windows.bed

in_pggb odgi depth -i "/data/$og" -b /data/depth_windows.bed |
  awk -v p="K12#1#chr" -v OFS='\t' '$1 == p && $4 + 0 == $4 { print "chr", $2, $3, $4 }' |
  sort -k1,1 -k2,2n > ecoli_pggb_depth.bedgraph

printf 'chr\t%s\n' "$reflen" > chrom.sizes
bedGraphToBigWig ecoli_pggb_depth.bedgraph chrom.sizes ecoli_pggb_depth.bw
```

[`odgi pav`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_pav.html)
gives the same per strain, as the share of each window the strain covers:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
in_pggb odgi pav -i "/data/$og" -b /data/depth_windows.bed > pav.tsv
for strain in Sakai CFT073 NCTC86 IAI39; do
  awk -F'\t' -v OFS='\t' -v g="${strain}#1#chr" \
    '$5 == g && $6 + 0 == $6 { print "chr", $2, $3, $6 }' pav.tsv |
    sort -k1,1 -k2,2n > "pav_${strain}.bedgraph"
  bedGraphToBigWig "pav_${strain}.bedgraph" chrom.sizes "ecoli_pggb_pav_${strain}.bw"
done
```

Measure the depth of Minigraph-Cactus's graph too, which `cactus-pangenome`
writes as `mc/ecoli.full.og` when you add `--odgi`:

```bash
# K12#0#chr: the name of K12's sequence in that graph
sed 's/^K12#1#chr/K12#0#chr/' depth_windows.bed > mc_windows.bed
in_pggb odgi depth -i /data/mc/ecoli.full.og -b /data/mc_windows.bed |
  awk -v OFS='\t' '$1 == "K12#0#chr" && $4 + 0 == $4 { print "chr", $2, $3, $4 }' |
  sort -k1,1 -k2,2n > ecoli_cactus_depth.bedgraph
bedGraphToBigWig ecoli_cactus_depth.bedgraph chrom.sizes ecoli_cactus_depth.bw
```

One track draws both graphs. It reads our hosted copies of the two files:

```json addtrack loc=chr:3,850,001-4,250,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "ecoli_strains_by_builder",
  "name": "Strains aligned to K12, by builder (odgi depth)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "pggb",
        "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_pggb_depth.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "Minigraph-Cactus",
        "uri": "https://jbrowse.org/demos/ecoli_pangenome/cactus/ecoli_cactus_depth.bw"
      }
    ]
  },
  "displayDefaults": {
    "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 6 } } }
  }
}
```

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "ecoli_pggb_pav",
  "name": "pggb graph: per-strain presence (odgi pav, vs K12)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "Sakai",
        "uri": "ecoli_pggb_pav_Sakai.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "CFT073",
        "uri": "ecoli_pggb_pav_CFT073.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "NCTC86",
        "uri": "ecoli_pggb_pav_NCTC86.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "IAI39",
        "uri": "ecoli_pggb_pav_IAI39.bw"
      }
    ]
  },
  "displayDefaults": { "mark": "rect" }
}
```

Turn off the rows, type `chr:3,850,001-4,250,000`, and turn on **Strains aligned
to K12, by builder (odgi depth)** and **pggb graph: per-strain presence (odgi
pav, vs K12)**.

<Figure caption="How many strains align to each stretch of K12 in the two graphs, and below, which strains do in pggb's. The shaded stretch is moved and inverted in IAI39." src="/img/pangenome/pggb_depth_by_builder.png" />

Across the shaded 240 kb, pggb's graph has all five strains and
Minigraph-Cactus's has four. The dips in both, near 4,070,000 and 4,090,000, are
the genes _yihO_ to _yihT_ and the _frv_ genes, which CFT073 lacks. pggb's two
peaks run past the top of the axis, to 10. They are _rrnC_ and _rrnB_, two
copies of the ribosomal RNA genes, which it laid on top of each other.

## Find every inversion with odgi untangle {#the-same-picture-read-out-of-the-graph}

[`odgi untangle`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_untangle.html)
follows each strain through the finished graph and lists which stretch of K12 it
passes, and in which direction, as a PAF:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
printf 'K12#1#chr\n' > target.txt
printf 'Sakai#1#chr\nCFT073#1#chr\nNCTC86#1#chr\nIAI39#1#chr\n' > query.txt
# -m merges runs shorter than this into the previous segment
# -j is the minimum jaccard similarity for a match
# -e forces a segment boundary every N bp; omit it on graphs with many haplotypes
in_pggb odgi untangle -i "/data/$og" \
  -R /data/target.txt -Q /data/query.txt -m 1000 -j 0.5 -e 5000 -p -t "$(getconf _NPROCESSORS_ONLN)" \
  > ecoli_pggb_untangle.paf
jbrowse make-pif ecoli_pggb_untangle.paf --csi
```

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_pggb_untangle",
  "name": "pggb graph: synteny from the graph (odgi untangle)",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "ecoli_pggb_untangle.pif.gz",
    "csi": true,
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

To draw one row per strain on K12's axis, turn the PAF into a BED:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/untangle_to_bed.py
python3 untangle_to_bed.py ecoli_pggb_untangle.paf chr > ecoli_pggb_untangle_rows.bed
jbrowse sort-bed ecoli_pggb_untangle_rows.bed | bgzip > ecoli_pggb_untangle_rows.bed.gz
tabix -C -p bed ecoli_pggb_untangle_rows.bed.gz
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "ecoli_pggb_untangle_rows",
  "name": "pggb graph: untangle per strain (orientation, vs K12)",
  "uri": "ecoli_pggb_untangle_rows.bed.gz",
  "csi": true,
  "assemblyNames": ["K12"],
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": {
        "field": "strain",
        "sort": ["Sakai", "CFT073", "NCTC86", "IAI39"]
      },
      "encoding": {
        "color": {
          "scale": {
            "type": "identity",
            "domain": ["rgb(153,153,153)", "rgb(214,39,40)"],
            "names": ["Same orientation as K12", "Inverted"]
          }
        }
      }
    }
  ]
}
```

Turn off the depth and presence, type `chr:1-4,641,652`, and turn on **pggb
graph: untangle per strain (orientation, vs K12)**. For the lower panel, choose
**Add → Dotplot view**, click **Manual**, set **X-axis assembly** to K12 and
**Y-axis assembly** to IAI39, pick **pggb graph: synteny from the graph (odgi
untangle)**, and click **Launch**.

<Figure caption="Each strain's direction against K12 over the whole chromosome, and IAI39 against K12 as a dotplot. Each box color marks one stretch in both panels." src="/img/pangenome/pggb_untangle_inversion.png" links="Rows=pangenome/pggb_untangle_rows,Dotplot=pangenome/pggb_untangle_dotplot" />

IAI39 has long inverted stretches, which the boxes mark, and the other strains
have none. In the dotplot:

- **The green stretch turned around in place.** Its line fills the gap between
  its neighbors.
- **The purple, blue and teal stretches also moved.** They are off the line that
  their neighbors are on. The teal one has the _yih_ genes.

## Load the variants and the alignment {#whole-genome-alignment-maf-projection}

pggb's outputs become tracks on whichever genome you name. `-V K12:10000` wrote
the graph's variants against K12 as a VCF. Rename its sequence, `K12#1#chr`, to
the assembly's:

```bash
printf 'K12#1#chr\tchr\n' > rename_chrs.tsv
in_pggb bash -c "bcftools annotate --rename-chrs /data/rename_chrs.tsv \
  /data/pggb/*.smooth.final.K12.decomposed.vcf \
  | bcftools sort -Oz -o /data/ecoli_pggb.vcf.gz && tabix -C -p vcf /data/ecoli_pggb.vcf.gz"
```

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "ecoli_pggb_variants",
  "name": "pggb graph: pangenome variants (vs K12)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "ecoli_pggb.vcf.gz",
    "csi": true
  },
  "displays": [{ "type": "LinearVariantDisplay", "rows": "haplotype" }]
}
```

With the length in `-V K12:10000`, pggb replaces each variant with an allele
over 10 kb by the smaller ones inside it. Look for longer ones in the rows.

`-M` wrote the alignment of all the strains as a MAF. Put every block on K12 and
convert the file to the BED that a
[`MafTabixAdapter`](/docs/config/maftabixadapter) reads:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/reroot_maf.py
# all.fa.gz is the pggb input: the padding sits on either end of a row, so
# only the genome says which bases are the row's own
python3 reroot_maf.py pggb/*.smooth.maf ecoli_pggb.maf all.fa.gz K12#1#chr
```

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/maf_to_bed.py
python3 maf_to_bed.py ecoli_pggb.maf ecoli_pggb.maf.bed
bgzip ecoli_pggb.maf.bed
tabix -C -p bed ecoli_pggb.maf.bed.gz
```

A tree orders the rows by how much of the graph the strains share, from
[`odgi similarity`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_similarity.html):

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/odgi_similarity_to_newick.py
in_pggb odgi similarity -i "/data/$og" -D '#' -p 1 > ecoli_pggb_similarity.tsv
python3 odgi_similarity_to_newick.py ecoli_pggb_similarity.tsv ecoli_pggb.nh
```

```json addtrack
{
  "type": "MafTrack",
  "trackId": "ecoli_pggb_maf",
  "name": "pggb graph: whole-genome alignment (MAF, vs K12)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "MafTabixAdapter",
    "samples": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
    "treeLocation": { "uri": "ecoli_pggb.nh" },
    "uri": "ecoli_pggb.maf.bed.gz",
    "csi": true
  }
}
```

Close the dotplot, turn off the untangle rows, type `chr:4,540,000-4,600,000`,
and turn on **K12 genes**, **pggb graph: pangenome variants (vs K12)** and
**pggb graph: whole-genome alignment (MAF, vs K12)**.

<Figure caption="The variants and the alignment of the strains on K12, around the genes mcrB to hsdR. A row is blank where that strain has nothing aligned to K12." src="/img/pangenome/maf.png" />

The genes _mcrB_ to _hsdR_ cut foreign DNA. All four other strains lack K12's
version of them: their rows stop there, and the variant track has a deletion or
no call.

## Load the graph as a graph track {#opening-the-graph-in-the-graph-genome-view}

The [graph genome view plugin](/docs/user_guides/graph_genome_view) draws the
graph in view from two indexes on K12:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
# --walks --refs K12: write ecoli_pggb.K12.walks.gz and its .idx, in K12's coordinates
gfa-to-tabix pggb/*.smooth.final.gfa --walks --refs K12 -o ecoli_pggb
# the coarse tier, ecoli_pggb.fold50, for zoomed-out views
gfa-to-tabix build pggb/*.smooth.final.gfa -o ecoli_pggb --reference K12
```

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "ecoli_pggb_walks",
  "name": "pggb graph (whole graph, by locus)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_pggb.K12",
    "coarse": {
      "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_pggb.fold50",
      "format": 2,
      "aboveBpPerPx": 5
    },
    "assemblyNameToPanSN": { "K12": "K12#1" }
  }
}
```

The config reads our hosted copy. For your own files, give `walksUri` in full,
without `.walks.gz`: a relative one is read from the folder of JBrowse's
`index.html`, not from that of `config.json`.

Turn off the variants, type `chr:1,291,500-1,306,500`, and turn on **pggb graph
(whole graph, by locus)** under the alignment.

<Figure caption="K12 around two insertion sequences: the alignment's rows over the graph. The arc over insH21 is the route of the strains without it." src="/img/pangenome/pggb_bubble_tier.png" />

The figure's graph is cut to the window. Yours runs past both ends of it.

Sequence that K12 lacks is on the graph too, with its position in a strain that
has it, so you can leave K12's coordinates:

- Type `chr:995,000-1,008,000`, where CFT073's route passes under K12's _elfA_
  to _ycbF_, and pick **Show → Show small sites** in the graph track's menu.
- Right-click CFT073's 93 bp segment on the arc and pick **Open in CFT073**.
- In the view that opens, turn on **pggb graph: strains as rows (wfmash)**.
  CFT073 is now the top row, and each strain below it has the seven genes,
  _elfA_ to _ycbF_, that CFT073 lacks.

<Video src="/media/pangenome/pggb_out_to_strain.mp4" caption="A segment of the graph opened on CFT073, and the other strains as rows below it." />

## Reproduce it end to end

[`build_ecoli_pangenome_graph.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ecoli_pangenome_graph.sh)
runs every step above on pggb's graph, in about 20 minutes. It:

- downloads the assemblies and builds the graph, and a second one with minigraph
- makes the rows, depth, presence, untangle, variant, alignment and graph tracks
- downloads JBrowse and writes a `config.json` with these tracks, which opens on
  the _yih_ genes

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_pangenome_graph.sh
bash build_ecoli_pangenome_graph.sh
npx --yes serve ecoli_pangenome_graph_build/jbrowse2
```

`CONTAINER=singularity` picks the container program. To add genomes, add rows to
the strain table in the script. The time to align them grows with the square of
their number. `pggb -x auto` shortens it by using a random part of the
alignments, and `partition-before-pggb` splits genomes of several chromosomes
into one graph per chromosome.

## See also

- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/graph_genome_view)
- [](/docs/user_guides/maf_track)
- [](/docs/tutorials/pangenome_cactus)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/tutorials/primate_orthologs_synteny)

## External links

- [pggb](https://github.com/pangenome/pggb)
- [odgi](https://odgi.readthedocs.io/)

## Citations

- Garrison et al. (2024).
  [Building pangenome graphs](https://doi.org/10.1038/s41592-024-02430-3)
- Guarracino et al. (2022).
  [ODGI: understanding pangenome graphs](https://doi.org/10.1093/bioinformatics/btac308)
- Denger et al. (2014).
  [Sulphoglycolysis in Escherichia coli K-12 closes a gap in the biogeochemical sulphur cycle](https://doi.org/10.1038/nature12947),
  on the _yih_ genes
