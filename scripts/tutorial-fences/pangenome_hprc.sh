# shellcheck shell=bash
# The commands of tutorials/pangenome_hprc.md, whose output is on the page

check_cfhr1() {
  run_fence 'scripts/hprc_gene_rows.py'
  run_fence 'python3 hprc_gene_rows.py CFHR1 HG00323.2'
  node -e '
    const { assemblies } = JSON.parse(fs.readFileSync("CFHR1/config.json", "utf8"))
    assert.equal(assemblies.length, 4)
  '
}
