# shellcheck shell=bash
# The commands of tutorials/orthofinder_synteny.md: the wheat steps on the
# page's own OrthoFinder table, against what the demo publishes from it, and the
# steps for a reader's genomes on the tops of two Arabidopsis chromosomes

WHEAT=https://jbrowse.org/demos/orthofinder_wheat

check_wheat() {
  curl -fsS "$WHEAT/orthofinder/Orthogroups/Orthogroups.tsv" -o Orthogroups.tsv
  for name in tauschii wheat urartu durum emmer; do
    curl -fsS "$WHEAT/$name.bed.gz" | zcat >"$name.bed"
  done
  curl -fsSO "$WHEAT/wheat.chrom.sizes" -O "$WHEAT/durum.chrom.sizes"
  # the published columns run durum, emmer, tauschii, urartu, wheat
  curl -fsS "$WHEAT/tauschii.blocks.gz" | zcat |
    awk -F'\t' -v OFS='\t' '{ print $3, $5, $4, $1, $2 }' | sort >published.blocks
  run_fence 'gzip -kf tauschii.blocks'
  zcat tauschii.blocks.gz | sort | cmp - published.blocks
  run_fence '--homology wheat:durum=x.homology'
  sort tauschii.blocks | cmp - published.blocks

  run_fence '>> x.gff'
  run_fence 'MCScanX_h x -a'
  cksum wheat.bed durum.bed >beds
  run_fence '--drop-overlapped-blocks'
  cksum wheat.bed durum.bed | cmp - beds
  curl -fsS "$WHEAT/wheat.blocks.paf.gz" | zcat |
    awk '$1 ~ /^wheat#/ && $6 ~ /^durum#/' | sort >published.paf
  [ -s published.paf ]
  sort wheat.durum.paf | cmp - published.paf
}

check_bed() {
  crucifer thaliana speciesA
  run_fence 'key=protein_id'
  # AT1G01010's coding sequence
  grep -xP 'NC_003070.9\t3759\t5630\tNP_171609.1\t0\t\+' speciesA.bed
  # one row for each protein
  grep -oP '\tCDS\t.*[\t;]protein_id=\K[^;]+' speciesA.gff3 | sort -u >proteins
  cut -f4 speciesA.bed | sort | cmp - proteins
}

check_orthofinder() {
  crucifer thaliana thaliana &
  crucifer lyrata lyrata
  wait $!
  mkdir proteomes
  for name in thaliana lyrata; do
    # the longest protein of each gene
    gffread "$name.gff3" -g "$name.fa" -S -y - --table @geneid |
      awk '/^>/ { gene = $2; seq = ""; next }
        { seq = seq $0; if (length(seq) > length(best[gene])) best[gene] = seq }
        END { for (g in best) print ">" g "\n" best[g] }' >"proteomes/$name.fa"
  done
  run_fence 'orthofinder -f proteomes'
  # most genes of one species sit alone in a group with one of the other
  awk -F'\t' '{ sub(/\r$/, "") }
    NR == 1 { exit !($2 == "lyrata" && $3 == "thaliana") }' \
    proteomes/OrthoFinder/Results_*/Orthogroups/MCL_Orthogroups.tsv
  awk -F'\t' 'NR > 1 && $2 ~ /[^ \r]/ && $3 ~ /[^ \r]/ && $2 $3 !~ /,/ { n++ }
    END { print n + 0 " one-to-one groups"; exit !(n > 400) }' \
    proteomes/OrthoFinder/Results_*/Orthogroups/MCL_Orthogroups.tsv
}

check_manifest() {
  stop_npx_serve
  mkdir data host
  crucifer thaliana data/speciesA &
  crucifer lyrata host/B
  wait $!
  gzip data/speciesA.{fa,gff3} host/B.{fa,gff3}
  cp "$REPO/scripts/build_orthofinder_synteny.sh" .
  local port=$((30000 + RANDOM % 10000)) server
  python3 -m http.server --directory host "$port" &
  server=$!
  # shellcheck disable=SC2064
  trap "kill $server" EXIT
  # speciesB's sequence report, in place of the human one the page names
  run_fence 'my_genomes.tsv' \
    "s#https://host#http://localhost:$port#g; s/GCF_000001405.40/GCF_000004255.2/"
  [ -s served.html ]
  local app=orthofinder_my_genomes_build/jbrowse2
  node -e '
    const { assemblies, tracks } = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))
    assert.equal(assemblies.map(a => a.name).sort().join(), "speciesA,speciesB")
    assert.ok(tracks.some(t => t.adapter.type === "MCScanBlocksAdapter"))
  ' "$app/config.json"
  [ "$(zcat "$app"/speciesA.blocks.gz | awk '$1 != "." && $2 != "."' | wc -l)" -gt 400 ]
}
