---
title: Mutation cohort (TCGA)
description:
  Draw a cohort's mutations as a matrix with one row per tumor, group the rows
  by histology or subtype, and count the tumors with each mutation
guide_category: Tutorials
tutorial_category: Cohorts and populations
---

A cohort's mutations fit in one matrix, with a column per mutation and a row per
tumor. Grouping the rows by a clinical label shows which mutations go with it.
We draw TCGA's breast cancers at _CDH1_, which lobular tumors lose, and at
_PIK3CA_.

<Figure caption="CDH1's exons with one row per tumor, grouped by histology. Each colored cell is a mutation, colored by its predicted impact." src="/img/tcga/mutations_cdh1_histology.png" />

## Prerequisites

- A JBrowse 2 instance to add tracks to (see the
  [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop)) and the
  [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL jbrowse-cli,htslib,node -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL jbrowse-cli,htslib,node -->

## The data

TCGA-BRCA open-access somatic mutation calls from the GDC
([TCGA 2012](https://doi.org/10.1038/nature11412)).

The track configs below read hosted results. The
[build script](#reproduce-it-end-to-end) rebuilds them from the files here, and
[Use your own cohort](#use-your-own-cohort) covers your calls.

| What it is                                                                                                              | File                                      |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Primary-tumor **Masked Somatic Mutation** MAFs (mutation annotation format), queried and downloaded through the GDC API | [files](https://api.gdc.cancer.gov/files) |
| Per-tumor clinical annotation, from harmonized case fields and each case's clinical XML                                 | [cases](https://api.gdc.cancer.gov/cases) |

## Load the cohort VCF into JBrowse

Add the assembly first. Its FASTA names contigs `1` where the VCF has `chr1`,
and the alias file maps one to the other.

```json addassembly genome=hg38
{
  "name": "hg38",
  "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz",
  "refNameAliases": {
    "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
  },
  "cytobands": "https://jbrowse.org/genomes/GRCh38/cytoBand.txt"
}
```

NCBI's MANE transcripts, one per gene, go above the matrix:

```json addtrack
{
  "trackId": "MANE.GRCh38.v1.4.refseq",
  "name": "MANE 1.4 (w/ RefSeq IDs)",
  "uri": "https://jbrowse.org/genomes/GRCh38/mane/MANE.GRCh38.v1.4.refseq.bb",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "labels": { "description": "geneSymbol" }
  }
}
```

The VCF is the GDC's per-tumor **Masked Somatic Mutation** calls merged into one
multi-sample file, one column per tumor:

```text
#CHROM POS       ID          REF ALT ... INFO                              FORMAT   TCGA-A1-A0SI-01A TCGA-A1-A0SJ-01A
chr3   179234297 rs121913279 A   G   ... ...GENE=PIK3CA;HGVSP=p.H1047R;... GT:AD:DP 0/1:31,21:52     0/0
```

Three things affect how to read the matrix:

- `0/0` means no call, since a MAF has no coverage record for other sites
- every somatic call is written het, because a MAF gives no ploidy
- the calls cover the exome only, so read the matrix at gene scale

`AD` and `DP` hold the read counts. `INFO/CSQ` holds the MAF's VEP columns,
which the track reads to color cells by consequence impact.

The clinical TSV is one row per tumor barcode and one column per attribute:

```text
name              histology  er        pr        her2      subtype    stage
TCGA-3C-AAAU-01A  lobular    positive  positive  negative  HR+/HER2-  unknown
```

Its columns come from three places:

- `histology` and `stage`: the GDC's harmonized case fields, with substages
  merged (IIIA is `III`)
- `er`, `pr` and `her2`: each case's clinical XML, where in-situ hybridization
  overrides immunohistochemistry for HER2
- `subtype`: derived from those three, or `unknown` where they do not resolve it

The cohort track reads both files and draws the matrix:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "tcga_brca_mutations",
  "name": "TCGA-BRCA somatic mutations (979 primary tumors)",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_mutations.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/tcga/tcga_brca_clinical.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "variantLayout": "columns",
      "height": 1010,
      "encoding": { "color": "impact" }
    }
  ]
}
```

- [`samplesTsvLocation`](/docs/config/vcftabixadapter/#slot-samplestsvlocation)
  makes the clinical columns available to facet and color rows by.
- [`height`](/docs/config/linearvariantdisplay/#slot-height) is divided among
  the rows, so each row is about a pixel tall and a band with more mutations
  looks darker.

## Facet the rows by histology over CDH1's exons {#facet-the-rows-by-clinical-annotation}

Two keys group the rows, in
[grammar-of-graphics](/docs/config_guides/mark_display) terms:

- [`facet`](/docs/config/linearvariantdisplay/#slot-facet) splits the display
  into a section per value of a clinical column. `facet.sort` lists the sections
  to put first.
- [`rows.color`](/docs/config/variantrows/#slot-color) colors the strip beside
  the rows.

**Group by** and the **Samples** entries under **Color by** in the track menu
set the same two keys.

```json addtrack loc=chr16:68,730,000-68,842,000
{
  "type": "VariantTrack",
  "trackId": "tcga_brca_mutations",
  "name": "TCGA-BRCA somatic mutations (979 primary tumors)",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_mutations.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/tcga/tcga_brca_clinical.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "variantLayout": "columns",
      "height": 450,
      "connectors": { "height": 130 },
      "encoding": { "color": "impact" },
      "facet": { "field": "histology", "sort": ["ductal", "lobular"] },
      "rows": { "color": "histology" }
    }
  ]
}
```

To draw only _CDH1_'s exons (see [](/docs/user_guides/gene_track)):

- Right-click _CDH1_ in the MANE track.
- Choose **Collapse introns...**, then **Replace current view**.

<Video src="/media/tcga/mutations_collapse_introns.mp4" caption="The CDH1 transcript reshaped to its exons from the gene's menu, and the tumor matrix redrawn over it." />

The result is the figure at the top of the page. The mutations crowd the small
lobular section, and the ductal section above it is mostly grey.

## Facet rows by receptor subtype

Set `facet` and `rows.color` to `subtype` to band the rows by receptor status:

```json addtrack loc=chr3:179,148,000-179,240,500
{
  "type": "VariantTrack",
  "trackId": "tcga_brca_mutations",
  "name": "TCGA-BRCA somatic mutations (979 primary tumors)",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_mutations.vcf.gz",
    "csi": true,
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/tcga/tcga_brca_clinical.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "variantLayout": "columns",
      "height": 450,
      "connectors": { "height": 130 },
      "encoding": { "color": "impact" },
      "facet": {
        "field": "subtype",
        "sort": ["HR+/HER2-", "HER2+", "triple-negative"]
      },
      "rows": { "color": "subtype" }
    }
  ]
}
```

The bottom band holds the tumors with an `unknown` subtype. Collapse _PIK3CA_'s
introns the same way.

<Figure caption="PIK3CA's exons, rows banded and colored by receptor subtype. Each connector leads from a mutation to its column. The E545K and H1047R columns have the fewest marks in the triple-negative band." src="/img/tcga/mutations_pik3ca_grouped.png" />

## Count the tumors per mutation as a lollipop

A lollipop plot shows how many tumors have each mutation, from the VCF's
`INFO/NTUMOR`. It takes three [marks](/docs/config_guides/mark_display):

- a `bar` for the stem
- a `point` for the head
- a `text` naming the mutations found in ten or more tumors

```json addtrack loc=chr3:179,198,000-179,235,500
{
  "type": "VariantTrack",
  "trackId": "tcga_brca_lollipop",
  "name": "TCGA-BRCA tumors per mutation",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_mutations.vcf.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "tcga_brca_lollipop-LinearMarkDisplay",
      "height": 260,
      "encoding": {
        "y": {
          "scale": { "domainMin": -6, "domainMax": 170 },
          "axis": { "title": "Tumors" }
        }
      },
      "marks": [
        {
          "mark": "bar",
          "encoding": {
            "x2": "start",
            "y": "INFO.NTUMOR",
            "color": { "value": "#999" }
          }
        },
        {
          "mark": "point",
          "encoding": {
            "x2": "start",
            "y": "INFO.NTUMOR",
            "size": 9,
            "color": {
              "field": "INFO.CLASS",
              "scale": {
                "domain": [
                  "Missense_Mutation",
                  "In_Frame_Del",
                  "Splice_Region",
                  "Silent"
                ]
              },
              "legend": { "title": "Class" }
            }
          }
        },
        {
          "mark": "text",
          "transform": [
            { "type": "filter", "expr": "jexl:feature.INFO.NTUMOR>=10" }
          ],
          "encoding": {
            "x2": "start",
            "y": "INFO.NTUMOR",
            "text": "INFO.HGVSP"
          }
        }
      ]
    }
  ]
}
```

- `"x2": "start"` puts each mark on the record's first base, so a stem stays
  thin at any zoom and over a long deletion.
- `domainMin` is below zero so that a head at one tumor draws whole.
- `domainMax` leaves room for the labels and the color key. Raise it for a gene
  with a more common mutation.

UniProt's domains go above it, from UCSC's copy and filtered to _PIK3CA_'s
reviewed protein record:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "uniprot_domains_pik3ca",
  "name": "UniProt domains (P42336)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://genome-browser.s3.amazonaws.com/gbdb/hg38/uniprot/unipDomain.bb",
    "geneHeuristic": { "enabled": false }
  },
  "displayDefaults": {
    "filter": [{ "field": "uniProtId", "equal": "P42336" }]
  }
}
```

Collapse the introns as before. Then drag along the ruler over the coding exons
and choose **Zoom to region**, which leaves out the long 3′ UTR.

<Figure caption="Tumors per mutation over PIK3CA's coding exons, under the protein's domains." src="/img/tcga/mutations_pik3ca_lollipop.png" />

E542K and E545K are in the helical domain, and H1047R is in the catalytic
domain. Each head counts one DNA change, so H1047R and H1047L are two heads at
one base, where a plot by codon would add them.

## Add a track of mutation frequency per gene

The bands above differ in height, so their darkness does not compare as a rate.
[`mutation_recurrence.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/mutation_recurrence.py)
writes one interval per gene, valued as the percent of each group's tumors with
a mutation:

<!-- from: scripts/build_tcga_cohort_mutations.sh -->

```bash
curl -fO https://jbrowse.org/demos/tcga/tcga_brca_mutations.vcf.gz
curl -fO https://jbrowse.org/demos/tcga/tcga_brca_clinical.tsv
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/mutation_recurrence.py
python3 mutation_recurrence.py tcga_brca_mutations.vcf.gz by_subtype.bedGraph \
  --groups tcga_brca_clinical.tsv:subtype
```

```text
#chrom  start      end        HR+/HER2-  HER2+  triple-negative  unknown
chr3    179199065  179234302  41.11      31.95  11.19            31.5
chr17   7670683    7676564    20         40.83  81.82            33.07
```

A [`MultiQuantitativeTrack`](/docs/config_guides/quantitative_track) draws one
row per group, from the columns past `end`:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "tcga_brca_mutation_recurrence_by_subtype",
  "name": "TCGA-BRCA mutation recurrence by receptor subtype",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "BedGraphTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_mutation_recurrence_by_subtype.bedGraph.gz",
    "csi": true
  },
  "displayDefaults": {
    "height": 260,
    "encoding": { "y": { "scale": { "domainMin": 0, "domainMax": 100 } } },
    "rows": { "axis": { "grid": true } }
  }
}
```

<Figure caption="Mutation rate per gene across the genome, one row per receptor subtype. PIK3CA is the tallest spike in the HR+/HER2- row and TP53 in the triple-negative row." src="/img/tcga/mutation_recurrence_genome.png" />

Open the track above the matrix to read each band's rate. On your own data:

- `--impact` sets what counts as a hit. The default is the HIGH and MODERATE
  tiers that color the matrix.
- `--min-tumors` drops genes mutated in fewer than two tumors.
- `--min-group` drops groups of fewer than 20 tumors, so lower it for a small
  cohort.
- A long gene such as _TTN_ has a higher rate because it collects more hits.

Two track menu items reorder or thin the matrix:

- **Clustering → Cluster rows by genotype...** puts tumors with similar
  mutations next to each other (see [](/docs/user_guides/clustering)).
- **Filter by → Minor allele frequency** keeps the recurrent mutations (see
  [filtering by allele frequency and missingness](/docs/user_guides/multivariant_track#filtering-by-allele-frequency-and-missingness)).

## Use your own cohort

[`maf_to_vcf.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/maf_to_vcf.py)
merges a directory of GDC MAFs, one per tumor, into the cohort VCF:

<!-- from: scripts/build_tcga_cohort_mutations.sh -->

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/maf_to_vcf.py
# --sample-types 01: keep primary tumors, read off each Tumor_Sample_Barcode
python3 maf_to_vcf.py mafs/ cohort.vcf --sample-types 01
bgzip cohort.vcf && tabix -f -C -p vcf cohort.vcf.gz
```

Each MAF row needs these columns:

- `Chromosome` (`chr17`, not `17`) and `Start_Position`
- `Reference_Allele` and `Tumor_Seq_Allele2`
- `Hugo_Symbol` and `Variant_Classification`
- `IMPACT` and `Consequence`, which color the matrix and decide what the
  per-gene rates count, and `HGVSp_Short`, which labels the lollipop
- `Tumor_Sample_Barcode`, in the form of a TCGA sample barcode, because its 14th
  and 15th characters give the sample type that `--sample-types` keeps
- `CONTEXT`, the reference bases around the call. The GDC writes it, but
  [vcf2maf](https://github.com/mskcc/vcf2maf) and cBioPortal downloads do not,
  and the script drops every row without it.

With no such MAF, start from a multi-sample somatic VCF, one column per tumor.
The lollipop and the per-gene rates also read its `INFO` fields `NTUMOR`,
`HGVSP`, `CLASS`, `GENE` and `CSQ`.

To facet, point `samplesTsvLocation` at any TSV whose first column has the VCF's
sample names. The track draws only the tumors the TSV lists.

## Reproduce it end to end

[`build_tcga_cohort_mutations.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tcga_cohort_mutations.sh)
builds every file above for any project id:

- Downloads the project's open-access **Masked Somatic Mutation** MAFs, which
  have germline sites masked out and need no dbGaP application.
- Merges them into one VCF with
  [`maf_to_vcf.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/maf_to_vcf.py),
  keeping primary tumors and one aliquot per tumor. Its columns have the same
  names as the rows of the
  [copy-number cohort](/docs/tutorials/tcga_cohort_cnv).
- Builds the [clinical table](#load-the-cohort-vcf-into-jbrowse) with
  [`tcga_clinical_tsv.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/tcga_clinical_tsv.py).
- Tallies each gene's mutation rate per group with `mutation_recurrence.py`,
  counting a tumor once however many calls it has in the gene.

The scripts need `curl`, `python3`, `node`, and `bgzip` and `tabix` from
[htslib](http://www.htslib.org/). On Debian/Ubuntu, run
`apt install curl python3 nodejs tabix`.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_tcga_cohort_mutations.sh
bash build_tcga_cohort_mutations.sh TCGA-BRCA 20 # 20 tumors, to test the pipeline
bash build_tcga_cohort_mutations.sh TCGA-BRCA    # the full cohort, ~10 minutes
npx --yes serve jbrowse2                         # then open the printed URL
```

The script writes a `jbrowse2/` opening on _PIK3CA_ with the recurrence rows
over the matrix.

For another cohort, swap in its project id (`TCGA-LUAD`, `TCGA-COAD`, ...). The
receptor and histology columns are breast only, so the recurrence track splits
any other project by `stage`. A third argument names another clinical column.

## See also

- [](/docs/user_guides/multivariant_track)
- [](/docs/config_guides/variant_track)
- [](/docs/user_guides/clustering)
- [](/docs/tutorials/tcga_cohort_cnv)
- [](/docs/tutorials/dog10k_selection)
- [](/docs/config_guides/jexl)

## External links

- [GDC Data Portal](https://portal.gdc.cancer.gov/)
- [GDC MAF format](https://docs.gdc.cancer.gov/Data/File_Formats/MAF_Format/)
- [TCGA publication guidelines](https://www.cancer.gov/ccg/research/genome-sequencing/tcga/using-tcga-data/citing)
