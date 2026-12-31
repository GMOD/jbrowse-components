# shellcheck shell=bash
# The commands of tutorials/primate_orthologs_synteny.md: the primate join on the
# page's eight annotations against the table the demo publishes, and the
# assemblies and gene tracks loaded from the same GFF3s

DEMO=https://jbrowse.org/demos
PRIMATES='human GCF_000001405.40
chimp GCF_028858775.2
bonobo GCF_029289425.2
gorilla GCF_029281585.2
sumatran GCF_028885655.2
bornean GCF_028885625.2
siamang GCF_028878055.3
macaque GCF_049350105.2'

check_primates() {
  local name acc gff
  run_fence '> accessions.txt'
  run_fence '--filename genomes.zip'
  diff genomes.txt <(echo "$PRIMATES")
  rm genomes.zip
  # the gene rows are all the join reads, and 7 GB of the rest are not
  for gff in ncbi_dataset/data/*/genomic.gff; do
    { awk -F'\t' '/^#/ || $3 == "gene" || $3 == "pseudogene"' "$gff" >"$gff.genes"
      mv "$gff.genes" "$gff"; } &
  done
  wait
  run_fence '| gzip > $name.gff.gz'
  run_fence '--anchor human -o primates.blocks'
  # the column order, which genomeColumns repeats
  [ "$(cat printed)" = "$(cut -d' ' -f1 <<<"$PRIMATES" | paste -sd' ')" ]
  curl -fsS "$DEMO/primate_orthologs/primates.blocks.gz" | zcat >published.blocks
  zcat primates.blocks.gz >mine.blocks
  # NCBI has annotated some of the genomes again since the demo's build
  mostly_same mine.blocks published.blocks 95
  # human's alternate loci, which NC_ leaves out, would give IRF7 a second row and,
  # with six more copies of VPS52, leave human out of its row
  for name in TP53 IRF7 VPS52; do
    grep "^$name"$'\t' mine.blocks
    diff <(grep -P "\b$name\b" published.blocks) <(grep -P "\b$name\b" mine.blocks)
  done
  # each genome's TP53 is where its published BED has it
  while read -r name acc; do
    diff <(curl -fsS "$DEMO/primate_orthologs/$name.bed.gz" | zcat | grep -P '\tTP53\t') \
      <(zcat "$name.bed.gz" | grep -P '\tTP53\t')
  done <<<"$PRIMATES"
  npm_tools @jbrowse/cli@next
  run_fence 'jbrowse add-assembly $name.chrom.sizes'
  # the window the page gives for a build of the reader's own
  tabix human.sorted.gff.gz NC_000017.11:7400000-7700000 | grep 'gene=TP53;'
  node -e '
    const { assemblies, tracks } = JSON.parse(fs.readFileSync("config.json", "utf8"))
    const names = process.argv.slice(1)
    assert.deepEqual(assemblies.map(a => a.name), names)
    assert.deepEqual(tracks.map(t => t.trackId), names.map(n => `${n}_genes`))
  ' $(cut -d' ' -f1 <<<"$PRIMATES")
}
