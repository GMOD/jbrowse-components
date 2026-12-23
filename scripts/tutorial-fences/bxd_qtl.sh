# shellcheck shell=bash
# The commands of tutorials/bxd_qtl.md, on the panel's own genotypes and coat
# colors, against the painting its track loads and the row groups in its config

BXD=https://jbrowse.org/demos/bxd

check_painting() {
  npm_tools @jbrowse/cli@next
  run_fence 'python3 bxd_geno_to_painting_bed.py'
  [ -s bxd_painting.bed.gz.tbi ]
  zcat bxd_painting.bed.gz >mine
  curl -fsS "$BXD/bxd_painting.bed.gz" | zcat | cmp - mine
  # the rows the page prints, which it lines up with spaces
  awk '/^#chrom  chromStart  chromEnd   name/ { on = 1 } /^```/ { on = 0 } on' \
    "$REPO/website/docs/tutorials/bxd_qtl.md" >example
  [ "$(wc -l <example)" = 4 ]
  tr '\t' ' ' <mine >spaced
  [ "$(tr -s ' ' <example | grep -cxFf - spaced)" = 4 ]
  # one row to a strain: the F1s, which are H all along, are left out
  [ "$(sed 1d mine | cut -f10 | sort -u | tee strains | wc -l)" = 198 ]
  [ "$(grep -vc '^BXD' strains)" = 0 ]
  # and the genotype at the scan's peak marker is the one in the .geno file
  awk -F'\t' 'NR == FNR { if ($2 == "Locus") split($0, name, "\t"); else if ($2 == "rs3708061") {
        at = $4 * 1e6; for (i = 5; i <= NF; i++) geno[name[i]] = $i }; next }
    $1 == "chr4" && $2 < at && $3 >= at { n++; if (geno[$10] != $11) bad = 1 }
    END { print n; exit bad || n < 190 }' BXD.geno mine
}

check_coat_color() {
  run_fence 'jq -Rn --arg trait 11280'
  run_fence 'facet: "group", rows:' >/dev/null
  # what the page says to paste is what its config has, whose strains are in
  # another order inside each pattern
  local by_name='.rows.groups[].match |= (.[2:-2] | split("|") | sort)'
  jq -S "$by_name" printed >mine
  jq -S '.tracks[] | select(.trackId == "bxd_chromosome_painting_mm10") | .displays[0]
    | { facet, rows } | '"$by_name" "$REPO/test_data/config_bxd.json" | cmp - mine
  # black and grey strains have B6 at Tyrp1 and the brown ones D2, each strain
  # by its own row of the painting
  curl -fsS "$BXD/bxd_painting.bed.gz" | zcat | awk '$1 == "chr4" && $2 < 80840000 && $3 > 80830000 { print $10 "\t" $11 }' >tyrp1
  jq -r '.groups[] | .group + "\t" + .match' coatColor.json |
    while IFS=$'\t' read -r color match; do
      awk -F'\t' -v m="$match" -v c="$color" '$1 ~ m { n[$2]++; all++ } END { print c, n["B"] + 0, n["D"] + 0, all }' tyrp1
    done | tee copies
  awk '{ b = $(NF - 2); d = $(NF - 1); if ($1 == "black" || $1 == "grey") ok = b > 0.9 * $NF; else ok = d > 0.9 * $NF
      if (!ok) bad = 1 } END { exit bad || NR != 4 }' copies
}
