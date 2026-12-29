# shellcheck shell=bash
# The commands of tutorials/agent_synteny.md, on the 2R and X regions the page
# opens. The two whole genomes take minutes and 9 GB of memory to align

check_align() {
  npm_tools @jbrowse/cli@next
  # the windows of the two figures, simulans' and mauritiana's
  {
    at_own_place NC_052521.2 NC_052521.2 1 1800000
    at_own_place NC_052525.2 NC_052525.2 8100000 8950000
  } | gzip >sim.fa.gz
  {
    at_own_place NC_046668.1 NC_046668.1 1600000 3700000
    at_own_place NC_046672.1 NC_046672.1 8330000 9180000
  } | gzip >mau.fa.gz
  run_fence 'minimap2 -t 16 -cx asm20'
  run_fence 'jbrowse make-pif sim_vs_mau.paf'
  # simulans is the query, whose alignments the index finds under its own names
  tabix sim_vs_mau.pif.gz 'qNC_052525.2:8400000-8700000' >x
  [ "$(cut -f6 x | sort -u)" = NC_046672.1 ]
  [ "$(cut -f5 x | sort -u)" = - ]

  # the whole-genome alignment, back out of the PIF the figures draw
  mv sim_vs_mau.paf windows.paf
  curl -fsSL https://jbrowse.org/demos/fly_agent_synteny/sim_vs_mau.pif.gz |
    gzip -dc | sed -n 's/^q//p' >sim_vs_mau.paf
  run_fence 'split("NC_052520.2 2L'
  # the same sums, and the table's groups of reversed blocks, counted apart
  node -e '
    const rows = fs.readFileSync("sim_vs_mau.paf", "utf8").trim().split("\n").map(l => l.split("\t"))
    const arms = {
      "2L": ["NC_052520.2", "NC_046667.1"], "2R": ["NC_052521.2", "NC_046668.1"],
      "3L": ["NC_052522.2", "NC_046669.1"], "3R": ["NC_052523.2", "NC_046670.1"],
      4: ["NC_052524.2", "NC_046671.1"], X: ["NC_052525.2", "NC_046672.1"],
    }
    const groups = []
    for (const [arm, [q, t]] of Object.entries(arms)) {
      const kept = rows.filter(r => r[0] === q && r[5] === t && +r[11] >= 30)
      const sum = rs => rs.reduce((s, r) => s + (r[3] - r[2]), 0)
      const all = sum(kept), back = sum(kept.filter(r => r[4] === "-"))
      console.log(arm, (all / 1e6).toFixed(2), "Mb aligned,", `${((100 * back) / all).toFixed(2)}%`, "reverse")
      let g
      for (const r of kept.filter(r => r[4] === "-" && r[3] - r[2] >= 5000).sort((a, b) => a[2] - b[2])) {
        const [qs, qe, ts, te] = [r[2], r[3], r[7], r[8]].map(Number)
        if (!g || qs - g[2] > 500000) groups.push((g = [arm, qs, qe, ts, te, 0]))
        g[2] = Math.max(g[2], qe); g[3] = Math.min(g[3], ts); g[4] = Math.max(g[4], te); g[5] += qe - qs
      }
    }
    fs.writeFileSync("groups", groups.map(([arm, ...n]) =>
      [arm, ...n.slice(0, 4).map(x => (x / 1e6).toFixed(2)), Math.round(n[4] / 1e3)].join(" ") + "\n").join(""))' | sort >sums
  diff -b sums printed
  diff groups - <<'EOF'
2L 23.76 23.86 23.61 23.73 50
2R 0.06 2.26 0.63 3.65 829
X 8.30 8.75 8.53 8.98 448
X 21.44 22.03 21.46 22.87 477
EOF
  # about 450 kb of X lies reversed, the page says, between forward blocks
  awk -F'\t' '$1 == "NC_052525.2" && $6 == "NC_046672.1" && $12 >= 30 && $4 - $3 >= 5000 {
      if ($5 == "+") { if ($4 < 8420000) left = 1; if ($3 > 8740000) right = 1; next }
      if (!from || $3 < from) from = $3; if ($4 > to) to = $4 }
    END { print from, to, left, right; exit !(left && right && to - from > 420000 && to - from < 480000) }' windows.paf
}
