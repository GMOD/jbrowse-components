#!/usr/bin/env bash
#
# N2's inverted duplication on ce11 chrV, beside two wild strains that carry
# one arm of it: the synteny data under
# https://jbrowse.org/demos/celegans_pangenome/n2_hairpin/.
#
# ce11 chrV:16,649,583-16,657,297 is the reverse complement of
# 16,658,239-16,665,875, 941 bp apart. The pangenome's callset (see
# build_celegans_pangenome.sh) gives no wild isotype ce11's allele there.
# DL238 carries the arm as ce11's right copy faces, CB4856 as its left copy
# does, so each strain's arm aligns forward to one ce11 copy and reversed to
# the other. minimap2 reports the reversed hit only as a secondary well under
# the flank's score, hence -p 0.05.
#
# The PAFs are lifted from the windows to each strain's chrV contig and ce11's
# chrV, and name the strain's contig as its assembly in
# build_celegans_pangenome.sh's lanes does, which is chrV for CB4856.
#
# Requires: datasets (NCBI datasets CLI), unzip, samtools, bgzip, twoBitToFa,
#           minimap2, awk, sort
# Usage:    bash scripts/build_celegans_n2_hairpin.sh [outdir]
# Deploy:   scripts/deploy-demo.sh <outdir> celegans_pangenome/n2_hairpin

set -euo pipefail

for tool in datasets unzip samtools bgzip twoBitToFa minimap2 awk sort; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

OUT="${1:-celegans_n2_hairpin}"
mkdir -p "$OUT"
cd "$OUT"

CE11_2BIT=https://hgdownload.soe.ucsc.edu/goldenPath/ce11/bigZips/ce11.2bit
CE11_CHRV_LEN=20924180
CE11_START=16600000
CE11_END=16705000

# name accession contig lane-contig paf window-start window-end (0-based, half open)
STRAINS="DL238 GCA_963920975.1 CAWUDZ010000005.1 CAWUDZ010000005.1 DL238_vs_ce11.paf 17248000 17354000
CB4856 GCA_028201415.1 CP116376.1 chrV CB4856_vs_ce11.chrV.paf 16482000 16578000"

[ -s ce11_win.fa ] || twoBitToFa -seq=chrV -start=$CE11_START -end=$CE11_END "$CE11_2BIT" ce11_win.fa

while read -r name acc contig lane paf start end; do
  if [ ! -s "${name}_chrV.fa.gz.fai" ]; then
    datasets download genome accession "$acc" --include genome --filename "$acc.zip"
    unzip -o -q "$acc.zip" -d "$acc"
    samtools faidx "$acc"/ncbi_dataset/data/"$acc"/*.fna "$contig" | bgzip -@4 >"${name}_chrV.fa.gz"
    samtools faidx "${name}_chrV.fa.gz"
    rm -rf "$acc" "$acc.zip"
  fi
  len=$(cut -f2 "${name}_chrV.fa.gz.fai")
  samtools faidx "${name}_chrV.fa.gz" "$contig:$((start + 1))-$end" >"${name}_win.fa"
  minimap2 -c -x asm20 -N 20 -p 0.05 ce11_win.fa "${name}_win.fa" |
    awk -v OFS='\t' -v q="$lane" -v qlen="$len" -v qoff="$start" \
      -v tlen=$CE11_CHRV_LEN -v toff=$CE11_START '
      $11 >= 1000 {
        $1 = q; $2 = qlen; $3 += qoff; $4 += qoff
        $6 = "chrV"; $7 = tlen; $8 += toff; $9 += toff
        print
      }' | sort -k3,3n >"$paf"
  rm "${name}_win.fa"
done <<<"$STRAINS"

rm ce11_win.fa
ls -l
