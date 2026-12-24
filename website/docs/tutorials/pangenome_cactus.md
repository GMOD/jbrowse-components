---
title: 'Build a pangenome from your own assemblies (Minigraph-Cactus)'
sidebar_label: Pangenome (Minigraph-Cactus)
description:
  Align several assemblies into a pangenome with Minigraph-Cactus, stack them as
  rows with their genes in JBrowse, list their differences as variants, open the
  graph and map a new strain's reads through it
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Building a graph
---

Strains of one species can differ by whole genes, and a genome browser on one
reference leaves out the genes that reference lacks. With several assemblies,
you can align them all into one pangenome and read off which genes each has. We
do this for five strains of _E. coli_. Below are the genes around the _lac_
operon, the lactose genes, in each.

<Figure caption="The genes around the lac operon in five E. coli strains, one strain per row. A ribbon joins sequence that aligns between a row and the next; it is blue where one of them is inverted." src="/img/pangenome_cactus/rows_lac.png" />

We build the pangenome, stack the strains as above, list the differences between
them as variants, open the pangenome as a graph, and map the reads of a sixth
strain through it. To use your own assemblies, put them in the
[seqFile](#build-the-pangenome) in place of the _E. coli_ strains.

## Pick the builder for your assemblies {#which-graph-builder}

| Your panel                                                                                    | Builder          | Tutorial                               |
| --------------------------------------------------------------------------------------------- | ---------------- | -------------------------------------- |
| Assemblies of one species, one of them a good reference. You want variants of every size      | Minigraph-Cactus | This one                               |
| You only need structural variants, of 50 bp and up, or Minigraph-Cactus would take too long   | minigraph        | [](/docs/tutorials/pangenome_celegans) |
| One genome has stretches at another place than the rest, and no genome should be the backbone | pggb             | [](/docs/tutorials/pangenome_ecoli)    |

If you have a graph file already, [](/docs/tutorials/pangenome_prepare_graph)
turns it into tracks.

:::caution Experimental

The graph view is a beta plugin. We welcome your [feedback](/contact).

:::

## Prerequisites

- `docker` or `singularity`, for the cactus image, which includes halSynteny,
  `vg` and odgi
- `samtools`, htslib (`bgzip`, `tabix`) and `unzip`
- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI
- `node`, for the [JBrowse CLI](/docs/cli)
- for [the graph](#open-the-graph):
  [`gfa-to-tabix`](https://github.com/GMOD/gfa-to-tabix) and, in your own
  JBrowse, the GraphGenomeView plugin
  [from the plugin store](/docs/user_guides/plugin_store)
- for [the reads](#map-a-new-isolate-through-the-graph): `fasterq-dump`
  (sra-tools)

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,datasets,sra-tools,gfa-to-tabix@6.5.0+ -->

```bash
# Debian/Ubuntu
sudo apt install samtools tabix nodejs sra-toolkit
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools htslib nodejs \
  ncbi-datasets-cli sra-tools
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
# gfa-to-tabix 6.5.0 or later
cargo install gfa-to-tabix
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,htslib,node,jbrowse-cli,datasets,sra-tools,gfa-to-tabix@6.5.0+ -->

## The data

The commands fetch five RefSeq assemblies and one set of short reads by
accession. [The build script](#reproduce-it-end-to-end) runs them all.

| What it is                                                                                     | File                                                                                                                  |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| K12                                                                                            | [GCF_000005845.2_ASM584v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/005/845/GCF_000005845.2_ASM584v2/)       |
| Sakai                                                                                          | [GCF_000008865.2_ASM886v2/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/008/865/GCF_000008865.2_ASM886v2/)       |
| CFT073                                                                                         | [GCF_000007445.1_ASM744v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/007/445/GCF_000007445.1_ASM744v1/)       |
| NCTC86                                                                                         | [GCF_002007705.1_ASM200770v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/002/007/705/GCF_002007705.1_ASM200770v1/) |
| IAI39                                                                                          | [GCF_000026345.1_ASM2634v1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/026/345/GCF_000026345.1_ASM2634v1/)     |
| KTa004 short reads mapped through the finished graph, fetched by accession with `fasterq-dump` | [DRR063408](https://www.ncbi.nlm.nih.gov/sra/DRR063408)                                                               |

## Build the pangenome

Minigraph-Cactus needs a FASTA per assembly. We keep each strain's chromosome,
named `chr`:

```bash
# $acc: the RefSeq accession; $strain: the name the graph gives the sample
datasets download genome accession "$acc" --include genome,gff3 --filename "$strain.zip"
unzip -o "$strain.zip" -d "$strain"
# keep the first record, the chromosome, renamed chr; the rest are plasmids
awk '/^>/{n++; if (n == 1) print ">chr"; next} n == 1' \
  "$strain"/ncbi_dataset/data/*/*.fna > "$strain.fa"
```

The seqFile lists the assemblies, a name and a path per line. Name the two
haplotypes of a diploid sample `sample.1` and `sample.2`.

```bash
cat > seqfile.txt <<'EOF'
K12     K12.fa
Sakai   Sakai.fa
CFT073  CFT073.fa
NCTC86  NCTC86.fa
IAI39   IAI39.fa
EOF
```

Each step below runs in the cactus image, so wrap `docker run` once. Under
singularity, `singularity exec --bind "$PWD":/data --pwd /data docker://<image>`
replaces the wrapper's body.

```bash
in_cactus() {
  docker run --rm -u "$(id -u):$(id -g)" -w /data -v "$PWD":/data \
    quay.io/comparative-genomics-toolkit/cactus:v4.0.0 "$@"
}
```

[Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)
lays out the `--reference` genome first and aligns the others onto it. Variants
and the graph's tracks are on that genome's coordinates, so pick the assembly
you know best. The five strains take about ten minutes on 12 cores:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh omits: --odgi -->

```bash
# /data/js: the job store, which must not exist yet
# --outName: the prefix of every output file
# --vcf --vcfwave: the variants, split into separate differences
# --gfa: the graph; --giraffe: the indexes that short-read mapping needs
in_cactus cactus-pangenome /data/js /data/seqfile.txt \
  --outDir /data/mc --outName ecoli --reference K12 \
  --vcf --vcfwave --gfa --giraffe --consCores 8
```

## Load the strains and their genes

Each strain is an assembly in JBrowse, from a bgzipped and indexed FASTA. A
`jbrowse.org` address in a config here is our copy of the file. To load yours,
put it and its index beside `config.json` and give its name instead.

```bash
bgzip -k "$strain.fa"
samtools faidx "$strain.fa.gz"
```

```json addassembly
{
  "name": "K12",
  "uri": "https://jbrowse.org/demos/ecoli_pangenome/K12.fa.gz"
}
```

The rows draw each strain's genes from a gene track on that strain. Rename the
chromosome in the GFF3 to `chr`:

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

Load the four other strains and their genes in the same way, with the same
pattern of names (`Sakai_genes`). For assemblies without an annotation, lift the
reference's genes onto them with
[Liftoff](/docs/tutorials/pangenome_celegans#lane-genes).

## Stack the strains as rows

Cactus also writes the alignment of all the strains as a HAL file.
[`halSynteny`](https://github.com/ComparativeGenomicsToolkit/hal) lists the
blocks that align between two strains. Run it for each pair and append the
blocks to one PAF, with the strain in front of each sequence name (`K12#0#chr`):

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
# $q, $t: the two strains of a pair
# --maxAnchorDistance: a longer gap in either strain ends the block, so a
#   missing gene leaves a gap between ribbons
in_cactus halSynteny --minBlockSize 1000 --maxAnchorDistance 2000 \
  --queryGenome "$q" --targetGenome "$t" \
  /data/mc/ecoli.full.hal "/data/hs_${t}_${q}.psl"
# PSL to PAF; the second strand character is the target's
awk -v OFS='\t' -v qn="${q}#0#chr" -v tn="${t}#0#chr" \
  '{ strand = (substr($9, 2, 1) == "-") ? "-" : "+";
     print qn, $11, $12, $13, strand, tn, $15, $16, $17, $1, ($13 - $12), 255 }' \
  "hs_${t}_${q}.psl" >> ecoli_cactus_ava.paf
```

Index the PAF, so JBrowse fetches the region in view:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
# --no-coarse: the blocks have no CIGAR to simplify for zoomed-out views
jbrowse make-pif ecoli_cactus_ava.paf --csi --no-coarse
```

`assemblyNames` gives the order of the rows, `laneGeneTracks` the gene track
each row draws, and `encoding.color` colors a gene by the first three letters of
its name, which genes of one pathway share in _E. coli_:

```json addtrack loc=chr:353,001-380,500
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_cactus_rows",
  "name": "MC graph: strains as rows (halSynteny)",
  "assemblyNames": ["K12", "CFT073", "Sakai", "NCTC86", "IAI39"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "https://jbrowse.org/demos/ecoli_pangenome/cactus/ecoli_cactus_ava.pif.gz",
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
            "domain": ["cyn", "lac", "mhp"],
            "range": ["#ff7f0e", "#d62728", "#1f77b4"],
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

Click **Open or rebuild this view** under the figure at the top, then **Open in
JBrowse Web**. It shows this track at the _lac_ operon, with K12 as the top row.

- **CFT073 lacks two groups of genes.** The ribbons from K12 close to a point
  where it has no _cyn_ genes, for breaking down cyanate, and again where it has
  no _mhp_ genes, for phenylpropanoid acids. It has the _lac_ genes between
  them.
- **Sakai has two genes the others lack**, between _lacI_ and _mhpR_.
- **IAI39 has every gene, in reverse.** Its ribbon is blue because this part of
  the chromosome is inverted. JBrowse draws the row from right to left so that
  the genes line up, and says so beside the row's name.

The rows follow K12 anywhere in the genome. Type another location in the box at
the top, and each row moves to the stretch that aligns there. To see the strain
of a row on its own, use the ⋮ menu beside the row's name.

## List the differences as variants

`--vcf` writes a VCF of the graph against K12 with a genotype for each other
strain, and `--vcfwave` splits its records into separate differences. The filter
hides those under 50 bp, which are most of them:

```json addtrack loc=chr:354,901-379,900
{
  "type": "VariantTrack",
  "trackId": "ecoli_cactus_variants_50bp",
  "name": "MC graph: variants of 50 bp and up (vs K12)",
  "uri": "mc/ecoli.wave.vcf.gz",
  "assemblyNames": ["K12"],
  "displayDefaults": {
    "rows": "haplotype",
    "filter": ["jexl:alleleLength(feature)>=50"],
    "records": { "labels": { "name": { "show": false } } }
  }
}
```

The track draws one row per strain, colored where the strain differs from K12.
Open the track selector with the list button at the top left of the view. Turn
off the rows, type `chr:354,901-379,900`, and turn on **K12 genes** and this
track.

<Figure caption="Variants of 50 bp and up around the lac operon, one row per strain, under K12's genes. Each bar covers the stretch of K12 its record covers." src="/img/pangenome_cactus/variants_lac.png" />

- CFT073's first bar is the deletion of the _cyn_ genes, and its second that of
  the _mhp_ genes.
- Sakai's long bar is on the same record as CFT073's second one, in another
  color, because it is another allele: an insertion of the two extra genes, not
  a deletion. A bar covers the stretch of K12 its record covers, so read the
  record's label for what each allele is.
- IAI39's inversion has no record of its own. The rows show it.

## Open the graph {#open-the-graph}

A pangenome graph stores sequence that strains share once, and branches where
they differ. The [graph genome view plugin](/docs/user_guides/graph_genome_view)
draws the part of it in view. `gfa-to-tabix` indexes the graph by its position
on K12:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
# each strain's route through the graph, for zoomed-in views, and the same graph
# without variants under 1,000 bp, for zoomed-out views
gfa-to-tabix build mc/ecoli.gfa.gz -o ecoli_cactus --reference K12 --tier 1000
```

`walksUri` and `coarse` take the two files without their endings. A relative
`walksUri` is read from the folder of JBrowse's `index.html`, not from
`config.json`. `assemblyNameToPanSN` gives K12's name in the graph, where Cactus
numbers the reference's haplotype 0. The two colors paint K12's sequence light
and the rest dark, and the genes as the rows above do:

```json addtrack loc=chr:354,901-379,900
{
  "type": "GraphTrack",
  "trackId": "ecoli_cactus_graph",
  "name": "Minigraph-Cactus graph (by locus)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksUri": "https://jbrowse.org/demos/ecoli_pangenome/cactus/ecoli_cactus.K12",
    "coarse": {
      "uri": "https://jbrowse.org/demos/ecoli_pangenome/cactus/ecoli_cactus.fold1000",
      "format": 2,
      "foldBelowBp": 1000
    },
    "assemblyNameToPanSN": {
      "K12": "K12#0"
    }
  },
  "displays": [
    {
      "type": "LinearGraphDisplay",
      "nodes": {
        "encoding": {
          "color": {
            "field": "rank",
            "scale": {
              "type": "threshold",
              "domain": [1],
              "range": ["#c9ced6", "#3b3f46"],
              "names": ["K12", "not in K12"],
              "invalid": "#3b3f46"
            },
            "legend": { "invalid": "not in K12" }
          }
        }
      },
      "genes": {
        "encoding": {
          "color": {
            "field": "jexl:substring(feature.name || '', 0, 3)",
            "scale": {
              "domain": ["cyn", "lac", "mhp"],
              "range": ["#ff7f0e", "#d62728", "#1f77b4"],
              "unknown": "#9a9a9a"
            },
            "legend": {
              "title": "Gene name"
            }
          }
        }
      }
    }
  ]
}
```

Turn off the genes and the variants, turn the rows back on, and turn on
**Minigraph-Cactus graph (by locus)** below them. **Hide lane**, in the ⋮ menu
beside a row's name, takes a row out; we keep CFT073 and Sakai.

<Figure caption="K12, CFT073 and Sakai as rows, above the graph of all five strains, with the genes in the same colors. An arc skips part of K12, and a dark loop is sequence K12 lacks." src="/img/pangenome_cactus/graph_lac.png" />

Each arc is labeled with how much of K12 it skips. CFT073 takes the 3.7 kb arc
past the _cyn_ genes and the 9.1 kb arc past the _mhp_ genes, the same genes its
row lacks. The _lac_ genes between them have no way around, so every strain has
them.

The dark loop between _lacI_ and _mhpR_ is Sakai's two extra genes, 1.8 kb, and
the one between _codA_ and _cynR_ is 1.5 kb of IAI39's. The one that leaves the
frame at the right is 8.1 kb of Sakai's.

## Map a new strain's reads through the graph {#map-a-new-isolate-through-the-graph}

Reads of a strain outside the pangenome can be aligned to the graph, where they
can follow any of the five strains, and then placed on K12. We use Illumina
reads of _E. coli_ KTa004, the first 150,000 pairs:

```bash
mkdir -p reads
fasterq-dump --split-files DRR063408
for r in 1 2; do
  # four lines per read
  awk 'NR<=600000' "DRR063408_$r.fastq" | gzip > "reads/sub_$r.fastq.gz"
done
```

`vg giraffe` aligns them to the graph with the indexes that `--giraffe` wrote,
and `vg surject` writes the alignments on K12's sequence as a BAM:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
in_cactus vg giraffe -p \
  -Z /data/mc/ecoli.d2.gbz -d /data/mc/ecoli.d2.dist \
  -m /data/mc/ecoli.d2.shortread.withzip.min -z /data/mc/ecoli.d2.shortread.zipcodes \
  -f /data/reads/sub_1.fastq.gz -f /data/reads/sub_2.fastq.gz > mapped.gam

# -i: the two reads of a pair follow each other in the file
# -p: the sequence to place the reads on
# -N, -R: the sample name and read group
in_cactus vg surject -x /data/mc/ecoli.d2.gbz -b -i --read-length short \
  -p K12#0#chr -N KTa004 -R KTa004 /data/mapped.gam > mapped.raw.bam
```

The BAM names its sequence `K12#0#chr`. Rename it to `chr`, drop the unmapped
reads, then sort and index:

<!-- from: scripts/build_ecoli_pangenome_cactus.sh -->

```bash
samtools view -H mapped.raw.bam | sed 's|SN:K12#0#chr|SN:chr|' > reads_hdr.sam
samtools reheader reads_hdr.sam mapped.raw.bam > reads_reheader.bam
samtools view -b -F 4 reads_reheader.bam > reads_mapped.bam
samtools sort -o ecoli_cactus_reads.bam reads_mapped.bam
samtools index ecoli_cactus_reads.bam
```

```json addtrack
{
  "trackId": "ecoli_cactus_kta004_reads",
  "name": "KTa004 reads mapped through the graph (vs K12)",
  "uri": "ecoli_cactus_reads.bam",
  "assemblyNames": ["K12"]
}
```

Turn off the variants and the graph, type `chr:555,000-595,000`, and turn on
**KTa004 reads mapped through the graph (vs K12)**.

<Figure caption="KTa004's short reads, mapped through the graph and placed on K12. The shaded stretch is a prophage of K12's with few reads on it." src="/img/pangenome_cactus/reads.png" />

KTa004 lacks the prophage, so few reads align from _intD_ to its far end. A read
from sequence that K12 lacks has no place here and is left out, so to find such
sequence, assemble the strain and add it to the seqFile.

To map more reads later, first
`touch mc/ecoli.d2.shortread.withzip.min mc/ecoli.d2.shortread.zipcodes`.
Giraffe rewrites the `.dist` file as it runs, and then refuses indexes older
than it.

## Reproduce it end to end

[`build_ecoli_pangenome_cactus.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_ecoli_pangenome_cactus.sh)
runs every step above. It:

- downloads the five genomes and runs `cactus-pangenome`
- makes the rows, the variants, the graph track and the read alignments
- downloads JBrowse and writes a `config.json` with the strains, their genes and
  these tracks, which opens on the figure at the top

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_ecoli_pangenome_cactus.sh
bash build_ecoli_pangenome_cactus.sh
npx --yes serve ecoli_cactus_build/jbrowse2
```

`CONTAINER=singularity` picks the container program.

## See also

- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/graph_genome_view)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/synteny_visualization)

## External links

- [Minigraph-Cactus](https://github.com/ComparativeGenomicsToolkit/cactus/blob/master/doc/pangenome.md)
- [vg](https://github.com/vgteam/vg)

## Citations

- Hickey et al. (2024).
  [Pangenome graph construction from genome alignments with Minigraph-Cactus](https://doi.org/10.1038/s41587-023-01793-w)
- Krasheninnikova et al. (2020).
  [halSynteny: a fast, easy-to-use conserved synteny block construction method for multiple whole-genome alignments](https://doi.org/10.1093/gigascience/giaa047)
- Sirén et al. (2021).
  [Pangenomics enables genotyping of known structural variants in 5202 diverse genomes](https://doi.org/10.1126/science.abg8871),
  the method paper for `vg giraffe`
