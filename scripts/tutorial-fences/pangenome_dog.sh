# shellcheck shell=bash
# The command of tutorials/pangenome_dog.md, on the stretches of two haplotypes
# whose copies of AMY2B the page counts: the basenji's two, and Alfie's six

check_list() {
  cp "$REPO"/scripts/{assembly,hprc}_gene_rows.py .
  gene_rows amy2b canFam4 canFam4.fa
  gene_rows amy2b Basenji_China.1 dog1.fa
  gene_rows amy2b Alfie.1 dog2.fa
  curl -fsS https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz -o genes.gff3.gz
  run_fence 'python3 assembly_gene_rows.py --list'
  # the lengths and counts in the page's table; NCBI names the gene LOC607460
  awk '{ row = $1 " " $3; $1 = $2 = $3 = $4 = ""; print row, gsub(/LOC607460|AMY2B/, "") }' printed >counts
  printf '%s\n' 'canFam4 55.0 1' 'dog1 69.8 2' 'dog2 129.2 6' | diff - counts
}
