# shellcheck shell=bash
# The commands of tutorials/mappability_qc.md, on the page's own reads and track,
# over SMN1 and the page's control window

# `run_control <text> <sed script>` runs a fence over the control window. It does
# not go through run_fence, which compares with the output the page shows for SMN1
run_control() {
  sed "$2" "$(fence "$1")" >control.sh
  bash -euo pipefail control.sh | tee printed
}

check_mapq() {
  # the page sets the same CRAM in its fence
  CRAM=https://jbrowse.org/demos/1000g_slices/NA12878.chr5_SMN1_control.cram
  # `expected <region>` counts the reads by the quality in their fifth column.
  # Reading no sequence, it needs no reference
  expected() {
    samtools view --input-fmt-option required_fields=2175 "$CRAM" "$1" | awk '{ n++; if ($5 >= 1) placed++; if ($5 >= 60) unique++ }
      END { print n; print placed + 0; print unique + 0 }'
  }
  run_fence 'samtools view -c "$CRAM"'
  cp printed smn1
  expected chr5:70,889,000-70,989,000 | cmp - smn1
  run_control 'samtools view -c "$CRAM"' 's/70,889,000-70,989,000/71,455,000-71,555,000/'
  cp printed control
  expected chr5:71,455,000-71,555,000 | cmp - control
  # as many reads, of which four in five and one in a hundred are at MAPQ 0
  paste smn1 control | awk '{ a[NR] = $1; b[NR] = $2 } END {
    smn1 = 1 - a[2] / a[1]; control = 1 - b[2] / b[1]; print smn1, control
    exit !(a[1] > 0.8 * b[1] && a[1] < 1.2 * b[1] && smn1 > 0.75 && smn1 < 0.85 && control > 0.005 && control < 0.015) }'
}

check_umap() {
  run_fence 'bigWigToBedGraph -chrom=chr5'
  cp printed smn1
  run_control 'bigWigToBedGraph -chrom=chr5' 's/70924940/71455000/; s/70953012/71483072/'
  [ "$(cat printed)" = '100.0% has a value' ]
  # crossmap brings this pyBigWig; the pip wheel cannot read a URL
  python3 - >expected <<'PY'
import pyBigWig

bw = pyBigWig.open("https://genome-browser.s3.amazonaws.com/gbdb/hg38/hoffmanMappability/k100.Umap.MultiTrackMappability.bw")
values = bw.values("chr5", 70924940, 70953012)
print(f"{100 * sum(v == v for v in values) / len(values):.1f}% has a value")
PY
  diff expected smn1
}
