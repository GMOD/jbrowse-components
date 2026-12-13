#!/usr/bin/env bash
# Build the 1000 Genomes QuicK-mer2 copy-number Zarr store used by
# website/docs/tutorials/population_cnv.md.
#
# The sample list is derived from the Kidd lab's own UCSC trackDb rather than
# hand-written, so it stays the full 2504-sample panel with each sample's
# population attached. The BigWigs themselves are the jbrowse.org mirror of the
# lab's per-sample copy-number estimates.
#
# Usage, one store each and neither a superset of the other:
#   bash build_1000g_cnv_zarr.sh                # the tutorial's windows, 1kb bins
#   bash build_1000g_cnv_zarr.sh --whole-genome # every main contig, 10kb bins up
#
# Requires: curl, node, and npm when run outside a checkout
#
# Runs either from a checkout or on its own: downloaded by itself it fetches the
# converter beside its output and installs the converter's two npm packages
# there, so no clone of this repository is needed.
set -euo pipefail

# Parsed up front rather than where it is used: an unrecognized flag is
# otherwise indistinguishable from no flag, and the run reaches that test only
# after the trackDb download and the npm probe.
case "${1:-}" in
  --whole-genome) WHOLE_GENOME=1 ;;
  '') WHOLE_GENOME=0 ;;
  *)
    echo "unknown argument: $1" >&2
    echo "usage: $0 [--whole-genome]" >&2
    exit 1
    ;;
esac

for tool in curl node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

# Only the finest level is held whole in memory, so the two modes differ in
# their pyramid as much as in their extent: over hg38 this panel is ~31 GB of
# matrix at the BigWigs' own 1kb bins, which no machine here has, and a few GB
# at 10kb. Whole-genome therefore starts the pyramid coarse and spends the
# levels it saves on depth instead, ~3x apart as build_signal_zarr.ts asks
# (10x leaves a view just under a level fetching 10x the bins it can draw).
#
# The two are separate stores rather than two builds of one, and the name each
# publishes under carries its base bin for that reason. They answer different
# questions: 10kb bins are 1px at 14Mb and wider, so the whole-genome store is
# an overview and cannot draw the 30-50kb paralogous blocks the tutorial's
# figures are about, which is what the 1kb windowed store is for. Syncing one
# over the other would also strand chunks, since only the windowed store has a
# bin1000 level and the bucket has no versioning.
#
# Only whole-genome rounds. The windowed store is 2.4 MB, so halving it buys
# nothing, and leaving its values alone keeps its bin1000/bin10000 chunks
# byte-identical to what is already published: a republish then only *adds* the
# new summary arrays instead of overwriting position-named chunks in a bucket
# with no versioning. The command in the tutorial aims at the same bytes, but
# the converter's npm packages are installed unpinned, so it is not a promise.
if [ "$WHOLE_GENOME" = 1 ]; then
  REGIONS=()
  LEVELS=10000,30000,100000,300000,1000000
  STORE_NAME=qm2_cn_wg_10kb.zarr
  # 87% of the panel is exactly 2, and the digits past this are counting noise
  # under a heatmap pinned to 0-4. Roughly halves the store.
  DECIMALS=(--decimals 2)
else
  # The windows the figures visit: CCL3L1/CCL4L1 and UGT2B17 for the CNV
  # tutorial, RHD for the SV-multisamples one, and the chr3 nested deletion for
  # the paper's cohort figure. Append new windows last: a region's bin offset
  # follows the ones before it, so appending leaves published chunks unchanged.
  REGIONS=(
    --region chr17:35000000-37500000
    --region chr4:68000000-69000000
    --region chr1:25150000-25450000
    --region chr3:162500000-163200000
  )
  LEVELS=1000,10000
  STORE_NAME=qm2_cn_1kb.zarr
  DECIMALS=()
fi

HERE=$(cd "$(dirname "$0")" && pwd)
RAW=https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts
STORE_URL=https://jbrowse.org/demos/1000g/$STORE_NAME
TRACKDB=https://raw.githubusercontent.com/KiddLab/kmer_1KG/master/kmer-1kg.trackDb.txt
BW_BASE=https://jbrowse.org/genomes/GRCh38/1000g/kidd_lab_cnv

# Downloaded on its own this fetches the converter beside itself; in a checkout
# both are already there.
HELPERS=(build_signal_zarr.ts)
for h in "${HELPERS[@]}"; do
  [ -f "$HERE/$h" ] || { curl -fsSL -o "$HERE/$h.part" "$RAW/$h" && mv "$HERE/$h.part" "$HERE/$h"; }
done

# The converter imports two npm packages and nothing else. A checkout resolves
# them from the workspace; on its own it needs them installed next to it.
(cd "$HERE" && node --input-type=module -e 'await import("@gmod/bbi")') 2>/dev/null || {
  command -v npm >/dev/null 2>&1 || {
    echo "error: 'npm' not found on PATH" >&2
    exit 1
  }
  npm install --silent --no-save --prefix "$HERE" @gmod/bbi generic-filehandle2
}

# The store this repository *reads* is the hosted one at $STORE_URL, not a tree
# in the checkout — 2.4 MB of undeltifiable chunks that every clone pays for.
# So the build always writes beside the caller, in a checkout or not, and
# publishing is the explicit `aws s3 sync` below rather than a `git add`.
OUT=${OUT:-1000g_cnv_build/$STORE_NAME}
SAMPLES=${SAMPLES:-1000g_cnv_build/samples.tsv}

mkdir -p "$(dirname "$SAMPLES")"

# Each sample appears in the trackDb as
# `bigDataUrl kmer-1kg/<POP>/<SAMPLE>.qm2.CN.1k.bed.browserbedColor.bb`; the raw
# values live beside them under the same population directory. Three columns,
# so the population rides along as the subtrack's `group`: it labels the rows,
# groups them in the clustering sidebar, and is what "color by" keys on.
echo "deriving sample list from $TRACKDB"
curl -sfL "$TRACKDB" |
  sed -n 's#^bigDataUrl kmer-1kg/\([A-Z]*\)/\([^.]*\)\..*#\2\t\1\t'"${BW_BASE//\//\\/}"'\/\1\/\2.qm2.CN.1k.bw#p' \
    >"$SAMPLES"
echo "$(wc -l <"$SAMPLES") samples -> $SAMPLES"

node "$HERE/build_signal_zarr.ts" \
  --samples "$SAMPLES" \
  --out "$OUT" \
  "${REGIONS[@]}" \
  --levels "$LEVELS" \
  "${DECIMALS[@]}" \
  --concurrency 32

du -sh "$OUT"

# What test_data/1000g_cnv/config.json points at. A zarr chunk key is named from
# its position, not its content, so a rebuild that changes a chunk overwrites
# it — and the bucket has no versioning. Read the diff before you sync.
#
# Derived from $STORE_NAME rather than written out: this line had the windowed
# store's name hardcoded, so --whole-genome printed a command that would have
# synced a 10kb genome-wide store over the 1kb windowed one, stranding every
# bin1000 chunk under a root that no longer mentions them.
echo
echo "to publish: aws s3 sync $OUT s3://jbrowse.org/demos/1000g/$STORE_NAME"
echo "  (serves as $STORE_URL)"
