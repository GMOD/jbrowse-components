#!/bin/bash
#
# Slices HPRC release 2's phased VCF (hprc-v2.1-mc-grch38.pgbi.vcf.gz, 3.5 GB)
# to the MHC, the one region pangenome_hprc.md opens it in (the HLA-DRB5
# allele at chr6:32.5 Mb and C4 at chr6:32.0 Mb), so the page's track and its
# figures load from jbrowse.org rather than from the human-pangenomics bucket:
#
#   demos/hprc/pgbi/hprc-v2.1-mc-grch38.pgbi.chr6_MHC.vcf.gz (+ .tbi)
#
# The window is chr6:31,000,000-33,600,000, the MHC with room on both sides.
# tabix keeps every record overlapping it, header and records unchanged; the
# script prints the record count in the slice beside the source's.
#
# Requires: tabix, bgzip, curl
# Usage:    bash scripts/build_hprc_pgbi_mhc_slice.sh [outdir]
#           then scripts/deploy-demo.sh <outdir>/<file> hprc/pgbi/<file>
#           for the VCF and its .tbi (DEPLOY_DEMO_ALLOW_UNTRACKED=1)
set -euo pipefail

OUTDIR="${1:-hprc_pgbi_build}"
for tool in tabix bgzip curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
mkdir -p "$OUTDIR"
OUTDIR="$(cd "$OUTDIR" && pwd)"

SRC=https://s3-us-west-2.amazonaws.com/human-pangenomics/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.pgbi.vcf.gz
MHC=chr6:31000000-33600000
OUT=$OUTDIR/hprc-v2.1-mc-grch38.pgbi.chr6_MHC.vcf.gz

# tabix downloads the source's .tbi into the working directory
(cd "$OUTDIR" && tabix -h "$SRC" "$MHC" | bgzip >"$OUT")
tabix -f -p vcf "$OUT"
echo "$(basename "$OUT") $MHC: $(tabix "$OUT" "$MHC" | wc -l) records," \
  "source $( (cd "$OUTDIR" && tabix "$SRC" "$MHC" | wc -l))"
