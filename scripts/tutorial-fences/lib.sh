#!/usr/bin/env bash
# The harness a page's test runs under: `bash lib.sh <page>.sh`, started by
# run-tutorial-fences.ts. It runs every check_* function at once, each in its
# own directory with its output in log, and prints the log of one that fails.
set -euo pipefail

RUN_DIR=$PWD
# for the pages' own curl commands as well as the tests'
echo 'retry = 4' >.curlrc
export CURL_HOME=$RUN_DIR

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

# Lets a page's `docker run --rm -u <user> -w <dir> -v <host>:<dir> <image> ...`
# run where this user has no docker, as the singularity command the pages give
containers() {
  ! docker info >/dev/null 2>&1 || return 0
  command -v apptainer >/dev/null || tools apptainer
  # each of cactus's 100 jobs imports Toil's own tests, which wait 5 seconds for
  # cloud services
  export TOIL_SKIP_ONLINE=true
  mkdir -p bin
  cat >bin/docker <<'SH'
#!/usr/bin/env bash
[ "$1 $2 $3 $5 $7" = 'run --rm -u -w -v' ] || { echo "not the pages' docker run: $*" >&2; exit 1; }
dir=$6 bind=$8 image=$9
shift 9
exec apptainer exec --bind "$bind" --pwd "$dir" "docker://$image" "$@"
SH
  chmod +x bin/docker
  export PATH=$PWD/bin:$PATH
}

# `inverted <fasta> <start> <end>` prints a one-sequence FASTA with that stretch
# reverse-complemented
inverted() {
  head -1 "$1"
  tail -n +2 "$1" | tr -d '\n' | awk -v s="$2" -v e="$3" '{
    print substr($0, 1, s - 1)
    print substr($0, s, e - s + 1) | "rev | tr ACGTacgt TGCAtgca"
    close("rev | tr ACGTacgt TGCAtgca")
    print substr($0, e + 1) }' | tr -d '\n' | fold -w 60
  echo
}

# `gapped <fasta> <start>` prints a one-sequence FASTA with 2 kb from there on
# given way to 100 N, as a gap between two contigs of a scaffold
gapped() {
  head -1 "$1"
  tail -n +2 "$1" | tr -d '\n' | awk -v s="$2" '{
    n = sprintf("%100s", ""); gsub(/ /, "N", n)
    print substr($0, 1, s - 1) n substr($0, s + 2000) }' | fold -w 60
}

# Writes the five strains of the E. coli pages, K12.fa to IAI39.fa, over K12's
# chr:540001-700000, which holds the prophage DLP12, with 20 kb of IAI39 turned
# around. Cactus drops a contig of 250 kb or more with no alignment that long
ecoli_strains() {
  local strain at
  while read -r strain at; do
    { echo '>chr'
      samtools faidx "https://jbrowse.org/demos/ecoli_pangenome/$strain.fa.gz" "chr:$at" | tail -n +2; } >"$strain.fa"
  done <<'STRAINS'
K12 540001-700000
Sakai 633401-777000
CFT073 608801-732000
NCTC86 599501-785000
IAI39 506521-669600
STRAINS
  inverted IAI39.fa 100001 120000 >turned.fa
  mv turned.fa IAI39.fa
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

# `efetch <database> <accession> [seq_start seq_stop]` prints a GenBank record as
# FASTA. NCBI allows three requests a second, and can answer an error with status
# 200, so a reply that is no FASTA, or not as long as the range, is asked for again
efetch() {
  local reply=$RUN_DIR/efetch.$BASHPID try
  for try in 1 2 3 4 fail; do
    [ "$try" != fail ] || { echo "NCBI did not give $2 ${3:-} ${4:-}" >&2; return 1; }
    (
      flock 9
      curl -fsS "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=$1&id=$2&rettype=fasta${3:+&seq_start=$3&seq_stop=$4}" >"$reply" || true
      sleep 0.5
    ) 9>"$RUN_DIR/efetch.lock"
    awk -v want="${3:+$(($4 - $3 + 1))}" 'NR == 1 { fasta = /^>/; next } { n += length($0) }
      END { exit !(fasta && n && (want == "" || n == want)) }' "$reply" && break
    sleep 5
  done
  cat "$reply"
  rm "$reply"
}

# `stretch <accession> <start> <end> <name>` prints it as FASTA under that name
stretch() {
  echo ">$4"
  efetch nuccore "$1" "$2" "$3" | tail -n +2
}

# `at_own_place <name> <accession> <start> <end>` prints a stretch of a GenBank
# sequence with N before it, so its coordinates are the whole sequence's
at_own_place() {
  echo ">$1"
  {
    head -c "$(($3 - 1))" /dev/zero | tr '\0' N
    efetch nuccore "$2" "$3" "$4" | tail -n +2 | tr -d '\n'
  } | fold -w 60
  echo
}

# `haplotypes <walks.gz> <a,b>` passes when a walk file and its index exist and it
# holds those samples' walks and no others
haplotypes() {
  [ -s "$1.idx" ]
  [ "$(zcat "$1" | grep '^#haplotype' | cut -f2 | sed 's/#.*//' | sort | paste -sd,)" = "$2" ]
}

# `routes <events.gz> <samples>`: the file has a line of the walk file for each of
# these samples, and an index
routes() {
  [ -s "$1.idx" ]
  [ "$(zcat "$1" | awk '/^#unit/ { kind = $5 } !/^#/ && kind == "lines" { sub(/#.*/, "", $1); print $1 }' |
    sort -u | paste -sd,)" = "$2" ]
}

# `walk_lengths <gfa.gz>` prints each W line's sample, contig, start and end, and
# the summed length of the segments it steps through
walk_lengths() {
  zcat "$1" | awk -v OFS='\t' '
    $1 == "S" { size[$2] = length($3) }
    $1 == "W" { n = split(substr($7, 2), step, /[<>]/); len = 0
      for (i = 1; i <= n; i++) len += size[step[i]]
      print $2, $4, $5, $6, len }'
}

# `changes <vcf> <region> <sample,sample> <bp>` prints the position of each record
# where a sample's allele is that much longer or shorter than the reference's,
# and each sample's difference, for a callset merge2vcf wrote
changes() {
  bcftools query -r "$2" -s "$3" -f '%POS\t%INFO/ALEN[\t%GT]\n' "$1" |
    awk -v OFS='\t' -v min="$4" '{ split($2, len, ","); row = $1; big = 0
      for (i = 3; i <= NF; i++) {
        d = $i == "." ? "." : len[$i + 1] - len[1]
        if (d >= min || d <= -min) big = 1
        row = row OFS d }
      if (big) print row }'
}

# `same_changes <mine> <published>` prints two samples' changes, and passes when
# three quarters of each file's are in the other: within 1 kb, since a graph of
# more genomes can end an allele elsewhere, and 100 bp of the length
same_changes() {
  local pair
  for pair in "$2 $1" "$1 $2"; do
    # shellcheck disable=SC2086
    awk -v OFS='\t' 'function near(a, b, by) { return a == b || (a != "." && b != "." && a - b <= by && b - a <= by) }
      NR == FNR { at[NR] = $1; a[NR] = $2; b[NR] = $3; n = NR; next }
      { found = 0
        for (i = 1; i <= n; i++) if (near(at[i], $1, 1000) && near(a[i], $2, 100) && near(b[i], $3, 100)) found = 1
        print FILENAME, $0, found ? "in both" : "in one"; rows++; same += found }
      END { print same, "of", rows; exit !(rows >= 8 && same >= rows * 3 / 4) }' $pair
  done
}

# `mostly_same <mine> <published> <percent>` passes when that share of each file's
# different lines is in the other
mostly_same() {
  comm <(sort -u "$1") <(sort -u "$2") | awk -F'\t' -v pct="$3" '
    { if ($1 != "") mine++; else if ($2 != "") published++; else both++ }
    END { print both + 0, "in both,", mine + 0, "in one and", published + 0, "in the other"
      exit !(both && 100 * both >= pct * (both + mine) && 100 * both >= pct * (both + published)) }'
}

# `gene_rows <locus> <assembly> <file>` writes an assembly's stretch of a locus of
# build_species_gene_rows.sh, whose header keeps the stretch's place on the contig
gene_rows() {
  local accession contig length start end strand
  read -r accession contig length start end strand < <(awk -v l="$1" -v n="$2" \
    '$1 == l && $2 == n { print $3, $4, $5, $6, $7, $8 }' "$REPO/scripts/assembly_gene_rows.tsv")
  [ "$strand" = + ]
  { echo ">$contig:$start-$end length=$length"
    efetch nuccore "$accession" "$start" "$end" | tail -n +2; } >"$3"
}

# `rows_from <query offset> <target offset> <paf>` prints each row's place,
# matches, length and CIGAR, with the offsets taken off, so a row on a stretch
# compares with the demo's on the whole sequence
rows_from() {
  awk -F'\t' -v OFS='\t' -v q="$1" -v t="$2" '{
    cigar = ""; for (i = 13; i <= NF; i++) if ($i ~ /^cg:Z:/) cigar = $i
    print $3 - q, $4 - q, $5, $8 - t, $9 - t, $10, $11, cigar }' "$3"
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
