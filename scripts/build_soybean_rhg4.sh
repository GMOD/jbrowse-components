#!/usr/bin/env bash
#
# Soybean Rhg4 beside Rhg1: the GmSHMT08 allele and the copy number of the
# repeat holding it, read from the same resequenced runs as the Rhg1 rows and
# drawn in the same row order. Run after build_soybean_cn_locus.sh, on its
# output folder: this writes into <rhg1 outdir>/rhg4 and adds its tracks to
# <rhg1 outdir>/config.json.
#
# Rhg4 is GmSHMT08, serine hydroxymethyltransferase (Liu et al. 2012, Nature):
# RefSeq's SHMT (NM_001368762.1, gene synonym rhg4) on Williams 82's
# chromosome 8, NC_038244.2:8,360,676-8,363,203. Its 471-residue protein has
# the proline at 130 and the asparagine at 358 that Liu et al. 2012's
# resistant allele changes (P130R, N358Y). Peking's two copies carry R130 and
# Y358. A run is Rhg4-a where MIN_READS or more of its reads at codons 130
# and 358 carry the resistant base, Rhg4-b where MIN_READS or more carry
# Williams 82's and none the resistant one, else no call; a codon read by one
# read alone is listed as low support. Patil et al. 2019 add I37F, in PI
# 437654 alone, which they call Rhg4-c, and N358H (their Y358H) in two lines;
# neither is read here, so an H at 358 counts as neither allele.
#
# The repeat: Peking's assembly (GCA_046254555.1) holds two copies of a stretch
# of Williams 82's chromosome 8 around GmSHMT08, the unit, found where two of
# Peking's alignments to Williams 82's 150 kb around the gene overlap. Patil et
# al. 2019 Table S4 puts Rhg4's copy number at 1 to 4.3 from resequencing (PI
# 468915 and PI 437654 highest). A line's copy number here is read as for
# Rhg1 (Lee et al. 2015): the reads in the unit over the reads in each of the
# six unit-sized windows beside it, here the median over the unit's
# kilobases of each one's reads over the windows' median reads per kilobase.
#
# Reads: the same first SPOTS pairs of each run as the Rhg1 build (its
# runs.tsv), kept where they align near Rhg4 and then aligned to the whole
# genome, so a homeolog's reads land on the homeolog.
#
# Requires: curl, python3, samtools, bgzip and tabix (htslib), minimap2,
#           datasets (NCBI), fastq-dump (sra-tools)
# Usage:    bash build_soybean_rhg4.sh <rhg1 outdir>

set -euo pipefail

for tool in curl python3 samtools bgzip tabix minimap2 datasets fastq-dump; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

RHG1=$(cd "${1:?usage: build_soybean_rhg4.sh <rhg1 outdir>}" && pwd)
THREADS="${THREADS:-2}"
JOBS="${JOBS:-8}"
MIN_READS=2
OUT=$RHG1/rhg4
mkdir -p "$OUT"/{bins,tmp}
cd "$OUT"

CHR=NC_038244.2
GENE_START=8360676
GENE_END=8363203
TRANSCRIPT=NM_001368762.1
AROUND_START=8300001
AROUND_END=8450000
BAIT=$CHR:8150001-8600000
PEKING=GCA_046254555.1
# Liu et al. 2012's two changes, as residue, Williams 82's amino acid and the
#   resistant one
CAUSAL=$(
  cat <<EOF
130	P	R
358	N	Y
EOF
)

echo "== Peking's chromosome 8 and Williams 82's GmSHMT08"
if [ ! -s peking8.fa.fai ]; then
  seq=$(datasets summary genome accession "$PEKING" --report sequence --as-json-lines |
    python3 -I -c '
import json, sys
print(*[d["genbank_accession"] for d in map(json.loads, sys.stdin) if d.get("role") == "assembled-molecule" and d.get("chr_name") == "8"][:1])')
  curl -fsS --retry 5 -o peking8.fa.part \
    "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=$seq&rettype=fasta&retmode=text"
  mv peking8.fa.part peking8.fa
  samtools faidx peking8.fa
fi
if [ ! -s shmt08.gtf ]; then
  datasets download genome accession GCF_000004515.6 --include gtf --no-progressbar --filename tmp/gtf.zip
  python3 -I - tmp/gtf.zip "$CHR" "$AROUND_START" "$AROUND_END" >shmt08.gtf <<'PY'
import sys
import zipfile

path, chrom, start, end = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
z = zipfile.ZipFile(path)
name = next(n for n in z.namelist() if n.endswith('genomic.gtf'))
for line in z.open(name):
    f = line.decode().split('\t')
    if f[0] == chrom and int(f[4]) >= start and int(f[3]) <= end:
        sys.stdout.write(line.decode())
PY
  rm tmp/gtf.zip
fi
samtools faidx "$RHG1/ref/wm82.fa" "$CHR:$AROUND_START-$AROUND_END" >around.fa

echo "== the repeat's copies in Peking, and the bases where both differ from Williams 82"
# Williams 82's 150 kb around GmSHMT08 against Peking's chromosome 8: two of
#   the alignments overlap on Williams 82, and the overlap is the unit; -N
#   and -p keep the second copy's alignment
minimap2 -c --cs -x asm20 -N 50 -p 0.1 peking8.fa around.fa 2>/dev/null >around.paf
python3 -I - around.paf shmt08.gtf "$TRANSCRIPT" "$AROUND_START" "$CAUSAL" <<'PY'
import re
import sys

paf, gtf, transcript, offset, causal = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]) - 1, sys.argv[5]
around = ''.join(l.strip() for l in open('around.fa') if not l.startswith('>')).upper()
hits = [f for f in (l.rstrip('\n').split('\t') for l in open(paf)) if f[4] == '+' and int(f[3]) - int(f[2]) >= 20000]
pairs = [(a, b) for i, a in enumerate(hits) for b in hits[i + 1:]
         if min(int(a[3]), int(b[3])) - max(int(a[2]), int(b[2])) >= 20000]
a, b = max(pairs, key=lambda p: min(int(p[0][3]), int(p[1][3])) - max(int(p[0][2]), int(p[1][2])))
qstart, qend = max(int(a[2]), int(b[2])), min(int(a[3]), int(b[3]))


def bases(f):
    """the copy's base for each Williams 82 base, from the cs tag, as
    {query offset: (copy position, copy base or '-')}"""
    cs = next(x[5:] for x in f[12:] if x.startswith('cs:Z:'))
    q, t, out = int(f[2]), int(f[7]), {}
    for op, arg in re.findall(r'([:*+\-~])([0-9]+|[a-z]+)', cs):
        if op == ':':
            for k in range(int(arg)):
                out[q + k] = (t + k, around[q + k])
            q, t = q + int(arg), t + int(arg)
        elif op == '*':
            out[q] = (t, arg[0].upper())
            q, t = q + 1, t + 1
        elif op == '+':
            for k in range(len(arg)):
                out[q + k] = (t, '-')
            q += len(arg)
        elif op == '-':
            t += len(arg)
    return out


copies = sorted((bases(f) for f in (a, b)), key=lambda m: m[qstart][0])
with open('unit.tsv', 'w') as fh:
    fh.write(f'{offset + qstart + 1}\t{offset + qend}\n')
with open('copies.tsv', 'w') as fh:
    for i, m in enumerate(copies, 1):
        fh.write(f'{a[5]}\t{m[qstart][0] + 1}\t{m[qend - 1][0] + 1}\tcopy {i} of {len(copies)}\n')
print(f'   unit NC_038244.2:{offset + qstart + 1}-{offset + qend} ({qend - qstart} bp); Peking\'s copies:',
      ', '.join(f'{m[qstart][0] + 1}-{m[qend - 1][0] + 1}' for m in copies))

CODE = {a + b + c: aa for (a, b, c), aa in zip(
    [(x, y, z) for x in 'TCAG' for y in 'TCAG' for z in 'TCAG'],
    'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG')}
cds = sorted((int(f[3]), int(f[4]), f[6]) for f in (l.split('\t') for l in open(gtf))
             if f[2] == 'CDS' and f'transcript_id "{transcript}"' in f[8])
assert all(s == '+' for *_, s in cds)
positions = [p for s, e, _ in cds for p in range(s, e + 1)]
sites = {}
for line in causal.splitlines():
    residue, wm82_aa, resistant_aa = line.split('\t')
    codon = positions[3 * (int(residue) - 1): 3 * int(residue)]
    ref = ''.join(around[p - offset - 1] for p in codon)
    assert CODE[ref] == wm82_aa, (residue, ref)
    pos, alt = next((p, x) for i, p in enumerate(codon) for x in 'ACGT'
                    if CODE.get(ref[:i] + x + ref[i + 1:]) == resistant_aa)
    peking = [m.get(pos - offset - 1, (0, '-'))[1] for m in copies]
    sites[pos] = (around[pos - offset - 1], alt, f'{wm82_aa}{residue}{resistant_aa}')
    print(f'   {wm82_aa}{residue}{resistant_aa}: NC_038244.2:{pos} {around[pos - offset - 1]}>{alt}; Peking\'s copies {", ".join(peking)}')
linked = 0
for q in range(qstart, qend):
    pos, called = offset + q + 1, {m.get(q, (0, '-'))[1] for m in copies}
    if pos not in sites and len(called) == 1 and (base := called.pop()) not in ('-', around[q]):
        sites[pos] = (around[q], base, 'linked')
        linked += 1
with open('sites.tsv', 'w') as fh:
    fh.writelines(f'{p}\t{w}\t{r}\t{kind}\n' for p, (w, r, kind) in sorted(sites.items()))
print(f'   {linked} more bases where both of Peking\'s copies differ from Williams 82 alike')
PY
grep -q $'^CM101188.1\t' "$RHG1/Peking.chrom.sizes" || cut -f1,2 peking8.fa.fai >>"$RHG1/Peking.chrom.sizes"

echo "== the reads near Rhg4 in each run, aligned to the whole genome"
samtools faidx "$RHG1/ref/wm82.fa" "$BAIT" >bait.fa
[ -s bait.mmi ] || minimap2 -x sr -d bait.mmi bait.fa 2>/dev/null
fetch_reads() { # run spots
  # bash -c does not inherit it, and a killed tool's partial output would be kept
  set -euo pipefail
  local reads=bins/$1.fq.gz
  [ -s "$reads" ] && return
  fastq-dump --split-spot --stdout -X "$2" "$1" 2>/dev/null |
    minimap2 -t "$THREADS" -x sr -a --sam-hit-only bait.mmi - 2>/dev/null |
    samtools fastq -F 0x900 - 2>/dev/null | gzip -1 >"$reads.part"
  mv "$reads.part" "$reads"
}
export -f fetch_reads
export THREADS
cut -f1,5 "$RHG1/runs.tsv" | xargs -P "$JOBS" -L1 bash -c 'fetch_reads "$0" "$1"'
if [ ! -s rhg4_reads.bam ]; then
  cut -f1 "$RHG1/runs.tsv" | sed 's|.*|bins/&.fq.gz|' | xargs cat |
    minimap2 -t "$THREADS" -ax sr "$RHG1/ref/wm82.mmi" - 2>/dev/null |
    samtools sort -@ 2 -m 1G -T tmp/rhg4 -o rhg4_reads.bam.part -
  mv rhg4_reads.bam.part rhg4_reads.bam
  samtools index -c rhg4_reads.bam
fi

# Per run: the primary alignments starting in each kilobase, and each read's
#   base at the sites, kept at base quality 13 or more
samtools view -F 0x904 rhg4_reads.bam "$BAIT" | python3 -I -c '
import re
import sys
from collections import Counter, defaultdict

sites = {int(f[0]): f[1:] for f in (l.rstrip("\n").split("\t") for l in open("sites.tsv"))}
bins, bases = Counter(), defaultdict(Counter)
for line in sys.stdin:
    f = line.split("\t", 11)
    run, pos = f[0].split(".")[0], int(f[3])
    bins[run, (pos - 1) // 1000] += 1
    r, q = pos, 0
    for n, op in re.findall(r"(\d+)([MIDNSHP=X])", f[5]):
        n = int(n)
        if op in "M=X":
            for k in range(n):
                if r + k in sites and ord(f[10][q + k]) - 33 >= 13:
                    wm82, resistant, kind = sites[r + k]
                    base = f[9][q + k]
                    bases[run, kind]["wm82" if base == wm82 else "resistant" if base == resistant else "other"] += 1
            r, q = r + n, q + n
        elif op in "DN":
            r += n
        elif op in "IS":
            q += n
for (run, b), n in sorted(bins.items()):
    print(run, "bin", b, n, sep="\t")
for (run, kind), c in sorted(bases.items()):
    print(run, "site", kind, c["wm82"], c["resistant"], c["other"], sep="\t")
' >counts.tsv

echo "== Patil et al. 2019 Table S4"
# its per-line rhg1 and Rhg4 types and copy numbers, from the supporting
#   information on PMC's open-access bucket
[ -s patil2019_s1.docx ] || curl -fsS --retry 5 -o patil2019_s1.docx \
  https://pmc-oa-opendata.s3.amazonaws.com/PMC6662113.2/PBI-17-1595-s001.docx
python3 -I - patil2019_s1.docx >patil2019_tableS4.tsv <<'PY'
import re
import sys
import zipfile

doc = zipfile.ZipFile(sys.argv[1]).read('word/document.xml').decode()
tables = re.findall(r'<w:tbl>.*?</w:tbl>', doc, re.S)
print('seq_id\tline\tline_type\trhg1_type\trhg4_type\trhg1_cn\trhg4_cn')
for table in tables:
    for row in re.findall(r'<w:tr[ >].*?</w:tr>', table, re.S):
        cells = [''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', c)).strip() for c in re.findall(r'<w:tc>.*?</w:tc>', row, re.S)]
        # a line's row: group, seq id, line, line type, five female indexes,
        #   the two types and the two copy numbers
        if len(cells) == 13 and cells[3] in ('Landrace', 'Elite', 'Wild'):
            print('\t'.join([cells[1], cells[2], cells[3], cells[9], cells[10], cells[11], cells[12]]))
PY
echo "   $(($(wc -l <patil2019_tableS4.tsv) - 1)) lines"

echo "== each run's Rhg4 copy number and GmSHMT08 allele"
python3 -I - "$CHR" "$GENE_START" "$GENE_END" "$RHG1/soybean_rhg1_samples.tsv" "$MIN_READS" <<'PY'
import collections
import re
import statistics
import sys

chrom, gstart, gend, rhg1_path, min_reads = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], int(sys.argv[5])
ustart, uend = map(int, open('unit.tsv').read().split())
first, last = -(-(ustart - 1) // 1000), uend // 1000 - 1
n = last - first + 1
windows = [range(first - 1 - (k + 1) * n, first - 1 - k * n) for k in range(3)]
windows += [range(last + 2 + k * n, last + 2 + (k + 1) * n) for k in range(3)]

bins, sites = collections.defaultdict(dict), collections.defaultdict(dict)
for row in open('counts.tsv'):
    run, kind, field, *v = row.rstrip('\n').split('\t')
    if kind == 'bin':
        bins[run][int(field)] = int(v[0])
    else:
        sites[run][field] = tuple(map(int, v))


def key(name):
    return re.sub(r'^PI0+', 'PI', re.sub(r'[^A-Z0-9-]', '', name.upper()))


patil = {}
patil_rows = [l.rstrip('\n').split('\t') for l in open('patil2019_tableS4.tsv')]
for f in (dict(zip(patil_rows[0], r)) for r in patil_rows[1:]):
    patil.setdefault(key(f['line']), f)


# a run's allele from its reads at the two causal codons, the same number of
#   reads needed for either allele. The linked bases are reported, not used:
#   PI 88788-type lines, Rhg4-b by Patil et al. 2019, share most of them with
#   Peking
def allele(s):
    wm82 = s.get('P130R', (0, 0))[0] + s.get('N358Y', (0, 0))[0]
    resistant = s.get('P130R', (0, 0))[1] + s.get('N358Y', (0, 0))[1]
    return 'Rhg4-a' if resistant >= min_reads else 'Rhg4-b' if wm82 >= min_reads and not resistant else 'no call'


# each codon as its reads give it: the resistant amino acid, Williams 82's,
#   both where the copies differ, or ? with no read
def codon(c, residue, wm82_aa, resistant_aa):
    return f"{'?' if not c[0] + c[1] else resistant_aa if not c[0] else wm82_aa if not c[1] else wm82_aa + '/' + resistant_aa}{residue}"


header = open(rhg1_path).readline().rstrip('\n').split('\t')
rows = []
for line in list(open(rhg1_path))[1:]:
    r = dict(zip(header, line.rstrip('\n').split('\t')))
    run = r['run']
    counts = bins.get(run, {})
    sums = [sum(counts.get(b, 0) for b in w) for w in windows]
    per_kb = statistics.median(sums) / n
    cn = statistics.median(counts.get(b, 0) / max(per_kb, 1e-9) for b in range(first, last + 1))
    s = sites.get(run, {})
    m = re.search(r'reads match (.*) \(', r['note'])
    line_name = m[1] if m else r['line']
    p = patil.get(key('PI 548402' if line_name == 'Peking' else line_name), {})
    c130, c358, linked = s.get('P130R', (0, 0, 0)), s.get('N358Y', (0, 0, 0)), s.get('linked', (0, 0, 0))
    rows.append({
        'row': r['row'], 'line': line_name, 'run': run, 'rhg1_copies': r['copies'], 'rhg1_type': r['strip'],
        'rhg4_cn': f'{cn:.2f}', 'rhg4_copies': str(max(1, round(cn))), 'rhg4_allele': allele(s),
        'codons': f"{codon(c130, 130, 'P', 'R')} {codon(c358, 358, 'N', 'Y')}",
        'low_support': ', '.join(codon(c, residue, a, b) for c, residue, a, b in ((c130, 130, 'P', 'R'), (c358, 358, 'N', 'Y')) if c[0] + c[1] == 1),
        'p130r_wm82_resistant': f'{c130[0]}/{c130[1]}', 'n358y_wm82_resistant': f'{c358[0]}/{c358[1]}',
        'linked_wm82_resistant': f'{linked[0]}/{linked[1]}',
        'patil2019_rhg1_type': p.get('rhg1_type', ''), 'patil2019_rhg4_type': p.get('rhg4_type', ''),
        'patil2019_rhg1_cn': p.get('rhg1_cn', ''), 'patil2019_rhg4_cn': p.get('rhg4_cn', ''),
        'grin_scn_race3': r['grin_scn_race3'], 'reads_per_kb': f'{per_kb:.1f}',
        'bins': {b: counts.get(b, 0) / max(per_kb, 1e-9) for b in range(first - 3, last + 4)},
    })
columns = [c for c in rows[0] if c != 'bins']
with open('soybean_rhg4_samples.tsv', 'w') as fh:
    fh.write('\t'.join(columns) + '\n')
    fh.writelines('\t'.join(r[c] for c in columns) + '\n' for r in rows)
with open('soybean_rhg4_depth.bed', 'w') as bed:
    bed.write('#chrom\tstart\tend\tname\tsample\tcn\n')
    for r in rows:
        for b, v in r['bins'].items():
            bed.write(f'{chrom}\t{b * 1000}\t{(b + 1) * 1000}\t{v:.1f}\t{r["row"]}\t{v:.2f}\n')
with open('soybean_rhg4_allele.bed', 'w') as bed:
    bed.write('#chrom\tstart\tend\tname\tsample\tallele\tevidence\n')
    for r in rows:
        bed.write(f'{chrom}\t{gstart - 1}\t{gend}\t{r["rhg4_allele"]}\t{r["row"]}\t{r["rhg4_allele"]}\t'
                  f'{r["codons"]}: P130R {r["p130r_wm82_resistant"]}, N358Y {r["n358y_wm82_resistant"]}, linked {r["linked_wm82_resistant"]} (Wm82/resistant reads)\n')

print('   ' + ', '.join(f'{k}: {v}' for k, v in collections.Counter(r['rhg4_allele'] for r in rows).most_common()))
compared = [r for r in rows if r['patil2019_rhg4_type'] and r['rhg4_allele'] != 'no call']
agree = [r for r in compared if (r['patil2019_rhg4_type'] == 'Peking') == (r['rhg4_allele'] == 'Rhg4-a')]
print(f'   Patil et al. 2019 Rhg4 type (Peking or WT): {len(agree)} of {len(compared)} called runs agree')
for r in compared:
    if r not in agree:
        print(f"     {r['line']} ({r['run']}): {r['rhg4_allele']} ({r['codons']}) against {r['patil2019_rhg4_type']}")
print('   Rhg4-a runs with a codon read by one read, and runs left uncalled with a resistant read: ' + ', '.join(
    f"{r['line']} ({r['run']}, {r['rhg4_allele']}): {r['codons']}, one read at {r['low_support']}" for r in rows
    if r['low_support'] and (r['rhg4_allele'] == 'Rhg4-a' or r['rhg4_allele'] == 'no call' and re.search('R130|Y358', r['codons']))))
print('   Patil et al. 2019 Rhg4 types of the runs: ' + ', '.join(f'{k or "not listed"} {v}' for k, v in collections.Counter(r['patil2019_rhg4_type'] for r in rows).most_common()))
print('   Rhg4-a runs by codon: ' + ', '.join(f'{k} {v}' for k, v in collections.Counter(r['codons'] for r in rows if r['rhg4_allele'] == 'Rhg4-a').most_common()))
for r in rows:
    if r['rhg4_allele'] == 'Rhg4-a' and 'Y358' not in r['codons']:
        print(f"     {r['line']} ({r['run']}): {r['codons']}, Rhg4 copies {r['rhg4_cn']}")
with_cn = [r for r in rows if r['patil2019_rhg4_cn']]
close = [r for r in with_cn if abs(float(r['rhg4_cn']) - float(r['patil2019_rhg4_cn'])) <= 0.5]
print(f'   Patil et al. 2019 Rhg4 copy number: {len(close)} of {len(with_cn)} runs within 0.5')
for r in with_cn:
    if r not in close:
        print(f"     {r['line']} ({r['run']}): {r['rhg4_cn']} against {r['patil2019_rhg4_cn']}")
rhg1 = [r for r in rows if r['patil2019_rhg1_cn']]
close1 = [r for r in rhg1 if abs(float(r['rhg1_copies']) - float(r['patil2019_rhg1_cn'])) <= 1]
print(f'   Patil et al. 2019 rhg1 copy number: {len(close1)} of {len(rhg1)} runs within 1 of the Rhg1 build\'s rounded count')
for r in rhg1:
    if r not in close1:
        print(f"     {r['line']} ({r['run']}): {r['rhg1_copies']} against {r['patil2019_rhg1_cn']} ({r['patil2019_rhg1_type']})")

# by distinct line: the Rhg1 type, the Rhg4 allele and GRIN's commonest race
#   3 rating, each line once (its first run in the Rhg1 build's order)
seen, lines = set(), []
for r in rows:
    if r['line'] not in seen:
        seen.add(r['line'])
        lines.append(r)
TYPES = {'single copy': 'single copy', 'PI 88788': 'PI 88788-type', 'Peking': 'Peking-type'}
RATINGS = ['Resistant', 'Moderately Resistant', 'Moderately Susceptible', 'Susceptible', 'not rated']


def rating(r):
    values = collections.Counter(re.findall(r'((?:Moderately )?(?:Resistant|Susceptible))', r['grin_scn_race3']))
    return values.most_common(1)[0][0] if values else 'not rated'


def table(title, split):
    print(f'   {title}')
    print('     ' + '\t'.join(['type'] + RATINGS))
    for kind in TYPES:
        for label, keep in split:
            counts = collections.Counter(rating(r) for r in lines if r['rhg1_type'] == kind and keep(r))
            print('     ' + '\t'.join([TYPES[kind] + label] + [str(counts[x]) for x in RATINGS]))


# Patil et al. 2019's group 1, Peking-type rhg1 with Rhg4-a, is resistant.
#   Most runs are Valliyodan et al. 2016's 106 lines, the ones Patil et al.
#   2019 typed for SCN resistance, so the table checks agreement with Patil
#   et al. 2019 on the same lines, not a dose-response
table(f'{len(lines)} distinct lines, GRIN race 3 rating by Rhg1 type', [('', lambda r: True)])
table('the same, by Rhg4 allele (agreement with Patil et al. 2019 Table 1)', [
    (', Rhg4-a', lambda r: r['rhg4_allele'] == 'Rhg4-a'),
    (', Rhg4-b', lambda r: r['rhg4_allele'] == 'Rhg4-b'),
    (', no call', lambda r: r['rhg4_allele'] == 'no call'),
])
with open('soybean_rhg4_lines.tsv', 'w') as fh:
    fh.write('line\trhg1_type\trhg4_allele\tgrin_scn_race3\n')
    fh.writelines(f"{r['line']}\t{TYPES[r['rhg1_type']]}\t{r['rhg4_allele']}\t{rating(r)}\n" for r in lines if r['rhg1_type'] in TYPES)
PY
for f in soybean_rhg4_depth soybean_rhg4_allele; do
  LC_ALL=C sort -k1,1 -k2,2n "$f.bed" | bgzip >"$f.bed.gz"
  tabix -f -C -p bed "$f.bed.gz"
  rm "$f.bed"
done
column -t -s $'\t' soybean_rhg4_samples.tsv | cut -c1-200

echo "== Peking over Williams 82 at Rhg4"
# each of Peking's copies aligned to Williams 82's unit, and the 10 kb
#   flanks to the flanks; names in PanSN, coordinates on the whole chromosome
read -r ustart uend <unit.tsv
read -r pchrom p1 _ <copies.tsv
pend=$(tail -1 copies.tsv | cut -f3)
: >pairs.tsv
printf 'Peking\t%s:%s-%s\tWm82\t%s:%s-%s\n' "$pchrom" $((p1 - 10000)) $((p1 - 1)) "$CHR" $((ustart - 10000)) $((ustart - 1)) >>pairs.tsv
printf 'Peking\t%s:%s-%s\tWm82\t%s:%s-%s\n' "$pchrom" $((pend + 1)) $((pend + 10000)) "$CHR" $((uend + 1)) $((uend + 10000)) >>pairs.tsv
while IFS=$'\t' read -r chrom s e _; do
  printf 'Peking\t%s:%s-%s\tWm82\t%s:%s-%s\n' "$chrom" "$s" "$e" "$CHR" "$ustart" "$uend" >>pairs.tsv
done <copies.tsv
: >soybean_rhg4.paf
while IFS=$'\t' read -r _ upper _ lower; do
  samtools faidx peking8.fa "$upper" | sed "1s/.*/>Peking#1#$upper/" >tmp/upper.fa
  samtools faidx "$RHG1/ref/wm82.fa" "$lower" | sed "1s/.*/>Wm82#1#$lower/" >tmp/lower.fa
  minimap2 -c --eqx -x asm20 --secondary=no tmp/lower.fa tmp/upper.fa 2>/dev/null |
    awk -F'\t' '$11 >= 2000' |
    python3 -I -c '
import sys
sizes = dict(l.split()[:2] for l in open(sys.argv[1])) | dict(l.split()[:2] for l in open(sys.argv[2]))
for line in sys.stdin:
    f = line.rstrip("\n").split("\t")
    for i in (0, 5):
        name, span = f[i].rsplit(":", 1)
        offset = int(span.split("-")[0]) - 1
        f[i], f[i + 1] = name, sizes[name.split("#")[-1]]
        f[i + 2], f[i + 3] = str(int(f[i + 2]) + offset), str(int(f[i + 3]) + offset)
    print("\t".join(f))' peking8.fa.fai "$RHG1/ref/wm82.fa.fai" >>soybean_rhg4.paf
done <pairs.tsv
awk -F'\t' 'BEGIN { OFS = "\t" } { print $1, $2 - 1, $3, $4 }' copies.tsv | bgzip >copies_Peking.bed.gz
printf '%s\t%s\t%s\tcopy 1 of 1\n' "$CHR" $((ustart - 1)) "$uend" | bgzip >copies_Wm82.bed.gz
for f in copies_Peking copies_Wm82; do tabix -f -C -p bed "$f.bed.gz"; done
sort -k1,1 -k4,4n shmt08.gtf | bgzip >shmt08.gtf.gz
tabix -f -C -p gff shmt08.gtf.gz

echo "== config.json"
python3 -I - "$RHG1/config.json" "$CHR" <<'PY'
import copy
import json
import sys

path, chrom = sys.argv[1], sys.argv[2]
config = json.load(open(path))
asm = config['assemblies'][0]['name']
tracks = {t['trackId']: t for t in config['tracks']}
rhg1_rows = tracks['soybean_rhg1_depth']['displays'][0]['rows']
table = [l.rstrip('\n').split('\t') for l in open('soybean_rhg4_samples.tsv')]
samples = [dict(zip(table[0], s)) for s in table[1:]]
ALLELES = {'Rhg4-a': '#1b7837', 'Rhg4-b': '#bababa', 'no call': '#ffffff'}
rhg1_sheet = {l.split('\t')[0]: l.rstrip('\n').split('\t') for l in open(f"{path.rsplit('/', 1)[0]}/soybean_rhg1_rows.tsv")}

# each row's attributes, drawn as strips beside it: the Rhg1 build's type and
#   GRIN rating, and the GmSHMT08 allele
with open('soybean_rhg4_rows.tsv', 'w') as fh:
    fh.write('sample\ttype\trhg4_allele\tgrin_scn_race3\n')
    fh.writelines(f"{s['row']}\t{rhg1_sheet[s['row']][1]}\t{s['rhg4_allele']}\t{rhg1_sheet[s['row']][2]}\n" for s in samples)

# the Rhg1 rows, in their order, each labelled with its line and its Rhg1
#   copies, the allele's strip after the type's
rows = copy.deepcopy(rhg1_rows) | {'labels': {s['row']: f"{s['line']} {s['rhg1_copies']}x" for s in samples}}
rows['annotations'].insert(1, {
    'field': 'rhg4_allele',
    'scale': {'domain': list(ALLELES), 'range': list(ALLELES.values())},
    'legend': {'title': 'GmSHMT08 allele (Liu et al. 2012)'},
})
CN = tracks['soybean_rhg1_depth']['displays'][0]['encoding']['color']['scale']
new = [
    {
        'type': 'FeatureTrack',
        'trackId': 'soybean_rhg4_copies_Peking',
        'name': 'Peking: Rhg4 repeat copies',
        'assemblyNames': ['Peking'],
        'adapter': {'type': 'BedTabixAdapter', 'uri': 'rhg4/copies_Peking.bed.gz', 'csi': True},
    },
    {
        'type': 'FeatureTrack',
        'trackId': 'soybean_rhg4_copies_Wm82',
        'name': 'Williams 82: Rhg4 repeat unit',
        'assemblyNames': [asm],
        'adapter': {'type': 'BedTabixAdapter', 'uri': 'rhg4/copies_Wm82.bed.gz', 'csi': True},
    },
    {
        'type': 'FeatureTrack',
        'trackId': 'soybean_rhg4_genes',
        'name': 'RefSeq genes around Rhg4 (GmSHMT08 is SHMT)',
        'assemblyNames': [asm],
        'adapter': {'type': 'GtfTabixAdapter', 'uri': 'rhg4/shmt08.gtf.gz', 'csi': True},
    },
    {
        'type': 'SyntenyTrack',
        'trackId': 'soybean_rhg4_lanes',
        'name': 'Peking over Williams 82 at Rhg4 (minimap2)',
        'assemblyNames': ['Peking', asm],
        'adapter': {
            'type': 'PAFAdapter',
            'uri': 'rhg4/soybean_rhg4.paf',
            'assemblyNames': ['Peking', asm],
            'assemblyNameToPanSN': {'Peking': 'Peking#1', asm: 'Wm82#1'},
        },
    },
    {
        'type': 'FeatureTrack',
        'trackId': 'soybean_rhg4_depth',
        'name': 'Rhg4 copy number from read depth, in the Rhg1 rows\' order (noisy); labels: line and Rhg1 copies',
        'assemblyNames': [asm],
        'adapter': {'type': 'BedTabixAdapter', 'uri': 'rhg4/soybean_rhg4_depth.bed.gz', 'csi': True,
                    'samplesTsvLocation': {'uri': 'rhg4/soybean_rhg4_rows.tsv'}},
        'displays': [{
            'type': 'LinearMultiRowFeatureDisplay',
            'rows': rows,
            'encoding': {'color': {'field': 'cn', 'scale': CN, 'legend': {'title': 'Rhg4 copies (read depth)'}}},
        }],
    },
    {
        'type': 'FeatureTrack',
        'trackId': 'soybean_rhg4_allele',
        'name': 'GmSHMT08 allele from reads at P130R and N358Y (Liu et al. 2012), in the Rhg1 rows\' order',
        'assemblyNames': [asm],
        'adapter': {'type': 'BedTabixAdapter', 'uri': 'rhg4/soybean_rhg4_allele.bed.gz', 'csi': True,
                    'samplesTsvLocation': {'uri': 'rhg4/soybean_rhg4_rows.tsv'}},
        'displays': [{
            'type': 'LinearMultiRowFeatureDisplay',
            'rows': rows,
            'encoding': {'color': {'field': 'allele', 'scale': {'type': 'ordinal', 'domain': list(ALLELES), 'range': list(ALLELES.values())},
                                   'legend': {'title': 'GmSHMT08 allele'}}},
        }],
    },
]
ids = {t['trackId'] for t in new}
config['tracks'] = [t for t in config['tracks'] if t['trackId'] not in ids] + new
with open(path, 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
PY

echo "Wrote $(pwd)/soybean_rhg4_samples.tsv, soybean_rhg4_depth.bed.gz, soybean_rhg4_allele.bed.gz, soybean_rhg4.paf and the tracks in $RHG1/config.json"
