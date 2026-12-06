---
title: Pangenome (Minigraph-Cactus)
description:
  Build a Minigraph-Cactus pangenome graph and load its linear projections in
  JBrowse
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Building a graph
---

We build a pangenome graph of five _E. coli_ strains with Minigraph-Cactus,
which lays the other strains onto a backbone from one reference, and turn its
outputs into tracks on the K12 genome. The same strains built with pggb go
through the same sections, so the two builders can be compared section by
section. One `cactus-pangenome` run writes the graph, a VCF, an odgi file, a HAL
alignment and short-read indexes. We:

- load the synteny, variants, whole-genome alignment (MAF), depth and per-strain
  presence as tracks on K12, and set both builders' depth in one track
- load the short reads of an isolate outside the graph, mapped through it, as an
  alignments track
- load the graph as a graph track in the force-directed layout
- set odgi viz's picture of the graph beside the presence heatmap on K12

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- `docker` or `singularity`, for the cactus image, which includes odgi,
  halSynteny, hal2maf, `vg` and `samtools`
- htslib (`bgzip`, `tabix`) and `python3`
- `node`, for the [JBrowse CLI](/docs/cli)
- the GraphGenomeView plugin, for
  [drawing the graph as a graph](#opening-the-graph-in-the-graph-genome-view).
  In your own JBrowse,
  [install it from the plugin store](/docs/user_guides/plugin_store)
- [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) 5.0.0 or later, for
  [indexing the graph](#index-the-graph)
- for the [whole build](#reproduce-it-end-to-end): the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI, `bedGraphToBigWig` (UCSC kentUtils), `samtools`, `unzip`, `wget` and
  ImageMagick, which the script uses to annotate its graph figure

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,bedGraphToBigWig,datasets,gfa-to-tabix,imagemagick -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs imagemagick
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib nodejs \
  ucsc-bedgraphtobigwig ncbi-datasets-cli imagemagick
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

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,bedGraphToBigWig,datasets,gfa-to-tabix,imagemagick -->

## The data

The page's commands fetch the five _E. coli_ RefSeq assemblies by accession and
build local files from them; run [the build script](#reproduce-it-end-to-end)
first, or follow the same commands on your own assemblies. The script fetches
the short reads too, and the graph track reads our hosted copy.

| What it is                                                                | File                                                                                                                  |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| K12                                                                       | [GCF_000005845.2_ASM584v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/005/845/GCF_000005845.2_ASM584v2/)       |
| Sakai                                                                     | [GCF_000008865.2_ASM886v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/008/865/GCF_000008865.2_ASM886v2/)       |
| CFT073                                                                    | [GCF_000007445.1_ASM744v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/007/445/GCF_000007445.1_ASM744v1/)       |
| NCTC86                                                                    | [GCF_002007705.1_ASM200770v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/002/007/705/GCF_002007705.1_ASM200770v1/) |
| IAI39                                                                     | [GCF_000026345.1_ASM2634v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/026/345/GCF_000026345.1_ASM2634v1/)     |
| KTa004 short reads mapped through the finished graph, forward mate, 80 MB | [DRR063408_1.fastq.gz](https://ftp.sra.ebi.ac.uk/vol1/fastq/DRR063/DRR063408/DRR063408_1.fastq.gz)                    |
| KTa004 short reads, reverse mate, 95 MB                                   | [DRR063408_2.fastq.gz](https://ftp.sra.ebi.ac.uk/vol1/fastq/DRR063/DRR063408/DRR063408_2.fastq.gz)                    |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                       | File                                                                                             |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| The graph's segments and links, tabix-indexed, which the graph track below reads | [ecoli_cactus.graph.bed.gz](https://jbrowse.org/demos/ecoli_pangenome/ecoli_cactus.graph.bed.gz) |

</details>

## Build the graph with cactus-pangenome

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

[Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)
(`cactus-pangenome`) builds a pangenome graph reference-first.
[minigraph](https://github.com/lh3/minigraph) lays down a backbone from the
reference you pick, and Cactus aligns every other sample onto it and normalizes
the result into a graph. It takes a **seqFile**: one `name<TAB>path` line per
sample.

```bash
cat > seqfile.txt <<'EOF'
K12     K12.fa
Sakai   Sakai.fa
CFT073  CFT073.fa
NCTC86  NCTC86.fa
IAI39   IAI39.fa
EOF
```

Contigs keep their plain names here (`chr`). Cactus applies
[PanSN](https://github.com/pangenome/PanSN-spec) `sample#haplotype#contig`
naming to the graph internally.

Every step runs in the same cactus image (Cactus also ships a
[binary release](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/BIN-INSTALL.md)
for a machine with no container runtime), so wrap the `docker run` once:

```bash
in_cactus() {
  docker run --rm -u "$(id -u):$(id -g)" -w /data -v "$PWD":/data \
    quay.io/comparative-genomics-toolkit/cactus:v3.2.1 "$@"
}
```

Under singularity,
`singularity exec --bind "$PWD":/data --pwd /data docker://<image>` replaces the
wrapper body. The [build script](#reproduce-it-end-to-end) picks the runtime off
`PATH`.

`--reference K12` makes K12 the minigraph backbone and the path every output is
decomposed against:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
in_cactus cactus-pangenome /data/js /data/seqfile.txt \
  --outDir /data/mc --outName ecoli --reference K12 \
  --vcf --gfa --gbz --odgi --viz --draw --giraffe --consCores 8
```

- `/data/js` is the [Toil](https://toil.readthedocs.io/) job store, and must not
  already exist on a fresh run.
- `--outName ecoli` prefixes every output file.
- `--vcf` deconstructs the graph into the variants track's input.
- `--odgi` writes the `.og` that the depth and presence tracks read.
- `--viz` writes the odgi raster shown at the end.
- `--giraffe` writes the indexes the read-mapping section needs
  (`mc/ecoli.d2.gbz` and its `.dist`/`.min`/`.zipcodes`), built over the graph
  filtered to sequence at least two haplotypes have.

## Load the genomes

Every projection is a track on a strain's assembly. We'll add K12, the reference
the projections map to, from a bgzip-compressed, indexed FASTA:

```json addassembly
{
  "name": "K12",
  "uri": "https://jbrowse.org/demos/ecoli_pangenome/K12.fa.gz"
}
```

Sakai, CFT073, NCTC86 and IAI39 load the same way, one assembly per strain,
named as in the `assemblyNames` of the tracks below.

Each strain's genes are a track on its assembly. Add `--include genome,gff3` to
the `datasets` download for the RefSeq annotation, then keep the chromosome's
features under the FASTA's name for it, `chr`:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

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

## Stack the strains in a synteny view (halSynteny)

[`halSynteny`](https://github.com/ComparativeGenomicsToolkit/hal) reads the
HAL's base-level alignment and emits synteny blocks per genome pair as PSL with
no sample tag in its sequence names. Run it once per pair of strains, and append
each pair to one PAF with PanSN `sample#0#chr` names:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
# $q, $t: the query and target strains of one pair
in_cactus halSynteny --queryGenome "$q" --targetGenome "$t" \
  /data/mc/ecoli.full.hal "/data/hs_${t}_${q}.psl"
# PSL to PAF; halSynteny keeps the query on +, so the 2nd strand character is
# the target's
awk -v OFS='\t' -v qn="${q}#0#chr" -v tn="${t}#0#chr" \
  '{ strand = (substr($9, 2, 1) == "-") ? "-" : "+";
     print qn, $11, $12, $13, strand, tn, $15, $16, $17, $1, ($13 - $12), 255 }' \
  "hs_${t}_${q}.psl" >> ecoli_cactus_ava.paf
```

Index the combined PAF so a range query fetches only the region in view:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
jbrowse make-pif ecoli_cactus_ava.paf --csi   # -> ecoli_cactus_ava.pif.gz (+ .csi)
```

Load it with an
[`MultiGenomeIndexedPAFAdapter`](/docs/config/multigenomeindexedpafadapter),
which maps each record to its strain by the PanSN `sample#` prefix on the
record:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_cactus_ava",
  "name": "MC graph: all-vs-all synteny (halSynteny)",
  "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
  "adapter": {
    "type": "MultiGenomeIndexedPAFAdapter",
    "uri": "ecoli_cactus_ava.pif.gz",
    "csi": true,
    "assemblyNames": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"]
  }
}
```

To stack the strains, the session gives a linear synteny view one panel per
strain and names the track once in `tracks`, which puts it on every band. **Add
→ Linear synteny view**, whose Quick start fills in a row per assembly the track
lists, opens the same view as this session:

```json session config=https://jbrowse.org/demos/ecoli_pangenome/config.json
{
  "defaultSession": {
    "name": "Minigraph-Cactus strains stacked",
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
        "tracks": ["ecoli_cactus_ava"],
        "filter": [{ "field": "length", "gte": 10000 }],
        "levelHeights": [110, 110, 110, 110],
        "encoding": { "color": "strand" }
      }
    ]
  }
}
```

In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
`encoding.color` is a color scale that maps each ribbon's `strand` to red where
the two strains run the same way and blue where one is inverted against the
other.

<Figure caption="The Minigraph-Cactus graph's halSynteny projection, the strains stacked and colored by strand." src="/img/pangenome_cactus/synteny.png" />

## Load the variants and alignment onto K12 {#whole-genome-alignment-maf-projection}

`--vcf` decomposes the graph against K12 with
[`vg deconstruct`](https://github.com/vgteam/vg), genotyped across the other
four strains. Its `CHROM` is already `chr`, so the `.gz` and `.tbi` Cactus wrote
load unchanged as a [`VariantTrack`](/docs/config_guides/variant_track):

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "ecoli_cactus_variants",
  "name": "MC graph: pangenome variants (vs K12)",
  "uri": "mc/ecoli.vcf.gz",
  "assemblyNames": ["K12"],
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "variantLayout": "columns",
      "rows": "haplotype"
    }
  ]
}
```

With `rows: "haplotype"` the track draws one row per strain, and with
`variantLayout: "columns"` it draws one column per variant. The
[multi-sample variant track guide](/docs/user_guides/multivariant_track) covers
columns versus genomic positions, the genotype colors, and clustering samples by
genotype.

`vg deconstruct` writes a record per snarl (vg's word for a bubble) at every
nesting level, so wide records are drawn over finer ones. `cactus-pangenome`
prunes that tree with [`vcfbub`](https://github.com/pangenome/vcfbub) by
default; `--vcfbub 0` turns that off, and `--vcfwave` realigns the remaining
records into primitive variants.

The MAF comes out of `mc/ecoli.full.hal`. `hal2maf --refGenome K12` roots every
block on K12, and the rows come out as `K12.chr`, `Sakai.chr`, and so on, the
`sample.contig` naming the MAF display splits species on:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/maf_to_bed.py
in_cactus hal2maf --refGenome K12 --noAncestors /data/mc/ecoli.full.hal /data/ecoli_cactus.maf
python3 maf_to_bed.py ecoli_cactus.maf ecoli_cactus.maf.bed
bgzip ecoli_cactus.maf.bed
tabix -C -p bed ecoli_cactus.maf.bed.gz
```

[`maf_to_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/maf_to_bed.py)
writes one line per block, which a
[`MafTabixAdapter`](/docs/config/maftabixadapter) reads. The streaming
[maf2bed](https://github.com/cmdcolin/maf2bed) converts this MAF too; see
[producing the tabix BED](/docs/config_guides/maf_track#producing-the-tabix-bed-from-a-maf).

```json addtrack
{
  "type": "MafTrack",
  "trackId": "ecoli_cactus_maf",
  "name": "MC graph: whole-genome alignment (MAF, vs K12)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "MafTabixAdapter",
    "samples": ["K12", "Sakai", "CFT073", "NCTC86", "IAI39"],
    "uri": "ecoli_cactus.maf.bed.gz",
    "csi": true
  }
}
```

Type `chr:2,554,000-2,570,000`.

<Figure caption="The HAL projected onto K12 as a MAF over chr:2,554,000-2,570,000, one row per strain, colored where each differs from K12." src="/img/pangenome_cactus/maf.png" />

A row with no colored columns shares its sequence with K12, and a row that stops
has no alignment to K12 there; the coverage band shows which case applies.

`samples` lists the rows in the order they are drawn. To order them by shared
graph content instead, build a tree from
[`odgi similarity`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_similarity.html)
and point `nhLocation` at it, as the
[pggb tutorial's MAF track](/docs/tutorials/pangenome_ecoli#whole-genome-alignment-maf-projection)
does:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/odgi_similarity_to_newick.py
# -D '#' -p 1: group the paths by sample, the first field of each PanSN name
in_cactus odgi similarity -i /data/mc/ecoli.full.og -D '#' -p 1 > ecoli_cactus_similarity.tsv
python3 odgi_similarity_to_newick.py ecoli_cactus_similarity.tsv ecoli_cactus.nh
```

Then add `"nhLocation": { "uri": "ecoli_cactus.nh" }` to the MAF track's
adapter.

## Plot depth and per-strain presence on K12

[`odgi depth`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_depth.html)
counts how many paths traverse the graph under each K12 base, and
[`odgi pav`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_pav.html)
splits that per strain. Both run over `mc/ecoli.full.og` in 500 bp windows of
K12's path, which Cactus names `K12#0#chr`:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
# the windows, and the reference length bedGraphToBigWig needs
reflen=$(awk '!/^>/ { c += length($0) } END { print c }' K12.fa)
printf 'chr\t%s\n' "$reflen" > chrom.sizes
awk -v p="K12#0#chr" -v len="$reflen" -v w=500 \
  'BEGIN { for (s = 0; s < len; s += w) { e = s + w; if (e > len) e = len
           print p "\t" s "\t" e } }' > depth_windows.bed

in_cactus odgi depth -i /data/mc/ecoli.full.og -b /data/depth_windows.bed |
  awk -v p="K12#0#chr" -v OFS='\t' '$1 == p && $4 + 0 == $4 { print "chr", $2, $3, $4 }' |
  sort -k1,1 -k2,2n > ecoli_cactus_depth.bedgraph
bedGraphToBigWig ecoli_cactus_depth.bedgraph chrom.sizes ecoli_cactus_depth.bw
```

Each other strain's path name ends in a subpath tag (`Sakai#0#chr#0`), so the
per-strain filter matches the sample prefix:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
in_cactus odgi pav -i /data/mc/ecoli.full.og -b /data/depth_windows.bed > pav.tsv
for strain in Sakai CFT073 NCTC86 IAI39; do
  awk -F'\t' -v OFS='\t' -v s="$strain" \
    '$5 ~ "^" s "#" && $6 + 0 == $6 { print "chr", $2, $3, $6 }' pav.tsv |
    sort -k1,1 -k2,2n > "pav_${strain}.bedgraph"
  bedGraphToBigWig "pav_${strain}.bedgraph" chrom.sizes "ecoli_cactus_pav_${strain}.bw"
done
```

The four bigWigs load as one heatmap track, a
[`MultiQuantitativeTrack`](/docs/config_guides/quantitative_track#many-signals-in-one-track)
with a row per strain, where a white column is a stretch that strain lacks:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "ecoli_cactus_pav",
  "name": "MC graph: per-strain presence (odgi pav, vs K12)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "Sakai",
        "uri": "ecoli_cactus_pav_Sakai.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "CFT073",
        "uri": "ecoli_cactus_pav_CFT073.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "NCTC86",
        "uri": "ecoli_cactus_pav_NCTC86.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "IAI39",
        "uri": "ecoli_cactus_pav_IAI39.bw"
      }
    ]
  },
  "displayDefaults": { "mark": "rect" }
}
```

Depth counts path **steps**, so a repeat that the graph builder folded onto one
run of nodes has a depth above the strain count. seqwish, pggb's graph builder,
folds the rrnC and rrnB operons onto each other, and Minigraph-Cactus keeps them
apart.

To compare the two builders, load both depth curves as rows of one track on a
fixed axis. `ecoli_pggb_depth.bw` is the depth bigWig the pggb tutorial writes,
and the track reads our hosted copy. Type `chr:3,935,000-3,955,000`, the rrnC
operon (a ribosomal RNA gene copy):

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "ecoli_depth_by_builder",
  "name": "Pangenome depth over K12, by builder (odgi depth)",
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
        "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_cactus_depth.bw"
      }
    ]
  },
  "displayDefaults": {
    "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 10 } } }
  }
}
```

<Figure caption="odgi depth over the rrnC operon against each builder's graph, on one axis." src="/img/pangenome_cactus/builders.png" />

## Map a new isolate through the graph

We'll map the short reads of a sample outside the graph through the whole
pangenome and project the result onto K12. A read that follows another strain's
path through a variable region has no mismatches or soft clips and maps to that
region's K12 coordinates. A read over sequence K12 lacks has no K12 coordinate
and stays unmapped.

`--giraffe` wrote the indexes during the build. `vg giraffe` emits a GAM, and
`vg surject` projects it onto one path as a BAM. The reads are _E. coli_ KTa004
([ENA DRR063408](https://www.ebi.ac.uk/ena/browser/view/DRR063408), Illumina
MiSeq), a strain not in the graph. The first 150,000 pairs of each mate are
enough to show the depth:

```bash
mkdir -p reads
for r in 1 2; do
  # awk reads to the end; head closes the pipe early and gzip dies of SIGPIPE
  gzip -dc "DRR063408_$r.fastq.gz" | awk 'NR<=600000' | gzip > "reads/sub_$r.fastq.gz"
done
```

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
# -Z/-d/-m/-z are the graph and the three indexes --giraffe built; -f takes
# the paired FASTQs, one flag per mate; -p shows progress
in_cactus vg giraffe -p \
  -Z /data/mc/ecoli.d2.gbz -d /data/mc/ecoli.d2.dist \
  -m /data/mc/ecoli.d2.shortread.withzip.min -z /data/mc/ecoli.d2.shortread.zipcodes \
  -f /data/reads/sub_1.fastq.gz -f /data/reads/sub_2.fastq.gz > mapped.gam

# -x is the graph the GAM was mapped against; -b writes BAM instead of GAM;
# -p is the path to surject onto, so the BAM's one reference sequence is that
# PanSN name; -N/-R set the sample name and read group on every read
in_cactus vg surject -x /data/mc/ecoli.d2.gbz -b -p K12#0#chr \
  -N KTa004 -R KTa004 /data/mapped.gam > mapped.raw.bam
```

The BAM's one reference sequence is the PanSN path name, which matches no
assembly. Rename it to the assembly's refName (`chr`) in the header, drop the
unmapped reads, then sort and index:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
samtools view -H mapped.raw.bam | sed 's|SN:K12#0#chr|SN:chr|' > reads_hdr.sam
samtools reheader reads_hdr.sam mapped.raw.bam > reads_reheader.bam
samtools view -b -F 4 reads_reheader.bam > reads_mapped.bam
samtools sort -o ecoli_cactus_reads.bam reads_mapped.bam
samtools index ecoli_cactus_reads.bam
```

The result loads as an ordinary alignments track:

```json addtrack
{
  "trackId": "ecoli_cactus_reads",
  "name": "KTa004 reads mapped through the graph (vs K12)",
  "uri": "ecoli_cactus_reads.bam",
  "assemblyNames": ["K12"]
}
```

Turn on **K12 genes** and type `chr:555,000-595,000`. KTa004's reads cover K12
on either side of the prophage that begins at _intD_ and nearly vanish across
it.

<Figure caption="KTa004's short reads, mapped through the graph and surjected onto K12, across the prophage that begins at intD." src="/img/pangenome_cactus/reads.png" />

`vg giraffe` rewrites `ecoli.d2.dist` as it runs, leaving it newer than the
`.min` and `.zipcodes` built from it, so a second run refuses to start. `touch`
the two derived files before re-mapping.

## Load the graph as a graph track {#opening-the-graph-in-the-graph-genome-view}

The [graph genome view plugin](/docs/user_guides/graph_genome_view) draws the
graph as a track of the linear view.

### Index the graph

[`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) indexes the base-level
graph, where every SNP is a bubble. That GFA has no rGFA tags, so `--reference`
makes the command place segments by following the reference's path lines:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
# --layout contig: each segment under its coordinate on its strain's contig
gfa-to-tabix mc/ecoli.gfa.gz --layout contig --reference K12 -o ecoli_cactus
```

The command writes the segment and link index alone, with no bubble file or
coarse tier; the `uri` below is our hosted copy.

```json addtrack
{
  "type": "GraphTrack",
  "trackId": "ecoli_cactus_segments",
  "name": "MC graph: segments (whole graph, by locus)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_cactus",
    "format": 2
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

Turned on, the track draws the window as a graph on K12's coordinates; **Display
types → Feature display** in its menu draws the segments as a row.

**File → Open track... → Add pangenome graph track** adds the same track from an
empty session:

<Video src="/media/pangenome_cactus/subgraph_launch.mp4" caption="Adding the graph track to an empty K12 session with File → Open track... → Add pangenome graph track." />

The index holds an `SB:H:` bitmask of the strains that pass through each
segment, and a feature track over the same files colors each segment by their
count:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "ecoli_cactus_carriage",
  "name": "MC graph: strains per segment",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/ecoli_cactus",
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

Past the flagellar operon, K12 has an IS1 element (a short insertion sequence)
the other four lack. To see it:

- Type `chr:1,978,100-1,979,700`.
- Turn on the strains-per-segment track.
- Show the [MAF track](#whole-genome-alignment-maf-projection) above the graph:
  the strains-per-segment track shows how many strains have each segment, and
  the MAF's rows show which.

<Figure caption="1.6 kb of K12 past flhD as tracks above and as the graph track below. The shaded span is the IS1 element." src="/img/pangenome_cactus/graph_bubble.png" />

In the track menu, **Show → Show links that skip reference** hides the dashed
link the graph track draws for the other four strains' route, which is labelled
with the length of the node it skips.

## Compare odgi viz's node order with K12's coordinates

Open `mc/ecoli.viz/chr.full.viz.png`, the
[`odgi viz`](https://odgi.readthedocs.io/en/latest/rst/commands/odgi_viz.html)
raster `--viz` wrote, with one row per strain and graph node order on the
horizontal axis.

<Figure caption="The graph drawn by odgi viz, one row per strain, on graph node order. The gold band marks the locus the next figure opens." src="/img/pangenome_cactus/graph.png" />

The `odgi pav` track contains the same paths, drawn on K12's coordinates. The
gold band marks `chr:1,000,000-1,100,000` in both.

<Figure caption="The same paths and colors on K12's coordinates." src="/img/pangenome_cactus/graph_correspondence.png" />

The graph axis is in pangenome bases, so a locus where other strains have
sequence K12 lacks takes up more of it.

## Reproduce it end to end

[`build_ecoli_pangenome_cactus.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ecoli_pangenome_cactus.sh)
runs every step above. It:

- downloads the five RefSeq genomes, keeping only each one's chromosome, and
  runs `cactus-pangenome`
- converts the HAL, VCF, `odgi depth` and `odgi pav` into the projections above,
  and maps the KTa004 reads
- indexes the base-level graph by following the reference's paths, with the
  command under [Index the graph](#index-the-graph)
- writes a `config.json` with the assemblies, per-strain gene tracks, the
  projection and segments tracks, the plugin declaration and a default session

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_pangenome_cactus.sh
bash build_ecoli_pangenome_cactus.sh   # builds ./ecoli_cactus_build/jbrowse2
npx --yes serve ecoli_cactus_build/jbrowse2
```

The script needs the tools under [Prerequisites](#prerequisites); force a
container runtime with `CONTAINER=singularity`.

## See also

- [](/docs/tutorials/pangenome_ecoli)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/allvsall_synteny)
- [](/docs/user_guides/graph_genome_view)
- [](/docs/user_guides/maf_track)

## External links

- [Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)
