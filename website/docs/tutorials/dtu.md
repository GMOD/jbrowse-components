---
title: Differential transcript usage
sidebar_label: RNA-seq (differential transcript usage)
description:
  Build a GFF3 with a per-transcript statistic in its attribute column, and
  configure a gene track to paint it
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

Differential transcript usage tests whether a gene changes which of its isoforms
it expresses between two conditions, here skeletal muscle and liver. We:

- write each transcript's usage statistic from satuRn, a Bioconductor package
  run on ENCODE quantifications, into the GFF3 attribute column
- load the GFF3 as a gene track and color each isoform by that attribute with a
  threshold color scale
- load muscle and liver RNA-seq coverage beside it on a shared y axis

## Prerequisites

- a JBrowse to open the finished GFF3 and coverage tracks in:
  [Desktop](/docs/quickstart_desktop) takes a local file by path,
  [Web](/docs/quickstart_web) through **Add track**
- `curl`
- `python3`
- htslib (`bgzip`, `tabix`)
- R with satuRn, SummarizedExperiment, edgeR and limma, all Bioconductor

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,R,satuRn,SummarizedExperiment,edgeR,limma -->

```bash
# Debian/Ubuntu
sudo apt install tabix r-base
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib r-base bioconductor-saturn \
  bioconductor-summarizedexperiment bioconductor-edger bioconductor-limma
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,R,satuRn,SummarizedExperiment,edgeR,limma -->

## The data

ENCODE's ENTEx panel, skeletal-muscle and liver donors, quantified with RSEM
against GENCODE v29.

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) fetches them to
rebuild those results. The test step takes any transcript-by-sample count matrix
with a sample table and a transcript-to-gene table.

| What it is                                                                             | File                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The RSEM per-transcript quantification tables, the muscle donors then the liver donors | [ENCFF353NZM.tsv](https://www.encodeproject.org/files/ENCFF353NZM/@@download/ENCFF353NZM.tsv)<br>[ENCFF172SLW.tsv](https://www.encodeproject.org/files/ENCFF172SLW/@@download/ENCFF172SLW.tsv)<br>[ENCFF140GJI.tsv](https://www.encodeproject.org/files/ENCFF140GJI/@@download/ENCFF140GJI.tsv)<br>[ENCFF576DOG.tsv](https://www.encodeproject.org/files/ENCFF576DOG/@@download/ENCFF576DOG.tsv)<br>[ENCFF996LRE.tsv](https://www.encodeproject.org/files/ENCFF996LRE/@@download/ENCFF996LRE.tsv)<br>[ENCFF641ADT.tsv](https://www.encodeproject.org/files/ENCFF641ADT/@@download/ENCFF641ADT.tsv)<br>[ENCFF392VYD.tsv](https://www.encodeproject.org/files/ENCFF392VYD/@@download/ENCFF392VYD.tsv)<br>[ENCFF383KWZ.tsv](https://www.encodeproject.org/files/ENCFF383KWZ/@@download/ENCFF383KWZ.tsv) |
| The GENCODE v29 annotation those quantifications were made against                     | [gencode.v29.annotation.gff3.gz](https://ftp.ebi.ac.uk/pub/databases/gencode/Gencode_human/release_29/gencode.v29.annotation.gff3.gz)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                                    | File                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The four coverage bigWigs the track configs load, one donor per tissue, plus and minus strand | [ENCFF007ZBY.bigWig](https://www.encodeproject.org/files/ENCFF007ZBY/@@download/ENCFF007ZBY.bigWig)<br>[ENCFF518WGP.bigWig](https://www.encodeproject.org/files/ENCFF518WGP/@@download/ENCFF518WGP.bigWig)<br>[ENCFF565QRM.bigWig](https://www.encodeproject.org/files/ENCFF565QRM/@@download/ENCFF565QRM.bigWig)<br>[ENCFF253OSP.bigWig](https://www.encodeproject.org/files/ENCFF253OSP/@@download/ENCFF253OSP.bigWig) |

</details>

## Build the GFF3

The build takes the ENCODE quantifications to a colorable GFF3 in three steps,
and one [script](#reproduce-it-end-to-end) runs all three.

**Build the matrices.** The script downloads the RSEM tables listed above, with
the accessions written into it, and writes a count matrix for the model and a
TPM matrix for the effect size.

**Test usage.** [satuRn](https://doi.org/10.12688/f1000research.51749.1) fits a
quasi-binomial model to each transcript's share of its gene's reads and tests
that share between the two tissues. The code takes four inputs:

- `cnt`, a transcript-by-sample count matrix with transcript ids as row names
- `tpm`, the same transcripts and samples in TPM
- `coldata`, a table with one `tissue` row per sample, in the column order of
  `cnt`
- `txinfo`, a table with an `isoform_id` and a `gene_id` for each transcript

It runs the test and writes `results.tsv`:

<!-- from: scripts/build_dtu_demo.sh -->

```r
library(SummarizedExperiment)

# the steps below look transcripts up by row name
rownames(txinfo) <- txinfo$isoform_id

# after filterByExpr, any gene left with one isoform goes too: usage is a
# within-gene proportion, so a lone isoform is always 100%
keep <- edgeR::filterByExpr(cnt, group = coldata$tissue)
cnt <- cnt[keep, ]
txinfo <- txinfo[rownames(cnt), ]
multi <- names(which(table(txinfo$gene_id) > 1))
txinfo <- txinfo[txinfo$gene_id %in% multi, ]
cnt <- cnt[txinfo$isoform_id, ]

# rowData has to carry isoform_id and gene_id: satuRn reads each transcript's
# gene from there, since usage is a share of the gene's reads
se <- SummarizedExperiment(
  assays = list(counts = cnt),
  colData = coldata,
  rowData = txinfo
)

# the formula names the colData column holding the groups. 0 + tissue drops the
# intercept, so each tissue gets its own coefficient and the contrast below is
# the difference between two of them
se <- satuRn::fitDTU(object = se, formula = ~ 0 + tissue, parallel = FALSE)

design <- model.matrix(~ 0 + tissue, data = coldata)
colnames(design) <- levels(factor(coldata$tissue))
L <- limma::makeContrasts(muscle_vs_liver = muscle - liver, levels = design)

# sort = FALSE leaves the result rows in the order the assay had them, which is
# what lets the isoform fractions be indexed straight into the result
se <- satuRn::testDTU(object = se, contrasts = L, sort = FALSE)
res <- rowData(se)[["fitDTUResult_muscle_vs_liver"]]
res$isoform_id <- rownames(res)

# isoform fraction: a transcript's TPM over its gene's, averaged per tissue
tp <- tpm[rownames(cnt), colnames(cnt)]
frac <- tp / rowsum(tp, txinfo$gene_id)[txinfo$gene_id, ]
res$dIF <- rowMeans(frac[, coldata$tissue == "muscle"], na.rm = TRUE) -
  rowMeans(frac[, coldata$tissue == "liver"], na.rm = TRUE)

write.table(res, "results.tsv", sep = "\t", quote = FALSE, row.names = FALSE)
```

`res` holds, per transcript, the p-value, the regular and empirical FDRs and the
model estimates. `dIF`, the isoform-fraction change, comes from the TPM
matrix.[^tpm]

**Write the statistics into GENCODE.** The annotation has to be the release the
quantifications were made against:

- RSEM names each transcript with its version (`ENST00000356708.11`), and
  GENCODE raises that version whenever it revises the transcript.
- Joining against a later release drops every transcript revised since, with no
  error.
- ENCODE lists the release on each quantification's file page as its genome
  annotation (`V29` for all of them here).

A transcript is called when its regular FDR and its |ΔIF| pass the cutoffs in
the code below. The script keeps each gene with a called transcript that is
meaningfully expressed, since a fraction can swing widely on a handful of reads,
and appends each transcript's numbers to its attribute column in the GENCODE v29
GFF3.

To do the same join over your own results, start from `results.tsv`, one row per
transcript with the columns `isoform_id`, `regular_FDR` and `dIF`. This version
keeps every GENCODE row and appends:

- `dif`, `fdr`, `dtu` and `dif_called` to each transcript row
- `dtu_transcripts` and `dtu_top_dif` to the gene row of each gene with a called
  transcript

The track reads those keys:

<!-- from: scripts/build_dtu_demo.sh -->

```python
import csv
import gzip

# satuRn writes NA for a transcript it could not fit
stats = {r['isoform_id']: r
         for r in csv.DictReader(open('results.tsv'), delimiter='\t')
         if 'NA' not in (r['dIF'], r['regular_FDR'])}

genes = {}
called = {}
records = []
with gzip.open('gencode.v29.annotation.gff3.gz', 'rt') as fh:
    for line in fh:
        if line.startswith('#'):
            continue
        cols = line.rstrip('\n').split('\t')
        d = dict(kv.split('=', 1) for kv in cols[8].split(';') if '=' in kv)
        if cols[2] == 'gene':
            genes[d['ID']] = cols
        elif cols[2] == 'transcript':
            r = stats.get(d['transcript_id'])
            if r:
                dif, fdr = float(r['dIF']), float(r['regular_FDR'])
                direction = 'ns'
                if fdr < 0.05 and abs(dif) > 0.1:
                    direction = 'muscle' if dif > 0 else 'liver'
                cols[8] += f';dif={dif:.3f};fdr={fdr:.3g};dtu={direction}'
                if direction != 'ns':
                    cols[8] += f';dif_called={dif:.3f}'
                    called.setdefault(d['Parent'], []).append(dif)
        records.append((cols[0], int(cols[3]), int(cols[4]), cols))

for gene_id, difs in called.items():
    top = max(difs, key=abs)
    genes[gene_id][8] += f';dtu_transcripts={len(difs)};dtu_top_dif={top:.3f}'

records.sort(key=lambda r: r[:3])
with open('dtu_muscle_vs_liver.gff3', 'w') as out:
    out.write('##gff-version 3\n')
    for _, _, _, cols in records:
        out.write('\t'.join(cols) + '\n')
```

The rows come out in coordinate order, so indexing is the ordinary pair:

<!-- from: scripts/build_dtu_demo.sh -->

```bash
bgzip -f dtu_muscle_vs_liver.gff3
tabix -f -C -p gff dtu_muscle_vs_liver.gff3.gz
```

### Read the statistics from the attribute column

The track reads each transcript's statistics from the attribute column. A
transcript row from the finished file, wrapped:

```text
chr10  HAVANA  transcript  7788129  7807815  .  +  .
  ID=ENST00000356708.11;Parent=ENSG00000165629.19;gene_name=ATP5F1C;
  transcript_name=ATP5F1C-202;...;
  dif=-0.299;fdr=0.0022;if_muscle=0.075;if_liver=0.375;
  tpm_muscle=10.03;tpm_liver=28.88;dtu=liver;dif_called=-0.299
```

The transcript statistics sit on the transcript row, and the track applies the
transcript's value to its exons, CDS and UTRs. The gene row has two more keys,
which the track's `tooltip` reads:

- `dtu_transcripts`, the count of called isoforms
- `dtu_top_dif`, the largest ΔIF among them

The keys are lowercase because the GFF parser lowercases them, so JBrowse finds
no value for a color field named `dIF` and paints every transcript grey.

`dtu` is `muscle`, `liver` or `ns`, as the script above calls it. `dif_called`
is `dif` on the called transcripts and absent on the rest, so a transcript the
test could not separate has no value to color and stays grey.

## Color each isoform by its usage change

GENCODE v29 is a GRCh38 annotation and the coverage is on GRCh38, so we load the
GRCh38 assembly before either track.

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

In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
`encoding.color` is a color scale: its `field`, `dif_called` (a called
transcript's isoform-fraction change), goes through the `threshold` cuts in
`scale.domain` to the colors in `scale.range`, liver-preferred below zero and
muscle-preferred above. A value on a cut falls in the interval above it.

- The key lists every interval under the `legend.title`, plus a `(no value)` row
  for uncalled transcripts.
- A UTR follows `encoding.color` unless `utrs.encoding.color` is set.
- Clicking an isoform opens its numbers in the details panel.
- `labels.name` names the gene by its `gene_name`, and `labels.subfeatures`
  names each isoform under its row by its `transcript_name`.

```json addtrack loc=chr10:7,787,600-7,812,400
{
  "trackId": "dtu_muscle_vs_liver",
  "name": "Transcript usage: skeletal muscle vs liver (satuRn)",
  "uri": "https://jbrowse.org/demos/dtu/dtu_muscle_vs_liver.gff3.gz",
  "csi": true,
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "dif_called",
        "scale": {
          "type": "threshold",
          "domain": [-0.6, -0.3, 0, 0.3, 0.6],
          "range": [
            "#124f95",
            "#2370cc",
            "#6394d5",
            "#d5716a",
            "#c63335",
            "#901e21"
          ],
          "names": [
            "liver, below -0.6",
            "liver, -0.6 to -0.3",
            "liver, -0.3 to 0",
            "muscle, 0 to 0.3",
            "muscle, 0.3 to 0.6",
            "muscle, 0.6 and above"
          ]
        },
        "legend": { "title": "ΔIF, muscle - liver" }
      }
    },
    "labels": {
      "name": "gene_name",
      "subfeatures": { "placement": "below", "field": "transcript_name" }
    },
    "tooltip": "jexl:feature.gene_name+': '+feature.dtu_transcripts+' isoform(s) with a usage shift, largest ΔIF '+feature.dtu_top_dif"
  }
}
```

Add the four coverage tracks below, then open `chr10:7,787,600-7,812,400` with
the transcript track. That is the whole of _ATP5F1C_, an ATP synthase subunit on
the plus strand, so the two plus-strand tracks hold its reads.

By default each coverage track fits its y axis to the track's peak. To compare
the tissues by height, choose **Y axis... → Share axis with** on one track and
tick the other; the two then share one axis that follows the view. In a config,
each track gives `encoding.y.scale.share` the same name:

```json addtrack loc=chr10:7,787,600-7,812,400
{
  "trackId": "liver_plus",
  "name": "Liver RNA-seq, + strand (ENCSR135IAL)",
  "uri": "https://jbrowse.org/demos/dtu/ENCFF565QRM.liver.plus.bigWig",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": { "y": { "scale": { "share": "coverage" } } }
  }
}
```

The other three tracks differ in their id, name and file:

```json addtrack loc=chr10:7,787,600-7,812,400
{
  "trackId": "liver_minus",
  "name": "Liver RNA-seq, - strand (ENCSR135IAL)",
  "uri": "https://jbrowse.org/demos/dtu/ENCFF253OSP.liver.minus.bigWig",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": { "y": { "scale": { "share": "coverage" } } }
  }
}
```

```json addtrack loc=chr10:7,787,600-7,812,400
{
  "trackId": "muscle_plus",
  "name": "Skeletal muscle RNA-seq, + strand (ENCSR609NZM)",
  "uri": "https://jbrowse.org/demos/dtu/ENCFF007ZBY.muscle.plus.bigWig",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": { "y": { "scale": { "share": "coverage" } } }
  }
}
```

```json addtrack loc=chr10:7,787,600-7,812,400
{
  "trackId": "muscle_minus",
  "name": "Skeletal muscle RNA-seq, - strand (ENCSR609NZM)",
  "uri": "https://jbrowse.org/demos/dtu/ENCFF518WGP.muscle.minus.bigWig",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": { "y": { "scale": { "share": "coverage" } } }
  }
}
```

<Figure caption="ATP5F1C with muscle and liver RNA-seq coverage on a shared scale, over GENCODE transcripts colored by satuRn's isoform-fraction change. Muscle skips the boxed cassette exon and favours ATP5F1C-201 (red); liver keeps it and favours ATP5F1C-202 (blue)." src="/img/dtu/dtu_colored_gene_glyph.png" links="Open this view=dtu/dtu_colored_gene_glyph" />

## Reproduce it end to end

[`build_dtu_demo.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dtu_demo.sh)
wraps every step above. The script:

- Downloads the ENTEx muscle and liver RSEM quantifications and GENCODE v29.
- Tests differential transcript usage with satuRn and computes each transcript's
  isoform-fraction change from TPM.
- Writes the statistics into the GENCODE GFF3, then bgzips and indexes it.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_dtu_demo.sh
bash build_dtu_demo.sh dtu_build   # writes ./dtu_build/
```

The script needs the [Prerequisites](#prerequisites) on your `PATH` and writes
`dtu_muscle_vs_liver.gff3.gz` with its `.csi` index, a local build of the file
the track configuration above loads from jbrowse.org. Point the track's `uri` at
the local copy to open your own run.

## See also

- [](/docs/tutorials/protein_variants_met_exon14)
- [](/docs/user_guides/gene_track)
- [](/docs/config_guides/jexl)
- [](/docs/tutorials/rnaseq)

## External links

- [Differential transcript usage in R](https://github.com/GMOD/ggjbrowse/blob/main/docs/tutorials/dtu.md),
  the same analysis written for ggjbrowse

## Citations

- Gilis et al. (2021).
  [satuRn: Scalable analysis of differential transcript usage for bulk and single-cell RNA-sequencing applications](https://doi.org/10.12688/f1000research.51749.1),
  the method behind the statistic drawn here.
- Li and Dewey (2011).
  [RSEM: accurate transcript quantification from RNA-Seq data with or without a reference genome](https://doi.org/10.1186/1471-2105-12-323),
  the quantifier ENCODE ran.

[^tpm]:
    The script takes the isoform fraction from TPM, because read counts scale
    with effective length and bias a count-based fraction toward long isoforms.
    It gates on satuRn's regular FDR, because the empirical FDR assumes most
    tests are null and this contrast breaks that assumption.
