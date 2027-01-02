# shellcheck shell=bash
# The commands of tutorials/syri_synteny.md, on the first 5 Mb of chromosome 4 of
# its six accessions, against the regions the page's sessions load, which are of
# whole genomes

check_syri() {
  local page=$REPO/website/docs/tutorials/syri_synteny.md name accession ref qry pair
  while read -r name accession; do
    # SyRI pairs chromosomes by name
    stretch "$accession" 1 5000000 Chr4 >"$name.fa"
  done <<'ACCESSIONS'
Col-0 NC_003075.7
Ler LR699773.1
Cvi LR699763.1
Eri LR699768.1
Kyo LR699758.1
Sha LR699753.1
ACCESSIONS
  # the pairs the syri2jbrowse command names
  local pairs='Col-0_Ler Ler_Cvi Cvi_Eri Eri_Kyo Kyo_Sha Col-0_Cvi Col-0_Eri Col-0_Kyo Col-0_Sha'
  local -a runs=()
  for pair in $pairs; do
    ref=${pair%_*} qry=${pair#*_}
    mkdir "$pair"
    ln -s "../$ref.fa" "../$qry.fa" "$pair"
    # the loop over the other eight pairs, as one run per pair
    (cd "$pair" && if [ "$pair" = Col-0_Ler ]; then
      run_fence 'syri -c Col-0_Ler.aln.paf'
    else
      run_fence 'syri -c "$pair.aln.paf"' "/^for pair in/,/; do\$/c for pair in $pair; do"
    fi) >"$pair/log" 2>&1 &
    runs+=($!)
  done
  for name in "${runs[@]}"; do wait "$name" || { tail -n 20 ./*/log; return 1; }; done
  for pair in $pairs; do
    mv "$pair/$pair.syri.out" .
  done

  # the page's first genomes.txt lists the pair, its second all six
  genomes() {
    awk -v want="$1" '/^```text title="genomes.txt"/ { on = ++n == want; next } /^```/ { on = 0 } on' "$page"
  }
  # one pair draws both tracks too
  genomes 1 >genomes.txt
  run_fence '-o . --sr Col-0_Ler.syri.out'
  node -e '
    const { assemblies, tracks } = JSON.parse(fs.readFileSync("config.json", "utf8"))
    assert.deepEqual(assemblies.map(a => a.name), ["Col-0", "Ler"])
    assert.deepEqual(tracks.map(t => t.trackId), ["syri", "syri_regions_on_Col-0"])
  '
  genomes 2 >genomes.txt
  run_fence '--pair Col-0 Cvi'
  node -e '
    const [mine, published] = process.argv.slice(1).map(f => JSON.parse(fs.readFileSync(f, "utf8")))
    assert.deepEqual(mine, published)
  ' config.json "$REPO/test_data/syri/config.json"
  grep -xP 'Chr4\t5000000' Col-0.chrom.sizes
  # the inversions of 50 kb or more, chromosome 4's 1.2 Mb one in every accession
  # against Col-0 among them, lie where the whole chromosomes put them
  inversions() {
    awk -F'\t' -v OFS='\t' '$1 ~ /#Chr4$/ && $6 ~ /#Chr4$/ && /syri:Z:INV\t/ && $9 - $8 >= 50000 && $9 < 4900000 && $4 < 4900000 {
      print $6, $1, $5, $8, $9, $3, $4 }' "$1" | sort
  }
  inversions syri.paf | tee mine
  inversions "$REPO/test_data/syri/syri.paf" | cmp - mine
  [ "$(awk '$1 ~ /^Col-0/ && $5 - $4 > 1000000' mine | wc -l)" = 5 ]
  # and so do they in the rows over Col-0
  rows() { awk -F'\t' '$1 == "Chr4" && $4 == "INV" && $3 - $2 >= 50000 && $3 < 4900000' "$1" | sort; }
  rows syri_regions.bed >mine.bed
  [ "$(wc -l <mine.bed)" = 5 ]
  rows "$REPO/test_data/syri/syri_regions.bed" | cmp - mine.bed
}
