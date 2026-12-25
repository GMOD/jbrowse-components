#!/usr/bin/env bash
#
# The Drosophila melanogaster Minigraph-Cactus pangenome on UCSC dm6
# (fly-dm6-mc3), from the 29 NCBI assemblies of build_fly_pangenome.sh's panel,
# as hosted under https://jbrowse.org/demos/fly_pangenome/ and read by
# https://genomes.jbrowse.org/pangenomes/fly/.
# demos/fly_pangenome/fly-dm6-mc3.README.txt describes the hosted build.
#
# build_fly_pangenome.sh (FETCH_ONLY=1) fetches the panel and writes the cactus
# inputs, mc/<name>.pansn.fa, chromosomes named <name>#1#chr<chrName>, with the
# three HiFi assemblies' single chr3 cut at the centromere into chr3L and chr3R
# and BDSC_662's chr4 cut around the chr2L sequence inside it
# (split_mixed_molecules.sh); mc/<name>.<contig>.split.tsv records each cut.
#
# Requires: what build_fly_pangenome.sh needs with FETCH_ONLY=1, and what
#           build_minigraph_cactus.sh requires
# Usage:    bash scripts/build_fly_pangenome_cactus.sh [outdir]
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
HELPERS=(build_fly_pangenome.sh split_mixed_molecules.sh split_mixed_molecule.py build_minigraph_cactus.sh)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPTS/$h" ] || { curl -fsSL -o "$SCRIPTS/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$SCRIPTS/$h.part" "$SCRIPTS/$h"; }
done
OUT=$(realpath -m "${1:-fly_pangenome}")

export LC_ALL=C
NAME=fly-dm6-mc3
REF=dm6

FETCH_ONLY=1 bash "$SCRIPTS/build_fly_pangenome.sh" "$OUT"
cd "$OUT"

# THE REFERENCE MUST BE FIRST, unsuffixed; the rest follow in the live
# build's seqfile order, which minigraph's construction follows. Each with
# the SHA-256 of the mc/<name>.pansn.fa the live build read.
PANEL="dm6 3f6bbf518af8c29d228f14d01b1f21cf65b2232fa6a1e5a39eea4f7f0655a031
A4_HiFi 5cf28d4bd186abe29afaae4b2a65f3cf5e2a9c8b0d7cfe230c8bfb531b744a76
A7 2d60b1835654ff4d2e365b6a8666b6cec2b67ed2bed8268f719ee835f736c890
B6 b423e44313d0337469cf7ff27abf97d386399a944e36a2c2399fc9faa963a981
BDSC_1282 2ba9f213f08dc10ce9c3b40934071d4c463d7a7c54195751ecd524dc7e914e7f
BDSC_1349 06dbbe74c8de6b78d1321ab600501f830465ffe2674d1b9a98d3d6323d896dc2
BDSC_156 e446af146c2e9e46323749f78c87888d87483a7e2af01deb6880b09740e27e12
BDSC_1570 ed3b85bbde915b6387c1fc2594d722813ba91d0f2c336e1000d6b7403a2e70aa
BDSC_2969 89c3bda06b0c12c98a4ee9816558669c60efb7452b165f3ecff56f9fbb57cdd6
BDSC_5295 d111c206644142426d095ba91cbedc643e23bf9251aab912f1bbae9fbe2b42c1
BDSC_554 4ae9b0e7400928f85e135f8e35e42dfee61209f688064c1e514c8bc2d3d8aecc
BDSC_576 743ff72b3c7d93d2f7a869cfeef12bedf744cd7c5dbf0ed0d58eed00c8271308
BDSC_6027 06ecc7fd215469e9e85faaefd7cd525df2b0d2ef0ebbf7ba9d3c2805b37a6825
BDSC_620 e6d7820e9657c288860a52ccb34de16a93a15443d27f876586a8a4d0bfc38392
BDSC_662 113fa38592b5256eef2e5f40453bb6e509fdb57c2913ea7305f4260b4325c153
BER1_B1 c5ef833281795d2a49b86f3dded51fbde741550bebdd4f82c7445203c5a7594a
BOG1_A2 77e9cd8003bdab0fb53f1ffa8ae44b5982fc5cce002b05c6782880c3f71f9de0
BS1_A3 ba4b87a2b0a22c59101b3c1b9ae290a64c67f52afd863f1929b3f7028cb68f94
CA1_B2 72311d6dd77ed8c8cc6fbc3635258501977df4e1fdd821390a706b01cc452060
Canton-S_A1 c90345323eab76498d51890e86799695e06739d98f79fa936adfa4a6396b1a2f
CantonS_Yunnan 3834a448ea049ec8a6cbf79781e337f57271746a678d3daa0a6db3e478b27b7c
GUM_HiFi d051f03687af236e1f9113edf15eb05189c24b8e180ecdb8149bf8b6653718fd
KSA2 f2f8e37c2f24a19d4f850cef28cd06b2a857653c2445d1c7cc381c300af2b8bb
OreR f43076ab20323f8861d160ec4fd4334343b7aaa17912cc0e5d8dd83e01387a60
QI2 9f44af7c060ff92e6d0fb3b515e3ffa654936137e433bfe3f016a030f8930040
RVC3_B4 a7e7187f1affff6477f01fe20a003cd8a30cbc4cf8cef567998ad0f9f4611701
SAM_HiFi 22d0815c56a901c7f6fc0226fc726865b24ef5fcb69418284931594b0eb962c7
SAMry506_AB8 d4112aeafd8a8c913e5956de6bf04fd57f71f1904ad8dec22f6d5fbf58fa333e
VAG1_A5 85463297cc0c38c3497c92ebc8ff82d23be4832ab6743d39745cf0af0d4ee34f
Wild5B_A6 ba796483955e06054f82a32b71be4f16f88fde295229bf9d491488be9729f648"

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
# In(2L)t and In(3R)Payne, which the graph has no link for and the hosted coarse
# tier adds
export TIER_LIST=$OUT/fly-dm6-mc3.tier-list.tsv
if [ ! -s "$TIER_LIST" ]; then
  curl -fsSL --retry 3 -o "$TIER_LIST.part" \
    https://raw.githubusercontent.com/GMOD/gfa-to-tabix/v6.8.2/scripts/coarse-tier-lists/fly-dm6-mc3.tsv
  mv "$TIER_LIST.part" "$TIER_LIST"
fi
bash "$SCRIPTS/build_minigraph_cactus.sh" "$NAME" "$REF" seqfile.cactus.txt \
  "chr2L chr2R chr3L chr3R chr4 chrX chrY chrM" "${MEM_GB:-90}" "${CORES:-20}"

# cactus writes out/$NAME.WARNING when a genome loses far more than the panel's
# median. Here that is heterochromatin dm6 lacks: the HiFi assemblies' satellite
# arrays past dm6's pericentric ends, and CantonS_Yunnan's chrY, whose longest
# alignment block (208 kb) is under cactus's minGAFBlockLength (250 kb), so it
# is unassigned. The ceiling is 20% of a genome's input; any other whole
# contig left out refuses too.
OUTS=$MC_ROOT/$NAME/out
awk -F'\t' '!/^#/ && $2 == "TOTAL" && $1 != "TOTAL" && $5 > 20 {
    print "refusing: " $1 " loses " $5 "% of its input, over the 20% ceiling"; bad = 1
  } END { exit bad }' "$OUTS/$NAME.stats/clipped-by-genome.tsv" >&2
if [ -e "$OUTS/$NAME.WARNING" ]; then
  left_out=$(grep 'absent from every graph' "$OUTS/$NAME.WARNING" |
    grep -vxF '* CantonS_Yunnan#1: 1 whole contig(s) totalling 6270620 bp are absent from every graph: chrY (6270620 bp, unassigned)' || true)
  [ -z "$left_out" ] || {
    echo "refusing: cactus left out a whole contig: $left_out" >&2
    exit 1
  }
fi

cd "$MC_ROOT/$NAME/publish"
sha256sum "$NAME".* | grep -v checksums | tee "$NAME.checksums.sha256"
cat <<NOTES

Publish $PWD under demos/fly_pangenome/, data before each index, never a
bare \`aws s3 cp\` over an existing object: the bucket has no versioning.
demos/fly_pangenome/$NAME.README.txt in GMOD/jbrowse-components states one
build's dates, clipping and timings; publish it by hand once it describes
these files. Then jb2hubs' website/pangenome-config/buildFlySvCallset.sh
rebuilds the page's callset from the wave VCF.
NOTES
