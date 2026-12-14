#!/usr/bin/env bash
#
# Reproducibly build the Arabidopsis thaliana vs Brassica rapa synteny painted
# by the 24 genomic blocks of the Ancestral Crucifer Karyotype, shown in
# website/docs/tutorials/brassica_ancestral_blocks_synteny.md, or the same
# painting for another genome paired against Arabidopsis.
#
# Each gene pair gets the block its Arabidopsis gene belongs to, read from the
# per-gene assignment Kim et al. 2014 (BMC Genomics 15:606) publish as
# Additional file 1, which lists A. thaliana genes in collinear pairs with B.
# rapa and the block of each, A to X. The table names Arabidopsis genes, so
# Arabidopsis is always one side of the pairs. The gene pairs come from jcvi
# MCScan, as in build_grape_peach_anchors.sh, with a 1:3 quota because B. rapa
# carries up to three copies of each Arabidopsis region.
#
# Arabidopsis, and a genome given by accession, load from their GenArk hubs on
# genomes.jbrowse.org, taken verbatim but for the label.
#
# Requires: the NCBI `datasets` CLI, jcvi + the LAST aligner, gffread, samtools,
#           curl, python3 (and `python` for jcvi), awk, gzip, unzip
# Usage:    bash scripts/build_brassica_ack_synteny.sh [outdir [name accession]]
#           bash scripts/build_brassica_ack_synteny.sh outdir name genome.fa genes.gff3
#
#   bash scripts/build_brassica_ack_synteny.sh       # B. rapa, GCF_000309985.3
#   bash scripts/build_brassica_ack_synteny.sh build_mine mine mine.fa mine.gff3
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

HELPERS=(hosted_assembly.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUTDIR="${1:-brassica_ack_build}"
NAME="${2:-brapa}"
ACCESSION=GCF_000309985.3
FASTA=''
GFF=''
case $# in
  0 | 1) ;;
  3) ACCESSION="$3" ;;
  4) ACCESSION='' FASTA="$(realpath "$3")" GFF="$(realpath "$4")" ;;
  *) sed -n '21,25p' "${BASH_SOURCE[0]}" >&2; exit 1 ;;
esac
ARABIDOPSIS=GCF_000001735.4
KIM2014_URL='https://static-content.springer.com/esm/art%3A10.1186%2F1471-2164-15-606/MediaObjects/12864_2014_6302_MOESM1_ESM.xlsx'

for tool in datasets unzip samtools gffread lastal lastdb python python3 awk gzip curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUTDIR"
cd "$OUTDIR"

# ── Fetch genome + annotation + sequence report by accession ─────────────────
fetch() {
  local name=$1 acc=$2
  if [ ! -d "dl_$name" ]; then
    datasets download genome accession "$acc" \
      --include genome,gff3,seq-report --filename "$name.zip"
    unzip -oq "$name.zip" -d "dl_$name"
    rm -f "$name.zip"
  fi
  local d="dl_$name/ncbi_dataset/data/$acc"
  [ -f "$name.fa" ] || cp "$d"/*_genomic.fna "$name.fa"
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
}

fetch arabidopsis "$ARABIDOPSIS"
if [ -n "$ACCESSION" ]; then
  fetch "$NAME" "$ACCESSION"
else
  [ -f "$NAME.fa" ] || cp "$FASTA" "$NAME.fa"
  [ -f "$NAME.gff3" ] || awk -F'\t' '/^#/ || $7 == "+" || $7 == "-"' "$GFF" \
    > "$NAME.gff3"
fi
for sp in arabidopsis "$NAME"; do
  [ -f "$sp.fa.fai" ] || samtools faidx "$sp.fa"
done

# ── The Arabidopsis gene id of each mRNA ─────────────────────────────────────
# The anchors name each Arabidopsis gene by its RefSeq mRNA, and Kim et al. by
# its AGI locus, which the RefSeq GFF3 holds in each mRNA's locus_tag
awk -F'\t' '$3 == "mRNA" && match($9, /locus_tag=[^;]+/) {
    agi = substr($9, RSTART + 10, RLENGTH - 10)
    match($9, /ID=[^;]+/)
    print substr($9, RSTART + 3, RLENGTH - 3) "\t" agi
  }' arabidopsis.gff3 > arabidopsis.agi.tsv
[ -s arabidopsis.agi.tsv ] || {
  echo "error: no mRNA in arabidopsis.gff3 has a locus_tag, which joins it to" >&2
  echo "the block table's AGI ids. Use the RefSeq annotation of $ARABIDOPSIS;" >&2
  echo "Araport and Phytozome GFF3s name the AGI in other attributes." >&2
  exit 1
}

# ── BED + CDS, keyed identically ─────────────────────────────────────────────
# gffread names each CDS after its mRNA's GFF3 `ID` (`rna-NM_...`), and jcvi's
# `--key=ID` writes the same string into BED column 4.
for sp in arabidopsis "$NAME"; do
  [ -f "$sp.cds.fa" ] || gffread "$sp.gff3" -g "$sp.fa" -x "$sp.cds.fa"
  [ -f "$sp.bed" ] || python -m jcvi.formats.gff bed --type=mRNA --key=ID \
    --primary_only "$sp.gff3" -o "$sp.bed"
  [ -f "$sp.cds" ] || python -m jcvi.formats.fasta format "$sp.cds.fa" "$sp.cds"
done

# ── jcvi: Arabidopsis against the other genome ───────────────────────────────
# --quota=1:3 keeps, for each Arabidopsis region, at most the three blocks of
# the other genome that score best; --no_strip_names keeps the ids matching the
# BEDs
[ -f "arabidopsis.$NAME.anchors" ] || \
  python -m jcvi.compara.catalog ortholog --no_strip_names --no_dotplot \
  --quota=1:3 arabidopsis "$NAME"

# ── The block of every Arabidopsis gene, from Kim et al. 2014 ────────────────
[ -s kim2014_additional_file1.xlsx ] || {
  curl -fsSL -o kim2014_additional_file1.xlsx.part "$KIM2014_URL" &&
    mv kim2014_additional_file1.xlsx.part kim2014_additional_file1.xlsx
}

python3 - kim2014_additional_file1.xlsx > ack_blocks.tsv <<'PY'
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

# Additional file 1 is one sheet: a B. rapa gene per row, then the block and
# A. thaliana partner (with an isoform suffix) of each of its three periods'
# collinear pairs, recent, young and old, in columns E-F, J-K and O-P.
PERIODS = [('E', 'F'), ('J', 'K'), ('O', 'P')]
# One color per block, written beside it so every view colors a block alike;
# blocks on one A. thaliana chromosome (A-E on 1, G-K on 2, F and L-N on 3,
# O P T U on 4, Q R S V W X on 5) get clearly different hues
BLOCK_COLORS = dict(zip('ABCDEFGHIJKLMNOPQRSTUVWX', '''
#4e79a7 #f28e2c #e15759 #76b7b2 #59a14f #edc949 #af7aa1 #fdbf6f #9c755f
#08306b #bcbd22 #f781bf #984ea3 #ff7f00 #a65628 #6a3d9a #1b9e77 #d95f02
#7570b3 #e7298a #66a61e #e6ab02 #a6761d #17becf'''.split()))

M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
z = zipfile.ZipFile(sys.argv[1])
strings = [''.join(t.text or '' for t in si.iter(M + 't'))
           for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(M + 'si')]
rows = {}
for c in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(M + 'c'):
    v = c.find(M + 'v')
    if v is not None:
        col, row = re.match(r'([A-Z]+)(\d+)', c.get('r')).groups()
        rows.setdefault(int(row), {})[col] = (
            strings[int(v.text)] if c.get('t') == 's' else v.text)
block_of = {}
disagreements = 0
for row in rows.values():
    for block_col, agi_col in PERIODS:
        agi, block = row.get(agi_col, ''), row.get(block_col, '')
        if agi.upper().startswith('AT') and block in BLOCK_COLORS:
            agi = agi.split('.')[0].upper()
            disagreements += block_of.setdefault(agi, block) != block
print(f'{len(block_of)} Arabidopsis genes with a block, {disagreements} '
      'naming a second block (the first is kept)', file=sys.stderr)
print('#agi\tblock\tcolor')
for agi in sorted(block_of):
    print(f'{agi}\t{block_of[agi]}\t{BLOCK_COLORS[block_of[agi]]}')
PY

# ── The gene pairs as a .blocks table, each pair painted by its block ────────
# A pair whose Arabidopsis gene has no block gets `.`, which JBrowse draws grey
awk -F'\t' -v OFS='\t' '
  FILENAME == ARGV[1] { agi[$1] = $2; next }
  FILENAME == ARGV[2] { group[$1] = $2 OFS $3; next }
  /^#/ { next }
  { g = group[agi[$1]]; print $1, $2, (g == "" ? "." OFS "." : g) }
' arabidopsis.agi.tsv ack_blocks.tsv "arabidopsis.$NAME.anchors" \
  > "arabidopsis_$NAME.blocks"

gzip -kf "arabidopsis_$NAME.blocks" arabidopsis.bed "$NAME.bed"

# ── The JBrowse config ───────────────────────────────────────────────────────
python3 - "$SCRIPT_DIR" "$ARABIDOPSIS" "$NAME" "$ACCESSION" <<'PY'
import json, sys

sys.path.insert(0, sys.argv[1])
from hosted_assembly import hub_parts

at, name, accession = sys.argv[2:5]
labels = {'brapa': 'Brassica rapa'}
at_assembly, at_genes = hub_parts(at, 'Arabidopsis thaliana', 'arabidopsis')
if accession:
    other, other_genes = hub_parts(accession, labels.get(name, name), name)
    tracks = [at_genes, other_genes]
else:
    other = {
        'name': name,
        'sequence': {
            'type': 'ReferenceSequenceTrack',
            'trackId': f'{name}-refseq',
            'adapter': {'type': 'IndexedFastaAdapter', 'uri': f'{name}.fa'},
        },
    }
    tracks = [at_genes]
br = other['name']

config = {
    'assemblies': [at_assembly, other],
    'tracks': tracks + [{
        'type': 'SyntenyTrack',
        'trackId': f'arabidopsis_{name}_ack',
        'name': f'Arabidopsis vs {labels.get(name, name)} gene pairs (MCScan), by ancestral block',
        'assemblyNames': [at, br],
        'adapter': {
            'type': 'MCScanBlocksAdapter',
            'uri': f'arabidopsis_{name}.blocks.gz',
            'genomeColumns': [
              { 'assemblyName': at, 'bedLocation': 'arabidopsis.bed.gz' },
              { 'assemblyName': br, 'bedLocation': f'{name}.bed.gz' },
            ],
            'attributeColumns': ['ack_block', 'color'],
        },
    }],
    'defaultSession': {
        'name': f'Arabidopsis against {labels.get(name, name)}, by ancestral block',
        'views': [{
            'type': 'DotplotView',
            'views': [
                {'assembly': at, 'regions': ['chr1', 'chr2', 'chr3', 'chr4', 'chr5']},
                {'assembly': br},
            ],
            'tracks': [f'arabidopsis_{name}_ack'],
            'encoding': {'color': 'ack_block'},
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
  config.json                     Arabidopsis and $NAME, and the painted
                                  gene-pair track
  arabidopsis_$NAME.blocks.gz     gene pairs, $(wc -l < "arabidopsis_$NAME.blocks") rows,
                                  $(awk -F'\t' '$3!="."' "arabidopsis_$NAME.blocks" | wc -l) with a block
  ack_blocks.tsv                  the block of each Arabidopsis gene, from Kim et al. 2014
  arabidopsis.bed.gz, $NAME.bed.gz  gene placements

serve this directory and open config.json, e.g. npx serve $(pwd)
EOF
