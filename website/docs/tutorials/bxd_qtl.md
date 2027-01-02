---
title: QTL mapping (BXD mice)
sidebar_label: QTL mapping (BXD)
description:
  Load a trait scan as a Manhattan plot, paint each strain's parental blocks
  under it, and see which parent's copy goes with the coat color
guide_category: Tutorials
tutorial_category: Cohorts and populations
---

BXD mice are inbred strains descended from two parents, B6 and D2, so each
strain's genome is a mosaic of B6 and D2 blocks. A trait scan finds where
strains with one parent's block differ from the rest. We follow a coat-color
scan to its peak on chr4, at _Tyrp1_, and see which strains have which parent's
copy.

<Figure caption="The coat-color scan over chr4, above one row per strain, B6 blocks in blue, D2 in red and heterozygous in grey. Rows are grouped by coat color." src="/img/qtl/bxd_tyrp1_locus.png" />

## Prerequisites

- `curl`, to fetch the genotypes and phenotypes
- [`jq`](https://jqlang.org/), to turn the coat-color scores into row groups
- `python3`, for the painting
- htslib (`bgzip`, `tabix`), for the painting
- `node`, for the [JBrowse CLI](/docs/cli)'s `sort-bed`
- a JBrowse instance to add the tracks to
  ([web quickstart](/docs/quickstart_web) or
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,node,jbrowse-cli -->

## The data

GeneNetwork's API needs a token, so these are copies on jbrowse.org. The tracks
read hosted results too, so you can follow along without running the commands.

| What it is                                                                                                                                 | File                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Consensus genotypes, 11 MB, as GeneNetwork served them in October 2026 ([Wang et al. 2016](https://doi.org/10.1038/ncomms10464))           | [BXD.geno](https://jbrowse.org/demos/bxd/BXD.geno)                                   |
| Phenotypes, one row per strain and one column per trait, 5 MB, from [R/qtl2's BXD dataset](https://github.com/rqtl/qtl2data/tree/main/BXD) | [bxd_pheno.csv](https://jbrowse.org/demos/bxd/bxd_pheno.csv)                         |
| GeneNetwork's GEMMA scan of coat color (trait 11280)                                                                                       | [bxd_gwas_coatcolor.tsv.gz](https://jbrowse.org/demos/bxd/bxd_gwas_coatcolor.tsv.gz) |

## Paint each strain's B and D blocks

The painting has one row per strain, each block colored by genotype. In the
`.geno` file each row is a marker, with its mm10 position in `Mb`, and each
column is a strain. Genotypes are `B` (B6), `D` (D2), `H` (heterozygous) or `U`
(unknown):

```text
@name:BXD
@mat:B
@pat:D
Chr  Locus         cM    Mb        BXD1  BXD2  BXD5  ...
1    rs31443144    0.11  3.010274  B     B     D     ...
1    rs6269442     0.21  3.492195  B     B     D     ...
```

[`bxd_geno_to_painting_bed.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/bxd_geno_to_painting_bed.py)
writes one colored BED interval per run of markers with the same genotype, with
the strain in a `sample` column. It leaves `U` blank and skips the F1 hybrids,
which are not part of the scan:

```text
#chrom  chromStart  chromEnd   name  score strand thickStart thickEnd itemRgb      sample  genotype
chr1    3001490     20291558   B     0     .      3001490    20291558 65,105,225   BXD1    B
chr1    20291558    53451539   D     0     .      20291558   53451539 220,60,50    BXD1    D
chr1    53451539    69355875   B     0     .      53451539   69355875 65,105,225   BXD1    B
```

Run it, then sort, compress and index the result:

<!-- from: scripts/bxd_build_demo.sh -->

```bash
curl -fO https://jbrowse.org/demos/bxd/BXD.geno
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/bxd_geno_to_painting_bed.py
python3 bxd_geno_to_painting_bed.py BXD.geno bxd_painting.bed
jbrowse sort-bed bxd_painting.bed | bgzip > bxd_painting.bed.gz
tabix -p bed bxd_painting.bed.gz
```

[`sort-bed`](/docs/cli#jbrowse-sort-bed) keeps the `#` header on top, where the
adapter reads the column names.

## Load the mm10 assembly

The marker positions are on `mm10`:

```json addassembly genome=mm10
{
  "name": "mm10",
  "aliases": ["GRCm38"],
  "uri": "https://jbrowse.org/genomes/mm10/fasta/mm10.fa.gz",
  "refNameAliases": {
    "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/mm10/bigZips/latest/mm10.chromAlias.txt"
  },
  "cytobands": "https://jbrowse.org/ucsc/mm10/cytoBandIdeo.bed.gz"
}
```

The figures also show NCBI's RefSeq genes as a track:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "mm10_ncbi_refseq",
  "name": "NCBI RefSeq genes (mm10)",
  "assemblyNames": ["mm10"],
  "adapter": {
    "type": "GtfTabixAdapter",
    "gtfGzLocation": {
      "uri": "https://jbrowse.org/demos/bxd/mm10.ncbiRefSeq.sorted.gtf.gz"
    },
    "index": {
      "location": {
        "uri": "https://jbrowse.org/demos/bxd/mm10.ncbiRefSeq.sorted.gtf.gz.tbi"
      }
    }
  }
}
```

The painting track uses a
[`LinearMultiRowFeatureDisplay`](/docs/user_guides/multirow_feature_track), with
one row per `sample`. For your own strains, change `uri` to your indexed BED.

```json addtrack loc=chr4
{
  "type": "FeatureTrack",
  "trackId": "bxd_chromosome_painting_mm10",
  "name": "BXD chromosome painting (GeneNetwork, 198 strains)",
  "assemblyNames": ["mm10"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/bxd/bxd_painting.bed.gz"
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "sample",
      "encoding": {
        "color": {
          "scale": {
            "type": "identity",
            "domain": ["rgb(65,105,225)", "rgb(220,60,50)", "rgb(150,150,150)"],
            "names": ["B (C57BL/6J)", "D (DBA/2J)", "H (heterozygous)"]
          },
          "legend": { "title": "Genotype" }
        }
      }
    }
  ]
}
```

[`encoding.color`](/docs/config/featureencoding/#slot-color) here is an
`identity` scale: it keeps the file's `itemRgb` colors, and `names` says which
genotype each one is. To see only B against D, hide `H` under **Categories** in
the track menu.

## Load the coat-color QTL scan as a Manhattan track

GeneNetwork ran this scan with GEMMA, a mixed model that accounts for how
related the strains are. The file is an indexed table with one line per marker
and its LOD score (log odds of linkage):

```text
#chrom  start     end       name        score strand lod
chr4    81304223  81304224  rs3708061   .     .      48.1126
```

For your own scan, write the same table with its `#` header, sort it with
`jbrowse sort-bed`, then run `bgzip` and `tabix -p bed` on it.

A `GWASTrack` plots one column of that file
([GWAS track guide](/docs/config_guides/gwas_track)):

- [`scoreColumn`](/docs/config/gwasadapter/#slot-scorecolumn) names the column.
  The default is `neg_log_pvalue`, a pre-computed `-log10(p)`.
- [`scoreTransform`](/docs/config/gwasadapter/#slot-scoretransform) is left out,
  since a LOD is plotted as is. Set it for a raw or natural-log p-value.

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "bxd_gwas_coatcolor_mm10",
  "name": "BXD QTL: coat color (GEMMA)",
  "assemblyNames": ["mm10"],
  "adapter": {
    "type": "GWASAdapter",
    "uri": "https://jbrowse.org/demos/bxd/bxd_gwas_coatcolor.tsv.gz",
    "scoreColumn": "lod"
  },
  "displayDefaults": {
    "encoding": { "y": { "axis": { "title": "LOD" } } }
  }
}
```

## Facet the strains by coat color at Tyrp1

GeneNetwork scores coat color as black 4, grey 3, brown 2 and dilute brown 1, in
the phenotype file's `11280` column. This `jq` call turns the scores into:

- [`rows.groups`](/docs/config/markrows/#slot-groups), one entry per score, with
  a regex matching its strains
- [`rows.color`](/docs/config/markrows/#slot-color), which pairs each group with
  its coat color, and `""`, the strains in no group, with light purple

<!-- from: scripts/bxd_build_demo.sh -->

```bash
curl -fO https://jbrowse.org/demos/bxd/bxd_pheno.csv
jq -Rn --arg trait 11280 '
  { "4": ["black", "rgb(30,30,30)"], "3": ["grey", "rgb(150,150,160)"],
    "2": ["brown", "rgb(130,80,40)"], "1": ["dilute brown", "rgb(210,175,130)"] } as $class
  | [ inputs | select(startswith("#") | not) | split(",") ]
  | (.[0] | index($trait)) as $col
  | [ .[1:][] | { strain: .[0], score: .[$col] } | select($class[.score]) ]
  | group_by(.score) | reverse
  | map($class[.[0].score] + [map(.strain) | join("|")])
  | { groups: map({ match: ("^(" + .[2] + ")$"), group: .[0] }),
      color: { field: "group", scale: { domain: (map(.[0]) + [""]),
                                range: (map(.[1]) + ["rgb(190,150,220)"]) } } }' \
  bxd_pheno.csv > coatColor.json
```

Print them as the painting's `facet` and `rows` settings:

```bash
jq '{ facet: "group", rows: ({ field: "sample" } + .) }' coatColor.json
```

Then apply them:

1. Choose **Advanced → Edit plot...** in the painting's track menu.
2. Replace the `rows` setting with the two printed ones, without their outer
   braces. Keep `encoding`, since a setting deleted from the text returns to its
   default.
3. Press **Apply**.

The painting splits into one section per coat color, black at the top, with the
coat color in a bar at the left of each row. The six strains with no score, or
one between two steps, form an unnamed section at the bottom. Their bar is light
purple, and the key lists them as "(no value)".

[config_bxd.json](https://jbrowse.org/code/jb2/main/test_data/config_bxd.json)
has the finished track, as `bxd_chromosome_painting_mm10`.

To get the figure at the top of the page:

1. Open chr4 with the genes, the scan and the painting. If a track says there is
   too much data to show, click **Force load**.
2. Choose **Filter by → Edit filters...** in the gene track's menu and enter
   `jexl:feature.name=='Tyrp1'`.

Under the peak, nearly all the brown and dilute brown strains have the D2 copy,
and nearly all the black and grey strains have B6.

## Repeat the coat-color facets at the chr9 peak

The chr9 peak is at _Myo5a_, the dilute locus, whose mutation lightens coat
color. Open chr9 with the same tracks and filter the genes to _Myo5a_:

<Figure src="/img/qtl/bxd_myo5a_locus.png" caption="chr9, with the same sections. At Myo5a the grey and dilute brown strains have D, so grey is dilute black."/>

## Reproduce it end to end

[`bxd_build_demo.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/bxd_build_demo.sh)
builds the whole demo. It:

- downloads JBrowse, the consensus genotypes, the phenotypes and the scan
- builds the painting
- groups the strains by their coat-color score
- writes a `config.json` with the genes, scan and grouped painting, opening on
  chr4

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/bxd_build_demo.sh
bash bxd_build_demo.sh            # builds ./bxd_demo/jbrowse2
npx --yes serve bxd_demo/jbrowse2 # then open the printed URL
```

To group the strains by another trait, find its id in
[`bxd_phenocovar.csv`](https://github.com/rqtl/qtl2data/blob/main/BXD/bxd_phenocovar.csv),
then change the `jq` call's `trait` and its score-to-color table.

## See also

- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/analyze_trio)
- [](/docs/tutorials/population_genomics)
- [](/docs/tutorials/dog10k_selection)
- [](/docs/tutorials/local_ancestry)
- [](/docs/user_guides/gwas_track)
- [](/docs/config_guides/gwas_track)
- [](/docs/config_guides/jexl)
- [](/docs/user_guides/clustering)
