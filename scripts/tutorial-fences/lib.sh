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
rm -rf "$RUN_DIR"/check_*/{venv,tools}
exit $failed
