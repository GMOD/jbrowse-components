---
title: Isoforms that change between two tissues
sidebar_label: RNA-seq (differential transcript usage)
description:
  Test which isoforms two tissues use in different proportions, write the result
  into a GFF3, and color each isoform by its change
guide_category: Tutorials
tutorial_category: Transcriptomics & proteins
---

Two tissues can use a gene's isoforms in different proportions even when its
total expression is the same. Differential transcript usage tests for that. We
run it on skeletal muscle and liver, then color each isoform by the result at
_ATP5F1C_, where muscle skips an exon that liver includes.

<Figure caption="RNA-seq coverage in muscle and liver over the isoforms of ATP5F1C. Muscle uses more of ATP5F1C-201 (red), which skips the boxed exon, and liver more of ATP5F1C-202 (blue), which includes it." src="/img/dtu/dtu_colored_gene_glyph.png" />

## Prerequisites

- JBrowse [Desktop](/docs/quickstart_desktop), which opens a local file by path,
  or [Web](/docs/quickstart_web), which opens one through **File → Open
  track...**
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

The track configs below read hosted results, so you only need these files to
rebuild them, and the [build script](#reproduce-it-end-to-end) fetches them. To
use your own data, start at [Build the GFF3](#build-the-gff3).

| What it is                                                                             | File                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The RSEM per-transcript quantification tables, the muscle donors then the liver donors | [ENCFF353NZM.tsv](https://www.encodeproject.org/files/ENCFF353NZM/@@download/ENCFF353NZM.tsv)<br>[ENCFF172SLW.tsv](https://www.encodeproject.org/files/ENCFF172SLW/@@download/ENCFF172SLW.tsv)<br>[ENCFF140GJI.tsv](https://www.encodeproject.org/files/ENCFF140GJI/@@download/ENCFF140GJI.tsv)<br>[ENCFF576DOG.tsv](https://www.encodeproject.org/files/ENCFF576DOG/@@download/ENCFF576DOG.tsv)<br>[ENCFF996LRE.tsv](https://www.encodeproject.org/files/ENCFF996LRE/@@download/ENCFF996LRE.tsv)<br>[ENCFF641ADT.tsv](https://www.encodeproject.org/files/ENCFF641ADT/@@download/ENCFF641ADT.tsv)<br>[ENCFF392VYD.tsv](https://www.encodeproject.org/files/ENCFF392VYD/@@download/ENCFF392VYD.tsv)<br>[ENCFF383KWZ.tsv](https://www.encodeproject.org/files/ENCFF383KWZ/@@download/ENCFF383KWZ.tsv) |
| The GENCODE v29 annotation those quantifications were made against                     | [gencode.v29.annotation.gff3.gz](https://ftp.ebi.ac.uk/pub/databases/gencode/Gencode_human/release_29/gencode.v29.annotation.gff3.gz)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                         | File                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The two coverage bigWigs the track configs load, one donor per tissue, plus strand | [ENCFF007ZBY.bigWig](https://www.encodeproject.org/files/ENCFF007ZBY/@@download/ENCFF007ZBY.bigWig)<br>[ENCFF565QRM.bigWig](https://www.encodeproject.org/files/ENCFF565QRM/@@download/ENCFF565QRM.bigWig) |

</details>

## Build the GFF3

**Test usage.** [satuRn](https://doi.org/10.12688/f1000research.51749.1) fits a
quasi-binomial model to each transcript's share of its gene's reads and tests
that share between the two tissues. The code takes four inputs. RSEM's
`isoforms.results` file for each sample has the columns for all but `coldata`:

- `cnt`, a transcript-by-sample matrix of read counts (RSEM's `expected_count`)
  with transcript ids as row names
- `tpm`, the same transcripts and samples in TPM
- `coldata`, a table with one row per sample, in the column order of `cnt`, and
  a `tissue` column
- `txinfo`, a table with an `isoform_id` and a `gene_id` for each transcript

For two groups of your own, put their names in place of `muscle` and `liver`
here and in the next step.

<details>
<summary>The satuRn code</summary>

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

</details>

The code writes `results.tsv`, one row per transcript, with satuRn's estimates,
p-values and FDRs. Its `dIF` column (ΔIF) is the change in isoform fraction,
muscle minus liver, taken from TPM.[^tpm]

**Write the statistics into GENCODE.** Use the GENCODE release the
quantifications were made against. Transcript ids include a version
(`ENST00000356708.11`) that GENCODE raises with each revision, so a later
release drops every revised transcript from the join with no error. ENCODE lists
the release on each file's page as its genome annotation (`V29` here).

This code reads the `isoform_id`, `regular_FDR` and `dIF` columns of
`results.tsv`. It calls a transcript at FDR < 0.05 and |ΔIF| > 0.1, and adds the
numbers to the attribute column. It has no expression cutoff, so check the TPM
of a called gene: a fraction can swing widely on a handful of reads.

It expects GENCODE's layout, with each isoform on a `transcript` row that has a
`transcript_id`. RefSeq and Ensembl files put isoforms on `mRNA` and other rows,
so for one of those change the line that tests for `'transcript'`.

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

The rows are already in coordinate order, so compress and index the file:

<!-- from: scripts/build_dtu_demo.sh -->

```bash
bgzip -f dtu_muscle_vs_liver.gff3
tabix -f -C -p gff dtu_muscle_vs_liver.gff3.gz
```

### Read the statistics from the attribute column

A transcript row from the hosted file, wrapped. The build script also adds the
`if_` and `tpm_` keys, each tissue's mean isoform fraction and TPM:

```text
chr10  HAVANA  transcript  7788129  7807815  .  +  .
  ID=ENST00000356708.11;Parent=ENSG00000165629.19;gene_name=ATP5F1C;
  transcript_name=ATP5F1C-202;...;
  dif=-0.299;fdr=0.0022;if_muscle=0.075;if_liver=0.375;
  tpm_muscle=10.03;tpm_liver=28.88;dtu=liver;dif_called=-0.299
```

- `dtu` is the tissue that uses the transcript more, or `ns` if it was not
  called.
- `dif_called` repeats `dif` on called transcripts only, so the rest have no
  value to color and stay grey.
- On the gene row, `dtu_transcripts` counts the called isoforms and
  `dtu_top_dif` is the largest ΔIF among them. The track's `tooltip` reads both.

The track applies a transcript's value to its exons, CDS and UTRs. Write color
fields in lowercase: the GFF parser lowercases attribute names, so a field named
`dIF` finds no value and paints every transcript grey.

## Color each isoform by its usage change

The annotation and the coverage are both on GRCh38, so load that assembly first.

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

The track colors each isoform by `dif_called` in six steps, blue where liver
uses it more and red where muscle does. Uncalled isoforms are grey, the key's
`(no value)` row.

- `labels` names the gene by `gene_name` and each isoform by `transcript_name`.
- UTRs take the same color unless `utrs.encoding.color` is set.
- Clicking an isoform opens its numbers in the details panel.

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

_ATP5F1C_, a subunit of ATP synthase, is on the plus strand, so add each
tissue's plus-strand coverage above it, then open `chr10:7,787,600-7,812,400`.

By default each coverage track fits its y axis to its own peak. To put both on
one axis, choose **Y axis... → Share axis with** on one track and tick the
other. In a config, each track gives `encoding.y.scale.share` the same name:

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

The view now matches the figure at the top of the page. The boxed exon has reads
in liver and almost none in muscle, which agrees with the colors.

Don't compare the two tissues' heights. ENCODE sequenced this muscle sample from
both ends of each fragment and the liver sample from one end, so a muscle
fragment can count twice.

## Reproduce it end to end

[`build_dtu_demo.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dtu_demo.sh)
runs every step above:

- Downloads the RSEM quantifications, the coverage and GENCODE v29.
- Tests usage with satuRn and computes each transcript's ΔIF from TPM.
- Writes the statistics into the GENCODE GFF3 and indexes it. It keeps only
  genes with a called transcript whose mean TPMs in the two tissues add up to 5
  or more, since a fraction can swing widely on a handful of reads.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_dtu_demo.sh
bash build_dtu_demo.sh dtu_build   # writes ./dtu_build/
```

The script needs the [Prerequisites](#prerequisites) on your `PATH`. To open
your own run, point the track's `uri` at the `dtu_muscle_vs_liver.gff3.gz` it
writes, with the `.csi` index beside it.

The FDRs in a rebuild can differ slightly from the hosted file's, so a
transcript near the 0.05 cutoff may be called in one and grey in the other.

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
    Read counts grow with transcript length, so a fraction taken from counts
    would favor long isoforms. We call on satuRn's regular FDR because its
    empirical FDR assumes most isoforms do not change, which is not true between
    these two tissues.
