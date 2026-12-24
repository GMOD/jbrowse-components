# shellcheck shell=bash
# The commands of tutorials/hg002_haplotypes.md, on the 8p23.1 inversion in the two
# haplotypes, against the chain the page's track loads

HG002=https://jbrowse.org/demos/hg002/t2t

check_haplotypes() {
  # The inversion and a stretch on either side, at their own coordinates. The
  # repeats between them, whose copies take minutes to align, are left as N
  local name at from end=0 last=
  {
    while read -r name at; do
      if [ "$name" != "$last" ]; then
        printf '\n>%s\n' "$name"
        end=0 last=$name
      fi
      from=${at%-*}
      head -c "$((from - 1 - end))" /dev/zero | tr '\0' N
      samtools faidx "$HG002/hg002v1.2.fasta.gz" "$name:$at" | tail -n +2 | tr -d '\n'
      end=${at#*-}
    done <<'STRETCHES'
chr8_MATERNAL 6200001-7190000
chr8_MATERNAL 7825001-11600000
chr8_MATERNAL 12600001-13600000
chr8_PATERNAL 6180001-7180000
chr8_PATERNAL 7860001-11630000
chr8_PATERNAL 12850001-13850000
STRETCHES
    echo
  } | sed 1d >both.fa
  awk '/^>/ { out = /_MATERNAL$/ ? "maternal.fa" : "paternal.fa" } { print >out }' both.fa
  # a file with no newline at its end
  truncate -s -1 maternal.fa
  [ "$(tail -c 1 maternal.fa | tr -d 'ACGTNacgtn')" = '' ] && [ -n "$(tail -c 1 maternal.fa)" ]
  run_fence 'awk 1 maternal.fa paternal.fa'
  [ "$(cut -f1 hap.fa.gz.fai | tr '\n' ' ')" = 'chr8_MATERNAL chr8_PATERNAL ' ] && [ -s hap.fa.gz.gzi ]
  run_fence 'hap.fa.gz > hap.paf'
  # neither haplotype lined up against itself, though repeats within it stay, and
  # the pair stated once
  awk '$1 == $6 && $5 == "+" && $3 < $9 && $8 < $4 && $11 > 100000 { itself++ } $1 != $6 { pair[$1]++ }
    END { for (p in pair) n++; exit itself || n != 1 }' hap.paf
  # each long row lies in one of the chain's blocks, on its strand and near its line
  curl -fsS "$HG002/hg002v1.2_to_other_haplotype.chain.gz" | zcat |
    awk '/^chain/ && $3 == "chr8_MATERNAL" && $7 - $6 > 100000 {
      print $6, $7, $10, $10 == "+" ? $11 : $9 - $12, $10 == "+" ? $12 : $9 - $11 }' >blocks
  awk 'NR == FNR { n++; s[n] = $1; e[n] = $2; strand[n] = $3; from[n] = $4; to[n] = $5; next }
    $1 != $6 && $11 > 100000 {
      for (i = 1; i <= n; i++) if ($3 >= s[i] - 1000 && $4 <= e[i] + 1000) {
        d = $5 == "+" ? ($8 - from[i]) - ($3 - s[i]) : (to[i] - $9) - ($3 - s[i])
        print $3, $4, $5, $8, $9, strand[i], d
        if ($5 == strand[i] && d < 30000 && d > -30000) { bases[$5] += $4 - $3; next } }
      bad = 1; print "in no block:", $0 }
    END { print bases["+"], bases["-"]; exit !(!bad && bases["-"] > 3500000 && bases["+"] > 1500000) }' \
    blocks <(cut -f1-11 hap.paf)
}
