#!/usr/bin/env bash
#
# Reproducibly build the read slices behind the Dog10K structural-variant
# figures in website/docs/tutorials/dog10k_svs.md and dog10k_lof.md: a few
# kilobases of each published CRAM around the FGF4 intron calls, the AMY2B
# duplication and the CYP1A2 copy-number element, as small BAMs the tutorial
# tracks read from jbrowse.org.
#
# The Dog10K share publishes 15 CRAMs (cram-share/). Which of them carry each
# event comes from the callsets and the copy-number build, not from this script:
#
#   FGF4 intron "deletions" (the CFA18/CFA12 retrogene), Manta set:
#     CHIH000005, CHIH000006  0/1   every other CRAM dog 0/0
#   AMY2B duplication, Manta set:
#     every one of the 15 CRAM dogs carries it, so no slice here shows reads
#     running straight through it. GREE000003 (1/1) has ~6x its flanks' depth
#     across it (124 against 20); ESSP000001, called 0/1, has none (15 against
#     16-17), so its reads would not show the call and it is left out
#   CYP1A2 copy number at chr30:38,262,000 (build_dog10k_cyp1a2_cn.sh):
#     CHIH000005 5 copies   GREE000003 2 copies
#
# GREE000003 is the non-carrier beside each carrier where one exists.
#
# Slicing reads only the windows over HTTP (the CRAM index sits beside each
# file). Decoding a CRAM needs its reference, and fetching that by MD5 from
# EBI's CRAM registry stalled for over ten minutes on one chromosome, so the
# three chromosomes come from UCSC's canFam4 2bit instead (UU_Cfam_GSD_1.0, the
# CRAMs' own reference) and are checked against the MD5s in the CRAM header
# before use. The BAMs written here carry their own bases, so nothing reads the
# Michigan share, UCSC or EBI at view time.
#
# Requires: samtools (>= 1.17, with libcurl support), twoBitToFa, md5sum.
# Usage:    bash scripts/build_dog10k_sv_reads.sh [outdir]
# Deploy:   scripts/deploy-demo.sh <outdir>/dog10k_sv_reads dog10k_sv_reads
set -euo pipefail

OUTDIR="${1:-dog10k_sv_reads_build}"
CRAMS=https://kiddlabshare.med.umich.edu/dog10K/cram-share

for tool in samtools twoBitToFa md5sum; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

# The reference sits in ref/ and the BAMs in dog10k_sv_reads/, which is the
# directory the deploy uploads whole.
mkdir -p "$OUTDIR/ref" "$OUTDIR/dog10k_sv_reads"
cd "$OUTDIR/ref"

# One chromosome at a time out of the remote 2bit (twoBitToFa reads only that
# sequence's blocks), then its MD5 against the CRAM header's M5, so a
# mismatched reference stops here rather than decoding wrong bases.
TWOBIT=http://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.2bit
HEADER=$(samtools view -H "$CRAMS/CHIH000005.st.cram")
for CHR in chr6 chr18 chr30; do
  [ -s "$CHR.fa" ] || twoBitToFa "$TWOBIT:$CHR" "$CHR.fa"
  WANT=$(printf '%s\n' "$HEADER" | awk -v c="SN:$CHR" '$2==c {sub("M5:","",$4); print $4}')
  GOT=$(grep -v '>' "$CHR.fa" | tr -d '\n' | tr a-z A-Z | md5sum | cut -d' ' -f1)
  [ "$WANT" = "$GOT" ] || {
    echo "error: $CHR from the 2bit has MD5 $GOT, the CRAM header says $WANT" >&2
    exit 1
  }
done
cat chr6.fa chr18.fa chr30.fa > ref.fa
samtools faidx ref.fa
REF=$(pwd)/ref.fa
cd ../dog10k_sv_reads

# sample  CRAM path under cram-share/  locus  window
# The FGF4 window holds the gene and ~1.5 kb either side; the AMY2B one both
# duplication breakpoints (47,375,677-47,390,529) with flank; the CYP1A2 one the
# element (~38,250,000-38,276,000) with the flank the copy-number ratio reads as
# two copies.
SLICES="
CHIH000005	CHIH000005.st.cram	fgf4	chr18:48868000-48875000
GREE000003	2022-09-08/GREE000003.st.cram	fgf4	chr18:48868000-48875000
GREE000003	2022-09-08/GREE000003.st.cram	amy2b	chr6:47368000-47398000
CHIH000005	CHIH000005.st.cram	cyp1a2	chr30:38235000-38290000
GREE000003	2022-09-08/GREE000003.st.cram	cyp1a2	chr30:38235000-38290000
"

while IFS=$'\t' read -r SAMPLE PATH_ LOCUS WINDOW; do
  [ -n "$SAMPLE" ] || continue
  OUT="dog10k_${LOCUS}_${SAMPLE}.bam"
  samtools view -b -T "$REF" -o "$OUT" "$CRAMS/$PATH_" "$WINDOW"
  samtools index "$OUT"
  N=$(samtools view -c "$OUT")
  # Split reads carry an SA tag; at FGF4 those are what a retrocopy leaves.
  SPLIT=$(samtools view -c -d SA "$OUT")
  echo "$OUT  $WINDOW  $N reads, $SPLIT with a supplementary alignment"
done <<< "$SLICES"

echo
rm -f ./*.crai
echo "Wrote $(pwd)/dog10k_*.bam and their .bai"
echo "Deploy: scripts/deploy-demo.sh $(pwd) dog10k_sv_reads"
