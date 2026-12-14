#!/usr/bin/env bash
#
# cactus_consolidated from cactus v4.0.0 plus upstream commit 0a6be744f9
# ("Reference: only break an adjacency whose ends are both in leaf groups"),
# which fixes the abort v4.0.0 hits on the dog pangenome's chr3:
#
#   buildReference.c:67: getExtraAttachedStubsFromParent: Assertion
#   `flower_getAttachedStubEndNumber(flower) % 2 == 0' failed.
#
# (ComparativeGenomicsToolkit/cactus issue 2120). The binary is bound over the
# v4.0.0 image's /home/cactus/bin/cactus_consolidated by
# build_minigraph_cactus.sh (CACTUS_CONSOLIDATED); the rest of the image is
# unchanged. It is built in an apptainer image of the Ubuntu 22.04 the cactus
# v4.0.0 image is built on, with the release's portable flags. The dog build's
# binary had sha256 2aaf177af4b4b4f0...; a rebuild need not match it byte for
# byte, since apt's package versions move.
#
# Requires: apptainer (with --fakeroot), git
# Usage:    bash scripts/build_cactus_consolidated_2120.sh [workdir]
#           JOBS=20 sets make's parallelism
# Writes:   workdir/cactus_consolidated-2120

set -euo pipefail

for tool in apptainer git sha256sum; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

WORK=$(realpath -m "${1:-cactus-v4-patch}")
JOBS="${JOBS:-20}"
mkdir -p "$WORK"
cd "$WORK"
[ ! -s cactus_consolidated-2120 ] || {
  echo "$WORK/cactus_consolidated-2120 exists"
  exit 0
}

export APPTAINER_CACHEDIR=$WORK/cache APPTAINER_TMPDIR=$WORK/tmp
mkdir -p "$APPTAINER_CACHEDIR" "$APPTAINER_TMPDIR"
if [ ! -s builder.sif ]; then
  cat >builder.def <<'DEF'
Bootstrap: docker
From: quay.io/comparative-genomics-toolkit/ubuntu:22.04

%post
apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y build-essential git python3 python3-dev python3-pip zlib1g-dev wget libbz2-dev pkg-config libhdf5-dev liblzo2-dev libtokyocabinet-dev liblzma-dev libxml2-dev libssl-dev libpng-dev uuid-dev libcurl4-gnutls-dev libffi-dev python3-virtualenv rsync python-is-python3 libdeflate-dev cmake libjemalloc-dev python3-distutils pybind11-dev autoconf libzstd-dev liblz4-dev libhts-dev libblas-dev liblapack-dev libpcre3-dev gfortran libjansson-dev libboost-dev zstd
DEF
  apptainer build --fakeroot --ignore-subuid builder.sif builder.def
fi

if [ ! -d src ]; then
  git clone -q https://github.com/ComparativeGenomicsToolkit/cactus.git src.tmp
  git -C src.tmp checkout -q v4.0.0
  git -C src.tmp cherry-pick --no-commit 0a6be744f997420783fa5818cbd501bdf81a4a0f
  mv src.tmp src
fi
cd src
git submodule update --init --recursive -q
apptainer exec --bind "$WORK" "$WORK/builder.sif" env avx2=1 CACTUS_PORTABLE_BUILD=1 make -j "$JOBS" >../build.log 2>&1
cp bin/cactus_consolidated ../cactus_consolidated-2120
cd ..
sha256sum cactus_consolidated-2120 | tee cactus_consolidated.sha256
