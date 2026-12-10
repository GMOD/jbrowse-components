#!/usr/bin/env bash
#
# Reproducibly build the Arabidopsis thaliana vs Brassica rapa synteny painted
# by the 24 genomic blocks of the Ancestral Crucifer Karyotype, shown in
# website/docs/tutorials/brassica_ancestral_blocks_synteny.md.
#
# The gene pairs come from jcvi MCScan on the two RefSeq annotations, as in
# build_grape_peach_anchors.sh, with a 1:3 quota because B. rapa carries up to
# three copies of each Arabidopsis region. Each pair then gets the block its
# Arabidopsis gene belongs to, read from the per-gene assignment Kim et al. 2014
# (BMC Genomics 15:606) publish as Additional file 1, which names every A.
# thaliana gene in a collinear pair with B. rapa and its block, A to X.
#
# The assemblies and their gene tracks are the genomes' GenArk hubs on
# genomes.jbrowse.org, taken verbatim but for the label.
#
# Requires: the NCBI `datasets` CLI, jcvi + the LAST aligner, gffread, samtools,
#           curl, python3 (and `python` for jcvi), awk, gzip, unzip
# Usage:    bash scripts/build_brassica_ack_synteny.sh [outdir]
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

HELPERS=(hosted_assembly.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUTDIR="${1:-brassica_ack_build}"
KIM2014_URL='https://static-content.springer.com/esm/art%3A10.1186%2F1471-2164-15-606/MediaObjects/12864_2014_6302_MOESM1_ESM.xlsx'

for tool in datasets unzip samtools gffread lastal lastdb python python3 awk gzip curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUTDIR"
cd "$OUTDIR"

# Short name, RefSeq accession
SPECIES='
arabidopsis  GCF_000001735.4
brapa        GCF_000309985.3
'

# ── Fetch genome + annotation + sequence report, one accession per species ───
while read -r name acc; do
  [ -z "$name" ] && continue
  if [ ! -d "dl_$name" ]; then
    datasets download genome accession "$acc" \
      --include genome,gff3,seq-report --filename "$name.zip"
    unzip -oq "$name.zip" -d "dl_$name"
    rm -f "$name.zip"
  fi
  d="dl_$name/ncbi_dataset/data/$acc"
  [ -f "$name.fa" ]     || cp "$d"/*_genomic.fna "$name.fa"
  [ -f "$name.fa.fai" ] || samtools faidx "$name.fa"
  [ -f "$name.seqreport.jsonl" ] || cp "$d/sequence_report.jsonl" \
    "$name.seqreport.jsonl"
  # Organelle genes and `?`-strand genes are dropped before gffread reads the
  # GFF3, which treats both as fatal: see build_grape_peach_cacao_synteny.sh.
  if [ ! -f "$name.gff3" ]; then
    python3 -c "
import json, sys
sp = sys.argv[1]
drop = set()
for line in open(sp + '.seqreport.jsonl'):
    d = json.loads(line)
    if d.get('assignedMoleculeLocationType') in (
            'Mitochondrion', 'Chloroplast', 'Plastid', 'Apicoplast'):
        a = d.get('refseqAccession') or d.get('genbankAccession')
        if a:
            drop.add(a)
open(sp + '.organelles.txt', 'w').write('\\n'.join(sorted(drop)) + '\\n')
" "$name"
    awk -F'\t' -v drops="$name.organelles.txt" 'BEGIN{OFS="\t"
        while ((getline l < drops) > 0) if (l != "") skip[l]=1 }
      /^#/{print;next} !($1 in skip) && ($7=="+"||$7=="-"){print}' \
      "$d/genomic.gff" > "$name.gff3"
  fi
done <<<"$SPECIES"

# ── BED + CDS, keyed identically ─────────────────────────────────────────────
# gffread names each CDS after its mRNA's GFF3 `ID` (`rna-NM_...`), and jcvi's
# `--key=ID` writes the same string into BED column 4.
for sp in arabidopsis brapa; do
  [ -f "$sp.cds.fa" ] || gffread "$sp.gff3" -g "$sp.fa" -x "$sp.cds.fa"
  [ -f "$sp.bed" ] || python -m jcvi.formats.gff bed --type=mRNA --key=ID \
    --primary_only "$sp.gff3" -o "$sp.bed"
  [ -f "$sp.cds" ] || python -m jcvi.formats.fasta format "$sp.cds.fa" "$sp.cds"
done

# ── jcvi: Arabidopsis against B. rapa, up to three B. rapa blocks per region ─
# --quota=1:3 keeps, for each Arabidopsis region, at most the three B. rapa
# blocks that score best; --no_strip_names keeps the ids matching the BEDs
[ -f arabidopsis.brapa.anchors ] || \
  python -m jcvi.compara.catalog ortholog --no_strip_names --no_dotplot \
  --quota=1:3 arabidopsis brapa

# ── The block of every Arabidopsis gene, from Kim et al. 2014 ────────────────
[ -f kim2014_additional_file1.xlsx ] || \
  curl -fsSL -o kim2014_additional_file1.xlsx "$KIM2014_URL"

python3 - kim2014_additional_file1.xlsx > ack_blocks.tsv <<'PY'
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

# Additional file 1 is one sheet: a B. rapa gene per row, then its block and
# A. thaliana partner in each of three periods. Columns E and F are the block
# and the AGI (with an isoform suffix) in the recent period, the B. rapa
# triplication.
M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
z = zipfile.ZipFile(sys.argv[1])
strings = [''.join(t.text or '' for t in si.iter(M + 't'))
           for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(M + 'si')]
cells = {}
for c in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(M + 'c'):
    v = c.find(M + 'v')
    if v is not None:
        cells[c.get('r')] = strings[int(v.text)] if c.get('t') == 's' else v.text
rows = {}
for ref, value in cells.items():
    col, row = re.match(r'([A-Z]+)(\d+)', ref).groups()
    rows.setdefault(int(row), {})[col] = value
block_of = {}
for row in rows.values():
    agi, block = row.get('F', ''), row.get('E', '')
    if agi.upper().startswith('AT') and block:
        block_of[agi.split('.')[0].upper()] = block
print('#agi\tblock')
for agi in sorted(block_of):
    print(f'{agi}\t{block_of[agi]}')
PY

# ── The gene pairs as a .blocks table, each pair painted by its block ────────
# The anchors name each Arabidopsis gene by its mRNA id, and Kim et al. name it
# by its AGI, which the RefSeq GFF3 holds as the mRNA's locus_tag. A pair
# whose Arabidopsis gene has no block gets `.`, which JBrowse draws grey.
awk -F'\t' '$3 == "mRNA" && match($9, /locus_tag=[^;]+/) {
    agi = substr($9, RSTART + 10, RLENGTH - 10)
    match($9, /ID=[^;]+/)
    print substr($9, RSTART + 3, RLENGTH - 3) "\t" agi
  }' arabidopsis.gff3 > arabidopsis.agi.tsv

awk -F'\t' -v OFS='\t' '
  FILENAME == ARGV[1] { agi[$1] = $2; next }
  FILENAME == ARGV[2] { block[$1] = $2; next }
  /^#/ { next }
  { b = block[agi[$1]]; print $1, $2, (b == "" ? "." : b) }
' arabidopsis.agi.tsv ack_blocks.tsv arabidopsis.brapa.anchors \
  > arabidopsis_brapa.blocks

gzip -kf arabidopsis_brapa.blocks arabidopsis.bed brapa.bed

# ── The JBrowse config ───────────────────────────────────────────────────────
python3 - "$SCRIPT_DIR" "$SPECIES" <<'PY'
import json, sys

sys.path.insert(0, sys.argv[1])
from hosted_assembly import hub_parts

accession = dict(line.split() for line in sys.argv[2].strip().splitlines())
at, br = accession['arabidopsis'], accession['brapa']
labels = {'arabidopsis': 'Arabidopsis thaliana', 'brapa': 'Brassica rapa'}
parts = {n: hub_parts(accession[n], labels[n], n) for n in accession}

config = {
    'assemblies': [parts[n][0] for n in accession],
    'tracks': [parts[n][1] for n in accession] + [{
        'type': 'SyntenyTrack',
        'trackId': 'arabidopsis_brapa_ack',
        'name': 'Arabidopsis vs B. rapa gene pairs (MCScan), by ancestral block',
        'assemblyNames': [at, br],
        'adapter': {
            'type': 'MCScanBlocksAdapter',
            'uri': 'arabidopsis_brapa.blocks.gz',
            'blockAssemblies': [at, br],
            'bedLocations': ['arabidopsis.bed.gz', 'brapa.bed.gz'],
            'attributeColumns': ['ack_block'],
        },
    }],
    'defaultSession': {
        'name': 'Arabidopsis against B. rapa, by ancestral block',
        'views': [{
            'type': 'DotplotView',
            'displayName': 'Arabidopsis thaliana against Brassica rapa',
            'views': [
                {'assembly': at, 'displayedRegionNames': [f'chr{i}' for i in range(1, 6)]},
                {'assembly': br, 'displayedRegionNames': [f'chrA{i:02d}' for i in range(1, 11)]},
            ],
            'tracks': ['arabidopsis_brapa_ack'],
            # the blocks in their published order, so each keeps one color
            'encoding': {'color': {
                'field': 'ack_block',
                'scale': {'domain': list('ABCDEFGHIJKLMNOPQRSTUVWX')},
            }},
            'filter': [{'field': 'ack_block', 'valid': True}],
            'lineWidth': 3,
        }],
    },
}
with open('config.json', 'w') as fh:
    fh.write(json.dumps(config, indent=2) + '\n')
PY

cat <<EOF

built in $(pwd):
  config.json                    the two hub assemblies, their gene tracks and
                                 the painted gene-pair track
  arabidopsis_brapa.blocks.gz    gene pairs, $(wc -l < arabidopsis_brapa.blocks) rows,
                                 $(awk -F'\t' '$3!="."' arabidopsis_brapa.blocks | wc -l) with a block
  ack_blocks.tsv                 the block of each Arabidopsis gene, from Kim et al. 2014
  arabidopsis.bed.gz, brapa.bed.gz   gene placements

serve this directory and open config.json, e.g. npx serve $(pwd)
EOF
