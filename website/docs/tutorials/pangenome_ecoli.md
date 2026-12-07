---
title: Pangenome (pggb)
description:
  Build a pggb pangenome graph of several strains and load its linear
  projections plus the graph itself in JBrowse
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Building a graph
---

A pangenome graph stores the sequence several genomes share once, as a path
every genome follows, and branches where they differ. We build one of five _E.
coli_ strains with pggb and turn its outputs into tracks on the K12 genome. Most
are **linear projections** of the graph onto K12's coordinates, which load as
ordinary tracks; together they show which sequence all five strains share and
which only some have. We:

- build the graph with pggb
- load the alignment between the strains as a synteny track, and stack the
  strains in a linear synteny view
- load the variants pggb calls from the graph against K12 as a variant track,
  one row per strain, and the graph's whole-genome alignment as a MAF track
- plot depth as a quantitative track and per-strain presence as a heatmap
- load the graph itself as a graph track you browse by locus

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- `docker` or `singularity`, for the pggb image
- `samtools`, htslib (`bgzip`, `tabix`), `python3` and `unzip`
- `bedGraphToBigWig` (UCSC kentUtils)
- `minimap2`, for mapping the nanopore reads over the depth trough
- `node`, for the [JBrowse CLI](/docs/cli)
- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI
- [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) 5.0.0 or later, for
  [the graph track](#opening-the-graph-in-the-graph-genome-view)
- the GraphGenomeView plugin, for the same track. In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store)

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,minimap2,node,jbrowse-cli,bedGraphToBigWig,datasets,gfa-to-tabix -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix minimap2 nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib minimap2 nodejs \
  ucsc-bedgraphtobigwig ncbi-datasets-cli
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/bedGraphToBigWig ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,minimap2,node,jbrowse-cli,bedGraphToBigWig,datasets,gfa-to-tabix -->

## The data

The page's commands fetch the five _E. coli_ RefSeq assemblies by accession and
build local files from them; run [the build script](#reproduce-it-end-to-end)
first, or follow the same commands on your own assemblies. The graph tracks read
our hosted copy, and the nanopore reads under
[Test the CPZ-55 depth trough with nanopore reads](#test-the-cpz-55-depth-trough-with-nanopore-reads)
are the one file the script does not fetch.

| What it is                                                        | File                                                                                                                  |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| K12                                                               | [GCF_000005845.2_ASM584v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/005/845/GCF_000005845.2_ASM584v2/)       |
| Sakai                                                             | [GCF_000008865.2_ASM886v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/008/865/GCF_000008865.2_ASM886v2/)       |
| CFT073                                                            | [GCF_000007445.1_ASM744v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/007/445/GCF_000007445.1_ASM744v1/)       |
| NCTC86                                                            | [GCF_002007705.1_ASM200770v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/002/007/705/GCF_002007705.1_ASM200770v1/) |
| IAI39                                                             | [GCF_000026345.1_ASM2634v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/026/345/GCF_000026345.1_ASM2634v1/)     |
| Nanopore reads from an unrelated isolate, _E. coli_ E146 (1.6 GB) | [DRR193901_1.fastq.gz](https://ftp.sra.ebi.ac.uk/vol1/fastq/DRR193/DRR193901/DRR193901_1.fastq.gz)                    |

## Build the graph

Each strain's FASTA holds its chromosome as one record named `chr`. Fetch and
trim one assembly with the NCBI `datasets` CLI:

```bash
# $acc: the RefSeq accession; $strain: the name the graph gives the sample
datasets download genome accession "$acc" --filename "$strain.zip"
unzip -o "$strain.zip" -d "$strain"
# keep the first record, the chromosome, renamed chr; the rest are plasmids
awk '/^>/{n++; if (n == 1) print ">chr"; next} n == 1' \
  "$strain"/ncbi_dataset/data/*/*.fna > "$strain.fa"
```

pggb takes one FASTA of all the genomes, with
[PanSN](https://github.com/pangenome/PanSN-spec) names,
`sample#haplotype#contig`. Concatenate the five haploid strains as haplotype `1`
and index the result:

```bash
for strain in K12 Sakai CFT073 NCTC86 IAI39; do
  awk -v s="$strain" '/^>/{print ">" s "#1#chr"; next} {print}' "$strain.fa"
done > all.fa
bgzip all.fa
samtools faidx all.fa.gz
```

The pggb image includes every tool below,
[odgi](https://github.com/pangenome/odgi) among them, so wrap `docker run` once
and run pggb:

```bash
in_pggb() {
  docker run --rm -u "$(id -u):$(id -g)" -w /data -v "$PWD":/data \
    ghcr.io/pangenome/pggb:202603141454453ade6b "$@"
}

# -n: haplotype count
# -c: mappings kept per segment; raise it along with -n
# -p: minimum identity; -s: segment length
# -V K12:10000: a VCF against the K12 path; -M: a MAF
in_pggb pggb -i /data/all.fa.gz -o /data/pggb \
  -n 5 -c 4 -p 90 -s 5000 -V K12:10000 -M -t "$(getconf _NPROCESSORS_ONLN)"
og=$(ls pggb/*.smooth.final.og)
```

Under singularity,
`singularity exec --bind "$PWD":/data --pwd /data docker://<image>` replaces the
wrapper body.

## Load the genomes

<!-- No genomes.jbrowse.org link: the portal hosts only three of the five
strains (GCF_000005845.2, GCF_000007445.1, GCF_000008865.2; checked
2026-11-08), and each FASTA here is renamed to `chr` for the graph's paths. -->

Every projection is a track on a strain's assembly, and each strain's FASTA
holds one sequence named `chr`, the refName the graph's paths are renamed to
below. We'll add K12, the reference the projections target, from a
bgzip-compressed, indexed FASTA:

```json addassembly
{
  "name": "K12",
  "uri": "https://jbrowse.org/demos/ecoli_pangenome/K12.fa.gz"
}
```

Sakai, CFT073, NCTC86 and IAI39 load the same way, named as in the
`assemblyNames` of the tracks below.

Each strain's genes are a track on its assembly. Add `--include genome,gff3` to
the `datasets` download for the RefSeq annotation, then keep the chromosome's
features under the FASTA's name for it, `chr`:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
# $seqid: the chromosome's name in the GFF3, the first FASTA header's
seqid=$(awk '/^>/{print substr($1, 2); exit}' "$strain"/ncbi_dataset/data/*/*.fna)
# -F'\t': without it, awk also splits on the spaces inside GFF attributes
awk -F'\t' -v acc="$seqid" -v OFS='\t' '$1 == acc {$1 = "chr"; print}' \
  "$strain"/ncbi_dataset/data/*/genomic.gff > "$strain.gff"
jbrowse sort-gff "$strain.gff" | bgzip > "$strain.gff.gz"
# -C: a CSI index
tabix -f -C -p gff "$strain.gff.gz"
```

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "K12_genes",
  "name": "K12 genes",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/K12.gff.gz",
    "csi": true
  }
}
```

The other strains' gene tracks load the same way, each on its own assembly.

## Stack the strains in a synteny view (wfmash) {#synteny-projection}

pggb's first step is an all-vs-all alignment by wfmash, which JBrowse reads as a
synteny track once `jbrowse make-pif` indexes it:

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
cp pggb/*.alignments.wfmash.paf ecoli_pggb_ava.paf
jbrowse make-pif ecoli_pggb_ava.paf --csi
```

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_pggb_ava",
  "name": "pggb graph: all-vs-all synteny (wfmash)",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "MultiGenomeIndexedPAFAdapter",
    "uri": "ecoli_pggb_ava.pif.gz",
    "csi": true,
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

Stack the strains with **Add → Linear synteny view**, whose Quick start fills in
a row per assembly the track lists, then pick **Strand** from the palette
button, so a ribbon between strains inverted against each other is blue.

<Figure caption="The wfmash alignment pggb built the graph from, the strains stacked and colored by strand. Each ribbon is an aligned block." src="/img/pangenome/pggb_synteny.png" />

Select a span on K12's ruler and pick **Launch → Linear synteny view...** to
stack the strains over that span alone. The same selection on another strain's
row, with **Replace current view**, re-anchors the stack on that strain:

<Video src="/media/synteny/ecoli_roundtrip.mp4" caption="Launch over a K12 window opens a stack anchored on K12; a drag on the Sakai row re-anchors it on Sakai." />

### Untangle the graph's synteny with odgi {#the-same-picture-read-out-of-the-graph}

[`odgi untangle`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_untangle.html)
follows each strain's path and reports which stretch of the K12 path it
traverses, so this synteny comes from the graph itself. `-p` writes it as a PAF,
which `make-pif` indexes the same way:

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
    "type": "MultiGenomeIndexedPAFAdapter",
    "uri": "ecoli_pggb_untangle.pif.gz",
    "csi": true,
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

`untangle_to_bed.py` turns the same PAF into a BED with a `strain` column, so
one track can draw every strain on K12's axis. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, `rows` assigns
one row per `strain`, and `encoding.color` is a color scale that here uses
`scale.type: "identity"` for the colors the file lists, red where the strain
runs inverted:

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

<Figure caption="The odgi untangle synteny two ways, each inverted arm boxed in a distinct color, the same in both panels. Above, one row per strain over K12. Below, K12 against IAI39 as a dotplot." src="/img/pangenome/pggb_untangle_inversion.png" links="Rows=pangenome/pggb_untangle_rows,Dotplot=pangenome/pggb_untangle_dotplot" />

## Load the variants and alignment onto K12 {#whole-genome-alignment-maf-projection}

`pggb -V` wrote a VCF of every variant it decomposes from the graph against the
K12 path, genotyped in the other four strains. Its `CHROM` is the PanSN path,
`K12#1#chr`, so rename it to the assembly's `chr`:

```bash
printf 'K12#1#chr\tchr\n' > rename_chrs.tsv
in_pggb bash -c "bcftools annotate --rename-chrs /data/rename_chrs.tsv \
  /data/pggb/*.smooth.final.K12.decomposed.vcf \
  | bcftools sort -Oz -o /data/ecoli_pggb.vcf.gz && tabix -C -p vcf /data/ecoli_pggb.vcf.gz"
```

Each strain is one haplotype, so with `rows: "haplotype"` the track draws one
row per strain, colored by that strain's allele:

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

With a length after the path name, as in `-V K12:10000`, pggb runs
[`vcfbub`](https://github.com/pangenome/vcfbub) and
[`vcfwave`](https://github.com/vcflib/vcflib) over the VCF to decompose large
sites into smaller variants, giving `*.decomposed.vcf`.

`pggb -M` wrote the multiple alignment as a MAF. Re-root every block on K12,
rename the rows to `sample.chr`, and blank the padding smoothxg writes around
each row, then convert the MAF to the CSI-indexed BED that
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

To order the rows by how much graph each pair of strains shares, build a tree
from
[`odgi similarity`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_similarity.html)
and point `nhLocation` at it:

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
    "nhLocation": { "uri": "ecoli_pggb.nh" },
    "uri": "ecoli_pggb.maf.bed.gz",
    "csi": true
  }
}
```

Open `chr:4,540,000-4,600,000` with the K12 genes and the variant track on.

<Figure caption="The graph's alignment projected onto K12 as a MAF over chr:4,540,000-4,600,000, one row per strain, under the variant calls." src="/img/pangenome/maf.png" />

Drag across the rows, and the menu on release lists each strain the selection
covers under two submenus:

- **Open aligned genome at the matching region** opens that strain's genome at
  the aligned stretch
- **Linear synteny view, K12 vs** opens K12 and that strain as a
  [linear synteny view](/docs/user_guides/linear_synteny_view)

<Video src="/media/synteny/maf_row_synteny.mp4" caption="A drag across the MAF rows, the menu listing the strains it covers, and the synteny view the IAI39 entry opens." />

## Plot depth and per-strain presence on K12 {#pangenome-depth-projection-core-vs-accessory}

[`odgi depth`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_depth.html)
counts how many paths cross each K12 window, so the depth equals the strain
count over core sequence and 1 over sequence only K12 has. Make 500 bp windows,
count, and write a bigWig:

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

The config adds reference lines at the strain count and at 1:

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "ecoli_pggb_depth",
  "name": "pggb graph: pangenome depth (paths over K12)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "BigWigAdapter",
    "uri": "ecoli_pggb_depth.bw"
  },
  "displayDefaults": {
    "encoding": {
      "y": {
        "axis": { "title": "paths" },
        "rules": [
          { "value": 5, "label": "all five strains" },
          { "value": 1, "label": "K12 alone" }
        ]
      }
    }
  }
}
```

### Add per-strain presence as a heatmap

[`odgi pav`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_pav.html)
splits depth per strain, as the fraction of each window that the strain's path
crosses. Write one bigWig per strain other than K12:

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

The four bigWigs load as one heatmap track, a row per strain, where a white
column is a stretch that strain lacks:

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

Open `chr:450,000-590,000` with the K12 genes on.

<Figure caption="K12 genes, the aggregate depth curve, and odgi pav below it, one row per non-K12 strain. The shaded span is a stretch IAI39 lacks." src="/img/pangenome/pav.png" />

### Test the CPZ-55 depth trough with nanopore reads

A depth trough marks a stretch of K12 the other strains lack. Reads from a new
isolate show whether it lacks the stretch too. We'll load nanopore reads from
_E. coli_ E146, an isolate outside the graph, over CPZ-55, a cryptic prophage.
Download them, 1.6 GB:

```bash
curl -fO https://ftp.sra.ebi.ac.uk/vol1/fastq/DRR193/DRR193901/DRR193901_1.fastq.gz
```

Map them onto K12:

```bash
minimap2 -ax map-ont K12.fa DRR193901_1.fastq.gz | samtools sort -o ecoli_e146_ont.bam
samtools index ecoli_e146_ont.bam
```

```json addtrack
{
  "trackId": "ecoli_e146_ont",
  "name": "E146 nanopore reads (vs K12)",
  "uri": "ecoli_e146_ont.bam",
  "assemblyNames": ["K12"],
  "displayDefaults": {
    "unit": "chain",
    "facet": "split"
  }
}
```

Type `chr:2,554,000-2,570,000`. With `facet: "split"` the track puts the reads
with a supplementary alignment in a separate section, linked across the trough.

<Figure caption="Nanopore reads from another isolate over one K12 depth trough, with the graph's depth curve and MAF below." src="/img/pangenome/long_reads.png" />

## Load the graph as a graph track {#opening-the-graph-in-the-graph-genome-view}

The [graph genome view plugin](/docs/user_guides/graph_genome_view) draws the
graph itself as a track of the linear view.
[`gfa-to-tabix build`](/docs/tutorials/pangenome_prepare_graph) indexes it by
following the K12 path, and takes the bubbles from pggb's undecomposed VCF
(`*.smooth.final.K12.vcf`), which has one record per bubble, where paths split
and rejoin. Rename it like the decomposed one:

```bash
in_pggb bash -c "bcftools annotate --rename-chrs /data/rename_chrs.tsv \
  /data/pggb/*.smooth.final.K12.vcf \
  | bcftools sort -Oz -o /data/ecoli_pggb_snarls.vcf.gz && tabix -C -p vcf /data/ecoli_pggb_snarls.vcf.gz"
```

<!-- from: scripts/build_ecoli_pangenome_graph.sh -->

```bash
gfa-to-tabix build pggb/*.smooth.final.gfa -o ecoli_pggb --reference K12 --snarls ecoli_pggb_snarls.vcf.gz
```

The command writes the segments and links, the bubbles from the snarl VCF, a
coarse tier with variants under 50 bp folded into the reference
(`ecoli_pggb.fold50`), the manifest `ecoli_pggb.graph.json` and
`ecoli_pggb.config.json`. For a GFA with paths, as pggb writes, the segment
index and the tier are in the contig layout, each segment under its coordinate
on the contig of a strain that has it. The `uri`s below are our hosted copy.

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "ecoli_pggb_segments",
  "name": "pggb graph segments (whole graph, by locus)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_pggb",
    "format": 2,
    "coarse": {
      "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_pggb.fold50",
      "format": 2,
      "aboveBpPerPx": 5
    }
  },
  "displayDefaults": {
    "labels": { "name": { "show": false }, "description": { "show": false } }
  },
  "displays": [
    { "type": "LinearGraphDisplay" },
    { "type": "LinearBasicDisplay" }
  ]
}
```

**File → Open track... → Add pangenome graph track** adds the same track from an
empty session:

<Video src="/media/pangenome/pggb_subgraph_launch.mp4" caption="Adding the graph track to a K12 session with File → Open track... → Add pangenome graph track." />

Type `chr:1,291,500-1,306,500`. Zoomed out past five bp per pixel, the track
draws the coarse tier, the graph with variants under 50 bp folded into the
reference, with charcoal where the strains differ. As it draws, the track also
folds each variant narrower than 10 pixels, and its key gives that width in bp.
The tier also loads as a separate track:

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "ecoli_pggb_tier50",
  "name": "pggb graph, variants under 50 bp folded (coarse tier)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_pggb.fold50",
    "format": 2
  },
  "displays": [
    { "type": "LinearGraphDisplay" },
    { "type": "LinearBasicDisplay" }
  ]
}
```

To set the tier beside the strains:

- In the tier track's menu, **Display types → Feature display** draws the tier's
  segments as a row at any zoom, marking where the strains differ.
- Turn on the [MAF track](#whole-genome-alignment-maf-projection) between the
  tier and the graph. A strain's MAF row breaks across each bubble the strain
  skips, so the MAF rows show which strains skip each bubble.
- Add a second copy of the K12 genes and keep the insertion sequences with
  **Filter by → Edit filters...** and `startsWith(feature.name || '','ins')`.

<Figure caption="K12 around two insertion sequences: the coarse tier with variants under 50 bp folded into the reference, the MAF's strain rows, and the graph track. The highlight is insH21." src="/img/pangenome/pggb_bubble_tier.png" />

A segment K12 lacks has coordinates on the strain that has it, and its
right-click menu opens that strain's genome there. Type
`chr:1,004,500-1,004,961`, right-click the CFT073 segment and pick **Open in
CFT073**.

<Video src="/media/pangenome/pggb_out_to_strain.mp4" caption="A node's menu on the CFT073 allele, and the CFT073 view its Open in entry adds." />

### Color each segment by its strain count {#strains-per-segment-as-a-track}

The index lists the strains that pass through each segment, and a feature track
over the same files colors each segment by their count:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "ecoli_pggb_carriage",
  "name": "pggb graph: strains per segment",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_pggb",
    "format": 2
  },
  "displayDefaults": {
    "displayMode": "collapsed",
    "labels": { "name": { "show": false }, "description": { "show": false } },
    "encoding": {
      "color": {
        "field": "sampleCount",
        "scale": {
          "domain": ["5", "4", "3", "2", "1"],
          "range": ["#bdbdbd", "#fed976", "#feb24c", "#fd8d3c", "#e31a1c"],
          "names": [
            "All 5 strains (core)",
            "4 strains",
            "3 strains",
            "2 strains",
            "1 strain (private)"
          ]
        },
        "legend": { "title": "Strains" }
      }
    }
  }
}
```

Type `chr:1,299,499-1,300,693`, the IS5 element. **Advanced → Edit plot...** in
the track menu shows the `encoding.color` block as text and applies edits live.

<Figure caption="The IS5 element: the depth curve over the strains-per-segment track. Red marks a segment K12 alone has." src="/img/pangenome/pggb_carriage_lane.png" />

## Reproduce it end to end

[`build_ecoli_pangenome_graph.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ecoli_pangenome_graph.sh)
runs every step above except the E146 read mapping. The script:

- downloads the assemblies and builds the graph with pggb
- writes the synteny, variant, MAF, depth, presence and graph tracks from it
- downloads JBrowse and writes a `config.json` with the assemblies, their gene
  tracks, every other track on this page, and a default session

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_pangenome_graph.sh
bash build_ecoli_pangenome_graph.sh
npx --yes serve ecoli_pangenome_graph_build/jbrowse2
```

`CONTAINER=singularity` forces the container runtime. To add genomes, add rows
to the strain table in the script; wfmash time grows with the square of the
genome count.

## See also

- [](/docs/user_guides/graph_genome_view)
- [](/docs/tutorials/pangenome_cactus)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/allvsall_synteny)
- [](/docs/tutorials/primate_orthologs_synteny)
- [](/docs/user_guides/maf_track)
- [](/docs/user_guides/multivariant_track)
- [](/docs/developer_guides/pif_format)

## External links

- [pggb](https://github.com/pangenome/pggb)
- [odgi](https://odgi.readthedocs.io/)
