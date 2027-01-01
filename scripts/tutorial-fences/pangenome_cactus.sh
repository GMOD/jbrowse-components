# shellcheck shell=bash
# The commands of tutorials/pangenome_cactus.md. The downloads are the page's,
# checked against the demo's copies; the graph is of 160 kb, with 20 kb of IAI39
# turned around for halSynteny to find

ECOLI=https://jbrowse.org/demos/ecoli_pangenome

check_strains() {
  npm_tools @jbrowse/cli@next
  export acc strain
  while read -r strain acc; do
    run_fence 'datasets download genome accession'
    run_fence 'bgzip -k "$strain.fa"'
    curl -fsS "$ECOLI/$strain.fa.gz" | zcat | cmp - "$strain.fa"
    curl -fsS "$ECOLI/$strain.fa.gz.fai" | cmp - "$strain.fa.gz.fai"
  done <<'STRAINS'
K12 GCF_000005845.2
Sakai GCF_000008865.2
CFT073 GCF_000007445.1
NCTC86 GCF_002007705.1
IAI39 GCF_000026345.1
STRAINS
  strain=K12
  run_fence 'jbrowse sort-gff "$strain.gff"'
  tabix K12.gff.gz chr:360000-370000 | grep -oP '\tgene\t.*;gene=\K[^;]+' | paste -sd, | grep 'lacY,lacZ'
  # as many genes as RefSeq's file has on the chromosome
  [ "$(zcat K12.gff.gz | grep -cP '^chr\t.*\tgene\t')" = \
    "$(grep -cP '^NC_000913.3\t.*\tgene\t' K12/ncbi_dataset/data/*/genomic.gff)" ]
}

check_graph() {
  containers
  npm_tools @jbrowse/cli@next
  ecoli_strains

  run_fence 'cat > seqfile.txt'
  # shellcheck source=/dev/null
  source "$(fence 'in_cactus() {')"
  export -f in_cactus
  run_fence 'in_cactus cactus-pangenome'

  export q t
  for pair in 'K12 Sakai' 'K12 IAI39' 'Sakai IAI39'; do
    read -r t q <<<"$pair"
    run_fence 'in_cactus halSynteny'
  done
  run_fence 'jbrowse make-pif ecoli_cactus_ava.paf'
  [ -s ecoli_cactus_ava.pif.gz.csi ]
  # the turned stretch is the one reversed row against each strain, and lies on K12
  # where minimap2 puts it
  minimap2 -cx asm20 --secondary=no K12.fa IAI39.fa |
    awk -v OFS='\t' '$5 == "-" && $11 > 1000 { if (!n++ || $8 < from) from = $8; if ($9 > to) to = $9 }
      END { print from, to; exit !n }' >direct
  awk 'function near(a, b) { return a - b < 200 && b - a < 200 }
    NR == FNR { from = $1; to = $2; next }
    $5 == "-" { n++; if ($1 != "IAI39#0#chr" || !near($3, 100000) || !near($4, 120000)) bad = 1
      if ($6 == "K12#0#chr") { k++; if (!near($8, from) || !near($9, to)) bad = 1 } }
    $5 == "+" { plus[$1 $6] += $11 }
    END { for (pair in plus) if (plus[pair] < 90000) bad = 1
      exit bad || n != 2 || k != 1 || length(plus) != 3 }' direct ecoli_cactus_ava.paf

  run_fence 'gfa-to-tabix build mc/ecoli.gfa.gz'
  haplotypes ecoli_cactus.K12.walks.gz CFT073,IAI39,NCTC86,Sakai
  routes ecoli_cactus.K12.walks.gz.events.gz CFT073,IAI39,NCTC86,Sakai
  tabix ecoli_cactus.fold1000.graph.bed.gz 'K12#0#chr:1-160000' | grep -c .
  run_fence 'in_cactus bcftools norm'
  [ "$(bcftools view -H -m3 mc/ecoli.split.vcf.gz | wc -l)" = 0 ]
  # every REF allele is K12's own sequence
  for vcf in mc/ecoli.vcf.gz mc/ecoli.wave.vcf.gz mc/ecoli.split.vcf.gz; do
    bcftools norm -c e -f K12.fa "$vcf" >normalized.vcf
    [ "$(grep -vc '^#' normalized.vcf)" -gt 1000 ]
    [ "$(bcftools query -l "$vcf" | sort | paste -sd,)" = CFT073,IAI39,NCTC86,Sakai ]
  done

  # the page's first 150,000 pairs, without the whole run it takes them from
  mkdir -p bin
  cat >bin/fasterq-dump <<'SH'
#!/usr/bin/env bash
exec fastq-dump -X 150000 "$@"
SH
  chmod +x bin/fasterq-dump
  export PATH=$PWD/bin:$PATH
  run_fence 'fasterq-dump --split-files DRR063408'
  [ "$(zcat reads/sub_1.fastq.gz | wc -l)" = 600000 ]
  run_fence 'in_cactus vg giraffe'
  run_fence 'samtools reheader reads_hdr.sam'
  # a second run of giraffe takes the indexes once their times are updated
  run_fence 'touch mc/ecoli.d2.shortread.withzip.min'
  run_fence 'in_cactus vg giraffe'
  minimap2 -ax sr K12.fa reads/sub_1.fastq.gz reads/sub_2.fastq.gz | samtools sort -o direct.bam
  samtools index direct.bam
  # as deep as the reads aligned to K12 alone
  for at in 1000-14000 45000-95000 95000-150000; do
    for bam in ecoli_cactus_reads.bam direct.bam; do
      samtools depth -a -r "chr:$at" "$bam" | awk '{ s += $3 } END { print s / NR }'
    done | paste -s
  done | tee depths
  awk '{ d = $1 / $2; n++; if ($2 < 3 || d < 0.95 || d > 1.05) bad = 1 } END { exit bad || n != 3 }' depths
}
