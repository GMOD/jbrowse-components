#!/usr/bin/env bash
#
# vcfwave from cmdcolin/vcflib's pr2-vcfwave-bounded branch, pinned below: vcflib
# master's record-parallel -t, plus -C 10000 (align a long ALT to its most
# similar already-aligned allele and chain the alignments) and -S 20000 (bound
# an alignment's cost) on by default. Records whose alleles are all under 10 kb
# align as master does; pangenome bubbles of hundreds of long ALTs, which stock
# vcfwave takes hours and tens of GB on, finish in minutes. Its output also
# differs from vcfwave 1.0.15's in the branch's fixes: identical alleles merge
# across ALTs, nested records covered by their parent are dropped, and INFO/AT
# is dropped from decomposed records (--keep-at keeps it).
#
# build_minigraph_cactus.sh binds the binary over the cactus v4.0.0 image's
# vcfwave (VCFWAVE). It is built in an apptainer image of the Ubuntu 22.04 the
# cactus image is built on, against the same distro htslib, with vcflib and
# WFA2-lib linked in statically (the image's own libwfa2.so is another
# version) and no -march=native. It is built under /work whatever the workdir,
# since the debug info records source paths, so a rebuild is byte-identical.
#
# Requires: apptainer (with --fakeroot), git
# Usage:    bash scripts/build_vcfwave_bounded.sh [workdir]
#           JOBS=8 sets the build's parallelism
# Writes:   workdir/vcfwave-bounded-<commit>

set -euo pipefail

for tool in apptainer git sha256sum; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

COMMIT=92ef54e7f75dba4c729acfc064444d19ca7c32af
WORK=$(realpath -m "${1:-vcfwave-bounded}")
JOBS="${JOBS:-8}"
OUT=vcfwave-bounded-${COMMIT:0:9}
mkdir -p "$WORK"
cd "$WORK"
[ ! -s "$OUT" ] || {
  echo "$WORK/$OUT exists"
  exit 0
}

export APPTAINER_CACHEDIR=$WORK/cache APPTAINER_TMPDIR=$WORK/tmp
mkdir -p "$APPTAINER_CACHEDIR" "$APPTAINER_TMPDIR"
if [ ! -s builder.sif ]; then
  cat >builder.def <<'DEF'
Bootstrap: docker
From: quay.io/comparative-genomics-toolkit/ubuntu:22.04

%post
apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y build-essential cmake git pkg-config python3 zlib1g-dev libbz2-dev liblzma-dev libcurl4-gnutls-dev libdeflate-dev libhts-dev
DEF
  apptainer build --fakeroot --ignore-subuid builder.sif builder.def
fi

if [ ! -d src ]; then
  rm -rf src.tmp
  git clone -q https://github.com/cmdcolin/vcflib.git src.tmp
  git -C src.tmp checkout -q "$COMMIT"
  git -C src.tmp submodule update --init --recursive -q
  sed -i 's/set(WFALIB wfa2)/set(WFALIB wfa2_static)/' src.tmp/CMakeLists.txt
  mv src.tmp src
fi
apptainer exec --bind "$WORK:/work" --pwd /work "$WORK/builder.sif" bash -c "set -euo pipefail
  cmake -S /work/src -B /work/build -DCMAKE_BUILD_TYPE=RelWithDebInfo -DWFA_GITMODULE=ON \
    -DBUILD_STATIC_LIBS=ON -DBUILD_DOC=OFF -DZIG=OFF
  cmake --build build --target vcfwave -j $JOBS" >build.log 2>&1 || {
  tail -30 build.log >&2
  exit 1
}
cp build/vcfwave "$OUT"
sha256sum "$OUT" | tee "$OUT.sha256"
