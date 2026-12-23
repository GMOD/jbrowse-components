# shellcheck shell=bash
# The commands of tutorials/pangenome_fly.md, on the files it downloads. The
# last one's output is on the page, so it is compared line by line

check_rows() {
  run_fence 'scripts/hprc_gene_rows.py'
  run_fence 'gunzip > dm6.fa'
  run_fence 'python3 assembly_gene_rows.py'
  node -e '
    const { assemblies, tracks } = JSON.parse(fs.readFileSync("cyp28d1/config.json", "utf8"))
    assert.equal(assemblies.map(a => a.name).join(), "dm6,B4")
    assert.ok(tracks.some(t => t.type === "SyntenyTrack"))
  '
  # the ribbon runs through the region, with 8 kb more on B4's side of it
  awk '$3 < 5197000 && $4 > 5222000 { more = ($9 - $8) - ($4 - $3); n++ }
    END { print n, more; exit !(n == 1 && more > 7000 && more < 9000) }' cyp28d1/ribbons.paf
}
