# shellcheck shell=bash
# The commands of tutorials/pangenome_tomato.md: the stacks' on the stretches the
# demo draws, against the PAF and genes in test_data/tomato_sv_loci, and the
# depth rows' on one accession's reads around fw3.2, against its published call

TOMATO=https://jbrowse.org/demos/tomato
LOCI=$REPO/test_data/tomato_sv_loci

check_stack() {
  stretch CM175077.1 57638599 57687276 Heinz1706 >Heinz1706.fa
  stretch CM175053.1 59114870 59163551 M82 >M82.fa
  run_fence 'M82.fa Heinz1706.fa > adjacent.paf'
  # the published row, on the stretches' own coordinates
  awk '$1 ~ /^Heinz1706#1#chr11/ && $6 ~ /^M82#/' "$LOCI/tomato_sv_loci.paf" >published.paf
  [ -s published.paf ]
  awk '$11 >= 2000' adjacent.paf >long.paf
  cmp <(rows_from 0 0 long.paf) <(rows_from 57638598 59114869 published.paf)
}

check_liftoff() {
  stretch NC_090800.1 81250001 81350000 chr1 >MicroTom.fa
  stretch CM175043.1 79991491 80113953 chr1 >M82.fa
  awk -F'\t' -v OFS='\t' '/^#/ || $1 == "chr1" { if (!/^#/) { $4 -= 81250000; $5 -= 81250000 } print }' \
    "$LOCI/MicroTom.refseq.gff3" >MicroTom.gff3
  run_fence 'liftoff -copies -sc 0.98'
  genes() { awk -F'\t' -v OFS='\t' -v by="$1" '$1 == "chr1" && $3 == "gene" {
    match($9, /Name=[^;]+/); print $4 + by, $5 + by, $7, substr($9, RSTART, RLENGTH) }' "$2" | sort; }
  genes 79991490 M82.liftoff.gff3 >mine
  genes 0 "$LOCI/M82.liftoff.gff3" | cmp - mine
  # the duplicated gene, twice
  [ "$(grep -c 'Name=STM3$' mine)" = 2 ]
}

check_depth() {
  # EA01640: three copies of the duplication, and the derived allele at M9
  at_own_place SL4.0ch03 CM001066.4 58700001 59760000 >SL4.0.fa &
  # SRA holds this run aligned to SL2.40, where the stretch is a little lower
  sam-dump --primary --aligned-region SL2.40ch03:58331064-59390232 ERR418118 |
    samtools collate -u -O - collated |
    samtools fastq -1 reads_1.fq.gz -2 reads_2.fq.gz -0 /dev/null -s /dev/null -n -
  wait $!
  run_fence 'minimap2 -ax sr --secondary=no'
  run_fence 'samtools view sample.bam SL4.0ch03:58700001-59760000'
  samtools faidx SL4.0.fa
  cut -f1,2 SL4.0.fa.fai >SL4.0.chrom.sizes
  run_fence 'bedGraphToBigWig sample.bedGraph'
  bigWigToBedGraph sample.bw back.bedGraph
  awk '{ if ($2 >= 59206418 && $3 <= 59256861) { d += $4; n++ } else if ($3 < 59186418 || $2 > 59276861) { f += $4; m++ } }
    END { print d / n, f / m; exit !(d / n > 2.5 && d / n < 3.5 && f / m > 0.95 && f / m < 1.05) }' back.bedGraph
  # the published call
  curl -fsS "$TOMATO/calls.tsv" | grep -P '^EA01640\t.*\t3$'
  run_fence 'samtools mpileup -r SL4.0ch03:59220242-59220242'
  awk '{ a = gsub(/[Aa]/, "", $5); print $4, a; ok = $4 > 20 && a > 0.9 * $4 }
    END { exit !ok }' printed
}

check_chart() {
  mkdir tomato_fw32_depth
  cp "$REPO/scripts/tomato_fw32_expression_chart.py" .
  curl -fsS "$TOMATO/calls.tsv" -o tomato_fw32_depth/calls.tsv
  curl -fsS "$TOMATO/m9.tsv" -o tomato_fw32_depth/m9.tsv
  # the demo publishes each accession's median, here one replicate of a million
  curl -fsS "$TOMATO/expression.tsv" >expression.tsv
  head -1 expression.tsv | tr '\t' '\n' | sed -n 's/_cpm$//p' >tomato_fw32_depth/expression.genes.tsv
  awk 'NR > 1 { row = "run" NR " " $1 " 1000000"; for (i = 3; i <= NF; i++) row = row " " int($i + 0.5); print row }' \
    expression.tsv >tomato_fw32_depth/expression.runs.tsv
  run_fence 'tomato_fw32_expression_chart.py'
  file expression_chart.png | grep 'PNG image data'
  # the medians the figure's caption gives
  grep -F 'SlKLUH: median carriers' printed | grep '(n=13).*(n=10), 1.67x'
}
