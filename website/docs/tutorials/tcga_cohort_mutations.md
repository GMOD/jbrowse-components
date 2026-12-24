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
We build the matrix from the TCGA breast cancers' somatic mutation calls, and
read it at _CDH1_, which lobular tumors lose, and at _PIK3CA_.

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

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) fetches them to
rebuild those results. [Use your own cohort](#use-your-own-cohort) covers your
own calls.

| What it is                                                                                                              | File                                      |
| ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Primary-tumor **Masked Somatic Mutation** MAFs (mutation annotation format), queried and downloaded through the GDC API | [files](https://api.gdc.cancer.gov/files) |
| Per-tumor clinical annotation, from harmonized case fields and each case's clinical XML                                 | [cases](https://api.gdc.cancer.gov/cases) |

## Load the cohort VCF into JBrowse

We'll start by adding the assembly. The hosted FASTA names its contigs bare
(`1`) while the VCF uses `chr1`, so we pass the alias file to map one onto the
other.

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

The figures put NCBI's MANE transcripts above the matrix, one per gene, labelled
by gene symbol:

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

Three conventions affect how to read the matrix:

- `0/0` marks a site the caller did not call, since a MAF has no coverage record
  for one
- every somatic call is written het, because a MAF gives no ploidy
- the GDC's open mutation calls cover the exome only, so the matrix reads at
  gene scale

Read counts are kept in `AD`/`DP`. `INFO/CSQ` holds the VEP columns from the
MAF, re-encoded (`Consequence`, `IMPACT`, `HGVSp_Short`, SIFT, PolyPhen), so the
track can color cells by consequence impact without running an annotator.

The clinical TSV is one row per tumor barcode and one column per attribute:

```text
name              histology  er        pr        her2      subtype    stage
TCGA-3C-AAAU-01A  lobular    positive  positive  negative  HR+/HER2-  unknown
```

Its columns come from three places:

- `histology` and `stage` are grouped from the GDC's harmonized case fields, so
  stage IIIA reads `III`
- `er`/`pr`/`her2` are read from each case's clinical XML, with in-situ
  hybridization taking precedence over immunohistochemistry for HER2
- `subtype` is derived from those three; a tumor whose receptor calls do not
  resolve it stays `unknown`

The cohort is a `VariantTrack` whose adapter reads the clinical TSV, shown in
the multi-sample matrix display:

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

[`samplesTsvLocation`](/docs/config/vcftabixadapter/#slot-samplestsvlocation)
makes the clinical columns available to facet and color rows by.

The display divides [`height`](/docs/config/linearvariantdisplay/#slot-height)
among the rows, so each row is about a pixel tall and a band's mutation density
shows as its darkness.

## Facet the rows by histology over CDH1's exons {#facet-the-rows-by-clinical-annotation}

In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
[`facet`](/docs/config/linearvariantdisplay/#slot-facet) splits the display into
stacked sections, one per value of a samples TSV column, sorted, and
`facet.sort` pins the sections you want first.
[`rows.color`](/docs/config/variantrows/#slot-color) is a color scale on each
row's label bar, so the gutter shows the matching color strip.

**Group by** and **Color by → Samples** in the track menu set the same two keys.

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

We open the matrix over _CDH1_'s exons (see [](/docs/user_guides/gene_track)):

- Right-click _CDH1_ in the MANE track.
- Choose **Collapse introns...**, then **Replace current view**.

<Video src="/media/tcga/mutations_collapse_introns.mp4" caption="The CDH1 transcript reshaped to its exons from the gene's menu, and the tumor matrix redrawn over it." />

That is the figure at the top of the page. The mutations crowd the small lobular
section, and the ductal section above it is mostly grey.

## Facet rows by receptor subtype

With `facet` and `rows.color` set to `subtype` instead, the rows form bands by
receptor status, with the HR+/HER2- band first in `sort`:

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

The bottom band is the tumors whose receptor calls do not resolve a subtype.

Collapse _PIK3CA_'s introns the same way.

<Figure caption="PIK3CA's exons, rows banded and colored by receptor subtype. Each connector leads from a mutation to its column. The E545K and H1047R columns have the fewest marks in the triple-negative band." src="/img/tcga/mutations_pik3ca_grouped.png" />

## Count the tumors per mutation as a lollipop

A column of the matrix shows which tumors carry a mutation, and a lollipop plot
shows how many do. `INFO/NTUMOR` in the VCF holds that count, so three
[marks](/docs/config_guides/mark_display) reading it draw the plot: a `bar` for
the stem, a `point` for the head, and a `text` naming the mutations found in ten
or more tumors.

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

- `"x2": "start"` stands each mark on the record's first base, so a stem stays a
  thin line at any zoom and over a long deletion.
- `domainMin` starts the axis below zero, so a head at one tumor draws whole.
  `domainMax` leaves room for the labels and the color key above the tallest
  head; raise it for a gene with a more common mutation.

UniProt's domains, which UCSC places on the genome, go above it, filtered to
_PIK3CA_'s reviewed protein record:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "uniprot_domains_pik3ca",
  "name": "UniProt domains (P42336)",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BigBedAdapter",
    "uri": "https://hgdownload.soe.ucsc.edu/gbdb/hg38/uniprot/unipDomain.bb",
    "disableGeneHeuristic": true
  },
  "displayDefaults": {
    "filter": [{ "field": "uniProtId", "equal": "P42336" }]
  }
}
```

Collapse the introns as before, then drag along the ruler over the coding exons
and choose **Zoom to region**, which leaves out the long 3′ UTR.

<Figure caption="Tumors per mutation over PIK3CA's coding exons, under the protein's domains." src="/img/tcga/mutations_pik3ca_lollipop.png" />

E542K and E545K stand in the helical domain, and H1047R in the catalytic domain.
Each head counts one change to the DNA. H1047R and H1047L change the same base,
so they are two heads at one position, where a plot by codon would add them.

## Add a track of mutation frequency per gene

The bands above differ in height, so their darkness does not compare as a rate.
[`mutation_recurrence.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/mutation_recurrence.py)
writes one interval per gene, valued as the percent of each group with a
mutation. It takes a `SAMPLES.tsv:COLUMN` group spec:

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

`BedGraphTabixAdapter` takes every column past `end` as a separate signal, and a
[`MultiQuantitativeTrack`](/docs/config_guides/quantitative_track) draws one row
per group.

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

Open the track above the matrix to read each band's rate over it.

`--impact` sets what counts as a hit, defaulting to the HIGH and MODERATE tiers
of the consequence impact that colors the matrix. A long gene such as _TTN_
collects more hits.

The script leaves out genes mutated in fewer than two tumors (`--min-tumors`)
and groups of fewer than 20 (`--min-group`), so lower the second for a small
cohort.

On the matrix:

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

Each MAF row needs `Chromosome` (`chr17`, not `17`), `Start_Position`,
`Reference_Allele`, `Tumor_Seq_Allele2`, `Hugo_Symbol`,
`Variant_Classification`, `Tumor_Sample_Barcode` and `CONTEXT`, the reference
bases around the call. The GDC writes `CONTEXT`;
[vcf2maf](https://github.com/mskcc/vcf2maf) and cBioPortal downloads do not, and
the script drops every row that lacks it. The script reads
`Tumor_Sample_Barcode` as a TCGA sample barcode, whose 14th and 15th characters
give the sample type that `--sample-types` keeps, so name your tumors in that
form. A cohort with no such MAF needs a multi-sample somatic VCF, one column per
tumor. For faceting, any TSV whose first column matches the VCF's sample names
works as `samplesTsvLocation`.

## Reproduce it end to end

One script builds every file above for any project id,
[`build_tcga_cohort_mutations.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tcga_cohort_mutations.sh):

- Downloads every open-access **Masked Somatic Mutation** MAF in the project,
  the GDC's aliquot-merged ensemble calls with germline sites masked out, which
  need no dbGaP application.
- [`maf_to_vcf.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/maf_to_vcf.py)
  merges them into one VCF, a column per tumor. A GDC file query also returns
  metastasis MAFs, so the merge keeps primary tumors (sample-type code `01` in
  each MAF's barcode), the tumors the
  [copy-number cohort](/docs/tutorials/tcga_cohort_cnv) draws. It keeps one
  aliquot per tumor, names each column by sample barcode as the copy-number rows
  are named, and reads each deletion's anchor base from the MAF's `CONTEXT`
  column, so it needs no reference FASTA.
- [`tcga_clinical_tsv.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/tcga_clinical_tsv.py)
  builds the [clinical table](#load-the-cohort-vcf-into-jbrowse).
- [`mutation_recurrence.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/mutation_recurrence.py)
  writes, per gene and group, the share of tumors with at least one call in the
  `--impact` tiers. A tumor counts once however many calls it has in the gene.

The scripts need `curl`, `python3`, `node`, and `bgzip` + `tabix` from
[htslib](http://www.htslib.org/), which on Debian/Ubuntu is
`apt install curl python3 nodejs tabix`.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_tcga_cohort_mutations.sh
bash build_tcga_cohort_mutations.sh TCGA-BRCA 20 # 20 tumors, to test the pipeline
bash build_tcga_cohort_mutations.sh TCGA-BRCA    # the full cohort, ~10 minutes
npx --yes serve jbrowse2                         # then open the printed URL
```

The script writes a `jbrowse2/` opening on _PIK3CA_ with the recurrence rows
over the matrix.

Swap in any other project id (`TCGA-LUAD`, `TCGA-COAD`, ...) for a different
cohort. The receptor and histology columns are breast only, so the recurrence
track splits any other project by `stage`. A third argument names another
clinical column.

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
