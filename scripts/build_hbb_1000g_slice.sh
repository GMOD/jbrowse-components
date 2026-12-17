#!/bin/bash
#
# Slices the 1000 Genomes 30x callset (3,202 genomes, GRCh38) to the HBB
# window that protein_variants_sickle_cell.md reads, so the page's track loads
# from jbrowse.org rather than from EBI's FTP at runtime:
#
#   demos/hbb_1000g/1kGP_3202.chr11_HBB.vcf.gz (+ .tbi)
#
# The window covers HBB with room on both sides; bcftools keeps every record
# overlapping it, so the three large deletions spanning HBB (HGSV_155991-3)
# come along, as they do in the whole-chromosome file.
#
# Requires: bcftools and tabix built with libcurl
# Usage:    bash scripts/build_hbb_1000g_slice.sh [outdir]
#           then scripts/deploy-demo.sh <outdir>/<file> hbb_1000g/<file>
#           for the VCF and its .tbi (DEPLOY_DEMO_ALLOW_UNTRACKED=1)
set -euo pipefail

OUTDIR="${1:-hbb_1000g_build}"
for tool in bcftools tabix; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
mkdir -p "$OUTDIR"

SRC=https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections/1000G_2504_high_coverage/working/20220422_3202_phased_SNV_INDEL_SV/1kGP_high_coverage_Illumina.chr11.filtered.SNV_INDEL_SV_phased_panel.vcf.gz
OUT="$OUTDIR/1kGP_3202.chr11_HBB.vcf.gz"

bcftools view -r chr11:5220000-5235000 -Oz -o "$OUT" "$SRC"
tabix -f -p vcf "$OUT"
echo "records: $(bcftools view -H "$OUT" | wc -l)"
