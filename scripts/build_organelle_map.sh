#!/usr/bin/env bash
#
# A circular map of an organelle or plasmid from one GenBank accession, the
# dataset behind website/docs/tutorials/organelle_map.md.
#
# NCBI hands back one GenBank file holding the sequence, its genes and whether it
# is circular. It loads as an assembly translated with the accession's genetic
# code and again as a gene track split by strand and colored by type, and the
# default session opens the genome as a circle.
#
# Requires: curl and node (the JBrowse CLI is fetched via npx unless `jbrowse` is
#           on PATH, or JBROWSE_CLI names a command to run in its place).
# Usage:    bash scripts/build_organelle_map.sh [outdir]
#           ACC=NC_000932.1 GENETIC_CODE=11 NAME=arabidopsis_chloroplast \
#             DISPLAY_NAME="Arabidopsis chloroplast (NC_000932.1)" \
#             bash scripts/build_organelle_map.sh
#
set -euo pipefail

OUTDIR="${1:-organelle_map_build}"
# ACC needs its version (.1), which NCBI puts in the sequence's name.
# NC_012920.1 is the human mitochondrion; table 2 is NCBI's vertebrate
# mitochondrial code (11 for a plastid or a bacterial plasmid)
ACC="${ACC:-NC_012920.1}"
GENETIC_CODE="${GENETIC_CODE:-2}"
NAME="${NAME:-human_mito}"
DISPLAY_NAME="${DISPLAY_NAME:-Human mitochondrion ($ACC)}"

for tool in curl node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

mkdir -p "$OUTDIR"
cd "$OUTDIR"
APP=jbrowse2

# ── Inputs ──────────────────────────────────────────────────────────────────
if [ ! -s genome.gb ]; then
  curl -o genome.gb "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=$ACC&rettype=gbwithparts&retmode=text"
fi
# NCBI can answer an error with status 200
grep -q '^LOCUS' genome.gb || {
  echo "error: NCBI sent no GenBank record for $ACC" >&2
  rm -f genome.gb
  exit 1
}

# ── JBrowse ─────────────────────────────────────────────────────────────────
[ -f "$APP/index.html" ] || jb create "$APP" --branch main
jb add-assembly genome.gb --name "$NAME" --displayName "$DISPLAY_NAME" \
  --load copy --out "$APP" --force \
  --config "{\"geneticCodes\":{\"$ACC\":$GENETIC_CODE}}"
jb add-track genome.gb --trackId mito_genes --name "NCBI genes" \
  --assemblyNames "$NAME" --load copy --out "$APP" --force \
  --displayDefaults '{"labels":{"name":"jexl:feature.gene || feature.product || feature.name || feature.type","subfeatures":{"field":"jexl:feature.gene || feature.product || feature.name || feature.type"}},"facet":{"field":"strand"},"encoding":{"color":"type"},"height":250}'
jb set-default-session --out "$APP" --session - <<EOF
{
  "name": "$ACC as a circle",
  "views": [
    {
      "type": "CircularView",
      "assembly": "$NAME",
      "legend": { "show": true },
      "tracks": ["mito_genes"]
    }
  ]
}
EOF

echo "built $OUTDIR/$APP; serve it with: npx --yes serve $OUTDIR/$APP"
