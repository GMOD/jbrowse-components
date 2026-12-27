#!/usr/bin/env bash
#
# Build the KHV-trio hap-ibd inheritance-block track shown in
# website/docs/tutorials/analyze_trio.md, then wire up a runnable JBrowse.
#
# It downloads the phased 1000 Genomes Kinh-Vietnamese trio (HG02024, chr1),
# annotates each site's Mendelian errors with bcftools +mendelian2, runs hap-ibd
# to find identical-by-descent segments, collapses them into the painted BED9
# track, downloads JBrowse, and writes a config.json with the hg38 assembly plus
# the annotated trio VCF and the hap-ibd tracks.
#
# The input URLs and hap-ibd thresholds are fixed; the hap-ibd jar URL is
# unversioned, so a rerun uses whatever it serves.
#
# Requires: java (8+), python3, curl, unzip, sort, bgzip/tabix (htslib),
#           bcftools (with its plugins, for +mendelian2), and
#           node (for the JBrowse CLI, fetched via npx unless $JBROWSE is set).
# Usage:    bash scripts/build_khv_trio_hapibd.sh [outdir]
#
set -euo pipefail

# Absolute path to this script's dir, captured before we cd elsewhere, so the
# sibling hapibd_to_bed.py resolves no matter where the script is run from.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for tool in curl java unzip python3 sort bgzip tabix bcftools node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

# Sibling helpers this script runs, fetched next to it when absent, so a bare
# `curl -fO` of this one file behaves the same as a repo checkout.
HELPERS=(hapibd_to_bed.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUTDIR="${1:-khv_trio_build}"
mkdir -p "$OUTDIR"
cd "$OUTDIR"

# ── Pinned inputs ───────────────────────────────────────────────────────────
# our copy of UCSC's gbdb/hg38/1000Genomes/trio/HG02024_VN049_KHV file
VCF_URL="https://jbrowse.org/demos/kgp-trio/HG02024_VN049_KHVTrio.chr1.vcf.gz"
HAPIBD_JAR="https://faculty.washington.edu/browning/hap-ibd.jar"
MAPZIP="https://bochet.gcc.biostat.washington.edu/beagle/genetic_maps/plink.GRCh38.map.zip"
# GRCh38 sequence whose refnames are 1..22 (no "chr"), matching the trio VCF.
HG38_FA="https://jbrowse.org/genomes/GRCh38/fasta/GRCh38.fa.gz"
# names chromosome 1 "chr1" too, as the tutorial's locations write it
HG38_ALIASES="https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt"

VCF=HG02024_VN049_KHVTrio.chr1.vcf.gz
MERR_VCF=HG02024_VN049_KHVTrio.chr1.merr.vcf.gz
PEDIGREE="https://jbrowse.org/demos/kgp-trio/20130606_g1k_3202_samples_ped_population.txt"
# 1000 Genomes pedigree line: VN049 HG02024 HG02026 HG02025 (father, mother).
CHILD=HG02024; FATHER=HG02026; MOTHER=HG02025

# ── Fetch data + tools + genetic map ────────────────────────────────────────
[ -f "$VCF" ]        || curl -fsSL "$VCF_URL" -o "$VCF"
[ -f hap-ibd.jar ]   || curl -fsSL "$HAPIBD_JAR" -o hap-ibd.jar
if [ ! -f plink.chr1.GRCh38.map ]; then
  curl -fsSL "$MAPZIP" -o maps.zip
  # the trio VCF calls its chromosome "1", so use the no-chr map variant
  unzip -o maps.zip 'no_chr_in_chrom_field/plink.chr1.GRCh38.map' -d maps >/dev/null
  cp maps/no_chr_in_chrom_field/plink.chr1.GRCh38.map plink.chr1.GRCh38.map
fi

# ── Annotate Mendelian errors ───────────────────────────────────────────────
# -p takes child,father,mother; -m a adds INFO/MERR, the number of trios with a
# Mendelian error at the site; --rules GRCh38 applies the sex chromosome, PAR
# and chrM rules, which matter only for a whole-genome trio.
bcftools +mendelian2 "$VCF" -p "$CHILD,$FATHER,$MOTHER" --rules GRCh38 -m a \
  -Oz -o "$MERR_VCF"
tabix -f -p vcf "$MERR_VCF"

# ── Run hap-ibd ─────────────────────────────────────────────────────────────
java -jar hap-ibd.jar \
  gt="$VCF" \
  map=plink.chr1.GRCh38.map \
  out=trio min-seed=1.0 min-output=1.0

# ── Set up JBrowse (uses an installed `jbrowse`, else the CLI via npx) ───────
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

# ── Collapse IBD segments into the painted BED9 (father blues, mother reds) ──
# `sort-bed` keeps the `#`-header line on top (it names the columns for the
# BedTabixAdapter) and sorts under LC_ALL=C, so the order does not shift with
# the caller's locale.
python3 "$SCRIPT_DIR/hapibd_to_bed.py" trio.ibd.gz "$CHILD" "$FATHER" "$MOTHER" trio.hapibd.bed
jb sort-bed trio.hapibd.bed | bgzip > trio.hapibd.bed.gz
tabix -f -C -p bed trio.hapibd.bed.gz

APP=jbrowse2
[ -f "$APP/index.html" ] || jb create "$APP" --branch main

# hg38 assembly (remote bgzip FASTA, refnames match the trio VCF's "1")
jb add-assembly "$HG38_FA" --name hg38 --refNameAliases "$HG38_ALIASES" \
  --force --out "$APP"

jb add-track "$MERR_VCF" --load copy \
  --name "KHV trio phased variants (chr1)" \
  --trackId khv_trio_vcf --assemblyNames hg38 --force --out "$APP"

# The CLI sets neither a pedigree nor a display's rows, so patch config.json:
# the trio VCF reads the 1000 Genomes pedigree for its relationship labels, and
# the hap-ibd BED gets the multi-row display.
cp trio.hapibd.bed.gz trio.hapibd.bed.gz.csi "$APP"/
python3 - "$APP/config.json" "$PEDIGREE" <<'PY'
import json, sys
path, pedigree = sys.argv[1], sys.argv[2]
cfg = json.load(open(path))
for t in cfg["tracks"]:
    if t.get("trackId") == "khv_trio_vcf":
        t["adapter"]["pedigreeLocation"] = {"uri": pedigree}
track = {
    "type": "FeatureTrack",
    "trackId": "khv_trio_hapibd",
    "name": "KHV trio hap-ibd haplotype blocks (chr1)",
    "assemblyNames": ["hg38"],
    "adapter": {
        "type": "BedTabixAdapter",
        "geneHeuristic": {"enabled": False},
        "uri": "trio.hapibd.bed.gz",
        "csi": True,
    },
    "displays": [{
        "type": "LinearMultiRowFeatureDisplay",
        "displayId": "khv_trio_hapibd-LinearMultiRowFeatureDisplay",
        "rows": {
            "field": "parenthap",
            "sort": ["Father hap1", "Father hap2", "Mother hap1", "Mother hap2"],
        },
        "legend": {"show": False},
    }],
}
cfg["tracks"] = [t for t in cfg["tracks"] if t.get("trackId") != track["trackId"]]
cfg["tracks"].append(track)
json.dump(cfg, open(path, "w"), indent=2)
PY

echo
echo "Built $APP/config.json with the hg38 assembly + annotated trio VCF (with its pedigree) + hap-ibd tracks."
echo "Serve it and open in a browser, e.g.:"
echo "  npx serve $(pwd)/$APP"
echo "or open $(pwd)/$APP/config.json in JBrowse Desktop via File -> Session ->"
echo "Open config.json or .jbrowse file... (the same session, no re-adding tracks)."
