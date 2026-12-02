#!/usr/bin/env bash
#
# The chrII bubble where the Lee et al. 2021 DL238 assembly has ~83 kb that
# MY2693's lacks as one piece (DL238 JAFETN010000011.1:1,664,865-1,748,588,
# ce11 chrII ~1.62-1.66 Mb, a hyperdivergent region): the synteny data under
# https://jbrowse.org/demos/celegans_pangenome/chrII_bubble/.
#
# A pggb graph of the two strains draws the 83 kb as DL238's alone, but parts
# of it match MY2693 below pggb's identity cutoff: diverged copies at the same
# locus, a 1.6 kb repeat with dozens of copies, and 7-18 kb pieces on
# other chromosomes. Reads from those copies, aligned to the DL238 contig
# alone, can only land in the bubble.
#
#   DL238_ctg11.fa.gz, MY2693_ctg5.fa.gz  the two contigs, bgzipped, indexed
#   DL238_vs_MY2693.paf                   contig 11 on contig 5, with the
#                                         bubble's diverged matches there
#   bubble_matches_in_MY2693.bed          each part of the 83 kb that matches
#                                         MY2693 off this locus, in DL238
#                                         coordinates, the repeat as one row
#
# Requires: datasets (NCBI datasets CLI), unzip, samtools, bgzip, minimap2,
#           awk, sort, python3
# Usage:    bash scripts/build_celegans_chrII_bubble.sh [outdir]
# Deploy:   scripts/deploy-demo.sh <outdir> celegans_pangenome/chrII_bubble

set -euo pipefail

for tool in datasets unzip samtools bgzip minimap2 awk sort python3; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

OUT="${1:-celegans_chrII_bubble}"
mkdir -p "$OUT"
cd "$OUT"

DL238_ACC=GCA_016989505.1
DL238_CTG=JAFETN010000011.1
MY2693_ACC=GCA_016989105.1
MY2693_CTG=JAFETW010000005.1
BUBBLE_START=1664864
BUBBLE_END=1748588
# MY2693's own copy of the locus, whose diverged matches the PAF already draws
LOCAL_START=1600000
LOCAL_END=1800000

for acc in $DL238_ACC $MY2693_ACC; do
  if [ ! -d "$acc" ]; then
    datasets download genome accession "$acc" --include genome --filename "$acc.zip"
    unzip -o -q "$acc.zip" -d "$acc"
    rm "$acc.zip"
  fi
done
DL238_FA=$(ls $DL238_ACC/ncbi_dataset/data/$DL238_ACC/*.fna)
MY2693_FA=$(ls $MY2693_ACC/ncbi_dataset/data/$MY2693_ACC/*.fna)

samtools faidx "$DL238_FA" $DL238_CTG | bgzip >DL238_ctg11.fa.gz
samtools faidx "$MY2693_FA" $MY2693_CTG | bgzip >MY2693_ctg5.fa.gz
samtools faidx DL238_ctg11.fa.gz
samtools faidx MY2693_ctg5.fa.gz

gzip -dc DL238_ctg11.fa.gz >dl238.tmp.fa
gzip -dc MY2693_ctg5.fa.gz >my2693.tmp.fa
minimap2 -c -x asm20 my2693.tmp.fa dl238.tmp.fa | awk '$11 >= 1000' >contigs.tmp.paf

samtools faidx "$DL238_FA" "$DL238_CTG:$((BUBBLE_START + 1))-$BUBBLE_END" >bubble.tmp.fa
minimap2 -c -x asm20 -N 50 -p 0.1 "$MY2693_FA" bubble.tmp.fa >bubble_vs_MY2693.tmp.paf

# The contig-wide chain hides the bubble's diverged matches on contig 5, so
# they are added from the bubble's own alignment, lifted to contig 11.
DL238_LEN=$(cut -f2 DL238_ctg11.fa.gz.fai)
{
  cat contigs.tmp.paf
  awk -v OFS='\t' -v ctg="$MY2693_CTG" -v q="$DL238_CTG" -v qlen="$DL238_LEN" \
    -v off="$BUBBLE_START" '$6 == ctg && $11 >= 1000 {
      $1 = q; $2 = qlen; $3 += off; $4 += off; print }' bubble_vs_MY2693.tmp.paf
} | sort -k3,3n >DL238_vs_MY2693.paf

python3 -I - "$DL238_CTG" "$BUBBLE_START" "$MY2693_CTG" "$LOCAL_START" "$LOCAL_END" <<'PY' >bubble_matches_in_MY2693.bed
import sys

ctg, off, local_ctg, local_start, local_end = sys.argv[1:]
off, local_start, local_end = int(off), int(local_start), int(local_end)
hits = []
for line in open('bubble_vs_MY2693.tmp.paf'):
    f = line.split('\t')
    qs, qe, tname, ts, matches, block = (
        int(f[2]), int(f[3]), f[5], int(f[7]), int(f[9]), int(f[10]))
    local = tname == local_ctg and local_start <= ts < local_end
    if block >= 1000 and not local:
        hits.append((qs, qe, tname, ts, matches / block))

# A stretch of the bubble that matches several places is one row: a hit
# joins the row it overlaps by half its own length.
rows = []
for h in sorted(hits):
    row = rows[-1] if rows else None
    if row and min(row['qe'], h[1]) - h[0] >= (h[1] - h[0]) / 2:
        row['qe'] = max(row['qe'], h[1])
        row['hits'].append(h)
    else:
        rows.append({'qs': h[0], 'qe': h[1], 'hits': [h]})

for row in rows:
    places = {(h[2], h[3] // 1000) for h in row['hits']}
    ids = [h[4] for h in row['hits']]
    if len(places) > 1:
        name = f'{len(places)} places elsewhere in MY2693, {min(ids):.0%} to {max(ids):.0%}'
    else:
        _, _, tname, ts, ident = row['hits'][0]
        name = f'MY2693 {tname}:{ts + 1:,}, {ident:.0%}'
    print(ctg, off + row['qs'], off + row['qe'], name, sep='\t')
PY

rm -f ./*.tmp.fa ./*.tmp.paf
rm -rf "$DL238_ACC" "$MY2693_ACC"
ls -l
cat bubble_matches_in_MY2693.bed
