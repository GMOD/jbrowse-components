# shellcheck shell=bash
# The commands of tutorials/primate_orthologs_synteny.md: the primate join on the
# page's eight annotations and the E. coli join on four of its strains, each
# against the table the demo publishes, and the hub config against the page's

DEMO=https://jbrowse.org/demos
PRIMATES='human GCF_000001405.40
chimp GCF_028858775.2
bonobo GCF_029289425.2
gorilla GCF_029281585.2
sumatran GCF_028885655.2
bornean GCF_028885625.2
siamang GCF_028878055.3
macaque GCF_049350105.2'

# `mostly_same <mine> <published>` passes when 19 in 20 rows of each table are in
# the other. NCBI has annotated some of the genomes again since the demo's build
mostly_same() {
  local shared
  shared=$(comm -12 <(sort "$1") <(sort "$2") | wc -l)
  wc -l "$1" "$2"
  echo "$shared shared"
  [ $((shared * 20)) -ge $(($(wc -l <"$1") * 19)) ]
  [ $((shared * 20)) -ge $(($(wc -l <"$2") * 19)) ]
}

check_primates() {
  local name acc gff
  cut -d' ' -f2 <<<"$PRIMATES" >accessions.txt
  run_fence 'datasets download genome accession'
  rm genomes.zip
  # the gene rows are all the join reads, and 7 GB of the rest are not
  for gff in ncbi_dataset/data/*/genomic.gff; do
    { awk -F'\t' '/^#/ || $3 == "gene" || $3 == "pseudogene"' "$gff" >"$gff.genes"
      mv "$gff.genes" "$gff"; } &
  done
  wait
  while read -r name acc; do
    [ -s "ncbi_dataset/data/$acc/genomic.gff" ]
    run_fence '| gzip > human.gff.gz' "s/GCF_000001405.40/$acc/; s/human.gff.gz/$name.gff.gz/"
  done <<<"$PRIMATES"
  run_fence '--anchor human -o primates.blocks'
  # the column order, which genomeColumns repeats
  [ "$(cat printed)" = "$(cut -d' ' -f1 <<<"$PRIMATES" | paste -sd' ')" ]
  curl -fsS "$DEMO/primate_orthologs/primates.blocks.gz" | zcat >published.blocks
  zcat primates.blocks.gz >mine.blocks
  mostly_same mine.blocks published.blocks
  # human's alternate loci, which NC_ leaves out, would give IRF7 a second row and
  # VPS52, with a copy on six of them, none
  for name in TP53 IRF7 VPS52; do
    grep "^$name"$'\t' mine.blocks
    diff <(grep -P "\b$name\b" published.blocks) <(grep -P "\b$name\b" mine.blocks)
  done
  # each genome's TP53 is where its published BED has it
  while read -r name acc; do
    diff <(curl -fsS "$DEMO/primate_orthologs/$name.bed.gz" | zcat | grep -P '\tTP53\t') \
      <(zcat "$name.bed.gz" | grep -P '\tTP53\t')
  done <<<"$PRIMATES"
}

check_hub() {
  run_fence 'curl -fO https://jbrowse.org/hubs/genark'
  # the sequence and alias table of the entry the page prints, which adds a name
  node -e '
    const page = fs.readFileSync(process.argv[1], "utf8")
    const json = page.split("```json\n").slice(1).map(s => JSON.parse(s.split("\n```")[0]))
    const printed = json.find(j => j.name === "GCF_028858775.2")
    const [hub] = JSON.parse(fs.readFileSync("config.json", "utf8")).assemblies
    assert.equal(hub.name, printed.name)
    assert.deepEqual(hub.sequence.adapter, printed.sequence.adapter)
    assert.deepEqual(hub.refNameAliases, printed.refNameAliases)
    console.log(hub.refNameAliases.adapter.uri)
  ' "$REPO/website/docs/tutorials/primate_orthologs_synteny.md" >alias_uri
  curl -fsS "$(cat alias_uri)" -o aliases.txt
  # it puts every sequence of the BED under a UCSC name
  curl -fsS "$DEMO/primate_orthologs/chimp.bed.gz" | zcat | cut -f1 | sort -u >contigs
  awk -F'\t' 'NR == FNR { want[$1] = 1; next }
    FNR == 1 { sub(/^# */, ""); for (i = 1; i <= NF; i++) if ($i == "ucsc") u = i; next }
    { for (i = 1; i <= NF; i++) if (i != u && $i in want && $u ~ /^chr/) { delete want[$i]; n++ } }
    END { print n; exit !(u && n > 20 && !length(want)) }' contigs aliases.txt
}

check_ecoli() {
  local strain columns
  for strain in MG1655 Sakai CFT073 Sflexneri_301; do
    curl -fsS "$DEMO/ecoli_orthologs/$strain.gff.gz" -o "$strain.gff.gz"
  done
  # a gene with a symbol is one whose Name is not its locus tag
  run_fence 'gzip -dc strain.gff.gz' 's/strain/Sakai/'
  zcat Sakai.gff.gz | awk -F'\t' '$3 == "gene" { name = tag = $9
    sub(/.*;Name=/, "", name); sub(/;.*/, "", name)
    sub(/.*;locus_tag=/, "", tag); sub(/;.*/, "", tag)
    n[name != tag]++ } END { print n[1]; exit !(n[0] > 1000 && n[1] > 2000) }' | cmp - printed
  run_fence '--anchor MG1655 -o ecoli.blocks'
  [ "$(cat printed)" = 'MG1655 Sakai CFT073 Sflexneri_301' ]
  # the four strains' columns of the demo's 44, for the genes two of them share
  columns=$(curl -fsS "$DEMO/ecoli_orthologs/config.json" | node -e '
    const { tracks } = JSON.parse(fs.readFileSync(0, "utf8"))
    const { adapter } = tracks.find(t => t.trackId === "ecoli_orthologs")
    const names = adapter.genomeColumns.map(c => c.assemblyName)
    const at = "MG1655 Sakai CFT073 Sflexneri_301".split(" ").map(s => names.indexOf(s) + 1)
    assert.ok(at.every((c, i) => c > (at[i - 1] ?? 0)))
    console.log(at.join())')
  curl -fsS "$DEMO/ecoli_orthologs/ecoli.blocks.gz" | zcat | cut -f"$columns" >published.blocks
  # with 40 more strains to go through, --merge-cited joins a few more there
  comm -12 <(sort -u ecoli.blocks) <(sort -u published.blocks) | wc -l | tee shared
  [ $(($(cat shared) * 10)) -ge $(($(sort -u ecoli.blocks | wc -l) * 9)) ]
  # --merge-cited: the gene K-12 calls gnd is gndA in CFT073
  grep -xP 'gnd\tgnd\tgndA\tgnd' ecoli.blocks
  # --pseudogenes keeps wbbL, and --unnamed keeps the locus tags out of the table
  grep -P '\twbbL\t' MG1655.bed
  [ "$(grep -cE '_RS[0-9]+' ecoli.blocks)" = 0 ]
}
