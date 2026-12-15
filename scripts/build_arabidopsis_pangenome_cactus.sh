#!/usr/bin/env bash
#
# The Arabidopsis thaliana Minigraph-Cactus pangenome on TAIR10
# (arabidopsis-tair10-mc), from the 26 1001 Genomes Plus Phase 1 accessions of
# build_arabidopsis_pangenome.sh's panel, as hosted under
# https://jbrowse.org/demos/arabidopsis_pangenome/ and read by
# https://genomes.jbrowse.org/pangenomes/arabidopsis/.
# demos/arabidopsis_pangenome/arabidopsis-tair10-mc.README.txt describes the
# hosted build.
#
# build_arabidopsis_pangenome.sh (FETCH_ONLY=1) fetches TAIR10 and the panel
# and writes the cactus inputs, mc/<name>.pansn.fa, chromosomes named
# <name>#1#Chr<N>, with 85-3's Chr3 and Chr5, which carry a reciprocal
# translocation, cut where their alignment to TAIR10 switches chromosome
# (split_mixed_molecules.sh); mc/85-3.<contig>.split.tsv records each cut.
#
# Requires: what build_arabidopsis_pangenome.sh needs with FETCH_ONLY=1, and
#           what build_minigraph_cactus.sh requires
# Usage:    bash scripts/build_arabidopsis_pangenome_cactus.sh [outdir]
#           MC_ROOT=...  where cactus's outputs go (default outdir/cactus)
#           CACTUS_SIF=... reuses an image
#           MEM_GB, CORES: cactus's memory and cores (default 90, 20)
#
# Every stage is skipped when its output exists, so a re-run resumes.

set -euo pipefail

for tool in sha256sum curl awk; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPTS=$(cd "$(dirname "$0")" && pwd)
HELPERS=(build_arabidopsis_pangenome.sh arabidopsis_pangenome_config.py split_mixed_molecules.sh split_mixed_molecule.py build_minigraph_cactus.sh)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPTS/$h" ] || { curl -fsSL -o "$SCRIPTS/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPTS/$h.part" "$SCRIPTS/$h"; }
done
OUT=$(realpath -m "${1:-arabidopsis_pangenome}")

export LC_ALL=C
NAME=arabidopsis-tair10-mc
REF=TAIR10

FETCH_ONLY=1 bash "$SCRIPTS/build_arabidopsis_pangenome.sh" "$OUT"
cd "$OUT"

# THE REFERENCE MUST BE FIRST, unsuffixed; the rest follow in the live
# build's seqfile order. Each with the SHA-256 of the mc/<name>.pansn.fa the
# live build read. A dotted name (Col-0.6909, ET-86.4) keeps its dot: cactus
# reads the haplotype from the seqfile's last .1.
PANEL="TAIR10 e495d6bc3e4f2142a6f56cd0e33a5d874de7168b5f39cd3139174f0d25181c2a
35-1 39c8322d844e05534ccf24611655ef4844b196c5f58a30785c8c773a6f690bc3
85-3 f420a0b15680177452aaa6284d1f3d378456262b31bc137c0f50215302dff285
Angit-1 c876840dedfce8cf35c60209fc40f2d9794031e210f8febd72f7eb71a247d7d2
Areeiro-1 801c2692f032b6cc8d501043cdccb85b7a9760dcd4a45c517b366273046d5270
Col-0.6909 d948054d80dc64f58bbab61ced7da30996d5d6eb83e226977c0511450e8dbb50
Elh-2 3706a426c1bef3ede4d8600ea876efb412b15f1f1a118bbee81eaf9cdb95cd34
ET-86.4 97ebbeae1b024da34c91a6402d21192119fbbe74b183abbd815835ef0b77b010
Fly2-2 c7c739f7b269d92baa80ac2dc1f0e7c91b664046a56b1aadf196dbdcc8d7ffff
HSm 8702381f8b09c398d6a429a31de70df06f188b61666637f4a0c088465175c4ba
IP-Cum-1 38bcbb253921575112c7d2a4e8aec57a464b9ab599c04d4e0645c58165663fc3
IP-Gra-0 98369c121e30a6a923aafbc93612648dfa8f1d3b5778bb038b47e7a0995ec7c6
IP-Pva-1 cc385e0d4718dc6250f75fed366b481ca6c6be46b3fd2e621737abe88a90c024
IP-Ven-0 1d5d9c8a38274adc562fe034541948ed4d7fcade20cf54df20388027e09336a0
KBS-Mac-74 0c577479212a5af88001e732bdfb076778b6c8f3d765bd688e35b3d2b1734afe
Lerik1-4 4bf4d2cc65974c7f8d1a267726ecbe01f9f9442a97bb01dcb22c90900165349d
Noveg-3 371c4be07ecf798a4c570f114208ea56bd814fb501f2473fbc9100aa9afbf3ba
Nyl-7 c53c75cf7521f3f2ec0e9cc8d9373a4c648d8f95ae34009377e516ae7aae6ff7
Qar-8a c362a920a67cdccae2435edcc5a0da2ebe8824ac33cf1d204d8c8645b9055ae8
Rabacal-1 ae9fe545b0fcf59f66f330312a1215492354a9bceddf513171209fd983a368b9
Sq-1 aca416ce98935fa29a69f296b4fa8cfc46c51aaa33cb8d8b1f33ded76c4f7bdd
Stiav-1 acc68317944be5c3156996f9d6253b680427c81f7976383dcb474d8b12b3f73a
T690 483fedf7df7cef24a79fca11dab5f8bde478f1c2598a4308c00c4008f2832da5
Taz-0 e35b21a456ae4f1791b59867e6190effbe2f55f7cf20d8aa4415e5fbbe20e5e7
Tnz-1 d0ec36cd184f58725d0f6f802362882691656919ced6573a2c55e558cfac4c69
TRA-01 d6d2f2bc8d4fad429760cdf79836089cb1652f013243206e1e3562c301ce5a8d
TueWa1-2 5ff1fb2ec215fc9b2b95c03d87cf6a594de43dd52451741442215d912880f460"

: >seqfile.cactus.txt
while read -r name sha; do
  f=mc/$name.pansn.fa
  [ "$(sha256sum <"$f" | cut -d' ' -f1)" = "$sha" ] || {
    echo "refusing: $f is not the one the live build used" >&2
    exit 1
  }
  printf '%s\t%s\n' "$([ "$name" = "$REF" ] && echo "$name" || echo "$name.1")" "$OUT/$f" >>seqfile.cactus.txt
done <<<"$PANEL"

export MC_ROOT=${MC_ROOT:-$OUT/cactus}
bash "$SCRIPTS/build_minigraph_cactus.sh" "$NAME" "$REF" seqfile.cactus.txt \
  "Chr1 Chr2 Chr3 Chr4 Chr5" "${MEM_GB:-90}" "${CORES:-20}"

# Every accession is a whole-chromosome assembly of one species, so no genome
# loses much to the clip; 20% is fly's ceiling. cactus writes out/$NAME.WARNING
# when a genome loses far more than the panel's median, and leaving out any
# whole contig refuses.
OUTS=$MC_ROOT/$NAME/out
awk -F'\t' '!/^#/ && $2 == "TOTAL" && $1 != "TOTAL" && $5 > 20 {
    print "refusing: " $1 " loses " $5 "% of its input, over the 20% ceiling"; bad = 1
  } END { exit bad }' "$OUTS/$NAME.stats/clipped-by-genome.tsv" >&2
[ ! -e "$OUTS/$NAME.WARNING" ] || {
  echo "refusing: cactus wrote $OUTS/$NAME.WARNING" >&2
  exit 1
}

# The reference path is TAIR10 base for base: each chromosome's path in
# cactus's path statistics is as long as TAIR10.chrom.sizes says.
python3 - "$OUTS/$NAME.stats/path-stats.tsv.gz" TAIR10.chrom.sizes <<'PY'
import gzip
import sys

stats, sizes = sys.argv[1:]
want = {name: int(n) for name, n in (line.split() for line in open(sizes))}
have = {}
for line in gzip.open(stats, "rt"):
    _, path, length = line.rstrip("\n").split("\t")
    if path.startswith("TAIR10#0#"):
        have[path.split("#")[2]] = int(length)
if have != want:
    sys.exit(f"refusing: the reference paths {have} are not TAIR10's {want}")
print(f"the reference paths are TAIR10's {len(want)} chromosomes, base for base")
PY

cd "$MC_ROOT/$NAME/publish"
sha256sum "$NAME".* | grep -v checksums | tee "$NAME.checksums.sha256"
cat <<NOTES

Publish $PWD under demos/arabidopsis_pangenome/, data before each index,
never a bare \`aws s3 cp\` over an existing object: the bucket has no
versioning. demos/arabidopsis_pangenome/$NAME.README.txt in
GMOD/jbrowse-components states one build's dates, clipping and timings;
publish it by hand once it describes these files. Then jb2hubs'
website/pangenome-config/buildArabidopsisSvCallset.sh rebuilds the page's
callset from the wave VCF.
NOTES
