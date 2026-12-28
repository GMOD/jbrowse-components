# shellcheck shell=bash
# The commands of tutorials/pangenome_cattle.md: the polled locus on the page's
# own trio, and the lanes and the graph on the stretches at KIT that the demo
# draws, against what it publishes

CATTLE=https://jbrowse.org/demos/cattle
LANES=https://jbrowse.org/demos/bovine_lanes

# `reads <animal> <region>` writes animal.cut.bam, its published reads there. As
# animal.bam it would be read with the index samtools keeps of the remote file
reads() {
  samtools view -b -o "$1.cut.bam" "$CATTLE/$1.bam" "$2"
  samtools index "$1.cut.bam"
}

check_panel() {
  at_own_place chr1 NC_037328.1 1570001 3570000 | gzip >bosTau9.fa.gz
  for animal in HF962 HF963 HF964; do
    reads "$animal" chr1:2200001-2900000
    echo "$animal.cut.bam" >>bams.txt
  done
  run_fence 'bcftools mpileup -Ou -f bosTau9.bgz.fa.gz'
  run_fence 'bcftools view -m2 -M2 -v snps'
  bcftools query -f '%REF\t%ALT[\t%GT]\n' snps.vcf >genotypes
  # the calf has an allele from each parent; columns: calf, dam, sire
  awk '{ n++; bad += ($3 == "0/0" && $4 == "0/0" && $5 == "0/0") ||
      ($4 == "0/0" && $5 == "0/0" && $3 != "0/0") || ($4 == "1/1" && $5 == "1/1" && $3 != "1/1") ||
      (($4 == "0/0" || $5 == "0/0") && $3 == "1/1") || (($4 == "1/1" || $5 == "1/1") && $3 == "0/0") }
    END { print n, bad; exit !(n >= 40 && bad < 0.05 * n) }' genotypes
  # the build script's Pc and Pf sites go in here; Beagle takes the SNPs alone too
  cp snps.vcf snps_with_alleles.vcf
  run_fence 'beagle gt=snps_with_alleles.vcf'
  bcftools query -f '%REF\t%ALT[\t%GT]\n' phased.vcf.gz >phased
  [ "$(grep -c / phased || true)" = 0 ]
  # the genotypes that were called keep their alleles
  sed 's/|/\//g; s/1\/0/0\/1/g' phased | diff - genotypes | grep '^>' | grep -v '\./\.' >changed || true
  [ ! -s changed ]
}

check_haplotypes() {
  curl -fsS "$CATTLE/bovine_polled_haplotypes.snp50.vcf.gz" | zcat >haplotypes.snp50.vcf
  grep -vc '^#' haplotypes.snp50.vcf >records
  run_fence 'bgzip haplotypes.snp50.vcf'
  [ -s haplotypes.snp50.vcf.gz.csi ]
  [ "$(bcftools view -H -r chr1 haplotypes.snp50.vcf.gz | wc -l)" = "$(cat records)" ]
}

check_sire() {
  at_own_place chr1 NC_037328.1 1570001 3570000 | gzip >bosTau9.fa.gz
  reads HF964 chr1:2500000-2850000
  samtools fastq HF964.cut.bam | gzip >reads.fq.gz
  run_fence 'minimap2 -a -Y --MD -x map-ont'
  run_fence 'samtools index -c reads.bam'
  [ -s reads.bam.csi ]
  # soft clips alone, and the tag the pileup reads
  samtools view reads.bam | awk '$6 ~ /H/ { hard++ } /\tMD:Z:/ { md++ } END { print NR, hard + 0, md; exit !(!hard && md > 0.95 * NR) }'
  # twice as deep over the 80 kb that both of his chromosomes hold twice
  for at in 2590000-2628000 2632000-2706000 2712000-2750000; do
    samtools depth -a -r "chr1:$at" reads.bam | awk '{ s += $3 } END { print s / NR }'
  done | paste -s | tee depth
  awk '{ d = $2 / (($1 + $3) / 2); print d; exit !(d > 1.6 && d < 2.4) }' depth
}

check_gaur() {
  stretch CM011779.1 69696298 69746297 1_G_hifiasm >G_hifiasm.fa
  stretch CM031153.1 70564814 70614813 1_other >other.fa
  agc create other.fa G_hifiasm.fa >assemblies.agc
  run_fence 'agc getset assemblies.agc G_hifiasm'
  bases() { grep -v '^>' "$1" | tr -d '\n'; }
  [ "$(head -1 gaur.fa)" = '>1_G_hifiasm' ]
  cmp <(bases gaur.fa) <(bases G_hifiasm.fa)
}

check_lanes() {
  stretch CM011779.1 69696298 69885730 ANG >lower.fa
  stretch CM031153.1 70564814 70791737 SIM >upper.fa
  run_fence 'lower.fa upper.fa > pair.paf'
  curl -fsS "$LANES/bovine_lanes.kit.paf" | awk '$1 ~ /^SIM/ && $6 ~ /^ANG/' >published.paf
  [ -s published.paf ]
  awk '$11 >= 1000' pair.paf >long.paf
  cmp <(rows_from 0 0 long.paf) <(rows_from 70564813 69696297 published.paf)
}

# `lifted <window> <window accession> <stretch accession> <start> <end>` places
# the window's genes on Angus and compares them with the published ones
lifted() {
  local start=${1#*:} end=${1#*-}
  start=${start%-*}
  stretch "$2" "$start" "$end" window >window.fa
  stretch "$3" "$4" "$5" stretch >stretch.fa
  tabix https://jbrowse.org/ucsc/bosTau9/ncbiRefSeq.gff.gz "$1" >whole.gff
  # the genes that lie inside the window
  awk -F'\t' -v OFS='\t' -v s="$start" -v e="$end" '
    { match($9, /gene_id=[^;]+/); gene = substr($9, RSTART, RLENGTH) }
    NR == FNR { if ($4 < s || $5 > e) out[gene] = 1; next }
    !(gene in out) { $1 = "window"; $4 -= s - 1; $5 -= s - 1; print }' whole.gff whole.gff >window.genes.gff
  run_fence 'liftoff -g window.genes.gff'
  genes() {
    awk -F'\t' -v OFS='\t' -v by="$1" '$3 == "gene" && !/low_identity=True/ {
      match($9, /ID=[^;]+/); print $4 + by, $5 + by, $7, substr($9, RSTART, RLENGTH) }' | sort
  }
  genes $(($4 - 1)) <stretch.liftoff.gff3 >mine
  curl -fsS "$LANES/genes/ANG.gff3.gz" | zcat | grep "^$3" | genes 0 >published
  [ -s published ]
  cmp mine published
}

check_liftoff_kit() {
  lifted chr6:70050000-70260000 NC_037333.1 CM011779.1 69696298 69885730
}

check_liftoff_tas2r46() {
  lifted chr5:98575000-98615000 NC_037332.1 CM011778.1 98128218 98169169
}

check_graph() {
  stretch NC_037333.1 70050000 70260000 'bosTau9#0#chr6' >bosTau9.fa
  stretch CM031153.1 70564814 70791737 'SIM#0#chr6' >SIM.fa
  stretch CM011779.1 69696298 69885730 'ANG#0#chr6' >ANG.fa
  # a graph in the published form: numbered segments and a P line for each path
  minigraph -cxggs bosTau9.fa SIM.fa ANG.fa | awk -v OFS='\t' '
    $1 == "S" { sub(/^s/, "", $2) } $1 == "L" { sub(/^s/, "", $2); sub(/^s/, "", $4) } { print }' >graph.rgfa
  gzip -c graph.rgfa >bovine-arsucd12-minigraph.rgfa.gz
  for name in bosTau9 SIM ANG; do
    minigraph -cxasm --vc graph.rgfa "$name.fa" | sort -k11,11nr | sed -n 1p | cut -f1,6
  done >routes
  paths() {
    grep -E '^[HSL]' graph.rgfa | cut -f1-6 | awk -v OFS='\t' '$1 == "S" { print $1, $2, $3; next } { print }'
    awk -v OFS='\t' '{ n = split($2, step, /[<>]/); gsub(/[^<>]/, "", $2); path = ""
      for (i = 2; i <= n; i++) path = path (i > 2 ? "," : "") step[i] (substr($2, i - 1, 1) == ">" ? "+" : "-")
      print "P", $1, path, "*" }' routes
  }
  paths | gzip >walks.gfa.gz
  run_fence 'gfa-to-tabix walks.gfa.gz --walks'
  haplotypes bovine-arsucd12-minigraph.bosTau9.walks.gz ANG,SIM
  routes bovine-arsucd12-minigraph.bosTau9.walks.gz.events.gz ANG,SIM
  run_fence 'gfatools bubble -'
  [ "$(tabix bovine-arsucd12-minigraph.bubbles.bed.gz 'bosTau9#0#chr6' | wc -l)" = "$(gfatools bubble graph.rgfa | wc -l)" ]
  run_fence 'gfa-to-tabix fold bovine-arsucd12-minigraph.rgfa.gz'
  [ -s bovine-arsucd12-minigraph.fold10000.graph.bed.gz.tbi ]
  # the page's 10 kb leaves the change over KIT's repeat and folds the small ones
  zcat bovine-arsucd12-minigraph.fold10000.graph.bed.gz | grep -v '^#' >folded
  [ "$(awk '$4 == "N"' folded | wc -l)" -lt "$(grep -c '^S' graph.rgfa)" ]
  [ "$(awk '$4 == "N"' folded | wc -l)" -gt 1 ]

  paths | sed 's/^P\tbosTau9#0#chr6/P\tHER/; s/^P\tSIM#0#chr6/P\tSIM/; s/^P\tANG#0#chr6/P\tANG/' >1.gfa
  run_fence 'vg deconstruct -p chr1'
  sed 's/^>.*/>chr1/' bosTau9.fa >chr1.fa
  # the one top-level record: REF is bosTau9's own sequence, and each assembly's
  # allele is as much longer or shorter as its whole stretch is
  bcftools norm -c e -f chr1.fa chr1.vcf | grep -v '^#' |
    awk '{ split($5, alt, ","); print length($4), length(alt[$10]), length(alt[$11]) }' >alleles
  bcftools query -l chr1.vcf | paste -sd, | grep -x ANG,SIM
  cat alleles
  awk 'function near(a, b) { return a - b < 500 && b - a < 500 }
    { n++; if (!near($2 - $1, 189433 - 210001) || !near($3 - $1, 226924 - 210001)) bad = 1 }
    END { exit bad || n != 1 }' alleles
}
