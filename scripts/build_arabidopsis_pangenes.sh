#!/usr/bin/env bash
#
# Pan-genes of the 27 1001 Genomes Plus Phase 1 Arabidopsis thaliana
# accessions, from the consensus gene annotation Igolkina et al. (2025) made on
# their pan-genome coordinates: every accession's GFF3 names a gene by one
# shared id, so orthologs2jbrowse joins them on it into a .blocks table, counts
# the accessions carrying each gene (core, dispensable, private) and writes the
# presence/absence matrix on Col-0's genes.
#
# Requires: curl, gzip, bgzip and tabix, python3, orthologs2jbrowse
#           (pip install git+https://github.com/cmdcolin/orthologs2jbrowse)
# Usage:    bash build_arabidopsis_pangenes.sh [outdir]
#
# ROWS is one `<id> <name>` line per accession, Col-0 first, in the lane order
# of the Arabidopsis pangenome demo; 10015 has no assembly there and is named
# by its id.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for tool in curl gzip bgzip tabix python3 orthologs2jbrowse; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

HELPERS=(arabidopsis_pangenes_config.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUT="${1:-arabidopsis_pangenes}"
mkdir -p "$OUT"
cd "$OUT"

PORTAL=https://1001genomes.org/data/1001Gp/27genomes/releases/current
# our copies of the portal's annotations, which lack 10015's, and of its
# chromosome lengths
MIRROR=https://jbrowse.org/demos/arabidopsis_pangenome/1001genomes/annotations
SIZES=https://jbrowse.org/demos/arabidopsis_pangenes

ROWS="6909 Col-0.6909
1741 KBS-Mac-74
6966 Sq-1
10002 TueWa1-2
8236 HSm
9728 Stiav-1
6024 Fly2-2
6124 T690
6069 Nyl-7
6244 TRA-01
9981 Angit-1
9075 Lerik1-4
9537 IP-Cum-1
9888 IP-Pva-1
9543 IP-Gra-0
9905 IP-Ven-0
9764 Qar-8a
9638 Noveg-3
22002 35-1
22001f 85-3
22006 Areeiro-1
22007 ET-86.4
22004 Elh-2
22005 Rabacal-1
22003 Taz-0
10024 Tnz-1
10015 10015"
printf '%s\n' "$ROWS" | tr ' ' '\t' >accessions.tsv

echo "== the consensus gene annotation of every accession, and its assembly's sizes"
GENOMES=()
while read -r id name; do
  [ -s "genes_v05_$id.gff.gz" ] || {
    curl -fsSL -o "genes_v05_$id.gff.gz.part" "$MIRROR/genes_v05_$id.gff.gz" ||
      curl -fsSL -o "genes_v05_$id.gff.gz.part" "$PORTAL/annotations/genes_v05_$id.gff.gz"
    mv "genes_v05_$id.gff.gz.part" "genes_v05_$id.gff.gz"
  }
  GENOMES+=("$name=genes_v05_$id.gff.gz")
  # the assembly names its chromosomes <id>_Chr1 to <id>_Chr5; they become Chr1
  # to Chr5, and the aliases map back to whatever prefix the annotation writes
  # (85-3's, on the corrected assembly 22001f, writes 220011_Chr1)
  curl -fsSL -o "$name.chrom.sizes" "$SIZES/$name.chrom.sizes"
  gzip -dc "genes_v05_$id.gff.gz" | awk -F'\t' -v OFS='\t' '!/^#/ && !seen[$1]++ {c=$1; sub(/^.*_/, "", c); print c, $1}' >"$name.aliases.txt"
done <accessions.tsv

echo "== pan-genes: one row per shared gene id, its presence and class"
# --key ID joins the accessions on the consensus gene id (AT1Gr10000615), which
# every accession carrying the gene's locus writes on its gene line
orthologs2jbrowse pangenes --anchor Col-0.6909 --key ID -o pangenes.blocks "${GENOMES[@]}" >columns.txt

echo "== index for JBrowse"
gzip -f pangenes.blocks
while read -r _ name; do
  gzip -f "$name.bed"
  bgzip -f "$name.pangenes.gff3"
  tabix -f -p gff "$name.pangenes.gff3.gz"
done <accessions.tsv
bgzip -f pangenes.pav.bed
tabix -f -p bed pangenes.pav.bed.gz

echo "== config.json"
python3 "$SCRIPT_DIR/arabidopsis_pangenes_config.py"
echo "Wrote $(pwd)/config.json"
