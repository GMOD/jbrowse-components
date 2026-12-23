# shellcheck shell=bash
# The command of tutorials/pangenome_arabidopsis.md, on the stretches around RPS5
# that the page links to. Its output is on the page

check_list() {
  cp "$REPO"/scripts/{assembly,hprc}_gene_rows.py .
  # records are named ACCESSION#CONTIG:START-END
  curl -fsS https://jbrowse.org/demos/gene_rows/arabidopsis/rps5.fa.gz | zcat |
    awk '/^>/ { split(substr($1, 2), name, "#"); print ">" name[2], $2 >(name[1] ".fa"); next }
      { print >(name[1] ".fa") }'
  curl -fsS https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.genes.gff.gz -o genes.gff3.gz
  run_fence 'python3 assembly_gene_rows.py --list'
}
