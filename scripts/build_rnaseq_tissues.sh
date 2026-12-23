#!/usr/bin/env bash
#
# Muscle and liver RNA-seq reads over ATP5F1C with a splice-junction table for
# each, the files behind demos/rnaseq/config.json and
# website/docs/tutorials/rnaseq.md.
#
#   muscle  ENCSR678TMV  ENCFF118PSU  gastrocnemius medialis
#   liver   ENCSR226KML  ENCFF142RGB  right lobe of liver
#
# The two samples are from one ENTEx donor (ENCDO793LXB, a woman of 53). Both
# are rRNA-depleted, dUTP-stranded, 2x101 bp libraries that ENCODE aligned with
# the same STAR against GENCODE v29, so the read counts compare. The dtu
# tutorial's liver coverage is another donor's single-end library.
#
# ENCODE serves no index beside a BAM, so samtools cannot fetch one region of
# it. Each file is sorted by coordinate, so this reads it from the start,
# keeps the reads in the window and stops at the first read past it. That
# streams 4.8 GB of the 10.6 GB muscle file and 2.9 GB of the 7.4 GB liver
# file, and writes only the window to disk.
#
# Requires: samtools (built with libcurl), regtools, bgzip + tabix (htslib),
#           awk.
# Usage:    bash scripts/build_rnaseq_tissues.sh [outdir]
#
set -euo pipefail

OUTDIR="${1:-rnaseq_tissues}"

for tool in samtools regtools bgzip tabix awk; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUTDIR"
cd "$OUTDIR"

# Wider than every window the tutorial opens, so no figure meets the cut edge.
CHROM=chr10
START=7765000
END=7830000

slice() { # slice <accession> <dest.bam>
  local url="https://www.encodeproject.org/files/$1/@@download/$1.bam"
  if [ ! -s "$2" ]; then
    echo "streaming $1 up to $CHROM:$END (several minutes)"
    # awk exits at the end of the window, so the samtools feeding it stops on a
    # closed pipe, which is the intended end. awk fails when the stream ended
    # before the window did, as a dropped connection leaves it.
    { samtools view -h "$url" || true; } 2>/dev/null |
      awk -F'\t' -v c="$CHROM" -v s="$START" -v e="$END" '
        /^@/ { print; next }
        $3 == c && $4 > e { past = 1; exit }
        $3 == c && $4 >= s { print }
        END { exit !past }' |
      samtools view -b -o "$2.part" -
    mv "$2.part" "$2"
  fi
  samtools index "$2"
}

junctions() { # junctions <in.bam> <dest.bed.gz>
  # RF: a dUTP library, whose first read runs against the transcript
  regtools junctions extract -s RF "$1" -o regtools.bed
  # regtools starts and ends each row at the outermost read bases, so the
  # intron is what is left after its two blocks (column 11) come off
  awk -v OFS='\t' '{
    split($11, block, ",")
    print $1, $2 + block[1], $3 - block[2], $4, $5, $6
  }' regtools.bed | sort -k1,1 -k2,2n | bgzip > "$2"
  tabix -f -p bed "$2"
  rm regtools.bed
}

slice ENCFF118PSU ENCFF118PSU.muscle.slice.bam
slice ENCFF142RGB ENCFF142RGB.liver.slice.bam
junctions ENCFF118PSU.muscle.slice.bam ENCFF118PSU.muscle.junctions.bed.gz
junctions ENCFF142RGB.liver.slice.bam ENCFF142RGB.liver.junctions.bed.gz

ls -l
