# shellcheck shell=bash
# The commands of tutorials/synteny_visualization.md, on its five E. coli genomes

DEMO=https://jbrowse.org/demos/ecoli_pangenome
STRAINS='K12 Sakai CFT073 NCTC86 IAI39'

check_pair() {
  for strain in K12 IAI39; do
    curl -fsS "$DEMO/$strain.fa.gz" | zcat >"$strain.fa"
  done
  run_fence '--eqx K12.fa'
  # K-12 is the target, most of it aligns, and IAI39 carries large inversions
  awk '{ bases += $11; if ($5 == "-" && $11 > 100000) inverted++; size = $7 }
    END { print bases / size, inverted + 0; exit !(bases > 0.8 * size && inverted > 0) }' \
    K12_vs_IAI39.paf
  [ "$(awk '{ print $7; exit }' K12_vs_IAI39.paf)" = "$(grep -v '>' K12.fa | tr -d '\n' | wc -c)" ]
  grep -q 'cg:Z:[0-9]*=' K12_vs_IAI39.paf
  run_fence 'bgzip -k K12.fa'
  [ -s K12.fa ] && [ -s K12.fa.gz.fai ] && [ -s K12.fa.gz.gzi ]
}

check_strains() {
  npm_tools @jbrowse/cli@next
  for strain in $STRAINS; do
    curl -fsS "$DEMO/$strain.fa.gz" | zcat >"$strain.fa"
    curl -fsS "$DEMO/$strain.gff.gz" | zcat | shuf --random-source=<(yes) >"$strain.gff"
  done
  run_fence '-X all.fa'
  # strain#haplotype#contig, which JBrowse tells the strains apart by
  cut -f1,6 all_vs_all.paf | tr '\t' '\n' | sort -u >names
  [ "$(grep -cE '^[A-Z][A-Za-z0-9]+#1#[^#]+$' names)" = 5 ]
  [ "$(wc -l <names)" = 5 ]
  # each of the ten pairs once, in one order
  cut -f1,6 all_vs_all.paf | sed 's/#1#[^\t]*//g' | awk '$1 != $2' | sort -u | tee pairs
  [ "$(wc -l <pairs)" = 10 ]
  [ "$(awk '{ print $1 < $2 ? $1 $2 : $2 $1 }' pairs | sort -u | wc -l)" = 10 ]

  # a reader who followed the two-strain steps has K12 loaded already
  bgzip -k K12.fa
  samtools faidx K12.fa.gz
  jbrowse add-assembly K12.fa.gz --name K12 --load copy

  run_fence 'jbrowse add-assembly'
  run_fence 'jbrowse sort-gff'
  node -e '
    const { assemblies, tracks } = JSON.parse(fs.readFileSync("config.json", "utf8"))
    const strains = process.argv.slice(1).join()
    assert.equal(assemblies.map(a => a.name).join(), strains)
    assert.equal(tracks.map(t => t.assemblyNames.join()).join(), strains)
    assert.ok(tracks.every(t => t.adapter.type === "Gff3TabixAdapter"))
  ' $STRAINS
  for strain in $STRAINS; do
    [ "$(tabix "$strain.gff.gz" "$(tabix -l "$strain.gff.gz" | sed -n 1p)" | wc -l)" -gt 5000 ]
  done

  run_fence 'jbrowse make-pif'
  [ -s all_vs_all.pif.gz.tbi ]
  [ "$(tabix -l all_vs_all.pif.gz | wc -l)" -ge 5 ]
  for strain in $STRAINS; do
    grep -q "add-track.*$strain" printed
  done
}
