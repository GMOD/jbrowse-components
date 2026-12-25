#!/usr/bin/env bash
#
# A Minigraph-Cactus pangenome from a cactus seqfile, plus the files JBrowse
# reads by region: the format 8 walk file (each haplotype's walk on the
# reference), the graph index and its coarse tier, the top-level bubbles, and
# the structural records of cactus's VCF normalized as cactus --vcfwave does.
# The species scripts (build_dog_pangenome_cactus.sh,
# build_rice_pangenome_cactus.sh) write the seqfile and call this.
#
# The seqfile lists the reference first and unsuffixed, then every other
# haplotype named <sample>.<hap>, so cactus writes sample#hap#contig and a
# sample can be diploid. Its FASTA paths are absolute; each one's directory is
# bound into the container at the same path.
#
# Requires: apptainer, gfa-to-tabix 6.8.3, GNU time (/usr/bin/time),
#           coreutils, gzip, xargs, curl, what build_vcfwave_bounded.sh
#           requires; systemd-run --user is used to cap memory where it works
# Usage:    bash scripts/build_minigraph_cactus.sh NAME REF SEQFILE "REF_CONTIGS" [MEM_GB] [CORES]
#             NAME         output name, e.g. dog-canfam4-mc
#             REF          the reference sample, the seqfile's first name
#             REF_CONTIGS  the reference's chromosomes, space separated
#           MC_ROOT=/data/mc      outputs go to MC_ROOT/NAME (default ./mc)
#           CACTUS_SIF=...        the cactus v4.0.0 image, pulled by digest
#                                 when absent (default MC_ROOT/cactus-v4.0.0.sif)
#           CACTUS_CONSOLIDATED=  a cactus_consolidated binary bound over the
#                                 image's whenever cactus resumes its job store
#           CONSOLIDATED_FIRST=1  binds it from the first attempt too
#           TIER_LIST=...         large changes the graph has no link for, which
#                                 the coarse tier adds (gfa-to-tabix fold
#                                 --add): one of gfa-to-tabix's
#                                 scripts/coarse-tier-lists
#           WAVE=0                stops before vcfwave
#           VCFWAVE=              the vcfwave bound over the image's (default:
#                                 build_vcfwave_bounded.sh's, which bounds the
#                                 alignment of long alleles, built under
#                                 MC_ROOT/vcfwave-bounded and refused unless
#                                 its sha256 is VCFWAVE_SHA256); a path uses
#                                 that binary, stock the image's vcfwave 1.0.15.
#                                 Its sha256 goes to build.info, and chunks one
#                                 vcfwave wrote are refused by another
#           WAVE_THREADS=1        vcfwave -t, the records each chunk decomposes
#                                 in parallel
#           WAVE_JOBS, CHUNK, CHUNK_MEM, RETRY_CHUNK_MEM: vcfwave chunks run
#           side by side (6 of 5000 records, 18G each); a chunk over its memory
#           fails alone and is rerun alone at RETRY_CHUNK_MEM (48G)
#
# Every stage is skipped when its output exists, and cactus resumes its job
# store, so a re-run resumes. Never delete the job store (NAME/js). Exports in
# MC_ROOT/NAME/out with no job store are a finished cactus run, whatever
# started it, so the steps after cactus run from them without rerunning it. A
# FASTA may name its sequences sample#hap#contig (PanSN); the VCF
# normalization strips that from the reference's, and a symlinked FASTA's
# target directory is bound into the container too.

set -euo pipefail

[ $# -ge 4 ] || {
  echo "usage: $0 NAME REF SEQFILE \"REF_CONTIGS\" [MEM_GB] [CORES]" >&2
  exit 1
}
NAME=$1 REF=$2 SEQFILE=$(realpath "$3")
read -ra REF_CONTIGS <<<"$4"
MEM_GB=${5:-90} CORES=${6:-20}
TIER_ADD=()
if [ -n "${TIER_LIST:-}" ]; then
  [ -s "$TIER_LIST" ] || {
    echo "error: TIER_LIST names no file: $TIER_LIST" >&2
    exit 1
  }
  TIER_LIST=$(realpath "$TIER_LIST")
  TIER_ADD=(--add "$TIER_LIST")
fi

GFA_TO_TABIX="${GFA_TO_TABIX:-gfa-to-tabix}"
for tool in apptainer "$GFA_TO_TABIX" python3 sha256sum gzip xargs tar curl git; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
[ -x /usr/bin/time ] || {
  echo "error: GNU time (/usr/bin/time) not found; install the 'time' package" >&2
  exit 1
}
G2T_VERSION=$("$GFA_TO_TABIX" --version)
# 6.8.3 writes the hosted walk files, coarse tiers and bubbles. Before 6.8.0 a gap in
# an assembly read as a deletion in all three. Where every other allele of a bubble has
# one, 6.8.0 and 6.8.1 left the stretch blank and 6.8.2 made it one wide bubble. Its build also writes a coarse
# tier, without TIER_LIST's changes, which the fold below replaces
[ "$G2T_VERSION" = "gfa-to-tabix 6.8.3" ] || {
  echo "error: need gfa-to-tabix 6.8.3, which writes the hosted files, not '$G2T_VERSION': cargo install gfa-to-tabix --version 6.8.3" >&2
  exit 1
}

SCRIPTS=$(cd "$(dirname "$0")" && pwd)
HELPERS=(build_vcfwave_bounded.sh)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPTS/$h" ] || { curl -fsSL -o "$SCRIPTS/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$SCRIPTS/$h.part" "$SCRIPTS/$h"; }
done
MC_ROOT=$(realpath -m "${MC_ROOT:-mc}")
CACTUS_IMAGE=quay.io/comparative-genomics-toolkit/cactus@sha256:fb66c681fa7809c201c98c2fa1379c95620e9badf0423c8738c4fc90cc43696e
CACTUS_SIF="${CACTUS_SIF:-$MC_ROOT/cactus-v4.0.0.sif}"
CACTUS_CONSOLIDATED="${CACTUS_CONSOLIDATED:-}"
VCFWAVE="${VCFWAVE:-}"
VCFWAVE_SHA256=c877b367ca6b23ec478fc4fb47bce8c10a0c76cc05bc020d877251c62c2a524c
DIR=$MC_ROOT/$NAME
if [ "${WAVE:-1}" = 1 ] && [ ! -s "$DIR/wave/$NAME.wave.vcf.gz" ] && [ -z "$VCFWAVE" ]; then
  bash "$SCRIPTS/build_vcfwave_bounded.sh" "$MC_ROOT/vcfwave-bounded"
  VCFWAVE=$MC_ROOT/vcfwave-bounded/vcfwave-bounded-92ef54e7f
  [ "$(sha256sum <"$VCFWAVE" | cut -d' ' -f1)" = "$VCFWAVE_SHA256" ] || {
    echo "error: $VCFWAVE's sha256 is not the pinned $VCFWAVE_SHA256; VCFWAVE=$VCFWAVE uses it anyway" >&2
    exit 1
  }
fi
mkdir -p "$DIR/home" "$DIR/tmp" "$DIR/out" "$DIR/walks"
[ -s "$CACTUS_SIF" ] || apptainer pull "$CACTUS_SIF" "docker://$CACTUS_IMAGE"
cd "$DIR"
cp "$SEQFILE" seqfile.txt
REF_FA=$(head -1 seqfile.txt | cut -f2)
[ "$(head -1 seqfile.txt | cut -f1)" = "$REF" ] || {
  echo "error: the seqfile's first name is not $REF" >&2
  exit 1
}

BINDS="$DIR/home:/home/cactus_user,$DIR/tmp:/tmp,$DIR"
for d in $({ cut -f2 seqfile.txt; cut -f2 seqfile.txt | xargs -n 1 realpath; } | xargs -n 1 dirname | sort -u); do BINDS+=",$d"; done

scope() {
  if systemd-run --user --scope -q true 2>/dev/null; then
    nice -n 10 systemd-run --user --scope -q -p "MemoryMax=$1" -p MemorySwapMax=0 "${@:2}"
  else
    nice -n 10 "${@:2}"
  fi
}
box() { apptainer exec --bind "$BINDS" "$CACTUS_SIF" bash -c "$1"; }

# Toil deletes the job store when cactus succeeds, so exports without one are
# a finished run, whichever script started it.
EXPORTS=("$NAME".{gfa.gz,full.gfa.gz,full.hal,vcf.gz,vcf.gz.tbi,raw.vcf.gz,raw.vcf.gz.tbi,stats})
if [ ! -e cactus.finished ] && [ ! -d js ] && (cd out 2>/dev/null && ls -d "${EXPORTS[@]}" >/dev/null 2>&1); then
  echo "out/ holds a finished cactus run's exports and no job store: cactus is skipped $(date -Is)" | tee -a build.info
  echo finished >cactus.finished
fi

echo "== cactus-pangenome over $(wc -l <seqfile.txt) haplotypes"
if [ ! -e cactus.finished ]; then
  echo "$(sha256sum "$CACTUS_SIF" | cut -c1-16) image; $G2T_VERSION; $(date -Is)" | tee -a build.info
  CACTUS_ARGS=(
    cactus-pangenome "$DIR/js" "$DIR/seqfile.txt"
    --outDir "$DIR/out" --outName "$NAME"
    --reference "$REF" --refContigs "${REF_CONTIGS[@]}" --otherContig chrOther
    --gfa clip full --vcf --validate
    --maxMemory "${MEM_GB}G" --maxCores "$CORES"
    --workDir "$DIR/tmp"
  )
  # Toil's logging thread can quit after the last job, failing a run whose
  # work is done; --restart then finishes the exports.
  attempt=1
  while :; do
    restart=()
    [ ! -d js ] || restart=(--restart)
    binds=$BINDS
    if [ -n "$CACTUS_CONSOLIDATED" ] && { [ ${#restart[@]} -gt 0 ] || [ "${CONSOLIDATED_FIRST:-0}" = 1 ]; }; then
      binds+=",$(realpath "$CACTUS_CONSOLIDATED"):/home/cactus/bin/cactus_consolidated"
      echo "attempt $attempt with $(sha256sum "$CACTUS_CONSOLIDATED" | cut -c1-16) cactus_consolidated" | tee -a build.info
    fi
    scope "$((MEM_GB + 10))G" /usr/bin/time -v -o "time.$attempt" \
      apptainer exec --bind "$binds" "$CACTUS_SIF" "${CACTUS_ARGS[@]}" "${restart[@]}" >"cactus.$attempt.log" 2>&1 && break
    attempt=$((attempt + 1))
    [ $attempt -le 4 ] || {
      echo "cactus failed 4 times: cactus.*.log" | tee -a build.info >&2
      exit 1
    }
  done
  echo "cactus done $(date -Is)" | tee -a build.info
  echo finished >cactus.finished
fi
[ ! -e "out/$NAME.WARNING" ] || echo "cactus wrote out/$NAME.WARNING: read it before the walks are trusted"
[ -s "$NAME.stats.tar.gz" ] || tar -czf "$NAME.stats.tar.gz" -C out "$NAME.stats"

cd walks
echo "== walks: each haplotype's walk on $REF, format 8"
if [ ! -e walks.finished ]; then
  # the gaps in the assemblies, runs of 10 N or more: a walk ends at each, so none
  # reads as a deletion. The unclipped graph has those in what clipping left out
  "$GFA_TO_TABIX" gaps "../out/$NAME.full.gfa.gz" -o gaps.bed >gaps.log 2>&1
  "$GFA_TO_TABIX" "../out/$NAME.gfa.gz" --walks --refs "$REF" --gaps gaps.bed -o "$NAME" >walks.log 2>&1
  header=$(python3 -c 'import gzip,sys; print(gzip.open(sys.argv[1], "rt").readline(), end="")' "$NAME.$REF.walks.gz")
  want=$(($(wc -l <../seqfile.txt) - 1))
  have=$(python3 -c 'import gzip,itertools,sys; print(sum(l.startswith("#haplotype") for l in itertools.islice(gzip.open(sys.argv[1], "rt"), 200)))' "$NAME.$REF.walks.gz")
  echo "$header"
  case "$header" in
    *revisited:i:0*) ;;
    *) echo "refusing: the reference revisits nodes" >&2; exit 1 ;;
  esac
  [ "$have" -eq "$want" ] || { echo "refusing: the walk file holds $have of $want haplotypes" >&2; exit 1; }
  echo ok >walks.finished
fi

echo "== graph index, coarse tier and bubbles"
[ -s "$NAME.graph.bed.gz" ] ||
  scope "${BUILD_MEM_GB:-110}G" "$GFA_TO_TABIX" build --reference "$REF" --assembly "$REF" -o "$DIR/walks/$NAME" "../out/$NAME.gfa.gz" >build.log 2>&1
# a tier an earlier run folded with another version or list is folded again
tier="$G2T_VERSION, listed changes $(cat "${TIER_LIST:-/dev/null}" | sha256sum | cut -c1-16)"
if [ ! -s "$NAME.fold10000.graph.bed.gz" ] || [ "$(cat fold10000.made 2>/dev/null)" != "$tier" ]; then
  "$GFA_TO_TABIX" fold --below 10000 --reference "$REF" --layout anchored --drop-n-skips "${TIER_ADD[@]}" --out "$NAME.fold10000" "../out/$NAME.gfa.gz" >fold10000.log 2>&1
  echo "$tier" >fold10000.made
fi
[ -s "$NAME.bubbles.bed.gz" ] ||
  "$GFA_TO_TABIX" bubbles --snarls "../out/$NAME.raw.vcf.gz" -o "$NAME" >bubbles.log 2>&1
cd ..

if [ "${WAVE:-1}" = 1 ] && [ ! -s "wave/$NAME.wave.vcf.gz" ]; then
  # cactus --vcfwave's steps on the VCF's records with a 50 bp+ REF or ALT, as
  # the HPRC release's wave.vcf.gz: vcfwave -I 1000 over chunks, bcftools norm
  # -f, AC=0 dropped, merge_duplicates.py, norm -m +any | vcffixup. Stock
  # vcfwave runs on one core whatever -t says, so chunks run side by side.
  echo "== vcfwave over the structural records"
  W=$DIR/wave
  CHUNK=${CHUNK:-5000} WAVE_JOBS=${WAVE_JOBS:-6}
  mkdir -p "$W/chunks"
  if [ ! -s "$W/chunks/done" ]; then
    box "set -euo pipefail
      bcftools view -h $DIR/out/$NAME.vcf.gz >$W/chunks/header.vcf
      bcftools view -H -i 'STRLEN(REF)>=50 || STRLEN(ALT)>=50' $DIR/out/$NAME.vcf.gz |
        split -l $CHUNK -d -a 4 - $W/chunks/body."
    echo "$(find "$W/chunks" -name 'body.*' | wc -l) chunks of $CHUNK records" | tee "$W/chunks/done"
  fi
  WAVE_BINDS=$BINDS WAVE_ID=stock
  if [ "$VCFWAVE" != stock ]; then
    WAVE_BINDS+=",$(realpath "$VCFWAVE"):/home/cactus/bin/vcfwave"
    WAVE_ID=$(sha256sum "$VCFWAVE" | cut -d' ' -f1)
  fi
  [ -e "$W/chunks/vcfwave" ] || ! compgen -G "$W/chunks/wave.*.vcf.gz" >/dev/null || echo stock >"$W/chunks/vcfwave"
  if [ ! -e "$W/chunks/vcfwave" ]; then
    echo "$WAVE_ID" >"$W/chunks/vcfwave"
    echo "vcfwave $WAVE_ID $(date -Is)" | tee -a build.info
  elif [ "$(cat "$W/chunks/vcfwave")" != "$WAVE_ID" ]; then
    echo "error: wave/chunks was written by vcfwave $(cat "$W/chunks/vcfwave"), not $WAVE_ID: remove its wave.* and vcfwave files" >&2
    exit 1
  fi
  rm -f "$W"/chunks/*.part
  wave_chunk() {
    local out=${2/body./wave.}.vcf.gz
    [ -s "$out" ] && return
    if scope "$1" apptainer exec --bind "$WAVE_BINDS" "$CACTUS_SIF" bash -c "set -euo pipefail
      cat $W/chunks/header.vcf $2 | vcfwave -I 1000 -t $WAVE_THREADS | bgzip >$out.part"; then
      mv "$out.part" "$out"
    else
      echo "chunk $2 failed at $1" >&2
      rm -f "$out.part"
    fi
  }
  export -f wave_chunk scope
  export WAVE_BINDS WAVE_THREADS=${WAVE_THREADS:-1} CACTUS_SIF W
  # shellcheck disable=SC2016
  printf '%s\n' "$W"/chunks/body.* | xargs -P "$WAVE_JOBS" -n 1 bash -c 'wave_chunk "$0" "$1"' "${CHUNK_MEM:-18G}"
  # shellcheck disable=SC2016
  printf '%s\n' "$W"/chunks/body.* | xargs -P 1 -n 1 bash -c 'wave_chunk "$0" "$1"' "${RETRY_CHUNK_MEM:-48G}"
  missing=$(for b in "$W"/chunks/body.*; do [ -s "${b/body./wave.}.vcf.gz" ] || echo "$b"; done)
  [ -z "$missing" ] || { echo "chunks without a wave output: $missing" >&2; exit 1; }
  box "set -euo pipefail
    cd $W
    bcftools concat --naive chunks/wave.*.vcf.gz -Oz | bcftools sort -T $W/sort -Oz -o wave.vcf.gz
    tabix -f -p vcf wave.vcf.gz
    sed -E 's/^>([^#[:space:]]+#){2}/>/' $REF_FA >ref.fa
    { bcftools view -h wave.vcf.gz
      bcftools norm -m -any wave.vcf.gz | bcftools norm -f ref.fa | bcftools view -H -e AC=0 |
        sort -k1,1 -k2,2n -s -T $W; } | bgzip >norm.vcf.gz
    merge_duplicates.py -i norm.vcf.gz -o merge.vcf.gz
    bcftools norm -m +any merge.vcf.gz | vcffixup - | bgzip >$NAME.wave.vcf.gz.tmp
    mv $NAME.wave.vcf.gz.tmp $NAME.wave.vcf.gz
    tabix -f -p vcf $NAME.wave.vcf.gz"
  echo "  $(gzip -dc "$W/$NAME.wave.vcf.gz" | grep -vc '^#') records"
fi

echo
echo "Built in $DIR:"
mkdir -p publish
for f in out/"$NAME".{gfa.gz,vcf.gz,vcf.gz.tbi,raw.vcf.gz,raw.vcf.gz.tbi} "$NAME.stats.tar.gz" \
  walks/"$NAME".{"$REF".walks.gz,"$REF".walks.gz.idx,graph.bed.gz,graph.bed.gz.tbi,fold10000.graph.bed.gz,fold10000.graph.bed.gz.tbi,bubbles.bed.gz,bubbles.bed.gz.tbi} \
  wave/"$NAME".wave.vcf.gz wave/"$NAME".wave.vcf.gz.tbi; do
  case "$f" in wave/*) [ "${WAVE:-1}" = 1 ] || continue ;; esac
  [ -e "$f" ] || { echo "error: $f is missing" >&2; exit 1; }
  ln -f "$f" publish/
done
ls -l publish
