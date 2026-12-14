#!/usr/bin/env bash
#
# The dog pangenome on UCSC canFam4 (UU_Cfam_GSD_1.0, GCA_011100685.1): a
# Minigraph-Cactus graph of 25 haplotypes from NCBI dog, wolf and dingo
# assemblies, each haplotype's walk through it, and the files JBrowse reads by
# region. Hosted under https://jbrowse.org/demos/dog_pangenome/ as
# dog-canfam4-mc.*, with demos/dog_pangenome/dog-canfam4-mc.README.txt beside
# them; https://genomes.jbrowse.org/pangenomes/dog/ reads the walk file, and
# its callset is built from the wave VCF by
# website/pangenome-config/buildDogSvCallset.sh in GMOD/jb2hubs. It replaces
# the minigraph graph of build_dog_pangenome.sh, which records no paths.
#
# The panel, as built on 2026-12-11: the minigraph build's assemblies, with
# Alfie's primary at GCA_062019780.2, the Great Dane Zoey (GCA_005444595.1)
# added and the Greenland wolf mCanLor1 left out (Wolf_GW's pair is the same
# wolf). Five samples are diploid: Alfie, Sonar, Melody, MexicanWolf, Wolf_GW.
#
# Each assembly's sequence report says which sequence is which chromosome;
# chromosomes 1 to 38 and X are kept under canFam4's names, chr1 to chrX.
#
# cactus v4.0.0 aborts on chr3 (cactus issue 2120). The live build ran the
# stock image until that abort, then resumed the job store with
# cactus_consolidated rebuilt from v4.0.0 plus the fix
# (build_cactus_consolidated_2120.sh); CONSOLIDATED_FROM_ATTEMPT=2 does the
# same here, and =1 uses the fixed binary from the start.
#
# Requires: datasets (NCBI datasets CLI), unzip, python3, gawk (as `awk`),
#           samtools, and what build_minigraph_cactus.sh and
#           build_cactus_consolidated_2120.sh require
# Usage:    bash scripts/build_dog_pangenome_cactus.sh [outdir]
#           CACTUS_SIF=... CACTUS_CONSOLIDATED=... reuse an image or binary
#           MEM_GB=100 CORES=20 (the live build's)
#
# Every stage is skipped when its output exists, so a re-run resumes. It took
# 15 h 52 min on 20 cores, 60 GB peak, for cactus, then about 4 h for vcfwave.

set -euo pipefail

for tool in datasets unzip python3 awk samtools sha256sum; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPTS=$(cd "$(dirname "$0")" && pwd)
OUT=$(realpath -m "${1:-dog_pangenome_cactus}")
mkdir -p "$OUT"
cd "$OUT"
mkdir -p ncbi inputs

export LC_ALL=C
NAME=dog-canfam4-mc
REF=canFam4

# THE REFERENCE MUST BE FIRST, unsuffixed. sample, haplotype, accession.
PANEL="canFam4 0 GCA_011100685.1
Alfie 1 GCA_062019780.2
Alfie 2 GCA_062019781.1
Sonar 1 GCA_053572145.1
Sonar 2 GCA_053572105.1
Melody 1 GCA_053569395.1
Melody 2 GCA_053572085.1
GreatDane_Zoey 1 GCA_005444595.1
Beagle_D2023-6-2 1 GCA_044048985.1
Whippet_Lino 1 GCA_043643935.1
ShibaInu_2026 1 GCA_059750645.1
Husky_Sorin 1 GCA_056151415.1
MixedBreed_N25-0066 1 GCA_057128235.1
Basenji_China 1 GCA_013276365.2
Cairn_CA611 1 GCA_031010295.1
Bernese_BD 1 GCA_031010765.1
Bernese_OD 1 GCA_031010635.1
Labrador_UMich 1 GCA_031165255.1
Boxer_Tasha_canFam6 1 GCA_000002285.4
Labrador_ROS1 1 GCA_014441545.1
MexicanWolf 1 GCA_048164855.1
MexicanWolf 2 GCA_048164845.1
Wolf_GW 1 GCA_059341535.1
Wolf_GW 2 GCA_059341495.1
Dingo_Sandy 1 GCA_003254725.2
Dingo_Cooinda 1 GCA_012295265.2"
printf '%s\n' "$PANEL" | tr ' ' '\t' >panel.tsv

# UCSC canFam4.chrom.sizes for the 39 chromosomes kept: the check that the
# reference FASTA is canFam4.
REF_SIZES="chr1 123556469
chr2 84979418
chr3 92479059
chr4 89535178
chr5 89562946
chr6 78113029
chr7 81081596
chr8 76405709
chr9 61171909
chr10 70643054
chr11 74805798
chr12 72970719
chr13 64299765
chr14 61112200
chr15 64676183
chr16 60362399
chr17 65088165
chr18 56472973
chr19 55516201
chr20 58627490
chr21 51742555
chr22 61573679
chr23 53134997
chr24 48566227
chr25 51730745
chr26 39257614
chr27 46662488
chr28 41733330
chr29 42517134
chr30 40643782
chr31 39901454
chr32 40225481
chr33 32139216
chr34 42397973
chr35 28051305
chr36 31223415
chr37 30785915
chr38 24803098
chrX 124992030"
printf '%s\n' "$REF_SIZES" | tr ' ' '\t' >ref.chrom.sizes

echo "== fetch each assembly, keep chromosomes 1 to 38 and X as chr<N>"
while read -r sample hap acc; do
  dir="ncbi/$acc"
  if [ ! -s "$dir/fna.sha256" ]; then
    rm -rf "$dir" "$dir.tmp" "ncbi/$acc.zip"
    datasets download genome accession "$acc" --include genome,seq-report \
      --filename "ncbi/$acc.zip" --no-progressbar
    unzip -o -q "ncbi/$acc.zip" -d "$dir.tmp"
    mkdir -p "$dir"
    data="$dir.tmp/ncbi_dataset/data"
    mv "$data/$acc"/*.fna "$dir/genomic.fna"
    mv "$data/$acc/sequence_report.jsonl" "$data/assembly_data_report.jsonl" "$dir/"
    rm -rf "$dir.tmp" "ncbi/$acc.zip"
    sha256sum "$dir/genomic.fna" | awk -v n="$sample.$hap" -v a="$acc" '{print n "\t" a "\t" $1}' >"$dir/fna.sha256"
  fi
  out="inputs/$sample.$hap.fa"
  [ -s "$out" ] && continue
  # seqid -> chrN, from both the GenBank and the RefSeq accession. A chrName
  # of "01", "Chr1" or "chr01" is chromosome 1.
  python3 -I - "$dir/sequence_report.jsonl" >"$dir/chrommap.tsv" <<'PY'
import json, re, sys
seen = set()
for line in open(sys.argv[1]):
    r = json.loads(line)
    if r.get("role") != "assembled-molecule":
        continue
    m = re.fullmatch(r"(?i:chr)?0*([1-9][0-9]?|X)", r.get("chrName", ""))
    if not m or (m.group(1) != "X" and int(m.group(1)) > 38):
        continue
    chrom = "chr" + m.group(1).upper()
    if chrom in seen:
        sys.exit(f"{sys.argv[1]}: two assembled molecules named {chrom}")
    seen.add(chrom)
    for key in ("genbankAccession", "refseqAccession"):
        if r.get(key):
            print(f"{r[key]}\t{chrom}")
PY
  awk 'NR == FNR { chrom[$1] = $2; next }
    /^>/ { id = substr($1, 2); keep = (id in chrom); if (keep) print ">" chrom[id]; next }
    keep { print }' "$dir/chrommap.tsv" "$dir/genomic.fna" >"$out.tmp"
  mv "$out.tmp" "$out"
done <panel.tsv
while read -r _ _ acc; do cat "ncbi/$acc/fna.sha256"; done <panel.tsv >sources.sha256.tsv

echo "== audit: every haplotype has chr1 to chr38 once; the reference is canFam4"
: >seqfile.txt
while read -r sample hap _; do
  f=inputs/$sample.$hap.fa
  [ -s "$f.fai" ] || samtools faidx "$f"
  n=$(cut -f1 "$f.fai" | grep -cE '^chr([1-9]|[12][0-9]|3[0-8])$' || true)
  [ "$n" -eq 38 ] || { echo "refusing: $f has $n of chr1-38" >&2; exit 1; }
  [ -z "$(cut -f1 "$f.fai" | sort | uniq -d)" ] || { echo "refusing: $f repeats a name" >&2; exit 1; }
  printf '  %-24s %s seqs, %s bp\n' "$sample.$hap" "$(wc -l <"$f.fai")" "$(awk '{s += $2} END {print s}' "$f.fai")"
  name=$([ "$hap" = 0 ] && echo "$sample" || echo "$sample.$hap")
  printf '%s\t%s\n' "$name" "$OUT/$f" >>seqfile.txt
done <panel.tsv
if ! diff <(sort ref.chrom.sizes) <(cut -f1,2 "inputs/$REF.0.fa.fai" | sort); then
  echo "refusing: the reference's chromosomes are not canFam4's" >&2
  exit 1
fi

echo "== cactus_consolidated with the chr3 fix"
if [ -z "${CACTUS_CONSOLIDATED:-}" ]; then
  bash "$SCRIPTS/build_cactus_consolidated_2120.sh" "$OUT/cactus-v4-patch"
  export CACTUS_CONSOLIDATED=$OUT/cactus-v4-patch/cactus_consolidated-2120
fi
export CONSOLIDATED_FROM_ATTEMPT="${CONSOLIDATED_FROM_ATTEMPT:-2}"
export MC_ROOT=$OUT/mc

bash "$SCRIPTS/build_minigraph_cactus.sh" "$NAME" "$REF" seqfile.txt \
  "$(printf 'chr%s ' {1..38} X)" "${MEM_GB:-100}" "${CORES:-20}"

cd "$MC_ROOT/$NAME/publish"
cp "$SCRIPTS/../demos/dog_pangenome/$NAME.README.txt" .
sha256sum "$NAME".* | grep -v checksums | tee "$NAME.checksums.sha256"
cat <<NOTES

Publish $PWD under demos/dog_pangenome/, the README
(demos/dog_pangenome/$NAME.README.txt in GMOD/jbrowse-components) and
checksums included, data before each index, never a bare \`aws s3 cp\` over
an existing object: the bucket has no versioning. Then jb2hubs'
website/pangenome-config/buildDogSvCallset.sh rebuilds the page's callset
from the wave VCF.
NOTES
