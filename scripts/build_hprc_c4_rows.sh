#!/usr/bin/env bash
#
# Two HPRC haplotypes against GRCh38 at the C4 genes, aligned twice: once by
# reading the release 2.1 graph's walks, and once by minimap2 on the assemblies'
# own sequence. The graph pairs C4A and C4B with the wrong copies there, which
# the figure in pangenome_prepare_graph.md shows.
#
# Both halves are cut to the region, so nothing whole-genome is downloaded. The
# minimap2 half aligns each haplotype's stretch to GRCh38's with the page's own
# options, then moves the coordinates back onto the whole contigs.
#
# Requires: curl, awk, python3, samtools, minimap2, node and the JBrowse CLI
#           (`jbrowse`, npx, or JBROWSE_CLI="node products/jbrowse-cli/src/bin.ts")
# Usage:    bash scripts/build_hprc_c4_rows.sh [outdir]
#
# Writes hprc_c4_walks.pif.gz{,.csi} and hprc_c4_minimap2.pif.gz{,.csi}, which
# scripts/deploy-demo.sh copies to demos/hprc/
set -euo pipefail

OUTDIR="${1:-hprc_c4_rows_build}"
for tool in curl awk python3 samtools minimap2 node npx; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
mkdir -p "$OUTDIR"
cd "$OUTDIR"

if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

HPRC=https://s3-us-west-2.amazonaws.com/human-pangenomics
GRAPH=$HPRC/pangenomes/freeze/release2/minigraph-cactus/v2.1/hprc-v2.1-mc-grch38/hprc-v2.1-mc-grch38.gbz.db
INDEX=https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.haplotype-index.f3.db
SIZES=https://jbrowse.org/pangenome/hprc-grch38
ROWS=(HG00235#2 HG03050#2)
START=31940000
END=32090000

# every contig's length, under its PanSN name
{
  curl -fsS https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.chrom.sizes |
    awk -v OFS='\t' '{ print "GRCh38#0#" $1, $2 }'
  for row in "${ROWS[@]}"; do
    curl -fsS "$SIZES/${row/\#/.}.chrom.sizes" | awk -v OFS='\t' -v p="$row" '{ print p "#" $1, $2 }'
  done
} >contigs.tsv

# The graph half. --extend-snarls keeps each bubble whole, so a walk is not cut
# where it leaves the region
keep=(--keep GRCh38#0)
for row in "${ROWS[@]}"; do keep+=(--keep "$row"); done
npx -y -p @gmod/gbz-base gbz-base-query "$GRAPH" --haplotype-index "$INDEX" \
  --sample GRCh38 --contig chr6 --interval "$START..$END" \
  --snarls --extend-snarls --context 0 --resolve "${keep[@]}" --format gfa >c4.gfa
curl -fsSO https://raw.githubusercontent.com/cmdcolin/gfa-to-pairwise-paf/v1.0.0/gfa_to_pairwise_paf.py
python3 gfa_to_pairwise_paf.py --reference GRCh38#0 \
  --queries "$(IFS=,; echo "${ROWS[*]}")" --contig-lengths contigs.tsv <c4.gfa >hprc_c4_walks.paf

# The minimap2 half aligns the stretch of each contig that the walks cover
curl -fsSO https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/assemblies_release2_v1.0.index.csv
# GRCh38's from UCSC's API, since hg38.fa.gz has no index to read a stretch by
curl -fsS "https://api.genome.ucsc.edu/getData/sequence?genome=hg38;chrom=chr6;start=$START;end=$END" |
  python3 -c "import json, sys; print('>GRCh38#0#chr6:$START'); print(json.load(sys.stdin)['dna'].upper())" >GRCh38.fa
: >stretches.paf
for row in "${ROWS[@]}"; do
  fasta=$(python3 - "$row" <<'PY'
import csv, sys
sample, haplotype = sys.argv[1].split('#')
for r in csv.DictReader(open('assemblies_release2_v1.0.index.csv')):
    if (r['sample_id'], r['haplotype']) == (sample, haplotype):
        print(r['assembly'].replace('s3://human-pangenomics', 'https://s3-us-west-2.amazonaws.com/human-pangenomics'))
PY
)
  read -r contig from to < <(awk -v p="$row#" 'index($1, p) == 1 {
      if (!n++ || $3 < from) from = $3
      if ($4 > to) to = $4
      contig = $1
    } END { print contig, from, to }' hprc_c4_walks.paf)
  { echo ">$contig:$from"; samtools faidx "$fasta" "$contig:$((from + 1))-$to" | tail -n +2; } >row.fa
  minimap2 -c --eqx -x asm20 --secondary=no GRCh38.fa row.fa >>stretches.paf
done
python3 - <<'PY'
sizes = dict(l.split() for l in open('contigs.tsv'))
with open('hprc_c4_minimap2.paf', 'w') as out:
    for line in open('stretches.paf'):
        f = line.rstrip('\n').split('\t')
        for name, length, start, end in ((0, 1, 2, 3), (5, 6, 7, 8)):
            f[name], offset = f[name].rsplit(':', 1)
            f[length] = sizes[f[name]]
            f[start], f[end] = (str(int(f[i]) + int(offset)) for i in (start, end))
        print(*f, sep='\t', file=out)
PY

for half in walks minimap2; do
  for row in "${ROWS[@]}"; do
    grep -q "^$row#" "hprc_c4_$half.paf" || {
      echo "error: hprc_c4_$half.paf has no record for $row" >&2
      exit 1
    }
  done
  jb make-pif "hprc_c4_$half.paf" --csi --out "hprc_c4_$half.pif.gz"
done
