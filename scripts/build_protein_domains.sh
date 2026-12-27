#!/usr/bin/env bash
#
# Calls Pfam domains on YOUR OWN gene models and draws them under the genes,
# as website/docs/tutorials/protein_domains.md does on the honey bee RefSeq
# annotation.
#
# gffread translates each transcript's CDS, or PROTEINS names a protein FASTA to
# search instead, such as NCBI's _protein.faa.gz or Ensembl's .pep.all.fa.gz.
# hmmscan calls Pfam domains on the proteins with Pfam's own gathering
# thresholds, and domains2genome places each domain back on the exons that
# encode it.
# The script then builds a JBrowse with the genes and a domain track that draws
# each transcript, and its domains over its exons, on a row of its own.
#
# Requires: samtools, gffread (unless PROTEINS is set), hmmscan + hmmpress
#           (HMMER 3), bgzip + tabix (htslib), and node 20 or later; npx fetches
#           domains2genome and the JBrowse CLI.
# Usage:    bash scripts/build_protein_domains.sh genome.fa genes.gff3 [outdir]
#           PROTEINS=protein.faa.gz bash scripts/build_protein_domains.sh genome.fa genes.gff3
#
# Pfam-A.hmm.gz (about 660 MB in release 39.0, 7.3 GB unpacked and pressed)
# downloads into the output directory once.
# hmmscan keeps about two cores busy whatever --cpu asks for, so the script
# splits the proteins into THREADS/2 chunks and scans them at once; a whole
# insect proteome took about a quarter hour on 18 cores. THREADS sets the
# core count.
set -euo pipefail

if [ $# -lt 2 ]; then
  echo "usage: bash $(basename "$0") genome.fa genes.gff3 [outdir]" >&2
  exit 1
fi

case "$2" in
  *.gtf | *.gtf.gz)
    echo "error: $2 is a GTF; convert it first: gffread genes.gtf -o genes.gff3" >&2
    exit 1
    ;;
esac

PROTEINS="${PROTEINS:-}"
for tool in samtools hmmscan hmmpress bgzip tabix node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
if [ -z "$PROTEINS" ] && ! command -v gffread >/dev/null 2>&1; then
  echo "error: 'gffread' not found on PATH; install it, or set PROTEINS to a protein FASTA" >&2
  exit 1
fi

# checked here, since domains2genome runs only after the long hmmscan
if [ "$(node -p 'process.versions.node.split(".")[0]' || echo 0)" -lt 20 ]; then
  echo "error: domains2genome needs node 20 or later, and this is $(node --version || echo broken)" >&2
  exit 1
fi

abspath() { case "$1" in /*) printf '%s\n' "$1" ;; *) printf '%s\n' "$PWD/$1" ;; esac; }
GENOME=$(abspath "$1")
GENES=$(abspath "$2")
[ -z "$PROTEINS" ] || PROTEINS=$(abspath "$PROTEINS")
OUTDIR="${3:-protein_domains_build}"
THREADS="${THREADS:-16}"

ASM=$(basename "$GENOME")
ASM=${ASM%.gz}
ASM=${ASM%.fa}
ASM=${ASM%.fasta}
ASM=${ASM%.fna}

mkdir -p "$OUTDIR"
cd "$OUTDIR"
APP=jbrowse2

if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

# ── The FASTA, uncompressed and indexed ──────────────────────────────────────
# gffread cannot read a gzipped FASTA, so both it and JBrowse read a plain one
FA="$ASM.fa"
case "$GENOME" in
  *.gz) gzip -dc "$GENOME" >"$FA" ;;
  *) cp -f "$GENOME" "$FA" ;;
esac
samtools faidx "$FA"

# ── The genes, sorted and indexed ────────────────────────────────────────────
case "$GENES" in
  *.gz) gzip -dc "$GENES" ;;
  *) cat "$GENES" ;;
esac >genes.gff3
jb sort-gff genes.gff3 | bgzip >genes.gff3.gz
tabix -f -C -p gff genes.gff3.gz

# ── Proteins, then Pfam domains on them ──────────────────────────────────────
# -y writes each transcript's CDS translated, named by the transcript ID;
# -S spells a stop codon `*`, which HMMER reads and gffread's own `.` is not.
# gffread knows only the standard genetic code, so mitochondrial proteins can
# carry false stops and lose part of a domain
case "$PROTEINS" in
  '') gffread -S -y proteins.fa -g "$FA" genes.gff3 ;;
  *.gz) gzip -dc "$PROTEINS" >proteins.fa ;;
  *) cat "$PROTEINS" >proteins.fa ;;
esac

if [ ! -f Pfam-A.hmm.h3m ]; then
  curl -fL -o Pfam-A.hmm.gz https://ftp.ebi.ac.uk/pub/databases/Pfam/current_release/Pfam-A.hmm.gz
  rm -f Pfam-A.hmm
  gzip -d Pfam-A.hmm.gz
  hmmpress -f Pfam-A.hmm
fi

JOBS=$((THREADS / 2 > 1 ? THREADS / 2 : 1))
rm -f chunk.*.fa chunk.*.domtblout
awk -v n="$JOBS" '/^>/ { i = (i + 1) % n } { print > ("chunk." i ".fa") }' proteins.fa

# --cut_ga: Pfam's curated per-family gathering threshold, the cutoff InterPro
# uses, in place of one E-value for every family
pids=()
for chunk in chunk.*.fa; do
  hmmscan --cut_ga --cpu 2 --noali --domtblout "${chunk%.fa}.domtblout" \
    Pfam-A.hmm "$chunk" >/dev/null &
  pids+=($!)
done
for pid in "${pids[@]}"; do wait "$pid"; done
cat chunk.*.domtblout >pfam.domtblout
rm -f chunk.*.fa chunk.*.domtblout

npx -y 'domains2genome@>=2.7.0' genes.gff3 pfam.domtblout --gff3 | bgzip >pfam.gff3.gz
tabix -f -C -p gff pfam.gff3.gz

# ── JBrowse ──────────────────────────────────────────────────────────────────
[ -f "$APP/index.html" ] || jb create "$APP" --branch main
jb add-assembly "$FA" --name "$ASM" --load copy --force --out "$APP"
jb add-track genes.gff3.gz --trackId genes --name Genes -a "$ASM" \
  --load copy --force --out "$APP"
# The domain track states its plot (tutorials/protein_domains.md): a row per
# transcript `name`, each drawn as its line, UTR and coding exons with its
# protein matches over them, the matches colored by Pfam family.
PFAM_DISPLAYS=$(cat <<'JSON'
{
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
JSON
)
jb add-track pfam.gff3.gz --trackId pfam_domains --name "Pfam domains" \
  -a "$ASM" --load copy --force --out "$APP" --config "$PFAM_DISPLAYS"
jb text-index --tracks genes --attributes Name,gene --force --out "$APP"

echo
echo "Built $APP with $ASM and its genes, and their Pfam domains. Serve it with"
echo "  npx --yes serve $(pwd)/$APP"
