# shellcheck shell=bash
# The commands of tutorials/agent_synteny.md, on the 2R and X regions the page
# opens. The two whole genomes take minutes and 9 GB of memory to align

# `arms <accession> <name:start-end>...` writes those stretches of a GenArk
# genome, with N before each, so its coordinates are the whole arm's
arms() {
  local at name start end
  for at in "${@:2}"; do
    name=${at%:*} start=${at#*:} end=${at#*-}
    start=${start%-*}
    twoBitToFa "https://hgdownload.soe.ucsc.edu/hubs/${1:0:3}/${1:4:3}/${1:7:3}/${1:10:3}/$1/$1.2bit:$name:$((start - 1))-$end" "$name.stretch"
    echo ">$name"
    { head -c "$((start - 1))" /dev/zero | tr '\0' N
      tail -n +2 "$name.stretch" | tr -d '\n'; } | fold -w 60
    echo
  done
}

check_align() {
  npm_tools @jbrowse/cli@next
  # the windows of the two figures
  arms GCF_016746395.2 NC_052521.2:1-1800000 NC_052525.2:8100000-8950000 | gzip >sim.fa.gz
  arms GCF_004382145.1 NC_046668.1:1600000-3700000 NC_046672.1:8330000-9180000 | gzip >mau.fa.gz
  run_fence 'minimap2 -t 8 -cx asm20'
  run_fence 'jbrowse make-pif sim_vs_mau.paf'
  # simulans is the query, whose alignments the index finds under its own names
  tabix sim_vs_mau.pif.gz 'qNC_052525.2:8400000-8700000' >x
  [ "$(cut -f6 x | sort -u)" = NC_046672.1 ]
  [ "$(cut -f5 x | sort -u)" = - ]

  run_fence 'split("NC_052520.2 2L'
  # the same sums, of the two arms alone
  node -e '
    const rows = fs.readFileSync("sim_vs_mau.paf", "utf8").trim().split("\n").map(l => l.split("\t"))
    const arms = { "2R": ["NC_052521.2", "NC_046668.1"], X: ["NC_052525.2", "NC_046672.1"] }
    for (const [arm, [q, t]] of Object.entries(arms)) {
      const kept = rows.filter(r => r[0] === q && r[5] === t && +r[11] >= 30)
      const sum = rs => rs.reduce((s, r) => s + (r[3] - r[2]), 0)
      const all = sum(kept), back = sum(kept.filter(r => r[4] === "-"))
      console.log(arm, (all / 1e6).toFixed(2), "Mb aligned,", `${((100 * back) / all).toFixed(2)}%`, "reverse")
    }' | tee sums
  diff -b sums printed
  # about 450 kb of X lies reversed, the page says, between forward blocks
  awk -F'\t' '$1 == "NC_052525.2" && $6 == "NC_046672.1" && $12 >= 30 && $4 - $3 >= 5000 {
      if ($5 == "+") { if ($4 < 8420000) left = 1; if ($3 > 8740000) right = 1; next }
      if (!from || $3 < from) from = $3; if ($4 > to) to = $4 }
    END { print from, to, left, right; exit !(left && right && to - from > 420000 && to - from < 480000) }' sim_vs_mau.paf
}
