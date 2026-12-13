#!/usr/bin/env bash
#
# Build the TCGA cohort somatic-mutation demo shown in
# website/docs/tutorials/tcga_cohort_mutations.md: every primary tumor in a TCGA
# project as one row of a multi-sample variant track, plus the samples TSV that
# groups those rows by histology and receptor subtype.
#
# The GDC API is queried live with no data release pinned, so a rerun can differ
# when GDC updates its files.
#
# All input is GDC *open-access* data, so no dbGaP token is involved:
#   - "Masked Somatic Mutation" MAFs (WXS, GDC's aliquot-merged ensemble calls
#     with germline and other risky sites masked out), already on GRCh38
#   - each case's "Clinical Supplement" XML, for the ER/PR/HER2 IHC calls
#
# The MAFs are exome only. This cohort therefore says nothing about mutation
# density between genes, and every figure built on it is a gene-scale figure.
#
# Requires: curl, tar, python3, samtools + bgzip + tabix (htslib), and node
#           (the JBrowse CLI is fetched via npx unless `jbrowse` is on PATH)
# Output:   tcga_<project>_mutations.vcf.gz (+ .csi)
#           tcga_<project>_clinical.tsv
# Runtime:  ~10 min for BRCA (979 tumors), dominated by the GDC downloads
#
# Usage: build_tcga_cohort_mutations.sh [PROJECT] [LIMIT]
#   PROJECT  TCGA project id (default TCGA-BRCA)
#   LIMIT    only fetch the first N tumors (default: all; for a quick smoke test)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for tool in curl python3 tar bgzip tabix node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

# Sibling helpers this script runs, fetched next to it when absent, so a bare
# `curl -fO` of this one file behaves the same as a repo checkout.
HELPERS=(maf_to_vcf.py tcga_clinical_tsv.py mutation_recurrence.py hosted_assembly.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

PROJECT=${1:-TCGA-BRCA}
LIMIT=${2:-0}
# A group under 20 tumors gives percentages that are noise, so the full cohort
# skips it; a LIMIT smoke test has no group that large, and keeps them all
MIN_GROUP=20
[ "$LIMIT" -gt 0 ] && MIN_GROUP=1
# Which clinical column the recurrence track splits on. `subtype` is derived
# from the receptor calls and so is breast only; `histology` and `stage` come
# from harmonized GDC fields and work for any project.
GROUP_COLUMN=${3:-subtype}
OUT=$(echo "$PROJECT" | tr '[:upper:]-' '[:lower:]_')_mutations
CLINICAL=$(echo "$PROJECT" | tr '[:upper:]-' '[:lower:]_')_clinical.tsv
RECURRENCE=$(echo "$PROJECT" | tr '[:upper:]-' '[:lower:]_')_mutation_recurrence_by_${GROUP_COLUMN}.bedGraph
# The same tally pooled over the whole cohort, which is what says which genes
# the project mutates at all before any group is asked about.
RECURRENCE_ALL=$(echo "$PROJECT" | tr '[:upper:]-' '[:lower:]_')_mutation_recurrence.bedGraph
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "== querying GDC for $PROJECT somatic mutation files"

# Every open MAF for the project, with no sample-type filter: a file query can
# only filter on what the *case* has, so `cases.samples.sample_type` would keep
# a case's metastasis MAF as readily as its primary tumor one. Which sample a MAF
# is of is in the file itself, so maf_to_vcf.py picks the cohort out of the
# barcodes it reads (and drops the replicate aliquots), and this step just takes
# everything the project has.
curl -s "https://api.gdc.cancer.gov/files" \
  -H 'Content-Type: application/json' \
  -d '{
    "filters": {"op":"and","content":[
      {"op":"in","content":{"field":"cases.project.project_id","value":["'"$PROJECT"'"]}},
      {"op":"in","content":{"field":"data_type","value":["Masked Somatic Mutation"]}},
      {"op":"in","content":{"field":"access","value":["open"]}}
    ]},
    "fields": "file_id",
    "format": "JSON",
    "size": "20000"
  }' > "$WORK/manifest.json"

python3 - "$WORK" "$LIMIT" <<'PY'
import json, sys
work, limit = sys.argv[1], int(sys.argv[2])
# sorted for a deterministic --limit slice across runs
ids = sorted(h['file_id'] for h in json.load(open(f'{work}/manifest.json'))['data']['hits'])
if limit:
    ids = ids[:limit]
with open(f'{work}/files.txt', 'w') as fh:
    fh.write('\n'.join(ids) + '\n')
print(f'   {len(ids)} MAFs')
PY

echo "== downloading MAFs"
mkdir -p "$WORK/maf"
BATCH=200
split -l $BATCH "$WORK/files.txt" "$WORK/batch."
for b in "$WORK"/batch.*; do
  python3 -c 'import json,sys; print(json.dumps({"ids":[l.strip() for l in open(sys.argv[1]) if l.strip()]}))' "$b" > "$b.json"
  curl -s --retry 3 --retry-delay 5 'https://api.gdc.cancer.gov/data' \
    -H 'Content-Type: application/json' \
    -d @"$b.json" \
    | tar xz -C "$WORK/maf" \
    || echo "   warning: batch $(basename "$b") failed, continuing"
  echo -n '.'
done
echo

# One MAF per tumor in, one multi-sample VCF out, keeping primary solid tumors
# (`01`) so the cohort matches the copy-number one. This step also runs on a MAF
# collection assembled some other way, since it needs nothing but the MAFs.
echo "== merging to one multi-sample VCF"
python3 "$SCRIPT_DIR/maf_to_vcf.py" "$WORK/maf" "$OUT.vcf" --sample-types 01

bgzip -f "$OUT.vcf"
tabix -f -C -p vcf "$OUT.vcf.gz"

# The clinical columns are what make the cohort groupable: without them the rows
# are 979 barcodes in alphabetical order.
echo "== fetching clinical annotation"
python3 "$SCRIPT_DIR/tcga_clinical_tsv.py" "$PROJECT" "$CLINICAL"

# The matrix draws a group's mutation rate as how dark its band is, which stops
# working once the groups differ in size: at TP53 the triple-negative band
# carries about as many marks as the HR+/HER2- band nearly four times its
# height. This is the same tally on an axis, one interval per gene, and it is
# derived from the VCF above rather than re-downloaded.
echo "== tallying per-gene recurrence"
python3 "$SCRIPT_DIR/mutation_recurrence.py" "$OUT.vcf.gz" "$RECURRENCE" \
  --groups "$CLINICAL:$GROUP_COLUMN" --min-group "$MIN_GROUP"
bgzip -f "$RECURRENCE"
tabix -f -C -p bed "$RECURRENCE.gz"

python3 "$SCRIPT_DIR/mutation_recurrence.py" "$OUT.vcf.gz" "$RECURRENCE_ALL"
bgzip -f "$RECURRENCE_ALL"
tabix -f -C -p bed "$RECURRENCE_ALL.gz"

echo "== done: $OUT.vcf.gz ($(du -h "$OUT.vcf.gz" | cut -f1))"
echo "         $CLINICAL ($(du -h "$CLINICAL" | cut -f1))"
echo "         $RECURRENCE.gz ($(du -h "$RECURRENCE.gz" | cut -f1))"
echo "         $RECURRENCE_ALL.gz ($(du -h "$RECURRENCE_ALL.gz" | cut -f1))"

# ── JBrowse app ──────────────────────────────────────────────────────────────
# The files above are the cohort; this is what opens them, so "reproduce it end
# to end" ends in a view rather than in two files and an upload command.
# hosted_assembly.py seeds the config with hg38 copied from its hosted UCSC hub
# (so the reference is never downloaded) plus the gene track, and this appends
# the cohort track to what it wrote.
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi
APP=jbrowse2
[ -f "$APP/index.html" ] || jb create "$APP" --branch main
cp "$OUT.vcf.gz" "$OUT.vcf.gz.csi" "$CLINICAL" "$APP"/
cp "$RECURRENCE.gz" "$RECURRENCE.gz.csi" "$APP"/

# genes, so a mutation column has something to be read against
python3 "$SCRIPT_DIR/hosted_assembly.py" "$APP/config.json" hg38 \
  hg38-ncbiRefSeqCurated

python3 - "$APP/config.json" "$OUT" "$CLINICAL" "$PROJECT" "$RECURRENCE.gz" \
  "$GROUP_COLUMN" <<'PY'
import json, sys

path, out, clinical, project, recurrence, group_column = sys.argv[1:7]
cfg = json.load(open(path))

cfg['tracks'].append({
    'type': 'VariantTrack',
    'trackId': f'{out}_track',
    'name': f'{project} somatic mutations',
    'assemblyNames': ['hg38'],
    'category': ['TCGA'],
    'adapter': {
        'type': 'VcfTabixAdapter',
        'uri': f'{out}.vcf.gz',
        'csi': True,
        # what makes the clinical columns available to group and color rows by
        'samplesTsvLocation': {'uri': clinical},
    },
    'displays': [{
        'type': 'LinearVariantDisplay',
        'variantLayout': 'columns',
        'displayId': f'{out}_track-LinearVariantDisplay',
        'height': 1010,
        # each mutation's VEP impact tier out of the CSQ field, so truncating
        # and missense cells are told apart without a per-figure color table
        'encoding': {'color': 'impact'},
    }],
})

# The same tally on an axis: one row per clinical group, pinned to 0-100 so a
# bar means the same rate in every window rather than fitting its own row.
cfg['tracks'].append({
    'type': 'MultiQuantitativeTrack',
    'trackId': f'{out}_recurrence_track',
    'name': f'{project} mutation recurrence by {group_column}',
    'assemblyNames': ['hg38'],
    'category': ['TCGA'],
    'adapter': {
        'type': 'BedGraphTabixAdapter',
        'uri': recurrence,
        'csi': True,
    },
    'displayDefaults': {
        'height': 260,
        'encoding': {'y': {'scale': {'domainMin': 0, 'domainMax': 100}}},
        'rows': {'axis': {'grid': True}},
    },
})

# PIK3CA, the locus the tutorial reads first.
cfg['defaultSession'] = {
    'name': f'{project} somatic mutations',
    'views': [{
        'type': 'LinearGenomeView',
        'assembly': 'hg38',
        'loc': 'chr3:179,148,000-179,240,000',
        'tracks': [
            'hg38-ncbiRefSeqCurated',
            f'{out}_recurrence_track',
            f'{out}_track',
        ],
    }],
}
json.dump(cfg, open(path, 'w'), indent=2)
PY

cat <<EOF

Built $(pwd)/$APP/config.json, opening on PIK3CA with one row per tumor and one
column per mutation. Group and color the rows by any column of $CLINICAL from
the track menu. Serve it, e.g.:

  npx --yes serve $(pwd)/$APP

or open $(pwd)/$APP/config.json in JBrowse Desktop via
File -> Session -> Open config.json or .jbrowse file...

Maintainers: the hosted figures read these files, so a change to what this
builds needs them uploaded. The bucket has no versioning, so an overwrite is not
recoverable. deploy-demo.sh also invalidates each CloudFront path.

  scripts/deploy-demo.sh $(pwd)/$OUT.vcf.gz tcga/$OUT.vcf.gz
  scripts/deploy-demo.sh $(pwd)/$OUT.vcf.gz.csi tcga/$OUT.vcf.gz.csi
  scripts/deploy-demo.sh $(pwd)/$CLINICAL tcga/$CLINICAL
  scripts/deploy-demo.sh $(pwd)/$RECURRENCE.gz tcga/$RECURRENCE.gz
  scripts/deploy-demo.sh $(pwd)/$RECURRENCE.gz.csi tcga/$RECURRENCE.gz.csi
  scripts/deploy-demo.sh $(pwd)/$RECURRENCE_ALL.gz tcga/$RECURRENCE_ALL.gz
  scripts/deploy-demo.sh $(pwd)/$RECURRENCE_ALL.gz.csi tcga/$RECURRENCE_ALL.gz.csi
EOF
