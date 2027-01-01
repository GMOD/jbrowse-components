#!/usr/bin/env bash
#
# A rice pangenome on the T2T Nipponbare reference AGIS-1.0
# (GCF_034140825.1): a minigraph graph built here from 47 chromosome-scale NCBI
# assemblies, plus the tabix projections JBrowse queries a locus from. Hosted
# under https://jbrowse.org/demos/rice_pangenome/, read by
# website/pangenome-config/rice-agis1.json in GMOD/jb2hubs.
#
# The panel is the newest and most contiguous NCBI rice assemblies, contig N50
# 18 Mb or more:
#   - 37 of the 67 HiFi + ONT assemblies of PRJNA1276249 (Zhejiang University,
#     2025-26; the Nat Genet 2025 rice centromere paper, doi
#     10.1038/s41588-025-02365-1): 31 cultivated and 3 weedy O. sativa and 3
#     wild O. rufipogon. Its African O. glaberrima and O. barthii are left
#     out, and so are members under 18 Mb and look-alike Chinese lines.
#   - Kasalath (aus) and IR64 (indica) from PRJNA1311239, and Moroberekan
#     (tropical japonica), so aus and the upland japonicas are not left to
#     guesswork
#   - Complete Genome indica ZH8015, T197 and FNA, and the japonicas Udai21,
#     Changxianggeng 1813, Balilla and Wuyunjing 8
#
# THE ONE THING TO KNOW: minigraph writes no P or W lines, so the graph says
# nothing about which accession carries which allele, and a segment's rank is
# construction order. The callset stage recovers carriage per bubble by
# mapping each assembly back with `minigraph --call` and merging the calls into
# rice-agis1-minigraph.vcf.gz, one haploid column per assembly, as jb2hubs'
# buildRiceSvStates.sh does for the portal.
#
# Sequence names: each assembly's own sequence report says which sequence is
# which chromosome. The twelve nuclear chromosomes are kept and renamed
# <name>#1#chr<N>, the UCSC names in GenArk's chromAlias for AGIS-1.0, so the
# graph loads on that assembly's NC_089035.1 to NC_089046.1. Organelles,
# unplaced and unlocalized scaffolds stay out.
#
# Requires: datasets (NCBI datasets CLI), unzip, python3, gawk (as `awk`),
#           sort, gzip, coreutils, curl, bgzip and tabix (htslib), minigraph,
#           gfatools, gfa-to-tabix (6.9.0 or later), seqtk, k8, bcftools,
#           minimap2, liftoff, miniprot, and the jbrowse CLI (or npx, which
#           fetches it)
# Usage:    bash scripts/build_rice_pangenome.sh [outdir]
#           THREADS=8 bash scripts/build_rice_pangenome.sh /mnt/sdb/rice
#           FETCH_ONLY=1 ... downloads and writes graph/*.pansn.fa and the
#           Minigraph-Cactus inputs mc/*.pansn.fa, then stops before
#           minigraph; build_rice_pangenome_cactus.sh runs it so
#           CALL_MAX_GB=24 caps the memory of each minigraph --call, which
#           peaks at 16 to 19 GB of RAM, so an overrun stops the script
#           LANES="Nipponbare IR64 Kasalath PI653432" picks the lanes and their
#           order, top to bottom
#
# Every stage is skipped when its output exists, so a re-run resumes.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for tool in datasets unzip python3 awk sort gzip curl bgzip tabix minigraph gfatools gfa-to-tabix seqtk k8 bcftools minimap2 liftoff miniprot; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

HELPERS=(split_mixed_molecule.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUT="${1:-rice_pangenome}"
mkdir -p "$OUT"
cd "$OUT"
mkdir -p ncbi graph logs

export LC_ALL=C
THREADS="${THREADS:-8}"
CALL_MAX_GB="${CALL_MAX_GB:-24}"
GRAPH=rice-agis1-minigraph
REF=Nipponbare

# THE REFERENCE MUST BE FIRST: minigraph is incremental, so this order is the
# graph's construction order and what SR records. Names become PanSN sample
# prefixes, so no '#', '/' or whitespace. Within the 67-accession set the
# order is cultivated, weedy, wild; the T2T and HiFi singles follow.
PANEL="GCF_034140825.1 Nipponbare
GCA_052000205.1 SL001
GCA_055775305.1 SL010
GCA_055775405.1 SL019
GCA_051999345.1 SL022
GCA_051999975.1 SL028
GCA_055775355.1 SL032
GCA_052000165.1 SL039
GCA_055775345.1 SL044
GCA_051999355.1 SL084
GCA_055775325.1 SL102
GCA_051999325.1 SL120
GCA_051999185.1 SL121
GCA_051999965.1 SL126
GCA_051999645.1 SL127
GCA_051999865.1 SL129
GCA_051999565.1 SL133
GCA_051999775.1 SL167
GCA_052000005.1 SL177
GCA_051999725.1 SL187
GCA_051999175.1 SL190
GCA_051999655.1 SL202
GCA_051999125.1 SL203
GCA_052000235.1 9311
GCA_052000285.1 J4155S
GCA_055776325.1 NJ11
GCA_055776135.1 XL628S
GCA_052000335.1 Zag
GCA_055776125.1 Cempo-Abang
GCA_055776245.1 Cempo-Ireng
GCA_055776205.1 Balatinaw
GCA_055776225.1 Pulut-Hitam-2
GCA_055776365.1 CX20
GCA_055776265.1 YZ-2
GCA_055776285.1 PI653432
GCA_051999005.1 CW06
GCA_051998715.1 CW09
GCA_051998695.1 CW15
GCA_055690895.1 Kasalath
GCA_055690995.1 IR64
GCA_058969475.1 Moroberekan
GCA_034818605.1 ZH8015
GCA_052759605.1 T197
GCA_054286825.1 FNA
GCA_055397395.1 Udai21
GCA_026167685.1 Changxianggeng1813
GCA_054130845.1 Balilla
GCA_054130905.1 Wuyunjing8"
printf '%s\n' "$PANEL" | tr ' ' '\t' >panel.tsv

# GenArk's GCF_034140825.1.chrom.sizes.txt for the twelve chromosomes, under
# their chromAlias UCSC names: the check that the reference is AGIS-1.0.
REF_SIZES="chr1 43929697
chr2 36447916
chr3 37399924
chr4 36078568
chr5 30400764
chr6 32122276
chr7 29936421
chr8 28605474
chr9 27474823
chr10 23931887
chr11 31111469
chr12 28271460"
printf '%s\n' "$REF_SIZES" | tr ' ' '\t' >ref.chrom.sizes

echo "== fetch each assembly with its sequence report"
while read -r acc name; do
  dir="ncbi/$acc"
  if [ ! -s "$dir/fna.sha256" ]; then
    rm -rf "$dir" "$dir.tmp" "ncbi/$acc.zip"
    datasets download genome accession "$acc" --include genome,seq-report \
      --filename "ncbi/$acc.zip" --no-progressbar
    unzip -o -q "ncbi/$acc.zip" -d "$dir.tmp"
    mkdir -p "$dir"
    data="$dir.tmp/ncbi_dataset/data"
    mv "$data/$acc"/*.fna "$dir/genomic.fna"
    mv "$data/$acc/sequence_report.jsonl" "$dir/"
    mv "$data/assembly_data_report.jsonl" "$dir/"
    rm -rf "$dir.tmp" "ncbi/$acc.zip"
    sha256sum "$dir/genomic.fna" | awk -v n="$name" -v a="$acc" '{print n "\t" a "\t" $1}' >"$dir/fna.sha256"
  fi
  echo "  $name $(cut -f3 "$dir/fna.sha256")"
done <panel.tsv
while read -r acc _; do cat "ncbi/$acc/fna.sha256"; done <panel.tsv >sources.sha256.tsv

echo "== keep each assembly's twelve chromosomes, renamed <name>#1#chr<N>"
while read -r acc name; do
  dir="ncbi/$acc"
  out="graph/$name.pansn.fa"
  [ -s "$out" ] && continue
  # seqid -> chrN, from both the GenBank and the RefSeq accession, since the
  # FASTA of a GCF_ assembly names its sequences by RefSeq accession. A
  # chrName of "01", "Chr1" or "chr01" is chromosome 1.
  python3 -I - "$dir/sequence_report.jsonl" >"$dir/chrommap.tsv" <<'PY'
import json, re, sys
seen = set()
for line in open(sys.argv[1]):
    r = json.loads(line)
    if r.get("role") != "assembled-molecule":
        continue
    m = re.fullmatch(r"(?i:chr)?0*([1-9][0-9]?)", r.get("chrName", ""))
    if not m or not 1 <= int(m.group(1)) <= 12:
        continue
    chrom = "chr" + m.group(1)
    if chrom in seen:
        sys.exit(f"{sys.argv[1]}: two assembled molecules named {chrom}")
    seen.add(chrom)
    for key in ("genbankAccession", "refseqAccession"):
        if r.get(key):
            print(f"{r[key]}\t{chrom}")
PY
  awk -v name="$name" '
    NR == FNR { chrom[$1] = $2; next }
    /^>/ { id = substr($1, 2); keep = (id in chrom); if (keep) print ">" name "#1#" chrom[id]; next }
    keep { print }' "$dir/chrommap.tsv" "$dir/genomic.fna" >"$out.tmp"
  mv "$out.tmp" "$out"
done <panel.tsv

echo "== audit: every assembly has chr1 to chr12; the reference is AGIS-1.0"
while read -r _ name; do
  awk '/^>/ { if (n) print n "\t" len; n = $1; sub(/^>[^#]*#1#/, "", n); len = 0; next }
    { len += length($0) } END { if (n) print n "\t" len }' "graph/$name.pansn.fa" >"graph/$name.chrom.sizes"
  have=$(cut -f1 "graph/$name.chrom.sizes" | sort -V | paste -sd' ')
  printf '  %-20s %s\n' "$name" "$have"
  if ! diff -q <(cut -f1 ref.chrom.sizes | sort) <(cut -f1 "graph/$name.chrom.sizes" | sort) >/dev/null; then
    echo "refusing: $name does not have exactly chr1 to chr12" >&2
    exit 1
  fi
done <panel.tsv
if ! diff <(sort ref.chrom.sizes) <(sort "graph/$REF.chrom.sizes"); then
  echo "refusing: the reference's chromosomes are not AGIS-1.0's" >&2
  exit 1
fi

echo "== mc/: the Minigraph-Cactus inputs, in the reference's chromosome numbering"
# Changxianggeng 1813's GenBank record numbers its chromosomes its own way: its
# chr1 aligns whole to AGIS-1.0's chr10. graph/ keeps NCBI's numbering, which
# the minigraph build was published with; mc/, which
# build_rice_pangenome_cactus.sh reads, names each of its chromosomes after the
# reference chromosome most of it aligns to. Cactus assigned every molecule
# whole to its namesake chromosome (rice-agis1-mc.stats), so none is split.
RENUMBER=(Changxianggeng1813)
mkdir -p mc
while read -r _ name; do
  out="mc/$name.pansn.fa"
  table="mc/$name.renumber.tsv"
  if [[ " ${RENUMBER[*]} " != *" $name "* ]]; then
    ln -sfr "graph/$name.pansn.fa" "$out"
  elif [ ! "$table" -nt "$SCRIPT_DIR/split_mixed_molecule.py" ] || [ ! "$table" -nt "graph/$name.pansn.fa" ]; then
    minimap2 -x asm5 -t "$THREADS" "graph/$REF.pansn.fa" "graph/$name.pansn.fa" </dev/null >"mc/$name.paf"
    python3 -I "$SCRIPT_DIR/split_mixed_molecule.py" rename "mc/$name.paf" "$table.tmp"
    sed 's/^/  /' "$table.tmp"
    for column in 1 2; do
      if ! diff -q <(cut -f1 ref.chrom.sizes | sort) <(cut -f"$column" "$table.tmp" | sort) >/dev/null; then
        echo "refusing: $name's chromosomes do not align one to one to chr1 to chr12" >&2
        exit 1
      fi
    done
    awk -v name="$name" '
      NR == FNR { to[$1] = $2; next }
      /^>/ { c = $1; sub(/^>[^#]*#1#/, "", c); print ">" name "#1#" to[c]; next }
      { print }' "$table.tmp" "graph/$name.pansn.fa" >"$out.tmp"
    rm -f "$out"
    mv "$out.tmp" "$out"
    mv "$table.tmp" "$table"
  fi
  awk '/^>/ { if (n) print n "\t" len; n = $1; sub(/^>[^#]*#1#/, "", n); len = 0; next }
    { len += length($0) } END { if (n) print n "\t" len }' "$out" >"mc/$name.chrom.sizes"
  if ! diff -q <(cut -f1 ref.chrom.sizes | sort) <(cut -f1 "mc/$name.chrom.sizes" | sort) >/dev/null; then
    echo "refusing: mc/$name.pansn.fa does not have exactly chr1 to chr12" >&2
    exit 1
  fi
done <panel.tsv

if [ "${FETCH_ONLY:-0}" = 1 ]; then
  echo "FETCH_ONLY=1: stopping before minigraph"
  exit 0
fi

echo "== minigraph over AGIS-1.0 and the panel, in panel order"
FASTAS=()
while read -r _ name; do FASTAS+=("graph/$name.pansn.fa"); done <panel.tsv
if [ ! -s "graph/$GRAPH.rgfa.gz" ]; then
  start=$(date +%s)
  minigraph -cxggs -t "$THREADS" "${FASTAS[@]}" >"graph/$GRAPH.rgfa.tmp" 2>logs/minigraph.log
  mv "graph/$GRAPH.rgfa.tmp" "graph/$GRAPH.rgfa"
  echo "  minigraph took $(($(date +%s) - start)) s" | tee -a logs/minigraph.log
  bgzip -@ "$THREADS" -k "graph/$GRAPH.rgfa"
fi

echo "== audits: SN tags, segment ids, and the reference thread"
cd graph
[ -s "$GRAPH.rgfa" ] || gzip -dc "$GRAPH.rgfa.gz" >"$GRAPH.rgfa"
gfatools stat "$GRAPH.rgfa" | tee "$GRAPH.stat.txt"
awk '$1=="S"' "$GRAPH.rgfa" | grep -oP 'SN:Z:\K\S+' | sort | uniq -c >"$GRAPH.sn.counts.txt"
bad=$(awk '{print $2}' "$GRAPH.sn.counts.txt" |
  grep -vcE '^[A-Za-z0-9_.-]+#1#chr([1-9]|1[0-2])$' || true)
[ "$bad" -eq 0 ] || { echo "refusing: $bad SN tags do not match <name>#1#chr<1-12>" >&2; exit 1; }
dups=$(awk '$1=="S"{print $2}' "$GRAPH.rgfa" | sort | uniq -d | awk 'NR<=5')
[ -z "$dups" ] || { echo "refusing: duplicate segment ids: $dups" >&2; exit 1; }
# rank 0 is the reference alone, and each of its chromosomes sums to its length
awk '$1=="S" { sn = ""; sr = ""
    for (i = 4; i <= NF; i++) { if ($i ~ /^SN:Z:/) sn = substr($i, 6); if ($i ~ /^SR:i:/) sr = substr($i, 6) }
    if (sr == 0) len[sn] += length($3) }
  END { for (s in len) print s "\t" len[s] }' "$GRAPH.rgfa" | sed "s/^$REF#1#//" | sort >"$GRAPH.rank0.sizes"
if ! diff <(sort ../ref.chrom.sizes) "$GRAPH.rank0.sizes"; then
  echo "refusing: the rank-0 thread is not AGIS-1.0's twelve chromosomes" >&2
  exit 1
fi
echo "  SN tags clean, no duplicate ids, rank 0 is AGIS-1.0's twelve chromosomes"

echo "== projections"
[ -s "$GRAPH.graph.bed.gz" ] || gfa-to-tabix "$GRAPH.rgfa.gz" --layout contig -o "$GRAPH"
if [ ! -s "$GRAPH.bubbles.bed.gz" ]; then
  gfatools bubble "$GRAPH.rgfa" | sort -k1,1 -k2,2n | bgzip >"$GRAPH.bubbles.bed.gz.tmp"
  mv "$GRAPH.bubbles.bed.gz.tmp" "$GRAPH.bubbles.bed.gz"
fi
[ -f "$GRAPH.bubbles.bed.gz.csi" ] || tabix -f -C -p bed "$GRAPH.bubbles.bed.gz"
[ -f "$GRAPH.bubbles.bed.gz.tbi" ] || tabix -f -p bed "$GRAPH.bubbles.bed.gz"
[ -s "$GRAPH.fold10000.graph.bed.gz" ] ||
  gfa-to-tabix fold "$GRAPH.rgfa.gz" --below 10000 --layout anchored --drop-n-skips -o "$GRAPH.fold10000"
rm -f "$GRAPH.rgfa"
cd ..
for f in graph/"$GRAPH".*; do
  case "$f" in *.txt | *.sizes) ;; *) cp -p "$f" . ;; esac
done

echo "== callset: map each assembly back onto the graph, one VCF column each"
# mgutils.js and mgutils-es6.js live in minigraph's misc/, which the bioconda
# package leaves out; this is the revision the hosted callset was built with.
MGUTILS="https://raw.githubusercontent.com/lh3/minigraph/2f569ebe3071fcb242f1bf0eabbb917941b47239/misc"
mkdir -p calls
for js in mgutils.js mgutils-es6.js; do
  if [ ! -s "calls/$js" ]; then
    curl -fsSL -o "calls/$js.part" "$MGUTILS/$js"
    mv "calls/$js.part" "calls/$js"
  fi
done
cut -f2 panel.tsv >calls/samples.txt
CALLS=()
while read -r _ name; do
  out="calls/$name.call.bed"
  if [ ! -s "$out" ]; then
    # --call: the walk this assembly takes through every bubble, one line per
    # `gfatools bubble` line, in the same order for every assembly. Each call
    # loads the whole graph's index; ulimit -v caps its memory at CALL_MAX_GB.
    (
      ulimit -v $((CALL_MAX_GB * 1024 * 1024))
      minigraph -cxasm --call -t "$THREADS" "graph/$GRAPH.rgfa.gz" \
        "graph/$name.pansn.fa" >"$out.tmp" 2>"logs/call.$name.log"
    )
    mv "$out.tmp" "$out"
  fi
  CALLS+=("$out")
done <panel.tsv
if [ "$(for f in "${CALLS[@]}"; do wc -l <"$f"; done | sort -u | wc -l)" -ne 1 ]; then
  echo "error: the call files differ in line count, so their bubbles do not line up" >&2
  exit 1
fi
if [ ! -s "$GRAPH.vcf.gz" ]; then
  {
    awk '{ printf "##contig=<ID=%s,length=%d>\n", $1, $2 }' ref.chrom.sizes
    echo '##INFO=<ID=END,Number=1,Type=Integer,Description="End of the bubble">'
    echo '##INFO=<ID=AN,Number=1,Type=Integer,Description="Number of called alleles">'
    paste "${CALLS[@]}" | k8 calls/mgutils.js merge -s calls/samples.txt - |
      sed "s/^$REF#1#//"
  } >calls/merged.bed
  # -r0: the first column, AGIS-1.0, is allele 0; -a: up to one allele per
  # assembly. The ID is the bubble's end segments, a record whose reference
  # call is not allele 0 is dropped, and so is the reference's own column.
  k8 calls/mgutils-es6.js merge2vcf -r0 -a "${#CALLS[@]}" calls/merged.bed |
    bcftools annotate --set-id '%INFO/VS%INFO/VE' -Ou |
    bcftools view -i 'GT[0]="ref"' -Ou |
    bcftools view -s "^$REF" -Ou |
    bcftools sort -Oz -o "$GRAPH.vcf.gz.tmp"
  mv "$GRAPH.vcf.gz.tmp" "$GRAPH.vcf.gz"
  tabix -f "$GRAPH.vcf.gz"
  rm calls/merged.bed
fi

echo "== walks: map each assembly onto the graph once more, as segment ids"
# minigraph's rGFA has no W lines, so --vc writes each alignment's path as
# segment ids, and `gfa-to-tabix from-gaf` turns each alignment into one W
# line, its indels of 50 bp and over added to the graph, and takes
# Nipponbare's walk from its rank-0 segments.
mkdir -p walks
GAFS=()
while read -r _ name; do
  [ "$name" = "$REF" ] && continue
  out="walks/$name.gaf"
  if [ ! -s "$out" ]; then
    minigraph -cxasm --vc -t "$THREADS" "graph/$GRAPH.rgfa.gz" \
      "graph/$name.pansn.fa" >"$out.tmp" 2>"logs/walks.$name.log"
    mv "$out.tmp" "$out"
  fi
  GAFS+=("$out")
done <panel.tsv
if [ ! -s "$GRAPH.$REF.walks.gz" ]; then
  # a run of N is a gap in an assembly, where an indel is the assembler's guess: the
  # walk stops there, and the walk file marks the stop as a gap
  while read -r _ name; do
    [ "$name" = "$REF" ] || seqtk gap -l 10 "graph/$name.pansn.fa"
  done <panel.tsv >walks/gaps.bed
  gfa-to-tabix from-gaf "graph/$GRAPH.rgfa.gz" "${GAFS[@]}" --gaps walks/gaps.bed -o walks/walks.gfa.gz
  gfa-to-tabix walks/walks.gfa.gz --walks --refs "$REF" --gaps walks/gaps.bed -o "$GRAPH"
  gfa-to-tabix events "$GRAPH.$REF.walks.gz"
fi

echo "== lanes: each assembly aligned to AGIS-1.0 and to the one above it"
# LANES lists the lane order, top to bottom, AGIS-1.0 first. Each assembly is
# aligned to AGIS-1.0, which places its lane under the window, and to its
# neighbour above, so the ribbons between two lanes come from a real alignment
# of that pair. PanSN names (Kasalath#1#chr12) mark which assembly each
# sequence belongs to.
LANES="${LANES:-$REF IR64 Kasalath PI653432}"
mkdir -p lanes/chroms
# one FASTA per chromosome, so each pair is aligned chromosome to chromosome:
# a whole-genome asm20 run outgrew 24 GB at 6 threads
for name in $LANES; do
  [ -s "lanes/chroms/$name.chr12.fa" ] ||
    awk -v d="lanes/chroms/$name" '/^>/ { if (f) close(f); f = d "." substr($1, index($1, "#1#") + 3) ".fa" } { print > f }' \
      "graph/$name.pansn.fa"
done
LANE_PAFS=()
prev=
for name in $LANES; do
  if [ -n "$prev" ]; then
    for upper in $(printf '%s\n' "$REF" "$prev" | sort -u); do
      out="lanes/$upper.$name.primary.paf"
      if [ ! -s "$out" ]; then
        for chrom in $(cut -f1 ref.chrom.sizes); do
          # --eqx: =/X CIGAR operations, which the lanes draw mismatches from
          # --secondary=no: a second-best match would draw as an extra ribbon
          minimap2 -cx asm20 --eqx --secondary=no -t "$THREADS" "lanes/chroms/$upper.$chrom.fa" \
            "lanes/chroms/$name.$chrom.fa" 2>>"logs/lanes.$upper.$name.log"
        done >"$out.tmp"
        mv "$out.tmp" "$out"
      fi
      LANE_PAFS+=("$out")
    done
  fi
  prev=$name
done
# lanes/pif.lanes records the LANES the index was built from, so a run with
# another lane order rebuilds it
if [ ! -s "$GRAPH.primary.lanes.pif.gz" ] || [ "$(cat lanes/pif.lanes 2>/dev/null)" != "$LANES" ]; then
  cat "${LANE_PAFS[@]}" >lanes/lanes.paf
  jb make-pif lanes/lanes.paf --out "$GRAPH.primary.lanes.pif.gz" --csi
  rm lanes/lanes.paf
  printf '%s\n' "$LANES" >lanes/pif.lanes
fi

# Each lane's genes: AGIS-1.0's RefSeq genes lifted over by Liftoff, and
# Kasalath's PSTOL1 protein (BAK26566.1, OsPupK46-2), which AGIS-1.0 lacks,
# placed by miniprot.
if [ ! -s lanes/$REF.gff ]; then
  curl -fsS "https://genome-browser.s3.amazonaws.com/hubs/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1.chromAlias.txt" >lanes/chromAlias.txt
  # the RefSeq GFF names chromosomes NC_089035.1; chromAlias's fifth column
  # gives each one's UCSC name, chr1
  curl -fsS "https://jbrowse.org/hubs/genark/GCF/034/140/825/GCF_034140825.1/GCF_034140825.1_ASM3414082v1_genomic.gff.gz" |
    gzip -dc |
    awk -F'\t' -v OFS='\t' 'NR == FNR { if ($1 ~ /^NC_/) ucsc[$1] = $5; next }
      /^#/ { next }
      ucsc[$1] ~ /^chr[0-9]+$/ { $1 = ucsc[$1]; print }' lanes/chromAlias.txt - >lanes/$REF.gff.tmp
  mv lanes/$REF.gff.tmp lanes/$REF.gff
fi
[ -s lanes/PSTOL1.faa ] ||
  curl -fsS "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=protein&id=BAK26566.1&rettype=fasta&retmode=text" >lanes/PSTOL1.faa
sed "s/^>$REF#1#/>/" "graph/$REF.pansn.fa" >lanes/$REF.fa
for i in $(seq 1 12); do echo "chr$i,chr$i"; done >lanes/chroms.txt
for name in $LANES; do
  [ "$name" = "$REF" ] && continue
  gff="$GRAPH.$name.genes.gff3.gz"
  [ -s "$gff.csi" ] && continue
  sed "s/^>$name#1#/>/" "graph/$name.pansn.fa" >"lanes/$name.fa"
  rm -rf "lanes/$name.liftoff"
  # -chroms: lift each chromosome's genes onto the same chromosome only
  liftoff -g lanes/$REF.gff -o "lanes/$name.liftoff.gff3" -u "lanes/$name.unmapped.txt" \
    -dir "lanes/$name.liftoff" -p "$THREADS" -chroms lanes/chroms.txt \
    "lanes/$name.fa" lanes/$REF.fa >"logs/lanes.$name.liftoff.log" 2>&1
  # --gff: miniprot's mRNA and CDS lines; --outs=0.8: only placements scoring
  # 80% of the best. The awk keeps a placement 90% identical or more, filed
  # under a gene named PSTOL1: an assembly without PSTOL1 still places the
  # protein, at about 40%, on a kinase elsewhere on chr12.
  miniprot -t "$THREADS" --gff --outs=0.8 "lanes/$name.fa" lanes/PSTOL1.faa 2>"logs/lanes.$name.miniprot.log" |
    awk -F'\t' -v OFS='\t' '
      /^#/ { next }
      $3 == "mRNA" { keep = match($9, /Identity=[0-9.]+/) && +substr($9, RSTART + 9, RLENGTH - 9) >= 0.9
        if (!keep) next
        n++; gene = "PSTOL1-" n
        print $1, "miniprot", "gene", $4, $5, $6, $7, ".", "ID=" gene ";Name=PSTOL1"
        sub(/^ID=[^;]+/, "&;Parent=" gene ";Name=PSTOL1", $9); print; next }
      $3 == "CDS" && keep { print }' >"lanes/$name.pstol1.gff3"
  cat "lanes/$name.liftoff.gff3" "lanes/$name.pstol1.gff3" >"lanes/$name.genes.gff3"
  jb sort-gff "lanes/$name.genes.gff3" | bgzip >"$gff"
  tabix -f -C -p gff "$gff"
  cp "graph/$name.chrom.sizes" "$GRAPH.$name.chrom.sizes"
  rm -rf "lanes/$name.fa" "lanes/$name.fa.fai" "lanes/$name.liftoff" "lanes/$name.genes.gff3"
done

echo
echo "Built in $PWD:"
ls -l "$GRAPH".*
sha256sum "$GRAPH".* | tee checksums.sha256
cat <<'NOTES'

Publish under demos/rice_pangenome/ with a README.txt beside the data
(demos/rice_pangenome/README.txt in GMOD/jbrowse-components), never a bare
`aws s3 cp` over an existing object: the bucket has no versioning.
NOTES
