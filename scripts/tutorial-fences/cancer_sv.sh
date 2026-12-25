# shellcheck shell=bash
# The commands of tutorials/cancer_sv.md, on the demo's der(3) contig and the
# three places it comes from, against the demo's alignment

DEMO=https://jbrowse.org/demos/cancer_sv
HG38=https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz

check_der3() {
  npm_tools @jbrowse/cli@next
  {
    padded "$HG38" chr3 25300001 25380000
    padded "$HG38" chr10 58690001 58740000
    padded "$HG38" chr12 72250001 72300000
  } >GRCh38.fa
  run_fence 'curl -fsSL https://jbrowse.org/demos/cancer_sv/der3_RARB.derivative.fa.gz'
  run_fence 'minimap2 -cx asm5'
  # each block with its CIGAR, both ways around, as the demo's file has it. That
  # one names the length of the whole chromosome
  blocks() {
    zcat "$1" | awk -F'\t' -v OFS='\t' '/^[qt]/ { cigar = ""
      for (i = 13; i <= NF; i++) if ($i ~ /^cg:/) cigar = $i
      if ($1 ~ /^q/) $7 = "-"; else $2 = "-"
      NF = 12; print $0, cigar }' | sort
  }
  curl -fsS "$DEMO/der3_RARB.vs_reference.pif.gz" -o published.pif.gz
  blocks published.pif.gz >published
  blocks der3.vs_reference.pif.gz | tee mine
  [ "$(wc -l <published)" = 8 ]
  cmp published mine
  # the four the page prints
  commas() { sed -E ':a; s/([0-9])([0-9]{3})($|,)/\1,\2\3/; ta' <<<"$1"; }
  cut -f1-9 der3.vs_reference.paf | sort -n -k3,3 | while read -r _ _ from to strand chrom _ start end; do
    printf '    derivative %13s   %s -> %s:%s-%s\n' "$from-$to" "$strand" "$chrom" "$(commas "$start")" "$(commas "$end")"
  done | tee table
  grep -xFf table "$REPO/website/docs/tutorials/cancer_sv.md" | cmp - table
  run_fence 'samtools faidx contigs.fa'
  curl -fsS "$DEMO/der3_RARB.derivative.fa.gz.fai" | cmp - contigs.fa.fai
  # the reads realigned to the contig, where the demo's BAM has them
  curl -fsSO "$DEMO/der3_RARB.reads_vs_derivative.bam"
  run_fence 'samtools view -u -F 0x900 -N spanning.txt'
  run_fence 'minimap2 -ax map-ont contigs.fa'
  # no strand: samtools fasta writes a read as sequenced, and the demo's BAM has
  # some of them reversed
  crossing() { samtools view -F 0x904 "$1" | cut -f1,3,4 | sort; }
  crossing der3_RARB.reads_vs_derivative.bam >published_reads
  [ "$(wc -l <published_reads)" = 29 ]
  crossing reads_vs_contig.bam | cmp published_reads -
}

check_coverage() {
  run_fence 'bedGraphToBigWig cov.bg hg38.chrom.sizes'
  curl -fsS "$DEMO/COLO829_tumor.coverage.bw" -o published.bw
  # UCSC's sizes have no chrEBV, which the demo's file covers
  rows() { bigWigToBedGraph "$1" /dev/stdout | awk '$1 != "chrEBV"' | sort; }
  rows published.bw >published
  rows COLO829_tumor.coverage.bw >mine
  [ "$(wc -l <published)" -gt 50000 ]
  cmp published mine
}
