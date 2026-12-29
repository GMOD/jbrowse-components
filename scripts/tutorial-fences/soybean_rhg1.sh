# shellcheck shell=bash
# The commands of tutorials/soybean_rhg1.md, at Rhg1: the reads and the stack on
# assembled sequence, where the copies can be counted, and the tables on the
# files the demo publishes

SOY=https://jbrowse.org/demos/soybean

check_depth() {
  # Williams 82's one copy, and Jack's three with their flanks, as read pairs of
  # 150 bases 15 apart
  at_own_place chr18 NC_038254.2 1560001 1740000 >reference.fa
  stretch CM066140.1 1560001 1800000 Jack >jack.fa
  python3 -I - jack.fa <<'PY'
import gzip
import sys

seq = ''.join(open(sys.argv[1]).read().split('\n')[1:]).upper()
back = str.maketrans('ACGT', 'TGCA')
with gzip.open('line_1.fq.gz', 'wt') as one, gzip.open('line_2.fq.gz', 'wt') as two:
    for i in range(0, len(seq) - 400, 15):
        pair = seq[i : i + 150], seq[i + 250 : i + 400].translate(back)[::-1]
        for out, read in zip((one, two), pair):
            out.write(f'@{i}\n{read}\n+\n{"I" * 150}\n')
PY
  run_fence 'samtools index -c line.bam'
  [ -s line.bam.csi ]
  # reads over the joins between copies align in two parts, and -Y leaves every
  # one its whole sequence
  [ "$(samtools view -c -f 0x800 line.bam)" -gt 20 ]
  [ "$(samtools view line.bam | awk '$6 ~ /H/' | wc -l)" = 0 ]
  run_fence 'samtools bedcov bins.bed'
  sed -n 1p depth.bed | grep -xP '#chrom\tstart\tend\tname\tsample\tcn'
  awk -F'\t' '$2 >= 1631000 && $3 <= 1662000 && $5 == "line" { bins++; if ($6 > 2.5 && $6 < 3.5) three++ }
    END { print three + 0, "of", bins, "bins at three copies"; exit !(bins == 31 && three > 25) }' depth.bed
}

check_table() {
  curl -fsS "$SOY/soybean_rhg1_depth.bed.gz" | zcat >published.bed
  shuf --random-source=<(yes) published.bed >depth.bed
  [ "$(sed -n 1p depth.bed)" != "$(sed -n 1p published.bed)" ]
  run_fence 'bgzip >depth.bed.gz'
  zcat depth.bed.gz | cmp - published.bed
  [ -s depth.bed.gz.csi ]
  # PLAC8's bin: the header names the columns, and Peking has its three copies
  tabix -h depth.bed.gz NC_038254.2:1645500-1645500 >plac8
  sed -n 1p plac8 | grep -xP '#chrom\tstart\tend\tname\tsample\tcn'
  awk -F'\t' '$5 == "Peking (Cook 2014)" { print $6; ok = $6 > 2.5 && $6 < 3.5 } END { exit !ok }' plac8
}

check_stack() {
  curl -fsS "$SOY/soybean_rhg1.paf" >published.paf
  # `aligned <upper> <start> <end> <lower> <start> <end>`: a copy in one lane
  # against a copy in the next, with the published row's CIGAR
  aligned() {
    local -A accession=([Jack]=CM066140.1 [Peking]=CM101198.1 [Wm82]=NC_038254.2)
    stretch "${accession[$1]}" "$2" "$3" "$1#1#chr18" >upper.fa
    stretch "${accession[$4]}" "$5" "$6" "$4#1#chr18" >lower.fa
    run_fence '>adjacent.paf'
    awk '$11 >= 2000' adjacent.paf >long.paf
    [ "$(cut -f1,6 long.paf)" = "$1#1#chr18"$'\t'"$4#1#chr18" ]
    awk -v q="$1#1#" -v t="$4#1#" -v s="$(($2 - 1))" -v b="$(($5 - 1))" \
      'index($1, q) == 1 && index($6, t) == 1 && $3 == s && $8 == b' published.paf >row.paf
    [ -s row.paf ]
    cmp <(rows_from 0 0 long.paf) <(rows_from "$(($2 - 1))" "$(($5 - 1))" row.paf)
  }
  aligned Jack 1639547 1670626 Peking 1719059 1755196
  aligned Peking 1719059 1755196 Wm82 1630829 1662049
}

check_fst() {
  curl -fsS "$SOY/chip/soybean_rhg1_chip.vcf.gz" -o panel.vcf.gz
  curl -fsS "$SOY/chip/chip_samples.tsv" -o samples.tsv
  curl -fsS "$SOY/chip/rhg1_fst_typed.bw" -o published.bw
  # the lines typed by read depth, which are 103 of the published track's 179
  bcftools query -l panel.vcf.gz >names
  awk -F'\t' 'NR == FNR { in_panel[$1] = 1; next }
    $11 == "read depth" && $2 != "not in Song et al. 2015 Table S1" && $1 in in_panel {
      print $1 >($9 == 1 ? "single_copy.txt" : "multi_copy.txt") }' names samples.tsv
  wc -l single_copy.txt multi_copy.txt
  [ "$(cat single_copy.txt multi_copy.txt | wc -l)" = 103 ]
  run_fence 'vcftools --gzvcf'
  bigWigToBedGraph -chrom=NC_038254.2 -start=600000 -end=2700000 published.bw published.bedGraph
  # nearly the published value at each SNP, and the page's three tallest bars
  # just past the repeat's right end
  awk 'NR == FNR { fst[$3] = $4; next } $2 in fst && $3 !~ /nan/ { print $2, $3, fst[$2] }' \
    published.bedGraph rhg1.weir.fst >both
  awk '{ d = $2 - $3; n++; if (d < 0.1 && d > -0.1) near++ } END { print near, "of", n; exit !(n > 150 && near > 0.9 * n) }' both
  sort -k2,2gr both | sed -n 1,3p | sort >top
  sort -k3,3gr both | sed -n 1,3p | sort | cmp - top
  awk '{ print; if ($1 < 1662049 || $1 > 1720000) bad = 1 } END { exit bad || NR != 3 }' top
  # the bigWig has each site vcftools gave a value, at its own base
  { echo '>NC_038254.2'; head -c 60000000 /dev/zero | tr '\0' N | fold -w 60; echo; } >reference.fa
  run_fence 'bedGraphToBigWig rhg1_fst.bedGraph'
  bigWigToBedGraph rhg1_fst.bw loaded.bedGraph
  awk 'NR == FNR { if (FNR > 1 && $3 !~ /nan/) { fst[$2] = $3; want++ } next }
    { for (p = $2 + 1; p <= $3; p++) { d = $4 - fst[p]; n++; if (!(p in fst) || d > 1e-4 || d < -1e-4) bad = 1 } }
    END { print n, "of", want, "sites in the bigWig"; exit bad || !n || n != want }' rhg1.weir.fst loaded.bedGraph
}

check_ld() {
  curl -fsS "$SOY/chip/soybean_rhg1_chip.vcf.gz" -o region.vcf.gz
  curl -fsS "$SOY/chip/rhg1_ld.ld" -o published.ld
  run_fence 'plink --vcf'
  # every pair of the SNPs that vary among these 1,500 lines, weak ones included,
  # with nearly the published r2, which is of 19,280 lines
  local snps
  snps=$(bcftools query -f '%AC %AN\n' region.vcf.gz | awk '$1 > 0 && $1 < $2' | wc -l)
  awk -v snps="$snps" '{ $1 = $1 } FNR == 1 { next } NR == FNR { r2[$2, $5] = $7; next }
    ($2, $5) in r2 { d = $7 - r2[$2, $5]; n++; if (d < 0.05 && d > -0.05) near++ }
    END { print near, "of", n, "pairs of", snps; exit !(snps > 170 && n == snps * (snps - 1) / 2 && near > 0.95 * n) }' \
    published.ld rhg1_ld.ld
}
