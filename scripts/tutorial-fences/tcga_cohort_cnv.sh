# shellcheck shell=bash
# The commands of tutorials/tcga_cohort_cnv.md, on the whole TCGA breast cancer
# cohort, against the frequency track the page loads, and on its example of a
# cohort of one's own

TCGA=https://jbrowse.org/demos/tcga

# `printed_table <columns>` prints the table under a header of these columns,
# with tabs where the page lines them up with spaces
printed_table() {
  tr -s ' ' '\t' <"$REPO/website/docs/tutorials/tcga_cohort_cnv.md" |
    awk -v h="$1" '/^```/ { on = 0 } /^#chrom/ { gsub(/\t/, " "); on = $0 == h; gsub(/ /, "\t") } on'
}

check_subtypes() {
  run_fence 'python3 cnv_recurrence.py tcga_brca_cnv.bed.gz'
  curl -fsS "$TCGA/tcga_brca_cnv_recurrence_by_subtype.bedGraph.gz" | zcat >published
  cmp <(sort published) <(sort by_subtype.bedGraph)
  # counted another way at ERBB2: the HER2+ tumors with a segment of 0.3 or more
  # over the middle of the bin
  zcat tcga_brca_cnv.bed.gz | awk -F'\t' '
    NR == FNR { if (FNR == 1) { for (i = 1; i <= NF; i++) if ($i == "subtype") c = i } else group[$1] = $c; next }
    /^#/ { next }
    group[$5] == "HER2+" && !($5 in seen) { seen[$5] = 1; n++ }
    $1 == "chr17" && $2 <= 39750000 && $3 > 39750000 && $6 >= 0.3 && group[$5] == "HER2+" { gain++ }
    END { printf "%.2f\n", 100 * gain / n }' tcga_brca_clinical.tsv - | tee counted
  awk -F'\t' '$1 == "#chrom" { for (i = 1; i <= NF; i++) if ($i == "HER2+ gain") c = i }
    $1 == "chr17" && $2 <= 39750000 && $3 > 39750000 { print $c }' by_subtype.bedGraph |
    awk '{ getline mine <"counted"; ok = $1 - mine < 0.02 && mine - $1 < 0.02 } END { exit !(ok && NR == 1) }'
  # the segments and the frequencies the page prints
  printed_table '#chrom start end name sample segmean' | grep TCGA | tee segments
  [ "$(zcat tcga_brca_cnv.bed.gz | grep -cxFf segments)" = 2 ]
  curl -fsS "$TCGA/tcga_brca_cnv_recurrence.bedGraph.gz" | zcat >pooled
  printed_table '#chrom start end gain loss' | tee frequencies
  [ "$(wc -l <frequencies)" = 4 ]
  [ "$(grep -cxFf frequencies pooled)" = 4 ]
  cp by_subtype.bedGraph plain
  run_fence 'bgzip by_subtype.bedGraph'
  tabix by_subtype.bedGraph.gz chr17:39700001-39800000 | grep -xFf - plain
}

check_own_cohort() {
  npm_tools @jbrowse/cli@next
  # the page's three segments, the last one first
  printed_table '#chrom start end name sample segmean' | grep -v TCGA | awk '!seen[$0]++' >example
  [ "$(wc -l <example)" = 4 ]
  { sed -n 1p example
    tail -n +2 example | tac; } >cohort.bed
  run_fence 'jbrowse sort-bed cohort.bed'
  [ -s cohort.bed.gz.csi ]
  zcat cohort.bed.gz | cmp - example
  tabix cohort.bed.gz chr8:127500000-127600000 | cmp - <(tail -n 1 example)
}
