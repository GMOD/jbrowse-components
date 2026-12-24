# shellcheck shell=bash
# The commands of tutorials/brassica_ancestral_blocks_synteny.md, which make the
# demo's table again from its own gene pairs and the two RefSeq annotations

check_table() {
  ncbi GCF_000001735.4_TAIR10.1 genomic.gff >genomeA.gff3
  ncbi GCF_000309985.3_CAAS_Brap_v3.01 genomic.gff >genomeB.gff3
  curl -fsS https://jbrowse.org/demos/brassica_ack/arabidopsis_brapa.blocks.gz |
    zcat | sort >published.blocks

  # the genes, by locus tag, as printed
  run_fence 'key=locus_tag'
  grep -P '^NC_003070.9\t.*\tAT1G010[12]0\t' "$REPO/website/docs/tutorials/brassica_ancestral_blocks_synteny.md" >page
  [ "$(wc -l <page)" = 2 ]
  head -2 genomeA.bed | cmp - page

  # the demo's table names transcripts, by ID; put its rows of one gene in a cell
  local transcripts='s/"gene"/"mRNA"/; s/key=locus_tag/key=ID/'
  run_fence 'key=locus_tag' "$transcripts"
  run_fence 'key=locus_tag' "$transcripts; s/genomeA/genomeB/g"
  awk -F'\t' -v OFS='\t' '{ cell[$1] = cell[$1] (cell[$1] ? ", " : "") $2 }
    END { for (a in cell) print a, cell[a] }' published.blocks >table.tsv
  grep -q , table.tsv
  run_fence 'table.tsv > pairs.tsv'
  sort pairs.tsv | cmp - <(cut -f1,2 published.blocks | sort)

  run_fence '| wc -l'
  [ "$(cat printed)" = 0 ]
  run_fence '| wc -l' 's/\$1/$2/; s/genomeA/genomeB/'
  [ "$(cat printed)" = 0 ]
  # and one the BED lacks is counted
  sed -i '1s/.*/none\tnone/' pairs.tsv
  run_fence '| wc -l'
  [ "$(cat printed)" = 1 ]
  run_fence 'table.tsv > pairs.tsv'

  # a gene in no block keeps its row
  awk -F'\t' -v OFS='\t' '$3 != "." { print $1, $3, $4 }' published.blocks | sort -u >groups.tsv
  run_fence 'groups.tsv pairs.tsv > pairs.blocks'
  zcat pairs.blocks.gz | sort | cmp - published.blocks
  [ -s genomeA.bed.gz ] && [ -s genomeB.bed.gz ]

  # the FASTA of each genome names its sequences as the BED does
  ncbi GCF_000001735.4_TAIR10.1 genomic.fna >myGenome.fa
  run_fence 'samtools faidx myGenome.fa'
  cut -f1 genomeA.bed | sort -u >bed.names
  cut -f1 myGenome.fa.fai | sort | comm -13 - bed.names >unnamed
  [ ! -s unnamed ]
}
