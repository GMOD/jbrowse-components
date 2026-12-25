# shellcheck shell=bash
# The commands of tutorials/chromhmm.md, on ENCODE's own nine files, against the
# bigBed the demo publishes of the same merge

check_multirow() {
  npm_tools @jbrowse/cli@next
  run_fence 'wget -c "https://genome-browser.s3.amazonaws.com'
  run_fence 'jbrowse sort-bed multirow.bed'
  curl -fsSO https://jbrowse.org/demos/chromhmm/wgEncodeBroadHmm.multirow.bb
  bigBedToBed wgEncodeBroadHmm.multirow.bb published
  cmp <(zcat multirow.bed.gz | grep -v '^#' | sort) <(sort published)
  # the header the page shows, and the two rows under it
  [ "$(zcat multirow.bed.gz | sed -n 1p)" = "$(printf '#chrom\tchromStart\tchromEnd\tname\tscore\tstrand\tthickStart\tthickEnd\titemRgb\tcellType')" ]
  [ "$(zcat multirow.bed.gz | grep -cP '^chr1\t10000\t10600\t15_Repetitive/CNV\t0\t\.\t10000\t10600\t245,245,245\t(GM12878|K562)$')" = 2 ]
  # the index finds one state in each cell type
  [ "$(tabix multirow.bed.gz chr7:27140001-27140001 | cut -f10 | sort -u | wc -l)" = 9 ]
}
