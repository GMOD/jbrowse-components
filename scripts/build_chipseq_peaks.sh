#!/usr/bin/env bash
#
# Builds the data behind demos/chipseq_peaks/ and
# website/docs/tutorials/chipseq_peaks.md: glucocorticoid receptor (GR) ChIP-seq
# in A549 cells, before and one hour after 100 nM dexamethasone, with the input
# control of each condition (ENCODE, Tim Reddy's lab).
#
#   GR ChIP, dexamethasone   ENCSR919OXR   3 replicates
#   input,   dexamethasone   ENCSR548SPY   3 replicates
#   GR ChIP, untreated       ENCSR516IVY   2 replicates (ENCODE released 2 and 3)
#   input,   untreated       ENCSR838ZAU   3 replicates
#
# It pools the replicates of each condition, calls peaks with MACS3 as
# nf-core/chipseq does, and writes signal as nf-core does too: coverage by
# 200 bp fragments, scaled to one million mapped reads.
#
# The BAMs are filtered alignments. ENCODE's own pipeline (bowtie2) never
# processed the untreated ChIP, whose alignments are the Reddy lab's (bowtie 1),
# so the untreated input is the lab's too: a ChIP and its input have to come from
# one aligner, or MACS3 calls the repeats the two place differently. Peaks are called genome-wide, since MACS3 takes its background and
# its q-values from the whole library, and are cut to chr17 afterwards. The
# signal is scaled by the whole library's read count before it is cut.
#
# Requires: curl, samtools, bedtools, macs3, bedGraphToBigWig (UCSC), bgzip and
#           tabix (htslib), and node (JBrowse CLI, fetched via npx unless
#           `jbrowse` is on PATH). Downloads 7.2 GB and needs about 20 GB of
#           disk and 15 GB of memory.
# Usage:    bash scripts/build_chipseq_peaks.sh [outdir]
set -euo pipefail

OUTDIR="${1:-chipseq_peaks_build}"
CHROM="${CHROM:-chr17}"
THREADS="${THREADS:-4}"

for tool in curl samtools bedtools macs3 bedGraphToBigWig bgzip tabix node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUTDIR"
cd "$OUTDIR"

# Plain curl, no browser User-Agent: ENCODE's firewall answers one with a
# captcha page.
fetch() { # fetch <url> <dest>
  [ -s "$2" ] || { curl -fsSL --retry 5 "$1" -o "$2.part" && mv "$2.part" "$2"; }
}

# ── Alignments, one line per replicate ───────────────────────────────────────
SAMPLES="
gr_dex          ENCFF416YUN
gr_dex          ENCFF860QUX
gr_dex          ENCFF456CMP
input_dex       ENCFF665IXV
input_dex       ENCFF986PVH
input_dex       ENCFF096JRY
gr_untreated    ENCFF181HLP
gr_untreated    ENCFF870WJP
input_untreated ENCFF159VBZ
input_untreated ENCFF813FWF
input_untreated ENCFF236QYF
"
while read -r _ acc; do
  [ -z "$acc" ] ||
    fetch "https://www.encodeproject.org/files/$acc/@@download/$acc.bam" "$acc.bam"
done <<<"$SAMPLES"
fetch https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.chrom.sizes hg38.chrom.sizes

for name in gr_dex input_dex gr_untreated input_untreated; do
  [ -s "$name.bam.bai" ] || {
    mapfile -t bams < <(awk -v n="$name" '$1 == n { print $2 ".bam" }' <<<"$SAMPLES")
    samtools merge -f -@ "$THREADS" "$name.bam" "${bams[@]}"
    samtools index -@ "$THREADS" "$name.bam"
  }
done

# ── Peaks ────────────────────────────────────────────────────────────────────
# -c is the control. The third call leaves it out, to show what the input
# removes. MACS3 models the fragment length from strong peaks. The untreated
# sample has none, and its model came out at the read length (49 bp), so that call
# is given the treated sample's 231 bp.
peaks() { # peaks <name> <macs3 arguments>
  local name=$1
  shift
  [ -s "${name}_peaks.narrowPeak" ] ||
    macs3 callpeak -f BAM -g hs -q 0.05 -n "$name" "$@" 2> "$name.macs3.log"
}
peaks gr_dex -t gr_dex.bam -c input_dex.bam
peaks gr_untreated -t gr_untreated.bam -c input_untreated.bam \
  --nomodel --extsize 231
peaks gr_dex_no_input -t gr_dex.bam

for name in gr_dex gr_untreated gr_dex_no_input; do
  echo "$name: $(wc -l < "${name}_peaks.narrowPeak") peaks genome-wide," \
    "$(awk -v c="$CHROM" '$1 == c' "${name}_peaks.narrowPeak" | wc -l) on $CHROM"
done

# ── JBrowse, the peaks and the signal ────────────────────────────────────────
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi
[ -f jbrowse2/index.html ] || jb create jbrowse2 --branch main

for name in gr_dex gr_untreated gr_dex_no_input; do
  out="jbrowse2/${name}_peaks.narrowPeak.gz"
  awk -v c="$CHROM" '$1 == c' "${name}_peaks.narrowPeak" |
    LC_ALL=C sort -k1,1 -k2,2n | bgzip > "$out"
  tabix -f -p bed "$out"
done

for name in gr_dex input_dex gr_untreated input_untreated; do
  # the whole library's reads, so the cut to one chromosome does not change it
  n=$(samtools view -c -F 4 -@ "$THREADS" "$name.bam")
  scale=$(awk "BEGIN { print 1e6 / $n }")
  samtools view -b "$name.bam" "$CHROM" |
    bedtools genomecov -ibam - -bg -fs 200 -scale "$scale" |
    awk -v c="$CHROM" '$1 == c' | LC_ALL=C sort -k1,1 -k2,2n > "$name.$CHROM.bg"
  bedGraphToBigWig "$name.$CHROM.bg" hg38.chrom.sizes "jbrowse2/$name.$CHROM.bw"
done

# The config the tutorial's figures open. Its file names are relative, so here
# they name the files just built.
fetch https://jbrowse.org/demos/chipseq_peaks/config.json jbrowse2/config.json

echo
echo "Built $(pwd)/jbrowse2. Serve it, e.g.:"
echo "  npx --yes serve $(pwd)/jbrowse2"
