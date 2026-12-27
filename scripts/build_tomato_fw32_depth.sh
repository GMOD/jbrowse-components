#!/usr/bin/env bash
#
# Copy number of the tomato fruit weight duplication fw3.2dup, called from
# short-read depth, beside the promoter SNP M9 it was once credited to.
# Alonge et al. 2020 (Cell 182:145, Figure 5B) found a ~50 kb tandem
# duplication holding SlKLUH and two more genes, and M82 with two copies per
# haplotype; the M82 assemblies since disagree (one, two or three copies),
# and read depth decides.
#
# Each run in tomato_fw32_depth_samples.tsv (the paper's 100 where public
# short reads exist, M82 from four seed lots, and the cultivars whose
# assemblies the tutorial lanes draw) streams the first SPOTS read pairs,
# keeps the ones that seed on a 1 Mb stretch of SL4.0 around fw3.2, and
# aligns those again to all of SL4.0, so a read from elsewhere in the genome
# goes home. The runs of one row (the sheet's row column, else the
# accession: the four M82 seed lots are one row) count together. Reads per
# kb, MAPQ >= 20, divided by the row's median over the stretch outside the
# duplication, give copies per haplotype in a homozygous line; the call is
# that ratio over the duplication, rounded. Each 1 kb bin is first divided by
# what it draws of one copy across the panel (repeats and divergence make
# some bins draw less), so a row reads 1 along the flanks and its copy
# number across the duplication.
#
# M9 (Chakrabarti et al. 2013, PNAS 110:17125) is the SNP 512 bp before
# SlKLUH's transcription start, in the third of four 30 bp repeats 440 to
# 559 bp upstream, counting from the start; Li et al. 2022 (Front Plant Sci
# 13:879642, Fig. 1C) numbers the repeats R1 to R4 the other way and puts M9
# in R2. On SL4.0 it is SL4.0ch03:59220242, where Heinz 1706 carries the
# derived A (T on SlKLUH's strand). Each row's reads over M9 come from the
# alignments above and, with M9_SPOTS set past SPOTS, from a run's next
# spots up to M9_SPOTS, scanned for the 25-mer centred on M9; m9.tsv counts
# them per allele and the row's subtitle shows the counts, since a call
# rests on as few as two reads. The derived 25-mer holds AGATCGGAAGAGC,
# the TruSeq adapter's start, so a run trimmed of adapters before upload
# could lose derived reads; the rows show no such loss.
#
# Rows among Alonge 2020's 100 are checked against the Sniffles DUP its
# nanopore reads call at the duplication's ends (sv_check.tsv).
#
# From the Lin et al. 2014 (Nat Genet 46:1220) 360 accessions' SL2.40
# genotype matrix for chromosome 3: M9 for the rows the sheet's lin360
# column names; M9's derived allele frequency in Lin's own groups (PIM and
# CER by origin, BIG by category), which rise from wild to big-fruited as
# Chakrabarti's Fig. 3C does over his groups, which differ (he splits
# northern Peru and Mesoamerican SLL out; Lin has F1s, a wild bucket and
# Mesoamerican PIM), so the table is Lin's 360 in Lin's groups, not his
# figure redrawn; and nucleotide diversity in Lin's big-fruited S.
# lycopersicum (BIG) over his S. pimpinellifolium (PIM), log2 per window,
# lifted to SL4.0, beside his sweep regions (Supplementary Tables 7 and 8,
# in tomato_lin360_ch03_sweeps.tsv; SlKLUH lies in improvement sweep IS054;
# his groups, from Supplementary Table 1, are tomato_lin360_groups.tsv).
#
# Above the rows, the M82 assemblies stand as lanes at fw3.2, each copy of
# the duplication a box: MAS2.0 (Alonge 2020, nanopore), SollycM82 v1.0
# (Alonge 2022, HiFi), GCA_040143505.1, and GCA_057925105.1 (Shi 2026,
# BioProject PRJNA1201608).
#
# Output: depth/<row>.bw (the ratio in 1 kb bins), calls.tsv, m9.tsv,
# lanes/, lin360/ and config.json with SL4.0, ITAG4.0, one row per accession
# grouped wild, cherry and big-fruited and sorted by call within each, an M9
# column beside the rows, and the lanes.
#
# Requires: curl, gzip, unzip, python3, datasets, samtools, bgzip and tabix
#           (htslib), minimap2, bedGraphToBigWig, fastq-dump and sam-dump
#           (sra-tools), vcftools, liftOver
# With the outdir of build_tomato_fw32_expression.sh as a second argument,
# expression.tsv gives each accession the paper measured its apex 3' RNA-seq
# reads on SlKLUH (Solyc03g114940) and its neighbours, per million SL4.0
# alignments, the median of its replicates, which
# tomato_fw32_expression_chart.py draws beside a control gene.
#
# Usage:    bash build_tomato_fw32_depth.sh [outdir] [build_tomato_fw32_expression.sh outdir]
# The hosted build: M9_SPOTS=20000000 bash build_tomato_fw32_depth.sh tomato_fw32_depth tomato_fw32_expression

set -euo pipefail

for tool in curl gzip unzip python3 datasets samtools bgzip tabix minimap2 bedGraphToBigWig fastq-dump sam-dump vcftools liftOver; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SAMPLES=$(cd "$(dirname "$0")" && pwd)/tomato_fw32_depth_samples.tsv
LIN_GROUPS=$(dirname "$SAMPLES")/tomato_lin360_groups.tsv
LIN_SWEEPS=$(dirname "$SAMPLES")/tomato_lin360_ch03_sweeps.tsv
OUT="${1:-tomato_fw32_depth}"
EXPR=$([ -n "${2:-}" ] && cd "$2" && pwd || true)
mkdir -p "$OUT"
cd "$OUT"
mkdir -p ncbi sl4 hits depth lanes
THREADS="${THREADS:-8}"
JOBS="${JOBS:-6}"
SPOTS="${SPOTS:-4000000}"
ITAG=https://solgenomics.net/ftp/tomato_genome/annotation/ITAG4.0_release/ITAG4.0_gene_models.gff
SGN=https://solgenomics.net/ftp/genomes
SV100=$SGN/tomato100/March_02_2020_sv_landscape
LIN=$SGN/tomato_360
EFETCH=https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi

# the M82 lanes under SL4.0: name, where its chromosome 3 comes from, and the
# sequence that holds fw3.2. GCA_040143505.1 labels that sequence chromosome
# 7, yet it runs collinear with SL4.0ch03 end to end (and its "3" with ch09),
# so the labels are swapped, not the sequence misjoined
LANES="M82_MAS2.0 $SV100/M82_MAS2.0.fasta.gz M82_MAS2.0ch03
SollycM82 $SGN/M82/SollycM82_v1.0.fasta.gz chr3
M82_GCA_040143505 GCA_040143505.1 CM079137.1
M82_GCA_057925105 GCA_057925105.1 3"

# 1-based inclusive; the duplication as the paper's SV callset places it.
# SL2_STRETCH is the same stretch on SL2.40 (minimap2 of its ends), which
# the 150 Tomato Genomes runs were aligned to and are sorted by in SRA
STRETCH=SL4.0ch03:58700001-59760000
SL2_STRETCH=SL2.40ch03:58331064-59390232
DUP_START=59206418 DUP_END=59256861
M9=59220242
M9_SPOTS="${M9_SPOTS:-$SPOTS}"

echo "== SL4.0 (GCA_000188115.5), its sequences named SL4.0ch01 to SL4.0ch12, and ITAG4.0"
if [ ! -s sl4/SL4.0.fa.fai ]; then
  datasets download genome accession GCA_000188115.5 --include genome,seq-report \
    --filename ncbi/sl4.zip --no-progressbar
  unzip -o -q ncbi/sl4.zip -d ncbi/sl4.tmp
  data=ncbi/sl4.tmp/ncbi_dataset/data/GCA_000188115.5
  python3 -I - "$data/sequence_report.jsonl" "$data"/*.fna >sl4/SL4.0.fa <<'PY'
import json, sys
names = {}
for line in open(sys.argv[1]):
    r = json.loads(line)
    if r.get("role") == "assembled-molecule" and r.get("sequenceName", "").startswith("SL4.0ch"):
        names[r["genbankAccession"]] = r["sequenceName"]
keep = False
for line in open(sys.argv[2]):
    if line.startswith(">"):
        seqid = line[1:].split()[0]
        keep = seqid in names
        if keep:
            sys.stdout.write(f">{names[seqid]}\n")
    elif keep:
        sys.stdout.write(line)
PY
  rm -rf ncbi/sl4.tmp ncbi/sl4.zip
  samtools faidx sl4/SL4.0.fa
fi
cut -f1,2 sl4/SL4.0.fa.fai >sl4/SL4.0.chrom.sizes
[ -s sl4/stretch.fa ] || samtools faidx sl4/SL4.0.fa "$STRETCH" >sl4/stretch.fa
[ -s sl4/SL4.0.sr.mmi ] || minimap2 -x sr -t "$THREADS" -d sl4/SL4.0.sr.mmi sl4/SL4.0.fa 2>/dev/null
[ -s sl4/ITAG4.0_gene_models.gff ] || { curl -fsSL -o sl4/ITAG4.0_gene_models.gff.part "$ITAG"; mv sl4/ITAG4.0_gene_models.gff.part sl4/ITAG4.0_gene_models.gff; }
[ -s ITAG4.0.gff3.gz ] || {
  awk -F'\t' '$1 ~ /^SL4\.0ch(0[1-9]|1[0-2])$/' sl4/ITAG4.0_gene_models.gff |
    LC_ALL=C sort -t$'\t' -k1,1 -k4,4n | bgzip >ITAG4.0.gff3.gz
  tabix -f -C -p gff ITAG4.0.gff3.gz
}
[ -s SL4.0.fa.gz.fai ] || {
  bgzip -@ "$THREADS" -c sl4/SL4.0.fa >SL4.0.fa.gz
  samtools faidx SL4.0.fa.gz
}

echo "== the M82 assemblies' chromosome 3, each named <lane>#1#chr3"
while read -r name src seq; do
  fa=lanes/$name.chr3.fa
  [ -s "$fa.fai" ] && continue
  case $src in
  GCA_*)
    datasets download genome accession "$src" --include genome,seq-report \
      --filename "ncbi/$src.zip" --no-progressbar
    unzip -o -q "ncbi/$src.zip" -d "ncbi/$src.tmp"
    data=ncbi/$src.tmp/ncbi_dataset/data/$src
    # a bare number names the sequence by its chromosome in the report
    id=$(python3 -I - "$data/sequence_report.jsonl" "$seq" <<'PY'
import json, sys
for line in open(sys.argv[1]):
    r = json.loads(line)
    if sys.argv[2] in (r.get("genbankAccession"), r.get("chrName")) and r.get("role") == "assembled-molecule":
        print(r["genbankAccession"])
        break
PY
)
    samtools faidx "$data"/*.fna "$id" | sed "1s/.*/>$name#1#chr3/" >"$fa"
    rm -rf "ncbi/$src.tmp" "ncbi/$src.zip"
    ;;
  *)
    curl -fsSL -o "ncbi/$name.fa.gz" "$src"
    gzip -dc "ncbi/$name.fa.gz" >"ncbi/$name.fa"
    samtools faidx "ncbi/$name.fa" "$seq" | sed "1s/.*/>$name#1#chr3/" >"$fa"
    rm "ncbi/$name.fa.gz" "ncbi/$name.fa" "ncbi/$name.fa.fai"
    ;;
  esac
  samtools faidx "$fa"
done <<<"$LANES"
[ -s lanes/SL4.0.chr3.fa.fai ] || {
  samtools faidx sl4/SL4.0.fa SL4.0ch03 | sed '1s/.*/>SL4.0#1#SL4.0ch03/' >lanes/SL4.0.chr3.fa
  samtools faidx lanes/SL4.0.chr3.fa
}

echo "== each copy of the duplication on each lane, and the lane's stretch around them"
samtools faidx sl4/SL4.0.fa "SL4.0ch03:$DUP_START-$DUP_END" >lanes/unit.fa
: >lanes/copies.tsv
for name in SL4.0 $(cut -d' ' -f1 <<<"$LANES"); do
  # an alignment of 90% of the unit or more at 99% identity is one copy
  minimap2 -t "$THREADS" -cx asm5 -N 20 -p 0.3 "lanes/$name.chr3.fa" lanes/unit.fa 2>/dev/null |
    awk -F'\t' -v OFS='\t' -v n="$name" '($4 - $3) >= 0.9 * $2 && $10 / $11 >= 0.99 { print n, $6, $8, $9 }' |
    sort -k3,3n >>lanes/copies.tsv
done
cat lanes/copies.tsv

: >lanes/adjacent.paf
prev=
for name in SL4.0 $(cut -d' ' -f1 <<<"$LANES"); do
  span=$(awk -v n="$name" '$1 == n { if (!s || $3 < s) s = $3; if ($4 > e) e = $4 } END { print s - 80000 "-" e + 80000 }' lanes/copies.tsv)
  seq=$(cut -f1 "lanes/$name.chr3.fa.fai")
  samtools faidx "lanes/$name.chr3.fa" "$seq:$span" >"lanes/$name.piece.fa"
  cut -f1,2 "lanes/$name.chr3.fa.fai" | sed 's/^[^#]*#1#//' >"lanes/$name.chrom.sizes"
  if [ -n "$prev" ]; then
    # asm20 lets a chain run between the copies; --secondary=no keeps each
    # pair's primary chains, not the copies aligning to each other
    minimap2 -t "$THREADS" -c --eqx -x asm20 --secondary=no "lanes/$name.piece.fa" "lanes/$prev.piece.fa" 2>/dev/null |
      awk -F'\t' '$11 >= 2000' >>lanes/adjacent.paf
  fi
  prev=$name
done
# a piece is named <seq>:<start>-<end>; back onto the whole chromosome
python3 -I - <<'PY'
import glob
sizes = {}
for fai in glob.glob('lanes/*.chr3.fa.fai'):
    seq, length = open(fai).readline().split('\t')[:2]
    sizes[seq] = length
def whole(name):
    seq, span = name.rsplit(':', 1)
    return seq, int(span.split('-')[0]) - 1
with open('lanes/adjacent.paf') as src, open('lanes/fw32_m82.paf', 'w') as dst:
    for line in src:
        f = line.rstrip('\n').split('\t')
        (q, qo), (t, to) = whole(f[0]), whole(f[5])
        f[0], f[1], f[2], f[3] = q, sizes[q], str(int(f[2]) + qo), str(int(f[3]) + qo)
        f[5], f[6], f[7], f[8] = t, sizes[t], str(int(f[7]) + to), str(int(f[8]) + to)
        dst.write('\t'.join(f) + '\n')
rows = [l.split() for l in open('lanes/copies.tsv')]
for name in dict.fromkeys(r[0] for r in rows):
    mine = [r for r in rows if r[0] == name]
    with open(f'lanes/{name}.copies.bed', 'w') as bed:
        for i, (_, seq, s, e) in enumerate(mine, 1):
            bed.write(f"{seq.split('#')[-1]}\t{s}\t{e}\tassembled copy {i} of {len(mine)}\n")
PY

echo "== each accession: the first $SPOTS read pairs, the ones seeding on the stretch"
# Each run gives the reads its sheet row's reads column names: first, the
# first SPOTS spots, both mates, which fastq-dump -X reads from the start of
# the run alone (a stream that ends early logs fewer reads and is dropped);
# sl2_stretch, the reads aligned to the stretch on SL2.40, at the run's full
# depth, for a run SRA holds sorted by SL2.40 position, whose first spots
# all come from one place. A run any tool of the pipe fails on is dropped too
stream() { # accession run reads
  # bash -c does not inherit it, and a killed tool's partial output would be kept
  set -euo pipefail
  local acc=$1 run=$2 mode=$3 reads want
  [ -s "hits/$acc.fq.gz" ] && return
  want=$([ "$mode" = sl2_stretch ] && echo 1 || echo "$SPOTS")
  if [ "$mode" = sl2_stretch ]; then
    sam-dump --primary --fastq --aligned-region "$SL2_STRETCH" "$run" 2>"hits/$acc.dump.log"
  else
    fastq-dump -X "$SPOTS" --split-spot --skip-technical --stdout "$run" 2>"hits/$acc.dump.log"
  fi |
    minimap2 -t 1 -ax sr --sam-hit-only --secondary=no sl4/stretch.fa - 2>"hits/$acc.log" |
    samtools fastq -F 0x900 - 2>/dev/null | gzip >"hits/$acc.fq.gz.tmp" || {
    echo "$acc: reading $run failed" >&2
    return 0
  }
  # minimap2 logs no such line for a run that gave no reads
  reads=$({ grep -o 'mapped [0-9]*' "hits/$acc.log" || true; } | awk '{ n += $2 } END { print n + 0 }')
  if [ "$reads" -ge "$want" ]; then mv "hits/$acc.fq.gz.tmp" "hits/$acc.fq.gz"; else echo "$acc: $reads reads" >&2; fi
}
export -f stream
export SPOTS SL2_STRETCH
tail -n +2 "$SAMPLES" | cut -f1,5,6 | xargs -P "$JOBS" -L 1 bash -c 'stream "$0" "$1" "$2"'

# the reads of the first SPOTS spots over M9 come from the alignments below.
# With M9_SPOTS past SPOTS, a scan adds the reads of each first-spots run's
# next spots, from the 12 bases each side of M9 with each base at M9, on
# either strand, unique in SL4.0. It rereads 16 M spots a run for a handful
# of reads over M9, some 3 h for the sheet's 48 first-spots runs, so it is
# off unless asked for; the hosted build set M9_SPOTS=20000000, and a rerun
# reuses each run's m9/<accession>.scan, an empty one included: six of the
# sheet's runs find none in 16 M spots, and a read that differs from SL4.0
# within 12 bases of M9 cannot match
mkdir -p m9
m9_25mer=$(samtools faidx sl4/SL4.0.fa "SL4.0ch03:$((M9 - 12))-$((M9 + 12))" | tail -n +2 | tr -d '\n')
python3 -I - "$m9_25mer" >m9/kmers.tsv <<'PY'
import sys
seq = sys.argv[1].upper()
assert len(seq) == 25
flip = str.maketrans('ACGT', 'TGCA')
for base in 'ACGT':
    kmer = seq[:12] + base + seq[13:]
    print(kmer, base, sep='\t')
    print(kmer.translate(flip)[::-1], base, sep='\t')
PY
scan() { # accession run reads
  local acc=$1 run=$2 mode=$3
  [ "$mode" = first ] && [ ! -e "m9/$acc.scan" ] || return 0
  fastq-dump -N "$((SPOTS + 1))" -X "$M9_SPOTS" --split-spot --skip-technical --stdout "$run" 2>"m9/$acc.dump.log" |
    awk 'NR % 4 == 2' | grep -o -F -f <(cut -f1 m9/kmers.tsv) | sort | uniq -c >"m9/$acc.scan.tmp"
  [ "${PIPESTATUS[0]}" = 0 ] && mv "m9/$acc.scan.tmp" "m9/$acc.scan" || echo "$acc: M9 scan failed" >&2
}
export -f scan
export SPOTS M9_SPOTS
if [ "$M9_SPOTS" -gt "$SPOTS" ]; then
  echo "== M9: each run read from its first spots, spots $((SPOTS + 1)) to $M9_SPOTS scanned for the 25-mer over M9"
  tail -n +2 "$SAMPLES" | cut -f1,5,6 | xargs -P "$JOBS" -L 1 bash -c 'scan "$0" "$1" "$2"'
fi

echo "== the seeded reads of every accession, aligned again to all of SL4.0"
if [ ! -s all.bam ] || [ -n "$(find hits -name '*.fq.gz' -newer all.bam)" ]; then
  for f in hits/*.fq.gz; do
    acc=$(basename "$f" .fq.gz)
    gzip -dc "$f" | awk -v a="$acc" 'NR % 4 == 1 { $0 = "@" a "|" substr($1, 2) } 1'
  done | minimap2 -t "$THREADS" -ax sr --secondary=no sl4/SL4.0.sr.mmi - 2>all.log |
    samtools view -u -q 20 -F 0x904 - |
    samtools sort -@ 4 -o all.bam -
  samtools index all.bam
fi

echo "== reads per kb, the ratio to the flanks, the call"
samtools view all.bam "$STRETCH" | cut -f1,4 >starts.tsv
python3 -I - "$SAMPLES" "$STRETCH" "$DUP_START" "$DUP_END" <<'PY'
import collections, re, statistics, sys
samples, stretch, dup_start, dup_end = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
chrom, span = stretch.split(':')
start, end = (int(x) for x in span.split('-'))
BIN = 1000
nbins = (end - start + 1) // BIN
sheet = [dict(zip(h, l.rstrip('\n').split('\t'))) for h in [open(samples).readline().rstrip('\n').split('\t')] for l in list(open(samples))[1:]]
row_of = {r['accession']: r['row'] or r['accession'] for r in sheet}
counts = collections.defaultdict(lambda: [0] * nbins)
for line in open('starts.tsv'):
    name, pos = line.split('\t')
    b = (int(pos) - start) // BIN
    if 0 <= b < nbins:
        counts[row_of[name.split('|', 1)[0]]][b] += 1
# a mean without its top and bottom tenth: at one read per 100 bp a median
# of whole counts moves in steps of an eighth
def trimmed_mean(values):
    v = sorted(values)
    k = len(v) // 10
    return statistics.fmean(v[k:len(v) - k])
lo, hi = (dup_start - start) // BIN + 1, (dup_end - start) // BIN
dup = range(lo, hi + 1)
flank = [b for b in range(nbins) if b < lo - 20 or b > hi + 20]
x = {}
for acc, c in counts.items():
    norm = statistics.median(c[b] for b in flank)
    x[acc] = [n / norm for n in c]
# each bin's depth relative to the accession's flanks, per copy that a first
# rough call gives it, median over accessions: what the bin draws of one copy
rough = {acc: max(1, round(statistics.median(v[b] for b in dup))) for acc, v in x.items()}
draw = [statistics.median(v[b] / (rough[acc] if b in dup else 1) for acc, v in x.items()) for b in range(nbins)]
kept = [b for b in range(nbins) if draw[b] > 0.4]
kflank = [b for b in kept if b in flank]
kdup = [b for b in kept if b in dup]
out = open('calls.tsv', 'w')
out.write('accession\tgroup\tbioproject\tsource\trun\treads_streamed\tflank_reads_per_kb\tratio\tcopies\n')
for acc in dict.fromkeys(row_of[r['accession']] for r in sheet):
    if acc not in x:
        continue
    members = [r for r in sheet if row_of[r['accession']] == acc]
    joined = lambda k: ', '.join(dict.fromkeys(r[k] for r in members))
    y = [x[acc][b] / draw[b] if draw[b] > 0 else 0 for b in range(nbins)]
    norm = trimmed_mean(y[b] for b in kflank)
    ratio = trimmed_mean(y[b] for b in kdup) / norm
    logs = ''.join(open(f"hits/{r['accession']}.log").read() for r in members)
    streamed = sum(int(n) for n in re.findall(r'mapped (\d+) sequences', logs))
    per_kb = statistics.median(counts[acc][b] for b in flank)
    out.write(f"{acc}\t{joined('group')}\t{joined('bioproject')}\t{joined('source')}\t{joined('run')}\t{streamed}\t{per_kb:g}\t{ratio:.2f}\t{round(ratio)}\n")
    with open(f'depth/{acc}.bedGraph', 'w') as bg:
        for b in kept:
            bg.write(f'{chrom}\t{start - 1 + b * BIN}\t{start - 1 + (b + 1) * BIN}\t{min(y[b] / norm, 5):.3f}\n')
print(f'{len(kept)} of {nbins} bins kept, {len(kdup)} in the duplication', file=sys.stderr)
PY
for bg in depth/*.bedGraph; do
  bedGraphToBigWig "$bg" sl4/SL4.0.chrom.sizes "${bg%.bedGraph}.bw"
  rm "$bg"
done
column -t -s $'\t' calls.tsv | sort -k9,9n -k8,8n

echo "== M9 per row: its reads in the alignments and in the scan"
# A is the derived allele (T on SlKLUH's strand), G the ancestral; a row
# with under two reads over M9 gets no call, and one with both alleles at
# 20 to 80 % reads both
samtools view all.bam "SL4.0ch03:$M9-$M9" >m9/alignments.sam
python3 -I - "$SAMPLES" "$M9" "$([ "$M9_SPOTS" -gt "$SPOTS" ] && echo scan)" <<'PY'
import collections, glob, os, re, sys
samples, m9, scanned = sys.argv[1], int(sys.argv[2]), sys.argv[3] == 'scan'
sheet = [dict(zip(h, l.rstrip('\n').split('\t'))) for h in [open(samples).readline().rstrip('\n').split('\t')] for l in list(open(samples))[1:]]
row_of = {r['accession']: r['row'] or r['accession'] for r in sheet}
reads = collections.defaultdict(collections.Counter)
for line in open('m9/alignments.sam'):
    f = line.split('\t')
    pos, q = int(f[3]), 0
    for n, op in re.findall(r'(\d+)([MIDNS=X])', f[5]):
        n = int(n)
        if op in 'M=X':
            if pos <= m9 < pos + n:
                if ord(f[10][q + m9 - pos]) - 33 >= 20:
                    reads[row_of[f[0].split('|', 1)[0]]][f[9][q + m9 - pos]] += 1
                break
            pos += n
            q += n
        elif op in 'IS':
            q += n
        else:
            pos += n
base_of = dict(l.split() for l in open('m9/kmers.tsv'))
for scan in glob.glob('m9/*.scan') if scanned else []:
    acc = os.path.basename(scan)[:-5]
    for line in open(scan):
        n, kmer = line.split()
        reads[row_of[acc]][base_of[kmer]] += int(n)
with open('m9.tsv', 'w') as out:
    out.write('accession\tderived_reads\tancestral_reads\tother_reads\tm9\n')
    for row in dict.fromkeys(row_of.values()):
        c = reads[row]
        a, g = c['A'], c['G']
        other = sum(c.values()) - a - g
        call = 'no call' if a + g < 2 else 'derived' if a >= 0.8 * (a + g) else 'ancestral' if g >= 0.8 * (a + g) else 'both'
        out.write(f'{row}\t{a}\t{g}\t{other}\t{call}\n')
PY

echo "== the duplication in Alonge 2020's Sniffles calls, for the rows among its 100"
# a DUP within 10 kb of each end of the duplication; an accession whose
# nanopore reads support one carries it there
[ -s sv100_fw32.vcf ] || {
  curl -fsSL "$SV100/variants/merged.ont.v1.0.vcf.gz" | gzip -dc |
    awk -F'\t' -v s="$DUP_START" -v e="$DUP_END" '/^#CHROM/ ||
      ($1 == "SL4.0ch03" && $8 ~ /SVTYPE=DUP/ && $2 > s - 10000 && $2 < s + 10000 && match($8, /;END=[0-9]+/) &&
       substr($8, RSTART + 5, RLENGTH - 5) > e - 10000 && substr($8, RSTART + 5, RLENGTH - 5) < e + 10000)' >sv100_fw32.vcf.part
  mv sv100_fw32.vcf.part sv100_fw32.vcf
}
python3 -I - <<'PY'
carriers, names = {}, []
for line in open('sv100_fw32.vcf'):
    f = line.rstrip('\n').split('\t')
    if line.startswith('#CHROM'):
        names = [n.split('.ont')[0] for n in f[9:]]
    else:
        vec = dict(x.split('=', 1) for x in f[7].split(';') if '=' in x)['SUPP_VEC']
        for n, v in zip(names, vec):
            carriers[n] = carriers.get(n, False) or v == '1'
calls = [l.rstrip('\n').split('\t') for l in list(open('calls.tsv'))[1:]]
with open('sv_check.tsv', 'w') as out:
    out.write('accession\tcopies\tsniffles_dup\tagree\n')
    for c in calls:
        if c[0] in carriers:
            out.write(f"{c[0]}\t{c[8]}\t{'yes' if carriers[c[0]] else 'no'}\t{'yes' if (int(c[8]) >= 2) == carriers[c[0]] else 'no'}\n")
rows = [l.split('\t') for l in list(open('sv_check.tsv'))[1:]]
print(f"{sum(r[3].strip() == 'yes' for r in rows)} of {len(rows)} rows agree with Sniffles")
PY

echo "== Lin 2014's 360 accessions, on SL2.40 chromosome 3 and lifted to SL4.0: M9 and diversity"
# the genotype matrix, one column per individual in 360_individual.list's
# order, '-' where an individual has no call; the SL2.50 merged VCF cannot
# tell a no-call from the reference, since it merges each individual's
# variant sites alone
mkdir -p lin360
cd lin360
for f in ch03.final.genotype.gz 360_individual.list; do
  [ -s "$f" ] || { curl -fsSL -o "$f.part" "$LIN/$f"; mv "$f.part" "$f"; }
done
[ -s SL2.40ch03.fa.fai ] || {
  curl -fsSL "$EFETCH?db=nuccore&id=CM001066.1&rettype=fasta" | sed '1s/.*/>SL2.40ch03/' >SL2.40ch03.fa.part
  mv SL2.40ch03.fa.part SL2.40ch03.fa
  samtools faidx SL2.40ch03.fa
}
# M9 on SL2.40: SlKLUH's ITAG2.3 start, 58,851,764 (Lin's Supplementary
# Table 10), plus 512
M9_SL240=58852276
[ "$(samtools faidx SL2.40ch03.fa "SL2.40ch03:$((M9_SL240 - 12))-$((M9_SL240 + 12))" | tail -n +2 | tr -d '\n' | tr a-z A-Z)" = "${m9_25mer^^}" ]

# SL2.40 onto SL4.0: minimap2's alignments of chromosome 3 as a chain
[ -s SL2.40_to_SL4.0.chain ] || {
  samtools faidx ../sl4/SL4.0.fa SL4.0ch03 >SL4.0ch03.fa
  minimap2 -t "$THREADS" -cx asm5 SL4.0ch03.fa SL2.40ch03.fa 2>/dev/null |
    python3 -I -c '
import re, sys
for n, line in enumerate(sys.stdin, 1):
    f = line.rstrip("\n").split("\t")
    q, qsize, qs, qe, strand, t, tsize, ts, te = f[0], int(f[1]), int(f[2]), int(f[3]), f[4], f[5], int(f[6]), int(f[7]), int(f[8])
    ops = [(int(k), op) for k, op in re.findall(r"(\d+)([MID])", next(x[5:] for x in f[12:] if x.startswith("cg:Z:")))]
    if strand == "-":
        ops.reverse()
        ts, te = tsize - te, tsize - ts
    print(f"chain {f[9]} {q} {qsize} + {qs} {qe} {t} {tsize} {strand} {ts} {te} {n}")
    size, gap_from, gap_to = 0, 0, 0
    for k, op in ops:
        if op == "M":
            if gap_from or gap_to:
                print(size, gap_from, gap_to)
                size, gap_from, gap_to = 0, 0, 0
            size += k
        elif op == "I":
            gap_from += k
        else:
            gap_to += k
    print(size)
    print()
' >SL2.40_to_SL4.0.chain
  rm SL4.0ch03.fa
}

# each site of the matrix lifted alone, then the matrix as a VCF on SL4.0;
# a site that lands on SL4.0's other strand is left out
[ -s ch03.vcf.gz ] || {
  gzip -dc ch03.final.genotype.gz | awk -v OFS='\t' '{ print "SL2.40ch03", $2 - 1, $2, $2, 0, "+" }' |
    liftOver /dev/stdin SL2.40_to_SL4.0.chain sites.sl4.bed /dev/null
  python3 -I - SL2.40ch03.fa 360_individual.list ch03.final.genotype.gz sites.sl4.bed ../sl4/SL4.0.chrom.sizes <<'PY' >ch03.vcf
import gzip, sys
seq = ''.join(l.strip() for l in open(sys.argv[1]) if not l.startswith('>')).upper()
names = [l.split()[2] for l in open(sys.argv[2])]
lifted = {int(f[3]): int(f[2]) for f in (l.split() for l in open(sys.argv[4])) if f[5] == '+'}
length = next(l.split()[1] for l in open(sys.argv[5]) if l.startswith('SL4.0ch03\t'))
iupac = {'R': 'AG', 'Y': 'CT', 'S': 'CG', 'W': 'AT', 'K': 'GT', 'M': 'AC'}
print(f'##fileformat=VCFv4.2\n##contig=<ID=SL4.0ch03,length={length}>\n##FORMAT=<ID=GT,Number=1,Type=String,Description="Genotype">')
print('#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\t' + '\t'.join(names))
for line in gzip.open(sys.argv[3], 'rt'):
    f = line.split()
    pos, calls = int(f[1]), f[2:]
    ref = seq[pos - 1]
    alleles = {b for c in calls if c != '-' for b in iupac.get(c, c)} - {ref}
    if pos not in lifted or len(alleles) != 1 or ref not in 'ACGT':
        continue
    alt = alleles.pop()
    het = next(k for k, v in iupac.items() if set(v) == {ref, alt})
    gt = {ref: '0/0', alt: '1/1', het: '0/1'}
    print(f'SL4.0ch03\t{lifted[pos]}\tSL2.40ch03:{pos}\t{ref}\t{alt}\t.\tPASS\t.\tGT\t' + '\t'.join(gt.get(c, './.') for c in calls))
PY
  { grep '^#' ch03.vcf; grep -v '^#' ch03.vcf | sort -k2,2n; } | bgzip >ch03.vcf.gz
  rm ch03.vcf sites.sl4.bed
  tabix -f -C -p vcf ch03.vcf.gz
}
for g in BIG PIM; do
  awk -F'\t' -v g="$g" '$2 == g { print $1 }' "$LIN_GROUPS" >"$g.txt"
  for w in 100000 10000; do
    [ -s "pi_${g}_$w.windowed.pi" ] || vcftools --gzvcf ch03.vcf.gz --keep "$g.txt" --window-pi "$w" --out "pi_${g}_$w" 2>/dev/null
  done
  [ -s "pi_$g.sites.pi" ] || vcftools --gzvcf ch03.vcf.gz --keep "$g.txt" --site-pi --out "pi_$g" 2>/dev/null
done

# log2 of big-fruited over pimpinellifolium π per window. A window where
# PIM holds fewer than 10 variant sites is left out, since its denominator
# rests on too few; a window with no BIG variant site reads zero diversity
# there, kept off minus infinity by 1e-6, about 1/270 of BIG's mean π over
# chromosome 3 (2.7e-4), which moves a BIG window at fw3.2's 2.3e-5 by
# under 0.1 log2. vcftools names its π column PI and its count N_VARIANTS
for w in 100000 10000; do
  awk -F'\t' -v OFS='\t' -v w="$w" '
    NR == FNR { if ($1 == "SL4.0ch03") len = $2; next }
    FNR == 1 { g++; for (i = 1; i <= NF; i++) { if ($i == "PI") c = i; if ($i == "N_VARIANTS") v = i }; next }
    { pi[g, $2] = $c; n[g, $2] = $v; seen[$2] }
    END {
      for (s in seen) {
        end = s - 1 + w > len ? len : s - 1 + w
        if (n[2, s] >= 10) print "SL4.0ch03", s - 1, end, log((pi[1, s] + 1e-6) / (pi[2, s] + 1e-6)) / log(2)
      }
    }' ../sl4/SL4.0.chrom.sizes "pi_BIG_$w.windowed.pi" "pi_PIM_$w.windowed.pi" | sort -k2,2n >"pi_ratio_$w.bedGraph"
  bedGraphToBigWig "pi_ratio_$w.bedGraph" ../sl4/SL4.0.chrom.sizes "../pi_ratio_$w.bw"
done
# a sweep spans the SL4.0 bases its every kilobase lifts to, leaving out a
# base that lifts more than the sweep's length from the others' median,
# since one whole lifts only where few chain breaks cross it
tail -n +2 "$LIN_SWEEPS" | awk -F'\t' -v OFS='\t' '{ for (p = $3; p < $4; p += 1000) print $2, p, p + 1, $1 }' |
  liftOver /dev/stdin SL2.40_to_SL4.0.chain /dev/stdout /dev/null |
  python3 -I -c '
import collections, statistics, sys
points = collections.defaultdict(list)
for line in sys.stdin:
    chrom, start, end, name = line.split()
    points[name].append(int(start))
sweeps = {l.split("\t")[0]: l.split("\t") for l in list(open(sys.argv[1]))[1:]}
for name, ps in points.items():
    mid, length = statistics.median(ps), int(sweeps[name][3]) - int(sweeps[name][2])
    kept = [p for p in ps if abs(p - mid) <= length]
    kind = "domestication" if name.startswith("DS") else "improvement"
    print("SL4.0ch03", min(kept), max(kept) + 1000, f"{name}_{kind}", sep="\t")
' "$LIN_SWEEPS" | sort -k2,2n >../lin360_sweeps.bed

# Chakrabarti's fragments A (SlKLUH's coding sequence) and B (its
# promoter), his SL2.40 coordinates lifted, and all of chromosome 3, as his
# BIG/PIM percentages: summed site π over the stretch. His 0 %, 3.9 % and
# 56.9 % come from Sanger reads of fragment A in 157 lines and B in 172, and
# for chromosome 3 from "10 accessions each" of SLL and SP (his Methods), so
# Lin's 360 reading 14.0 % over chromosome 3 compares two samplings, not two
# measurements of one.
python3 -I - "$M9_SL240" "$LIN_GROUPS" <<'PY' | tee check.tsv
import collections, gzip, math, sys
m9 = int(sys.argv[1])
def site_pi(g):
    pi = {}
    for line in list(open(f'pi_{g}.sites.pi'))[1:]:
        _, pos, v = line.split()
        if not math.isnan(float(v)):
            pi[int(pos)] = float(v)
    return pi
big, pim = site_pi('BIG'), site_pi('PIM')
print('stretch\tSL4.0\tpi_BIG\tpi_PIM\tBIG_over_PIM')
for name, s, e in [('fragment A', 59218814, 59219447), ('fragment B', 59220239, 59220744), ('chromosome 3', 1, 10**9)]:
    b = sum(v for p, v in big.items() if s <= p <= e)
    q = sum(v for p, v in pim.items() if s <= p <= e)
    print(f'{name}\t{s}-{e}\t{b:.3f}\t{q:.3f}\t{b / q:.1%}')
meta = {l.split('\t')[0]: l.rstrip('\n').split('\t') for l in list(open(sys.argv[2]))[1:]}
names = [l.split()[2] for l in open('360_individual.list')]
calls = next(l.split()[2:] for l in gzip.open('ch03.final.genotype.gz', 'rt') if int(l.split()[1]) == m9)
mes = {'Mexico', 'Guatemala', 'Honduras', 'EL SALVADOR', 'Costa Rica'}
# Lin's groups in the order wild to big-fruited, PIM and CER split by origin
# and BIG by category; his F1s and his wild bucket of other species leave,
# as does a split one individual makes
order = [
    ('PIM', 'Peru'), ('PIM', 'Ecuador'), ('PIM', 'Mesoamerica'), ('PIM', 'other origin'),
    ('CER', 'Peru'), ('CER', 'Ecuador'), ('CER', 'Mesoamerica'), ('CER', 'other origin'),
    ('BIG', 'landrace'), ('BIG', 'vintage'), ('BIG', 'modern'), ('BIG', 'other category'),
]
def bucket(m):
    group, category, origin = m[1], m[2], m[3]
    return (
        (group, 'landrace' if 'Landrace' in category or 'Latin' in category else 'vintage' if 'Vintage' in category else 'modern' if 'Modern' in category else 'other category')
        if group == 'BIG'
        else (group, 'Ecuador' if origin == 'Ecuador' else 'Peru' if origin == 'Peru' else 'Mesoamerica' if origin in mes else 'other origin')
    )
tally = collections.defaultdict(collections.Counter)
with open('m9_lin360.tsv', 'w') as out:
    out.write('individual\tgroup\tm9\n')
    for name, c in zip(names, calls):
        out.write(f"{name}\t{meta[name][1]}\t{dict(A='derived', G='ancestral', R='both').get(c, 'no call')}\n")
        tally[bucket(meta[name])][c] += 1
with open('m9_by_group.tsv', 'w') as out:
    out.write("lin_group\tsplit\tcalled\tderived_allele_frequency\n")
    for k in order:
        c = tally[k]
        n = c['A'] + c['G'] + c['R']
        if n > 1:
            out.write(f"{k[0]}\t{k[1]}\t{n}\t{(2 * c['A'] + c['R']) / (2 * n):.2f}\n")
PY
echo "Lin's 360 in Lin's groups: M9's derived allele rises from wild to big-fruited"
column -t -s $'\t' m9_by_group.tsv
cd ..

if [ -n "$EXPR" ]; then
  echo "== apex 3' RNA-seq on the genes in and beside the duplication"
  # QuantSeq reads pile at the 3' end, which ITAG4.0 often draws short, so
  # each gene reaches 500 bp past it. The reads lie on the transcript's
  # strand (SlKLUH, on the minus strand, draws none on the plus), so a gene
  # counts only reads on its own strand: Solyc03g114920's reach overlaps
  # Solyc03g114915, on the other strand, which unstranded counted
  # Solyc03g114920's reads as its own
  awk -F'\t' -v OFS='\t' '$1 == "SL4.0ch03" && $3 == "gene" && $4 < 59265000 && $5 > 59190000 {
      match($9, /Solyc03g[0-9]+/); g = substr($9, RSTART, RLENGTH)
      if ($7 == "+") $5 += 500; else $4 -= 500
      print g, $1 ":" $4 "-" $5, $7 }' sl4/ITAG4.0_gene_models.gff >expression.genes.tsv
  while read -r run accession; do
    printf '%s\t%s\t%s' "$run" "$accession" "$(cat "$EXPR/reads/$run.mapped")"
    while read -r _ region strand; do
      if [ "$strand" = + ]; then strand_flags=(-F 0x914); else strand_flags=(-F 0x904 -f 0x10); fi
      printf '\t%s' "$(samtools view -c -q 10 "${strand_flags[@]}" "$EXPR/reads/$run.sl4window.bam" "$region")"
    done <expression.genes.tsv
    echo
  done <"$EXPR/reads/apex_runs.tsv" >expression.runs.tsv
  python3 -I - <<'PY'
import statistics
genes = [l.split()[0] for l in open('expression.genes.tsv')]
runs = {}
for line in open('expression.runs.tsv'):
    run, accession, mapped, *counts = line.split()
    # a replicate under a million reads is a failed library
    if int(mapped) >= 1_000_000:
        runs.setdefault(accession, []).append([int(c) * 1e6 / int(mapped) for c in counts])
with open('expression.tsv', 'w') as out:
    out.write('accession\treplicates\t' + '\t'.join(f'{g}_cpm' for g in genes) + '\n')
    for accession, reps in sorted(runs.items()):
        med = [statistics.median(r[i] for r in reps) for i in range(len(genes))]
        out.write(f'{accession}\t{len(reps)}\t' + '\t'.join(f'{m:.1f}' for m in med) + '\n')
PY
  column -t expression.tsv
fi

echo "== config.json"
python3 -I - "$SAMPLES" <<'PY'
import json, os, sys
calls = [dict(zip(h, l.rstrip('\n').split('\t'))) for h in [open('calls.tsv').readline().rstrip('\n').split('\t')] for l in list(open('calls.tsv'))[1:]]
# groups wild to big-fruited, most copies first within each, so each group
# opens dark after the last one's pale one-copy rows; the display draws no
# gap between groups
calls.sort(key=lambda c: (['SP', 'SLC', 'SLL'].index(c['group']), -int(c['copies']), -float(c['ratio'])))
table = lambda path: [l.rstrip('\n').split('\t') for l in list(open(path))[1:]]
m9 = {r[0]: r for r in table('m9.tsv')}
m9_lin = {r[0]: r[2] for r in table('lin360/m9_lin360.tsv')}
sniffles = {r[0]: r[2] for r in table('sv_check.tsv')}
sheet = table(sys.argv[1])
lin_ids = {}
for r in sheet:
    if r[7]:
        lin_ids.setdefault(r[6] or r[0], []).append(r[7])
expression = {}
if os.path.exists('expression.tsv'):
    rows = [l.rstrip('\n').split('\t') for l in open('expression.tsv')]
    k = rows[0].index('Solyc03g114940_cpm')
    expression = {r[0]: r[k] for r in rows[1:]}
copy_color = {1: '#84b9f3', 2: '#2370cd', 3: '#0e3d7e'}
def m9_reads(acc):
    _, a, g, *_ = m9[acc]
    return ' '.join(f'{n}{b}' for b, n in (('A', a), ('G', g)) if n != '0') or 'none'
lanes = ['SL4.0', 'M82_MAS2.0', 'SollycM82', 'M82_GCA_040143505', 'M82_GCA_057925105']
lane_label = {
    'M82_MAS2.0': 'M82 MAS2.0 (Alonge 2020, nanopore; one copy assembled, Alonge reports two)',
    'SollycM82': 'M82 SollycM82 v1.0 (Alonge 2022, HiFi; one copy assembled)',
    'M82_GCA_040143505': 'M82 GCA_040143505.1 (fw3.2 on the sequence labelled chromosome 7)',
    'M82_GCA_057925105': 'M82 GCA_057925105.1 (Shi 2026, BioProject PRJNA1201608)',
}
copies = {n: [l.split('\t') for l in open(f'lanes/{n}.copies.bed')] for n in lanes}
# every lane spans the same bases, so a copy is as wide on each
def span(n, half=170000):
    seq = copies[n][0][0]
    mid = (int(copies[n][0][1]) + int(copies[n][-1][2])) // 2
    return f'{seq}:{mid - half}-{mid + half}'
config = {
    'assemblies': [
        {
            'name': 'SL4.0',
            'displayName': 'Heinz 1706 (SL4.0)',
            'sequence': {
                'type': 'ReferenceSequenceTrack',
                'trackId': 'SL4.0-ReferenceSequenceTrack',
                'adapter': {'type': 'BgzipFastaAdapter', 'uri': 'SL4.0.fa.gz'},
            },
        },
        *[
            {
                'name': n,
                'displayName': lane_label[n],
                'sequence': {
                    'type': 'ReferenceSequenceTrack',
                    'trackId': f'{n}-ReferenceSequenceTrack',
                    'adapter': {'type': 'ChromSizesAdapter', 'uri': f'lanes/{n}.chrom.sizes'},
                },
            }
            for n in lanes[1:]
        ],
    ],
    'tracks': [
        {
            'type': 'FeatureTrack',
            'trackId': 'SL4.0-ITAG4.0',
            'name': 'ITAG4.0 genes',
            'assemblyNames': ['SL4.0'],
            'adapter': {'type': 'Gff3TabixAdapter', 'uri': 'ITAG4.0.gff3.gz', 'csi': True},
        },
        *[
            {
                'type': 'FeatureTrack',
                'trackId': f'{n}-fw32_copies',
                'name': 'fw3.2 duplication copies as assembled',
                'description': 'Each alignment of the SL4.0 duplication unit (90 % of it at 99 % identity) to this assembly. M82 short-read depth reads 2.90 copies per haplotype; Alonge 2020 reports two.',
                'assemblyNames': [n],
                'adapter': {'type': 'BedAdapter', 'uri': f'lanes/{n}.copies.bed'},
                'displays': [
                    {'type': 'LinearBasicDisplay', 'displayId': f'{n}-fw32_copies-LinearBasicDisplay', 'height': 45}
                ],
            }
            for n in lanes
        ],
        {
            'type': 'SyntenyTrack',
            'trackId': 'tomato_fw32_m82_lanes',
            'name': 'fw3.2 in Heinz 1706 and four M82 assemblies, each against the next (minimap2)',
            'assemblyNames': lanes,
            'adapter': {
                'type': 'PAFAdapter',
                'uri': 'lanes/fw32_m82.paf',
                'assemblyNames': lanes,
                'assemblyNameToPanSN': {n: f'{n}#1' for n in lanes},
            },
        },
        {
            'type': 'MultiQuantitativeTrack',
            'trackId': 'SL4.0-fw32_depth',
            'name': 'Short-read depth at fw3.2 over each accession\'s flanks: copies per haplotype',
            'description': (
                'One row per accession, its reads per 1 kb bin over its own flanks, grouped S. pimpinellifolium (SP), '
                'S. l. cerasiforme (SLC) and S. l. lycopersicum (SLL), most copies first in each. The subtitle gives the '
                'depth ratio over the duplication and the reads over M9 per allele (A derived, G ancestral; 64A is 64 reads of A); the M9 '
                'column calls a row from two reads or more.'
            ),
            'assemblyNames': ['SL4.0'],
            'adapter': {
                'type': 'MultiWiggleAdapter',
                'subadapters': [
                    {
                        'type': 'BigWigAdapter',
                        'name': c['accession'],
                        'color': copy_color.get(min(int(c['copies']), 3), '#999999'),
                        'copies': f"{c['copies']} cop{'y' if c['copies'] == '1' else 'ies'} ({c['ratio']})",
                        'reads': f"{c['ratio']}, M9 {m9_reads(c['accession'])}",
                        'species': c['group'],
                        'M9': m9[c['accession']][4],
                        'M9_derived_reads': m9[c['accession']][1],
                        'M9_ancestral_reads': m9[c['accession']][2],
                        **({'M9_lin2014': ', '.join(f'{m9_lin[i]} ({i})' for i in lin_ids[c['accession']])} if c['accession'] in lin_ids else {}),
                        **({'dup_sniffles_alonge2020': sniffles[c['accession']]} if c['accession'] in sniffles else {}),
                        'study': c['source'],
                        **({'slkluh_apex_cpm': expression[c['accession']]} if c['accession'] in expression else {}),
                        'bigWigLocation': {'uri': f"depth/{c['accession']}.bw"},
                    }
                    for c in calls
                ],
            },
            'displays': [
                {
                    'type': 'LinearWiggleDisplay',
                    'displayId': 'SL4.0-fw32_depth-LinearWiggleDisplay',
                    'height': 18 * len(calls),
                    'mark': 'bar',
                    'encoding': {'y': {'scale': {'domainMin': 0, 'domainMax': 4}, 'rules': [1, 2, 3]}},
                    'rows': {
                        'field': 'source',
                        'subtitle': 'reads',
                        'annotations': [
                            {
                                'field': 'species',
                                'scale': {'domain': ['SP', 'SLC', 'SLL'], 'range': ['#1b9e77', '#e6ab02', '#8c510a']},
                                'legend': {'title': 'Group'},
                            },
                            {
                                'field': 'M9',
                                'scale': {
                                    'domain': ['ancestral', 'derived', 'both'],
                                    'range': ['#bdbdbd', '#d01c8b', '#f1b6da'],
                                    'unknown': '',
                                },
                                'legend': {'title': 'M9 promoter SNP'},
                            },
                        ],
                    },
                }
            ],
        },
        *[
            {
                'type': 'QuantitativeTrack',
                'trackId': f'SL4.0-lin360_pi_ratio_{w}',
                'name': f'Nucleotide diversity, big-fruited over S. pimpinellifolium (Lin 2014, log2, {w // 1000} kb windows)',
                'description': (
                    "log2 of π in Lin 2014's big-fruited S. lycopersicum (BIG, 168) over his S. pimpinellifolium (PIM, 53), "
                    'from his SL2.40 chromosome 3 genotype matrix lifted to SL4.0. A window where PIM holds fewer than 10 '
                    'variant sites is left blank; BIG takes a pseudocount of 1e-6, about 1/270 of its chromosome 3 mean, '
                    'so a window with no BIG variant reads below the axis floor of -6.'
                ),
                'assemblyNames': ['SL4.0'],
                'adapter': {'type': 'BigWigAdapter', 'uri': f'pi_ratio_{w}.bw'},
                'displayDefaults': {
                    'mark': 'bar',
                    'encoding': {
                        'color': {
                            'field': 'score',
                            'scale': {
                                'type': 'threshold',
                                'domain': [0],
                                'range': ['#542788', '#9e9e9e'],
                                'names': ['big-fruited lower', 'big-fruited higher'],
                            },
                            'legend': {'title': 'π, BIG vs PIM'},
                        },
                        'y': {'scale': {'domainMin': -6, 'domainMax': 2}, 'axis': {'title': 'log2 π ratio'}},
                    },
                },
            }
            for w in (100000, 10000)
        ],
        {
            'type': 'FeatureTrack',
            'trackId': 'SL4.0-lin360_sweeps',
            'name': 'Domestication and improvement sweeps (Lin 2014, Supplementary Tables 7 and 8)',
            'assemblyNames': ['SL4.0'],
            'adapter': {'type': 'BedAdapter', 'uri': 'lin360_sweeps.bed'},
        },
    ],
    'defaultSession': {
        'name': 'fw3.2: assemblies disagree, reads decide',
        'views': [
            {
                'type': 'LinearSyntenyView',
                'views': [{'assembly': n, 'loc': span(n), 'tracks': [f'{n}-fw32_copies']} for n in lanes],
                'tracks': ['tomato_fw32_m82_lanes'],
                'levelHeights': [70] * (len(lanes) - 1),
            },
            {
                'type': 'LinearGenomeView',
                'assembly': 'SL4.0',
                'loc': 'SL4.0ch03:59,150,001-59,315,000',
                'tracks': ['SL4.0-ITAG4.0', 'SL4.0-lin360_pi_ratio_10000', 'SL4.0-fw32_depth'],
            },
            {
                'type': 'LinearGenomeView',
                'assembly': 'SL4.0',
                'loc': 'SL4.0ch03',
                'tracks': ['SL4.0-lin360_sweeps', 'SL4.0-lin360_pi_ratio_100000'],
            },
        ],
    },
}
with open('config.json', 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
PY

echo "Wrote $(pwd)/calls.tsv, m9.tsv, depth/, lanes/ and lin360/"
