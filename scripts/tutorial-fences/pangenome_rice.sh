# shellcheck shell=bash
# The commands of tutorials/pangenome_rice.md, on the 400 kb of chromosome 5
# around qSW5 and, for the genes, PSTOL1's stretch of chromosome 12. Each
# sequence keeps its own coordinates, so what the commands write is checked
# against what the demo publishes there

RICE=https://jbrowse.org/demos/rice

# `strain <name>` writes name.fa: its sequence over AGIS-1.0's
# chr5:5200001-5600000
strain() {
  case $1 in
    Nipponbare) at_own_place chr5 NC_089039.1 5200001 5600000 ;;
    SL001) at_own_place chr5 CM124706.1 5124001 5524000 ;;
    SL010) at_own_place chr5 CM147399.1 5260001 5660000 ;;
    IR64) at_own_place chr5 CM146207.1 5150001 5515000 ;;
    Kasalath) at_own_place chr5 CM146175.1 5005001 5430000 ;;
    PI653432) at_own_place chr5 CM147555.1 5170001 5600000 ;;
    Wuyunjing8) at_own_place chr5 CM134404.1 5160001 5560000 ;;
  esac >"$1.fa"
}

# `pansn <name>...` writes each strain's name.fa and name.pansn.fa
pansn() {
  local name
  for name; do
    strain "$name"
    run_fence 'IR64.fa > IR64.pansn.fa' "s/IR64/$name/g"
    grep -qx ">$name#1#chr5" "$name.pansn.fa"
  done
}

# `graph` writes rice.rgfa.gz from the strains the page names and three between
graph() {
  pansn Nipponbare SL001 SL010 Kasalath IR64 Wuyunjing8
  run_fence 'minigraph -cxggs' 's/ \.\.\. / SL010.pansn.fa Kasalath.pansn.fa IR64.pansn.fa /'
  run_fence 'bgzip -k rice.rgfa'
  gzip -dc rice.rgfa.gz | cmp - rice.rgfa
}

check_tables() {
  curl -fsS "$RICE/rice_gwas.seedwidth.bed.gz" | zcat >published.bed
  shuf published.bed >scan.bed
  run_fence 'sort -k1,1 -k2,2n scan.bed'
  zcat scan.bed.gz | cmp - published.bed
  tabix scan.bed.gz chr5:5300000-5450000 >near
  [ "$(wc -l <near)" = "$(awk '$1 == "chr5" && $3 >= 5300000 && $2 < 5450000' published.bed | wc -l)" ]
  [ -s near ]

  curl -fsS "$RICE/rice_gwas.rdp1.vcf.gz" | zcat >panel.vcf
  grep -vc '^#' panel.vcf >records
  run_fence 'bgzip panel.vcf'
  [ -s panel.vcf.gz.csi ]
  [ "$(bcftools view -H -r chr5 panel.vcf.gz | wc -l)" = "$(cat records)" ]
}

check_callset() {
  graph
  run_fence 'gfatools bubble rice.rgfa'
  [ "$(tabix rice.bubbles.bed.gz 'Nipponbare#1#chr5' | wc -l)" = "$(gfatools bubble rice.rgfa | wc -l)" ]
  for name in Nipponbare IR64 Kasalath; do
    run_fence 'minigraph -cxasm --call' "s/IR64/$name/g"
  done
  run_fence 'curl -fsSL -o mgutils.js'
  run_fence 'Nipponbare.fa > ref.chrom.sizes'
  grep -xP 'chr5\t5600000' ref.chrom.sizes
  run_fence '} > header.txt'
  printf '%s\n' Nipponbare IR64 Kasalath >samples.txt
  run_fence 'k8 mgutils.js merge'
  run_fence 'curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/minigraph_sv_alleles.awk'
  run_fence 'merge2vcf -r0' 2>stderr
  cat stderr
  [ "$(grep -ciE 'error|warn|undefined' stderr)" = 0 ]
  [ "$(bcftools query -l rice.vcf.gz | paste -sd,)" = IR64,Kasalath ]
  changes rice.vcf.gz chr5:5280000-5540000 IR64,Kasalath 200 >mine
  changes "${RICE}_pangenome/rice-agis1-minigraph.sv.vcf.gz" chr5:5280000-5540000 IR64,Kasalath 200 >published
  same_changes mine published
  # neither has the 1,212 bp deletion upstream of qSW5
  grep -P '^53[78]\d{4}\t121\d\t121\d$' mine
}

check_walks() {
  graph
  gapped IR64.pansn.fa 5200001 >scaffold.fa
  mv scaffold.fa IR64.pansn.fa
  run_fence 'minigraph -cxasm --vc' 's/IR64/Kasalath/g; /gfa-to-tabix/d'
  run_fence 'minigraph -cxasm --vc'
  haplotypes rice.Nipponbare.walks.gz IR64,Kasalath
  routes rice.Nipponbare.walks.gz.events.gz IR64,Kasalath
  # the gap is marked, and IR64's walk is in two lines, one on each side of it
  zcat rice.Nipponbare.walks.gz | grep -P '\tIR64#1#chr5\t.*\tnBp:i:100'
  walk_lengths walks.gfa.gz | tee lengths
  awk '{ d = $5 / ($4 - $3); n++; if (d < 0.98 || d > 1.02) bad = 1 } END { exit bad || n != 6 }' lengths
}

check_lanes() {
  npm_tools @jbrowse/cli@next
  pansn Nipponbare IR64 Kasalath PI653432
  for name in Nipponbare IR64 Kasalath PI653432; do
    # 60 kb of chr5 again under the eleven other names the loop goes over
    grep -v '^>' "$name.fa" | tr -d 'N\n' | cut -c1-60000 | fold -w 60 >piece
    for n in 1 2 3 4 6 7 8 9 10 11 12; do
      echo ">$name#1#chr$n"
      cat piece
    done >>"$name.pansn.fa"
  done
  local pair
  for pair in 'Nipponbare IR64' 'Nipponbare Kasalath' 'Nipponbare PI653432' 'Kasalath PI653432' 'IR64 Kasalath'; do
    run_fence 'done > IR64.Kasalath.paf' "s/IR64/FIRST/g; s/Kasalath/${pair#* }/g; s/FIRST/${pair% *}/g"
    [ "$(cut -f6 "${pair/ /.}.paf" | sort -u | wc -l)" = 12 ]
    [ "$(grep -vc 'cg:Z:[0-9=XID]*$' "${pair/ /.}.paf")" = 0 ]
  done
  run_fence 'jbrowse make-pif lanes.paf'
  [ -s rice.lanes.pif.gz.csi ]
  at() { tabix "$1" 'tNipponbare#1#chr5:5300000-5540000' | cut -f1,3-6,8,9 | sort; }
  at rice.lanes.pif.gz >mine
  mkdir published
  (cd published && at "${RICE}_pangenome_lanes/rice-agis1-minigraph.lanes.pif.gz") >published/at
  # the published blocks that lie inside the stretches are here base for base
  awk '$2 > 5200000 && $3 < 5545000 && $6 > 5005000' published/at >inside
  [ "$(wc -l <inside)" -ge 2 ]
  [ "$(comm -23 inside mine | wc -l)" = 0 ]
}

check_genes() {
  npm_tools @jbrowse/cli@next
  strain Nipponbare
  strain Kasalath
  at_own_place chr12 NC_089046.1 1480001 1520000 >>Nipponbare.fa
  at_own_place chr12 CM146182.1 14950001 15150000 >>Kasalath.fa
  # the genes inside the chr5 stretch
  ncbi GCF_034140825.1_ASM3414082v1 genomic.gff | awk -F'\t' -v OFS='\t' '
    $1 != "NC_089039.1" || $3 == "region" { next }
    $9 !~ /Parent=/ { on = $4 > 5200000 && $5 <= 5600000 }
    on { $1 = "chr5"; print }' >Nipponbare.gff
  printf 'chr5,chr5\nchr12,chr12\n' >chroms.txt
  run_fence 'liftoff -g Nipponbare.gff'
  run_fence '> Kasalath.pstol1.gff3'
  run_fence 'cat Kasalath.liftoff.gff3'
  [ -s Kasalath.genes.gff3.gz.csi ]
  genes() {
    awk -F'\t' -v OFS='\t' '$3 == "gene" { match($9, /Name=[^;]+/); print $1, $4, $5, $7, substr($9, RSTART, RLENGTH) }' | sort
  }
  zcat Kasalath.genes.gff3.gz | genes >mine
  mkdir published
  (cd published || exit
    for at in chr5:5005001-5430000 chr12:15000000-15100000; do
      tabix "${RICE}_pangenome_lanes/rice-agis1-minigraph.Kasalath.genes.gff3.gz" "$at"
    done) | genes >published/genes
  [ "$(wc -l <mine)" -gt 20 ]
  cmp mine published/genes
  grep -P '\tName=PSTOL1$' mine
  # an assembly without the gene has a hit that the filter leaves out
  run_fence '> Kasalath.pstol1.gff3' 's/Kasalath/Nipponbare/g'
  miniprot --gff --outs=0.8 Nipponbare.fa PSTOL1.faa | grep -cP '\tmRNA\t'
  [ ! -s Nipponbare.pstol1.gff3 ]
}
