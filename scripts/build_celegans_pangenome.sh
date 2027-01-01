#!/usr/bin/env bash
#
# A Caenorhabditis elegans pangenome on UCSC ce11: a minigraph graph built here
# from 39 long-read assemblies of wild isolates and the ce11 reference (N2,
# WBcel235, GCF_000002985.6), plus the tabix projections JBrowse queries a
# locus from, each assembly's alignment to ce11 indexed as a lane, four genomes
# aligned to each other as rows, and the walk file, each assembly's route through
# the graph. Hosted under
# https://jbrowse.org/demos/celegans_pangenome/.
#
# The panel is one assembly per wild isotype (CaeNDR's grouping of strains
# that share a genome), the one with the highest contig N50 where NCBI has
# several, leaving out N2-derived laboratory lines (CGC1, the ALT survivor
# lines, BY250, UA44) and assemblies with a contig N50 under 1 Mb:
#   - CB4856, the Hawaiian strain, telomere to telomere (PRJNA907379)
#   - 8 strains in PacBio Revio and Sequel IIe HiFi from Konan University
#     (PRJDB18776). Its CB4855 is the CGC stock, which CaeNDR puts in isotype
#     CB4858, as it does AB3: both are left out, and differ from its CB4858 by
#     0.4 and 3.7 edits per kb, against 11 to 29 between distinct isotypes.
#     The CB4855 isotype is Sanger's ECA248, its UK stock
#   - 13 strains in PacBio CLR from Lee et al. 2021, Nat Ecol Evol
#     (PRJNA692613); its DL238 is replaced by the more contiguous Sanger one
#   - 15 strains in PacBio Sequel from the Wellcome Sanger Institute
#     (PRJEB26645), whose BioSamples name them by SX lab codes and whose
#     assembly names give the strain
#   - DL226 in PacBio Sequel (PRJNA819174) and JU1395 in ONT (PRJNA622250)
#
# THE ONE THING TO KNOW: minigraph writes no P or W lines, so the graph says
# nothing about which strain carries which allele, and a segment's rank is
# construction order. The callset stage recovers carriage per bubble by
# mapping each assembly back with `minigraph --call` and merging the calls into
# celegans-ce11-minigraph.sv.vcf.gz, one haploid column per strain.
#
# Sequence names: an assembly with assembled molecules (ce11, CB4856, DL226)
# keeps those, renamed <name>#1#chr<chrName>, MT becoming chrM, UCSC's
# spelling, and leaves its unplaced scaffolds out, as the fly and rice builds
# do. The rest are contig or scaffold level with no molecule placed, so
# every sequence is kept as <name>#1#<GenBank accession>.
#
# Requires: datasets (NCBI datasets CLI), unzip, python3, gawk (as `awk`),
#           sort, gzip, coreutils, curl, bgzip and tabix (htslib), minimap2,
#           fasterq-dump (sra-tools), purge_dups, minigraph, gfatools,
#           gfa-to-tabix (6.9.0 or later), seqtk, k8, bcftools, liftoff
# Usage:    bash scripts/build_celegans_pangenome.sh [outdir]
#           THREADS=8 bash scripts/build_celegans_pangenome.sh /mnt/sdb/worm
#           FETCH_ONLY=1 ... downloads, purges, runs the QC and writes
#           graph/*.pansn.fa, then stops before minigraph
#           CALL_MAX_GB=16 caps the memory of each minigraph --call
#
# Every stage is skipped when its output exists, so a re-run resumes.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for tool in datasets unzip python3 awk sort gzip curl bgzip tabix minimap2 fasterq-dump pbcstat calcuts split_fa purge_dups get_seqs minigraph gfatools gfa-to-tabix seqtk k8 bcftools liftoff; do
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

HELPERS=(minigraph_sv_alleles.awk)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUT="${1:-celegans_pangenome}"
mkdir -p "$OUT"
cd "$OUT"
mkdir -p ncbi graph logs

export LC_ALL=C
THREADS="${THREADS:-8}"
CALL_MAX_GB="${CALL_MAX_GB:-16}"
GRAPH=celegans-ce11-minigraph
REF=ce11

# THE REFERENCE MUST BE FIRST: minigraph is incremental, so this order is the
# graph's construction order and what SR records. The complete and HiFi
# assemblies come next, so the graph's backbone is built from the most
# contiguous ones. Names become PanSN sample prefixes, so no '#', '/' or
# whitespace.
PANEL="GCF_000002985.6 ce11
GCA_028201415.1 CB4856
GCA_054661295.1 KR314
GCA_054661335.1 CB4858
GCA_054661275.1 RC301
GCA_045866515.1 AB1
GCA_054661355.1 CB4857
GCA_054661395.1 CB4853
GCA_054661315.1 CB4932
GCA_054661415.1 CB4852
GCA_022984815.1 DL226
GCA_016989095.1 QX1794
GCA_016989105.1 MY2693
GCA_016989115.1 NIC526
GCA_016989125.1 XZ1516
GCA_016989145.1 NIC2
GCA_016989235.1 MY2147
GCA_016989245.1 JU2600
GCA_016989275.1 JU310
GCA_016989285.1 JU2526
GCA_016989295.1 EG4725
GCA_016989365.1 JU1400
GCA_016989385.1 ECA396
GCA_016989455.1 ECA36
GCA_963921135.1 QX1791
GCA_963921055.1 GXW1
GCA_963920975.1 DL238
GCA_963920995.1 DL200
GCA_963921035.1 PB306
GCA_963921075.1 JU775
GCA_963921115.1 LKC34
GCA_963921155.1 QX1211
GCA_963921015.1 PS2025
GCA_963921045.1 JT11398
GCA_963921065.1 JU751
GCA_963921085.1 ECA248
GCA_963920985.1 EG4946
GCA_963920965.1 JU394
GCA_963921095.1 MY23
GCA_013403715.1 JU1395"
printf '%s\n' "$PANEL" | tr ' ' '\t' >panel.tsv

# UCSC ce11.chrom.sizes. The reference FASTA is NCBI's RefSeq copy, so this is
# the check that it is ce11.
CE11_SIZES="chrI 15072434
chrII 15279421
chrIII 13783801
chrIV 17493829
chrV 20924180
chrX 17718942
chrM 13794"
printf '%s\n' "$CE11_SIZES" | tr ' ' '\t' >ce11.chrom.sizes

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

echo "== rename each assembly's sequences into PanSN"
while read -r acc name; do
  dir="ncbi/$acc"
  out="graph/$name.raw.fa"
  # a strain whose PANEL accession changed starts over from its new assembly
  if [ "$(cat "graph/$name.acc" 2>/dev/null)" != "$acc" ]; then
    rm -rf "graph/$name".* "qc/$name".* "purge/$name"
  fi
  [ -s "$out" ] && continue
  # seqid -> new name, from both the GenBank and the RefSeq accession, since
  # the FASTA of a GCF_ assembly names its sequences by RefSeq accession
  python3 -I - "$dir/sequence_report.jsonl" >"$dir/chrommap.tsv" <<'PY'
import json, sys
records = [json.loads(line) for line in open(sys.argv[1])]
molecules = [r for r in records if r.get("role") == "assembled-molecule"]
seen = set()
for r in molecules or records:
    if molecules:
        name = "chrM" if r["chrName"] in ("MT", "M") else "chr" + r["chrName"]
    else:
        name = r["genbankAccession"]
    if name in seen:
        sys.exit(f"{sys.argv[1]}: two sequences named {name}")
    seen.add(name)
    for key in ("genbankAccession", "refseqAccession"):
        if r.get(key):
            print(f"{r[key]}\t{name}")
PY
  awk -v name="$name" '
    FILENAME == ARGV[1] { seq[$1] = $2; next }
    /^>/ { id = substr($1, 2); keep = (id in seq); if (keep) print ">" name "#1#" seq[id]; next }
    keep { print }' "$dir/chrommap.tsv" "$dir/genomic.fna" >"$out.tmp"
  mv "$out.tmp" "$out"
  echo "$acc" >"graph/$name.acc"
done <panel.tsv

# Two Lee et al. assemblies hold allelic duplicates at 90 to 97% identity:
# JU310 is 114 Mb and covers 8.4 Mb of ce11 twice, QX1794 4.2 Mb, where every
# other assembly covers 0.1 to 0.9 Mb twice. purge_dups tells such a copy from
# a real duplication by read depth, so these two are purged with their own
# PacBio reads (Lee et al.'s SRA runs), trimming duplicates at contig ends only
# (get_seqs -e), as purge_dups advises. get_seqs names each piece it keeps
# <accession>_<n>.
PURGE="JU310 SRR13448199
QX1794 SRR13448206"
echo "== purge_dups on the two assemblies with allelic duplicates"
while read -r name run; do
  dir="purge/$name"
  [ -s "graph/$name.purged.fa" ] && continue
  mkdir -p "$dir"
  if [ ! -s "$dir/reads.paf.gz" ] && [ ! -s "$dir/reads.fa" ]; then
    curl -fsSL -o "$dir/$run.sra" "https://sra-pub-run-odp.s3.amazonaws.com/sra/$run/$run"
    fasterq-dump --fasta-unsorted -e "$THREADS" -t "$dir" -o "$dir/reads.fa.tmp" "$dir/$run.sra"
    mv "$dir/reads.fa.tmp" "$dir/reads.fa"
    rm "$dir/$run.sra"
  fi
  if [ ! -s "$dir/reads.paf.gz" ]; then
    minimap2 -t "$THREADS" -x map-pb "graph/$name.raw.fa" "$dir/reads.fa" 2>/dev/null | gzip >"$dir/reads.paf.gz.tmp"
    mv "$dir/reads.paf.gz.tmp" "$dir/reads.paf.gz"
  fi
  (
    cd "$dir"
    pbcstat reads.paf.gz
    calcuts PB.stat >cutoffs 2>calcuts.log
    split_fa "../../graph/$name.raw.fa" >split.fa
    minimap2 -t "$THREADS" -x asm5 -DP split.fa split.fa 2>/dev/null | gzip >split.self.paf.gz
    purge_dups -2 -T cutoffs -c PB.base.cov split.self.paf.gz >dups.bed 2>purge_dups.log
    get_seqs -e dups.bed "../../graph/$name.raw.fa"
  )
  mv "$dir/purged.fa" "graph/$name.purged.fa"
  awk -v n="$name" '{ c[$4]++; b[$4] += $3 - $2 } END { printf "  %-8s", n; for (t in c) printf " %s %d (%.2f Mb)", t, c[t], b[t] / 1e6; print "" }' "$dir/dups.bed"
  rm -f "$dir/reads.fa"
done < <(printf '%s\n' "$PURGE")

# Input QC. Minigraph-Cactus ignores soft-masking and advises against
# hard-masking, and minigraph needs neither, so nothing is masked. Each
# assembly is aligned to ce11, and its contigs under 2 Mb to itself, and three
# kinds of contig are dropped, each listed in qc/<name>.dropped.tsv:
#   - lowgc: under 5% or over 95% GC, the homopolymer contigs of up to 80 kb
#     that several PacBio CLR assemblies hold and no genome has
#   - mito: most of its aligned bases on chrM. Only some assemblies carry one,
#     some as concatemers, so the graph's chrM is ce11's alone
#   - contained: 90% of it inside a longer contig of the same assembly at 97%
#     identity or more, a redundant haplotig
# Contigs that align nowhere and are not lowgc stay: minigraph places only
# what it can anchor, and a novel insertion shared by strains is anchored by
# the first strain that carries it.
echo "== QC: drop low-GC junk, mitochondrial and contained contigs"
mkdir -p qc
while read -r _ name; do
  raw="graph/$name.raw.fa"
  [ -s "graph/$name.purged.fa" ] && raw="graph/$name.purged.fa"
  out="graph/$name.pansn.fa"
  [ -s "$out" ] && continue
  if [ "$name" = "$REF" ]; then
    cp "$raw" "$out"
    continue
  fi
  if [ ! -s "qc/$name.vsref.paf" ]; then
    minimap2 -t "$THREADS" -cx asm20 --secondary=no "graph/$REF.raw.fa" "$raw" >"qc/$name.vsref.paf.tmp" 2>/dev/null
    mv "qc/$name.vsref.paf.tmp" "qc/$name.vsref.paf"
  fi
  if [ ! -f "qc/$name.self.paf" ]; then
    awk '/^>/ { if (h && length(s) < 2000000) print h "\n" s; h = $0; s = ""; next } { s = s $0 }
      END { if (h && length(s) < 2000000) print h "\n" s }' "$raw" >"qc/$name.small.fa"
    # secondaries stay: each contig's primary hit is itself
    if [ -s "qc/$name.small.fa" ]; then
      minimap2 -t "$THREADS" -cx asm5 -N 20 -p 0.5 "$raw" "qc/$name.small.fa" >"qc/$name.self.paf.tmp" 2>/dev/null
    else
      : >"qc/$name.self.paf.tmp"
    fi
    mv "qc/$name.self.paf.tmp" "qc/$name.self.paf"
    rm -f "qc/$name.small.fa"
  fi
  python3 -I - "$raw" "qc/$name.vsref.paf" "qc/$name.self.paf" >"qc/$name.dropped.tsv" <<'PY'
import sys
from collections import defaultdict

fasta, vsref, self_paf = sys.argv[1:]


def union_len(intervals):
    total, end = 0, -1
    for s, e in sorted(intervals):
        if e > end:
            total += e - max(s, end)
            end = e
    return total


length, gc, acgt = {}, defaultdict(int), defaultdict(int)
for line in open(fasta):
    if line.startswith(">"):
        name = line[1:].split()[0]
        length[name] = 0
    else:
        s = line.strip().upper()
        length[name] += len(s)
        gc[name] += s.count("G") + s.count("C")
        acgt[name] += len(s) - s.count("N")

aligned, on_chrm = defaultdict(list), defaultdict(int)
for line in open(vsref):
    f = line.split("\t")
    if "tp:A:P" in line:
        aligned[f[0]].append((int(f[2]), int(f[3])))
        if f[5].endswith("#chrM"):
            on_chrm[f[0]] += int(f[3]) - int(f[2])

inside = defaultdict(lambda: defaultdict(list))
for line in open(self_paf):
    f = line.split("\t")
    q, t = f[0], f[5]
    if q != t and length[t] > length[q] and int(f[9]) >= 0.97 * int(f[10]):
        inside[q][t].append((int(f[2]), int(f[3])))

for name, l in length.items():
    frac_gc = gc[name] / max(acgt[name], 1)
    bases = union_len(aligned[name])
    host = next((t for t, iv in inside[name].items() if union_len(iv) >= 0.9 * l), None)
    if frac_gc < 0.05 or frac_gc > 0.95:
        print(f"{name}\t{l}\tlowgc\tgc={frac_gc:.3f}")
    elif bases and on_chrm[name] >= 0.5 * bases:
        print(f"{name}\t{l}\tmito\taligned={bases}")
    elif host:
        print(f"{name}\t{l}\tcontained\tin={host}")
PY
  awk 'FILENAME == ARGV[1] { drop[">" $1] = 1; next }
    /^>/ { keep = !($1 in drop) } keep' "qc/$name.dropped.tsv" "$raw" >"$out.tmp"
  mv "$out.tmp" "$out"
  awk -v n="$name" '{ c[$3]++; b[$3] += $2 }
    END { printf "  %-8s", n; for (r in c) printf " %s %d (%.0f kb)", r, c[r], b[r] / 1000; print "" }' "qc/$name.dropped.tsv"
done <panel.tsv
while read -r _ name; do
  [ -f "qc/$name.dropped.tsv" ] && awk -v n="$name" '{ print n "\t" $0 }' "qc/$name.dropped.tsv"
done <panel.tsv >qc.dropped.tsv
awk '{ c[$4]++; b[$4] += $3 } END { for (r in c) printf "  all: %s %d contigs, %.1f Mb\n", r, c[r], b[r] / 1e6 }' qc.dropped.tsv

echo "== audit: every assembly is 95 to 110 Mb; ce11 is UCSC's"
sizes_ok=1
while read -r _ name; do
  awk '/^>/ { if (n) print n "\t" len; n = $1; sub(/^>[^#]*#1#/, "", n); len = 0; next }
    { len += length($0) } END { if (n) print n "\t" len }' "graph/$name.pansn.fa" >"graph/$name.chrom.sizes"
  awk -v n="$name" '{ total += $2; count++ }
    END { printf "  %-8s %4d sequences %6.1f Mb\n", n, count, total / 1e6
      if (total < 95e6 || total > 110e6) { print "  ^ not 95 to 110 Mb" > "/dev/stderr"; exit 1 } }' \
    "graph/$name.chrom.sizes" || sizes_ok=0
done <panel.tsv
[ "$sizes_ok" = 1 ] || { echo "refusing: an assembly is not 95 to 110 Mb" >&2; exit 1; }
if ! diff <(sort ce11.chrom.sizes) <(sort "graph/$REF.chrom.sizes"); then
  echo "refusing: the reference's chromosomes are not ce11's" >&2
  exit 1
fi
if [ "${FETCH_ONLY:-0}" = 1 ]; then
  echo "FETCH_ONLY=1: stopping before minigraph"
  exit 0
fi

echo "== minigraph over ce11 and the panel, in panel order"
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
  grep -vcE '^[A-Za-z0-9_.-]+#1#(chr(I|II|III|IV|V|X|M)|[A-Z]+[0-9]+\.[0-9]+(_[0-9]+)?)$' || true)
[ "$bad" -eq 0 ] || { echo "refusing: $bad SN tags are neither <name>#1#chr<I-V|X|M> nor <name>#1#<accession>[_<piece>]" >&2; exit 1; }
dups=$(awk '$1=="S"{print $2}' "$GRAPH.rgfa" | sort | uniq -d | awk 'NR<=5')
[ -z "$dups" ] || { echo "refusing: duplicate segment ids: $dups" >&2; exit 1; }
# rank 0 is ce11 alone, and each of its chromosomes sums to ce11's length
awk '$1=="S" { sn = ""; sr = ""
    for (i = 4; i <= NF; i++) { if ($i ~ /^SN:Z:/) sn = substr($i, 6); if ($i ~ /^SR:i:/) sr = substr($i, 6) }
    if (sr == 0) len[sn] += length($3) }
  END { for (s in len) print s "\t" len[s] }' "$GRAPH.rgfa" | sed "s/^$REF#1#//" | sort >"$GRAPH.rank0.sizes"
if ! diff <(sort ../ce11.chrom.sizes) "$GRAPH.rank0.sizes"; then
  echo "refusing: the rank-0 thread is not ce11's seven sequences" >&2
  exit 1
fi
echo "  SN tags clean, no duplicate ids, rank 0 is ce11's seven sequences"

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
# package leaves out; this is the revision the fly and rice callsets use.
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
    # `gfatools bubble` line, in the same order for every assembly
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
if [ ! -s "$GRAPH.sv.vcf.gz" ]; then
  {
    awk '{ printf "##contig=<ID=%s,length=%d>\n", $1, $2 }' ce11.chrom.sizes
    echo '##INFO=<ID=END,Number=1,Type=Integer,Description="End of the bubble">'
    echo '##INFO=<ID=AN,Number=1,Type=Integer,Description="Number of called alleles">'
    paste "${CALLS[@]}" | k8 calls/mgutils.js merge -s calls/samples.txt - |
      sed "s/^$REF#1#//"
  } >calls/merged.bed
  # -r0: the first column, ce11, is allele 0; -a: up to one allele per
  # assembly. The ID is the bubble's end segments, a record whose reference
  # call is not allele 0 is dropped, and so is the reference's own column.
  k8 calls/mgutils-es6.js merge2vcf -r0 -a "${#CALLS[@]}" calls/merged.bed |
    awk -f "$SCRIPT_DIR/minigraph_sv_alleles.awk" |
    bcftools annotate --set-id '%INFO/VS%INFO/VE' -Ou |
    bcftools view -i 'GT[0]="ref"' -Ou |
    bcftools view -s "^$REF" -Ou |
    bcftools sort -Oz -o "$GRAPH.sv.vcf.gz.tmp"
  mv "$GRAPH.sv.vcf.gz.tmp" "$GRAPH.sv.vcf.gz"
  tabix -f -p vcf "$GRAPH.sv.vcf.gz"
  rm calls/merged.bed
fi

# THE WALKS: minigraph's rGFA has no W lines, so each assembly is mapped onto
# the graph once more, with --vc writing its path as segment ids, and
# `gfa-to-tabix from-gaf` turns each alignment into one W line, its indels of
# 50 bp and over added to the graph, and takes ce11's walk from its rank-0
# segments.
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

# THE LANES: the QC stage's alignment of each assembly to ce11, minimap2 rather
# than minigraph, with the PanSN prefixes dropped, so a lane names its own
# contigs, indexed as one PIF per strain.
mkdir -p vsref
while read -r _ name; do
  [ "$name" = "$REF" ] && continue
  pif="vsref/${name}_vs_$REF.pif.gz"
  [ -s "$pif" ] && continue
  awk -v OFS='\t' '{ sub(/^[^#]*#[^#]*#/, "", $1); sub(/^[^#]*#[^#]*#/, "", $6); print }' \
    "qc/$name.vsref.paf" >"vsref/${name}_vs_$REF.paf"
  jb make-pif "vsref/${name}_vs_$REF.paf" --out "$pif" --csi
  rm "vsref/${name}_vs_$REF.paf"
done <panel.tsv

# THE ROWS: every pair of four genomes aligned to each other, so a stack of
# these strains joins each row to the next. The PanSN prefix on each sequence
# name maps a record to its assembly.
ROWS=(ce11 CB4856 CB4852 DL238)
if [ ! -s rows/celegans_rows.pif.gz ]; then
  mkdir -p rows
  for ((i = 0; i < ${#ROWS[@]}; i++)); do
    for ((j = i + 1; j < ${#ROWS[@]}; j++)); do
      minimap2 -t "$THREADS" -cx asm20 --secondary=no \
        "graph/${ROWS[$i]}.pansn.fa" "graph/${ROWS[$j]}.pansn.fa" 2>/dev/null
    done
  done >rows/celegans_rows.paf
  jb make-pif rows/celegans_rows.paf --out rows/celegans_rows.pif.gz --csi
  rm rows/celegans_rows.paf
fi

# THE LANES' GENES: ce11's RefSeq genes lifted onto each assembly by Liftoff,
# under the assembly's own contig names, so a lane draws its strain's gene
# models. Liftoff aligns each gene's sequence to the assembly and writes on the
# gene how much of it aligned (coverage) and at what identity (sequence_ID); a
# gene it cannot place goes to <name>.unmapped.txt, and it places none of the
# 15,363 piRNA genes on any strain.
mkdir -p liftoff
strip_pansn() { sed 's/^>[^#]*#[^#]*#/>/' "$1"; }
if [ ! -s liftoff/$REF.ncbiRefSeq.gff ]; then
  curl -fsS "https://jbrowse.org/ucsc/$REF/ncbiRefSeq.gff.gz" | gzip -dc >liftoff/$REF.ncbiRefSeq.gff.tmp
  mv liftoff/$REF.ncbiRefSeq.gff.tmp liftoff/$REF.ncbiRefSeq.gff
fi
if [ ! -s liftoff/$REF.fa ]; then
  strip_pansn "graph/$REF.pansn.fa" >liftoff/$REF.fa.tmp
  mv liftoff/$REF.fa.tmp liftoff/$REF.fa
fi
while read -r _ name; do
  [ "$name" = "$REF" ] && continue
  gff="liftoff/$name.liftoff.gff3.gz"
  [ -s "$gff.csi" ] && continue
  cp "graph/$name.chrom.sizes" "liftoff/$name.chrom.sizes"
  # a killed run's alignments would be read as finished ones
  rm -rf "liftoff/$name.tmp"
  strip_pansn "graph/$name.pansn.fa" >"liftoff/$name.fa"
  liftoff -g liftoff/$REF.ncbiRefSeq.gff -o "liftoff/$name.liftoff.gff3" \
    -u "liftoff/$name.unmapped.txt" -dir "liftoff/$name.tmp" -p "$THREADS" \
    "liftoff/$name.fa" liftoff/$REF.fa >"logs/$name.liftoff.log" 2>&1
  jb sort-gff "liftoff/$name.liftoff.gff3" | bgzip >"$gff"
  tabix -f -C -p gff "$gff"
  rm -r "liftoff/$name.fa"* "liftoff/$name.liftoff.gff3" "liftoff/$name.tmp"
done <panel.tsv

echo
echo "Built in $PWD:"
ls -l "$GRAPH".*
sha256sum "$GRAPH".* qc.dropped.tsv sources.sha256.tsv | tee checksums.sha256
cat <<'NOTES'

Publish under demos/celegans_pangenome/ with demos/celegans_pangenome/README.txt
(in GMOD/jbrowse-components) beside the data, never a bare `aws s3 cp` over an
existing object: the bucket has no versioning.
NOTES
