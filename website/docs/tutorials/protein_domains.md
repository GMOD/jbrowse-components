---
title: Protein domains on gene models
sidebar_label: Protein domains (Pfam)
description:
  Call Pfam domains on a genome's proteins, place each domain on the exons that
  encode it, and draw each isoform with its domains in a separate row
guide_category: Tutorials
tutorial_category: Genes & annotation
---

A protein domain is a part with a job of its own, such as binding DNA, and Pfam
is the catalog of them. Drawing a gene's domains over its exons shows which
exons make each domain and which isoforms lose one. The example is honey bee
_Su(var)3-9_, whose isoforms encode two different proteins.

<Figure src="/img/protein_domains/suvar39.png" caption="Honey bee Su(var)3-9, one row per transcript, with Pfam domains over the exons that encode them. The gene reads right to left." />

## Prerequisites

- a JBrowse ([Web](/docs/quickstart_web) or
  [Desktop](/docs/quickstart_desktop)), or the honey bee genome on
  [genomes.jbrowse.org](https://genomes.jbrowse.org)
- `gffread`, to translate each transcript's CDS
- HMMER (`hmmscan`, `hmmpress`), to call the domains
- htslib (`bgzip`, `tabix`), to index the domain file
- `node` 20 or later, whose `npx` runs
  [domains2genome](https://github.com/GMOD/domains2genome)
- samtools, for the FASTA index the [build script](#reproduce-it-end-to-end)
  writes

<!-- BEGIN GENERATED TUTORIAL_INSTALL gffread,hmmer,htslib,samtools,node -->

```bash
# Debian/Ubuntu
sudo apt install gffread hmmer tabix samtools nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge gffread hmmer htslib samtools \
  nodejs
```

<!-- END GENERATED TUTORIAL_INSTALL gffread,hmmer,htslib,samtools,node -->

Debian 12 and Ubuntu 24.04 package node 18, so take node from conda or
[nodejs.org](https://nodejs.org) there.

## The data

The figure uses the honey bee Amel_HAv3.1 assembly and its NCBI RefSeq
annotation. To follow along, skip these downloads: the track config below reads
a hosted copy of the domain file. To build your own, run the commands on your
genome FASTA and GFF3.

| What it is                                                                                                  | File                                                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The honey bee genome, which gffread reads the CDS from                                                      | [GCF_003254395.2_Amel_HAv3.1_genomic.fna.gz](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/003/254/395/GCF_003254395.2_Amel_HAv3.1/GCF_003254395.2_Amel_HAv3.1_genomic.fna.gz) |
| Its RefSeq gene models, which the domains are placed on                                                     | [GCF_003254395.2_Amel_HAv3.1_genomic.gff.gz](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/003/254/395/GCF_003254395.2_Amel_HAv3.1/GCF_003254395.2_Amel_HAv3.1_genomic.gff.gz) |
| The Pfam HMM library, which hmmscan searches: about 660 MB in release 39.0, and 7.3 GB unpacked and pressed | [Pfam-A.hmm.gz](https://ftp.ebi.ac.uk/pub/databases/Pfam/current_release/Pfam-A.hmm.gz)                                                                                       |

## Call Pfam domains on the proteins

Translate every transcript's CDS into a protein FASTA:

<!-- from: scripts/build_protein_domains.sh -->

```bash
# -y writes each protein named by its transcript ID; -S spells a stop codon `*`,
# which HMMER reads and gffread's default `.` is not. gffread wants the FASTA
# uncompressed.
gffread -S -y proteins.fa -g genome.fa genes.gff3
```

gffread reads every gene with the standard genetic code, so an animal's or
yeast's mitochondrial proteins get false stop codons and their domains can come
out short or go missing. If your annotation comes with its proteins, as NCBI's
`_protein.faa.gz` and Ensembl's `.pep.all.fa.gz` do, unzip that file to
`proteins.fa` and skip this step.

Download
[Pfam-A.hmm.gz](https://ftp.ebi.ac.uk/pub/databases/Pfam/current_release/Pfam-A.hmm.gz),
then unpack and press it once:

<!-- from: scripts/build_protein_domains.sh -->

```bash
gzip -d Pfam-A.hmm.gz
```

<!-- from: scripts/build_protein_domains.sh -->

```bash
hmmpress Pfam-A.hmm
```

Search each protein against every Pfam family, writing one row per domain hit in
residue coordinates:

```bash
# --cut_ga: each Pfam family's curated gathering threshold, the cutoff InterPro
# uses, in place of one E-value for every family. hmmscan keeps about two cores
# busy whatever --cpu asks for, so the build script splits proteins.fa into
# chunks and scans them at once.
hmmscan --cut_ga --cpu 2 --noali --domtblout pfam.domtblout Pfam-A.hmm proteins.fa >/dev/null
```

If you already ran InterProScan 6, its GFF3 output (`--formats gff3`) has the
same calls. Give it to the next step in place of `pfam.domtblout`, with
`--source Pfam` to keep only the Pfam rows.

## Place the domains on the exons

`domains2genome` places each domain on the bases that encode it, on either
strand and across introns. `--gff3` writes each coding transcript as an mRNA
with its exons, CDS and domains as children:

<!-- from: scripts/build_protein_domains.sh -->

```bash
# domains2genome matches each protein to its transcript by transcript ID, CDS protein_id or
# CDS ID, so gffread, NCBI and Ensembl protein names all work. Where HMMER hits
# on one protein overlap by more than half, the lowest E-value is kept, or both
# where Pfam lists one family as nested in the other.
npx -y 'domains2genome@>=2.7.0' genes.gff3 pfam.domtblout --gff3 | bgzip >pfam.gff3.gz
```

Index it, so JBrowse reads only the region on screen:

<!-- from: scripts/build_protein_domains.sh -->

```bash
tabix -f -C -p gff pfam.gff3.gz
```

In the output:

- Each domain is a `protein_match`, with a line per exon it crosses, all sharing
  an ID.
- Its `Name` is the Pfam family, its source column the analysis (`HMMER` here),
  and its score the E-value.
- It also carries the family's `accession` and `description`, and the residues
  it covers, `proteinStart` to `proteinEnd`.
- Transcripts keep the annotation's ID and `Name`, and those without a domain
  are written too.
- Without `--gff3`, the output is BED12 with one row per domain per transcript,
  which IGV and the UCSC browser also draw.

## Draw the domains on their transcripts

The track uses the multi-row feature display, with these keys:

- `rows` gives each transcript `name` a row.
- `marks` draws, in order, the transcript line, the thin light gray UTR, the
  darker coding exons, and the domains over them.
- In every mark after the line, `flatten` reaches the transcript's children and
  `filter` keeps one type.
- `encoding.color` colors the domains by Pfam family.
- `tooltip` describes the domain under the cursor, or names the transcript where
  there is none.

Click a transcript to open its details, and expand **protein_match** there for
each domain's accession, E-value and residues.

The track menu's **Advanced → Edit plot...** offers the same plot as an example,
for any GFF3 of transcripts with protein matches.

```json addtrack loc=NC_037653.1:4,839,300-4,850,050
{
  "type": "FeatureTrack",
  "trackId": "pfam_domains",
  "name": "Pfam domains",
  "assemblyNames": ["GCF_003254395.2"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/demos/protein_domains/pfam.gff3.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "name",
      "marks": [
        {
          "mark": { "type": "rect", "height": { "band": 0 } },
          "encoding": { "color": { "value": "#777777" } }
        },
        {
          "mark": { "type": "rect", "height": { "band": 0.25 } },
          "transform": [
            { "type": "flatten" },
            { "type": "filter", "expr": "jexl:feature.type == 'exon'" }
          ],
          "encoding": {
            "color": {
              "field": "type",
              "scale": {
                "domain": ["exon", "CDS"],
                "range": ["#c4c4c4", "#9a9a9a"],
                "names": ["UTR", "coding"]
              },
              "legend": { "title": "Transcript" }
            }
          }
        },
        {
          "mark": { "type": "rect", "height": { "band": 0.8 } },
          "transform": [
            { "type": "flatten" },
            { "type": "filter", "expr": "jexl:feature.type == 'CDS'" }
          ],
          "encoding": {
            "color": {
              "field": "type",
              "scale": {
                "domain": ["exon", "CDS"],
                "range": ["#c4c4c4", "#9a9a9a"],
                "names": ["UTR", "coding"]
              },
              "legend": { "title": "Transcript" }
            }
          }
        },
        {
          "mark": { "type": "rect", "height": { "band": 0.8 } },
          "transform": [
            { "type": "flatten" },
            {
              "type": "filter",
              "expr": "jexl:feature.type == 'protein_match'"
            }
          ]
        }
      ],
      "encoding": {
        "color": { "field": "name", "legend": { "title": "Pfam family" } }
      },
      "tooltip": "jexl:feature.description || feature.name"
    }
  ]
}
```

For your own data, point `uri` at your `pfam.gff3.gz` and `assemblyNames` at
your assembly. To follow along on genomes.jbrowse.org, open the honey bee
genome, add the track above, and go to `NC_037653.1:4,839,300-4,850,050`. To see
another gene, type its name in the search box, which also opens the gene track.

A gene with dozens of isoforms, such as _Dscam_, reads better in one of these
ways:

- **One row per → None (one row)** in the track menu puts every exon and its
  domain in one row.
- Zoom to a few exons, then **Clustering → Cluster rows by similarity...**
  groups the isoforms by the exon they use.

In the figure at the top of the page:

- The two curated transcripts (NM_) share their first three exons, at the right,
  and then encode different proteins.
- NM_001040277.1 has the Chromo, Pre-SET and SET domains.
- NM_001171169.1 has the domains of eIF2γ, which helps start translation.
- Two predicted transcripts, XM_006561307.3 and XM_006561308.3, join the two:
  Chromo, Pre-SET and the first part of SET, then the eIF2γ domains. The SET and
  GTP_EFTU matches overlap where the proteins meet, and SET is drawn on top.
- XM_006561309.3 keeps Chromo and Pre-SET but ends before SET.
- XM_001121123.5, at the left, belongs to the neighboring gene.

## Reproduce it end to end

[`build_protein_domains.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_protein_domains.sh)
runs every step above on your own genome FASTA and GFF3. The script:

- Translates each transcript's CDS with gffread, or reads your protein file.
- Downloads and presses the Pfam library once, then runs hmmscan on chunks of
  the proteins at once.
- Places the domains on the exons with domains2genome.
- Builds a JBrowse with the genome, the genes and the domain track.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_protein_domains.sh
bash build_protein_domains.sh genome.fa genes.gff3   # builds ./protein_domains_build/jbrowse2
npx --yes serve protein_domains_build/jbrowse2       # then open the printed URL
```

To search the proteins your annotation comes with, put `PROTEINS=protein.faa.gz`
before `bash`.

The inputs can be plain or gzipped. A whole insect proteome takes a quarter hour
or more on 18 cores; `THREADS=32 bash build_protein_domains.sh ...` scans more
chunks at once.

## See also

- [](/docs/tutorials/genomes_proteins)
- [](/docs/user_guides/protein_views)
- [](/docs/user_guides/multirow_feature_track)
- [](/docs/cli)

## Citations

- Mistry et al. (2021).
  [Pfam: The protein families database in 2021](https://doi.org/10.1093/nar/gkaa913)
- Eddy (2011).
  [Accelerated profile HMM searches](https://doi.org/10.1371/journal.pcbi.1002195)
- Pertea and Pertea (2020).
  [GFF utilities: GffRead and GffCompare](https://doi.org/10.12688/f1000research.23297.2)
- Wallberg et al. (2019).
  [A hybrid de novo genome assembly of the honeybee, Apis mellifera, with chromosome-length scaffolds](https://doi.org/10.1186/s12864-019-5642-0)
