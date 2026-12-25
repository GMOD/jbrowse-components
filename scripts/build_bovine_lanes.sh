#!/usr/bin/env bash
#
# Bovine assemblies across three published structural variants, each assembly
# aligned to the one stacked under it, for the multi-way synteny lanes on the
# cattle pangenome tutorial. Every band is a real pairwise alignment with a
# CIGAR, and every lane draws a gene model: bosTau9's NCBI RefSeq genes in the
# window, placed on each assembly by Liftoff.
#
# The assemblies are the ones the bovine super-pangenome graph was built from
# (Leonard et al. 2023), so a lane and the graph's path for the same assembly
# describe the same sequence.
#
#   hspa1a   chr23  the 11 kb HSPA1B segment ARS-UCD1.2 lacks (Leonard et al. 2022)
#   kit      chr6   the 14.3 kb repeat upstream of KIT (Milia et al. 2025)
#   tas2r46  chr5   the 17 kb deletion of TAS2R46 in gaur (Leonard et al. 2022)
#
# For each locus the script finds where the bosTau9 window falls in each
# assembly, fetches that stretch, aligns each row to the row under it, and lifts
# the alignments and the genes back onto the assemblies' own contigs.
#
# Requires: curl, unzip, python3, samtools, bgzip and tabix (htslib), minimap2,
#           liftoff, agc (for the gaur assembly, archived as AGC on Zenodo)
# Usage:    bash build_bovine_lanes.sh [outdir]
#
# Your own assemblies: replace ASSEMBLIES (a code, a display name and a
# bgzipped FASTA, or a URL the script fetches one from) and LOCI (a name, a
# bosTau9 window and the codes stacked under bosTau9, top to bottom).

set -euo pipefail

OUT="${1:-bovine_lanes}"
THREADS="${THREADS:-8}"

for tool in curl unzip python3 samtools bgzip tabix minimap2 liftoff agc; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUT"/{asm,loci,genes}
cd "$OUT"

NCBI=https://ftp.ncbi.nlm.nih.gov/genomes/all
ASSEMBLIES=$(
  cat <<EOF
ANG	Angus (UOA_Angus_1)	$NCBI/GCA/003/369/685/GCA_003369685.2_UOA_Angus_1/GCA_003369685.2_UOA_Angus_1_genomic.fna.gz
SIM	Simmental (ARS_Simm1.0)	$NCBI/GCA/018/282/465/GCA_018282465.1_ARS_Simm1.0/GCA_018282465.1_ARS_Simm1.0_genomic.fna.gz
HIG	Highland (ARS_UNL_Btau-highland_paternal_1.0_alt)	$NCBI/GCA/009/493/655/GCA_009493655.1_ARS_UNL_Btau-highland_paternal_1.0_alt/GCA_009493655.1_ARS_UNL_Btau-highland_paternal_1.0_alt_genomic.fna.gz
BIS	Bison (ARS-UCSC_bison1.0)	$NCBI/GCA/018/282/365/GCA_018282365.1_ARS-UCSC_bison1.0/GCA_018282365.1_ARS-UCSC_bison1.0_genomic.fna.gz
YAK	Yak (ARS_UNL_BGru_maternal_1.0_p)	$NCBI/GCA/009/493/645/GCA_009493645.1_ARS_UNL_BGru_maternal_1.0_p/GCA_009493645.1_ARS_UNL_BGru_maternal_1.0_p_genomic.fna.gz
GAU	Gaur (Leonard et al. 2022, hifiasm)	agc:G_hifiasm
EOF
)

LOCI=$(
  cat <<EOF
hspa1a	chr23:27508000-27536000	ANG GAU BIS YAK
kit	chr6:70050000-70260000	SIM ANG
tas2r46	chr5:98575000-98615000	HIG ANG GAU
EOF
)

AGC_ARCHIVE=https://zenodo.org/api/records/5906579/files/bovine_pangenome_assemblies.agc/content

echo "== bosTau9 and its RefSeq genes"
if [ ! -s asm/bosTau9.fa.gz.fai ]; then
  curl -fsSL https://genome-browser.s3.amazonaws.com/goldenPath/bosTau9/bigZips/bosTau9.fa.gz |
    gzip -dc | bgzip -@ "$THREADS" >asm/bosTau9.fa.gz
  samtools faidx asm/bosTau9.fa.gz
fi
for f in ncbiRefSeq.gff.gz ncbiRefSeq.gff.gz.csi; do
  [ -s "bosTau9.$f" ] || { curl -fsSL -o "bosTau9.$f.part" "https://jbrowse.org/ucsc/bosTau9/$f"; mv "bosTau9.$f.part" "bosTau9.$f"; }
done

echo "== the assemblies"
while IFS=$'\t' read -r code _ source; do
  fa="asm/$code.fa.gz"
  [ -s "asm/$code.chrom.sizes" ] && continue
  case "$source" in
  agc:*)
    [ -s asm/bovine_pangenome_assemblies.agc ] ||
      curl -fL --retry 20 -C - -o asm/bovine_pangenome_assemblies.agc "$AGC_ARCHIVE"
    agc getset asm/bovine_pangenome_assemblies.agc "${source#agc:}" >"asm/$code.fa"
    [ -s "asm/$code.fa" ] || {
      echo "error: agc wrote no sequence for sample '${source#agc:}'; the archive's samples are:" >&2
      agc listset asm/bovine_pangenome_assemblies.agc >&2
      rm -f "asm/$code.fa"
      exit 1
    }
    bgzip -@ "$THREADS" -c "asm/$code.fa" >"$fa"
    rm "asm/$code.fa"
    ;;
  *) curl -fsSL "$source" | gzip -dc | bgzip -@ "$THREADS" >"$fa" ;;
  esac
  samtools faidx "$fa"
  cut -f1,2 "$fa.fai" >"asm/$code.chrom.sizes"
done <<<"$ASSEMBLIES"

echo "== each bosTau9 window, and where it falls in each assembly"
: >loci/windows.fa
while IFS=$'\t' read -r locus window _; do
  samtools faidx asm/bosTau9.fa.gz "$window" | sed "1s/.*/>$locus/" >>loci/windows.fa
done <<<"$LOCI"
# a changed LOCI table invalidates every assembly's window alignments
cmp -s loci/windows.fa loci/windows.mapped.fa || rm -f loci/*.windows.paf
while IFS=$'\t' read -r code _; do
  [ -s "loci/$code.windows.paf" ] && continue
  # asm20 tolerates the 1 to 2% divergence of yak, bison and gaur from cattle
  minimap2 -c -x asm20 -t "$THREADS" "asm/$code.fa.gz" loci/windows.fa 2>/dev/null >"loci/$code.windows.paf.tmp"
  mv "loci/$code.windows.paf.tmp" "loci/$code.windows.paf"
done <<<"$ASSEMBLIES"
cp loci/windows.fa loci/windows.mapped.fa
# Each assembly's stretch is anchored on the window's longest primary
# alignment of MAPQ 5 or more: the hits on that contig that land where the
# anchor places the window, give or take half a window, set its ends, so a hit
# in a repeat elsewhere on the contig cannot stretch the span by megabases. The
# last two columns, the stretch's length and the window's, show a bad one.
python3 - "$LOCI" "$ASSEMBLIES" <<'PY' >loci/regions.tsv
import sys

loci = [line.split('\t') for line in sys.argv[1].splitlines()]
codes = [line.split('\t')[0] for line in sys.argv[2].splitlines()]
for code in codes:
    hits = []
    for line in open(f'loci/{code}.windows.paf'):
        f = line.rstrip('\n').split('\t')
        if 'tp:A:P' in f[12:] and int(f[11]) >= 5:
            hits.append({'locus': f[0], 'qlen': int(f[1]), 'qs': int(f[2]), 'qe': int(f[3]),
                         'strand': f[4], 'contig': f[5], 'ts': int(f[7]), 'te': int(f[8])})
    for locus, _, _ in loci:
        mine = [h for h in hits if h['locus'] == locus]
        if not mine:
            sys.exit(f'{code} has no primary alignment of MAPQ 5 or more to {locus}')
        anchor = max(mine, key=lambda h: h['qe'] - h['qs'])
        length = anchor['qlen']
        if anchor['strand'] == '+':
            lo = anchor['ts'] - anchor['qs']
            hi = anchor['te'] + length - anchor['qe']
        else:
            lo = anchor['ts'] - (length - anchor['qe'])
            hi = anchor['te'] + anchor['qs']
        near = [h for h in mine if h['contig'] == anchor['contig']
                and h['te'] > lo - length // 2 and h['ts'] < hi + length // 2]
        start = min(h['ts'] for h in near)
        end = max(h['te'] for h in near)
        print(f"{locus}\t{code}\t{anchor['contig']}\t{start + 1}\t{end}\t{end - start}\t{length}")
PY
# locus, assembly, contig, start, end, stretch length, window length
cat loci/regions.tsv

echo "== each locus's stretches, aligned row to row"
while IFS=$'\t' read -r locus window rows; do
  : >"loci/$locus.paf"
  ref="${window%%:*}"
  range="${window#*:}"
  samtools faidx asm/bosTau9.fa.gz "$window" | sed "1s/.*/>bosTau9#0#$ref:$range/" >"loci/$locus.bosTau9.fa"
  prev=bosTau9
  for code in $rows; do
    read -r contig start end < <(awk -F'\t' -v l="$locus" -v c="$code" '$1==l && $2==c {print $3, $4, $5}' loci/regions.tsv)
    samtools faidx "asm/$code.fa.gz" "$contig:$start-$end" |
      sed "1s/.*/>$code#0#$contig:$start-$end/" >"loci/$locus.$code.fa"
    # -c writes the CIGAR the lanes draw indels from, --eqx splits its matches
    #   from its mismatches
    # --secondary=no keeps the primary chain of each pair, so a tandem copy
    #   aligns once and the extra copies are insertions
    minimap2 -c --eqx -x asm20 --secondary=no "loci/$locus.$code.fa" "loci/$locus.$prev.fa" 2>/dev/null |
      awk -F'\t' '$11>=1000' >>"loci/$locus.paf"
    # the display places each lane under the bosTau9 window by its alignment
    # to bosTau9, and draws the ribbons from the pair above
    if [ "$prev" != bosTau9 ]; then
      minimap2 -c --eqx -x asm20 --secondary=no "loci/$locus.$code.fa" "loci/$locus.bosTau9.fa" 2>/dev/null |
        awk -F'\t' '$11>=1000' >>"loci/$locus.paf"
    fi
    prev=$code
  done
done <<<"$LOCI"

echo "== lifted onto whole-contig coordinates"
mapfile -t loci < <(cut -f1 <<<"$LOCI")
python3 - "${loci[@]}" <<'PY'
import sys


def lengths(code):
    path = 'asm/bosTau9.fa.gz.fai' if code == 'bosTau9' else f'asm/{code}.chrom.sizes'
    return {line.split('\t')[0]: line.split('\t')[1].strip() for line in open(path)}


sizes = {}


def lift(name):
    pansn, _, rng = name.rpartition(':')
    code = pansn.split('#')[0]
    contig = pansn.split('#')[2]
    sizes.setdefault(code, lengths(code))
    return pansn, sizes[code][contig], int(rng.split('-')[0]) - 1


for locus in sys.argv[1:]:
    with open(f'loci/{locus}.paf') as fh, open(f'bovine_lanes.{locus}.paf', 'w') as out:
        for line in fh:
            f = line.rstrip('\n').split('\t')
            q, qlen, qoff = lift(f[0])
            t, tlen, toff = lift(f[5])
            f[0], f[1], f[2], f[3] = q, qlen, str(int(f[2]) + qoff), str(int(f[3]) + qoff)
            f[5], f[6], f[7], f[8] = t, tlen, str(int(f[7]) + toff), str(int(f[8]) + toff)
            out.write('\t'.join(f) + '\n')
PY

echo "== bosTau9's genes placed on each stretch by Liftoff"
rm -f genes/*.gff3.tmp
while IFS=$'\t' read -r locus window rows; do
  # the genes wholly inside the window, renamed onto the window's own sequence
  python3 - "$window" "loci/$locus.genes.gff" <<'PY'
import subprocess
import sys

window, out = sys.argv[1:]
start, end = (int(x) for x in window.split(':')[1].split('-'))
rows = subprocess.run(['tabix', 'bosTau9.ncbiRefSeq.gff.gz', window],
                      capture_output=True, text=True, check=True).stdout.splitlines()
recs = [r.split('\t') for r in rows]


def attr(f, key):
    return next((a[len(key) + 1:] for a in f[8].split(';') if a.startswith(key + '=')), None)


parent = {attr(f, 'ID'): attr(f, 'Parent') for f in recs if attr(f, 'ID')}


def root(f):
    i = attr(f, 'ID') or attr(f, 'Parent')
    while parent.get(i):
        i = parent[i]
    return i


inside = {}
for f in recs:
    r = root(f)
    inside[r] = inside.get(r, True) and int(f[3]) >= start and int(f[4]) <= end
with open(out, 'w') as fh:
    for f in recs:
        if inside[root(f)]:
            f[0] = 'window'
            f[3], f[4] = str(int(f[3]) - start + 1), str(int(f[4]) - start + 1)
            fh.write('\t'.join(f) + '\n')
PY
  [ -s "loci/$locus.genes.gff" ] || {
    echo "error: no bosTau9 RefSeq gene lies wholly inside $window ($locus); widen the window in LOCI" >&2
    exit 1
  }
  sed '1s/.*/>window/' "loci/$locus.bosTau9.fa" >"loci/$locus.window.fa"
  for code in $rows; do
    read -r contig start _ < <(awk -F'\t' -v l="$locus" -v c="$code" '$1==l && $2==c {print $3, $4, $5}' loci/regions.tsv)
    sed '1s/.*/>stretch/' "loci/$locus.$code.fa" >"loci/$locus.$code.stretch.fa"
    rm -rf "loci/$locus.$code.liftoff"
    # -a 0.9: exon coverage below which Liftoff marks a gene partial_mapping=True
    # -s 0.9: exon identity below which it marks a gene low_identity=True
    liftoff -g "loci/$locus.genes.gff" -o "loci/$locus.$code.liftoff.gff3" -a 0.9 -s 0.9 \
      -u "loci/$locus.$code.unmapped.txt" -dir "loci/$locus.$code.liftoff" -p "$THREADS" \
      "loci/$locus.$code.stretch.fa" "loci/$locus.window.fa" >"loci/$locus.$code.liftoff.log" 2>&1
    # A gene marked low_identity, and every feature under it, is left off, so a
    # deleted gene is not drawn on a paralog: gaur's TAS2R46 otherwise lands on
    # another bitter taste receptor at 81% identity. Liftoff writes a parent
    # before its children, so one pass carries the drop down the tree.
    awk -F'\t' -v OFS='\t' -v c="$contig" -v off="$((start - 1))" '
      /^#/ { next }
      {
        id = ""; parent = ""
        n = split($9, kv, ";")
        for (i = 1; i <= n; i++) {
          if (kv[i] ~ /^ID=/) id = substr(kv[i], 4)
          if (kv[i] ~ /^Parent=/) parent = substr(kv[i], 8)
        }
        if ($9 ~ /(^|;)low_identity=True(;|$)/ || (parent != "" && parent in dropped)) {
          if (id != "") dropped[id] = 1
          next
        }
        $1 = c; $4 += off; $5 += off
        print
      }' "loci/$locus.$code.liftoff.gff3" >>"genes/$code.gff3.tmp"
  done
done <<<"$LOCI"
for tmp in genes/*.gff3.tmp; do
  gff="${tmp%.tmp}.gz"
  sort -k1,1 -k4,4n "$tmp" | bgzip >"$gff"
  tabix -f -C -p gff "$gff"
  rm "$tmp"
done

echo "Wrote $(pwd)/bovine_lanes.*.paf, genes/*.gff3.gz and asm/*.chrom.sizes"
