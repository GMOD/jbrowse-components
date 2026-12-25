#!/usr/bin/env bash
#
# Reproducibly build the multi-row ChromHMM chromatin-state track shown in
# website/docs/tutorials/chromhmm.md, then wire up a runnable JBrowse.
#
# It downloads the nine UCSC ENCODE Broad HMM 15-state segmentation BEDs (hg19,
# one per cell type), concatenates them into a single BED9 + `cellType` column,
# bgzips/tabixes it, downloads JBrowse, and writes a config.json with the hg19
# assembly and one FeatureTrack whose LinearMultiRowFeatureDisplay partitions on
# `cellType`, so the one file draws as nine color-coded rows. It also converts
# the merged BED to wgEncodeBroadHmm.multirow.bb, the bigBed published at
# jbrowse.org/demos/chromhmm that the hosted demo config reads.
#
# Everything is pinned (fixed UCSC download dir, fixed cell-type order), so
# re-running reproduces the same track.
#
# Requires: wget, awk, gzip, bgzip/tabix (htslib), bedToBigBed (UCSC), and node
#           (JBrowse CLI, fetched via npx unless `jbrowse` is on PATH).
# Usage:    bash scripts/build_chromhmm_multirow.sh [outdir]
#
set -euo pipefail

OUTDIR="${1:-chromhmm_build}"

for tool in wget awk gzip bgzip tabix bedToBigBed node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUTDIR"
cd "$OUTDIR"
APP=jbrowse2   # relative to $OUTDIR, so the [ -f ] guard resolves after the cd

# ── The nine cell types, once ────────────────────────────────────────────────
# `<UCSC filename token>:<canonical ENCODE label>`, in the order the rows are
# drawn in. This one list decides which files are fetched, the label each row
# gets, and the `domain` written into config.json. It used to live in three
# places that had to agree: a recursive wget over the whole UCSC directory, a
# case statement mapping filename to label, and domain typed out again in the
# heredoc. A tenth file appearing upstream would have been pulled in by the
# crawl with no label to give it.
UCSC=https://genome-browser.s3.amazonaws.com/goldenPath/hg19/encodeDCC/wgEncodeBroadHmm
CELL_TYPES=(
  Gm12878:GM12878
  H1hesc:H1-hESC
  K562:K562
  Hepg2:HepG2
  Huvec:HUVEC
  Hmec:HMEC
  Hsmm:HSMM
  Nhek:NHEK
  Nhlf:NHLF
)

bed_file() { echo "wgEncodeBroadHmm${1%%:*}HMM.bed.gz"; }

for entry in "${CELL_TYPES[@]}"; do
  f=$(bed_file "$entry")
  [ -f "$f" ] || { wget -q -O "$f.part" "$UCSC/$f"; mv "$f.part" "$f"; }
done

# ── Set up JBrowse (uses an installed `jbrowse`, else the CLI via npx) ───────
# Defined before the conversion below, which uses `jb sort-bed`.
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

# ── Concatenate into one BED9 + a trailing `cellType` column ─────────────────
# The `#`-prefixed defline names the columns, so the adapter reads them from the
# file and the track config needs no `columnNames`. `sort-bed` is what keeps it
# on top: it moves every `#` line there and sorts the rest under LC_ALL=C, which
# is the order tabix wants and the one a hand-rolled `sort` gets wrong in any
# other locale.
{
  printf '#chrom\tchromStart\tchromEnd\tname\tscore\tstrand\tthickStart\tthickEnd\titemRgb\tcellType\n'
  for entry in "${CELL_TYPES[@]}"; do
    gzip -dcf "$(bed_file "$entry")" \
      | awk -v c="${entry##*:}" 'BEGIN{OFS="\t"} !/^track/ {print $0, c}'
  done
} > wgEncodeBroadHmm.multirow.bed
jb sort-bed wgEncodeBroadHmm.multirow.bed > wgEncodeBroadHmm.multirow.sorted.bed
bgzip < wgEncodeBroadHmm.multirow.sorted.bed > wgEncodeBroadHmm.multirow.bed.gz
tabix -f -C -p bed wgEncodeBroadHmm.multirow.bed.gz

# ── The same records as a bigBed, the published copy ─────────────────────────
# bed8+2: the first eight columns are BED's own; itemRgb and cellType are extra
# strings, which the autoSql names. -tab because a row label may hold a space.
cat > chromHmmMulti.as <<'AS'
table chromHmmMulti
"Broad ChromHMM 15-state segmentation across 9 ENCODE cell types (multi-row demo)"
(
string  chrom;       "Reference chromosome or scaffold"
uint    chromStart;  "Start position in chromosome"
uint    chromEnd;    "End position in chromosome"
string  name;        "Chromatin state mnemonic"
uint    score;       "Score from 0-1000"
char[1] strand;      "+ or - or . for unknown"
uint    thickStart;  "Start of thick region"
uint    thickEnd;    "End of thick region"
string  itemRgb;     "RGB color triple r,g,b (string, for jexl rgb() coloring)"
string  cellType;    "ENCODE cell type — the multi-row partition / row"
)
AS
[ -f hg19.chrom.sizes ] || {
  wget -q -O hg19.chrom.sizes.part "https://genome-browser.s3.amazonaws.com/goldenPath/hg19/bigZips/hg19.chrom.sizes";
    mv hg19.chrom.sizes.part hg19.chrom.sizes
}
bedToBigBed -type=bed8+2 -as=chromHmmMulti.as -tab \
  wgEncodeBroadHmm.multirow.sorted.bed hg19.chrom.sizes wgEncodeBroadHmm.multirow.bb

[ -f "$APP/index.html" ] || jb create "$APP" --branch main
cp wgEncodeBroadHmm.multirow.bed.gz wgEncodeBroadHmm.multirow.bed.gz.csi "$APP"/

# ── config.json: hg19 + the multi-row ChromHMM track ─────────────────────────
# The assembly is sourced entirely from UCSC's Amazon bucket, the same host the
# ENCODE segmentation BEDs came from, so the whole demo reads from one place.
# Column names come from the BED's own defline, so the track says which of them
# partitions the rows, and itemRgb paints each feature its state color. The
# identity scale names those colors in the key: the file says only the color,
# so the key's names are written here, states sharing a color under one. The
# CLI can't set `rows`, so the track is written straight into config.json.
#
# `rows.sort` is substituted from CELL_TYPES rather than typed out a second time.
# The placeholder is a real JSON string so the heredoc still parses on its own,
# which is what scripts/check-build-scripts.py validates it as.
ROW_ORDER=$(printf '"%s", ' "${CELL_TYPES[@]#*:}")
sed "s|\"@ROW_ORDER@\"|${ROW_ORDER%, }|" > "$APP"/config.json <<'JSON'
{
  "assemblies": [
    {
      "name": "hg19",
      "aliases": ["GRCh37"],
      "sequence": {
        "type": "ReferenceSequenceTrack",
        "trackId": "hg19-ReferenceSequenceTrack",
        "adapter": {
          "type": "TwoBitAdapter",
          "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg19/bigZips/hg19.2bit"
        }
      },
      "refNameAliases": {
        "adapter": {
          "type": "RefNameAliasAdapter",
          "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg19/bigZips/hg19.chromAlias.txt"
        }
      }
    }
  ],
  "tracks": [
    {
      "type": "FeatureTrack",
      "trackId": "broad_chromhmm_multirow_hg19",
      "name": "ChromHMM chromatin state (Broad ENCODE, 9 cell types)",
      "assemblyNames": ["hg19"],
      "category": ["ENCODE", "Chromatin state"],
      "adapter": {
        "type": "BedTabixAdapter",
        "uri": "wgEncodeBroadHmm.multirow.bed.gz",
        "csi": true
      },
      "displays": [
        {
          "type": "LinearMultiRowFeatureDisplay",
          "rows": { "field": "cellType", "sort": ["@ROW_ORDER@"] },
          "encoding": {
            "color": {
              "scale": {
                "type": "identity",
                "domain": [
                  "rgb(255,0,0)",
                  "rgb(255,105,105)",
                  "rgb(207,11,198)",
                  "rgb(250,202,0)",
                  "rgb(255,252,4)",
                  "rgb(10,190,254)",
                  "rgb(0,176,80)",
                  "rgb(153,255,102)",
                  "rgb(127,127,127)",
                  "rgb(245,245,245)"
                ],
                "names": [
                  "1 Active promoter",
                  "2 Weak promoter",
                  "3 Poised promoter",
                  "4-5 Strong enhancer",
                  "6-7 Weak enhancer",
                  "8 Insulator",
                  "9-10 Transcription",
                  "11 Weak transcription",
                  "12 Polycomb repressed",
                  "13-15 Heterochromatin / repetitive"
                ]
              },
              "legend": { "title": "Chromatin state" }
            }
          },
          "height": 200
        }
      ]
    }
  ],
  "defaultSession": {
    "name": "ChromHMM chromatin states (Broad ENCODE)",
    "views": [
      {
        "id": "chromhmm_lgv",
        "type": "LinearGenomeView",
        "assembly": "hg19",
        "loc": "chr7:27,050,000-27,300,000",
        "tracks": ["broad_chromhmm_multirow_hg19"]
      }
    ]
  }
}
JSON

echo
echo "Built $APP/config.json with the hg19 assembly and the multi-row ChromHMM"
echo "track (nine cell types, one color-coded row each). It opens on the HOXA"
echo "cluster (chr7:27,050,000-27,300,000), where each cell type opens the part"
echo "of the cluster its own lineage uses and leaves the rest repressed."
echo "The same records are in $(pwd)/wgEncodeBroadHmm.multirow.bb, the bigBed"
echo "jbrowse.org/demos/chromhmm publishes."
echo "Serve it and open in a browser, e.g.:"
echo "  npx --yes serve $(pwd)/$APP"
echo "or open $(pwd)/$APP/config.json in JBrowse Desktop via File -> Session ->"
echo "Open config.json or .jbrowse file... (the same session, no re-adding tracks)."
