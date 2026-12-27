#!/usr/bin/env bash
#
# Build the TCGA cohort copy-number demo shown in
# website/docs/tutorials/tcga_cohort_cnv.md: every primary tumor in a TCGA
# project as one row of a LinearMultiRowFeatureDisplay.
#
# The GDC API is queried live with no data release pinned, so a rerun can differ
# when GDC updates its files.
#
# All input is GDC *open-access* "Masked Copy Number Segment" data (SNP 6.0
# arrays, already harmonized to GRCh38), so no dbGaP token or controlled-access
# request is needed. The germline CNV masking is GDC's, not ours.
#
# The reshaping is deliberately trivial: concatenate every sample's segments and
# tag each row with its TCGA barcode. Segment_Mean is the caller's log2 ratio and
# is carried through as-is, with no re-normalization: JBrowse plots what the
# caller called.
#
# The cohort recurrence bedGraph is derived from that BED at the end, by
# cnv_recurrence.py: no extra download, and it answers the question the stacked
# figure cannot, which is what fraction of the cohort carries each event.
#
# The same step runs a second time split by a clinical column, which turns the
# one frequency profile into one per group: a bedGraph column pair per group,
# which a MultiQuantitativeTrack draws as one row each.
#
# build_tcga_cohort_cnv_zarr.sh turns the BED this writes into a samples-by-bins
# Zarr store, a second representation of the same segments. It is a separate
# script because it needs none of the above: its inputs are this script's two
# outputs, so it runs against the hosted copies in under a minute rather than
# repeating the GDC download.
#
# Requires: curl, python3, tar, bgzip + tabix (htslib), and node (JBrowse CLI,
#           fetched via npx unless `jbrowse` is on PATH)
# Output:   tcga_<project>_cnv.bed.gz (+ .csi)
#           tcga_<project>_cnv_recurrence.bedGraph.gz (+ .csi)
#           tcga_<project>_cnv_recurrence_by_<groupby>.bedGraph.gz (+ .csi)
#           tcga_<project>_clinical.tsv
# Runtime:  ~15-25 min for BRCA (1106 tumors), dominated by the GDC downloads
#
# Usage: build_tcga_cohort_cnv.sh [PROJECT] [LIMIT] [GROUPBY]
#   PROJECT  TCGA project id (default TCGA-BRCA)
#   LIMIT    only fetch the first N tumors (default: all; for a quick smoke test)
#   GROUPBY  clinical column to split recurrence by (default subtype, which is
#            breast specific, as histology is; stage is AJCC, on other projects
#            that report it)

set -euo pipefail

for tool in curl python3 tar bgzip tabix node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Sibling helpers this script runs, fetched next to it when absent, so a bare
# `curl -fO` of this one file behaves the same as a repo checkout.
HELPERS=(cnv_recurrence.py tcga_clinical_tsv.py hosted_assembly.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h"; mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

PROJECT=${1:-TCGA-BRCA}
LIMIT=${2:-0}
GROUPBY=${3:-subtype}
SLUG=$(echo "$PROJECT" | tr '[:upper:]-' '[:lower:]_')
OUT=${SLUG}_cnv
CLINICAL=${SLUG}_clinical.tsv
# A group's per-bin percentage is only worth plotting once the group is big
# enough for it to mean something; the smoke-test path keeps every group so that
# a 20-tumor run still exercises the grouped output end to end.
MIN_GROUP=20
[ "$LIMIT" -eq 0 ] || MIN_GROUP=1
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

echo "== querying GDC for $PROJECT primary-tumor segment files"

# One manifest query: file_id -> TCGA barcode. Restricted to primary tumors, so
# the matched blood normals (which double the file count and have no somatic CNV)
# are left out.
curl -s 'https://api.gdc.cancer.gov/files' \
  -H 'Content-Type: application/json' \
  -d '{
    "filters": {"op":"and","content":[
      {"op":"in","content":{"field":"cases.project.project_id","value":["'"$PROJECT"'"]}},
      {"op":"in","content":{"field":"data_type","value":["Masked Copy Number Segment"]}},
      {"op":"in","content":{"field":"cases.samples.sample_type","value":["Primary Tumor"]}},
      {"op":"in","content":{"field":"access","value":["open"]}}
    ]},
    "fields": "file_id,cases.samples.submitter_id",
    "format": "JSON",
    "size": "20000"
  }' > "$WORK/manifest.json"

python3 - "$WORK" "$LIMIT" <<'PY'
import json, sys
work, limit = sys.argv[1], int(sys.argv[2])
hits = json.load(open(f'{work}/manifest.json'))['data']['hits']
rows = []
for h in hits:
    bc = h['cases'][0]['samples'][0]['submitter_id']
    rows.append((h['file_id'], bc))

# A few cases carry replicate aliquots for one sample (two array runs of the
# same tumor). `rows` would put both in the same row, painting
# overlapping segments on top of each other, so keep one file per barcode.
# Sorting by file_id first makes the choice deterministic across runs.
rows.sort()
seen = set()
deduped = []
for fid, bc in rows:
    if bc not in seen:
        seen.add(bc)
        deduped.append((fid, bc))
dups = len(rows) - len(deduped)
rows = sorted(deduped, key=lambda r: r[1])   # stable order -> reproducible output
if limit:
    rows = rows[:limit]
with open(f'{work}/files.tsv', 'w') as fh:
    for fid, bc in rows:
        fh.write(f'{fid}\t{bc}\n')
print(f'   {len(rows)} tumors' + (f' ({dups} replicate aliquots dropped)' if dups else ''))
PY

# GDC's /data endpoint takes a POST of many ids and streams back one tar.gz, so
# the whole cohort arrives in a handful of requests rather than one per sample.
# Batches stay modest because the response is built server-side before it streams.
echo "== downloading segments"
mkdir -p "$WORK/seg"
BATCH=150
cut -f1 "$WORK/files.tsv" | split -l $BATCH - "$WORK/batch."
for b in "$WORK"/batch.*; do
  # build the payload in python: joining ids in shell is easy to get wrong
  # (paste -d takes a cyclic *list* of delimiters, not one separator)
  python3 -c 'import json,sys; print(json.dumps({"ids":[l.strip() for l in open(sys.argv[1]) if l.strip()]}))' "$b" > "$b.json"
  # no --strip-components: GDC lays the tar out as <file_id>/<name>.seg.txt and
  # the reshape step below keys on that directory name to recover the barcode
  curl -s --retry 3 --retry-delay 5 'https://api.gdc.cancer.gov/data' \
    -H 'Content-Type: application/json' \
    -d @"$b.json" \
    | tar xz -C "$WORK/seg" \
    || echo "   warning: batch $(basename "$b") failed, continuing"
  echo -n '.'
done
echo

echo "== reshaping to one BED"
python3 - "$WORK" "$OUT" <<'PY'
import csv, os, sys
work, out = sys.argv[1], sys.argv[2]

# file_id -> barcode; GDC unpacks each file into a dir named for its id
bc = dict(l.rstrip('\n').split('\t') for l in open(f'{work}/files.tsv'))

rows = []
missing = 0
for fid, barcode in bc.items():
    d = os.path.join(work, 'seg', fid)
    if not os.path.isdir(d):
        missing += 1
        continue
    seg = next((os.path.join(d, f) for f in os.listdir(d) if f.endswith('.txt')), None)
    if seg is None:
        missing += 1
        continue
    with open(seg) as fh:
        for r in csv.DictReader(fh, delimiter='\t'):
            chrom = r['Chromosome']
            # GDC seg files use bare contig names; the BED needs to match the
            # hg38 assembly's refNames, which are chr-prefixed
            chrom = chrom if chrom.startswith('chr') else f'chr{chrom}'
            # .seg Start is 1-based inclusive; BED start is 0-based half-open
            start = int(r['Start']) - 1
            end = int(r['End'])
            mean = float(r['Segment_Mean'])
            # name shown in the feature detail popup
            rows.append((chrom, start, end, f'{mean:+.2f}', barcode, f'{mean:.4f}'))

rows.sort(key=lambda x: (x[0], x[1]))
with open(f'{out}.bed', 'w') as fh:
    fh.write('#chrom\tstart\tend\tname\tsample\tsegmean\n')
    for r in rows:
        fh.write('\t'.join(str(x) for x in r) + '\n')
print(f'   {len(rows)} segments from {len(bc) - missing} tumors'
      + (f' ({missing} files missing)' if missing else ''))
PY

# already sorted: python sorts (chrom, start) bytewise-then-numeric, which is
# exactly what tabix wants (and what LC_COLLATE=C sort -k1,1 -k2,2n would give)
bgzip -f "$OUT.bed"
tabix -f -C -p bed "$OUT.bed.gz"

# The stacked track shows where events are; at 1000+ rows in a few hundred pixels
# it cannot show how many tumors carry them. This collapses the same file into
# per-bin gain/loss frequencies, which is that missing axis.
echo "== summarizing cohort recurrence"
python3 "$SCRIPT_DIR/cnv_recurrence.py" "$OUT.bed.gz" "${OUT}_recurrence.bedGraph"
bgzip -f "${OUT}_recurrence.bedGraph"
tabix -f -C -p bed "${OUT}_recurrence.bedGraph.gz"

# The same clinical table the mutation cohort groups its matrix rows by, built
# by the same helper with the same arguments, so one hosted copy serves both
# tracks and a tumor means the same thing in each.
echo "== fetching clinical annotation"
python3 "$SCRIPT_DIR/tcga_clinical_tsv.py" "$PROJECT" "$CLINICAL"

# One frequency profile per clinical group, in one file: cnv_recurrence.py gives
# each group its own gain/loss column pair, BedGraphTabixAdapter reads every
# column past `end` as its own signal, and MultiQuantitativeTrack draws one row
# per signal. Same cutoffs and same denominator convention as the pooled file
# above, so a group's row and the cohort row can be read against each other.
echo "== summarizing recurrence by $GROUPBY"
BY="${OUT}_recurrence_by_${GROUPBY}.bedGraph"
python3 "$SCRIPT_DIR/cnv_recurrence.py" "$OUT.bed.gz" "$BY" \
  --groups "$CLINICAL:$GROUPBY" --min-group "$MIN_GROUP"
bgzip -f "$BY"
tabix -f -C -p bed "$BY.gz"

echo "== done: $OUT.bed.gz ($(du -h "$OUT.bed.gz" | cut -f1))"
echo "         ${OUT}_recurrence.bedGraph.gz ($(du -h "${OUT}_recurrence.bedGraph.gz" | cut -f1))"
echo "         $BY.gz ($(du -h "$BY.gz" | cut -f1))"
echo "         $CLINICAL ($(du -h "$CLINICAL" | cut -f1))"

# ── JBrowse app ──────────────────────────────────────────────────────────────
# The three files above are the cohort; this is what opens them, so "reproduce
# it end to end" ends in a view rather than in a directory and an upload
# command. hosted_assembly.py seeds the config with hg38 copied from its hosted
# UCSC hub (so the reference is never downloaded) plus the gene track, and this
# appends the three cohort tracks to what it wrote.
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi
APP=jbrowse2
[ -f "$APP/index.html" ] || jb create "$APP" --branch main
cp "$OUT.bed.gz" "$OUT.bed.gz.csi" \
   "${OUT}_recurrence.bedGraph.gz" "${OUT}_recurrence.bedGraph.gz.csi" \
   "$BY.gz" "$BY.gz.csi" "$CLINICAL" "$APP"/

python3 "$SCRIPT_DIR/hosted_assembly.py" "$APP/config.json" hg38 \
  hg38-ncbiRefSeqCurated

python3 - "$APP/config.json" "$OUT" "$BY" "$CLINICAL" "$PROJECT" "$GROUPBY" <<'PY'
import json, sys

path, out, by, clinical, project, groupby = sys.argv[1:7]
cfg = json.load(open(path))

# One row per tumor, colored by segment mean through the threshold scale the
# tutorial documents: the BED carries no itemRgb, so the cuts and their key
# names live here.
SEGMEAN_COLOR = {
    'field': 'segmean',
    'scale': {
        'type': 'threshold',
        'domain': ['-1', '-0.3', '0.3', '1'],
        'range': ['#2166ac', '#92c5de', '#f7f7f7', '#f4a582', '#b2182b'],
        'names': [
            'Deep loss (log2 < -1)',
            'Loss',
            'Balanced',
            'Gain',
            'Amplification (log2 > 1)',
        ],
    },
    'legend': {'title': 'Copy number (log2)'},
}
cfg['tracks'] += [
    {
        'type': 'FeatureTrack',
        'trackId': out,
        'name': f'{project} copy number',
        'assemblyNames': ['hg38'],
        'category': ['TCGA'],
        'adapter': {
            'type': 'BedTabixAdapter',
            'uri': f'{out}.bed.gz',
            'csi': True,
            'geneHeuristic': {'enabled': False},
        },
        'displays': [{
            'type': 'LinearMultiRowFeatureDisplay',
            'displayId': f'{out}-LinearMultiRowFeatureDisplay',
            'height': 700,
            'rows': 'sample',
            'encoding': {'color': SEGMEAN_COLOR},
        }],
    },
    {
        'type': 'QuantitativeTrack',
        'trackId': f'{out}_recurrence',
        'name': f'{project} recurrence (% of tumors)',
        'assemblyNames': ['hg38'],
        'category': ['TCGA'],
        'adapter': {
            'type': 'BedGraphTabixAdapter',
            'uri': f'{out}_recurrence.bedGraph.gz',
            'csi': True,
        },
        'displayDefaults': {
            'height': 120,
            'encoding': {
                'y': {'scale': {'domainMin': -100, 'domainMax': 100}},
                'color': {
                    'scale': {'type': 'threshold', 'range': ['#2166ac', '#b2182b']},
                },
            },
        },
    },
    {
        'type': 'MultiQuantitativeTrack',
        'trackId': f'{out}_recurrence_by_{groupby}',
        'name': f'{project} recurrence by {groupby}',
        'assemblyNames': ['hg38'],
        'category': ['TCGA'],
        'adapter': {
            'type': 'BedGraphTabixAdapter',
            'uri': f'{by}.gz',
            'csi': True,
        },
        # One row per group, gain above the line and loss below: the columns
        # are "<group> gain" and "<group> loss", losses negative.
        'displays': [{
            'type': 'LinearMarkDisplay',
            'displayId': f'{out}_recurrence_by_{groupby}-LinearMarkDisplay',
            'transform': [{
                'type': 'formula',
                'expr': "jexl:replace(replace(feature.source, ' gain', ''), ' loss', '')",
                'as': 'group',
            }],
            'height': 500,
            'rows': {'field': 'group'},
            'encoding': {'y': {'scale': {'domainMin': -70, 'domainMax': 70}, 'axis': {'title': '% of tumors'}}},
            'marks': [{
                'mark': 'bar',
                'encoding': {
                    'y': 'score',
                    'color': {
                        'field': 'score',
                        'scale': {
                            'type': 'threshold',
                            'domain': [0],
                            'range': ['#2166ac', '#b2182b'],
                            'names': ['loss', 'gain'],
                        },
                        'legend': {'title': 'Copy number call'},
                    },
                },
            }],
        }],
    },
]

# ERBB2 on chr17, the amplification the tutorial reads first.
cfg['defaultSession'] = {
    'name': f'{project} copy number',
    'views': [{
        'type': 'LinearGenomeView',
        'assembly': 'hg38',
        'loc': 'chr17:39,000,000-40,500,000',
        'tracks': [
            'hg38-ncbiRefSeqCurated',
            f'{out}_recurrence',
            f'{out}_recurrence_by_{groupby}',
            out,
        ],
    }],
}
json.dump(cfg, open(path, 'w'), indent=2)
PY

cat <<EOF

Built $(pwd)/$APP/config.json, opening on ERBB2 with the two recurrence lanes
over one row per tumor. Serve it, e.g.:

  npx --yes serve $(pwd)/$APP

or open $(pwd)/$APP/config.json in JBrowse Desktop via
File -> Session -> Open config.json or .jbrowse file...

Maintainers: the hosted figures read these files, so a change to what this
builds needs them uploaded. The bucket has no versioning, so an overwrite is not
recoverable. deploy-demo.sh also invalidates each CloudFront path.

  scripts/deploy-demo.sh $(pwd)/$OUT.bed.gz tcga/$OUT.bed.gz
  scripts/deploy-demo.sh $(pwd)/$OUT.bed.gz.csi tcga/$OUT.bed.gz.csi
  scripts/deploy-demo.sh $(pwd)/${OUT}_recurrence.bedGraph.gz tcga/${OUT}_recurrence.bedGraph.gz
  scripts/deploy-demo.sh $(pwd)/${OUT}_recurrence.bedGraph.gz.csi tcga/${OUT}_recurrence.bedGraph.gz.csi
  scripts/deploy-demo.sh $(pwd)/$BY.gz tcga/$BY.gz
  scripts/deploy-demo.sh $(pwd)/$BY.gz.csi tcga/$BY.gz.csi
EOF
