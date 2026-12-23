# shellcheck shell=bash
# The command of tutorials/pangenome_mouse.md, on the page's strains at Nnt

check_nnt() {
  cp "$REPO"/scripts/{assembly,hprc}_gene_rows.py .
  gene_rows nnt mm39 mm39.fa
  gene_rows nnt C57BL_6NJ C57BL_6NJ.fa
  gene_rows nnt CAST_EiJ CAST_EiJ.fa
  curl -fsS https://jbrowse.org/ucsc/mm39/ncbiRefSeq.gff.gz -o genes.gff3.gz
  # the header the page has a reader write
  efetch nuccore NM_008710.3 | sed '1s/.*/>Nnt CDS=162-3422/' >Nnt.fa
  run_fence 'python3 assembly_gene_rows.py chr13'
  # 16 coding exons on mm39 and 21 on the other two, as the page counts
  for name in mm39 C57BL_6NJ CAST_EiJ; do
    awk -F'\t' -v name="$name" '$4 == "Nnt" {
      n = split($11, size, ","); split($12, at, ","); coding = 0
      for (i = 1; i <= n; i++) if (size[i] != "" && $2 + at[i] < $8 && $2 + at[i] + size[i] > $7) coding++
      print name, coding }' "nnt/$name.genes.bed"
  done >exons
  printf '%s\n' 'mm39 16' 'C57BL_6NJ 21' 'CAST_EiJ 21' | diff - exons
}
