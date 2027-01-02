#!/usr/bin/env bash
#
# Build the BXD systems-genetics demo from
# website/docs/tutorials/bxd_qtl.md: the 198-strain chromosome painting plus the
# GeneNetwork QTL scan for coat color, whose chr4 peak interval holds Tyrp1 and
# chr9 peak Myo5a, with the painting's rows banded by each strain's coat color,
# then wire up a runnable JBrowse.
#
# It downloads the BXD consensus genotypes, the coat-color scores and the scan
# from their copies on jbrowse.org (GeneNetwork's API needs a token), builds the
# painting BED with one Python helper, downloads JBrowse, and writes a config.json
# with mm10 and its RefSeq genes (from jbrowse.org), the Manhattan track, the
# painting, and a default session on chr4.
#
# Requires: curl, jq (the coat-color row groups), python3 (the painting's
#           run-length encoding), bgzip/tabix (htslib), sort, and node (JBrowse CLI,
#           fetched via npx unless `jbrowse` is on PATH).
# Usage:    bash scripts/bxd_build_demo.sh [outdir]
#
set -euo pipefail

for tool in curl jq python3 bgzip tabix sort node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"   # so the .py helpers resolve after cd

# Sibling helpers this script runs, fetched next to it when absent, so a bare
# `curl -fO` of this one file behaves the same as a repo checkout.
HELPERS=(bxd_geno_to_painting_bed.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || curl -fsSL -o "$SCRIPT_DIR/$h" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"
done

OUTDIR="${1:-bxd_demo}"
mkdir -p "$OUTDIR"
cd "$OUTDIR"
APP=jbrowse2   # relative to $OUTDIR, so the [ -f ] guard resolves after the cd

# ── Source data (GeneNetwork consensus genotypes), skip if present ───────────
# GeneNetwork maps the phenotype itself, and the scan below is fetched already
# computed rather than recomputed here.
[ -f BXD.geno ] || curl -fsSL -o BXD.geno https://jbrowse.org/demos/bxd/BXD.geno

# ── Set up JBrowse (uses an installed `jbrowse`, else the CLI via npx) ────────
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi
[ -f "$APP/index.html" ] || jb create "$APP" --branch main

# ── Chromosome-painting BED (one row per strain) ─────────────────────────────
python3 "$SCRIPT_DIR/bxd_geno_to_painting_bed.py" BXD.geno bxd_painting.bed
jb sort-bed bxd_painting.bed | bgzip > "$APP"/bxd_painting.bed.gz
tabix -f -p bed "$APP"/bxd_painting.bed.gz

# ── Coat-color QTL scan ──────────────────────────────────────────────────────
# GeneNetwork's GEMMA result for trait 11280, a linear mixed model that accounts
# for the relatedness among BXD strains, saved from its mapping API while that was
# open. A Mendelian-scale peak on chr4 (LOD 48); most BXD traits are polygenic
# and scan flat by comparison.
curl -fsSL -o "$APP/bxd_gwas_coatcolor.tsv.gz" https://jbrowse.org/demos/bxd/bxd_gwas_coatcolor.tsv.gz
curl -fsSL -o "$APP/bxd_gwas_coatcolor.tsv.gz.tbi" https://jbrowse.org/demos/bxd/bxd_gwas_coatcolor.tsv.gz.tbi

# ── Coat-color scores per strain, as rows.groups and a rows.color by group ───
# One rows.groups entry per score, and a rows.color pairing each with its color.
# GeneNetwork's 11280 scale: black 4, grey 3, brown 2, DBA/2's dilute brown 1.
# A strain with no score, or one between two steps, matches no entry and falls in
# the unnamed band at the bottom, whose bar is light purple.
[ -f bxd_pheno.csv ] || curl -fsSL -o bxd_pheno.csv https://jbrowse.org/demos/bxd/bxd_pheno.csv
jq -Rn --arg trait 11280 '
  { "4": ["black", "rgb(30,30,30)"], "3": ["grey", "rgb(150,150,160)"],
    "2": ["brown", "rgb(130,80,40)"], "1": ["dilute brown", "rgb(210,175,130)"] } as $class
  | [ inputs | select(startswith("#") | not) | split(",") ]
  | (.[0] | index($trait)) as $col
  | [ .[1:][] | { strain: .[0], score: .[$col] } | select($class[.score]) ]
  | group_by(.score) | reverse
  | map($class[.[0].score] + [map(.strain) | join("|")])
  | { groups: map({ match: ("^(" + .[2] + ")$"), group: .[0] }),
      color: { field: "group", scale: { domain: (map(.[0]) + [""]),
                                range: (map(.[1]) + ["rgb(190,150,220)"]) } } }' \
  bxd_pheno.csv > coatColor.json

# ── config.json: mm10 from jbrowse.org, the scan + the painting local ─────────
cat > "$APP"/config.json <<'JSON'
{
  "assemblies": [
    {
      "name": "mm10",
      "aliases": ["GRCm38"],
      "sequence": {
        "type": "ReferenceSequenceTrack",
        "trackId": "mm10-ReferenceSequenceTrack",
        "adapter": {
          "type": "BgzipFastaAdapter",
          "uri": "https://jbrowse.org/genomes/mm10/fasta/mm10.fa.gz"
        }
      },
      "refNameAliases": {
        "adapter": {
          "type": "RefNameAliasAdapter",
          "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/mm10/bigZips/latest/mm10.chromAlias.txt"
        }
      },
      "cytobands": {
        "adapter": {
          "type": "CytobandAdapter",
          "uri": "https://jbrowse.org/ucsc/mm10/cytoBandIdeo.bed.gz"
        }
      }
    }
  ],
  "tracks": [
    {
      "type": "FeatureTrack",
      "trackId": "mm10_ncbi_refseq",
      "name": "NCBI RefSeq genes (mm10)",
      "assemblyNames": ["mm10"],
      "category": ["Genes"],
      "adapter": {
        "type": "GtfTabixAdapter",
        "gtfGzLocation": { "uri": "https://jbrowse.org/demos/bxd/mm10.ncbiRefSeq.sorted.gtf.gz" },
        "index": { "location": { "uri": "https://jbrowse.org/demos/bxd/mm10.ncbiRefSeq.sorted.gtf.gz.tbi" } }
      }
    },
    {
      "type": "GWASTrack",
      "trackId": "bxd_gwas_coatcolor_mm10",
      "name": "BXD QTL: coat color (GEMMA)",
      "assemblyNames": ["mm10"],
      "category": ["GeneNetwork / BXD"],
      "adapter": {
        "type": "GWASAdapter",
        "uri": "bxd_gwas_coatcolor.tsv.gz",
        "scoreColumn": "lod"
      },
      "displays": [
        {
          "type": "LinearManhattanDisplay",
          "displayId": "bxd_gwas_coatcolor_mm10-LinearManhattanDisplay",
          "encoding": { "y": { "axis": { "title": "LOD" } } }
        }
      ]
    },
    {
      "type": "FeatureTrack",
      "trackId": "bxd_chromosome_painting_mm10",
      "name": "BXD chromosome painting (GeneNetwork, 198 strains)",
      "assemblyNames": ["mm10"],
      "category": ["GeneNetwork / BXD"],
      "adapter": {
        "type": "BedTabixAdapter",
        "bedGzLocation": { "uri": "bxd_painting.bed.gz" },
        "index": { "location": { "uri": "bxd_painting.bed.gz.tbi" } }
      },
      "displays": [
        {
          "type": "LinearMultiRowFeatureDisplay",
          "displayId": "bxd_chromosome_painting_mm10-LinearMultiRowFeatureDisplay",
          "rows": "sample",
          "encoding": {
            "color": {
              "scale": {
                "type": "identity",
                "domain": ["rgb(65,105,225)", "rgb(220,60,50)", "rgb(150,150,150)"],
                "names": ["B (C57BL/6J)", "D (DBA/2J)", "H (heterozygous)"]
              },
              "legend": { "title": "Genotype" }
            }
          }
        }
      ]
    }
  ],
  "defaultSession": {
    "name": "BXD systems genetics (GeneNetwork)",
    "views": [
      {
        "id": "bxd_lgv",
        "type": "LinearGenomeView",
        "assembly": "mm10",
        "loc": "chr4",
        "tracks": ["bxd_gwas_coatcolor_mm10", "bxd_chromosome_painting_mm10"]
      }
    ]
  }
}
JSON

# band the painting's rows by coat color
jq --slurpfile coat coatColor.json \
  '(.tracks[] | select(.trackId == "bxd_chromosome_painting_mm10") | .displays[0])
     |= . + { facet: "group",
              rows: { field: .rows, color: $coat[0].color, groups: $coat[0].groups } }' \
  "$APP"/config.json > config.tmp.json && mv config.tmp.json "$APP"/config.json

echo
echo "Built $APP/config.json with mm10, its genes, the 198-strain chromosome painting"
echo "banded by coat color, and GeneNetwork's GEMMA scan for coat color. It opens"
echo "on chr4, where the black and grey bands are B under the Tyrp1 peak and the"
echo "brown bands D; chr9 splits them the other way at Myo5a. Serve it:"
echo "  npx --yes serve $(pwd)/$APP"
