# shellcheck shell=bash
# The commands of tutorials/pangenome_celegans.md, on the 700 kb of chromosome I
# around peel-1 and zeel-1. Each sequence keeps its own coordinates, so what the
# commands write is checked against what the demo publishes there

CELEGANS=https://jbrowse.org/demos/celegans_pangenome

# `strain <name>` writes name.fa: its sequence over ce11's chrI:2000001-2700000
strain() {
  case $1 in
    ce11) at_own_place chrI NC_003279.8 2000001 2700000 ;;
    CB4856) at_own_place chrI CP116372.1 2001901 2687000 ;;
    KR314) at_own_place BAAGBR010000013.1 BAAGBR010000013.1 2033001 2741000 ;;
    CB4852) at_own_place BAAGBL010000019.1 BAAGBL010000019.1 1106001 1820000 ;;
    DL238) at_own_place CAWUDZ010000001.1 CAWUDZ010000001.1 2058001 2756000 ;;
    JU1395) at_own_place JAAXDB010000004.1 JAAXDB010000004.1 1035001 1739000 ;;
  esac >"$1.fa"
}

# `pansn <name>...` writes each strain's name.fa and name.pansn.fa
pansn() {
  local name
  for name; do
    strain "$name"
    run_fence 'CB4856.fa > CB4856.pansn.fa' "s/CB4856/$name/g"
    grep -q "^>$name#1#" "$name.pansn.fa"
  done
}

# `graph` writes worm.rgfa.gz from the strains the page names and DL238
graph() {
  pansn ce11 CB4856 KR314 DL238 JU1395
  run_fence 'minigraph -cxggs' 's/ \.\.\. / DL238.pansn.fa /'
  gzip -dc worm.rgfa.gz | cmp - worm.rgfa
}

check_vsref() {
  strain ce11
  strain CB4856
  mv CB4856.fa asm.fa
  run_fence 'asm.fa > asm.vsref.paf'
  # one alignment on either side of the genes CB4856 lacks, and none over them
  awk '$8 < 2300000 && $9 > 2300000 { left = 1 }
    $8 < 2400000 && $9 > 2400000 { right = 1 }
    $8 < 2345000 && $9 > 2355000 { over = 1 }
    { n += $11 }
    END { print n, left, right, over; exit !(left && right && !over && n > 600000) }' asm.vsref.paf
}

check_callset() {
  graph
  for name in ce11 CB4856 KR314; do
    run_fence 'minigraph -cxasm --call' "s/CB4856/$name/g"
  done
  [ "$(wc -l <CB4856.call.bed)" = "$(gfatools bubble worm.rgfa | wc -l)" ]
  run_fence 'curl -fsSL -o mgutils.js'
  run_fence 'curl -fsSL -o ref.chrom.sizes'
  run_fence '} > header.txt'
  run_fence '> samples.txt'
  run_fence 'k8 mgutils.js merge'
  run_fence 'curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/minigraph_sv_alleles.awk'
  run_fence 'merge2vcf -r0' 2>stderr
  cat stderr
  [ "$(grep -ciE 'error|warn|undefined' stderr)" = 0 ]
  [ "$(bcftools query -l worm.vcf.gz | paste -sd,)" = CB4856,KR314 ]
  changes worm.vcf.gz chrI:2050000-2650000 CB4856,KR314 1000 >mine
  changes "$CELEGANS/celegans-ce11-minigraph.sv.vcf.gz" chrI:2050000-2650000 CB4856,KR314 1000 >published
  same_changes mine published
  # N2's 19 kb over peel-1 and zeel-1
  grep -P '^2338603\t-16...\t-16...$' mine
}

check_walks() {
  graph
  gapped CB4856.pansn.fa 2500001 >scaffold.fa
  mv scaffold.fa CB4856.pansn.fa
  run_fence 'minigraph -cxasm --vc' 's/CB4856.pansn.fa > CB4856.gaf/DL238.pansn.fa > DL238.gaf/; /gfa-to-tabix/d'
  run_fence 'minigraph -cxasm --vc'
  haplotypes worm.ce11.walks.gz CB4856,DL238
  routes worm.ce11.walks.gz.events.gz CB4856,DL238
  # the gap is marked, and CB4856's walk is in two lines, one on each side of it,
  # as DL238's is at a gap of its own
  zcat worm.ce11.walks.gz | grep -P '\tCB4856#1#chrI\t.*\tnBp:i:100'
  # each walk is as long as its stretch of contig, less the small variants the
  # graph leaves out
  walk_lengths walks.gfa.gz | tee lengths
  awk '{ d = $5 / ($4 - $3); n++; if (d < 0.98 || d > 1.02) bad = 1 } END { exit bad || n != 5 }' lengths
  # and only ce11's steps on zeel-1 to peel-1
  zcat walks.gfa.gz | awk '
    $1 == "S" { size[$2] = length($3) }
    $1 == "W" { n = split(substr($7, 2), step, /[<>]/); at = $5
      for (i = 1; i <= n; i++) {
        if ($2 != "ce11") other[step[i]] = 1
        else if (at < 2356237 && at + size[step[i]] > 2342216) genes[step[i]] = 1
        at += size[step[i]] } }
    END { for (id in genes) { n_genes++; if (id in other) bad = 1 }
      exit bad || !n_genes }'
}

check_rows() {
  npm_tools @jbrowse/cli@next
  pansn ce11 CB4856 CB4852 DL238
  local pair
  for pair in 'ce11 CB4856' 'ce11 CB4852' 'ce11 DL238' 'CB4856 CB4852' 'CB4856 DL238' 'CB4852 DL238'; do
    run_fence '>> celegans_rows.paf' "s/ce11.pansn.fa CB4856.pansn.fa/${pair% *}.pansn.fa ${pair#* }.pansn.fa/"
  done
  run_fence 'jbrowse make-pif celegans_rows.paf'
  [ -s celegans_rows.pif.gz.csi ]
  [ "$(cut -f1,6 celegans_rows.paf | sort -u | wc -l)" = 6 ]
  # CB4852 has the two genes and the other two strains have a gap there
  awk '$6 == "ce11#1#chrI" && $8 < 2345000 && $9 > 2355000 { print $1 }' celegans_rows.paf >over
  [ "$(sort -u over)" = 'CB4852#1#BAAGBL010000019.1' ]
}

check_liftoff() {
  npm_tools @jbrowse/cli@next
  strain ce11
  strain DL238
  # the genes inside the stretch, since Liftoff stops at a missing chromosome
  cat >slice <<'SH'
#!/usr/bin/env bash
cat >whole.gff
awk -F'\t' '{ match($9, /gene_id=[^;]+/); gene = substr($9, RSTART, RLENGTH) }
  NR == FNR { if ($1 != "chrI" || $4 < 2000001 || $5 > 2700000) out[gene] = 1; next }
  /^#/ || !(gene in out)' whole.gff whole.gff
SH
  chmod +x slice
  run_fence 'liftoff -g' 's#gzip -dc#gzip -dc | ./slice#'
  [ -s DL238.liftoff.gff3.gz.csi ]
  genes() {
    awk -F'\t' -v OFS='\t' '$3 == "gene" { match($9, /ID=[^;]+/); print $1, $4, $5, $7, substr($9, RSTART, RLENGTH) }' | sort
  }
  zcat DL238.liftoff.gff3.gz | genes >mine
  # in its own directory, or tabix reads the index just made for the remote file
  mkdir published
  (cd published && tabix "$CELEGANS/liftoff/DL238.liftoff.gff3.gz" CAWUDZ010000001.1:2058001-2756000) |
    genes >published/genes
  # the rest are at the cut ends, or have a near copy outside the stretch
  [ "$(comm -12 mine published/genes | wc -l)" -ge 125 ]
  [ "$(comm -23 mine published/genes | wc -l)" -le 8 ]
  grep -qE 'ID=ugt-31$' mine
  grep -qE 'ID=nekl-1$' mine
  grep -x peel-1 DL238.unmapped.txt
  run_fence 'cut -f1,2 DL238.fa.fai'
  grep -xP 'CAWUDZ010000001.1\t2756000' DL238.chrom.sizes
}

check_reads() {
  at_own_place chrIII NC_003281.10 8800001 8920000 >ce11.fa
  for tech in illumina hifi; do
    curl -fsS "$CELEGANS/plg1_reads/MY2693_$tech.plg1.bam" -o "$tech.bam"
  done
  samtools collate -u -O illumina.bam tmp |
    samtools fastq -1 reads_1.fastq -2 reads_2.fastq -0 /dev/null -s /dev/null -n -
  run_fence 'minimap2 -ax sr'
  mv reads.bam reads.sr.bam
  samtools fastq hifi.bam >reads_1.fastq
  run_fence 'minimap2 -ax sr' 's/-ax sr/-ax map-hifi/; s/ reads_2.fastq//'
  mv reads.bam reads.hifi.bam
  # over N2's Cer1 and on either side of it, the depth is the published one: near
  # zero between two covered flanks
  depth() {
    samtools index "$1"
    local at
    for at in 8851000-8852500 8852700-8861300 8861600-8863000; do
      samtools depth -a -r "chrIII:$at" "$1" | awk '{ s += $3 } END { print s / NR }'
    done | paste -s
  }
  for tech in sr:illumina hifi:hifi; do
    { depth "reads.${tech%:*}.bam"
      depth "${tech#*:}.bam"; } | tee depths
    awk 'function near(a, b) { return a - b < 1 + b / 20 && b - a < 1 + b / 20 }
      NR == 1 { left = $1; over = $2; right = $3 }
      END { exit !(near(left, $1) && near(over, $2) && near(right, $3) &&
        over < 1 && left > 20 && right > 20) }' depths
  done
}
