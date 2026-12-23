# shellcheck shell=bash
# The commands of tutorials/population_genomics.md, on the DGRP callset over the
# left end of In(2L)t and over Cyp6g1, against the bigWigs the page's tracks load

POPGEN=https://jbrowse.org/demos/popgen
AT='2L:2000000-2750000 2R:12000000-12400000'

# `panel` writes dgrp2.vcf.gz, and the lines of each arrangement, from the
# demo's table of them
panel() {
  bcftools view -r "${AT/ /,}" -Oz -o dgrp2.vcf.gz \
    https://resources.aertslab.org/DGRP2/NCSU/final/dm6/DGRP2.source_NCSU.dm6.final.SNPs_only.vcf.gz
  curl -fsS "$POPGEN/dgrp_In2Lt_samples.tsv" >lines.tsv
  awk -F'\t' '$2 == "In(2L)t" { print $1 }' lines.tsv >In2Lt_INV.txt
  awk -F'\t' '$2 == "Standard" { print $1 }' lines.tsv >In2Lt_STD.txt
  [ "$(cat In2Lt_INV.txt In2Lt_STD.txt | wc -l)" = 180 ]
}

# `same_scan <name>` compares name.bw with the published one over the stretches,
# as far as the six digits the text formats keep
same_scan() {
  local at chrom start end whose
  for whose in mine published; do
    [ "$whose" = mine ] && bw=$1.bw || bw=$POPGEN/$1.bw
    for at in $AT; do
      chrom=${at%:*} start=${at#*:}
      end=${start#*-} start=${start%-*}
      bigWigToBedGraph -chrom="$chrom" -start="$start" -end="$end" "$bw" "$whose.$chrom"
    done
    cat "$whose".2? >"$whose.$1"
  done
  wc -l "mine.$1" "published.$1"
  paste "mine.$1" "published.$1" | awk '{ d = $4 - $8
      if ($1 != $5 || $2 != $6 || $3 != $7 || d > 1e-5 || d < -1e-5) { bad = 1; print } }
    END { exit bad || NR < 100 }'
}

# `scan_like_fst <table> <column> <name>` packs a column of a vcftools table with
# the awk and bedGraphToBigWig of the page's Fst fence, as the page says to
scan_like_fst() {
  run_fence 'fst_In2Lt.windowed.weir.fst' \
    "/^vcftools/,/--out fst_In2Lt/d; s/fst_In2Lt.windowed.weir.fst/$1/; s/fst_In2Lt/$3/g; /contig/!s/\\\$5/\$$2/g"
}

check_fst() {
  panel
  run_fence 'fst_In2Lt.windowed.weir.fst'
  [ "$(awk '$1 == "2L" { print $2 }' dm6.chrom.sizes)" = 23513712 ]
  same_scan fst_In2Lt
}

check_diversity() {
  panel
  run_fence 'out pi_INV'
  run_fence 'out pi_INV' 's/INV/STD/g'
  local group
  # which column of the table holds π, as the page puts it
  tr '\n' ' ' <"$REPO/website/docs/tutorials/population_genomics.md" |
    grep -o 'the last column, `$NF`, of `pi_all.windowed.pi`'
  for group in all INV STD; do
    scan_like_fst "pi_$group.windowed.pi" NF "pi_$group"
  done
  scan_like_fst pi_all.windowed.pi 4 sites_all
  same_scan pi_all
  same_scan sites_all
  run_fence 'B: bin width'
  # the bins the stretch of 2L fills
  bigWigToBedGraph -chrom=2L -start=2000000 -end=2750000 pi_ratio_In2Lt.bw mine
  bigWigToBedGraph -chrom=2L -start=2000000 -end=2750000 "$POPGEN/pi_ratio_In2Lt.bw" published
  paste mine published | tee ratios |
    awk '{ d = $4 - $8; if ($2 != $6 || $3 != $7 || d > 1e-3 || d < -1e-3) bad = 1 } END { exit bad || NR != 3 }'
}

check_tajima() {
  panel
  bcftools view -h dgrp2.vcf.gz | awk -F'[=,>]' '/^##contig/{print $3"\t"$5}' >dm6.chrom.sizes
  run_fence 'out tajimad_all'
  same_scan tajimad_all
  # lower on average inside the window the page shades than on either side
  awk '$1 == "2R" { in_it = $2 >= 12130000 && $3 <= 12200000; s[in_it] += $4; n[in_it]++ }
    END { print s[1] / n[1], s[0] / n[0]; exit !(s[1] / n[1] < s[0] / n[0] - 0.5) }' tajimad_all.bedgraph
}
