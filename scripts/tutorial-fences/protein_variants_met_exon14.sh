# shellcheck shell=bash
# The commands of tutorials/protein_variants_met_exon14.md, on NCI-H596's reads
# around the exon, against the alignment of them the page loads

check_align() {
  curl -fsS https://jbrowse.org/demos/metex14/NCI-H596_RNA.bam -o published.bam
  padded https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz chr7 116700000 116810000 >hg38.fa
  hisat2-build hg38.fa hg38 >build.log
  # the pairs, whose mates the hosted BAM names /1 and /2
  samtools view -h -F 0x900 published.bam | samtools fastq - | paste - - - - | sort >reads
  awk -F'\t' '{ name = substr($1, 1, length($1) - 2) }
    name == last { print row > "pairs_1"; print > "pairs_2" }
    { last = name; row = $0 }' reads
  for mate in 1 2; do
    tr '\t' '\n' <"pairs_$mate" | gzip >"reads_$mate.fq.gz"
  done
  [ "$(wc -l <pairs_1)" -gt 1000 ]
  run_fence 'samtools sort -o rna.bam'
  run_fence 'samtools index rna.bam'

  # 19 in 20 reads lie where the hosted BAM has them, gaps and all
  places() {
    samtools view -F 0x904 "$1" | awk -v OFS='\t' -v paired="$2" '{ n = $1
      if (paired) n = n (int($2 / 64) % 2 ? "/1" : "/2")
      print n, $3, $4, $6 }' | sort
  }
  places rna.bam 1 >mine
  places published.bam "" >published
  awk -F'\t' 'NR == FNR { at[$1] = $0; next } $1 in at { n++; same += at[$1] == $0 }
    END { print same, "of", n; exit !(n > 2000 && same > 0.95 * n) }' published mine
  # nearly every read of exon 13's end goes on in exon 15, and hardly any in 14
  samtools view rna.bam | awk '{ at = $4; cigar = $6
      while (match(cigar, /^[0-9]+[A-Z=]/)) {
        n = substr(cigar, 1, RLENGTH - 1); op = substr(cigar, RLENGTH, 1); cigar = substr(cigar, RLENGTH + 1)
        if (op == "N") joined[at - 1 "-" at + n]++
        if (op ~ /[MDN=X]/) at += n
      } }
    END { skip = joined["116771654-116774881"]; keep = joined["116771654-116771849"]
      print skip, keep + 0; exit !(skip > 100 && keep < skip / 20) }'
  # the index finds a region
  [ "$(samtools view -c rna.bam chr7:116774881-116775111)" -gt 100 ]
}
