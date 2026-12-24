# shellcheck shell=bash
# The commands of tutorials/dog10k_svs.md, on the two callsets, the chain and the
# sequences they read, against the files the demo's figures draw

DOG=$REPO/test_data/dog10k

# `genotypes <samples.tsv column> <POS> <vcf> <samples.tsv>` prints how many
# animals of each kind in that column have each genotype
genotypes() {
  bcftools query -i "POS=$2" -f '[%SAMPLE\t%GT\n]' "$3" |
    awk -F'\t' -v OFS='\t' -v c="$1" 'NR == FNR { kind[$1] = $c; next } { print kind[$1], $2 }' "$4" - |
    sort | uniq -c | sed -E 's/^ *([0-9]+) /\1\t/'
}

records() { zcat "$1" | grep -v '^##'; }

check_nhej1() {
  sed 1d "$DOG/dog10k_nhej1_samples.tsv" | cut -f1 >sv.samples
  run_fence 'Dog10k_manta_paragraph.vcf.gz.tbi/content'
  [ -s dog10k_nhej1_svs.vcf.gz.csi ]
  cmp <(records dog10k_nhej1_svs.vcf.gz) <(records "$DOG/dog10k_nhej1_svs.vcf.gz")
  # the 7.8 kb deletion: only the Collie clade has it, and four dogs, all
  # Collies, have two copies
  genotypes 2 25574005 dog10k_nhej1_svs.vcf.gz "$DOG/dog10k_nhej1_samples.tsv" | tee clades
  [ "$(grep -P '1$' clades | cut -f2 | sort -u)" = 'Collie clade' ]
  bcftools query -i 'POS=25574005' -f '[%SAMPLE\t%GT\n]' dog10k_nhej1_svs.vcf.gz |
    awk '$2 ~ /1.1/ { n++; if ($1 !~ /^COLL/) bad = 1 } END { exit bad || n != 4 }'
}

check_liftover() {
  # the binary UCSC serves needs a newer glibc than some machines have
  ln -s "$(command -v liftOver)" .
  # OMIA's dump is 200 MB, and the demo's records keep the span it gives on
  # CanFam3.1 in their HGVS name. The chain has no place for the last row
  zcat "$DOG/omia_dog_variants.gff3.gz" | grep 'liftOver from CanFam3.1' |
    perl -F'\t' -lane '
      my ($id) = $F[8] =~ /ID=([^;]+)/;
      my ($s, $e) = $F[8] =~ /hgvs_g=[^;]*?g\.(\d+)(?:_(\d+))?/ or next;
      print join "\t", $F[0], $s - 1, $e // $s, $id;
      print STDERR join "\t", $F[0], $F[3] - 1, $F[4], $id' >canFam3.bed 2>published.bed
  printf 'chr1\t0\t1000\tnowhere\n' >>canFam3.bed
  wc -l canFam3.bed
  run_fence 'canFam3ToCanFam4.over.chain.gz lifted.bed unmapped.bed'
  [ "$(cat printed)" = 1 ]
  [ "$(wc -l <published.bed)" -ge 400 ]
  cmp <(sort lifted.bed) <(sort published.bed)
}

check_fgf4() {
  sed 1d "$DOG/dog10k_fgf4_samples.tsv" | cut -f1 >fgf4.samples
  run_fence 'force-samples: skip names in fgf4.samples'
  [ -s dog10k_fgf4_svs.vcf.gz.csi ]
  cmp <(records dog10k_fgf4_svs.vcf.gz) <(records "$DOG/dog10k_fgf4_svs.vcf.gz")
  # each record spans one of the gene's two introns, a base of slack either way
  tabix https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz chr18:48869400-48873400 |
    awk -F'\t' '$3 == "exon" { print $4, $5 }' | sort -un |
    awk 'NR > 1 { print end + 1, $1 - 1 } { end = $2 }' >introns
  bcftools query -f '%POS %INFO/END\n' dog10k_fgf4_svs.vcf.gz | paste -d' ' introns - | tee spans
  awk 'function near(a, b) { return a - b <= 1 && b - a <= 1 }
    !near($1, $3 + 1) || !near($2, $4) { bad = 1 } END { exit bad || NR != 2 }' spans
  # every short-legged dog and spaniel has both, and no Labrador, German Shepherd
  # or wolf has either
  for pos in 48869782 48870417; do
    genotypes 3 "$pos" dog10k_fgf4_svs.vcf.gz "$DOG/dog10k_fgf4_samples.tsv" | tee breeds
    awk -F'\t' '{ kin = $2 ~ /Dachshund|Basset|Corgi|Spaniel/; n[kin]++
        if (kin != ($3 ~ /1/)) bad = 1 }
      END { exit bad || n[0] != 3 || n[1] < 5 }' breeds
  done
}

check_retrocopies() {
  for cfa in CFA12 CFA18; do
    # the CFA18 copy is the accession after the CFA12 one
    accession=MF040221
    [ "$cfa" = CFA12 ] || accession=MF040222
    run_fence 'samtools faidx FGF4retro' "s/CFA12/$cfa/g; s/MF040221/$accession/"
    [ -s "FGF4retro-$cfa.fa.fai" ]
    [ "$(head -1 "FGF4retro-$cfa.fa")" = ">FGF4retro-$cfa" ]
    cmp <(sed 1d "FGF4retro-$cfa.fa" | tr -d '\n') <(sed 1d "$DOG/FGF4retro-$cfa.fa" | tr -d '\n')
    run_fence '-x splice aligns across the parent' "s/CFA12/$cfa/g"
    # the published row, off the window's start and with an N where it has a D
    awk -v OFS='\t' '{ $6 = "window"; $7 = 11000; $8 -= 48865000; $9 -= 48865000; gsub(/D/, "N", $NF); print }' \
      "$DOG/dog10k_fgf4_retro_${cfa,,}.paf" | cmp - "FGF4retro-$cfa.paf"
  done
}
