#!/usr/bin/env bash
#
# Run Minigraph-Cactus pangenome builds one at a time on a shared machine, as
# the walks-for-every-pangenome plan orders them after fly. Before each build
# it waits until no build_mc.sh or cactus-pangenome process runs, anyone's, so
# a queued build never shares the machine's 125 GB with another; a failed
# build is logged and the queue goes on to the next.
#
# Usage:    nohup setsid bash scripts/queue_mc_builds.sh >queue.log 2>&1 &
#           BUILD_MC=/path/to/build_mc.sh POLL=600 bash scripts/queue_mc_builds.sh
#
# BUILDS is one build_mc.sh call per line, tab separated:
#   NAME REF FASTA_DIR REF_CONTIGS MEM_GB CORES
# FASTA_DIR holds one <sample>.pansn.fa per member, as each species' build
# script writes it: rice's under build_rice_pangenome.sh's mc/, Arabidopsis's
# under build_arabidopsis_pangenome.sh's graph/. Rice goes first because
# Arabidopsis's 85-3 carries a Chr3-Chr5 translocation that cactus cannot
# assign to one chromosome, awaiting a decision. Dotted sample names
# (Col-0.6909, ET-86.4) are safe: build_mc.sh names each member <sample>.1,
# and cactus reads only the last dot as the haplotype.

set -euo pipefail

BUILD_MC="${BUILD_MC:-/mnt/sdb/cdiesh/build_mc.sh}"
MC_DIR="${MC_DIR:-/mnt/sdb/cdiesh/mc}"
POLL="${POLL:-600}"

BUILDS="rice-agis1-mc	Nipponbare	/mnt/sdb/cdiesh/ricePangenome/build/mc	chr1 chr2 chr3 chr4 chr5 chr6 chr7 chr8 chr9 chr10 chr11 chr12	90	20
arabidopsis-tair10-mc	TAIR10	/mnt/sdb/cdiesh/arabidopsisPangenome/build/graph	Chr1 Chr2 Chr3 Chr4 Chr5	90	20"

stamp() { date '+%F %T'; }

wait_for_idle_machine() {
  while pgrep -f 'build_mc\.sh|cactus-pangenome' >/dev/null; do
    sleep "$POLL"
  done
}

while IFS=$'\t' read -r name ref fasta_dir contigs mem cores; do
  wait_for_idle_machine
  if [ -e "$MC_DIR/$name" ]; then
    echo "$(stamp) skipping $name: $MC_DIR/$name exists"
  else
    echo "$(stamp) starting $name ($(ls "$fasta_dir"/*.pansn.fa | wc -l) genomes from $fasta_dir)"
    if "$BUILD_MC" "$name" "$ref" "$fasta_dir" "$contigs" "$mem" "$cores" </dev/null >"$MC_DIR/$name.out" 2>&1; then
      echo "$(stamp) finished $name"
    else
      echo "$(stamp) $name failed with exit $?; see $MC_DIR/$name.out"
    fi
  fi
done <<<"$BUILDS"
echo "$(stamp) queue done"
