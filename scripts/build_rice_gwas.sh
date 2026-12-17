#!/usr/bin/env bash
#
# Rice grain width from the association scan down to qSW5, on the T2T
# Nipponbare reference AGIS-1.0 (GCF_034140825.1) that the rice pangenome page
# and scripts/build_rice_pangenome.sh use:
#
#   - the seed-width scan of Zhao et al. 2011 (Nat Commun 2:467, doi
#     10.1038/ncomms1467), 413 accessions of the Rice Diversity Panel 1 on the
#     44K array, EMMA mixed model: the whole panel and each subpopulation, the
#     p-values ricediversity.org publishes. Their Supplementary Fig. S21d/e is
#     this scan; its one genome-wide peak is qSW5.
#   - Gramene's qGW-5 QTL interval (AQGB025, Wan et al. 2005, Theor Appl Genet,
#     the CSSL population GW5 was later cloned from), whose archived page places
#     it on the Gramene 2009 Nipponbare sequence (MSU6)
#   - the panel's 44K genotypes at qSW5, with a sample sheet of each
#     accession's seed width and subpopulation
#   - the 3K Rice Genomes filtered SNP set (v0.7) at qSW5, all 3,024
#     accessions, with a sample sheet of each one's K=9 subpopulation from Wang
#     et al. 2018 (Nature 557:43, Supplementary Data 1). The 3K's open
#     phenotype table has no grain width, so these rows carry no phenotype.
#
# THE ONE THING TO KNOW: everything above is published on IRGSP-1.0 (MSU7,
# the same sequence) or older Nipponbare builds, and AGIS-1.0 is a different
# assembly of Nipponbare, 19,764 bp further along chr5 at qSW5. The script
# aligns IRGSP-1.0 to AGIS-1.0 chromosome by chromosome and lifts every track
# over the chain. The 44K table gives each SNP's MSU6 and MSU7 position, which
# carries the MSU6 QTL interval onto MSU7 before the lift.
#
# Requires: datasets (NCBI datasets CLI), unzip, python3 with openpyxl, gawk
#           (as `awk`), sort, gzip, curl, bgzip and tabix (htslib), bcftools,
#           plink (1.9), minimap2, transanno and CrossMap
#           (scripts/rice_gwas.environment.yml has them all)
# Usage:    bash scripts/build_rice_gwas.sh [outdir]
#           THREADS=8 bash scripts/build_rice_gwas.sh /mnt/sdb/rice_gwas
#
# Every stage is skipped when its output exists, so a re-run resumes.

set -euo pipefail

for tool in datasets unzip python3 awk sort gzip curl bgzip tabix bcftools plink minimap2 transanno CrossMap; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
python3 -c 'import openpyxl' 2>/dev/null || {
  echo "error: python3 needs openpyxl, for Wang et al.'s metadata table" >&2
  exit 1
}

OUT="${1:-rice_gwas}"
mkdir -p "$OUT"
cd "$OUT"
mkdir -p ref src logs

export LC_ALL=C
THREADS="${THREADS:-8}"

# qSW5 is chr5:5,365,000 or so on IRGSP-1.0; the slices run 250 kb each way,
# past the edges of the scan's peak, so its flanks fall inside the view
SLICE_CHR=5
SLICE_FROM=5100000
SLICE_TO=5650000

RD=https://www.ricediversity.org/data/sets/44kgwas
K3=https://s3.amazonaws.com/3kricegenome/snpseek-dl/3krg-base-filt-v0.7
WANG_SD1="https://static-content.springer.com/esm/art%3A10.1038%2Fs41586-018-0063-9/MediaObjects/41586_2018_63_MOESM3_ESM.xlsx"

fetch() {
  [ -s "$2" ] || { curl -fsSL -o "$2.part" "$1" && mv "$2.part" "$2"; }
}

echo "== IRGSP-1.0 and AGIS-1.0, their twelve chromosomes named chr1 to chr12"
for pair in GCF_001433935.1:IRGSP GCF_034140825.1:AGIS; do
  acc=${pair%%:*}
  name=${pair##*:}
  [ -s "ref/$name.fa" ] && continue
  rm -rf "ref/$acc" "ref/$acc.zip"
  datasets download genome accession "$acc" --include genome,seq-report \
    --filename "ref/$acc.zip" --no-progressbar
  unzip -o -q "ref/$acc.zip" -d "ref/$acc"
  data="ref/$acc/ncbi_dataset/data/$acc"
  python3 -I - "$data/sequence_report.jsonl" >"ref/$name.chrommap.tsv" <<'PY'
import json, re, sys
for line in open(sys.argv[1]):
    r = json.loads(line)
    if r.get("role") != "assembled-molecule":
        continue
    m = re.fullmatch(r"(?i:chr)?0*([1-9][0-9]?)", r.get("chrName", ""))
    if not m or not 1 <= int(m.group(1)) <= 12:
        continue
    for key in ("genbankAccession", "refseqAccession"):
        if r.get(key):
            print(f"{r[key]}\tchr{m.group(1)}")
PY
  awk 'NR == FNR { chrom[$1] = $2; next }
    /^>/ { id = substr($1, 2); keep = (id in chrom); if (keep) print ">" chrom[id]; next }
    keep { print }' "ref/$name.chrommap.tsv" "$data"/*.fna >"ref/$name.fa.tmp"
  mv "ref/$name.fa.tmp" "ref/$name.fa"
  rm -rf "ref/$acc" "ref/$acc.zip"
done
echo "== the chain from IRGSP-1.0 to AGIS-1.0"
# one chromosome pair at a time, AGIS-1.0 as the target, which transanno reads
# as the new assembly; primary alignments only, so a repeat's second placement
# cannot claim a block
if [ ! -s irgsp_to_agis.chain ]; then
  for i in $(seq 1 12); do
    awk -v c="chr$i" '/^>/ { keep = (substr($1, 2) == c) } keep' ref/AGIS.fa >"ref/AGIS.chr$i.fa"
    awk -v c="chr$i" '/^>/ { keep = (substr($1, 2) == c) } keep' ref/IRGSP.fa >"ref/IRGSP.chr$i.fa"
    minimap2 -cx asm5 --cs --secondary=no -t "$THREADS" "ref/AGIS.chr$i.fa" "ref/IRGSP.chr$i.fa" 2>>logs/minimap2.log
    rm "ref/AGIS.chr$i.fa" "ref/IRGSP.chr$i.fa"
  done >irgsp_to_agis.paf.tmp
  mv irgsp_to_agis.paf.tmp irgsp_to_agis.paf
  transanno minimap2chain irgsp_to_agis.paf --output irgsp_to_agis.chain.tmp 2>logs/transanno.log
  mv irgsp_to_agis.chain.tmp irgsp_to_agis.chain
fi

echo "== Zhao et al. 2011: the seed-width scan, the panel's phenotypes and genotypes"
for f in RiceDiversity.44K.MSU6.SNP_Information.MSU7.txt RiceDiversity_44K_Phenotypes_34traits_PLINK.txt \
  RiceDiversity.44K.germplasm.csv RiceDiversity.44K.MSU6.Genotypes_PLINK.zip; do
  fetch "$RD/$f" "src/$f"
done
for p in all indica aus temperatejaponica tropicaljaponica; do
  fetch "$RD/RiceDiversity.44K.MSU6.GWAS_pvalues/MixedModel_Pval_$p.txt" "src/MixedModel_Pval_$p.txt"
done

# The scan as a BED-like table on IRGSP-1.0: one line per SNP at its MSU7
# position, -log10(p) of the whole panel and of each subpopulation. The
# subpopulation files list fewer SNPs (those polymorphic within it); a SNP a
# file lacks gets '.'.
if [ ! -s rice_gwas.seedwidth.irgsp.bed ]; then
  python3 -I - src >rice_gwas.seedwidth.irgsp.bed <<'PY'
import math, sys
src = sys.argv[1]
msu7 = {}
with open(f"{src}/RiceDiversity.44K.MSU6.SNP_Information.MSU7.txt") as fh:
    next(fh)
    for line in fh:
        f = line.rstrip("\n").split("\t")
        if f[5] not in ("", "NA"):
            msu7[f[1]] = (f"chr{f[0]}", int(f[5]))
cols = ["all", "indica", "aus", "temperatejaponica", "tropicaljaponica"]
p = {c: {} for c in cols}
# the aus file's header splits each trait name at its spaces, so every file
# is read by the column the whole-panel file's header names
with open(f"{src}/MixedModel_Pval_all.txt") as fh:
    i = fh.readline().rstrip("\n").split("\t").index("Seed width")
for c in cols:
    with open(f"{src}/MixedModel_Pval_{c}.txt") as fh:
        next(fh)
        for line in fh:
            f = line.rstrip("\n").split("\t")
            if f[i] not in ("", "NA"):
                p[c][f[1]] = float(f[i])
nlp = lambda v: "." if v is None else f"{-math.log10(max(v, 1e-300)):.4g}"
names = ["neg_log_pvalue", "indica", "aus", "temperate_japonica", "tropical_japonica"]
print("#chrom\tstart\tend\tname\tscore\tstrand\t" + "\t".join(names))
for snp, (chrom, pos) in msu7.items():
    if snp not in p["all"]:
        continue
    vals = [nlp(p[c].get(snp)) for c in cols]
    print(f"{chrom}\t{pos - 1}\t{pos}\t{snp}\t.\t.\t" + "\t".join(vals))
PY
fi

echo "== Gramene's qGW-5 (AQGB025), MSU6 to MSU7 by the 44K's own positions"
# AQGB025's archived page: Gramene Annotated Nipponbare Sequence 2009 (MSU6)
# chr5:1,861,366-6,700,408. Each end moves by the MSU6-to-MSU7 offset of the
# nearest 44K SNP on chr5.
if [ ! -s rice_gwas.qtl.irgsp.bed ]; then
  awk -F'\t' -v OFS='\t' -v a=1861366 -v b=6700408 '
    NR > 1 && $1 == 5 && $6 != "NA" && $5 != "NA" {
      d = $6 - $5
      if (!na || (a - $5) ^ 2 < da) { da = (a - $5) ^ 2; oa = d; na = 1 }
      if (!nb || (b - $5) ^ 2 < db) { db = (b - $5) ^ 2; ob = d; nb = 1 }
    }
    END { print "chr5", a - 1 + oa, b + ob, "qGW-5 (Gramene AQGB025, Wan et al. 2005)", 0, "." }' \
    src/RiceDiversity.44K.MSU6.SNP_Information.MSU7.txt >rice_gwas.qtl.irgsp.bed
fi

echo "== the 44K panel at qSW5, as a VCF on IRGSP-1.0, and its sample sheet"
if [ ! -s src/rdp1.slice.vcf.gz ]; then
  rm -rf src/rdp1_plink
  unzip -o -q src/RiceDiversity.44K.MSU6.Genotypes_PLINK.zip -d src/rdp1_plink
  ped=$(find src/rdp1_plink -name '*.ped' -not -path '*__MACOSX*' | awk 'NR<=1')
  map=${ped%.ped}.map
  # the map's MSU6 positions replaced by MSU7's, so the slice is on IRGSP-1.0
  awk -F'\t' -v OFS='\t' 'NR == FNR { if (FNR > 1 && $6 != "NA") pos[$2] = $6; next }
    { $4 = ($2 in pos) ? pos[$2] : -1; print }' \
    src/RiceDiversity.44K.MSU6.SNP_Information.MSU7.txt "$map" >src/rdp1.msu7.map
  plink --ped "$ped" --map src/rdp1.msu7.map --allow-extra-chr --chr "$SLICE_CHR" \
    --from-bp "$SLICE_FROM" --to-bp "$SLICE_TO" --recode vcf-iid bgz \
    --out src/rdp1.slice >logs/plink.rdp1.log
fi
if [ ! -s rice_gwas.rdp1_samples.tsv ]; then
  python3 -I - src >rice_gwas.rdp1_samples.tsv <<'PY'
import csv, sys
src = sys.argv[1]
ph = list(csv.reader(open(f"{src}/RiceDiversity_44K_Phenotypes_34traits_PLINK.txt"), delimiter="\t"))
sw = ph[0].index("Seed width")
width = {r[1]: r[sw] for r in ph[1:]}
rows = list(csv.reader(open(f"{src}/RiceDiversity.44K.germplasm.csv", encoding="latin-1")))
head = next(i for i, r in enumerate(rows) if r and r[0] == "GSOR ID")
bins = [(2.6, "2.2-2.6 mm"), (3.0, "2.6-3.0 mm"), (3.4, "3.0-3.4 mm"), (99, "3.4-4.0 mm")]
# the subpopulations spelled as the 3K sheet's groups spell them
subpops = {"IND": "indica", "AUS": "aus", "TEJ": "temperate japonica", "TRJ": "tropical japonica",
           "AROMATIC": "aromatic", "ADMIX": "admixed"}
out = []
for r in rows[head + 1:]:
    if len(r) < 8:
        continue
    w = width.get(r[2], "NA")
    w = None if w in ("", "NA") else float(w)
    cls = "" if w is None else next(label for top, label in bins if w < top)
    out.append((r[2], r[3], r[4], subpops.get(r[7], r[7]), w, cls))
# widest seed first, the unmeasured last: the VCF takes this order too
out.sort(key=lambda o: (o[4] is None, -(o[4] or 0)))
print("name\tlabel\tcountry\tsubpopulation\tseed_width_mm\tseed_width")
for name, label, country, subpop, w, cls in out:
    print(f"{name}\t{label}\t{country}\t{subpop}\t{'' if w is None else f'{w:.2f}'}\t{cls}")
PY
fi

echo "== the 3K filtered SNP set at qSW5, and Wang et al.'s subpopulations"
if [ ! -s src/3k.slice.vcf.gz ]; then
  for f in bed bim fam; do
    fetch "$K3/base_filtered_v0.7.$f.gz" "src/base_filtered_v0.7.$f.gz"
    [ -s "src/base_filtered_v0.7.$f" ] || gzip -dc "src/base_filtered_v0.7.$f.gz" >"src/base_filtered_v0.7.$f"
  done
  plink --bfile src/base_filtered_v0.7 --allow-extra-chr --chr "$SLICE_CHR" \
    --from-bp "$SLICE_FROM" --to-bp "$SLICE_TO" --recode vcf-iid bgz \
    --out src/3k.slice >logs/plink.3k.log
  rm src/base_filtered_v0.7.*
fi
fetch "$WANG_SD1" src/wang2018_SD1.xlsx
if [ ! -s rice_gwas.3k_samples.tsv ]; then
  python3 -I - src/wang2018_SD1.xlsx >rice_gwas.3k_samples.tsv <<'PY'
import sys, openpyxl
ws = openpyxl.load_workbook(sys.argv[1], read_only=True)["Table 1 Metadata"]
rows = ws.iter_rows(values_only=True)
next(rows)
head = list(next(rows))
col = {k: head.index(k) for k in ("3K_DNA_IRIS_UNIQUE_ID", "Genetic_Stock_varname",
                                  "Country_Origin_updated", "K9_group_Admixture")}
# group: Wang et al.'s varietal groups, the K=9 subpopulations folded into
# indica (XI), japonica (GJ), aus (cA), basmati (cB) and admixed
groups = {"XI": "indica", "GJ": "japonica", "cA": "aus", "cB": "basmati"}
print("name\tlabel\tcountry\tsubpopulation\tgroup")
for r in rows:
    if r[col["3K_DNA_IRIS_UNIQUE_ID"]]:
        fields = [str(r[col[k]] or "").replace("\t", " ") for k in col]
        k9 = fields[3]
        group = "admixed" if k9.endswith("adm") or k9 in ("admix", "na") else groups[k9.split("-")[0].split(" ")[0]]
        print("\t".join(fields + [group]))
PY
fi

echo "== lift each track to AGIS-1.0"
# plink writes chromosome 5 as '5'; IRGSP.fa calls it chr5
for chrom in $(seq 1 12); do echo "$chrom chr$chrom"; done >src/chr_rename.txt
for panel in rdp1 3k; do
  out="rice_gwas.$panel.vcf.gz"
  [ -s "$out.csi" ] && continue
  # plink writes each site's major allele as REF; --check-ref s swaps REF and
  # ALT, genotypes with them, where IRGSP-1.0 carries the minor one. Without
  # it CrossMap drops those sites as REF==ALT.
  bcftools annotate --rename-chrs src/chr_rename.txt "src/$panel.slice.vcf.gz" -Ou |
    bcftools norm --check-ref ws -f ref/IRGSP.fa -Ov -o "src/$panel.slice.chr.vcf" 2>"logs/norm.$panel.log"
  CrossMap vcf irgsp_to_agis.chain "src/$panel.slice.chr.vcf" ref/AGIS.fa "src/$panel.agis.vcf" \
    >"logs/crossmap.$panel.log" 2>&1
  # the 44K panel's samples in its sheet's order, widest seed first, so each
  # subpopulation's band of rows runs from wide to narrow
  if [ "$panel" = rdp1 ]; then
    tail -n +2 rice_gwas.rdp1_samples.tsv | cut -f1 >src/rdp1.order.txt
    bcftools sort "src/$panel.agis.vcf" -Ou | bcftools view --force-samples -S src/rdp1.order.txt -Oz -o "$out"
  else
    bcftools sort "src/$panel.agis.vcf" -Oz -o "$out"
  fi
  tabix -f -C -p vcf "$out"
  rm "src/$panel.slice.chr.vcf"
done
if [ ! -s rice_gwas.seedwidth.bed.gz.csi ]; then
  grep -v '^#' rice_gwas.seedwidth.irgsp.bed >src/seedwidth.nohead.bed
  CrossMap bed irgsp_to_agis.chain src/seedwidth.nohead.bed src/seedwidth.agis.bed >logs/crossmap.seedwidth.log 2>&1
  { grep '^#' rice_gwas.seedwidth.irgsp.bed; sort -k1,1 -k2,2n src/seedwidth.agis.bed; } | bgzip >rice_gwas.seedwidth.bed.gz
  tabix -f -C -p bed rice_gwas.seedwidth.bed.gz
fi
# the QTL spans several alignment blocks, which CrossMap refuses to lift as one
# interval, so each end is lifted on its own
if [ ! -s rice_gwas.qtl.bed.gz.csi ]; then
  awk -F'\t' -v OFS='\t' '{ print $1, $2, $2 + 1, "start"; print $1, $3 - 1, $3, "end" }' \
    rice_gwas.qtl.irgsp.bed >src/qtl.ends.bed
  CrossMap bed irgsp_to_agis.chain src/qtl.ends.bed src/qtl.ends.agis.bed >logs/crossmap.qtl.log 2>&1
  awk -F'\t' -v OFS='\t' 'NR == FNR { end[$4] = $3; start[$4] = $2; chrom = $1; next }
    { $1 = chrom; $2 = start["start"]; $3 = end["end"]; print }' \
    src/qtl.ends.agis.bed rice_gwas.qtl.irgsp.bed | bgzip >rice_gwas.qtl.bed.gz
  tabix -f -C -p bed rice_gwas.qtl.bed.gz
fi

echo "== audit: the leads, how far the lift moved them, and the panels' genotypes at the indica lead"
# column 7 is the whole panel's -log10(p), column 8 indica's
for col in 7:whole 8:indica; do
  gzip -dc rice_gwas.seedwidth.bed.gz | awk -F'\t' -v c="${col%%:*}" -v label="${col##*:}" '
    NR == FNR { if (FNR > 1) irgsp[$4] = $3; next }
    $c != "." && $c + 0 > best { best = $c + 0; line = $1 ":" $3 " " $4 " -log10(p) " $c; shift = $3 - irgsp[$4] }
    END { printf "  %s-panel lead: %s, %d bp past its IRGSP-1.0 position\n", label, line, shift }' \
    rice_gwas.seedwidth.irgsp.bed -
done
for track in seedwidth qtl; do
  printf '  %s: %s of %s lines lifted\n' "$track" "$(gzip -dc "rice_gwas.$track.bed.gz" | grep -vc '^#')" \
    "$(grep -vc '^#' "rice_gwas.$track.irgsp.bed")"
done
printf '  of those, %s have no indica p-value, the source file writing NA\n' \
  "$(gzip -dc rice_gwas.seedwidth.bed.gz | awk -F'\t' 'NR > 1 && $8 == "."' | wc -l)"
for panel in rdp1 3k; do
  printf '  %s: %s samples, %s of %s sites lifted\n' "$panel" "$(bcftools query -l "rice_gwas.$panel.vcf.gz" | wc -l)" \
    "$(bcftools view -H "rice_gwas.$panel.vcf.gz" | wc -l)" "$(bcftools view -H "src/$panel.slice.vcf.gz" | wc -l)"
done
lead=$(gzip -dc rice_gwas.seedwidth.bed.gz | awk -F'\t' 'NR > 1 && $8 != "." && $8 + 0 > best { best = $8 + 0; at = $3 } END { print at }')
echo "  the 44K panel's genotypes at the indica lead (chr5:$lead), by subpopulation and seed width:"
bcftools query -r "chr5:$lead" -f '[%SAMPLE\t%GT\n]' rice_gwas.rdp1.vcf.gz |
  awk -F'\t' 'NR == FNR { w[$1] = $6 == "" ? "no phenotype" : $6; s[$1] = $4; next }
    { n[s[$1] "\t" w[$1] "\t" $2]++ }
    END { for (k in n) print "    " k "\t" n[k] }' rice_gwas.rdp1_samples.tsv - | sort
# the 3K rows sort at the 3K site nearest the indica lead, which is the lead's
# own position when the 3K set calls it
site=$(bcftools query -r "chr5:$((lead - 5000))-$((lead + 5000))" -f '%POS\n' rice_gwas.3k.vcf.gz |
  awk -v l="$lead" '{ d = $1 - l; d = d < 0 ? -d : d } NR == 1 || d < best { best = d; at = $1 } END { print at }')
echo "  the 3K rows sort at chr5:$site; its genotypes by group:"
bcftools query -r "chr5:$site" -f '[%SAMPLE\t%GT\n]' rice_gwas.3k.vcf.gz |
  awk -F'\t' 'NR == FNR { g[$1] = $5; next } { n[g[$1] "\t" $2]++ } END { for (k in n) print "    " k "\t" n[k] }' \
    rice_gwas.3k_samples.tsv - | sort

echo
echo "Built in $PWD:"
ls -l rice_gwas.*
sha256sum rice_gwas.* | tee checksums.sha256
