#!/usr/bin/env bash
#
# The GW5/GSE5 promoter haplotypes of Duan et al. 2017 (Mol Plant 10:685, doi
# 10.1016/j.molp.2017.03.009, Fig. 1C and 6A-B), and a fourth this build
# finds, called in every accession of the 3K Rice Genomes from range requests
# on their public BAMs (s3://3kricegenome/Nipponbare/<id>.realigned.bam, reads
# aligned to IRGSP-1.0):
#
#   - GSE5: no deletion
#   - DEL1+IN1: DEL1 (950 bp in Duan et al.; 949 bp measured here), and IN1
#     (367 bp) inserted before GSE5; typical of indica
#   - DEL2: the 1,212 bp deletion of Shomura et al. 2008 (1,211 bp measured
#     here), which Nipponbare carries; typical of japonica
#   - DEL13k: 13,358 bp against 9311 (12,166 bp of IRGSP-1.0,
#     chr05:5,352,308-5,364,473, which already lacks DEL2), from 7.8 kb
#     before DEL1 to 298 bp before IN1, with IN1 in 72 of its 73 carriers;
#     57 of them are GJ-trp (run of 2026-12-12). Neither Duan et al. nor Yang
#     et al. 2024 (Rice 17:49, doi 10.1186/s12284-024-00728-6, whose Fig. 5A
#     lists three promoter PAVs of ~1,212, ~950 and ~370 bp) name it, and none
#     of the 47 assemblies in the rice pangenome callset
#     (website/docs/tutorials/pangenome_rice.md) carries it: every one has
#     sequence through the DEL1/DEL2 bubble at chr5:5,379,833
#
# DEL1 with no IN1 and GSE5 with IN1 are pairings not among Duan's three; IN1
# looks like a transposon (near-terminal 14 bp inverted repeats), so either
# could be recombinant or an independent insertion.
#
# The alleles come from two assemblies of the rice pangenome page's panel,
# 9311 (GCA_052000235.1, no deletion) and NJ11 (GCA_055776325.1, DEL1 and
# IN1); aligning them to each other and to AGIS-1.0 finds DEL1, DEL2 (the two
# overlap) and IN1. DEL13k's ends come from the 3K reads themselves: the
# accessions with no reads over 4 kb or more of the slice, and the reads
# clipped at the edges of that gap. Five contigs are 9311's window with at most
# one of those edits, so a read scoring better on one than another is evidence
# about that edit alone. Each accession's reads over a 22 kb slice are aligned
# to all five, and the calls weigh the reads that single out alleles against
# the counts each genotype predicts from the accession's depth (the calls
# stage). A separate check reads the junctions in the 3K's own BWA alignments
# (reads spanning or clipped at each deletion edge and at IN1, and pairs
# bridging DEL13k), reports how often the two agree, and decides the
# accessions the calls leave open where its junctions do.
#
# The run of 2026-12-12: 3,024 accessions, 3,017 sliced (7 BAMs have no
# index), 2,918 with a haplotype (1,463 GSE5, 867 DEL1+IN1, 411 DEL2, 73
# DEL13k, 67 GSE5+IN1, 37 DEL1 without IN1), 37 mixed, 62 no call. The
# junctions decide 2,687 of the read calls' homozygous deletion genotypes and
# 2,603 of their IN1 genotypes, and differ from none; they decide 23 of the 85
# deletion no-calls and 66 of the 184 IN1 no-calls.
#
# Outputs, on AGIS-1.0, placed from its own sequence:
#   rice_gse5.vcf.gz           three records: the DEL1/DEL2 deletions, REF =
#                              DEL2 (AGIS-1.0's own), ALT 1 = none (GSE5),
#                              ALT 2 = DEL1, ALT 3 = * (inside DEL13k); DEL13k;
#                              and IN1. A genotype per accession, ./. where
#                              neither the reads nor the junctions decide
#   rice_gse5.3k.vcf.gz        the 3K SNPs at qSW5 (scripts/build_rice_gwas.sh),
#                              samples by subpopulation and haplotype
#   rice_gse5.3k_samples.tsv   the 3K sample sheet plus each accession's
#                              haplotype ("GW5/GSE5 haplotype"), in that order
#   rice_gse5.calls.tsv        each accession's read counts, depth, calls and
#                              junction calls
#   rice_gse5.freq.tsv         haplotype counts and shares per K=9
#                              subpopulation and per varietal group
#   rice_gse5_shares.svg/.png  those shares as stacked bars beside Duan et
#                              al.'s indica and japonica
#                              (scripts/plot_rice_gse5_shares.py)
#   rice_gse5.ld.gz            r^2 over the 3K indica SNPs at GSE5 with the
#                              calls as variants (the LD stage)
#                              (the 44K SNPs alone were declined for it:
#                              one per ~10 kb is too sparse)
#
# Requires: the output folder of scripts/build_rice_gwas.sh (its ref/AGIS.fa,
#           irgsp_to_agis.chain, rice_gwas.3k.vcf.gz, rice_gwas.3k_samples.tsv
#           and rice_gwas.seedwidth.bed.gz), and the tools of
#           scripts/rice_gwas.environment.yml
# Usage:    JOBS=8 micromamba run -n rice-gwas \
#             bash scripts/build_rice_gse5_haplotypes.sh <build_rice_gwas outdir>
#           SAMPLES="CX140 B059" ... fetches and scores just those accessions,
#           then stops (a check)
#
# A stage reruns when its output is missing or older than its inputs: the
# per-accession stages when their code changes (gse5/code/), the stages from
# the calls on when this script does. A slice once fetched is kept. A failed
# fetch stops the build, except for the accessions whose BAM has no index on
# S3 (NO_INDEX below), which are skipped and counted apart from "no call".

set -euo pipefail

for tool in samtools minimap2 bcftools bgzip tabix plink curl python3 xargs; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
python3 -c 'import matplotlib' 2>/dev/null || {
  echo "error: python3 needs matplotlib, for the share chart" >&2
  exit 1
}

SCRIPT=$(readlink -f "$0")
HERE=$(dirname "$SCRIPT")
HELPERS=(plot_rice_gse5_shares.py)
for h in "${HELPERS[@]}"; do
  [ -f "$HERE/$h" ] || { curl -fsSL -o "$HERE/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$HERE/$h.part" "$HERE/$h"; }
done
OUT="${1:?usage: $0 <build_rice_gwas outdir>}"
cd "$OUT"
for f in ref/AGIS.fa irgsp_to_agis.chain rice_gwas.3k.vcf.gz rice_gwas.3k_samples.tsv rice_gwas.seedwidth.bed.gz; do
  [ -s "$f" ] || {
    echo "error: $OUT/$f missing; run scripts/build_rice_gwas.sh $OUT first" >&2
    exit 1
  }
done
mkdir -p gse5/alleles gse5/code gse5/counts gse5/depth gse5/slices gse5/tmp logs
export LC_ALL=C
JOBS="${JOBS:-8}"

# whether $1 is missing or older than any of the rest
stale() {
  local out=$1 dep
  shift
  [ -s "$out" ] || return 0
  for dep in "$@"; do
    [ "$dep" -nt "$out" ] && return 0
  done
  return 1
}
# stdin to gse5/code/$1, rewritten only when it changes, so its mtime dates
# the stage's last change
code() {
  local f=gse5/code/$1 t
  t=$(mktemp -p gse5/tmp)
  cat >"$t"
  if cmp -s "$t" "$f"; then rm "$t"; else mv "$t" "$f"; fi
}
export -f stale

# The 22 kb of IRGSP-1.0 each accession's BAM is sliced to: DEL13k, DEL1,
# DEL2, IN1 and GSE5 with flanks
SLICE_IRGSP=chr05:5350001-5372000
BAMS=https://3kricegenome.s3.amazonaws.com/Nipponbare
BIG=DEL13k
# BAMs on S3 with no index (.bai 404, 2026-12-12); the fetch stage checks
# again each run
NO_INDEX="IRIS_313-11643 IRIS_313-11657 IRIS_313-11669 IRIS_313-11671 IRIS_313-11723 IRIS_313-11801 IRIS_313-11812"

# AGIS-1.0 runs a fixed distance ahead of IRGSP-1.0 over the slice, one
# gapless block of the chain; the allele window is the slice on AGIS-1.0
read -r SHIFT WIN_AGIS < <(python3 -I - irgsp_to_agis.chain "$SLICE_IRGSP" <<'PY'
import sys
chain, region = sys.argv[1:]
chrom, span = region.split(":")
lo, hi = (int(x) for x in span.split("-"))
# the BAMs name it chr05, the chain chr5
number = chrom.removeprefix("chr").lstrip("0")
for line in open(chain):
    f = line.split()
    if line.startswith("chain"):
        on, t, q, qname = f[2].removeprefix("chr").lstrip("0") == number, int(f[5]), int(f[10]), f[7]
        continue
    if not on or not f:
        continue
    n = int(f[0])
    if t < lo and hi <= t + n:
        shift = q - t
        print(shift, f"{qname}:{lo + shift}-{hi + shift}")
        sys.exit()
    if len(f) == 3:
        t, q = t + n + int(f[1]), q + n + int(f[2])
sys.exit(f"{region}: no gapless block of {chain} holds it")
PY
)
WIN_START=${WIN_AGIS#*:}
WIN_START=${WIN_START%-*}
echo "== AGIS-1.0 is IRGSP-1.0 + $SHIFT bp over $SLICE_IRGSP; the allele window is $WIN_AGIS"

if [ -n "${SAMPLES:-}" ]; then printf '%s\n' $SAMPLES; else tail -n +2 rice_gwas.3k_samples.tsv | cut -f1; fi >gse5/tmp/accessions.txt

echo "== each 3K accession's reads over the slice"
export BAMS SLICE_IRGSP
fetch_one() {
  local s=$1 slice=gse5/slices/$1.bam d
  [ -s "$slice.bai" ] && return 0
  d=$(mktemp -d -p gse5/tmp)
  # htslib saves a remote BAM's index in the working folder
  if (cd "$d" && for try in 1 2 3; do
    samtools view -b -F 0xF00 -o slice.bam "$BAMS/$s.realigned.bam" "$SLICE_IRGSP" 2>err && exit 0
    sleep $((try * 20))
  done && exit 1); then
    samtools index "$d/slice.bam"
    mv "$d/slice.bam" "$slice"
    mv "$d/slice.bam.bai" "$slice.bai"
  else
    echo "$s	$(tail -1 "$d/err")" >>gse5/tmp/fetch_failed.tsv
  fi
  rm -rf "$d"
}
export -f fetch_one
rm -f gse5/tmp/fetch_failed.tsv
skipped=()
for s in $NO_INDEX; do
  if grep -qx "$s" gse5/tmp/accessions.txt && ! [ -s "gse5/slices/$s.bam.bai" ] &&
    ! curl -sfI -o /dev/null "$BAMS/$s.realigned.bam.bai"; then
    skipped+=("$s")
  fi
done
printf '%s\n' "${skipped[@]}" >gse5/no_index.txt
grep -vxF -f gse5/no_index.txt gse5/tmp/accessions.txt | xargs -P "$JOBS" -I{} bash -c 'fetch_one "$1"' _ {}
if [ -s gse5/tmp/fetch_failed.tsv ]; then
  echo "error: these slices failed to fetch (rerun to retry):" >&2
  cat gse5/tmp/fetch_failed.tsv >&2
  exit 1
fi
echo "  $(find gse5/slices -name '*.bam' | wc -l) slices; ${#skipped[@]} accessions skipped, their BAM having no index: ${skipped[*]}"

echo "== each slice's depth, 500 bp at a time"
python3 -I -c '
import sys
chrom, span = sys.argv[1].split(":")
lo, hi = (int(x) for x in span.split("-"))
for s in range(lo - 1, hi, 500):
    print(f"{chrom}\t{s}\t{min(s + 500, hi)}")
' "$SLICE_IRGSP" | code bins.bed
depth_one() {
  # bash -c does not inherit it, and a killed tool's partial output would be kept
  set -euo pipefail
  local s=$1 out=gse5/depth/$1.tsv
  stale "$out" "gse5/slices/$s.bam" gse5/code/bins.bed || return 0
  samtools bedcov gse5/code/bins.bed "gse5/slices/$s.bam" |
    awk -v s="$s" '{ printf "%s%s", NR == 1 ? s "\t" : "\t", sprintf("%.2f", $4 / ($3 - $2)) } END { print "" }' >"$out.part"
  mv "$out.part" "$out"
}
export -f depth_one
grep -vxF -f gse5/no_index.txt gse5/tmp/accessions.txt | xargs -P "$JOBS" -I{} bash -c 'depth_one "$1"' _ {}

echo "== DEL13k's ends, from the accessions with no reads over 4 kb of the slice"
# Each accession's depth bins under a fifth of its upper quartile bin count
# as empty; the commonest run of 8 or more (4 kb) is the gap. The reads those
# accessions have clipped beside it place each end to the base: the commonest
# end of a read clipped on its right before the gap, and, of the starts of
# reads clipped on their left after it, the one whose clipped bases most
# often match the sequence before that end (IN1's junction, a few hundred bp
# on, clips as many reads). Bases the two ends share (microhomology) go to
# the left, so the deletion is left-aligned. Pairs bridging the gap are
# counted as a check.
code bigdel.py <<'PY'
import glob, re, statistics, subprocess, sys
from collections import Counter
depth_dir, slices, agis_fa, shift, region, out = sys.argv[1:]
shift = int(shift)
chrom, span = region.split(":")
s0 = int(span.split("-")[0])
BIN = 500
runs = {}
for path in glob.glob(f"{depth_dir}/*.tsv"):
    f = open(path).read().split()
    d = [float(x) for x in f[1:]]
    med = statistics.quantiles(d[1:-1], n=4)[2]
    if med < 3:
        continue
    best, i = (0, 0), 0
    while i < len(d):
        j = i
        while j < len(d) and d[j] < 0.2 * med:
            j += 1
        if j - i > best[1] - best[0]:
            best = (i, j)
        i = j + 1 if j == i else j
    if best[1] - best[0] >= 8:
        runs[f[0]] = best
(lo, hi), _ = Counter(runs.values()).most_common(1)[0]
carriers = sorted(k for k, (a, b) in runs.items() if abs(a - lo) <= 1 and abs(b - hi) <= 1)
left = (s0 + lo * BIN - 1500, s0 + lo * BIN + 500)
right = (s0 + hi * BIN - 500, s0 + hi * BIN + 1500)
ends, pairs, tails, heads = Counter(), 0, [], []
for name in carriers:
    sam = subprocess.run(["samtools", "view", "-F", "0x904", f"{slices}/{name}.bam",
                          f"{chrom}:{left[0]}-{right[1]}"], capture_output=True, text=True, check=True).stdout
    for line in sam.splitlines():
        f = line.split("\t")
        if f[5] == "*":
            continue
        pos = int(f[3])
        ops = [(int(n), o) for n, o in re.findall(r"(\d+)([MIDNSHP=X])", f[5])]
        end = pos - 1 + sum(n for n, o in ops if o in "MDN=X")
        if ops[-1][1] == "S" and ops[-1][0] >= 10 and left[0] <= end <= left[1]:
            ends[end] += 1
            tails.append((end, f[9][-ops[-1][0]:]))
        if ops[0][1] == "S" and ops[0][0] >= 12 and right[0] <= pos <= right[1]:
            heads.append((pos, f[9][:ops[0][0]][-12:]))
        if f[6] == "=" and left[0] <= pos <= left[1] and right[0] <= int(f[7]) <= right[1]:
            pairs += 1

def ref(a, b):
    out = subprocess.run(["samtools", "faidx", agis_fa, f"chr5:{a + shift}-{b + shift}"],
                         capture_output=True, text=True, check=True).stdout
    return "".join(out.split("\n")[1:]).upper()

(e, n_e), = ends.most_common(1)
before = ref(e - 60, e + 10)
starts = Counter(p for p, h in heads if h in before)
(s, n_s), = starts.most_common(1)
# the reads clipped at the left end go on with the sequence mh bases past the
# right end's start, mh being the bases the two ends share
after = ref(s, s + 60)
tails = [t[:10] for p, t in tails if p == e and len(t) >= 10]
support = [sum(after[k:].startswith(t) for t in tails) for k in range(21)]
mh = max(range(21), key=support.__getitem__)
assert mh == 0 or ref(e - mh + 1, e) == ref(s, s + mh - 1)
first, last = e - mh + 1, s - 1
agree = support[mh], len(tails)
with open(out, "w") as fh:
    fh.write("first\tlast\tlength\tmicrohomology\taccessions\tclipped_left\tclipped_right\tbridging_pairs\n")
    fh.write(f"{first}\t{last}\t{last - first + 1}\t{mh}\t{len(carriers)}\t{n_e}\t{n_s}\t{pairs}\n")
print(f"  {len(runs)} accessions lack reads over 4 kb or more of the slice, {len(carriers)} over the same stretch, "
      f"bins {lo}-{hi - 1}")
print(f"  deleted on IRGSP-1.0: {chrom}:{first}-{last} ({last - first + 1} bp, microhomology {mh} bp); "
      f"{n_e} reads clipped at its left end, {n_s} at its right, {pairs} pairs bridging it")
print(f"  {agree[0]} of {agree[1]} reads clipped at the left end continue into the sequence after the right end")
PY
if stale gse5/bigdel.tsv gse5/code/bigdel.py gse5/depth; then
  python3 -I gse5/code/bigdel.py gse5/depth gse5/slices ref/AGIS.fa "$SHIFT" "$SLICE_IRGSP" gse5/bigdel.tsv
fi
column -t -s $'\t' gse5/bigdel.tsv

echo "== the alleles, from 9311, NJ11, AGIS-1.0 and DEL13k's ends"
echo "$WIN_AGIS" | code window.txt
if stale gse5/alleles/AGIS.win.fa gse5/code/window.txt; then
  samtools faidx ref/AGIS.fa
  samtools faidx ref/AGIS.fa "$WIN_AGIS" | sed 's/^>.*/>AGIS/' >gse5/alleles/AGIS.win.fa
  # each assembly's chr5, from its sequence report
  for pair in CM124718.1:9311 CM147579.1:NJ11; do
    acc=${pair%%:*}
    name=${pair##*:}
    f=gse5/alleles/$name.chr5.fa
    curl -fsS -o "$f" "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=$acc&rettype=fasta&retmode=text"
    samtools faidx "$f"
    span=$(minimap2 -cx asm5 "$f" gse5/alleles/AGIS.win.fa 2>/dev/null |
      awk '{ if (s == "" || $8 < s) s = $8; if ($9 > e) e = $9 } END { print s + 1 "-" e }')
    samtools faidx "$f" "$acc:$span" | sed "s/^>.*/>$name/" >"gse5/alleles/$name.win.fa"
    rm "$f" "$f.fai"
  done
fi
code alleles.py <<'PY'
import csv, filecmp, os, re, subprocess, sys
d, bigdel, shift, win_start, big = sys.argv[1:]
shift, win_start = int(shift), int(win_start)

def seq(name):
    return "".join(l.strip() for l in open(f"{d}/{name}.win.fa") if not l.startswith(">"))

def align(target, query):
    """Each gapless block and indel of query on target: (op, target pos, length, bases, query pos)"""
    paf = subprocess.run(["minimap2", "-cx", "asm5", "--cs", "-r2k,20k", "-z", "10000",
                          f"{d}/{target}.win.fa", f"{d}/{query}.win.fa"],
                         capture_output=True, text=True, check=True).stdout.splitlines()
    assert len(paf) == 1, f"{query} on {target}: expected one alignment, got {len(paf)}"
    f = paf[0].split("\t")
    cs = next(x for x in f if x.startswith("cs:Z:"))[5:]
    t, q, out = int(f[7]), int(f[2]), []
    for op, s in re.findall(r"([:*+\-~])([^:*+\-~]+)", cs):
        n = int(s) if op == ":" else 1 if op == "*" else len(s)
        out.append((op, t, n, s.upper(), q))
        t += 0 if op == "+" else n
        q += 0 if op == "-" else n
    return out

def big_edits(ops, op):
    return [x for x in ops if x[0] == op and x[2] >= 300]

def query_pos(ops, t):
    return next(q + (t - t0) for op, t0, n, _, q in ops if op in ":*" and t0 <= t < t0 + n)

def target_pos(ops, q):
    return next(t0 + (q - q0) for op, t0, n, _, q0 in ops if op in ":*" and q0 <= q < q0 + n)

g = seq("9311")
nj = align("9311", "NJ11")
ag = align("9311", "AGIS")
(_, d1, d1n, _, _), = big_edits(nj, "-")
(_, in1, in1n, in1seq, _), = big_edits(nj, "+")
d2s = [x for x in big_edits(ag, "-") if d1 < x[1] < d1 + d1n]
(_, d2, d2n, _, d2q), = d2s
assert d1 < d2 < d1 + d1n < d2 + d2n < in1, "expected DEL1, then DEL2 overlapping it, then IN1"
# DEL13k's ends on IRGSP-1.0, to AGIS-1.0's window, to 9311's
b = next(csv.DictReader(open(bigdel), delimiter="\t"))
bq0, bq1 = int(b["first"]) + shift - win_start, int(b["last"]) + shift - win_start
b0, b1 = target_pos(ag, bq0), target_pos(ag, bq1)
assert b0 < d1 and d2 + d2n <= b1 < in1, f"expected {big} to hold DEL1 and DEL2 and end before IN1"
# five contigs, each 9311's window with at most one edit
alleles = {
    "GSE5": g,
    "DEL1": g[:d1] + g[d1 + d1n:],
    "DEL2": g[:d2] + g[d2 + d2n:],
    big: g[:b0] + g[b1 + 1:],
    "IN1": g[:in1] + in1seq + g[in1:],
}
os.makedirs(f"{d}/new", exist_ok=True)
for k, v in alleles.items():
    with open(f"{d}/new/{k}.fa", "w") as fh:
        fh.write(f">{k}\n" + "\n".join(v[i:i + 80] for i in range(0, len(v), 80)) + "\n")
# the VCF records on AGIS-1.0's window, as 0-based offsets of the first base
# each changes. AGIS-1.0 keeps the stretch only DEL1 removes and none of
# DEL2, so the deletion record's REF is that stretch, read from AGIS-1.0
# itself; GSE5 adds what DEL2 removes after it, and DEL1 keeps only the
# stretch DEL2 alone removes. IN1 is an insertion after the base 9311 has
# before it.
only_d1 = d2 - d1
both = g[d2:d1 + d1n]
only_d2 = g[d1 + d1n:d2 + d2n]
with open(f"{d}/new/record.tsv", "w") as fh:
    fh.write("del_offset\tonly_del1_bp\tboth_seq\tonly_del2_seq\tin1_offset\tin1_seq\tbig_offset\tbig_bp\n")
    fh.write(f"{d2q - only_d1}\t{only_d1}\t{both}\t{only_d2}\t{query_pos(ag, in1 - 1) + 1}\t{in1seq}\t{bq0}\t{bq1 - bq0 + 1}\n")
for k in list(alleles) + ["record.tsv"]:
    name = k if k == "record.tsv" else f"{k}.fa"
    old = f"{d}/{name}"
    if os.path.exists(old) and filecmp.cmp(old, f"{d}/new/{name}", shallow=False):
        os.remove(f"{d}/new/{name}")
    else:
        os.replace(f"{d}/new/{name}", old)
os.rmdir(f"{d}/new")
print(f"  DEL1 {d1n} bp, DEL2 {d2n} bp, overlapping by {len(both)} bp; IN1 {in1n} bp, "
      f"{in1 - (d2 + d2n)} bp past DEL2's end on 9311")
print(f"  {big} {b1 - b0 + 1} bp on 9311 ({bq1 - bq0 + 1} on AGIS-1.0, which already lacks DEL2), "
      f"ending {in1 - b1 - 1} bp before IN1")
PY
if stale gse5/alleles/record.tsv gse5/code/alleles.py gse5/alleles/AGIS.win.fa gse5/bigdel.tsv; then
  python3 -I gse5/code/alleles.py gse5/alleles gse5/bigdel.tsv "$SHIFT" "$WIN_START" "$BIG"
  touch gse5/alleles/record.tsv
fi
for f in gse5/alleles/*.win.fa; do
  echo "  $(basename "$f" .win.fa): $(grep -v '>' "$f" | tr -d '\n' | wc -c) bp"
done

echo "== each accession's reads scored against the alleles"
code score_reads.py <<'PY'
"""Count one accession's reads by the alleles they score best on.

Each read is aligned to the five contigs on its own, never as a pair (a
pair's placement can pull a read off its best place). The deletion alleles
(GSE5, DEL1, DEL2, DEL13k) differ only at the deletions and GSE5 and IN1 only
at IN1, so a read scoring higher on some than on others is evidence about
that site alone. At the deletions a contig within MARGIN of the read's best is
consistent with it; a read consistent with one or two of the four counts for
those. The depth over the stretch only DEL1 removes is reported beside them.
"""
import subprocess, sys
from collections import Counter
from itertools import combinations

MARGIN = 8
name, bam, c_region, allele_dir, big = sys.argv[1:]
dels = ["GSE5", "DEL1", "DEL2", big]
names = dels + ["IN1"]
sigs = ["+".join(c) for k in (1, 2) for c in combinations(dels, k)]
fq = subprocess.run(["samtools", "fastq", bam], capture_output=True, check=True).stdout
score = {}
for i, a in enumerate(names):
    sam = subprocess.run(["minimap2", "-ax", "sr", "--frag=no", "--secondary=no", "-t1", f"{allele_dir}/{a}.fa", "-"],
                         input=fq, capture_output=True, check=True).stdout.decode()
    for line in sam.splitlines():
        if line.startswith("@"):
            continue
        f = line.split("\t")
        if int(f[1]) & 0x904:
            continue
        s = score.setdefault((f[0], int(f[1]) & 0xC0), [0] * len(names))
        s[i] = next(int(t[5:]) for t in f[11:] if t.startswith("AS:i:"))
n = Counter()
for s in score.values():
    best = max(s[:4])
    sig = "+".join(a for a, v in zip(dels, s[:4]) if v >= best - MARGIN)
    if best >= 30 and sig in sigs:
        n[sig] += 1
    if s[4] > s[0] + MARGIN:
        n["IN1"] += 1
    elif s[0] > s[4] + MARGIN:
        n["noIN1"] += 1
depth = subprocess.run(["samtools", "depth", "-a", "-r", c_region, bam], capture_output=True, text=True, check=True).stdout.split("\n")
depth = [int(l.split("\t")[2]) for l in depth if l]
cols = ["c_depth"] + [f"n_{s}" for s in sigs] + ["n_IN1", "n_noIN1"]
print("name\t" + "\t".join(cols))
print("\t".join([name, f"{sum(depth) / len(depth):.2f}"] + [str(n[s]) for s in sigs] + [str(n["IN1"]), str(n["noIN1"])]))
PY
# the stretch only DEL1 removes, on IRGSP-1.0
read -r off only_d1 _ < <(tail -n +2 gse5/alleles/record.tsv)
c_start=$((WIN_START + off - SHIFT))
export C_REGION="chr05:$c_start-$((c_start + only_d1 - 1))" BIG
score_one() {
  set -euo pipefail
  local s=$1 out=gse5/counts/$1.tsv
  stale "$out" "gse5/slices/$s.bam" gse5/code/score_reads.py gse5/alleles/record.tsv || return 0
  python3 -I gse5/code/score_reads.py "$s" "gse5/slices/$s.bam" "$C_REGION" gse5/alleles "$BIG" >"$out.part"
  mv "$out.part" "$out"
}
export -f score_one
grep -vxF -f gse5/no_index.txt gse5/tmp/accessions.txt | xargs -P "$JOBS" -I{} bash -c 'score_one "$1"' _ {}
echo "  $(find gse5/counts -name '*.tsv' | wc -l) accessions scored"
if [ -n "${SAMPLES:-}" ]; then
  for s in $SAMPLES; do [ ! -s "gse5/counts/$s.tsv" ] || tail -n +2 "gse5/counts/$s.tsv"; done
  exit 0
fi

echo "== calls from the reads"
# Each class of read (the alleles it is consistent with) has a rate per x of
# depth under each allele, learnt from the accessions whose reads leave
# little doubt: 85 % of the reads only one allele explains are that allele's,
# and the depth agrees (over the stretch only DEL1 removes, under 0.2 of the
# slice's for DEL1, over 0.5 otherwise; over DEL13k, under 0.1 for DEL13k). An
# accession's depth is the median of its 500 bp bins outside DEL13k. A
# genotype predicts each class's count from those rates and that depth, and
# the call is the genotype whose likelihood leads the next by 100-fold (a
# negative binomial, as a read count varies more than a Poisson's from one
# slice to the next), a heterozygote paying 100-fold first (the 3K accessions
# are mostly inbred lines); otherwise no call. Missing reads count: a DEL1
# carrier has no reads only GSE5 explains. gse5/rates.tsv holds the rates.
code calls.py <<'PY'
import csv, glob, math, statistics, sys
from itertools import combinations_with_replacement
counts_dir, depth_dir, bigdel, slice_region, big, rates_out = sys.argv[1:]
NB_SIZE = 5
BIN = 500
s0 = int(slice_region.split(":")[1].split("-")[0])
b = next(csv.DictReader(open(bigdel), delimiter="\t"))
first, last = int(b["first"]), int(b["last"])
data = {}
for path in glob.glob(f"{counts_dir}/*.tsv"):
    head, row = (l.rstrip("\n").split("\t") for l in open(path))
    v = dict(zip(head[1:], map(float, row[1:])))
    d = [float(x) for x in open(f"{depth_dir}/{row[0]}.tsv").read().split()[1:]]
    starts = [s0 + i * BIN for i in range(len(d))]
    outside = [x for x, s in zip(d[1:-1], starts[1:-1]) if s + BIN <= first or s > last]
    inside = [x for x, s in zip(d, starts) if s >= first and s + BIN <= last]
    v["depth"] = statistics.median(outside)
    v["c_ratio"] = v["c_depth"] / v["depth"] if v["depth"] else 1
    v["big_ratio"] = statistics.mean(inside) / v["depth"] if v["depth"] else 1
    data[row[0]] = v
classes = [c for c in head[2:] if c not in ("n_IN1", "n_noIN1")]
dels = ["GSE5", "DEL1", "DEL2", big]

def leads(v, a, share=0.85, least=5):
    n = sum(v[f"n_{x}"] for x in dels)
    return n >= least and v[f"n_{a}"] >= share * n

sites = {
    "deletion": (classes, {
        "GSE5": lambda v: leads(v, "GSE5") and v["c_ratio"] > 0.5,
        "DEL1": lambda v: leads(v, "DEL1", least=3) and v["c_ratio"] < 0.2 and v["big_ratio"] > 0.5,
        "DEL2": lambda v: leads(v, "DEL2", least=3) and v["c_ratio"] > 0.5,
        big: lambda v: leads(v, big, least=3) and v["big_ratio"] < 0.1,
    }),
    "in1": (["n_IN1", "n_noIN1"], {
        "IN1": lambda v: v["n_IN1"] >= 3 and v["n_IN1"] >= 0.85 * (v["n_IN1"] + v["n_noIN1"]),
        "-": lambda v: v["n_noIN1"] >= 3 and v["n_noIN1"] >= 0.85 * (v["n_IN1"] + v["n_noIN1"]),
    }),
}
rates = {}
with open(rates_out, "w") as fh:
    fh.write("site\tallele\taccessions\t" + "\t".join(classes + ["n_IN1", "n_noIN1"]) + "\n")
    for site, (cls, train) in sites.items():
        for allele, test in train.items():
            vs = [v for v in data.values() if v["depth"] > 0 and test(v)]
            depth = sum(v["depth"] for v in vs)
            rates[site, allele] = {c: sum(v[c] for v in vs) / depth for c in cls}
            fh.write(f"{site}\t{allele}\t{len(vs)}\t" + "\t".join(
                f"{rates[site, allele][c]:.3f}" if c in cls else "." for c in classes + ["n_IN1", "n_noIN1"]) + "\n")

def call(site, v):
    cls, train = sites[site]
    lls = []
    for a, b in combinations_with_replacement(list(train), 2):
        ll = 0 if a == b else math.log(0.01)
        for c in cls:
            mu = v["depth"] * ((rates[site, a][c] + rates[site, b][c]) / 2 + 0.005) + 0.2
            k = v[c]
            ll += (math.lgamma(k + NB_SIZE) - math.lgamma(NB_SIZE) - math.lgamma(k + 1) +
                   NB_SIZE * math.log(NB_SIZE / (NB_SIZE + mu)) + k * math.log(mu / (NB_SIZE + mu)))
        lls.append((ll, a if a == b else f"{a}/{b}"))
    lls.sort(reverse=True)
    lod = (lls[0][0] - lls[1][0]) / math.log(10)
    return (lls[0][1] if lod >= 2 else "."), lod

cols = ["depth", "c_depth", "c_ratio", "big_ratio"] + classes + ["n_IN1", "n_noIN1"]
print("\t".join(["name"] + cols + ["deletion", "deletion_lod", "in1", "in1_lod"]))
for name, v in sorted(data.items()):
    dele, dlod = call("deletion", v)
    in1, ilod = call("in1", v)
    print("\t".join([name] + [f"{v[c]:.2f}" if c in ("depth", "c_depth", "c_ratio", "big_ratio") else str(int(v[c])) for c in cols] +
                    [dele, f"{dlod:.1f}", in1, f"{ilod:.1f}"]))
PY
if stale gse5/calls.reads.tsv "$SCRIPT" gse5/counts gse5/depth gse5/bigdel.tsv; then
  python3 -I gse5/code/calls.py gse5/counts gse5/depth gse5/bigdel.tsv "$SLICE_IRGSP" "$BIG" gse5/rates.tsv >gse5/calls.reads.tsv
fi

echo "== the junctions in the 3K's own alignments, a check on the calls"
# In each slice's BWA alignments to IRGSP-1.0 (which carries DEL2), at each
# junction: reads spanning it unclipped by 15 bp or more each side, and reads
# soft-clipped by 10 bp or more within 3 bp of it. The junctions are DEL1's
# start (s), the point DEL2 removes on IRGSP-1.0 (e), IN1's (i) and DEL13k's
# start (b); DEL13k also counts reads clipped at its end and pairs bridging it.
# A junction call wants 2 reads one way and none the other:
#   DEL13k  clipped or bridging at DEL13k, none spanning b
#   DEL1    clipped at s, none spanning s, and not DEL2's
#   DEL2    spanning s and e, none clipped at e
#   GSE5    spanning s, clipped at e, none spanning e
#   IN1     clipped at i, none spanning i; none: the reverse
# A heterozygote meets none of them, so this checks the homozygous calls.
code junctions.py <<'PY'
import csv, re, subprocess, sys
from multiprocessing import Pool
slices, names_path, record, bigdel, win_start, shift, big, jobs = sys.argv[1:]
win_start, shift = int(win_start), int(shift)
r = next(csv.DictReader(open(record), delimiter="\t"))
b = next(csv.DictReader(open(bigdel), delimiter="\t"))
first, last = int(b["first"]), int(b["last"])
J = {"s": win_start + int(r["del_offset"]) - shift,
     "e": win_start + int(r["del_offset"]) + int(r["only_del1_bp"]) - shift,
     "i": win_start + int(r["in1_offset"]) - shift,
     "b": first}
region = f"chr05:{first - 1000}-{J['i'] + 200}"

def count(name):
    sam = subprocess.run(["samtools", "view", "-F", "0x904", f"{slices}/{name}.bam", region],
                         capture_output=True, text=True, check=True).stdout
    c = dict.fromkeys(["span_s", "clip_s", "span_e", "clip_e", "span_i", "clip_i", "span_b", "clip_b", "clip_b_end", "bridging"], 0)
    for line in sam.splitlines():
        f = line.split("\t")
        if f[5] == "*":
            continue
        pos = int(f[3])
        ops = re.findall(r"(\d+)([MIDNSHP=X])", f[5])
        end = pos - 1 + sum(int(n) for n, o in ops if o in "MDN=X")
        indel = any(o in "ID" and int(n) > 10 for n, o in ops)
        lc = ops[0][1] in "SH" and int(ops[0][0]) >= 10
        rc = ops[-1][1] in "SH" and int(ops[-1][0]) >= 10
        for k, j in J.items():
            if not (lc or rc or indel) and pos <= j - 15 and end >= j + 15:
                c["span_" + k] += 1
            elif (rc and abs(end + 1 - j) <= 3) or (lc and abs(pos - j) <= 3):
                c["clip_" + k] += 1
        if lc and abs(pos - (last + 1)) <= 3:
            c["clip_b_end"] += 1
        if f[6] == "=" and first - 1000 <= pos < first and last < int(f[7]) <= last + 1000:
            c["bridging"] += 1
    return name, c

def jcall(c):
    bigdel = c["clip_b"] + c["clip_b_end"] + c["bridging"] >= 2 and c["span_b"] == 0
    d1 = c["clip_s"] >= 2 and c["span_s"] == 0
    keep = c["span_s"] >= 2 and c["clip_s"] == 0
    d2 = c["span_e"] >= 2 and c["clip_e"] == 0
    nd2 = c["clip_e"] >= 2 and c["span_e"] == 0
    small = "DEL1" if d1 and not d2 else "DEL2" if keep and d2 else "GSE5" if keep and nd2 else None
    dele = big if bigdel and not (keep or d2 or nd2) else small if small and c["span_b"] >= 2 else "?"
    i = "IN1" if c["clip_i"] >= 2 and c["span_i"] == 0 else "-" if c["span_i"] >= 2 and c["clip_i"] == 0 else "?"
    return dele, i

names = open(names_path).read().split()
with Pool(int(jobs)) as p:
    counted = p.map(count, names, chunksize=20)
keys = list(counted[0][1])
print("\t".join(["name"] + keys + ["j_deletion", "j_in1"]))
for name, c in counted:
    print("\t".join([name] + [str(c[k]) for k in keys] + list(jcall(c))))
PY
if stale gse5/junctions.tsv "$SCRIPT" gse5/slices gse5/alleles/record.tsv gse5/bigdel.tsv; then
  cut -f1 gse5/calls.reads.tsv | tail -n +2 >gse5/tmp/called.txt
  python3 -I gse5/code/junctions.py gse5/slices gse5/tmp/called.txt gse5/alleles/record.tsv gse5/bigdel.tsv \
    "$WIN_START" "$SHIFT" "$BIG" "$JOBS" >gse5/junctions.tsv.part
  mv gse5/junctions.tsv.part gse5/junctions.tsv
fi

echo "== the calls, their agreement with the junctions, and the haplotypes"
# Where the reads leave a site open and its junctions decide it, the junction
# call stands (source "junctions"). The haplotype is named by the deletion
# call, as Duan et al. tell theirs apart; IN1 changes the name only where it
# is called and pairs otherwise than in Duan's three (DEL1 without IN1,
# GSE5+IN1). DEL13k is named alone, with or without IN1.
code final.py <<'PY'
import csv, sys
from collections import Counter
reads_path, junctions_path, sheet, big, concordance_out = sys.argv[1:]
reads = {r["name"]: r for r in csv.DictReader(open(reads_path), delimiter="\t")}
junctions = {r["name"]: r for r in csv.DictReader(open(junctions_path), delimiter="\t")}
rows = [r for r in csv.DictReader(open(sheet), delimiter="\t") if r["name"] in reads]

def haplotype(dele, in1):
    if dele == ".":
        return "no call"
    if "/" in dele or "/" in in1:
        return "mixed"
    if dele == big:
        return big
    expected = {"GSE5": "-", "DEL1": "IN1", "DEL2": "-"}[dele]
    if in1 in (".", expected):
        return {"GSE5": "GSE5", "DEL1": "DEL1+IN1", "DEL2": "DEL2"}[dele]
    return f"{dele}{'+IN1' if in1 == 'IN1' else ' without IN1'}"

agree = Counter()
first = list(reads.values())[0]
jcols = [k for k in list(junctions.values())[0] if k != "name"]
print("\t".join(["name", "label", "subpopulation", "group"] + [k for k in first if k != "name"] + jcols + ["source", "haplotype"]))
for r in rows:
    v, j = reads[r["name"]], junctions[r["name"]]
    for site, jsite in (("deletion", "j_deletion"), ("in1", "j_in1")):
        call, jc = v[site], j[jsite]
        status = ("undecided" if jc == "?" else "decides" if call == "." else
                  "calls one allele" if "/" in call else "agrees" if jc == call else "differs")
        agree[site, "no call" if call == "." else "mixed" if "/" in call else call, status] += 1
    dele = v["deletion"] if v["deletion"] != "." or j["j_deletion"] == "?" else j["j_deletion"]
    in1 = v["in1"] if v["in1"] != "." or j["j_in1"] == "?" else j["j_in1"]
    source = "reads" if (dele, in1) == (v["deletion"], v["in1"]) else "junctions"
    print("\t".join([r["name"], r["label"], r["subpopulation"], r["group"]] + [v[k] for k in first if k != "name"] +
                    [j[k] for k in jcols] + [source, haplotype(dele, in1)]))
with open(concordance_out, "w") as fh:
    fh.write("site\tread_call\tjunctions\taccessions\n")
    for k, n in sorted(agree.items()):
        fh.write("\t".join(k) + f"\t{n}\n")
PY
if stale rice_gse5.calls.tsv "$SCRIPT" gse5/calls.reads.tsv gse5/junctions.tsv; then
  python3 -I gse5/code/final.py gse5/calls.reads.tsv gse5/junctions.tsv rice_gwas.3k_samples.tsv "$BIG" \
    gse5/concordance.tsv >rice_gse5.calls.tsv
fi
echo "  the read calls against the junction calls (homozygous read calls the junctions decide either agree or differ):"
column -t -s $'\t' gse5/concordance.tsv | sed 's/^/    /'
echo "  calls the junctions supply where the reads left a site open: $(awk -F'\t' 'NR > 1 && $(NF - 1) == "junctions"' rice_gse5.calls.tsv | wc -l)"

# rows: the K=9 subpopulations, indica's first, then each one's accessions by
# haplotype; the VCF's samples and the sheet both take this order
HAPS="GSE5,DEL1+IN1,DEL2,$BIG,GSE5+IN1,DEL1 without IN1,DEL2+IN1,mixed,no call"
if stale rice_gse5.3k_samples.tsv "$SCRIPT" rice_gse5.calls.tsv; then
  python3 -I - rice_gse5.calls.tsv rice_gwas.3k_samples.tsv "$HAPS" gse5/order.txt >rice_gse5.3k_samples.tsv <<'PY'
import csv, sys
calls_path, sheet, haps, order_out = sys.argv[1:]
subpops = ["XI-1A", "XI-1B", "XI-2", "XI-3", "XI-adm", "cA (Aus)", "cB (Bas)",
           "GJ-trp", "GJ-sbtrp", "GJ-tmp", "GJ-adm", "admix", "na"]
haps = haps.split(",")
calls = {r["name"]: r for r in csv.DictReader(open(calls_path), delimiter="\t")}
rows = list(csv.DictReader(open(sheet), delimiter="\t"))
for r in rows:
    c = calls.get(r["name"])
    r["GW5/GSE5 haplotype"] = c["haplotype"] if c else "no call"
rows.sort(key=lambda r: (subpops.index(r["subpopulation"]), haps.index(r["GW5/GSE5 haplotype"])))
fields = list(rows[0])
print("\t".join(fields))
for r in rows:
    print("\t".join(r[k] for k in fields))
with open(order_out, "w") as fh:
    fh.write("".join(r["name"] + "\n" for r in rows))
PY
fi

echo "== the calls as variants on AGIS-1.0"
if stale rice_gse5.vcf.gz.csi "$SCRIPT" rice_gse5.calls.tsv; then
  samtools faidx ref/AGIS.fa
  python3 -I - rice_gse5.calls.tsv gse5/order.txt gse5/alleles/record.tsv ref/AGIS.fa.fai ref/AGIS.fa "$WIN_AGIS" "$BIG" \
    >gse5/rice_gse5.vcf <<'PY'
import csv, subprocess, sys
calls_path, order_path, record_path, fai, fasta, win, big = sys.argv[1:]
calls = {r["name"]: r for r in csv.DictReader(open(calls_path), delimiter="\t")}
order = open(order_path).read().split()
rec = next(csv.DictReader(open(record_path), delimiter="\t"))
chrom, span = win.split(":")
win_start = int(span.split("-")[0])
length = next(l.split("\t")[1] for l in open(fai) if l.split("\t")[0] == chrom)

def ref(pos, n):
    out = subprocess.run(["samtools", "faidx", fasta, f"{chrom}:{pos}-{pos + n - 1}"],
                         capture_output=True, text=True, check=True).stdout
    return "".join(out.split("\n")[1:]).upper()

def final(name, site):
    c = calls.get(name)
    if not c:
        return "."
    v = c[site] if c[site] != "." else c["j_" + site]
    return "." if v == "?" else v

# the base before each record's change
del_pos = win_start + int(rec["del_offset"]) - 1
del_ref = ref(del_pos, int(rec["only_del1_bp"]) + 1)
big_pos = win_start + int(rec["big_offset"]) - 1
big_ref = ref(big_pos, int(rec["big_bp"]) + 1)
in1_pos = win_start + int(rec["in1_offset"]) - 1
in1_ref = ref(in1_pos, 1)
codes = {
    "deletion": {"DEL2": "0", "GSE5": "1", "DEL1": "2", big: "3"},
    "big": {"DEL2": "0", "GSE5": "0", "DEL1": "0", big: "1"},
    "in1": {"-": "0", "IN1": "1"},
}

def genotype(name, site):
    v = final(name, "in1" if site == "in1" else "deletion")
    if v == ".":
        return "./."
    a = v.split("/")
    return "/".join(codes[site][x] for x in (a if len(a) == 2 else a * 2))

print("##fileformat=VCFv4.2")
print(f"##contig=<ID={chrom},length={length}>")
print('##INFO=<ID=ALLELES,Number=.,Type=String,Description="Each allele\'s name, REF first">')
print('##FORMAT=<ID=GT,Number=1,Type=String,Description="Genotype, from reads realigned to the alleles, or the junctions where the reads leave it open">')
print("\t".join(["#CHROM", "POS", "ID", "REF", "ALT", "QUAL", "FILTER", "INFO", "FORMAT"] + order))
print("\t".join([chrom, str(big_pos), f"GSE5_{big}", big_ref, big_ref[0], ".", "PASS",
                 f"ALLELES=none,{big}", "GT"] + [genotype(s, "big") for s in order]))
print("\t".join([chrom, str(del_pos), "GSE5_promoter_deletions", del_ref,
                 f"{del_ref + rec['both_seq'] + rec['only_del2_seq']},{del_ref[0] + rec['only_del2_seq']},*",
                 ".", "PASS", f"ALLELES=DEL2,GSE5,DEL1,{big}", "GT"] + [genotype(s, "deletion") for s in order]))
print("\t".join([chrom, str(in1_pos), "GSE5_IN1", in1_ref, in1_ref + rec["in1_seq"],
                 ".", "PASS", "ALLELES=none,IN1", "GT"] + [genotype(s, "in1") for s in order]))
PY
  bgzip -f gse5/rice_gse5.vcf
  bcftools view gse5/rice_gse5.vcf.gz -Oz -o rice_gse5.vcf.gz
  tabix -f -C -p vcf rice_gse5.vcf.gz
fi
# The 3K SNPs at qSW5, samples in the same order: rice_gse5.3k.vcf.gz for
# display, and gse5/3k_calls.vcf.gz with the three records above among them,
# which the LD stage reads
if stale rice_gse5.3k.vcf.gz.csi "$SCRIPT" rice_gse5.vcf.gz.csi rice_gwas.3k.vcf.gz; then
  bcftools view -S gse5/order.txt rice_gwas.3k.vcf.gz -Oz -o rice_gse5.3k.vcf.gz
  tabix -f -C -p vcf rice_gse5.3k.vcf.gz
  bcftools concat -a rice_gse5.3k.vcf.gz rice_gse5.vcf.gz -Ou | bcftools sort -Oz -o gse5/3k_calls.vcf.gz
  tabix -f -C -p vcf gse5/3k_calls.vcf.gz
fi

echo "== haplotype shares by subpopulation, beside Duan et al. 2017 Fig. 6A-B"
# each K=9 subpopulation and Wang et al.'s varietal groups: accessions,
# slices, called (a haplotype, not mixed or no call), each haplotype's count
# and its share of the called
if stale rice_gse5.freq.tsv "$SCRIPT" rice_gse5.3k_samples.tsv gse5/no_index.txt; then
  python3 -I - rice_gse5.3k_samples.tsv rice_gse5.calls.tsv gse5/no_index.txt "$HAPS" >rice_gse5.freq.tsv <<'PY'
import csv, sys
from collections import Counter
sheet, calls_path, no_index, haps = sys.argv[1:]
haps = haps.split(",")[:-2]
rows = list(csv.DictReader(open(sheet), delimiter="\t"))
sliced = {r["name"] for r in csv.DictReader(open(calls_path), delimiter="\t")}
unindexed = set(open(no_index).read().split())
subpops = list(dict.fromkeys(r["subpopulation"] for r in rows))
units = [("all", rows)] + [(s, [r for r in rows if r["subpopulation"] == s]) for s in subpops] + \
        [(g, [r for r in rows if r["group"] == g]) for g in ("indica", "japonica")]
print("\t".join(["subpopulation", "accessions", "no_bam_index", "sliced", "called"] + haps +
                [f"{h}_pct" for h in haps] + ["mixed", "no_call"]))
for name, members in units:
    n = Counter(r["GW5/GSE5 haplotype"] for r in members if r["name"] in sliced)
    called = sum(n[h] for h in haps)
    print("\t".join([name, str(len(members)), str(sum(r["name"] in unindexed for r in members)),
                     str(sum(r["name"] in sliced for r in members)), str(called)] + [str(n[h]) for h in haps] +
                    [f"{100 * n[h] / called:.1f}" if called else "." for h in haps] + [str(n["mixed"]), str(n["no call"])]))
PY
fi
cut -f1-5,13- rice_gse5.freq.tsv | column -t -s $'\t'
echo "  Duan et al. 2017: 141 indica 48.2 / 46.1 / 5.7 %, 91 japonica 11 / 7.7 / 81.3 % (GSE5 / DEL1+IN1 / DEL2)"
if stale rice_gse5_shares.svg "$SCRIPT" rice_gse5.freq.tsv "$HERE/plot_rice_gse5_shares.py"; then
  python3 -I "$HERE/plot_rice_gse5_shares.py" rice_gse5.freq.tsv rice_gse5_shares
fi
echo "  DEL13k carriers with and without IN1 called:"
awk -F'\t' -v b="$BIG" 'NR == 1 { for (i = 1; i <= NF; i++) c[$i] = i; next }
  $NF == b { in1 = $c["in1"] != "." ? $c["in1"] : $c["j_in1"]; n[$3 "\t" in1]++ } END { for (k in n) print "    " k "\t" n[k] }' rice_gse5.calls.tsv | sort
echo "  3K accessions named as pangenome assemblies are, whose alleles the rice pangenome callset gives (IR64 and"
echo "  Kasalath no deletion, NJ11 DEL1 and IN1, Nipponbare and Balilla DEL2):"
awk -F'\t' 'NR == 1 || $2 ~ /^(Nipponbare|Nanjing 11|KASALATH|IR 64-IL|IR 64 A|JAPONES BALILLA::IRGC 5785-1)$/' rice_gse5.calls.tsv |
  awk -F'\t' 'NR == 1 { for (i = 1; i <= NF; i++) c[$i] = i } { print $1 "\t" $2 "\t" $c["deletion"] "\t" $c["in1"] "\t" $c["j_deletion"] "\t" $c["j_in1"] "\t" $NF }' | column -t -s $'\t'

echo "== LD over the 3K indica accessions at GSE5, with the haplotype calls as variants"
# Wang et al.'s indica (XI-1A, XI-1B, XI-2, XI-3, not the admixed), 20 kb
# around the deletions. The deletion record becomes DEL1 against the rest
# (indica's question is DEL1 or not), IN1 stays as it is, and the 3K site at
# the 44K indica scan's lead (Zhao et al. 2011's id5002721; the 3K set calls
# a SNP at the same base) takes the 44K id. SNPs under 5 % minor-allele
# frequency in indica are left out. The table JBrowse reads names only those
# three, as DEL1, IN1 and 44K_lead_<id>, so their labels stand clear over the
# triangle; every other variant is '·' there and keeps its position
# (gse5/ld.ld has every name).
LD_REGION=chr5:$((WIN_START + off - 6000))-$((WIN_START + off + 14000))
LEAD_44K=$(gzip -dc rice_gwas.seedwidth.bed.gz | awk -F'\t' 'NR > 1 && $8 != "." && $8 + 0 > best { best = $8 + 0; at = $3; id = $4 } END { print at ":" id }')
if stale rice_gse5.ld.gz.csi "$SCRIPT" gse5/3k_calls.vcf.gz.csi; then
  awk -F'\t' '$5 == "indica" { print $1 }' rice_gse5.3k_samples.tsv >gse5/indica.txt
  bcftools view -S gse5/indica.txt -r "$LD_REGION" gse5/3k_calls.vcf.gz -Ov |
    python3 -I -c '
import sys
lead_pos, lead_id = sys.argv[1].split(":")
for line in sys.stdin:
    if line.startswith("#"):
        sys.stdout.write(line)
        continue
    f = line.rstrip("\n").split("\t")
    if f[2] == "GSE5_promoter_deletions":
        f[2], f[4] = "GSE5_DEL1", f[4].split(",")[1]
        f[9:] = ["./." if g.startswith(".") else "1/1" if g == "2/2" else "0/1" if "2" in g else "0/0" for g in f[9:]]
    elif not f[2].startswith("GSE5_"):
        f[2] = lead_id if f[1] == lead_pos else f"chr5:{f[1]}"
    print("\t".join(f))
' "$LEAD_44K" | bgzip >gse5/ld_input.vcf.gz
  plink --vcf gse5/ld_input.vcf.gz --double-id --allow-extra-chr --chr chr5 --output-chr chrM --biallelic-only strict \
    --vcf-half-call missing --maf 0.05 \
    --r2 --ld-window 999999 --ld-window-kb 100 --ld-window-r2 0 --out gse5/ld >logs/plink.ld.log
  awk -v l="${LEAD_44K#*:}" 'NR == 1 { $1 = $1; print "#" $0; next }
    { $1 = $1; for (i = 3; i <= 6; i += 3) $i = $i == "GSE5_DEL1" ? "DEL1" : $i == "GSE5_IN1" ? "IN1" : $i == l ? "44K_lead_" l : "·"; print }' \
    OFS='\t' gse5/ld.ld | bgzip >rice_gse5.ld.gz
  tabix -f -C -s 1 -b 2 -e 2 rice_gse5.ld.gz
fi
echo "  $(grep -o '[0-9]* variants and [0-9]* people pass' logs/plink.ld.log)"
echo "  r^2 among the 44K lead (${LEAD_44K#*:}), DEL1 and IN1 in 3K indica:"
awk -v l="${LEAD_44K#*:}" '($3 == l || $3 ~ /^GSE5_/) && ($6 == l || $6 ~ /^GSE5_/) { print "    " $3 "\t" $6 "\t" $7 }' gse5/ld.ld
echo "  the variants in r^2 >= 0.8 with DEL1:"
awk '($3 == "GSE5_DEL1" || $6 == "GSE5_DEL1") && $7 >= 0.8 { n++; o = $3 == "GSE5_DEL1" ? $5 : $2; if (!min || o < min) min = o; if (o > max) max = o }
  END { printf "    %d, from chr5:%d to chr5:%d\n", n, min, max }' gse5/ld.ld

echo
echo "Built in $PWD:"
ls -l rice_gse5.* rice_gse5_shares.*
