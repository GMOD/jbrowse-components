#!/usr/bin/env bash
#
# The copies of the tomato fruit weight duplication fw3.2dup, the ~50 kb unit
# holding SlKLUH (Alonge et al. 2020, Cell 182:145, Figure 5B), across wild,
# cherry and cultivated tomato assemblies, as multi-way synteny lanes under
# Heinz 1706 (SL4.0): each lane's stretch at fw3.2 aligned to SL4.0's, a
# ribbon per copy, and each copy a box on its lane.
#
# Each lane's chromosome 3 comes from NCBI (the panel of
# build_tomato_pangenome.sh, and two M82 assemblies besides) or SGN (MAS2.0
# and SollycM82). SL4.0's 300 kb around fw3.2 is aligned to the lane's
# chromosome to find the lane's stretch, and that stretch is aligned back to
# SL4.0's with chains kept short of the unit's length, so a lane holding two
# copies sends two chains onto SL4.0's one rather than one chain with a 50 kb
# insertion. A copy is a run of the unit's alignments at 90 % identity or more,
# consecutive along both the lane and the unit, covering 90 % of the unit: a
# wild lane's copy aligns in pieces around a few kb that differ.
#
# Run it on the outdir of build_tomato_fw32_depth.sh: it writes multiway/ there
# and rewrites its config.json, replacing the M82 lanes of that build with these
# lanes and opening them under the depth rows' window.
#
# Requires: curl, gzip, unzip, python3, datasets, samtools, minimap2
# Usage:    bash build_tomato_fw32_lanes.sh <build_tomato_fw32_depth.sh outdir>

set -euo pipefail

for tool in curl gzip unzip python3 datasets samtools minimap2; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

OUT="${1:?usage: build_tomato_fw32_lanes.sh <build_tomato_fw32_depth.sh outdir>}"
[ -s "$OUT/config.json" ] || {
  echo "error: no $OUT/config.json; run build_tomato_fw32_depth.sh first" >&2
  exit 1
}
cd "$OUT"
mkdir -p multiway/ncbi
THREADS="${THREADS:-8}"
SGN=https://solgenomics.net/ftp/genomes

# 1-based inclusive: the unit as the paper's SV callset places it, and the
# stretch of SL4.0 the lanes are found and aligned by
UNIT=SL4.0ch03:59206418-59256861
STRETCH_START=59080001 STRETCH_END=59380000

# lanes top to bottom: name, source, the sequence holding fw3.2 (a chromosome
# name for an NCBI accession, a sequence name in an SGN FASTA), label.
# GCA_040143505.1 labels that sequence chromosome 7, yet it runs collinear with
# SL4.0ch03, so the labels are swapped, not the sequence misjoined
LANES="SL4.0 GCA_000188115.5 3 Heinz 1706 (SL4.0)
pimpinellifolium_LA2093 GCA_057925255.1 3 S. pimpinellifolium LA2093
pimpinellifolium_LA1589 GCA_034621305.1 3 S. pimpinellifolium LA1589
cerasiforme_BGV006232 GCA_025759795.1 3 S. l. cerasiforme BGV006232
cerasiforme_BGV006768 GCA_025759695.1 3 S. l. cerasiforme BGV006768
TS-60 GCA_057925015.1 3 TS-60
VF36 GCA_051912385.1 3 VF36
M82_GCA_057925105 GCA_057925105.1 3 M82 (GCA_057925105.1, Shi 2026)
M82_GCA_040143505 GCA_040143505.1 7 M82 (GCA_040143505.1)
M82_MAS2.0 $SGN/tomato100/March_02_2020_sv_landscape/M82_MAS2.0.fasta.gz M82_MAS2.0ch03 M82 (MAS2.0, Alonge 2020)
SollycM82 $SGN/M82/SollycM82_v1.0.fasta.gz chr3 M82 (SollycM82 v1.0, Alonge 2022)"

# SL4.0 keeps its own name for chromosome 3, the depth build's
ref_of() { [ "$1" = SL4.0 ] && echo SL4.0ch03 || echo chr3; }

echo "== each lane's chromosome 3, named <lane>#1#chr3"
while read -r name src seq _; do
  fa=multiway/$name.chr3.fa
  ref=$(ref_of "$name")
  [ -s "$fa.fai" ] && continue
  case $src in
  GCA_*)
    # the whole genome: datasets' --chromosomes serves no sequence for most
    # of these assemblies
    datasets download genome accession "$src" --include genome,seq-report \
      --filename "multiway/ncbi/$src.zip" --no-progressbar </dev/null
    unzip -o -q "multiway/ncbi/$src.zip" -d "multiway/ncbi/$src.tmp"
    data=multiway/ncbi/$src.tmp/ncbi_dataset/data/$src
    id=$(python3 -I - "$data/sequence_report.jsonl" "$seq" <<'PY'
import json, sys
for line in open(sys.argv[1]):
    r = json.loads(line)
    if r.get("chrName") == sys.argv[2] and r.get("role") == "assembled-molecule":
        print(r["genbankAccession"])
        break
PY
)
    samtools faidx "$data"/*.fna "$id" | sed "1s/.*/>$name#1#$ref/" >"$fa"
    rm -rf "multiway/ncbi/$src.tmp" "multiway/ncbi/$src.zip"
    ;;
  *)
    curl -fsSL -o "multiway/ncbi/$name.fa.gz.part" "$src"
    mv "multiway/ncbi/$name.fa.gz.part" "multiway/ncbi/$name.fa.gz"
    gzip -dc "multiway/ncbi/$name.fa.gz" >"multiway/ncbi/$name.fa"
    samtools faidx "multiway/ncbi/$name.fa" "$seq" | sed "1s/.*/>$name#1#$ref/" >"$fa"
    rm "multiway/ncbi/$name.fa.gz" "multiway/ncbi/$name.fa" "multiway/ncbi/$name.fa.fai"
    ;;
  esac
  samtools faidx "$fa"
done <<<"$LANES"
samtools faidx multiway/SL4.0.chr3.fa "SL4.0#1#SL4.0ch03:$STRETCH_START-$STRETCH_END" >multiway/stretch.fa
samtools faidx multiway/SL4.0.chr3.fa "SL4.0#1#${UNIT}" >multiway/unit.fa

echo "== each lane's stretch at fw3.2, aligned to SL4.0's, and its copies"
: >multiway/lanes.paf
: >multiway/copies.tsv
while read -r name _; do
  seq="$name#1#$(ref_of "$name")"
  # where SL4.0's stretch lands on the lane: the span of its primary chains
  span=$(minimap2 -t "$THREADS" -cx asm20 --secondary=no "multiway/$name.chr3.fa" multiway/stretch.fa 2>/dev/null |
    awk -F'\t' '$11 >= 5000 { if (!s || $8 < s) s = $8; if ($9 > e) e = $9 } END { print s + 1 "-" e }')
  samtools faidx "multiway/$name.chr3.fa" "$seq:$span" >"multiway/$name.piece.fa"
  # -r 2000,20000 caps a chain's gap at 20 kb, under the 50 kb unit, so each
  # copy chains onto SL4.0's unit on its own; -N 20 -p 0.3 keep those chains
  [ "$name" = SL4.0 ] || minimap2 -t "$THREADS" -c --eqx -x asm20 -r 2000,20000 -N 20 -p 0.3 multiway/stretch.fa "multiway/$name.piece.fa" 2>/dev/null |
    awk -F'\t' '$11 >= 2000' >>multiway/lanes.paf
  minimap2 -t "$THREADS" -cx asm5 -N 20 -p 0.3 "multiway/$name.piece.fa" multiway/unit.fa 2>/dev/null |
    awk -F'\t' -v OFS='\t' -v n="$name" '$10 / $11 >= 0.9 { print n, $6, $8, $9, $3, $4, $2 }' |
    sort -k3,3n >>multiway/copies.tsv
  [ "$name" = SL4.0 ] || printf 'chr3\t%s\n' "$(cut -f2 "multiway/$name.chr3.fa.fai")" >"multiway/$name.chrom.sizes"
done <<<"$LANES"

echo "== whole-chromosome coordinates, the copy boxes and config.json"
python3 -I - "$LANES" <<'PY'
import json, sys
lanes = [l.split(maxsplit=3) for l in sys.argv[1].splitlines()]
names = [l[0] for l in lanes]
sizes = {n: open(f'multiway/{n}.chr3.fa.fai').readline().split('\t')[1] for n in names}
def whole(piece):
    seq, span = piece.rsplit(':', 1)
    return seq, int(span.split('-')[0]) - 1
with open('multiway/lanes.paf') as src, open('multiway/fw32_lanes.paf', 'w') as dst:
    for line in src:
        f = line.rstrip('\n').split('\t')
        (q, qo), (t, to) = whole(f[0]), whole(f[5])
        f[0], f[1], f[2], f[3] = q, sizes[q.split('#')[0]], str(int(f[2]) + qo), str(int(f[3]) + qo)
        f[5], f[6], f[7], f[8] = t, sizes[t.split('#')[0]], str(int(f[7]) + to), str(int(f[8]) + to)
        dst.write('\t'.join(f) + '\n')
# a run of the unit's alignments ends where the next one starts back near
# the unit's beginning, as a tandem copy's does
runs = {n: [] for n in names}
for line in open('multiway/copies.tsv'):
    n, piece, s, e, unit_start, unit_end, unit_len = line.split()
    seq, o = whole(piece)
    run = runs[n][-1] if runs[n] else None
    if run is None or int(unit_start) < run['unit_end'] - 1000:
        run = {'ref': seq.split('#')[2], 's': int(s) + o, 'e': int(e) + o, 'unit_end': int(unit_end), 'covered': 0, 'unit_len': int(unit_len)}
        runs[n].append(run)
    run['e'], run['unit_end'] = int(e) + o, max(run['unit_end'], int(unit_end))
    run['covered'] += int(unit_end) - int(unit_start)
copies = {n: [(r['ref'], r['s'], r['e']) for r in rs if r['covered'] >= 0.9 * r['unit_len']] for n, rs in runs.items()}
for n, cs in copies.items():
    print(n, len(cs), 'copies')
for n, cs in copies.items():
    with open(f'multiway/{n}.copies.bed', 'w') as bed:
        for i, (ref, s, e) in enumerate(cs, 1):
            bed.write(f'{ref}\t{s}\t{e}\tcopy {i} of {len(cs)}\n')

config = json.load(open('config.json'))
replaced = set(names[1:])
config['assemblies'] = [a for a in config['assemblies'] if a['name'] not in replaced] + [
    {
        'name': n,
        'displayName': label,
        'sequence': {
            'type': 'ReferenceSequenceTrack',
            'trackId': f'{n}-ReferenceSequenceTrack',
            'adapter': {'type': 'ChromSizesAdapter', 'uri': f'multiway/{n}.chrom.sizes'},
        },
    }
    for n, _, _, label in lanes[1:]
]
copy_tracks = {f'{n}-fw32_copies' for n in names}
config['tracks'] = [
    t
    for t in config['tracks']
    if t['trackId'] not in copy_tracks and t['trackId'] != 'tomato_fw32_m82_lanes'
] + [
    {
        'type': 'FeatureTrack',
        'trackId': f'{n}-fw32_copies',
        'name': 'fw3.2 duplication copies as assembled',
        'description': 'Each alignment of the SL4.0 duplication unit (90 % of it at 99 % identity) to this assembly.',
        'assemblyNames': [n],
        'adapter': {'type': 'BedAdapter', 'uri': f'multiway/{n}.copies.bed'},
    }
    for n in names
] + [
    {
        'type': 'SyntenyTrack',
        'trackId': 'tomato_fw32_lanes',
        'name': 'fw3.2 in wild, cherry and cultivated tomato assemblies, each aligned to SL4.0 (minimap2)',
        'assemblyNames': names,
        'adapter': {
            'type': 'MultiGenomePAFAdapter',
            'uri': 'multiway/fw32_lanes.paf',
            'assemblyNames': names,
            'assemblyNameToPanSN': {n: f'{n}#1' for n in names},
        },
        'displays': [
            {
                'type': 'MultiWaySyntenyDisplay',
                'displayId': 'tomato_fw32_lanes-MultiWaySyntenyDisplay',
                'laneGeneTracks': ['{assembly}-fw32_copies'],
                'rows': {'sort': names[1:]},
                'height': 60 * len(names),
            }
        ],
    }
]
config['defaultSession']['views'] = [
    {
        'type': 'LinearGenomeView',
        'assembly': 'SL4.0',
        'loc': 'SL4.0ch03:59,150,001-59,315,000',
        'tracks': ['SL4.0-ITAG4.0', 'tomato_fw32_lanes'],
    },
    *[v for v in config['defaultSession']['views'] if v['type'] == 'LinearGenomeView'],
]
with open('config.json', 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
PY
rm multiway/lanes.paf multiway/stretch.fa multiway/unit.fa multiway/*.piece.fa*
echo "Wrote $(pwd)/multiway/ and config.json"
