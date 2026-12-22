#!/usr/bin/env bash
#
# Reproducibly rebuild the bovine super-pangenome demo hosted at
# https://jbrowse.org/demos/bovine_pangenome/ — the walk file and the
# tabix-indexed projections that let JBrowse query a locus of the graph without
# downloading it, plus the rGFA they are derived from.
#
# This is a REDISTRIBUTION WITH MODIFICATIONS, not original data. The graphs are
# published with:
#
#   Leonard AS, Crysnanto D, Mapel XM, Bhati M, Pausch H. "Graph construction
#   method impacts variation representation and analyses in a bovine
#   super-pangenome." Genome Biology 24, 124 (2023).
#   https://doi.org/10.1186/s13059-023-02969-y
#   Data: Zenodo 7737904, https://doi.org/10.5281/zenodo.7737904, CC-BY 4.0
#
# Twelve assemblies over the 29 autosomes, ARS-UCD1.2 (= UCSC bosTau9) as the
# backbone: Hereford (HER, the reference), Angus, Bison, Brahman, Brown Swiss,
# Gaur, Highland, Nellore, Original Braunvieh, Piedmontese, Simmental, Yak. The
# archive carries three graph sets built by three methods from the same twelve;
# only `minigraph` is projected here (2.6 GB of the 12 GB). `pggb` (23.7 GB) and
# `cactus` (26.1 GB) are base-level and state their coordinates in P/W lines
# rather than rGFA tags, so gfa-to-tabix, which reads P and W lines, is what would read them — see
# "Going base-level" at the foot of this file.
#
# THE ONE THING TO KNOW: the published minigraph graphs are not rGFA. Their
# header says VN:Z:1.1, their S lines are `S <id> <seq>` with no SN/SO/SR
# anywhere (`grep -c SN:Z:` is 0 on all 29), and what they carry instead is 12 P
# lines. gfa_paths_to_rgfa.py walks those paths to recover the tags, which is
# exact for the backbone and CHECKED rather than assumed: the HER path of every
# chromosome must sum to bosTau9's own length for that chromosome or the script
# refuses. Rank above 0 is a CONVENTION here, not a measurement — see CAVEAT 1
# in that helper. A segment's rank therefore means "first of the twelve in the
# order below that carries this segment", and never carriage: the walk file,
# written from the same P lines, is what says which assembly takes which path.
#
# Requires: curl, tar, md5sum, python3, gfatools, vg, vcfbub, gawk (as `awk`), sort,
#           gzip, bgzip/tabix (htslib), node (npx) and gfa-to-tabix 5.3.0 or later,
#           for the index, the coarse tier and the walk file
# Usage:    bash scripts/build_bovine_pangenome.sh [outdir]
#
# Roughly 30 min after the download, most of it the rGFA reconstruction and the
# bubble pass. Every stage is skipped when its output is already present, so a
# re-run resumes.
#
set -euo pipefail

for tool in curl tar md5sum python3 gfatools vg vcfbub awk sort gzip bgzip tabix gfa-to-tabix; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

# Sibling helpers, fetched next to this one when absent, so a bare `curl -fO` of
# this single file behaves the same as a repo checkout.
HELPERS=(gfa_paths_to_rgfa.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUTDIR="${1:-bovine_pangenome_build}"
mkdir -p "$OUTDIR"
cd "$OUTDIR"

export LC_ALL=C
export TMPDIR="${TMPDIR:-$PWD/tmp}"
mkdir -p "$TMPDIR"

THREADS="${THREADS:-8}"
PREFIX=bovine-arsucd12-minigraph

# The reference FIRST; this order is what SR reflects, and it is the order the P
# lines appear in, which is the only ordering the published graphs state.
PATHS=HER,ANG,BIS,BRA,BSW,GAU,HIG,NEL,OBV,PIE,SIM,YAK
REF_PATH="${PATHS%%,*}"

TARBALL=Zenodo_pangenomes.tar.gz
TARBALL_SIZE=12851169131
TARBALL_MD5=976516a67d572d95afae63f4bdd2bb7b
ZENODO=https://zenodo.org/records/7737904/files

echo "=== bosTau9 chrom.sizes (the reconstruction is checked against it) ==="
[ -s bosTau9.chrom.sizes ] || curl -fsSL --retry 5 -o bosTau9.chrom.sizes \
  https://hgdownload.soe.ucsc.edu/goldenPath/bosTau9/bigZips/bosTau9.chrom.sizes

echo "=== source archive ==="
# Zenodo throttles a single stream hard enough that a 12 GB download times out
# more often than it finishes, so this is ranged and resumable. Verify the md5:
# a truncated tarball extracts a plausible subset of chromosomes, and every
# check downstream would pass on it.
if [ ! -s "$TARBALL" ] || [ "$(stat -c%s "$TARBALL")" -ne "$TARBALL_SIZE" ]; then
  echo "downloading $TARBALL ($TARBALL_SIZE bytes, resumable)"
  curl -fL --retry 40 --retry-delay 3 -C - -o "$TARBALL" "$ZENODO/$TARBALL?download=1"
fi
# Stamped, because md5summing 12 GB is a minute and a half and the answer
# cannot change for a file this script refuses to modify.
if [ ! -s "$TARBALL.md5ok" ]; then
  got=$(md5sum "$TARBALL" | cut -d' ' -f1)
  [ "$got" = "$TARBALL_MD5" ] || {
    echo "md5 mismatch: got $got want $TARBALL_MD5" >&2
    exit 1
  }
  echo "$got" > "$TARBALL.md5ok"
fi
echo "md5 verified: $(cat "$TARBALL.md5ok")"

# NOT a gene annotation despite the name: a four-column classification of
# ARS-UCD1.2 into Normal / Repetitive / Tandem repeat / Low mappability /
# Satellite (6,089,641 rows, chromosomes named 1..29), which is what the paper
# stratifies its analyses by. Fetched for provenance; nothing below reads it,
# and gene names in the demo come from bosTau9's NCBI RefSeq annotation.
[ -s genome_annotation.bed.gz ] || curl -fsSL --retry 5 \
  -o genome_annotation.bed.gz "$ZENODO/genome_annotation.bed.gz?download=1"

echo "=== extract the minigraph set ==="
[ -d Zenodo/minigraph ] || tar xzf "$TARBALL" Zenodo/minigraph
echo "per-chromosome graphs: $(find Zenodo/minigraph -name '*.gfa' | wc -l)"

echo "=== reconstruct rGFA tags from the P lines ==="
# Ids are renumbered chrom*10,000,000 so the 29 files, whose ids each restart at
# 1, can be concatenated: the link index joins the segment index by id.
if [ ! -s "$PREFIX.rgfa.gz" ]; then
  python3 "$SCRIPT_DIR/gfa_paths_to_rgfa.py" \
    --chrom-sizes bosTau9.chrom.sizes \
    --indir Zenodo/minigraph \
    --chroms "$(seq -s, 1 29)" \
    --paths "$PATHS" \
    --reference-name bosTau9 \
    2> "$PREFIX.rgfa.log" | bgzip -@ 8 > "$PREFIX.rgfa.gz.tmp"
  mv "$PREFIX.rgfa.gz.tmp" "$PREFIX.rgfa.gz"
fi
# Only written by the stage above, so a warm tree that already has the rGFA has
# no log to summarize. An unconditional tail here aborts the whole run under
# `set -e`, which is how this was found.
if [ -s "$PREFIX.rgfa.log" ]; then
  tail -1 "$PREFIX.rgfa.log"
fi

echo "=== gfatools stat ==="
# rank-0 total must be the sum of bosTau9 chr1..chr29 (2,489,385,779 bp). That
# is the whole-graph version of the per-chromosome check the helper already
# made, and it is what says the reference thread survived concatenation.
gfatools stat "$PREFIX.rgfa.gz" | tee "$PREFIX.stat.txt"
# ASSERTED, not printed beside the number for a human to compare. The first
# version of this selected the chromosomes with `head -29`, and
# bosTau9.chrom.sizes is sorted by SIZE, so it took chrX and dropped chr25 and
# reported 2,586,044,488 against the graph's correct 2,489,385,779 — a mismatch
# on every run, in a line nothing checked. Select by name, and compare.
want_rank0=$(awk '
  BEGIN { for (i = 1; i <= 29; i++) want["chr" i] = 1 }
  want[$1] { s += $2; n++ }
  END { if (n != 29) { print "found " n " of 29 chromosomes" > "/dev/stderr"; exit 2 } print s }
' bosTau9.chrom.sizes)
got_rank0=$(awk '/^Sum of rank-0 segment lengths:/ {print $NF}' "$PREFIX.stat.txt")
if [ "$got_rank0" != "$want_rank0" ]; then
  echo "rank-0 total $got_rank0 != sum of bosTau9 chr1..chr29 $want_rank0" >&2
  echo "the reference thread did not survive reconstruction or concatenation" >&2
  exit 1
fi
echo "  rank-0 total $got_rank0 bp == sum of bosTau9 chr1..chr29"

echo "=== node and link index (GfaTabixAdapter reads it by prefix) ==="
[ -s "$PREFIX.graph.bed.gz" ] ||
  gfa-to-tabix "$PREFIX.rgfa.gz" --layout contig -o "$PREFIX"

echo "=== bubbles (feature track and the segments-per-bubble curve) ==="
# gfatools counts paths through a bubble combinatorially and CLAMPS at
# 2147483647 rather than overflowing; 22 of the 153,719 bubbles sit at that
# value, where it means "more than I can count", not a measurement.
if [ ! -s "$PREFIX.bubbles.bed.gz" ]; then
  gzip -dc "$PREFIX.rgfa.gz" | gfatools bubble - | sort -k1,1 -k2,2n |
    bgzip > "$PREFIX.bubbles.bed.gz.tmp"
  mv "$PREFIX.bubbles.bed.gz.tmp" "$PREFIX.bubbles.bed.gz"
fi
[ -f "$PREFIX.bubbles.bed.gz.csi" ] || tabix -f -C -p bed "$PREFIX.bubbles.bed.gz"

echo "=== coarse tier: variants under 10 kb folded into the reference ==="
# What makes a whole chromosome drawable: the graph track folds each window it
# draws the same way, so zooming out onto this tier keeps every loop over 10 kb
# where the fine cut had it. Anchored rows file each allele under the reference it hangs
# from, so a window cuts it whole; links that jump an assembly gap are left out.
[ -s "$PREFIX.fold10000.graph.bed.gz" ] ||
  gfa-to-tabix fold "$PREFIX.rgfa.gz" --below 10000 --layout anchored --drop-n-skips -o "$PREFIX.fold10000"

echo "=== walks: each assembly's P line, as the JBrowse graph track reads it ==="
# The published graphs already hold every assembly's path, so the walk file
# needs no mapping: the 29 graphs are joined with the segment ids the rGFA
# gives them (chromosome k adds k * 10,000,000), and each P line is named in
# PanSN, <assembly>#0#chr<k>, with the reference renamed bosTau9.
if [ ! -s "$PREFIX.bosTau9.walks.gz" ]; then
  for k in $(seq 1 29); do
    awk -F'\t' -v OFS='\t' -v k="$k" -v ref="$REF_PATH" '
      BEGIN { off = k * 10000000 }
      $1 == "H" { if (k == 1) print; next }
      $1 == "S" { $2 += off }
      $1 == "L" { $2 += off; $4 += off }
      $1 == "P" {
        $2 = ($2 == ref ? "bosTau9" : $2) "#0#chr" k
        n = split($3, steps, ",")
        for (i = 1; i <= n; i++) {
          id = substr(steps[i], 1, length(steps[i]) - 1)
          steps[i] = (id + off) substr(steps[i], length(steps[i]))
        }
        $3 = steps[1]
        for (i = 2; i <= n; i++) $3 = $3 "," steps[i]
      }
      { print }
    ' "Zenodo/minigraph/$k.gfa"
  done | gzip > walks.gfa.gz.tmp
  mv walks.gfa.gz.tmp walks.gfa.gz
  # --walks: write $PREFIX.bosTau9.walks.gz and its index, in bosTau9's
  #   coordinates
  gfa-to-tabix walks.gfa.gz --walks --refs bosTau9 -o "$PREFIX"
fi

echo "=== variant route: vg deconstruct per chromosome ==="
# The graph route above and this are the two halves the HPRC tutorial names:
# "the sv.gfa is the graph route; the VCF is the variant route". The walk file
# gives each assembly's path, while allele frequency and per-sample burden come
# from here, the only file in the set with a GT column per assembly.
#
# It is cheap because it is SV-resolution, which is the resolution the whole
# demo is at: measured on chr25, `vg convert` 1.6 s and `vg deconstruct` 0.42 s
# for 2,593 records. HPRC's base-level equivalent is a 2.3 GB download.
#
# The INFO vocabulary comes out AC/AF/AN/AT/NS/LV, which is what
# generatePangenomeData.ts in GMOD/jb2hubs already parses, and LV means the
# site's own `INFO.LV[0]==0 && alleleLength>=50` filter applies unchanged.
# -l 0: keep only the top level of the snarl tree, so a nested record no
#   longer repeats its parent's alleles
# -r 100000: replace a site whose reference allele runs past 100 kb by the
#   sites nested in it, as cactus-pangenome does by default
VCFBUB_ARGS="-l 0 -r 100000"
# The merged header records the vcfbub step, so a callset built before it (or
# with other arguments) is rebuilt rather than kept by the guard below, its
# per-chromosome files included. The
# subshell drops pipefail: awk stops reading at the first record, and gzip's
# SIGPIPE would otherwise read as a missing marker.
if [ -s "$PREFIX.vcf.gz" ] && ! (
  set +o pipefail
  gzip -dc "$PREFIX.vcf.gz" 2>/dev/null |
    awk -v want="##vcfbub=$VCFBUB_ARGS" '!/^##/ { exit } $0 == want { found = 1 } END { exit !found }'
); then
  echo "  $PREFIX.vcf.gz has no ##vcfbub=$VCFBUB_ARGS line; rebuilding it"
  rm -f "$PREFIX.vcf.gz" "$PREFIX.vcf.gz.csi" vcf/chr*.vcfbub.vcf
fi
if [ ! -s "$PREFIX.vcf.gz" ]; then
  mkdir -p vcf
  for k in $(seq 1 29); do
    # named for the step, so a chromosome deconstructed without it is redone
    [ -s "vcf/chr$k.vcfbub.vcf" ] && continue
    # deconstruct names CHROM after the path it is given, so rename the
    # reference P line to the UCSC chromosome first rather than rewriting CHROM
    # afterwards -- one naming rule produces both this file and the rGFA.
    awk -F'\t' -v ref="$REF_PATH" -v c="chr$k" \
      'BEGIN { OFS = "\t" } $1 == "P" && $2 == ref { $2 = c } { print }' \
      "Zenodo/minigraph/$k.gfa" > "$TMPDIR/$k.renamed.gfa"
    vg convert -g "$TMPDIR/$k.renamed.gfa" -p > "$TMPDIR/$k.vg"
    vg deconstruct -p "chr$k" -a -t "$THREADS" "$TMPDIR/$k.vg" > "$TMPDIR/$k.raw.vcf"
    # shellcheck disable=SC2086 # VCFBUB_ARGS is a flag list
    vcfbub --input "$TMPDIR/$k.raw.vcf" $VCFBUB_ARGS > "vcf/chr$k.vcfbub.vcf.tmp"
    mv "vcf/chr$k.vcfbub.vcf.tmp" "vcf/chr$k.vcfbub.vcf"
    rm -f "$TMPDIR/$k.renamed.gfa" "$TMPDIR/$k.vg" "$TMPDIR/$k.raw.vcf"
    echo "  chr$k: $(awk '!/^#/' "vcf/chr$k.vcfbub.vcf" | wc -l) records"
  done

  # Sample columns must be identical across the 29 before they can be
  # concatenated; a differing set would silently shift every genotype. The rGFA
  # stage already refuses a chromosome whose path list differs, but that is a
  # different producer and this is cheap.
  want=$(grep -m1 '^#CHROM' vcf/chr1.vcfbub.vcf)
  for k in $(seq 2 29); do
    [ "$(grep -m1 '^#CHROM' "vcf/chr$k.vcfbub.vcf")" = "$want" ] || {
      echo "chr$k has a different sample set from chr1; refusing to concatenate" >&2
      exit 1
    }
  done
  echo "  sample set identical across 29 chromosomes"

  # One header carrying all 29 contigs in chromosome order, then the bodies in
  # that same order, so the result is sorted without a sort pass. awk rather
  # than grep throughout: grep exits 1 on no match, which under pipefail would
  # turn an empty chromosome into a failed build.
  {
    awk '/^##fileformat/' vcf/chr1.vcfbub.vcf
    echo "##vcfbub=$VCFBUB_ARGS"
    awk '/^##/ && !/^##fileformat/ && !/^##contig/' vcf/chr1.vcfbub.vcf
    for k in $(seq 1 29); do awk '/^##contig/' "vcf/chr$k.vcfbub.vcf"; done
    awk '/^#CHROM/' vcf/chr1.vcfbub.vcf
    for k in $(seq 1 29); do awk '!/^#/' "vcf/chr$k.vcfbub.vcf"; done
  } | bgzip -@ 8 > "$PREFIX.vcf.gz.tmp"
  mv "$PREFIX.vcf.gz.tmp" "$PREFIX.vcf.gz"
fi
[ -f "$PREFIX.vcf.gz.csi" ] || tabix -f -C -p vcf "$PREFIX.vcf.gz"
echo "  $(tabix -l "$PREFIX.vcf.gz" | wc -l) chromosomes indexed"

echo
echo "Built in $PWD:"
find . -maxdepth 1 -name "$PREFIX.*" -printf '  %f\n' | sort
cat <<'NOTES'

Publish with scripts/deploy-demo.sh, never a bare `aws s3 cp` — the bucket has
no versioning. Target prefix demos/bovine_pangenome/. A README.txt carrying this
provenance ships beside the data; see agent-docs/reference/HOSTING.md.

Serving it: website/pangenome-config/bovine-arsucd12.json in GMOD/jb2hubs is the
config that names these files. GfaTabixAdapter takes bovine-arsucd12-minigraph.bosTau9 as
walksUri with assemblyNameToPanSN { "bosTau9": "bosTau9#0" }, or the shared
PREFIX with no suffix and "format": 2 for the segment index; MinigraphBubbleAdapter
takes the bubbles file directly.

Published variants the callset reproduces, carriers read off its GT columns:
  chr6:70,099,508    14.3 kb repeat upstream of KIT, white head  SIM expanded,
                     (Milia et al. 2025)                         HER reference
  chr5:98,587,383    17 kb deletion of TAS2R46                   GAU
                     (Leonard et al. 2022, Fig 7)
  chr23:27,520,698   11 kb HSPA1B segment ARS-UCD1.2 lacks       all but YAK
                     (Leonard et al. 2022)

GOING BASE-LEVEL. The tarball's `pggb` and `cactus` sets state per-assembly
walks at base level, where the minigraph walk file stops at structure, and `vg deconstruct` a base-level
VCF where this one stops at structure. That would make the bovine set a peer of
demos/hprc rather than a structural-resolution sibling, and it needs no new
download:
  tar xzf Zenodo_pangenomes.tar.gz Zenodo/cactus
NOTES
