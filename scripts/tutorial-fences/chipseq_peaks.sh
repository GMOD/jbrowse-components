# shellcheck shell=bash
# The commands of tutorials/chipseq_peaks.md, on chromosome 17 of the page's own
# dexamethasone ChIP and input, against the demo's peaks and bigWig, which cover
# that chromosome

DEMO=https://jbrowse.org/demos/chipseq_peaks

# `chr17 <accession> <first byte> <last byte>` prints chromosome 17 of an ENCODE
# alignment. ENCODE's BAMs have no index, so the bytes are given: whole blocks,
# where samtools starts a record, between a header and an end of file
chr17() {
  local url=https://www.encodeproject.org/files/$1/@@download/$1.bam
  curl -fsSL --retry 5 --retry-all-errors -r "$2-$3" -o "$1.blocks" "$url"
  samtools view -H "$url" | samtools view -b - | head -c -28
  cat "$1.blocks"
  bgzip </dev/null
}

# `pooled <bam>` reads replicates, a line each, and merges them
pooled() {
  local acc from to
  while read -r acc from to; do
    chr17 "$acc" "$from" "$to" | samtools view -b -e 'rname == "chr17"' -o "$acc.bam" -
  done
  samtools merge "$1" ENCFF*.bam
  samtools index "$1"
  rm ENCFF*.bam
}

dex_chip() {
  pooled "$1" <<'REPLICATES'
ENCFF416YUN 571332087 598735971
ENCFF860QUX 542486007 568988100
ENCFF456CMP 574658218 600750956
REPLICATES
}

dex_input() {
  pooled "$1" <<'REPLICATES'
ENCFF665IXV 598721726 628003851
ENCFF986PVH 482772026 507826037
ENCFF096JRY 544992499 574278065
REPLICATES
}

# `shared <a> <b>` counts the peaks of a that overlap one of b
shared() {
  echo "$(bedtools intersect -u -a "$1" -b "$2" | wc -l) of $(wc -l <"$1")"
}

check_macs3() {
  dex_chip chip.bam
  dex_input input.bam
  run_fence 'macs3 callpeak'
  curl -fsS "$DEMO/gr_dex_peaks.narrowPeak.gz" | zcat >published
  # the demo's were called on every chromosome's reads, whose background over the
  # genome is some 25 times this one's, so weak ones are new here: 130 of 740
  shared sample_peaks.narrowPeak published | tee known
  shared published sample_peaks.narrowPeak | tee found
  awk '$3 != 617 || $1 < 0.99 * $3 { exit 1 }' found
  awk '$1 < 600 || $3 > 780 { exit 1 }' known
  # the start of PER1: strong, small, strong, as the page has it
  awk '$1 == "chr17" && $2 < 8157000 && $3 > 8150000' sample_peaks.narrowPeak | tee per1
  awk '{ s[NR] = $7 } END { exit !(NR == 3 && s[1] > 8 && s[2] < 5 && s[3] > 12) }' per1

  run_fence 'bgzip > sample_peaks.narrowPeak.gz'
  tabix sample_peaks.narrowPeak.gz chr17:8150001-8157000 | cmp - per1
  cmp <(zcat sample_peaks.narrowPeak.gz | sort) <(sort sample_peaks.narrowPeak)
}

check_encode_peaks() {
  curl -fsSL --retry 5 -O https://www.encodeproject.org/files/ENCFF395FIP/@@download/ENCFF395FIP.bed.gz
  run_fence 'gunzip -c ENCFF395FIP.bed.gz'
  # ten columns, and no p-value given
  awk -F'\t' 'NF != 10 || $8 != -1 { exit 1 } { n++ } END { if (n < 1000) exit 1 }' ENCFF395FIP.narrowPeak
  # the same experiment: the demo's strong peaks are in it
  curl -fsS "$DEMO/gr_dex_peaks.narrowPeak.gz" | zcat | awk '$7 > 8' >strong
  shared strong ENCFF395FIP.narrowPeak | tee found
  awk '$3 < 100 || $1 < 0.95 * $3 { exit 1 }' found
}

check_signal() {
  dex_chip sample.bam
  curl -fsSO https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.chrom.sizes
  run_fence 'bedtools genomecov -ibam'
  bigWigToBedGraph sample.bw mine
  bigWigToBedGraph "$DEMO/gr_dex.chr17.bw" published
  # reads per million of this chromosome's, where the demo has the library's: the
  # same intervals, each higher by one factor
  paste mine published |
    awk '$2 == $6 && $3 == $7 { n++; r = $4 / $8; if (!lo || r < lo) lo = r; if (r > hi) hi = r }
      END { print n, "of", NR, "intervals in both, higher by", lo, "to", hi
        exit !(n > 0.99 * NR && hi < 1.01 * lo) }'
  # one read is a millionth of them
  awk -v n="$(samtools view -c sample.bam)" '!lo || $4 < lo { lo = $4 }
    END { print lo, 1e6 / n; d = lo * n / 1e6; exit !(d > 0.999 && d < 1.001) }' mine
}
