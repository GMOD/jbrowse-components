# shellcheck shell=bash
# The commands of tutorials/protein_domains.md, on the page's stretch of the honey
# bee genome and the seven Pfam families its genes hold, against the domains the
# page's track loads

BEE=https://jbrowse.org/demos/protein_domains

check_domains() {
  local family
  # Su(var)3-9 and its neighbours, at their own coordinates
  at_own_place NC_037653.1 NC_037653.1 4700001 5000000 >genome.fa
  ncbi GCF_003254395.2_Amel_HAv3.1 genomic.gff | awk -F'\t' '
    /^##gff-version/ { print }
    $1 != "NC_037653.1" || $3 == "region" { next }
    $9 !~ /Parent=/ { on = $5 >= 4839300 && $4 <= 4850050 }
    on' >genes.gff3
  run_fence '-g genome.fa genes.gff3'
  grep '>' proteins.fa

  # InterPro serves each family's model, where all of Pfam is 7.3 GB pressed
  for family in PF00385 PF09173 PF00009 PF03144 PF05033 PF00856 PF38389; do
    # it answers 404 now and then for a family it has
    curl -fsS --retry 8 --retry-delay 2 --retry-all-errors "https://www.ebi.ac.uk/interpro/wwwapi//entry/pfam/$family?annotation=hmm" -o "$family.gz"
    zcat "$family.gz"
  done | gzip >Pfam-A.hmm.gz
  run_fence 'gzip -d Pfam-A.hmm.gz'
  run_fence 'hmmpress Pfam-A.hmm'
  run_fence '--domtblout pfam.domtblout'
  run_fence 'domains2genome@>=2.7.0'
  run_fence 'tabix -f -C -p gff'
  [ -s pfam.gff3.gz.csi ]

  # the transcripts, their exons and coding stretches are the published ones
  window() { tabix "$1" NC_037653.1:4839300-4850050; }
  mkdir published
  (cd published && window "$BEE/pfam.gff3.gz") >published/rows
  window pfam.gff3.gz >rows
  diff <(grep -v protein_match published/rows | sort) <(grep -v protein_match rows | sort)
  # and so are the domains, though a Pfam release since moved a family's ends by
  # up to 19 residues
  domains() {
    awk -F'\t' -v OFS='\t' '$3 == "protein_match" && !seen[$9]++ {
      split($9, a, ";"); for (i in a) { split(a[i], kv, "="); v[kv[1]] = kv[2] }
      print v["Parent"], v["Name"], v["proteinStart"], v["proteinEnd"] }' "$1" | sort
  }
  paste <(domains published/rows) <(domains rows) | tee both
  awk -F'\t' 'function near(a, b) { return a - b < 25 && b - a < 25 }
    { n++; if ($1 $2 != $5 $6 || !near($3, $7) || !near($4, $8)) bad = 1 } END { exit bad || n < 15 }' both
  # a domain holds three bases for each of its residues, whatever exons it crosses
  zcat pfam.gff3.gz | awk -F'\t' '$3 == "protein_match" {
      bases[$9] += $5 - $4 + 1; s = e = $9
      sub(/.*proteinStart=/, "", s); sub(/.*proteinEnd=/, "", e); want[$9] = 3 * (int(e) - int(s) + 1) }
    END { for (d in bases) { n++; if (bases[d] != want[d]) { bad = 1; print d, bases[d], want[d] } } exit bad || !n }'
  # the transcripts the page describes: two curated ones, which the page says encode different proteins
  names() { tabix pfam.gff3.gz NC_037653.1:4839300-4850050 | grep "ID=$1:" | grep -oP ';Name=\K[^;]+' | LC_ALL=C sort -u | paste -sd,; }
  [ "$(names rna-NM_001040277.1)" = Chromo,Pre-SET,SET ]
  [ "$(names rna-NM_001171169.1)" = GTP_EFTU,GTP_EFTU_D2,eIF2_C ]
  # and a predicted one that joins them
  [ "$(names rna-XM_006561307.3)" = Chromo,GTP_EFTU,GTP_EFTU_D2,Pre-SET,SET,eIF2_C ]
}
