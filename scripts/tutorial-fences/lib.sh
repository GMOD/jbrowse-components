#!/usr/bin/env bash
# The harness a page's test runs under: `bash lib.sh <page>.sh`, started by
# run-tutorial-fences.ts. It runs every check_* function at once, each in its
# own directory with its output in log, and prints the log of one that fails.
set -euo pipefail

RUN_DIR=$PWD

# The file holding the page's one fence that contains this text
fence() {
  local hits
  mapfile -t hits < <(grep -lF -- "$1" "$FENCE_DIR"/*.sh "$FENCE_DIR"/*.py 2>/dev/null)
  [ "${#hits[@]}" = 1 ] || { echo "${#hits[@]} fences contain: $1" >&2; return 1; }
  basename "${hits[0]}" >>"$RUN_DIR/used"
  echo "${hits[0]}"
}

# Runs a shell fence, stopping at its first failed command or pipe stage. Under
# a `text output` fence, what it prints must match, runs of spaces aside. A sed
# script after the text fills in a fence's <placeholders>.
run_fence() {
  local file
  file=$(fence "$1")
  sed "${2:-}" "$file" >run.sh
  bash -euo pipefail run.sh | tee printed
  [ ! -f "$file.expected" ] || diff -b "$file.expected" printed
}

skip_fence() {
  fence "$1" >/dev/null
  echo "$1: $2" >>"$RUN_DIR/skipped"
}

# A new virtualenv holding these packages. Not kept between runs, since a package
# that no longer installs is one of the failures these tests are for
venv() {
  python3 -m venv venv
  venv/bin/pip install --quiet "$@"
  export PATH=$PWD/venv/bin:$PATH
}

# A new conda environment holding these packages, for a tool the page has a
# reader install on their own and tutorial-tools-env.ts leaves out
tools() {
  "${MAMBA_EXE:-micromamba}" create --yes --quiet --prefix "$PWD/tools" \
    -c conda-forge -c bioconda "$@"
  export PATH=$PWD/tools/bin:$PATH
}

# npm packages a page has a reader install with -g
npm_tools() {
  npm install --global --silent --prefix "$PWD/tools" "$@"
  export PATH=$PWD/tools/bin:$PATH
}

# `npx serve` never exits, so this puts a stand-in ahead of npx on PATH that
# stops the real one once it has served its front page to served.html. Any other
# npx command runs as it is
stop_npx_serve() {
  mkdir -p bin
  cat >bin/npx <<SH
#!/usr/bin/env bash
[[ " \$* " == *' serve '* ]] || exec "$(command -v npx)" "\$@"
export PORT=$((20000 + RANDOM % 10000))
timeout 60 "$(command -v npx)" --yes "\$@" &
until curl -fsSL "localhost:\$PORT" -o served.html; do
  kill -0 \$! || exit 1
  sleep 1
done
kill \$!
SH
  chmod +x bin/npx
  export PATH=$PWD/bin:$PATH
}

# `ncbi <accession_name> <suffix>` prints a RefSeq assembly's file, unzipped. A
# page's checks share one download, made one at a time: NCBI answers 503 to many
ncbi() {
  local gz=$RUN_DIR/ncbi/$1_$2.gz digits=${1:4:9}
  mkdir -p "$RUN_DIR/ncbi"
  (
    flock 9
    [ -f "$gz" ] || curl -fsS --retry 6 --retry-delay 5 -o "$gz" \
      "https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/${digits:0:3}/${digits:3:3}/${digits:6:3}/$1/$1_$2.gz"
  ) 9>"$RUN_DIR/ncbi/lock"
  zcat "$gz"
}

# `crucifer <thaliana|lyrata> <name> [chrom]` writes name.fa and name.gff3: the
# top of chromosome 1, which the two species share gene for gene, under its
# RefSeq accession or the name given
crucifer() {
  local acc seq end
  case $1 in
    thaliana) acc=GCF_000001735.4_TAIR10.1 seq=NC_003070.9 end=3000000 ;;
    lyrata) acc=GCF_000004255.2_v.1.0 seq=NW_003302555.1 end=3700000 ;;
  esac
  local chrom=${3:-$seq}
  ncbi "$acc" genomic.fna |
    awk -v s=">$seq" '/^>/ { on = $1 == s } on' >"$2.whole.fa"
  { echo ">$chrom"
    samtools faidx "$2.whole.fa" "$seq:1-$end" | tail -n +2; } >"$2.fa"
  # a gene past the end leaves with its transcripts, whose rows follow it
  ncbi "$acc" genomic.gff |
    awk -F'\t' -v OFS='\t' -v s="$seq" -v e="$end" -v c="$chrom" '
      /^##gff-version/ { print; print "##sequence-region " c " 1 " e }
      $1 != s || $3 == "region" { next }
      $9 !~ /Parent=/ { on = $5 <= e }
      on && ($7 == "+" || $7 == "-") { $1 = c; print }' >"$2.gff3"
}

# `padded <fasta> <chrom> <start> <end>` prints the chromosome up to end, with N
# before start: a small genome whose coordinates are the real ones. jbrowse.org's
# human FASTAs name chr1 as 1
padded() {
  echo ">$2"
  {
    head -c "$(($3 - 1))" /dev/zero | tr '\0' N
    samtools faidx "$1" "${2#chr}:$3-$4" | tail -n +2 | tr -d '\n'
  } | fold -w 60
  echo
}

# `peaks <chrom> <start> <end> <bigwig>...` prints each file's highest value in
# the window and its path, highest first. Needs pyBigWig and numpy in the venv.
peaks() {
  python - "$@" <<'PY'
import sys

import pyBigWig

chrom, start, end, *paths = sys.argv[1:]
rows = []
for path in paths:
    bw = pyBigWig.open(path)
    # a writer may size a chromosome by its last covered base, or leave it out
    stop = min(int(end), bw.chroms().get(chrom, 0))
    peak = bw.stats(chrom, int(start), stop, type="max")[0] if stop > int(start) else 0
    rows.append((peak or 0, path))
for peak, path in sorted(rows, reverse=True):
    print(f"{peak:.4f}\t{path}")
PY
}

# `highest <bigwig> <chrom> <start> <end> <bigwig>...` passes when the first file
# has the highest peak of the rest, and that peak is above 0
highest() {
  local want=$1
  shift
  peaks "$@" | tee peaks
  awk -v want="$want" 'NR == 1 { ok = $1 > 0 && $2 == want } END { exit !ok }' peaks
}

# shellcheck source=/dev/null
source "$1"
declare -A pids
for check in $(compgen -A function check_); do
  mkdir -p "$RUN_DIR/$check"
  (
    cd "$RUN_DIR/$check"
    $check
  ) >"$RUN_DIR/$check/log" 2>&1 &
  pids[$check]=$!
done
failed=0
for check in "${!pids[@]}"; do
  if wait "${pids[$check]}"; then
    echo "  ok   $check"
  else
    failed=1
    echo "  FAIL $check"
    tail -30 "$RUN_DIR/$check/log" | sed 's/^/       /'
  fi
done
rm -rf "$RUN_DIR"/check_*/{venv,tools} "$RUN_DIR/ncbi"
exit $failed
