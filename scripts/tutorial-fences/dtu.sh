# shellcheck shell=bash
# The commands of tutorials/dtu.md, on the GENCODE rows and statistics the demo's
# track holds, against the attributes that track gives them

check_attributes() {
  curl -fsS https://jbrowse.org/demos/dtu/dtu_muscle_vs_liver.gff3.gz | zcat | grep -v '^#' >published
  # GENCODE v29's own rows, with nothing added, in the reverse of the order the
  # page sorts them into
  sed -E 's/;(dif|fdr|if_muscle|if_liver|tpm_muscle|tpm_liver|dtu|dif_called|dtu_[a-z_]*)=[^;]*//g' published |
    sort -k1,1 -k4,4nr -k5,5nr | gzip >gencode.v29.annotation.gff3.gz
  [ "$(zcat gencode.v29.annotation.gff3.gz | grep -cE ';(dif|fdr|if|tpm|dtu)[a-z_]*=')" = 0 ]
  # results.tsv as the satuRn step writes it, but for chr2, whose genes stand for
  # those with no result, and with NA for a transcript of theirs it could not fit
  {
    printf 'isoform_id\tregular_FDR\tdIF\n'
    awk -F'\t' -v OFS='\t' '$1 != "chr2" && $3 == "transcript" && match($9, /;dif=[^;]*;fdr=[^;]*/) {
      split(substr($9, RSTART, RLENGTH), at, /[;=]/); match($9, /transcript_id=[^;]*/)
      # one FDR just under the cutoff is rounded up to it in the attribute
      print substr($9, RSTART + 14, RLENGTH - 14), at[5] == "0.05" && /;dif_called=/ ? 0.04999 : at[5], at[3] }' published
    awk -F'\t' '$1 == "chr2" && $3 == "transcript" && !n++ {
      match($9, /transcript_id=[^;]*/); print substr($9, RSTART + 14, RLENGTH - 14) "\tNA\tNaN" }' published
  } >results.tsv
  python3 "$(fence 'csv.DictReader(open(')"
  run_fence 'bgzip -f dtu_muscle_vs_liver.gff3'

  # the demo's file holds a few more statistics, which the page leaves to its
  # script. Where a gene switches between two isoforms their changes are equal and
  # opposite, so the sign of the larger is a matter of order
  sorted() { sed '/dtu_transcripts=1;/!s/dtu_top_dif=-/dtu_top_dif=/' | sort; }
  {
    sed -E 's/;(if_muscle|if_liver|tpm_muscle|tpm_liver|dtu_top_transcript)=[^;]*//g' published | grep -v -P '^chr2\t'
    zcat gencode.v29.annotation.gff3.gz | grep -P '^chr2\t'
  } | sorted >want
  [ "$(grep -c 'dtu_top_dif=' want)" -gt 300 ]
  zcat dtu_muscle_vs_liver.gff3.gz | grep -v '^#' | sorted | cmp - want

  # the row the page prints
  tabix dtu_muscle_vs_liver.gff3.gz chr10:7788129-7807815 | grep -P '\ttranscript\t.*ID=ENST00000356708\.11;' | tee row
  [ "$(grep -c ';dif=-0.299;fdr=0.0022;dtu=liver;dif_called=-0.299$' row)" = 1 ]
}
