# shellcheck shell=bash
# The commands of tutorials/ecoli_orthologs_synteny.md on the four strains it
# names, against the table and chromosome lengths the demo publishes

DEMO=https://jbrowse.org/demos

check_ecoli() {
  local strain columns
  run_fence '> strain_accessions.txt'
  run_fence '--filename strains.zip'
  run_fence '| bgzip > $name.gff.gz'
  # each strain's chromosome is the one the demo's build picked
  for strain in MG1655 Sakai CFT073 Sflexneri_301; do
    diff "$strain.chrom.sizes" <(curl -fsS "$DEMO/ecoli_orthologs/$strain.chrom.sizes")
    [ -s "$strain.gff.gz.tbi" ]
  done
  # a gene with a symbol is one whose Name is not its locus tag
  run_fence 'gzip -dc Sakai.gff.gz'
  zcat Sakai.gff.gz | awk -F'\t' '$3 == "gene" { name = tag = $9
    sub(/.*;Name=/, "", name); sub(/;.*/, "", name)
    sub(/.*;locus_tag=/, "", tag); sub(/;.*/, "", tag)
    n[name != tag]++ } END { print n[1]; exit !(n[0] > 1000 && n[1] > 2000) }' | cmp - printed
  run_fence '--anchor MG1655 -o ecoli.blocks'
  [ "$(cat printed)" = 'MG1655 Sakai CFT073 Sflexneri_301' ]
  [ -s ecoli.blocks.gz ] && [ -s Sflexneri_301.bed.gz ]
  # the four strains' columns of the demo's 44, for the genes two of them share
  columns=$(curl -fsS "$DEMO/ecoli_orthologs/config.json" | node -e '
    const { tracks } = JSON.parse(fs.readFileSync(0, "utf8"))
    const { adapter } = tracks.find(t => t.trackId === "ecoli_orthologs")
    const names = adapter.genomeColumns.map(c => c.assemblyName)
    const at = "MG1655 Sakai CFT073 Sflexneri_301".split(" ").map(s => names.indexOf(s) + 1)
    assert.ok(at.every((c, i) => c > (at[i - 1] ?? 0)))
    console.log(at.join())')
  curl -fsS "$DEMO/ecoli_orthologs/ecoli.blocks.gz" | zcat | cut -f"$columns" |
    awk -F'\t' '{ n = 0; for (i = 1; i <= NF; i++) n += $i != "." } n > 1' >published.blocks
  # with 40 more strains to go through, --merge-cited joins a few more there
  mostly_same ecoli.blocks published.blocks 90
  # --merge-cited: the gene K-12 calls gnd is gndA in CFT073
  grep -xP 'gnd\tgnd\tgndA\tgnd' ecoli.blocks
  # --pseudogenes keeps wbbL, and --unnamed keeps the locus tags out of the table
  grep -P '\twbbL\t' MG1655.bed
  [ "$(grep -cE '_RS[0-9]+' ecoli.blocks)" = 0 ]
  npm_tools @jbrowse/cli@next
  run_fence 'jbrowse add-assembly $name.chrom.sizes'
  node -e '
    const { assemblies, tracks } = JSON.parse(fs.readFileSync("config.json", "utf8"))
    const names = ["MG1655", "Sakai", "CFT073", "Sflexneri_301"]
    assert.deepEqual(assemblies.map(a => a.name), names)
    assert.deepEqual(tracks.map(t => t.trackId), names.map(n => `${n}_genes`))'
}
