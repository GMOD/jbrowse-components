# shellcheck shell=bash
# The commands of tutorials/local_ancestry.md, on 11 Mb of chr1 where one of the
# wolfdogs has the block the page prints. They are checked against the demo's
# painting of the whole chromosome

PAINTING=$REPO/test_data/dog10k/dog10k_wolfdog_ancestry.chr1.bed.gz

# `sample_lists` writes the lists a reader chooses, wolves.txt, dogs.txt,
# targets.txt and labels.tsv, as the build script picks the animals. The page
# makes refpanel.txt and all.txt, so the script's are moved aside
sample_lists() {
  cp "$REPO/test_data/dog10k/dog10k_sample_table.tsv" samples.txt
  sed -n '/^# Column 12 is/,/^cp targets.tsv labels.tsv/p' \
    "$REPO/scripts/build_dog10k_wolfdog_ancestry.sh" >lists.sh
  bash -euo pipefail lists.sh
  [ "$(cat all.txt wolves.txt dogs.txt targets.txt | wc -l)" = 1180 ]
  mv refpanel.txt script.refpanel.txt
  mv all.txt script.all.txt
}

# `wolf_fraction <bed>` prints each animal's share painted wolf
wolf_fraction() {
  awk -F'\t' '/^#/ { next }
    { sub(/ hap[12]$/, "", $10); all[$10] += $3 - $2 }
    $4 == "Wolf" { wolf[$10] += $3 - $2 }
    END { for (a in all) print a "\t" wolf[a] / all[a] }' "$1"
}

# `shares_agree <fractions> <table> <tolerance>` compares the table's Wolf column
# with the fractions `wolf_fraction` printed, for all seven animals
shares_agree() {
  awk -v within="$3" 'FILENAME == "labels.tsv" { split($0, f, "\t"); label[f[1]] = f[2]; next }
    NR == FNR { split($0, f, "\t"); of[f[1]] = f[2]; next }
    FNR > 1 { n++; if (!(label[$1] in of)) { print "no " $1; bad = 1; next }
      d = $2 - of[label[$1]]; print $1, $2, of[label[$1]]
      if (d > within || d < -within || $2 + $3 < 0.99 || $2 + $3 > 1.01) bad = 1 }
    END { exit bad || n != 7 }' "$1" labels.tsv "$2"
}

check_painting() {
  npm_tools @jbrowse/cli@next
  sample_lists
  run_fence 'cat wolves.txt dogs.txt targets.txt'
  cmp refpanel.txt script.refpanel.txt
  # the script's all.txt also has the few animals of its marker check
  [ "$(wc -l <all.txt)" = 589 ]
  [ -z "$(LC_ALL=C comm -23 <(LC_ALL=C sort all.txt) <(LC_ALL=C sort script.all.txt))" ]
  run_fence 'PANEL=https://kiddlabshare' 's/-r chr1 /-r chr1:48000000-59000000 /'
  [ "$(bcftools query -l chr1.ref.vcf.gz)" = "$(cat wolves.txt dogs.txt)" ]
  [ "$(bcftools query -l chr1.gt.vcf.gz)" = "$(cat targets.txt)" ]
  run_fence 'tar xzf campbell_sex_average_canFam4.tar.gz'
  run_fence 'skip the header and keep numeric rows'
  # chr1 is 123.6 Mb, and both the positions and the cM only go up
  awk '$1 != "chr1" || NF != 4 || $4 <= bp || $3 < cm { exit 1 } { bp = $4; cm = $3 }' chr1.map
  [ "$(tail -n 1 chr1.map | cut -f4)" = 123192752 ]
  run_fence 'curl -fO https://faculty.washington.edu/browning/flare.jar'
  run_fence 'java -Xmx12g -jar flare.jar'
  # it lists 486 rows' counts
  run_fence 'python3 flare_anc_to_bed.py' >/dev/null
  run_fence 'jbrowse sort-bed ancestry.chr1.bed'
  [ -s ancestry.chr1.bed.gz.csi ]
  zcat ancestry.chr1.bed.gz | cmp <(sort ancestry.chr1.bed) <(sort)

  # the page's example, header and block
  sed -n '/^#chrom.chromStart/,/^```/p' "$REPO/website/docs/tutorials/local_ancestry.md" |
    grep -v '```' >example
  [ "$(wc -l <example)" = 2 ]
  [ "$(zcat ancestry.chr1.bed.gz | grep -cxFf example)" = 2 ]
  # Every animal's wolf blocks over the published ones. FLARE fits its model to
  # what it is given, so 11 Mb does not give quite the whole chromosome's
  wolf() {
    zcat "$1" | awk -F'\t' -v OFS='\t' '$4 == "Wolf" {
      gsub(/ /, "_", $10); if ($2 < 48000000) $2 = 48000000; if ($3 > 59000000) $3 = 59000000
      if ($3 > $2) print $10, $2, $3 }' | sort -k1,1 -k2,2n
  }
  bedtools jaccard -a <(wolf ancestry.chr1.bed.gz) -b <(wolf "$PAINTING") | tee jaccard
  awk 'NR == 2 { ok = $3 > 0.8 } END { exit !ok }' jaccard

  # The summary on the page is of the whole chromosome, so here the animals and
  # their order are compared, and the numbers with the published painting's
  file=$(fence 'gzip -dc wolfdog_chr1.global.anc.gz')
  bash -euo pipefail "$file" | tee summary
  diff <(awk '{ print $1 }' "$file.expected") <(cut -f1 summary)
  diff <(sed -n 1p "$file.expected" | tr -s ' ' '\t') <(sed -n 1p summary)
  zcat "$PAINTING" >published.bed
  wolf_fraction published.bed >published
  shares_agree published "$file.expected" 0.02
  # and this run's numbers with its own painting
  wolf_fraction ancestry.chr1.bed >mine
  shares_agree mine summary 0.05
}
