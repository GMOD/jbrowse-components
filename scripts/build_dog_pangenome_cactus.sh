#!/usr/bin/env bash
#
# The dog Minigraph-Cactus pangenome on UCSC canFam4 (dog-canfam4-mc), from the
# NCBI dog, wolf and dingo assemblies in PANEL, as hosted under
# https://jbrowse.org/demos/dog_pangenome/ and read by
# https://genomes.jbrowse.org/pangenomes/dog/. Each assembly keeps chromosomes
# 1 to 38 and X under canFam4's names. demos/dog_pangenome/dog-canfam4-mc.README.txt
# describes the hosted build.
#
# Requires: datasets (NCBI datasets CLI), unzip, python3, gawk (as `awk`),
#           samtools, and what build_minigraph_cactus.sh and
#           build_cactus_consolidated_2120.sh require
# Usage:    bash scripts/build_dog_pangenome_cactus.sh [outdir]
#           CACTUS_SIF=... CACTUS_CONSOLIDATED=... reuse an image or binary
#           MEM_GB, CORES: cactus's memory and cores (default 100, 20)
#
# Every stage is skipped when its output exists, so a re-run resumes.

set -euo pipefail

for tool in datasets unzip python3 awk samtools sha256sum; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPTS=$(cd "$(dirname "$0")" && pwd)
HELPERS=(build_minigraph_cactus.sh build_cactus_consolidated_2120.sh)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPTS/$h" ] || { curl -fsSL -o "$SCRIPTS/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPTS/$h.part" "$SCRIPTS/$h"; }
done
OUT=$(realpath -m "${1:-dog_pangenome_cactus}")
mkdir -p "$OUT"
cd "$OUT"
mkdir -p ncbi inputs

export LC_ALL=C
NAME=dog-canfam4-mc
REF=canFam4

# THE REFERENCE MUST BE FIRST, unsuffixed. sample, haplotype, accession, and
# the SHA-256 of the genomic.fna NCBI served for the live build.
PANEL="canFam4 0 GCA_011100685.1 eca4e6faface48c5a860885b9083c16381bba06ffe0c438e75d6d72b33c7de1b
Alfie 1 GCA_062019780.2 9fe1d134e420f3848df48e94515ab80839cc0472577616dc3b2ec5da26c836b3
Alfie 2 GCA_062019781.1 3d8e6bd59bf084f98444c510bc1d5aac83090c739a5b11154aa609b41c90e910
Sonar 1 GCA_053572145.1 07a2b07c0c37b5dee289a189a7d8190f57ee16d1f4529ed3c134b3b6b408be28
Sonar 2 GCA_053572105.1 cc20db8ca6c507047656c0380e73d2ef3fa5f5fd2ee34f9f4719d415450b4eb0
Melody 1 GCA_053569395.1 9ec39fe1398b95c822612502337631ef71cc666ecd985b0a9b084dd3be0e2e52
Melody 2 GCA_053572085.1 08a6d8925bf97013fed3c999d52f93248b77eaebcad5934831f9c0a67dc572ff
GreatDane_Zoey 1 GCA_005444595.1 5eb959b9a8b3867f6e9401622706ca2ebb0d5c5315dd19ee0c0fd56ea2cb50f3
Beagle_D2023-6-2 1 GCA_044048985.1 eca4f0106364d64af8da4e2a373804a9accd3d3232ff37670c3caad759794efc
Whippet_Lino 1 GCA_043643935.1 6bdc40a2f3a1c817b4e38f93aa806dd8c321226cd4ee173c32a6a57bdc33c02f
ShibaInu_2026 1 GCA_059750645.1 12724def20054ce36a6201630f6b5aa1f3781d74b42909cc21a50cbc9efc9b7f
Husky_Sorin 1 GCA_056151415.1 f6484e9afc74885d620727f7233939771330a5c3983c61750b3981f20283f06e
MixedBreed_N25-0066 1 GCA_057128235.1 5a92ba93927d09d21ebf2e8b7a7fddeee0ffd338a42d036a8b3cfc87038417ca
Basenji_China 1 GCA_013276365.2 57befc2f3a04a2c91b745290aebb0cff38110d526395dd0d33fd764e376eb937
Cairn_CA611 1 GCA_031010295.1 7d4ccbfa8556c5caaf967a0a6c6dcc6cf950f89262635855740bdc66decb2049
Bernese_BD 1 GCA_031010765.1 c6f5c44d6f8a762d23778f3be94951e59bf43acd62e79cb6e3463b2cdee6fab1
Bernese_OD 1 GCA_031010635.1 0de1c5f08f42528403762bfb71abced84a7c1581cd83f7e0d2b8dc0b375eefe4
Labrador_UMich 1 GCA_031165255.1 bf69d615292d402c1d5e2699785917a55123bc1dcc1afe27c2bc687f3de9ffd8
Boxer_Tasha_canFam6 1 GCA_000002285.4 d48e627b8bccb1c58234fc0ae9c62611ca66445a1aef371556d5088665569f42
Labrador_ROS1 1 GCA_014441545.1 9cf0e0dfb1ba916e5e8db118264e4b44200548a0c6f91dcad0f6a92a9f035131
MexicanWolf 1 GCA_048164855.1 5c7ee29db7eecffd75a208150f1ab3cc297d8d5d9879ea65aae3317d9e883895
MexicanWolf 2 GCA_048164845.1 fe50d64b43409a5aca241c585a8be065f0d6d48ee26fb71928d2d239e6cdc947
Wolf_GW 1 GCA_059341535.1 d481c5754c0f6964fb4e920cb917221ebfb900b27dc9375a9719eebce7cc7715
Wolf_GW 2 GCA_059341495.1 1435e681dbaf766350625a4c35edeb952fc554ed240c93cdf0a502ddc1ee7336
Dingo_Sandy 1 GCA_003254725.2 0969a16cd6165b7b9e7104b5adfad2e3a0f0e65c47051c9a59078393a784eea2
Dingo_Cooinda 1 GCA_012295265.2 08ad36ac3cdbe9ee5045f24a850045cabebb77daa7c53d82d73c524ff541f105"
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
while read -r sample hap acc sha; do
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
  [ "$(cut -f3 "$dir/fna.sha256")" = "$sha" ] || {
    echo "refusing: $acc's genomic.fna is not the one the live build used" >&2
    exit 1
  }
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
while read -r _ _ acc _; do cat "ncbi/$acc/fna.sha256"; done <panel.tsv >sources.sha256.tsv

echo "== audit: every haplotype has chr1 to chr38 once; the reference is canFam4"
: >seqfile.txt
while read -r sample hap _; do
  f=inputs/$sample.$hap.fa
  [ -s "$f.fai" ] || samtools faidx "$f"
  cut -f1,2 "$f.fai" >"inputs/$sample.$hap.chrom.sizes"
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

# cactus v4.0.0 aborts on chr3 (cactus issue 2120); the fixed binary takes
# over when cactus resumes.
echo "== cactus_consolidated with the chr3 fix"
if [ -z "${CACTUS_CONSOLIDATED:-}" ]; then
  bash "$SCRIPTS/build_cactus_consolidated_2120.sh" "$OUT/cactus-v4-patch"
  export CACTUS_CONSOLIDATED=$OUT/cactus-v4-patch/cactus_consolidated-2120
fi
export MC_ROOT=$OUT/mc

bash "$SCRIPTS/build_minigraph_cactus.sh" "$NAME" "$REF" seqfile.txt \
  "$(printf 'chr%s ' {1..38} X)" "${MEM_GB:-100}" "${CORES:-20}"

cd "$MC_ROOT/$NAME/publish"
sha256sum "$NAME".* | grep -v checksums | tee "$NAME.checksums.sha256"
cat <<NOTES

Publish $PWD under demos/dog_pangenome/, data before each index, never a
bare \`aws s3 cp\` over an existing object: the bucket has no versioning.
demos/dog_pangenome/$NAME.README.txt in GMOD/jbrowse-components states one
build's dates, clipping and timings; publish it by hand once it describes
these files. Then jb2hubs' website/pangenome-config/buildDogSvCallset.sh
rebuilds the page's callset from the wave VCF.
NOTES
