# shellcheck shell=bash
# The commands of tutorials/rnaseq.md, on slices of the page's own reads

HG38=https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz
HG19=https://jbrowse.org/genomes/hg19/fasta/hg19.fa.gz
HG19_BAM=https://s3.amazonaws.com/jbrowse.org/genomes/hg19/paired_end_rnaseq/Pairend_StrandSpecific_51mer_Human_hg19.bam

# junctions.bed holds introns, which start GT and end AG on one strand or the
# other; an interval one base off starts and ends with anything. The
# second argument is the fewest reads that count, for a tool that also reports
# one-read alignment noise
expect_introns() {
  awk -v min="$2" '$5 >= min' junctions.bed | bedtools getfasta -fi genome.fa -bed - -tab |
    awk '{ s = toupper($2); n++; if (s ~ /^(GT.*AG|CT.*AC)$/) ok++ }
      END { print ok + 0 " of " n + 0 " are GT-AG"; exit !(n > 0 && ok >= 0.9 * n) }'
  run_fence 'bgzip > junctions.bed.gz'
  [ "$(tabix junctions.bed.gz "$1" | wc -l)" -gt 0 ]
}

# HIPK3's exon 2 circle, 33286412-33287511, in RNase R-treated HeLa reads
check_star() {
  tools star
  padded "$HG38" chr11 33230000 33360000 >genome.fa
  STAR --runMode genomeGenerate --genomeDir star_index --genomeFastaFiles genome.fa \
    --genomeSAindexNbases 7
  curl -fsSO https://jbrowse.org/demos/circrna/SRR1636985.slice.bam
  samtools index SRR1636985.slice.bam
  samtools view -u SRR1636985.slice.bam chr11 | samtools collate -u -O - |
    samtools fastq -1 R1.fq.gz -2 R2.fq.gz -0 /dev/null -s /dev/null -
  run_fence '--outSAMstrandField intronMotif'
  [ "$(samtools view Aligned.sortedByCoord.out.bam | grep -c 'XS:A:')" -gt 0 ]
  run_fence 'SJ.out.tab > junctions.bed'
  expect_introns chr11 1

  mv R1.fq.gz r1.fq.gz
  mv R2.fq.gz r2.fq.gz
  run_fence '--chimOutType WithinBAM SoftClip Junctions'
  [ "$(samtools view Aligned.sortedByCoord.out.bam | grep -c 'SA:Z:')" -gt 0 ]
  run_fence 'Chimeric.out.junction | sort'
  curl -fsS https://jbrowse.org/demos/circrna/SRR1636985.backsplice.bed.gz |
    zcat | awk '$1 == "chr11" && $2 == 33286412' | tee hosted
  zcat backsplice.bed.gz | sort -k5,5nr | head -1 | tee top
  [ "$(cut -f1-3 top)" = "$(cut -f1-3 hosted)" ]
}

# ACTB, on the minus strand. The genome reaches as far as the longest gap a read
# here is aligned across, since portcullis aborts on one that leaves it
slice_actb() {
  samtools view -u "$HG19_BAM" chr7:5560000-5575000 | samtools sort -o rnaseq.bam -
  samtools index rnaseq.bam
  padded "$HG19" chr7 5400000 5820000 >genome.fa
  samtools faidx genome.fa
}

check_regtools() {
  tools regtools
  slice_actb
  curl -fsS https://hgdownload.soe.ucsc.edu/goldenPath/hg19/bigZips/genes/hg19.refGene.gtf.gz |
    zcat | awk -F'\t' '$1 == "chr7" && $4 > 5400000 && $5 < 5820000' >genes.gtf
  run_fence 'regtools junctions annotate'
  expect_introns chr7 3
  sort -k5,5nr junctions.bed | head -2 | tee top
  awk '$6 != "-" || $7 != "GT-AG" || $8 != 1 { exit 1 }' top
}

check_portcullis() {
  tools portcullis
  slice_actb
  portcullis prep -o 1-prep genome.fa rnaseq.bam
  portcullis junc -o 2-junc/portcullis_all 1-prep
  # bioconda's 1.2.4 aborts in its filter step, whose table has these columns
  mkdir 3-filt
  cp 2-junc/portcullis_all.junctions.tab \
    3-filt/portcullis_filtered.pass.junctions.tab
  run_fence 'portcullis_filtered.pass.junctions.tab'
  expect_introns chr7 3
}
