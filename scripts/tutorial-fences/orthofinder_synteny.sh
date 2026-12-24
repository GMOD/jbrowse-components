# shellcheck shell=bash
# The commands of tutorials/orthofinder_synteny.md: the wheat steps on the
# page's own OrthoFinder table, against what the demo publishes from it, and the
# steps for a reader's genomes on the tops of two Arabidopsis chromosomes

WHEAT=https://jbrowse.org/demos/orthofinder_wheat

check_wheat() {
  run_fence 'wget -c $wheat/$name.bed.gz'
  # chromosome 7's length in the assembly report
  grep -xP '7\t652241541' tauschii.chrom.sizes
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
  # a gene on two sequences keeps its place on the first
  awk -F'\t' -v OFS='\t' '$3 == "CDS" && /protein_id=NP_171609.1/ {
    $1 = "NC_alt"; $4 = 1; $5 = 2000000; print }' speciesA.gff3 >extra
  [ -s extra ]
  cat extra >>speciesA.gff3
  run_fence 'key=protein_id'
  # AT1G01010's coding sequence
  grep -xP 'NC_003070.9\t3759\t5630\tNP_171609.1\t0\t\+' speciesA.bed
  # one row for each protein
  grep -oP '\tCDS\t.*[\t;]protein_id=\K[^;]+' speciesA.gff3 | sort -u >proteins
  cut -f4 speciesA.bed | sort | cmp - proteins
  run_fence '> speciesA.chrom.sizes'
  printf 'NC_003070.9\t3000000\n' | cmp - speciesA.chrom.sizes
}

check_orthofinder() {
  crucifer thaliana thaliana &
  crucifer lyrata lyrata
  wait $!
  # rows human's annotation has and these do not: a coding segment with no
  # protein, and AT1G01020's shorter isoforms on a second sequence as well
  printf 'NC_003070.9\tRefSeq\tCDS\t1000\t2900000\t.\t+\t0\tID=cds-segment\n' >extra
  awk -F'\t' -v OFS='\t' '$3 == "CDS" && /locus_tag=AT1G01020/ && !/NP_001318899.1/ {
    $1 = "NC_alt"; print }' thaliana.gff3 >>extra
  [ "$(wc -l <extra)" -gt 5 ]
  cat extra >>thaliana.gff3
  ncbi GCF_000001735.4_TAIR10.1 protein.faa >thaliana.faa
  ncbi GCF_000004255.2_v.1.0 protein.faa >lyrata.faa
  for name in thaliana lyrata; do
    run_fence '> proteomes/speciesA.fa' "s/speciesA/$name/g"
    # one protein for each coding gene, by the gene's database id
    grep -oP '\tCDS\t.*GeneID:\K\d+' "$name.gff3" | sort -u | wc -l >genes
    grep -c '^>' "proteomes/$name.fa" | cmp - genes
  done
  # AT1G01020's longest of six isoforms, 245 residues
  grep '^>NP_001318899.1' proteomes/thaliana.fa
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
  # the organelle rows of an NCBI GFF3 that gffread and tabix stop at
  printf 'NC_003070.9\tRefSeq\tgene\t%s\t.\t%s\t.\tID=gene-%s\n' \
    $'100\t200' '?' trans $'900\t300' + turned $'2999000\t3000400' + origin \
    >>data/speciesA.gff3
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
