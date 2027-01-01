# shellcheck shell=bash
# The commands of tutorials/pangenome_prepare_graph.md. Its graphs are 64 GB, so
# minigraph makes small ones here, from the first 600 kb of E. coli strains under
# the sample names the page's commands give

ECOLI=https://jbrowse.org/demos/ecoli_pangenome

# `sequence <strain> <sample#haplotype#contig> <fasta>`
sequence() {
  { echo ">$2"
    samtools faidx "$ECOLI/$1.fa.gz" chr:1-600000 | tail -n +2; } >"$3"
}

# `walks <reference sample>` writes graph.rgfa and, with a W line for each
# haplotype, graph.gfa.gz. With a second argument, HG00235's contig has a gap
# where its walk breaks, and whole.gfa.gz has that contig whole, as an unclipped
# graph does
walks() {
  local stops=()
  sequence K12 "$1#0#chr1" reference.fa
  sequence Sakai 'HG00235#2#c1' HG00235.fa
  sequence IAI39 'HG03050#2#c1' HG03050.fa
  if [ -n "${2:-}" ]; then
    gapped HG00235.fa 300001 >scaffold.fa
    mv scaffold.fa HG00235.fa
    printf 'HG00235#2#c1\t300000\t300100\n' >gap.bed
    stops=(--gaps gap.bed)
    tail -n +2 HG00235.fa | tr -d '\n' | awk -v OFS='\t' '{
      print "S", 1, $0
      print "W", "HG00235", 2, "c1", 0, length($0), ">1" }' | gzip >whole.gfa.gz
  fi
  minigraph -cxggs reference.fa HG00235.fa HG03050.fa >graph.rgfa
  for sample in HG00235 HG03050; do
    minigraph -cxasm --vc graph.rgfa "$sample.fa" >"$sample.gaf"
  done
  gfa-to-tabix from-gaf graph.rgfa HG00235.gaf HG03050.gaf "${stops[@]}" -o graph.gfa.gz
}

# A walk file holds both haplotypes, against the reference the page names
expect_walks() {
  zcat "$1.walks.gz" >walks
  [ -s "$1.walks.gz.idx" ]
  grep -q HG00235 walks
  grep -q HG03050 walks
}

check_downloads() {
  # asks for each file's headers in place of its 130 GB
  mkdir bin
  printf '#!/usr/bin/env bash\ncurl -fsSI "${@: -1}"\n' >bin/wget
  chmod +x bin/wget
  export PATH=$PWD/bin:$PATH
  run_fence 'wget -c $B.gfa.gz'
  [ "$(grep -ci '^content-length: [0-9]\{9,\}' printed)" = 5 ]
}

check_walks_grch38() {
  walks GRCh38 gap
  mv whole.gfa.gz hprc-v2.1-mc-grch38.full.gfa.gz
  mv graph.gfa.gz hprc-v2.1-mc-grch38.gfa.gz
  run_fence '--walks --refs GRCh38'
  expect_walks hprc-v2.1-mc-grch38.GRCh38
  # and HG00235's gap is marked
  grep -P '\tHG00235#2#c1\t.*\tnBp:i:100' walks
}

check_events() {
  walks GRCh38
  gfa-to-tabix graph.gfa.gz --walks --refs GRCh38 -o my_graph
  run_fence 'gfa-to-tabix events my_graph'
  routes my_graph.GRCh38.walks.gz.events.gz HG00235,HG03050
}

check_walks_chm13() {
  walks CHM13 gap
  mv whole.gfa.gz hprc-v2.1-mc-chm13.full.gfa.gz
  mv graph.gfa.gz hprc-v2.1-mc-chm13.gfa.gz
  run_fence '--walks --refs CHM13'
  expect_walks hprc-v2.1-mc-chm13.CHM13
  # and HG00235's gap is marked
  grep -P '\tHG00235#2#c1\t.*\tnBp:i:100' walks
}

check_paf() {
  npm_tools @jbrowse/cli@next
  walks GRCh38
  cat reference.fa HG00235.fa HG03050.fa >all.fa
  samtools faidx all.fa
  for name in HG00235 HG03050; do
    samtools faidx "$name.fa"
    mv "$name.fa.fai" "$name.2.fa.fai"
  done
  run_fence 'gfa_to_pairwise_paf.py --reference'
  # the lengths are the contigs' own
  awk 'NR == FNR { size[$1] = $2; next }
    { n[substr($1, 1, 7)]++; if ($2 != size[$1] || $7 != size[$6]) exit 1 }
    END { exit !(n["HG00235"] && n["HG03050"]) }' all.fa.fai graph.paf
  # and so are the assemblies' chromosome sizes, under the contig names alone
  for name in HG00235 HG03050; do
    cmp <(sort "sizes/$name.2.chrom.sizes") <(cut -f1,2 "$name.2.fa.fai" | sed 's/^.*#//' | sort)
  done
  # and minimap2 places the sequence a record starts on where the record does,
  # give or take the small variants minigraph leaves out of its graph
  awk '$4 - $3 > 5000 { print $1, $3, $5, $6, $5 == "+" ? $8 : $9 }' graph.paf >starts
  [ -s starts ]
  while read -r query at strand target to; do
    samtools faidx all.fa "$query:$((at + 1))-$((at + 3000))" >start.fa
    minimap2 -cx asm20 reference.fa start.fa 2>/dev/null | sort -k10,10nr | sed -n 1p |
      awk -v s="$strand" -v t="$target" -v to="$to" '
        { off = (s == "+" ? $8 - $3 : $9 + $3) - to }
        END { print t, to, s, off; exit !($5 == s && off < 3000 && off > -3000) }'
  done <starts
  run_fence 'jbrowse make-pif graph.paf'
  [ -s graph.pif.gz.csi ]
  [ "$(zcat graph.pif.gz | wc -l)" -ge "$(wc -l <graph.paf)" ]
}

check_assembly_rows() {
  npm_tools @jbrowse/cli@next
  sequence K12 chr1 hg38.fa
  sequence Sakai 'HG00235#2#c1' HG00235.2.fa
  sequence IAI39 'HG03050#2#c1' HG03050.2.fa
  run_fence 'hg38.fa > GRCh38.fa'
  [ "$(grep '^>' GRCh38.fa)" = '>GRCh38#0#chr1' ]
  run_fence 'minimap2 -c --eqx'
  run_fence 'jbrowse make-pif haplotypes.paf'
  [ -s haplotypes.pif.gz.csi ]
  # a row for each haplotype, indexed from both sides, on the names the track maps
  zcat haplotypes.pif.gz | grep -v '^#' | cut -f1,6 | sed 's/^[QT]//' | tr '\t' '\n' | cut -d'#' -f1,2 |
    sort -u | tr '\n' ' ' | grep -qF 'GRCh38#0 HG00235#2 HG03050#2'
  run_fence 'cut -f1,2 HG00235.2.fa.fai'
  [ "$(cat HG00235.2.chrom.sizes)" = "$(printf 'c1\t%s' "$(tail -n +2 HG00235.2.fa | tr -d '\n' | wc -c)")" ]
}

check_build_rgfa() {
  walks GRCh38
  gzip -c graph.rgfa >graph.rgfa.gz
  run_fence 'build graph.rgfa.gz'
  # every file the page's table lists, for an rGFA
  for file in graph.bed bubbles.bed fold10000.graph.bed contig.graph.bed; do
    [ -s "hprc.$file.gz" ] && [ -s "hprc.$file.gz.tbi" ]
  done
  [ "$(zcat hprc.graph.bed.gz | awk '$4 == "N"' | wc -l)" = "$(grep -c '^S' graph.rgfa)" ]
  [ "$(zcat hprc.bubbles.bed.gz | grep -vc '^#')" = "$(gfatools bubble graph.rgfa | wc -l)" ]
  node -e '
    const { tracks } = JSON.parse(fs.readFileSync("hprc.config.json", "utf8"))
    assert.ok(tracks.length > 0 && tracks.every(t => t.assemblyNames.join() === "hg38"))
  '
}

check_query() {
  # the page queries the release graph, whose index the demo hosts
  { tabix https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.anchored.graph.bed.gz \
    'GRCh38#0#chr1:103600000-103800000'; } | bgzip >hprc.graph.bed.gz
  tabix -p bed hprc.graph.bed.gz
  run_fence 'tabix hprc.graph.bed.gz'
}

check_plain_gfa() {
  sequence K12 'K12#1#chr' K12.fa
  sequence Sakai 'Sakai#1#chr' Sakai.fa
  minigraph -cxggs K12.fa Sakai.fa >graph.rgfa
  # a plain GFA has walks and no rGFA tags: the reference's walk is its rank-0
  # segments, and Sakai's is the path minigraph aligns it to
  minigraph -cxasm --vc graph.rgfa Sakai.fa | sort -k11,11nr | sed -n 1p >Sakai.gaf
  {
    printf 'H\tVN:Z:1.1\n'
    grep '^S' graph.rgfa | cut -f1-3
    grep '^L' graph.rgfa | cut -f1-6
    grep 'SR:i:0' graph.rgfa | grep '^S' |
      awk '{ walk = walk ">" $2 } END { print "W\tK12\t1\tchr\t0\t600000\t" walk }'
    awk -v OFS='\t' 'NR == FNR { if ($1 == "S") size[$2] = length($3); next }
      { n = split(substr($6, 2), step, /[<>]/); end = $3
        for (i = 1; i <= n; i++) end += size[step[i]]
        print "W", "Sakai", 1, "chr", $3, end, $6 }' graph.rgfa Sakai.gaf
  } >graph.gfa
  run_fence 'vg deconstruct -a'
  sed 's/^>.*/>chr/' K12.fa >chr.fa
  # every REF allele is K12's own sequence
  bcftools norm -c e -f chr.fa graph.snarls.vcf.gz >normalized.vcf
  bcftools query -f '%CHROM\t%LV\n' graph.snarls.vcf.gz >records
  [ "$(wc -l <records)" -gt 20 ]
  [ "$(cut -f1 records | sort -u)" = chr ]
  run_fence '--snarls graph.snarls.vcf.gz'
  for file in graph.bed bubbles.bed fold50.graph.bed; do
    [ -s "ecoli.$file.gz" ] && [ -s "ecoli.$file.gz.tbi" ]
  done
  [ "$(zcat ecoli.bubbles.bed.gz | grep -vc '^#')" = "$(awk '$2 == 0' records | wc -l)" ]
}

check_paths() {
  sequence K12 'TAIR10#1#Chr1' TAIR10.pansn.fa
  sequence Sakai 'sample#1#Chr1' sample.pansn.fa
  minigraph -cxggs TAIR10.pansn.fa sample.pansn.fa | gzip >graph.rgfa.gz
  run_fence 'minigraph -cxasm --call'
  bubbles=$(gfatools bubble graph.rgfa.gz | wc -l)
  [ "$bubbles" -gt 20 ]
  [ "$(wc -l <TAIR10.call.bed)" = "$bubbles" ]
  [ "$(wc -l <sample.call.bed)" = "$bubbles" ]
  run_fence 'gfa-to-tabix paths'
  ls graph.paths*
  zcat graph.paths*.gz | grep -v '^#' >rows
  # a row per bubble per sample, with the reference's PanSN prefix gone
  [ "$(cut -f1 rows | sort -u)" = Chr1 ]
  [ "$(wc -l <rows)" -gt "$bubbles" ]
}
