#!/usr/bin/env bash
#
# Read evidence for the POLLED alleles on one bosTau9 window, as sample rows
# under the cattle pangenome tutorial's graph and lanes: the alleles that an
# assembly cannot show (a collapsed assembly folds the Friesian duplication's
# two near-identical copies into one) shown by the reads that resolve them.
# The alleles as Upadhyay et al. 2025 write them on ARS-UCD1.3, OMIA
# 000483-9913; the reads here put the Friesian joins at the same positions on
# bosTau9 (ARS-UCD1.2):
#
#   Pc  Celtic    g.[2429326_2429335del;2429109_2429320dupins]
#                 (Medugorac et al. 2012)
#   Pf  Friesian  g.2629116_2709243dup, 80,128 bp (Rothammer et al. 2014)
#
# The Guarani and Mongolian alleles are left out: no animal here carries
# them, so a call of either would have no positive control.
#
# Two kinds of reads, and five steps:
#
#   panel       every animal of the Swiss Comparative Bovine Resequencing
#               panels (PRJEB18113, PRJEB83441; Bern), which ENA serves as BAM
#               with a BAI against ARS-UCD1.2, so each animal's window is a
#               range request, not a download.
#   calls       each animal's GC-corrected copy number per 5 kb from depth, and
#               a genotype per allele from the reads that cross its junctions.
#   haplotypes  the calls step's short set of animals (every carrier, ten
#               non-carriers per breed) over 2 Mb: SNPs called with bcftools,
#               phased by Beagle 5, written once at the BovineSNP50 chip's
#               markers and once at every SNP. Medugorac et al. 2012 (Fig. 1b,
#               an asshom association plot) found nine chip markers homozygous
#               in all 162 homozygous-polled cases, and write that the most
#               common haplotype there, AGACAAGGA, was in all but one case
#               animal and that the horned sires they sequenced were
#               homozygous for it too. That it is bosTau9's reference
#               haplotype is our finding, not the paper's.
#   long        the two Nanopore trios of Upadhyay et al. 2025 (PRJEB98370).
#               In each a horned calf was born to a homozygous-polled parent
#               and a p/p one (the paper gives the p/p parents' genotypes, not
#               their phenotypes). The Holstein-Friesian sire HF964 (Pf/Pf)
#               passed HF962 a chromosome lacking exactly 80,128 bp, under the
#               paper's hypothesis H3 or H4; only under H4 is that one whole
#               copy of the duplication. The Fleckvieh dam FV2822 (Pc/Pf, in
#               trans) passed FV2823 a recombinant chromosome carrying neither
#               allele; the paper puts the crossover inside the segment at
#               2,694,883, about 14 kb before its distal end at 2,709,243, on a
#               Clair3 SNP read in 1 of 10 reads (its Table S3) that
#               sequencing its PCR product did not validate. Nothing here
#               places that crossover. ENA has only FASTQ, so the reads stream through minimap2
#               against 700 kb around the window and only the hits are kept,
#               then realigned to the whole genome so a read from elsewhere
#               cannot pile onto the locus.
#   trios       the Nanopore animals' depth across the duplication.
#
# Breed is ENA's sample title. Neither panel records an animal's horns, so
# `breed_horns` is the breed's standard, not the animal's.
#
# Requires: curl, python3, samtools (1.16 or later) and bgzip and tabix
#           (htslib), minimap2, pigz; for haplotypes also bcftools, beagle,
#           unzip and python3 with scipy; for LONG_FROM=sra also fastq-dump
#           (sra-tools) and 21 to 53 GB of disk for one run's .sra
# Usage:    bash build_bovine_polled_reads.sh [outdir]
#           STEPS="panel calls haplotypes long trios" (the default) picks
#           some; SAMPLES="HF964 HF962" limits the long step to those;
#           LONG_FROM=sra takes the Nanopore reads from NCBI's copy;
#           LONG_PARTIAL=1 keeps the reads a Nanopore stream gave before it
#           failed (a range ENA never delivers, a gzip CRC error) rather than
#           stopping the build
#
# Your own animals: add BAM URLs with a BAI to short/panel.tsv (run, sample,
# breed, project, bam), or Nanopore FASTQ to LONG_READS.
#
# Declined for want of public data: genome-wide runs of homozygosity (no
# genome-wide VCF for the panel) and a QTLdb or chip polled-GWAS layer (no
# public genotypes with phenotypes).

set -euo pipefail

OUT="${1:-bovine_polled_reads}"
THREADS="${THREADS:-8}"
JOBS="${JOBS:-8}"
STEPS="${STEPS:-panel calls haplotypes long trios}"
SAMPLES="${SAMPLES:-}"
LONG_FROM="${LONG_FROM:-ena}"
LONG_PARTIAL="${LONG_PARTIAL:-}"

for tool in curl python3 samtools bgzip tabix minimap2 pigz; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
if [[ " $STEPS " == *" haplotypes "* ]]; then
  for tool in bcftools beagle unzip; do
    command -v "$tool" >/dev/null 2>&1 || {
      echo "error: the haplotypes step needs '$tool' on PATH" >&2
      exit 1
    }
  done
  python3 -c 'import scipy' 2>/dev/null || {
    echo "error: the haplotypes step needs python3 with scipy" >&2
    exit 1
  }
fi
if [ "$LONG_FROM" = sra ] && ! command -v fastq-dump >/dev/null 2>&1; then
  echo "error: LONG_FROM=sra needs 'fastq-dump' (sra-tools) on PATH" >&2
  exit 1
fi

mkdir -p "$OUT"/{short/runs,short/bam,long/bam,long/tmp}
cd "$OUT"

WINDOW=chr1:2380001-2760000
# about 1 Mb either side of the locus, for the haplotypes
WIDE=chr1:1570001-3570000
UCSC=https://genome-browser.s3.amazonaws.com/goldenPath/bosTau9/bigZips/bosTau9.fa.gz
ENA_RUNS="https://www.ebi.ac.uk/ena/portal/api/filereport?result=read_run&format=tsv&limit=0&fields=run_accession,sample_alias,sample_title,submitted_ftp,submitted_format"
SHORT_PROJECTS="PRJEB18113 PRJEB83441"
SNP50=https://support.illumina.com/content/dam/illumina-support/documents/downloads/productfiles/bovinesnp50/v3/bovinesnp50-v3-a2-manifest-file-csv.zip

# sample, sire/dam/calf, trio, the paper's genotype, FASTQ. HF963's hosted
# reads came from a whole-run stream whose gzip ended in a CRC error, kept as
# LONG_PARTIAL=1 keeps them: flank depth 9.4, the paper's 9.68 genome-wide
LONG_READS=$(
  cat <<EOF
HF964	sire	Holstein-Friesian	Pf/Pf	ERR15686437/HF964_rlen_lt256.fastq.gz
HF963	dam	Holstein-Friesian	p/p	ERR15686424/HF963_rlen_lt256.fastq.gz
HF962	calf	Holstein-Friesian	p/p	ERR15686434/HF962_rlen_lt256.fastq.gz
FV2831	sire	Fleckvieh	p/p	ERR15682125/FV2831_rlen_lt256.fastq.gz
FV2822	dam	Fleckvieh	Pf/Pc	ERR15684911/FV2822_rlen_lt256.fastq.gz
FV2823	calf	Fleckvieh	p/p	ERR15685782/FV2823_rlen_lt256.fastq.gz
EOF
)
ENA_FTP=ftp.sra.ebi.ac.uk/vol1/run/ERR156

# horns by breed standard: polled, horned, or both where polled lines exist
# (Brown Swiss: a few animals here carry the Celtic allele, from the polled
# lines bred in by crossing)
BREED_HORNS=$(
  cat <<EOF
Angus	polled
Galloway	polled
White Galloway	polled
Australian Lowline	polled
Holstein	both
Simmental	both
Swiss Fleckvieh	both
Fleckvieh	both
Limousin	both
Charolais	both
Hereford	both
Salers	both
Shorthorn	both
Jersey	both
Stabiliser	both
South Devon	both
Draughtmaster	both
Brown Swiss	both
Original Braunvieh	horned
Highland	horned
Chianina	horned
Romagnola	horned
Marchigiana	horned
Piemontese	horned
Eringer	horned
Evolène	horned
Tyrolean Grey	horned
Grey cattle	horned
Rendena	horned
Wagyu	horned
Hinterwalder	horned
Vorderwalder	horned
Pinzgauer	horned
Tuxer	horned
Tux-Zillertal	horned
Ennstaler Bergscheck	horned
Angler	horned
Danish Red Dairy	horned
Normande	horned
Belgian Blue	horned
Cika	horned
Nelore	horned
EOF
)

echo "== bosTau9"
if [ ! -s bosTau9.fa.gz.fai ]; then
  curl -fsSL "$UCSC" | gzip -dc | bgzip -@ "$THREADS" >bosTau9.fa.gz
  samtools faidx bosTau9.fa.gz
fi
cut -f1,2 bosTau9.fa.gz.fai >bosTau9.chrom.sizes

# ENA's https refuses bursts of connections, so a fetch from ENA that fails
# retries, every other time over ftp; a URL with its scheme is fetched as is
proto() { if [ $(($1 % 2)) = 1 ]; then echo https; else echo ftp; fi; }
scheme() { if [[ $1 == *://* ]]; then echo "$1"; else echo "$(proto "$2")://$1"; fi; }

# NCBI keeps the submitted FASTQ of an ENA run in its AWS bucket, which serves
# a connection about ten times faster than ENA: the run's file of that name
# there, or ENA's path when NCBI has none. The locator answers a burst with a
# page that is not JSON, so it is asked again
locate() {
  local run=$1 path=$2 try
  for try in 1 2 3 4 5 6; do
    curl -fsS --retry 5 "https://www.ncbi.nlm.nih.gov/Traces/sdl/2/retrieve?acc=$run&location=s3.us-east-1" |
      python3 -I -c '
import json, sys
name = sys.argv[1].rsplit("/", 1)[-1]
links = [loc["link"] for r in json.load(sys.stdin)["result"] for f in r.get("files", [])
         if f["name"] == name for loc in f["locations"]]
print(links[0] if links else sys.argv[1])
' "$path" 2>/dev/null && return 0
    sleep $((try * 10))
  done
  echo "$path"
}

fetch_range() {
  local url=$1 from=$2 to=$3 out=$4 try
  for try in 1 2 3 4 5 6 7 8 9 10; do
    if curl -fsS --connect-timeout 30 -r "$from-$to" -o "$out" "$(scheme "$url" "$try")" &&
      [ "$(stat -c %s "$out")" -eq $((to - from + 1)) ]; then
      return 0
    fi
    sleep $((try * 15))
  done
  echo "error: $url bytes $from-$to failed ten times" >&2
  return 1
}
export -f proto scheme fetch_range

# A FASTQ in 256 MB ranges, eight fetched at once (one connection to ENA
# runs well under 1 MB/s, to AWS about 6 MB/s; ENA throttles past eight) and
# at most eight held ahead of the one being read, each deleted once read: a dropped connection costs a range, not the file, and
# no FASTQ is ever kept whole
stream() {
  local url=$1 dir=$2 chunk=$((1 << 28)) size n i
  mkdir -p "$dir"
  local try
  for try in 1 2 3 4 5 6 7 8 9 10; do
    size=$(curl -fsSIL --connect-timeout 30 "$(scheme "$url" "$try")" | tr -d '\r' | awk 'tolower($1) == "content-length:" { n = $2 } END { print n }') || true
    [ -n "$size" ] && break
    sleep $((try * 15))
  done
  [ -n "$size" ] || {
    echo "error: no size for $url" >&2
    return 1
  }
  n=$(((size + chunk - 1) / chunk))
  for ((i = 0; i < n; i++)); do echo "$i"; done |
    xargs -P 8 -I{} bash -c '
      while [ "$(ls "$0" | grep -c "\.part$")" -gt 8 ]; do sleep 10; done
      from=$(({} * $1)); to=$((from + $1 - 1)); [ $to -ge $2 ] && to=$(($2 - 1))
      fetch_range "$3" $from $to "$0/{}.part" && touch "$0/{}.done"
    ' "$dir" "$chunk" "$size" "$url" &
  local fetcher=$!
  for ((i = 0; i < n; i++)); do
    until [ -e "$dir/$i.done" ]; do
      kill -0 "$fetcher" 2>/dev/null || [ -e "$dir/$i.done" ] || {
        if [ -n "${LONG_PARTIAL:-}" ]; then
          echo "warning: range $i of $url never arrived; keeping the reads in its first $((i * chunk)) bytes (LONG_PARTIAL)" >&2
          return 0
        fi
        echo "error: range $i of $url never arrived" >&2
        return 1
      }
      sleep 5
    done
    cat "$dir/$i.part"
    rm -f "$dir/$i.part" "$dir/$i.done"
  done
  wait "$fetcher"
}

# A FASTQ whose stream failed: its whole records, the last one dropped if cut
# inside
whole_records() {
  awk 'NR % 4 == 1 { h = $0 } NR % 4 == 2 { s = $0 } NR % 4 == 3 { p = $0 }
    NR % 4 == 0 && length($0) == length(s) { print h; print s; print p; print }'
}

# NCBI's own copy of a run, its .sra object, in 256 MB ranges eight at once,
# joined as they arrive and dumped to FASTQ. A run whose submitted FASTQ NCBI
# does not hold comes this way about five times faster than from ENA, when
# ENA is slow. It needs fastq-dump and room for the whole .sra and 2 GB of
# ranges: 21 GB for HF963 and 26 GB for FV2822, the two runs whose FASTQ NCBI
# lacks, and up to 53 GB for the others
sra_fastq() {
  local run=$1 dir=$2 chunk=$((1 << 28)) url size n i try
  mkdir -p "$dir"
  for try in 1 2 3 4 5 6; do
    url=$(curl -fsS --retry 5 "https://www.ncbi.nlm.nih.gov/Traces/sdl/2/retrieve?acc=$run&location=s3.us-east-1" |
      python3 -I -c '
import json, sys
links = [loc["link"] for r in json.load(sys.stdin)["result"] for f in r.get("files", [])
         if f["type"] == "sra" for loc in f["locations"]]
print(links[0] if links else "")
' 2>/dev/null) && break
    sleep $((try * 10))
  done
  [ -n "$url" ] || {
    echo "error: NCBI's locator names no .sra for $run; leave LONG_FROM unset to stream it from ENA" >&2
    return 1
  }
  for try in 1 2 3 4 5 6; do
    size=$(curl -fsSIL --connect-timeout 30 "$url" | tr -d '\r' | awk 'tolower($1) == "content-length:" { n = $2 } END { print n }') || true
    [ -n "$size" ] && break
    sleep $((try * 15))
  done
  [ -n "$size" ] || {
    echo "error: no size for $url" >&2
    return 1
  }
  n=$(((size + chunk - 1) / chunk))
  if [ ! -s "$dir/$run.sra" ]; then
    for ((i = 0; i < n; i++)); do echo "$i"; done |
      xargs -P 8 -I{} bash -c '
        from=$(({} * $1)); to=$((from + $1 - 1)); [ $to -ge $2 ] && to=$(($2 - 1))
        fetch_range "$3" $from $to "$0/{}.part" && touch "$0/{}.done"
      ' "$dir" "$chunk" "$size" "$url" &
    local fetcher=$!
    for ((i = 0; i < n; i++)); do
      until [ -e "$dir/$i.done" ]; do
        kill -0 "$fetcher" 2>/dev/null || [ -e "$dir/$i.done" ] || return 1
        sleep 5
      done
      cat "$dir/$i.part" >>"$dir/$run.sra.tmp"
      rm -f "$dir/$i.part" "$dir/$i.done"
    done
    wait "$fetcher"
    mv "$dir/$run.sra.tmp" "$dir/$run.sra"
  fi
  fastq-dump --stdout "$dir/$run.sra"
}

# One run's reads over a region, by range request: ARS-UCD1.2 names
# chromosomes 1 to 29 and X, and bosTau9 prefixes chr
slice_run() {
  # bash -c does not inherit it, and a killed tool's partial output would be kept
  set -euo pipefail
  local run=$1 url=$2 region=$3 dir=$4 out=$4/$1.bam try p
  [ -s "$out" ] && return 0
  for try in 1 2 3 4 5 6; do
    p=$(proto "$try")
    if samtools view -b -o "$out.tmp" -X "$p://$url" "$p://$url.bai" "$region" 2>/dev/null; then
      samtools view -H "$out.tmp" | sed -E 's/\tSN:([0-9]+|X|Y)\t/\tSN:chr\1\t/; s/\tSN:MT\t/\tSN:chrM\t/' >"$out.hdr"
      samtools reheader "$out.hdr" "$out.tmp" >"$out.part"
      mv "$out.part" "$out"
      rm -f "$out.tmp" "$out.hdr" "$(basename "$url").bai"
      return 0
    fi
    sleep $((try * 20))
  done
  echo "  $run: failed, left out" >&2
}
export -f slice_run

# An animal's runs merged into one BAM. A few of the panel's older runs are
# aligned to UMD3.1 (a chr1 of 158,337,067 bp named Chr1), where the window is
# somewhere else, so they are left out
merge_runs() {
  local sample=$1 table=$2 dir=$3 bam=$3/bam/$1.bam
  local -a runs
  [ -s "$bam.csi" ] && return 0
  mapfile -t runs < <(awk -F'\t' -v s="$sample" -v d="$dir" '$2 == s { print d "/runs/" $1 ".bam" }' "$table" | while read -r f; do
    [ -s "$f" ] && samtools view -H "$f" | grep -qP '^@SQ\tSN:chr1\tLN:158534110\b' && echo "$f"
  done)
  [ "${#runs[@]}" -gt 0 ] || return 0
  if [ "${#runs[@]}" -eq 1 ]; then cp "${runs[0]}" "$bam"; else samtools merge -f -o "$bam" "${runs[@]}"; fi
  samtools index -c "$bam"
}

if [[ " $STEPS " == *" panel "* ]]; then
  echo "== the short-read panel"
  if [ ! -s short/panel.tsv ]; then
    for project in $SHORT_PROJECTS; do
      curl -fsS --retry 5 "$ENA_RUNS&accession=$project" |
        LC_ALL=C awk -F'\t' -v p="$project" 'NR > 1 && $5 == "BAM;BAI" {
          split($4, f, ";"); title = $3 ~ /^(RM|ER|PMT)[0-9]+$/ ? "unknown" : $3
          alias = $2; gsub(/[\200-\377]/, "", alias)
          print $1, alias, title, p, f[1] }' OFS='\t'
    done >short/panel.tsv.tmp
    mv short/panel.tsv.tmp short/panel.tsv
  fi
  echo "  $(wc -l <short/panel.tsv) runs, $(cut -f2 short/panel.tsv | sort -u | wc -l) animals"

  echo "== each run's window, by range request"
  cut -f1,5 short/panel.tsv | xargs -r -P "$JOBS" -L 1 bash -c 'slice_run "$1" "$2" "$0" short/runs' 1:2380001-2760000

  echo "== one BAM per animal"
  cut -f2 short/panel.tsv | sort -u | while read -r sample; do merge_runs "$sample" short/panel.tsv short; done
fi

if [[ " $STEPS " == *" calls "* ]]; then
  echo "== depth and junction reads per animal"
  samtools faidx bosTau9.fa.gz "$WINDOW" >short/window.fa
  python3 -I - "$WINDOW" <<'PY' >short/evidence.tsv.tmp
import re
import subprocess
import sys
from pathlib import Path

region = sys.argv[1]
start, end = (int(x) for x in region.split(':')[1].split('-'))
BIN = 1000
nbins = (end - start + 1) // BIN

# Each junction at the one position the reads put it: a read soft-clipped
# there by 8 bp or more on the side facing the junction, with 30 bp or more
# aligned and its other end unclipped. Celtic joins 2,429,326 to the copy's
# start (2,429,109; CTG on both sides, so the reads that stay on the original
# run to 2,429,329) and the copy's end to 2,429,337 (a 16 bp deletion at
# 2,429,320 to an aligner, which left-shifts it by the T on both sides).
# Friesian joins the segment's end to its start, which the reads place at
# 2,709,242 and 2,629,116
CLIPS = {
    'Pc': {('left', 2429109), ('right', 2429329), ('right', 2429320), ('left', 2429336)},
    'Pf': {('left', 2629116), ('right', 2709242)},
}
CIGAR = re.compile(r'(\d+)([MIDNSHP=X])')

print('sample', 'Pc_alt', 'Pc_ref', 'Pc_split', 'Pf_split', 'Pf_pairs',
      *(f'd{start + i * BIN}' for i in range(nbins)), sep='\t')
for bam in sorted(Path('short/bam').glob('*.bam')):
    depth = [0] * nbins
    out = subprocess.run(['samtools', 'depth', '-a', '-Q', '20', '-r', region, str(bam)],
                         capture_output=True, text=True, check=True).stdout
    for line in out.splitlines():
        _, pos, d = line.split('\t')
        i = (int(pos) - start) // BIN
        if 0 <= i < nbins:
            depth[i] += int(d)
    # fragments, not reads, so a pair whose two reads both cross counts once
    split = {'Pc': set(), 'Pf': set()}
    pc_alt, pc_ref, pf_pairs = set(), set(), set()
    out = subprocess.run(['samtools', 'view', '-F', '0xF04', '-q', '1', str(bam),
                          'chr1:2429000-2429500', 'chr1:2629000-2632000', 'chr1:2706000-2709400'],
                         capture_output=True, text=True, check=True).stdout
    for line in out.splitlines():
        name, flag, _, pos, _, cigar, mref, mpos = line.split('\t', 8)[:8]
        flag, pos, mpos = int(flag), int(pos), int(mpos)
        ops = [(int(n), op) for n, op in CIGAR.findall(cigar)]
        aligned = sum(n for n, op in ops if op in 'MDN=X')
        aend = pos + aligned - 1
        lclip = ops[0][0] if ops[0][1] == 'S' else 0
        rclip = ops[-1][0] if ops[-1][1] == 'S' else 0
        side = ('left', pos) if lclip >= 8 and rclip < 8 else ('right', aend) if rclip >= 8 and lclip < 8 else None
        if side and aligned >= 30:
            for allele, at in CLIPS.items():
                if side in at:
                    split[allele].add(name)
        q = pos
        for n, op in ops:
            if op == 'D' and n == 16 and q == 2429320:
                pc_alt.add(name)
            if op in 'MDN=X':
                q += n
        if pos <= 2429310 and aend >= 2429347 and not any(op == 'D' and n >= 10 for n, op in ops):
            pc_ref.add(name)
        # a tandem duplication's pairs face outward across the segment: the
        # read near its start reverse, its mate near its end forward
        if mref == '=' and flag & 16 and not flag & 32 and 2629116 <= pos <= 2632000 and 2706000 <= mpos <= 2709242:
            pf_pairs.add(name)
    print(bam.stem, len(pc_alt), len(pc_ref), len(split['Pc']), len(split['Pf']), len(pf_pairs),
          *(round(d / BIN, 2) for d in depth), sep='\t')
PY
  mv short/evidence.tsv.tmp short/evidence.tsv

  echo "== copy number, genotypes, the VCF and the sample sheet"
  python3 -I - "$BREED_HORNS" "$WINDOW" <<'PY'
import json
import re
import statistics
import sys

breed_horns = dict(line.split('\t') for line in sys.argv[1].splitlines())
start = int(sys.argv[2].split(':')[1].split('-')[0])
BIN = 1000
CN_BIN = 5000
STEP = CN_BIN // BIN

# ENA's titles spell one breed several ways, and lost the è of Evolène on some
# animals; a cross of any two is one group
SPELLINGS = {
    'Evol�ne': 'Evolène', 'Scotish Highland Cattle': 'Highland', 'Scotish Highland': 'Highland',
    'Highland Cattle': 'Highland', 'Tyrolean Grey Cattle': 'Tyrolean Grey', 'Belgium Blue': 'Belgian Blue',
    'Original': 'Original Braunvieh', 'undefined': 'unknown', 'Holstein x unknown': 'crossbred',
}


def breed_of(title):
    title = SPELLINGS.get(title, title)
    return 'crossbred' if re.search(r'(?i)\S\s*x\s*[A-Z]', title) else title


panel = {}
for line in open('short/panel.tsv', encoding='utf-8', errors='replace'):
    run, sample, title, project, _ = line.rstrip('\n').split('\t')
    panel.setdefault(sample, (breed_of(title), project))

seq = ''.join(line.strip() for line in open('short/window.fa') if not line.startswith('>')).upper()


def gc_of(s):
    acgt = sum(s.count(c) for c in 'ACGT')
    return (s.count('G') + s.count('C')) / acgt if acgt else 0


rows = [line.rstrip('\n').split('\t') for line in open('short/evidence.tsv')]
head, rows = rows[0], rows[1:]
nbins = len(head) - 6
bin_start = [start - 1 + i * BIN for i in range(nbins)]
gc = [gc_of(seq[i * BIN:(i + 1) * BIN]) for i in range(nbins)]


def inside(starts, width, lo, hi):
    return [i for i, b in enumerate(starts) if b >= lo and b + width <= hi]


# Depth to copy number, in four steps:
#   each animal's 1 kb depths over its median on the flanks, away from every
#   allele, which is its two copies;
#   GC: per animal, a LOESS of that ratio on each 1 kb bin's GC over the flank
#   bins (local linear, tricube weights, the nearest 15% of bins in GC), and
#   each bin divided by the curve at its GC. Libraries differ in how much
#   they lose GC-rich fragments, so a panel-wide correction alone leaves the
#   window's GC-rich bins (OLIG1, OLIG2) at one copy in some animals and
#   three in others. A bin past 65% GC, beyond what the flanks fit, or where
#   the curve says the animal reads under a third of its depth, is left out;
#   5 kb bins, the mean of three or more kept 1 kb bins, each divided by the
#   panel's median for that bin, which takes out what every animal reads
#   badly (repeats, mappability);
#   a 5 kb bin whose spread over the panel (median absolute deviation) is
#   over 1.2 times the window's typical spread, which GC left, is masked
flank = (inside(bin_start, BIN, 2380000, 2425000) + inside(bin_start, BIN, 2435000, 2610000)
         + inside(bin_start, BIN, 2730000, 2760000))
GRID = [0.30 + 0.01 * k for k in range(41)]
SPAN = 0.15


def loess(xs, ys, at):
    near = sorted(abs(x - at) for x in xs)
    h = max(near[int(SPAN * len(xs)) - 1], 1e-6)
    sw = swx = swy = swxx = swxy = 0
    for x, y in zip(xs, ys):
        u = abs(x - at) / h
        if u < 1:
            w = (1 - u ** 3) ** 3
            sw, swx, swy, swxx, swxy = sw + w, swx + w * x, swy + w * y, swxx + w * x * x, swxy + w * x * y
    den = sw * swxx - swx * swx
    slope = (sw * swxy - swx * swy) / den if den > 1e-12 else 0
    return (swy - slope * swx) / sw + slope * at


def curve_at(curve, g):
    k = min(max(int((g - GRID[0]) / 0.01), 0), len(GRID) - 2)
    t = (g - GRID[k]) / 0.01
    return curve[k] * (1 - t) + curve[k + 1] * t


raw, corrected = {}, {}
for r in rows:
    depth = [float(x) for x in r[6:]]
    base = statistics.median(depth[i] for i in flank)
    if base < 4:
        continue
    ratio = [d / base for d in depth]
    curve = [loess([gc[i] for i in flank], [ratio[i] for i in flank], g) for g in GRID]
    fit = [curve_at(curve, g) for g in gc]
    raw[r[0]] = ratio
    corrected[r[0]] = [ratio[i] / fit[i] if gc[i] <= 0.65 and fit[i] >= 0.3 else None for i in range(nbins)]

ncn = nbins // STEP
cn_start = [start - 1 + i * CN_BIN for i in range(ncn)]


def coarse(v):
    out = []
    for i in range(ncn):
        kept = [x for x in v[i * STEP:(i + 1) * STEP] if x is not None]
        out.append(statistics.mean(kept) if len(kept) >= 3 else None)
    return out


def copy_number(ratios):
    five = {s: coarse(v) for s, v in ratios.items()}
    median = [statistics.median([v[i] for v in five.values() if v[i] is not None] or [0]) for i in range(ncn)]
    return {s: [2 * v[i] / median[i] if v[i] is not None and median[i] >= 0.3 else None for i in range(ncn)]
            for s, v in five.items()}


def spread(cn):
    out = []
    for i in range(ncn):
        vals = [v[i] for v in cn.values() if v[i] is not None]
        mid = statistics.median(vals) if vals else 0
        out.append(statistics.median(abs(x - mid) for x in vals) if vals else 0)
    return out


before = copy_number(raw)
after = copy_number(corrected)
mad = spread(after)
masked = {i for i in range(ncn) if mad[i] > 1.2 * statistics.median(mad)}
cn = {s: [None if i in masked else x for i, x in enumerate(v)] for s, v in after.items()}


def mean_cn(s, lo, hi):
    vals = [cn[s][i] for i in inside(cn_start, CN_BIN, lo, hi) if cn[s][i] is not None]
    return statistics.median(vals) if vals else 2


calls = {}
for r in rows:
    s = r[0]
    if s not in cn:
        continue
    pc_alt, pc_ref, pc_split, pf_split, pf_pairs = (int(x) for x in r[1:6])
    seg = mean_cn(s, 2632000, 2706000)
    pc = '0/0' if pc_alt + pc_split < 3 else '1/1' if pc_ref <= 0.15 * (pc_alt + pc_ref) else '0/1'
    pf = '0/0' if seg < 2.6 or pf_split + pf_pairs < 2 else '1/1' if seg >= 3.5 else '0/1'
    calls[s] = dict(Pc=pc, Pf=pf, seg=round(seg, 2), Pc_alt=pc_alt, Pc_ref=pc_ref, Pc_split=pc_split,
                    Pf_split=pf_split, Pf_pairs=pf_pairs)

ALLELES = ['Pf/Pf', 'Pf/p', 'Pc/Pc', 'Pc/p', 'Pc/Pf', 'p/p']


def alleles(s):
    pc, pf = calls[s]['Pc'], calls[s]['Pf']
    if pc != '0/0' and pf != '0/0':
        return 'Pc/Pf'
    if pf != '0/0':
        return 'Pf/Pf' if pf == '1/1' else 'Pf/p'
    if pc != '0/0':
        return 'Pc/Pc' if pc == '1/1' else 'Pc/p'
    return 'p/p'


# one order for every track: the alleles carried, then breed, then animal
order = sorted(calls, key=lambda s: (ALLELES.index(alleles(s)), panel[s][0], s))
label = {s: f'{panel[s][0]} {s}' for s in order}

with open('short/calls.tsv', 'w') as out:
    keys = list(next(iter(calls.values())))
    out.write('\t'.join(['sample', 'breed', 'breed_horns', 'project', 'alleles'] + keys) + '\n')
    for s in order:
        breed, project = panel[s]
        out.write('\t'.join([s, breed, breed_horns.get(breed, 'unknown'), project, alleles(s)]
                            + [str(calls[s][k]) for k in keys]) + '\n')

with open('bovine_polled_reads.samples.tsv', 'w') as out:
    out.write('name\talleles\tbreed\tbreed_horns\tproject\n')
    for s in order:
        breed, project = panel[s]
        out.write(f'{label[s]}\t{alleles(s)}\t{breed}\t{breed_horns.get(breed, "unknown")}\t{project}\n')

# the copy-number track's rows: the same order, each carrier class a group,
# and a short set of every carrier and ten animals of each breed that carry
# neither allele
groups = [{'match': '^(?:' + '|'.join(re.escape(label[s]) for s in order if alleles(s) == a) + ')$', 'group': a}
          for a in ALLELES[:-1] if any(alleles(s) == a for s in order)]
groups.append({'match': '.', 'group': 'p/p'})
short, shown = [], {}
for s in order:
    breed = panel[s][0]
    if alleles(s) != 'p/p' or shown.get(breed, 0) < 10:
        short.append(label[s])
        shown[breed] = shown.get(breed, 0) + (alleles(s) == 'p/p')
with open('bovine_polled_reads.rows.json', 'w') as out:
    json.dump({'sort': [label[s] for s in order], 'groups': groups, 'short': short}, out, ensure_ascii=False)

# Copy number as runs of equal whole copies, one BED feature each, colored
# like the Dog10K copy-number rows
COLORS = ['33,102,172', '146,197,222', '224,224,224', '244,165,130', '214,96,77', '178,24,43', '103,0,31']
features = []
for s in order:
    run = None
    for i, v in enumerate(cn[s]):
        c = None if v is None else min(6, round(v))
        if run and c != run[2]:
            features.append((*run, s))
            run = None
        if c is not None:
            run = [run[0] if run else cn_start[i], cn_start[i] + CN_BIN, c]
    if run:
        features.append((*run, s))
with open('bovine_polled_reads.cn.bed', 'w') as out:
    out.write('#chrom\tchromStart\tchromEnd\tname\tscore\tstrand\tthickStart\tthickEnd\titemRgb\tsample\tcopyNumber\n')
    for lo, hi, c, s in sorted(features):
        out.write(f'chr1\t{lo}\t{hi}\tCN {c}\t0\t.\t{lo}\t{hi}\t{COLORS[c]}\t{label[s]}\t{c}\n')


def ref(pos):
    return seq[pos - start]


# The paper's notation (Upadhyay et al. 2025, after Medugorac et al. 2012 and
# Rothammer et al. 2014); the reads place each junction a base or so off it,
# as the evidence step says. HGVS's semicolon is %3B in a VCF
records = [
    (2429108, 'POLLED_Pc', 'SVTYPE=DUP;SVLEN=212;END=2429320;ALLELE=Celtic;HGVS=g.[2429326_2429335del%3B2429109_2429320dupins]', 'Pc'),
    (2629115, 'POLLED_Pf', 'SVTYPE=DUP;SVLEN=80128;END=2709243;ALLELE=Friesian;HGVS=g.2629116_2709243dup', 'Pf'),
]
with open('bovine_polled_reads.vcf', 'w') as out:
    out.write('##fileformat=VCFv4.3\n##contig=<ID=chr1,length=158534110>\n')
    out.write('##ALT=<ID=DUP,Description="Duplication">\n')
    for key, kind, desc in (('SVTYPE', 'String', 'Type of structural variant'),
                            ('SVLEN', 'Integer', 'Length gained'),
                            ('END', 'Integer', 'End of the duplicated segment'),
                            ('ALLELE', 'String', 'POLLED allele (OMIA 000483-9913)'),
                            ('HGVS', 'String', 'The allele as the papers write it')):
        out.write(f'##INFO=<ID={key},Number=1,Type={kind},Description="{desc}">\n')
    out.write('##FORMAT=<ID=GT,Number=1,Type=String,Description="Genotype from short reads: junction reads, and depth for the duplication">\n')
    out.write('#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\t' + '\t'.join(label[s] for s in order) + '\n')
    for pos, vid, info, allele in records:
        out.write(f'chr1\t{pos}\t{vid}\t{ref(pos)}\t<DUP>\t.\tPASS\t{info}\tGT\t' + '\t'.join(calls[s][allele] for s in order) + '\n')


def at_bin(table, lo):
    i = cn_start.index(lo)
    vals = [v[i] for v in table.values() if v[i] is not None]
    return f'{sum(round(x) <= 1 for x in vals)} at 1 copy, {sum(round(x) >= 3 for x in vals)} at 3+'


for lo in (2495000, 2540000, 2545000, 2550000):
    print(f'  {lo + 1:,}-{lo + CN_BIN:,} ({statistics.mean(gc[(lo - start + 1) // BIN:][:STEP]):.0%} GC): '
          f'{at_bin(before, lo)} before GC, {at_bin(after, lo)} after' + (' (masked)' if cn_start.index(lo) in masked else ''))
print(f'  masked: {", ".join(f"{cn_start[i] + 1:,}" for i in masked) or "none"}')
for a in ALLELES:
    print(f'  {a}: {sum(alleles(s) == a for s in calls)} of {len(calls)} animals')
for allele, name in (('Pf', 'Friesian'), ('Pc', 'Celtic')):
    print(f'  {name} carriers: {sum(allele in alleles(s) for s in calls)} of {len(calls)}, the Pc/Pf animal included')
PY
  bgzip -f bovine_polled_reads.vcf
  tabix -f -C -p vcf bovine_polled_reads.vcf.gz
  bgzip -f bovine_polled_reads.cn.bed
  tabix -f -C -p bed bovine_polled_reads.cn.bed.gz
fi

if [[ " $STEPS " == *" haplotypes "* ]]; then
  echo "== haplotypes over 2 Mb around POLLED, in the calls step's short set of animals"
  # Medugorac et al. 2012 mapped POLLED with the BovineSNP50 chip and found
  # one haplotype at nine of its markers in all but one homozygous-polled
  # animal, and in horned sires too; here, at sequence density, no Celtic
  # haplotype shares its sequence over those nine markers with a Friesian one. The same animals' calls, phased once, are written twice:
  # thinned to the chip's markers, and at every SNP
  mkdir -p wide/runs wide/bam wide/calls
  python3 -I -c '
import json
for row in json.load(open("bovine_polled_reads.rows.json"))["short"]:
    print(row.rsplit(" ", 1)[1])
' >wide/animals.txt
  awk -F'\t' 'NR == FNR { keep[$1]; next } $2 in keep' wide/animals.txt short/panel.tsv >wide/panel.tsv
  echo "  $(wc -l <wide/animals.txt) animals, $(wc -l <wide/panel.tsv) runs"
  while IFS=$'\t' read -r run sample _ _ url; do
    [ -s "wide/bam/$sample.bam.csi" ] || echo "$run $url"
  done <wide/panel.tsv | xargs -r -P "$JOBS" -L 1 bash -c 'slice_run "$1" "$2" "$0" wide/runs' "${WIDE#chr}"
  while read -r sample; do merge_runs "$sample" wide/panel.tsv wide; done <wide/animals.txt
  rm -rf wide/runs

  echo "== the chip's markers on bosTau9"
  # the manifest places each marker on UMD3.1; its sequence on Illumina's TOP
  # strand, aligned to bosTau9's first 8 Mb, places it here and says which
  # strand TOP is, so a haplotype can be spelled in the chip's own alleles
  if [ ! -s wide/snp50.tsv ]; then
    curl -fsSL -o wide/snp50.zip "$SNP50"
    unzip -o -q -d wide wide/snp50.zip
    python3 -I - wide/BovineSNP50_v3_A2.csv <<'PY' >wide/snp50.fa
import csv
import re
import sys

head = None
for r in csv.reader(open(sys.argv[1], encoding='latin-1')):
    if r and r[0] == 'IlmnID':
        head = r
        continue
    if head is None or len(r) < len(head):
        continue
    d = dict(zip(head, r))
    m = re.fullmatch(r'([ACGTN]*)\[([ACGT])/([ACGT])\]([ACGTN]*)', d['TopGenomicSeq'].upper())
    if d['Chr'] == '1' and d['MapInfo'].isdigit() and int(d['MapInfo']) < 6000000 and m:
        left, a, _, right = m.groups()
        print(f'>{d["Name"]}:{d["MapInfo"]}:{len(left)}\n{left}{a}{right}')
PY
    samtools faidx bosTau9.fa.gz chr1:1-8000000 | sed 's/^>.*/>chr1/' >wide/chr1_8mb.fa
    minimap2 -a -x sr --secondary=no wide/chr1_8mb.fa wide/snp50.fa 2>/dev/null |
      python3 -I -c '
import re
import sys

print("marker", "umd3", "pos", "top", sep="\t")
for line in sys.stdin:
    if line.startswith("@"):
        continue
    f = line.split("\t")
    flag, pos, mapq, cigar, seq = int(f[1]), int(f[3]), int(f[4]), f[5], f[9]
    if flag & 4 or mapq < 30:
        continue
    name, umd, offset = f[0].rsplit(":", 2)
    offset = int(offset)
    if flag & 16:
        offset = len(seq) - 1 - offset
    q, r = 0, pos
    for n, op in re.findall(r"(\d+)([MIDS=X])", cigar):
        n = int(n)
        if op in "M=X":
            if q <= offset < q + n:
                print(name, umd, r + offset - q, "-" if flag & 16 else "+", sep="\t")
                break
            q += n
            r += n
        elif op in "IS":
            q += n
        elif op == "D":
            r += n
' >wide/snp50.tsv
    rm -f wide/snp50.zip wide/BovineSNP50_v3_A2.csv wide/chr1_8mb.fa wide/snp50.fa
  fi
  echo "  $(($(wc -l <wide/snp50.tsv) - 1)) markers placed in bosTau9 chr1:1-8,000,000"

  echo "== SNPs, called jointly in 250 kb pieces"
  ls wide/bam/*.bam >wide/bams.txt
  lo=${WIDE#*:}
  lo=${lo%-*}
  hi=${WIDE#*-}
  for ((from = lo; from <= hi; from += 250000)); do echo "$from $((from + 249999 > hi ? hi : from + 249999))"; done |
    xargs -P "$THREADS" -L 1 bash -c '
      set -euo pipefail
      if [ -s wide/calls/$0.bcf ]; then exit 0; fi
      bcftools mpileup -Ou -f bosTau9.fa.gz -r chr1:$0-$1 -q 20 -Q 20 --ignore-RG -b wide/bams.txt 2>/dev/null |
        bcftools call -m -v -Ob -o wide/calls/$0.bcf.part || {
        echo "error: calling SNPs over chr1:$0-$1 failed" >&2
        exit 1
      }
      mv wide/calls/$0.bcf.part wide/calls/$0.bcf'
  ls wide/calls/*.bcf | sort -t/ -k3,3n >wide/calls.txt
  sed -E 's|.*/||; s|\.bam$||' wide/bams.txt >wide/names.txt
  bcftools concat -Ou -f wide/calls.txt | bcftools reheader -s wide/names.txt |
    bcftools view -m2 -M2 -v snps -i 'QUAL >= 30 && F_MISSING < 0.2' -Ov -o wide/snps.vcf

  echo "== Beagle phases the SNPs with the two alleles as markers"
  # each animal's Pc and Pf calls go in as two more sites, so every phased
  # haplotype comes out carrying Pc, Pf or neither
  python3 -I - <<'PY' >wide/beagle_in.vcf
calls = {}
for line in open('short/calls.tsv'):
    f = line.rstrip('\n').split('\t')
    if f[0] != 'sample':
        calls[f[0]] = (f[5], f[6])
sites = []
for line in open('wide/snps.vcf'):
    if line.startswith('##'):
        print(line, end='')
    elif line.startswith('#'):
        samples = line.rstrip('\n').split('\t')[9:]
        head = line
    else:
        sites.append(line.rstrip('\n').split('\t'))
print('##INFO=<ID=POLLED,Number=1,Type=String,Description="Not a SNP: the POLLED allele as a marker, from short/calls.tsv">')
print(head, end='')
for pos, allele, i in ((2429108, 'Pc', 0), (2629115, 'Pf', 1)):
    sites.append(['chr1', str(pos), f'POLLED_{allele}', 'A', 'C', '.', 'PASS', f'POLLED={allele}', 'GT']
                 + [calls[s][i] for s in samples])
for f in sorted(sites, key=lambda f: int(f[1])):
    gt = f[9:] if f[8] == 'GT' else [g.split(':')[0] for g in f[9:]]
    print('\t'.join(f[:8] + ['GT'] + gt))
PY
  beagle gt=wide/beagle_in.vcf out=wide/phased nthreads="$THREADS" seed=1 >/dev/null

  echo "== one row per haplotype, the chip's markers and every SNP"
  python3 -I - "$BREED_HORNS" <<'PY'
import gzip
import json
import sys

breed_horns = dict(line.split('\t') for line in sys.argv[1].splitlines())
animal = {}
for line in open('short/calls.tsv'):
    f = line.rstrip('\n').split('\t')
    if f[0] != 'sample':
        animal[f[0]] = dict(breed=f[1], alleles=f[4])

header, sites = [], []
for line in gzip.open('wide/phased.vcf.gz', 'rt'):
    if line.startswith('##contig') or line.startswith('##fileformat'):
        header.append(line)
    elif line.startswith('#'):
        samples = line.rstrip('\n').split('\t')[9:]
    else:
        f = line.rstrip('\n').split('\t')
        sites.append((int(f[1]), f[2], f[3], f[4], [g.split(':')[0].split('|') for g in f[9:]]))

marker = {s[1]: s for s in sites if s[1].startswith('POLLED_')}
snps = [s for s in sites if not s[1].startswith('POLLED_')]
haps = []
for i, s in enumerate(samples):
    for h in (0, 1):
        pc = marker['POLLED_Pc'][4][i][h] == '1'
        pf = marker['POLLED_Pf'][4][i][h] == '1'
        haps.append(dict(sample=s, h=h, allele='Pc+Pf' if pc and pf else 'Pc' if pc else 'Pf' if pf else 'p',
                         name=f'{animal[s]["breed"]} {s} {"ab"[h]}'))

chip = {}
for line in open('wide/snp50.tsv'):
    name, umd, pos, top = line.rstrip('\n').split('\t')
    if name != 'marker':
        chip[int(pos)] = (name, int(umd), top)


def hap_string(h, keep):
    i = samples.index(h['sample'])
    return ''.join(s[4][i][h['h']] for s in snps if keep(s[0]))


# Rows: each allele's haplotypes, clustered within it at sequence density
# over the locus (average linkage on the share of SNPs that differ), so the
# chip's rows and the sequence's rows are the same rows in the same order
from scipy.cluster.hierarchy import leaves_list, linkage, optimal_leaf_ordering
from scipy.spatial.distance import pdist
import numpy as np

order = []
for allele in ('Pf', 'Pc', 'Pc+Pf', 'p'):
    group = [h for h in haps if h['allele'] == allele]
    if len(group) > 2:
        m = np.array([[int(c) for c in hap_string(h, lambda p: 2380000 <= p <= 2760000)] for h in group])
        z = optimal_leaf_ordering(linkage(m, 'average', metric='hamming'), pdist(m, 'hamming'))
        group = [group[i] for i in leaves_list(z)]
    order += group

for kind, keep in (('snp50', lambda p: p in chip), ('wgs', lambda p: True)):
    with open(f'bovine_polled_haplotypes.{kind}.vcf', 'w') as out:
        out.write(''.join(header))
        out.write('##FORMAT=<ID=GT,Number=1,Type=String,Description="One haplotype of an animal, phased by Beagle 5">\n')
        out.write('#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\t' + '\t'.join(h['name'] for h in order) + '\n')
        n = 0
        for pos, vid, ref, alt, gts in snps:
            if keep(pos):
                vid = chip[pos][0] if pos in chip else vid
                cols = [gts[samples.index(h['sample'])][h['h']] for h in order]
                out.write(f'chr1\t{pos}\t{vid}\t{ref}\t{alt}\t.\tPASS\t.\tGT\t' + '\t'.join(cols) + '\n')
                n += 1
    print(f'  {kind}: {n} SNPs')

with open('bovine_polled_haplotypes.samples.tsv', 'w') as out:
    out.write('name\thaplotype\tanimal_alleles\tbreed\tbreed_horns\n')
    for h in order:
        breed = animal[h['sample']]['breed']
        out.write(f'{h["name"]}\t{h["allele"]}\t{animal[h["sample"]]["alleles"]}\t{breed}\t{breed_horns.get(breed, "unknown")}\n')
with open('bovine_polled_haplotypes.rows.json', 'w') as out:
    json.dump({'sort': [h['name'] for h in order]}, out, ensure_ascii=False)

# Medugorac et al. 2012 (Fig. 1b): nine BovineSNP50 markers, UMD3.1
# 1,760,113 to 1,983,902, homozygous in all 162 homozygous-polled cases
core = sorted(p for p, (_, umd, _) in chip.items() if 1760113 <= umd <= 1983902)
called = [p for p in core if any(s[0] == p for s in snps)]
print(f'  the 2012 core: {len(core)} chip markers placed, {len(called)} polymorphic here, bosTau9 {min(core):,}-{max(core):,}')
lo, hi = min(core), max(core)
for kind, keep in (('chip', lambda p: p in chip and lo <= p <= hi), ('sequence', lambda p: lo <= p <= hi)):
    seq = {id(h): hap_string(h, keep) for h in haps}
    polled = [seq[id(h)] for h in haps if h['allele'] in ('Pc', 'Pf')]
    common = max(set(polled), key=polled.count)
    width = len(common)
    for allele in ('Pc', 'Pf', 'p'):
        group = [seq[id(h)] for h in haps if h['allele'] == allele]
        print(f'  {kind} ({width} sites): {sum(g == common for g in group)} of {len(group)} {allele} haplotypes carry the commonest polled haplotype, '
              f'{len(set(group))} distinct')
    pc = {seq[id(h)] for h in haps if h['allele'] == 'Pc'}
    pf = {seq[id(h)] for h in haps if h['allele'] == 'Pf'}
    print(f'  {kind}: {len(pc & pf)} haplotypes shared by Pc and Pf haplotypes')
# at sequence density, how far each Pc and Pf haplotype sits from its
# nearest neighbour of the same allele and of the other, over the 2012 core
m = {a: np.array([[int(c) for c in hap_string(h, lambda p: lo <= p <= hi)] for h in haps if h['allele'] == a])
     for a in ('Pc', 'Pf')}
for a, b in (('Pc', 'Pf'), ('Pf', 'Pc')):
    same = (m[a][:, None, :] != m[a][None, :, :]).sum(2) + np.eye(len(m[a]), dtype=int) * 10 ** 6
    other = (m[a][:, None, :] != m[b][None, :, :]).sum(2)
    print(f'  {a} haplotypes, SNPs to the nearest other {a}: median {int(np.median(same.min(1)))}; '
          f'to the nearest {b}: median {int(np.median(other.min(1)))}, fewest {other.min()} (of {m[a].shape[1]} SNPs)')

# the 2012 paper spells its haplotypes in the chip's TOP alleles: AGACAAGGA,
# and AGACAGGGA in polled Braunvieh
site = {s[0]: s for s in snps}
complement = str.maketrans('ACGT', 'TGCA')


def top_allele(pos, h):
    if pos not in site:
        return '?'
    _, _, ref, alt, gts = site[pos]
    base = alt if gts[samples.index(h['sample'])][h['h']] == '1' else ref
    return base if chip[pos][2] == '+' else base.translate(complement)


spelled = {}
for h in haps:
    spelled.setdefault(''.join(top_allele(p, h) for p in core), []).append(h)
for word, group in sorted(spelled.items(), key=lambda x: -len(x[1]))[:4]:
    count = {a: sum(h['allele'] == a for h in group) for a in ('Pf', 'Pc', 'Pc+Pf', 'p')}
    breeds = {}
    for h in group:
        breeds[animal[h['sample']]['breed']] = breeds.get(animal[h['sample']]['breed'], 0) + 1
    top = ', '.join(f'{b} {n}' for b, n in sorted(breeds.items(), key=lambda x: -x[1])[:3])
    print(f'  {word} (TOP alleles): {count}; {top}')
for a in ('Pf', 'Pc', 'Pc+Pf', 'p'):
    print(f'  {a}: {sum(h["allele"] == a for h in haps)} haplotypes')
PY
  for kind in snp50 wgs; do
    bgzip -f "bovine_polled_haplotypes.$kind.vcf"
    tabix -f -C -p vcf "bovine_polled_haplotypes.$kind.vcf.gz"
  done
fi

if [[ " $STEPS " == *" long "* ]]; then
  echo "== the Nanopore trios, the locus reads only"
  # 700 kb around the window, its soft-masked repeats turned to N: unmasked,
  # a third of all reads hit it through a repeat they share with it, and the
  # stream runs at the speed of aligning them. The realignment to the whole
  # genome is unmasked, so only the hit test sees the mask
  [ -s target.masked.fa ] || samtools faidx bosTau9.fa.gz chr1:2200001-2900000 |
    awk 'NR == 1 { print ">target"; next } { gsub(/[acgtn]/, "N"); print }' >target.masked.fa

  while IFS=$'\t' read -r sample _ _ _ fastq; do
    bam=long/bam/$sample.bam
    [ -s "$bam.csi" ] && continue
    [ -z "$SAMPLES" ] || [[ " $SAMPLES " == *" $sample "* ]] || continue
    tmp=long/tmp/$sample
    mkdir -p "$tmp"
    if [ ! -s "$tmp/hits.fq.gz" ]; then
      if [ "$LONG_FROM" = sra ]; then
        sra_fastq "${fastq%%/*}" "$tmp"
      elif [ -n "$LONG_PARTIAL" ]; then
        stream "$(locate "${fastq%%/*}" "$ENA_FTP/$fastq")" "$tmp" | { pigz -dc || true; } | whole_records
      else
        stream "$(locate "${fastq%%/*}" "$ENA_FTP/$fastq")" "$tmp" | pigz -dc
      fi |
        minimap2 -a --sam-hit-only --secondary=no -x map-ont -t "$THREADS" target.masked.fa - 2>/dev/null |
        samtools fastq -F 0x900 - 2>/dev/null | pigz >"$tmp/hits.fq.gz.tmp"
      mv "$tmp/hits.fq.gz.tmp" "$tmp/hits.fq.gz"
    fi
    minimap2 -a -Y --MD -x map-ont -t "$THREADS" bosTau9.fa.gz "$tmp/hits.fq.gz" 2>/dev/null |
      samtools sort -@ 4 -o "$tmp/genome.bam" -
    samtools index "$tmp/genome.bam"
    samtools view -b -o "$bam" "$tmp/genome.bam" chr1:2200001-2900000
    samtools index -c "$bam"
    rm -rf "$tmp"
    echo "  $sample: $(samtools view -c -F 0x904 "$bam" chr1:2629116-2709243) reads across the Friesian segment"
  done <<<"$LONG_READS"
fi

if [[ " $STEPS " == *" trios "* ]]; then
  echo "== depth across the Friesian segment, each Nanopore animal"
  # a Pf/Pf animal reads the 80,128 bp segment four times and its flanks twice,
  # a Pf/p or Pc/Pf one the segment three times. Measured: the sire HF964 at
  # 1.85 where 2.0 is expected, the dam FV2822 at 1.70 where 1.5 is
  for sample in HF964 HF963 HF962 FV2831 FV2822 FV2823; do
    bam=long/bam/$sample.bam
    [ -s "$bam" ] || continue
    samtools depth -a -Q 20 -r chr1:2300001-2900000 "$bam" | awk -v s="$sample" '
      $2 >= 2632000 && $2 < 2706000 { seg += $3; n++ }
      ($2 < 2420000 || ($2 >= 2440000 && $2 < 2620000) || $2 >= 2720000) { flank += $3; m++ }
      END { printf "  %s: segment %.1f, flanks %.1f, ratio %.2f (mean depth, MAPQ 20)\n", s, seg / n, flank / m, (seg / n) / (flank / m) }'
  done
fi

echo "Wrote $(pwd)"
# the tracks' files only: not the haplotypes step's working VCFs or its 306
# BAMs under wide/
echo "to publish: aws s3 sync $(pwd) s3://jbrowse.org/demos/cattle/ --exclude '*' --include 'bovine_polled_*' --include bosTau9.chrom.sizes --include 'short/*.tsv' --include short/window.fa --include 'short/bam/*' --include 'long/bam/*'"
