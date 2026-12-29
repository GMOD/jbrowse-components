# shellcheck shell=bash
# The commands of tutorials/homoeolog_synteny.md. The top of chromosome 1 in
# Arabidopsis thaliana and in A. lyrata stand in for two subgenomes of oat, whose
# 11 Gb take over an hour to align, and then for two species

# `expect_rates <blocks> <pairs>`: nearly every pair is measured, though both
# genomes are soft-masked, and the median dS is the 0.14 these two species
# differ by, with dN below it in nearly every gene
expect_rates() {
  cut -f4 "$1" | sort -g | awk -v pairs="$(wc -l <"$2")" '{ ds[NR] = $1 }
    END { median = ds[int((NR + 1) / 2)]; print NR " of " pairs " pairs, median dS " median
      exit !(NR > 0.9 * pairs && median > 0.1 && median < 0.2) }'
  awk -F'\t' '$3 < $4 { n++ } END { exit !(n > 0.9 * NR) }' "$1"
}

check_oat() {
  crucifer thaliana at 1A &
  crucifer lyrata ly 1D
  wait $!
  cat at.fa ly.fa >oat.fa
  cat at.gff3 ly.gff3 >oat.gff3
  # as the download has them, for the page to unzip
  gzip oat.gff3 oat.fa
  run_fence 'oat.all.bed > oat.bed'
  run_fence 'gffread -S oat.gff3'
  # one length per chromosome the BED places a gene on
  [ "$(cut -f1 oat.chrom.sizes | sort)" = "$(cut -f1 oat.bed | sort -u)" ]
  run_fence 'diamond makedb --in oat.pep'
  run_fence 'oat.bed oat.oat.anchors > oat.pairs.tsv'
  # every pair joins the two subgenomes, and most genes have one
  awk 'NR == FNR { chrom[$4] = $1; next } chrom[$1] == chrom[$2] { exit 1 }' oat.bed oat.pairs.tsv
  [ "$(wc -l <oat.pairs.tsv)" -gt 600 ]
  run_fence 'oat.homoeologs.blocks oat.bed'
  expect_rates oat.homoeologs.blocks oat.pairs.tsv
}

check_two_species() {
  crucifer thaliana genomeA &
  crucifer lyrata genomeB
  wait $!
  for name in genomeA genomeB; do
    python -m jcvi.formats.gff bed --type=mRNA --key=ID --primary_only "$name.gff3" -o "$name.bed"
    gffread -S "$name.gff3" -g "$name.fa" -x "$name.cds.fa" -y "$name.pep"
  done
  run_fence 'diamond makedb --in genomeB.pep'
  expect_rates genomeA_genomeB.blocks pairs.tsv
}
