#!/usr/bin/env bash
#
# Soybean Rhg1, the cyst-nematode resistance locus whose copy number of a 31.2
# kb repeat sets resistance (Cook et al. 2012, Science; Cook et al. 2014; Lee et
# al. 2015, Figure 1), drawn two ways:
#
#   - lanes: Jack, Peking and Williams 82 (Wm82.a4) at the array, each cut to
#     its array +-10 kb at one scale, each aligned to the lane under it, each
#     copy of the repeat a "copy n of N" box with the repeat's four genes placed
#     on it through the copy's alignment to Williams 82's unit
#   - rows: the repeat's copy number in each resequenced line, from read depth
#     against the whole Williams 82 genome, one row per line sorted by its
#     rounded copy number, then its type, then its name; each kilobase of the
#     unit +-2 kb coloured by its own copy number, and a column beside the
#     labels colouring each line's type
#
# The unit is Williams 82's single copy, NC_038254.2:1,630,829-1,662,049
# (31,221 bp): it starts at the base Lee et al. 2015 give as the repeat's first
# (1,632,225 on Glyma1.01's chromosome 18), and Peking's copies abut with that
# period. It holds GmAAT, GmSNAP18 (alpha-SNAP), PLAC8 and WI12
# (Glyma.18G022400-022700; Glyma18g02580-02610 in Cook et al. 2012) and the
# 3' part of Glyma.18G022300.
#
# Read depth follows Lee et al. 2015: a line's copy number is the reads in the
# unit over the reads in each of the six unit-sized windows beside it (three
# each side), here the median of the six ratios. The first SPOTS read pairs of
# a run (PANEL_SPOTS for a line Lee et al. 2015 give no read-depth count) are
# aligned in two passes: to Williams 82's chromosome 18 around Rhg1, which
# keeps the reads that could be from the locus, then to the whole genome, so a
# read from a homeolog lands on its homeolog. Every primary alignment counts, MAPQ 0
# included: the reference holds one copy of the unit, so a read's MAPQ there
# says nothing about the array, and MAPQ >= 20 is reported beside it.
#
# A line's type comes from two marks every copy carries:
#   - RAC, the Rhg1 alpha-SNAP copia retrotransposon, 4.77 kb in GmSNAP18's
#     first intron about 396 bp past the start codon, in Peking-type copies
#     (Bayless et al. 2019, Plant Direct). Peking's assembled copies hold it
#     between 189 bp LTRs inside an AAGTA target-site duplication. A read
#     crossing into it clips at its site, whether minimap2 makes the locus or
#     one of the element's relatives elsewhere the primary alignment.
#   - the alpha-SNAP's own codons where Peking's copies (the low-copy, LC,
#     variant) and Jack's (the high-copy, HC, from PI 88788) differ from
#     Williams 82 (Cook et al. 2014; Bayless et al. 2019), found by aligning
#     the assembled copies to the unit: SITES. Each read over them counts for
#     the one copy type its bases fit.
# A line of two or more copies is Peking-type with MIN_RAC or more reads
# clipping at RAC's site; else unknown where the reads at RAC's site and the
# alpha-SNAP sites number under MIN_EVIDENCE; PI 88788-type with two or more
# HC reads outnumbering the LC ones; "N copies, RAC not seen" with no RAC read,
# since Peking-like alpha-SNAP variants without RAC were not Peking-type
# (Bayless et al. 2019); and unknown with one RAC read and no HC majority.
# Where Williams 82's alpha-SNAP is 30% or more of the reads, the type names
# how many copies are Williams 82-type, as Lee et al. 2015 found in PI 438489 B.
#
# The panel is every line of Valliyodan et al. 2016 (PRJNA289660), Cook et al.
# 2014 (PRJNA243933) and Lee et al. 2015 (PRJNA274295), one run per line, and
# the runs in EXTRA_RUNS. Reads stream from the SRA and only those near Rhg1
# are kept. The reads of all runs align to the whole genome once, into
# rhg1_reads.bam, each named by its run.
#
# Requires: curl, unzip, python3, samtools, bgzip and tabix (htslib), minimap2,
#           datasets (NCBI), fastq-dump (sra-tools)
# Usage:    bash build_soybean_cn_locus.sh [outdir]
#
# Your own lanes: edit LANES, top to bottom, Williams 82 last. Your own panel:
# edit PROJECTS and EXTRA_RUNS.
#
# Rhg1 methylation by copy number (Cook et al. 2014) was declined: no public
# per-line bisulfite data.

set -euo pipefail

for tool in curl unzip python3 samtools bgzip tabix minimap2 datasets fastq-dump; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

OUT="${1:-soybean_cn_locus}"
THREADS="${THREADS:-2}"
JOBS="${JOBS:-8}"
SPOTS="${SPOTS:-20000000}"
PANEL_SPOTS="${PANEL_SPOTS:-8000000}"
mkdir -p "$OUT"/{chroms,pieces,genes,ref,bins,tmp}
cd "$OUT"

ACC=GCF_000004515.6
CHR=NC_038254.2
UNIT_START=1630829
UNIT_END=1662049
BAIT_START=1400001
BAIT_END=1900000
BAIT=$CHR:$BAIT_START-$BAIT_END
MIN_RAC=2
MIN_EVIDENCE=6

LANES=$(
  cat <<EOF
Jack	Jack (Gmax-GtJack-RS1), 3 of ~11 copies assembled	GCA_033623075.1	18
Peking	Peking (PI 548402, Peking v3.01)	GCA_046254555.1	18
Wm82	Williams 82 (Wm82.a4)	$ACC	18
EOF
)

PROJECTS=$(
  cat <<EOF
PRJNA289660	Valliyodan 2016
PRJNA243933	Cook 2014
PRJNA274295	Lee 2015
EOF
)

EXTRA_RUNS=$(
  cat <<EOF
SRR4253029	PRJNA343259	Williams 82
SRR8148301	PRJNA503613	Jack
EOF
)

# Lee et al. 2015's copy numbers, Table S1, for the lines of this panel: the
#   accession, its cultivar name, the count from read depth (WGS; Williams
#   82's and Peking's from Cook et al. 2012) and the count from qPCR of
#   GmSNAP18. Its read depth is from the PRJNA274295 runs, so a run of that
#   project checks the arithmetic, not the method; qPCR is independent of
#   every run here. PI 427136 and PI 518751, single copies in its read depth,
#   are from its text.
LEE2015=$(
  cat <<EOF
PI 209332		9.8	10.3
PI 404166			2.9
PI 404198 B			3.8
PI 417091			5.7
PI 427136		1	
PI 437654		2.9	3.6
PI 437655			5.6
PI 437679			3.2
PI 437690			3.4
PI 437725			2.3
PI 438489 B		1.6	1.9
PI 461509		6.0	6.7
PI 467312			6.2
PI 467327		3.1	3.6
PI 467332		6.3	5.0
PI 468915			2.4
PI 495017 C			6.5
PI 518671	Williams 82	1	
PI 518751		1	
PI 548316	Cloud	6.9	6.2
PI 548402	Peking	3	2.8
PI 567336 B			2.5
PI 567516 C			2.2
PI 87631-1		6.2	6.0
PI 88788		9.4	8.2
PI 89008		4.2	5.0
PI 89772		3.0	3.7
PI 90763		2.9	2.9
PI 92720		7.0	7.2
LD10-30036		10.6	
EOF
)

# runs whose reads match another line than the one they were deposited as:
#   run, line as deposited, line the reads match (Lee et al. 2015)
SWAPPED=$(
  cat <<EOF
SRR1784858	PI 467327	PI 467332
SRR1784857	PI 467332	PI 467327
EOF
)

# runs whose reads disagree with every other record of their line: run and
#   note
DISCORDANT=$(
  cat <<EOF
SRR2163383	reads single copy, but SoySNP50K's PI 597387 carries PI 88788's haplotype at all ten of Lee et al. 2015's Fig. 6 SNPs and Patil et al. 2019 Table S4 gives 9.1 rhg1 copies; BioSample SAMN03856931 names PI 597387
EOF
)

# the alpha-SNAP's bases on NC_038254.2 that tell its copies apart: Williams
#   82's, the high-copy (HC) variant's in Jack, the low-copy (LC) variant's in
#   Peking, and the codon change
SITES=$(
  cat <<EOF
1641812	C	A	C	Q203K
1641829	C	C	G	D208E
1643572	G	C	T	D286H, D286Y
EOF
)

# Shi et al. 2015's KASP markers (BMC Genomics 16:314): chromosome, base,
#   name and note, each placed where its Table 3 primers anneal to Wm82.a4,
#   the base after the allele-specific primers' shared part: GSM383 at
#   GmSNAP18's D208E (exon 6 of RefSeq's NM_001255130.2), GSM381 at the 3 bp
#   insertion both resistant types carry after 1,643,576 (exon 9, the last;
#   GGC in PI 209332's reads, GGT in Peking's) and GSM191 at
#   GmSHMT08's P130R. Its Table 1 coordinates, on Gmax_275_v2.0 (Wm82.a2),
#   sit 1,830 or 1,831 bp (Rhg1) and 6 bp (Rhg4) from these. Its text puts
#   GSM381 in the sixth exon and GSM383 in the last, the reverse of its
#   primers and its own coordinates.
KASP=$(
  cat <<EOF
NC_038254.2	1641829	GSM383	Shi et al. 2015 KASP marker for Rhg1: C in Williams 82 and PI 88788-type copies, G in Peking-type copies; D208E of GmSNAP18, exon 6. Gm18:1643660 on Wm82.a2, placed here by its primers
NC_038254.2	1643577	GSM381	Shi et al. 2015 KASP marker for Rhg1: T in Williams 82, G in both resistant types, the first base of the 3 bp insertion after 1643576 in GmSNAP18's last exon. Gm18:1645407 on Wm82.a2, placed here by its primers
NC_038244.2	8361154	GSM191	Shi et al. 2015 KASP marker for Rhg4: C in Williams 82, G in the resistant allele; P130R of GmSHMT08 (Liu et al. 2012). Gm08:8361148 on Wm82.a2, placed here by its primers
EOF
)

# a chromosome of an NCBI assembly as FASTA, named as GenBank or RefSeq names it
fetch_chrom() { # accession chromosome out.fa
  [ -s "$3.fai" ] && return
  local seq
  seq=$(datasets summary genome accession "$1" --report sequence --as-json-lines |
    python3 -I -c '
import json, sys
names = [
    d.get("refseq_accession") if sys.argv[2].startswith("GCF") else d["genbank_accession"]
    for d in map(json.loads, sys.stdin)
    if d.get("role") == "assembled-molecule" and d.get("chr_name") == sys.argv[1]
]
print(*names[:1])' "$2" "$1")
  [ -n "$seq" ] || {
    echo "error: $1 has no chromosome named $2" >&2
    exit 1
  }
  curl -fsS --retry 5 -o "$3.part" \
    "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=$seq&rettype=fasta&retmode=text"
  mv "$3.part" "$3"
  samtools faidx "$3"
}

echo "== each lane's chromosome 18, Williams 82's RefSeq genes and whole genome"
while IFS=$'\t' read -r code _ acc chrom; do
  fetch_chrom "$acc" "$chrom" "chroms/$code.fa"
done <<<"$LANES"
if [ ! -s refseq.gtf ]; then
  datasets download genome accession "$ACC" --include gtf --filename ref/gtf.zip
  unzip -p ref/gtf.zip "ncbi_dataset/data/$ACC/genomic.gtf" |
    awk -F'\t' -v c="$CHR" '$1 == c' >refseq.gtf
  rm ref/gtf.zip
fi
if [ ! -s ref/wm82.mmi ]; then
  datasets download genome accession "$ACC" --include genome --filename ref/wm82.zip
  unzip -p ref/wm82.zip "ncbi_dataset/data/$ACC/*.fna" >ref/wm82.fa
  rm ref/wm82.zip
  samtools faidx ref/wm82.fa
  samtools faidx ref/wm82.fa "$BAIT" >ref/bait.fa
  minimap2 -x sr -d ref/bait.mmi ref/bait.fa 2>/dev/null
  minimap2 -t "$THREADS" -x sr -d ref/wm82.mmi ref/wm82.fa 2>/dev/null
fi

echo "== the unit's copies in each lane, with its genes placed on each"
samtools faidx chroms/Wm82.fa "$CHR:$UNIT_START-$UNIT_END" >unit.fa
: >lanes.tsv
while IFS=$'\t' read -r code _; do
  # -N and -p keep the secondary alignments, which are the copies after the
  #   first; asm20 chains a copy across an insertion the unit lacks
  minimap2 -t "$THREADS" -c --eqx -x asm20 -N 50 -p 0.1 "chroms/$code.fa" unit.fa 2>/dev/null >"pieces/$code.unit.paf"
  printf '%s\t%s\n' "$code" "pieces/$code.unit.paf" >>lanes.tsv
done <<<"$LANES"

# A copy is an alignment of 90% or more of the unit within 300 kb of the first.
# Each gene's representative RefSeq transcript (its longest) is placed on a
# copy base by base through the copy's alignment, and each stretch of 1 kb or
# more the copy holds and the unit lacks is an insertion feature.
python3 -I - refseq.gtf "$UNIT_START" "$UNIT_END" lanes.tsv <<'PY'
import re
import sys

gtf, ustart, uend, lanes = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
GENES = {
    'LOC100815694': ('GmAAT', 'Glyma.18G022400', 'Glyma18g02580', 'amino acid transporter'),
    'SNAP18': ('GmSNAP18', 'Glyma.18G022500', 'Glyma18g02590', 'alpha-SNAP'),
    'LOC100778099': ('PLAC8', 'Glyma.18G022600', 'Glyma18g02600', 'PLAC8 domain protein'),
    'WI12': ('WI12', 'Glyma.18G022700', 'Glyma18g02610', 'wound-inducible protein 12'),
}

transcripts = {}
for line in open(gtf):
    f = line.rstrip('\n').split('\t')
    if f[2] in ('exon', 'CDS'):
        attrs = dict(re.findall(r'(\w+) "([^"]*)"', f[8]))
        if attrs['gene_id'] in GENES:
            t = transcripts.setdefault(attrs['transcript_id'], {'gene': attrs['gene_id'], 'strand': f[6], 'exon': [], 'CDS': []})
            t[f[2]].append((int(f[3]) - ustart, int(f[4]) - ustart, f[7]))
longest = {}
for t in transcripts.values():
    span = max(e for _, e, _ in t['exon']) - min(s for s, _, _ in t['exon'])
    if t['gene'] not in longest or span > longest[t['gene']][0]:
        longest[t['gene']] = (span, t)


def runs(f):
    """each aligned run of the copy as (unit start, copy start, length, strand)"""
    strand, q, t = f[4], int(f[2]) if f[4] == '+' else int(f[3]), int(f[7])
    cigar = next(x[5:] for x in f[12:] if x.startswith('cg:Z:'))
    out, gaps = [], []
    for n, op in re.findall(r'(\d+)([MIDN=X])', cigar):
        n = int(n)
        if op in 'M=X':
            out.append((q if strand == '+' else q - n, t, n))
            q, t = q + n if strand == '+' else q - n, t + n
        elif op == 'I':
            q = q + n if strand == '+' else q - n
        else:
            if n >= 1000:
                gaps.append((t, t + n, q))
            t += n
    return out, gaps


def place(aligned, strand, q):
    """the copy's base for unit base q, or the nearest aligned one"""
    best = None
    for qs, ts, n in aligned:
        inside = qs <= q < qs + n
        off = min(max(q - qs, 0), n - 1)
        t = ts + off if strand == '+' else ts + n - 1 - off
        d = 0 if inside else min(abs(q - qs), abs(q - qs - n + 1))
        if best is None or d < best[0]:
            best = (d, t)
        if inside:
            break
    return best[1]


def intron_of(q):
    for gene, (_, t) in longest.items():
        exons = sorted((s, e) for s, e, _ in t['exon'])
        for i, ((_, a), (b, _)) in enumerate(zip(exons, exons[1:])):
            if a < q < b:
                number = i + 1 if t['strand'] == '+' else len(exons) - 1 - i
                return f', in intron {number} of {GENES[gene][0]}'
    return ''


table = open('copies.tsv', 'w')
table.write('lane\tchrom\tstart\tend\tstrand\tcopy\tof\tidentity\tlength\n')
for line in open(lanes):
    code, paf = line.split()
    hits = [f for f in (l.rstrip('\n').split('\t') for l in open(paf)) if (int(f[3]) - int(f[2])) / int(f[1]) >= 0.9]
    first = next(f for f in hits if 'tp:A:P' in f)
    near = sorted((f for f in hits if abs(int(f[7]) - int(first[7])) < 300_000), key=lambda f: int(f[7]))
    rows = []
    for i, f in enumerate(near, 1):
        chrom, start, end, strand, n = f[5], int(f[7]), int(f[8]), f[4], len(near)
        identity = 1 - next(float(x[5:]) for x in f[12:] if x.startswith('de:f:'))
        table.write(f'{code}\t{chrom}\t{start + 1}\t{end}\t{strand}\t{i}\t{n}\t{identity:.4f}\t{end - start}\n')
        copy = f'rhg1_{code}_copy{i}'
        rows.append((start + 1, 0, [chrom, 'repeat_region', start + 1, end, strand, '.',
                     f'ID={copy};Name=copy {i} of {n};Note=copy {i} of {n} of the Rhg1 repeat, {end - start} bp, {100 * identity:.1f}% identical to Williams 82 outside indels']))
        aligned, gaps = runs(f)
        for a, b, q in gaps:
            rows.append((a + 1, 1, [chrom, 'insertion', a + 1, b, strand, '.',
                         f'ID={copy}_insertion;Name={(b - a) / 1000:.1f} kb insertion;Note={b - a} bp Williams 82 lacks, after base {q} of the unit{intron_of(q)}']))
        for gene, (_, t) in longest.items():
            short, glyma, old, desc = GENES[gene]
            gstrand = t['strand'] if strand == '+' else {'+': '-', '-': '+'}[t['strand']]
            parts = []
            for kind in ('exon', 'CDS'):
                for s, e, phase in t[kind]:
                    a, b = sorted((place(aligned, strand, s), place(aligned, strand, e)))
                    parts.append((a + 1, b + 1, kind, phase))
            gs, ge = min(p[0] for p in parts), max(p[1] for p in parts)
            gid = f'{copy}_{short}'
            rows.append((gs, 2, [chrom, 'gene', gs, ge, gstrand, '.', f'ID={gid};Name={short};Note={desc}, {glyma} ({old} in Cook et al. 2012), on copy {i} of {n}']))
            rows.append((gs, 3, [chrom, 'mRNA', gs, ge, gstrand, '.', f'ID={gid}.1;Parent={gid};Name={short}']))
            rows.extend((a, 4, [chrom, kind, a, b, gstrand, phase, f'Parent={gid}.1']) for a, b, kind, phase in sorted(parts))
    with open(f'genes/{code}.gff3', 'w') as fh:
        fh.write('##gff-version 3\n')
        for _, _, (chrom, kind, a, b, strand, phase, attrs) in sorted(rows, key=lambda r: (r[0], r[1])):
            fh.write(f'{chrom}\tRhg1\t{kind}\t{a}\t{b}\t.\t{strand}\t{phase}\t{attrs}\n')
PY
for f in genes/*.gff3; do
  bgzip -f "$f"
  tabix -f -C -p gff "$f.gz"
done
column -t copies.tsv

echo "== each lane's array +-10 kb, aligned to the lane under it"
# every lane spans the widest array +-10 kb from 10 kb before its first copy,
# so all lanes draw at one scale and their first copies line up
width=$(awk -F'\t' 'NR > 1 { if (!($1 in s)) s[$1] = $3; e[$1] = $4 } END { for (l in s) if (e[l] - s[l] > w) w = e[l] - s[l]; print w + 20001 }' copies.tsv)
: >loci.tsv
while IFS=$'\t' read -r code _; do
  read -r chrom start < <(awk -F'\t' -v l="$code" '$1 == l { print $2, $3 - 10000; exit }' copies.tsv)
  printf '%s\t%s\t%s\t%s\n' "$code" "$chrom" "$start" "$((start + width - 1))" >>loci.tsv
done <<<"$LANES"
cat loci.tsv

# Each lane's flanks align to the flanks of the lane under it, and its copy n
# to copy n of the lane under it, or to that lane's last copy where it has
# fewer: three copies over one fan into it.
python3 -I - <<'PY'
rows = [line.rstrip('\n').split('\t') for line in open('copies.tsv')][1:]
lanes = list(dict.fromkeys(r[0] for r in rows))
copies = {lane: [(r[1], int(r[2]), int(r[3])) for r in rows if r[0] == lane] for lane in lanes}


def flanks(lane):
    chrom, first, last = copies[lane][0][0], copies[lane][0][1], copies[lane][-1][2]
    return [(chrom, first - 10000, first - 1), (chrom, last + 1, last + 10000)]


with open('pairs.tsv', 'w') as fh:
    for up, low in zip(lanes, lanes[1:]):
        pairs = list(zip(flanks(up), flanks(low)))
        pairs += [(c, copies[low][min(i, len(copies[low]) - 1)]) for i, c in enumerate(copies[up])]
        for (up_ref, up_start, up_end), (low_ref, low_start, low_end) in pairs:
            fh.write(f'{up}\t{up_ref}:{up_start}-{up_end}\t{low}\t{low_ref}:{low_start}-{low_end}\n')
PY
: >adjacent.paf
while IFS=$'\t' read -r up upper low lower; do
  samtools faidx "chroms/$up.fa" "$upper" | sed "1s/.*/>$up#1#$upper/" >pieces/upper.fa
  samtools faidx "chroms/$low.fa" "$lower" | sed "1s/.*/>$low#1#$lower/" >pieces/lower.fa
  # -c writes the CIGAR the view draws indels from, --eqx splits its matches
  #   from its mismatches
  minimap2 -t "$THREADS" -c --eqx -x asm20 --secondary=no pieces/lower.fa pieces/upper.fa 2>/dev/null |
    awk -F'\t' '$11 >= 2000' >>adjacent.paf
done <pairs.tsv

python3 -I - <<'PY'
import glob

sizes = {}
for fai in glob.glob('chroms/*.fa.fai'):
    code = fai.split('/')[-1].split('.')[0]
    for line in open(fai):
        seq, length = line.split('\t')[:2]
        sizes[f'{code}#1#{seq}'] = length
    with open(f'{code}.chrom.sizes', 'w') as fh:
        fh.writelines(f'{k.split("#")[-1]}\t{v}\n' for k, v in sizes.items() if k.startswith(f'{code}#'))


def whole(name):
    seq, span = name.rsplit(':', 1)
    return seq, int(span.split('-')[0]) - 1


with open('adjacent.paf') as src, open('soybean_rhg1.paf', 'w') as dst:
    for line in src:
        f = line.rstrip('\n').split('\t')
        q, qo = whole(f[0])
        t, to = whole(f[5])
        f[0], f[1], f[2], f[3] = q, sizes[q], str(int(f[2]) + qo), str(int(f[3]) + qo)
        f[5], f[6], f[7], f[8] = t, sizes[t], str(int(f[7]) + to), str(int(f[8]) + to)
        dst.write('\t'.join(f) + '\n')
PY

echo "== the panel's runs, one per line"
# the run of each line with the most bases; lines with a read-depth count in
#   Lee et al. 2015 read SPOTS pairs, the rest PANEL_SPOTS
: >runs.tsv
while IFS=$'\t' read -r project label; do
  curl -fsS --retry 5 "https://trace.ncbi.nlm.nih.gov/Traces/sra-db-be/runinfo?acc=$project" |
    python3 -I -c '
import csv, sys
by_line = {}
for r in csv.DictReader(sys.stdin):
    if r["Run"] and r["LibraryStrategy"] == "WGS":
        by_line.setdefault(r["SampleName"], []).append(r)
for line, rs in sorted(by_line.items()):
    r = max(rs, key=lambda r: int(r["bases"] or 0))
    print(r["Run"], sys.argv[1], sys.argv[2], line.replace(".", " "), sep="\t")' "$project" "$label" >>runs.tsv
done <<<"$PROJECTS"
while IFS=$'\t' read -r run project line; do
  printf '%s\t%s\t%s\t%s\n' "$run" "$project" "$project" "$line" >>runs.tsv
done <<<"$EXTRA_RUNS"
LEE2015="$LEE2015" python3 -I - "$SPOTS" "$PANEL_SPOTS" <<'PY'
import os
import re
import sys

counted = {name for line in os.environ['LEE2015'].splitlines() if line.split('\t')[2] for name in line.split('\t')[:2] if name}
rows = []
for row in open('runs.tsv'):
    f = row.rstrip('\n').split('\t')
    name = re.sub(r'^PI 0*(\d+)\s*([A-Z])?$', lambda m: f'PI {m[1]}' + (f' {m[2]}' if m[2] else ''), f[3])
    name = 'PI 548402' if name.startswith('PI 548402') else name
    rows.append((name not in counted, f + [sys.argv[1] if name in counted else sys.argv[2]]))
with open('runs.tsv', 'w') as fh:
    fh.writelines('\t'.join(f) + '\n' for _, f in sorted(rows, key=lambda r: r[0]))
PY
echo "   $(wc -l <runs.tsv) runs"

echo "== the reads near Rhg1 in each run, aligned to the whole genome"
# the retrotransposon's site on Williams 82: the unit base after which
#   Peking's copies hold it
JUNCTION=$(gzip -dc genes/Peking.gff3.gz | awk -F'\t' -v s="$UNIT_START" '$3 == "insertion" { match($9, /after base [0-9]+/); print s + substr($9, RSTART + 11, RLENGTH - 11); exit }')
# fastq-dump reads the run from the SRA a piece at a time, so -X SPOTS fetches
#   no more of it than the first SPOTS pairs; --split-spot writes each mate as
#   its own read; a read is kept if it aligns anywhere near Rhg1
fetch_reads() { # run spots
  # bash -c does not inherit it, and a killed tool's partial output would be kept
  set -euo pipefail
  local reads=bins/$1.fq.gz
  [ -s "$reads" ] && return
  fastq-dump --split-spot --stdout -X "$2" "$1" 2>/dev/null |
    minimap2 -t "$THREADS" -x sr -a --sam-hit-only ref/bait.mmi - 2>/dev/null |
    samtools fastq -F 0x900 - 2>/dev/null | gzip -1 >"$reads.part"
  mv "$reads.part" "$reads"
}
export -f fetch_reads
export THREADS
cut -f1,5 runs.tsv | xargs -P "$JOBS" -L1 bash -c 'fetch_reads "$0" "$1"'
# one alignment of every run's reads, each read named by its run; -Y keeps the
#   clipped bases of a supplementary alignment, so a read crossing from the
#   locus into an element Williams 82 lacks shows the clip whether its primary
#   alignment is the locus or one of the element's relatives elsewhere
if [ ! -s rhg1_reads.bam ]; then
  cut -f1 runs.tsv | sed 's|.*|bins/&.fq.gz|' | xargs cat |
    minimap2 -t "$THREADS" -Y -ax sr ref/wm82.mmi - 2>/dev/null |
    samtools sort -@ 2 -m 1G -T tmp/rhg1 -o rhg1_reads.bam.part -
  mv rhg1_reads.bam.part rhg1_reads.bam
  samtools index -c rhg1_reads.bam
fi

# Per run: the primary alignments starting in each kilobase, all and MAPQ >=
#   20; the fragments clipping at the retrotransposon's site (primary or
#   supplementary) and those spanning it intact; and the fragments whose bases
#   at the alpha-SNAP sites fit one copy type alone
cat >counts.py <<'PY'
import re
import sys
from collections import defaultdict

junction, sites_path = int(sys.argv[1]), sys.argv[2]
SLOP, CLIP, FLANK, MIN_QUAL = 8, 20, 20, 13
TYPES = ('Wm82', 'HC', 'LC')
sites = []
for line in open(sites_path):
    pos, *alleles = line.rstrip('\n').split('\t')[:4]
    sites.append((int(pos), dict(zip(TYPES, alleles))))
lo_site, hi_site = min(p for p, _ in sites), max(p for p, _ in sites)

bins = defaultdict(lambda: [0, 0])
clipped, spanning = set(), set()
calls = defaultdict(set)
for line in sys.stdin:
    f = line.split('\t', 11)
    qname, flag, pos, mapq, cigar = f[0], int(f[1]), int(f[3]), int(f[4]), f[5]
    if flag & 0x104:
        continue
    run, frag = qname.split('.')[0], qname.split('/')[0]
    ops = [(int(n), op) for n, op in re.findall(r'(\d+)([MIDNSHP=X])', cigar)]
    end = pos + sum(n for n, op in ops if op in 'MDN=X') - 1
    lead = ops[0][0] if ops[0][1] in 'SH' else 0
    trail = ops[-1][0] if ops[-1][1] in 'SH' else 0
    if (lead >= CLIP and abs(pos - junction) <= SLOP) or (trail >= CLIP and abs(end - junction) <= SLOP):
        clipped.add(frag)
    elif pos <= junction - FLANK and end >= junction + FLANK:
        spanning.add(frag)
    if flag & 0x800:
        continue
    b = (pos - 1) // 1000
    bins[run, b][0] += 1
    bins[run, b][1] += mapq >= 20
    if pos <= hi_site and end >= lo_site:
        seq, qual = f[9], f[10]
        fits, r, q = set(TYPES), pos, 0
        want = {p: a for p, a in sites}
        for n, op in ops:
            if op in 'M=X':
                for p, alleles in sites:
                    if r <= p < r + n:
                        i = q + p - r
                        if ord(qual[i]) - 33 >= MIN_QUAL:
                            fits &= {t for t, a in alleles.items() if a == seq[i]}
                        else:
                            fits = set()
                r, q = r + n, q + n
            elif op in 'DN':
                if any(r <= p < r + n for p in want):
                    fits = set()
                r += n
            elif op in 'IS':
                q += n
        if len(fits) == 1:
            calls[frag].add(next(iter(fits)))

for (run, b), (n0, n20) in sorted(bins.items()):
    print(run, 'bin', b, n0, n20, sep='\t')
runs = {r for r, _ in bins}
for run in sorted(runs):
    clip = sum(1 for x in clipped if x.split('.')[0] == run)
    span = sum(1 for x in spanning - clipped if x.split('.')[0] == run)
    print(run, 'junction', 'rac', clip, span, sep='\t')
    tally = dict.fromkeys(TYPES, 0)
    for frag, types in calls.items():
        if frag.split('.')[0] == run and len(types) == 1:
            tally[next(iter(types))] += 1
    print(run, 'snap', 'types', *(tally[t] for t in TYPES), sep='\t')
PY
printf '%s\n' "$SITES" | sed '/^$/d' >sites.tsv
samtools view rhg1_reads.bam "$BAIT" | python3 -I counts.py "$JUNCTION" sites.tsv >counts.tsv

echo "== GRIN-Global's ratings of each line for SCN race 3"
# descriptor NEMATCYST_3 (Cyst Nematode Race 3), every study rating it, read
#   from the open per-study accession pages
if [ ! -s grin_nematcyst3.tsv ]; then
  python3 -I - grin_nematcyst3.tsv <<'PY'
import html
import re
import sys
import urllib.request

DESCRIPTOR = 51131
SITE = 'https://npgsweb.ars-grin.gov/gringlobal'


def get(url):
    return urllib.request.urlopen(url, timeout=600).read().decode('utf-8', 'replace')


studies = dict(re.findall(r'method\.aspx\?id=(\d+)"[^>]*>([^<]*)<', get(f'{SITE}/descriptordetail.aspx?id={DESCRIPTOR}')))
with open(sys.argv[1] + '.part', 'w') as out:
    out.write('accession\tname\tvalue\tstudy\n')
    for method, study in studies.items():
        page = get(f'{SITE}/methodaccession.aspx?id1={DESCRIPTOR}&id2={method}')
        for row in re.findall(r'<tr[^>]*>(.*?)</tr>', page, re.S):
            cells = [html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', c))).strip() for c in re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)]
            if len(cells) >= 9:
                out.write(f"{cells[2]}\t{cells[3].strip(chr(39))}\t{cells[8]}\t{study.removeprefix('SOYBEAN.')}\n")
PY
  mv grin_nematcyst3.tsv.part grin_nematcyst3.tsv
fi

# A line's copy number is the median over the six flanking windows of the
# unit's reads over the window's; a bin's is its reads over the median
# window's reads per kilobase. The bins are kilobases, over the unit and 2 kb
# each side of it.
LEE2015="$LEE2015" SWAPPED="$SWAPPED" DISCORDANT="$DISCORDANT" python3 -I - "$CHR" "$UNIT_START" "$UNIT_END" "$MIN_RAC" "$MIN_EVIDENCE" <<'PY'
import os
import re
import statistics
import sys
from collections import defaultdict

chrom, ustart, uend, min_rac, min_evidence = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
lee = {}
for l in os.environ['LEE2015'].splitlines():
    accession, cultivar, wgs, qpcr = l.split('\t')
    lee[re.sub(r'[^A-Z0-9]', '', accession.upper())] = lee[re.sub(r'[^A-Z0-9]', '', (cultivar or accession).upper())] = (wgs, qpcr)
swapped = {run: (deposited, matches) for run, deposited, matches in (l.split('\t') for l in os.environ['SWAPPED'].splitlines())}
discordant = dict(l.split('\t') for l in os.environ['DISCORDANT'].splitlines())
first, last = -(-(ustart - 1) // 1000), uend // 1000 - 1
n = last - first + 1
# the six windows skip the kilobase each side that the unit only partly covers
windows = [range(first - 1 - (k + 1) * n, first - 1 - k * n) for k in range(3)]
windows += [range(last + 2 + k * n, last + 2 + (k + 1) * n) for k in range(3)]
ORDER = ['Peking', 'PI 88788', 'RAC not seen', 'unknown', 'single copy']
WM82_SHARE = 0.3


def key(name):
    return re.sub(r'[^A-Z0-9]', '', name.upper())


# a line's ratings by its accession, else by a name only one accession has
grin, by_name = defaultdict(list), defaultdict(set)
for row in list(open('grin_nematcyst3.tsv'))[1:]:
    accession, cultivar, value, study = row.rstrip('\n').split('\t')
    grin[key(accession)].append(f'{value} ({study})')
    by_name[key(cultivar)].add(key(accession))


def canonical(line):
    line = re.sub(r'^PI[ .]0*', 'PI ', line)
    return {'PI 548402a': 'Peking', 'PI 548402': 'Peking'}.get(line, line)


q0, q20 = defaultdict(dict), defaultdict(dict)
rac, snap = {}, {}
for row in open('counts.tsv'):
    run, kind, field, *v = row.rstrip('\n').split('\t')
    if kind == 'bin':
        q0[run][int(field)], q20[run][int(field)] = int(v[0]), int(v[1])
    elif kind == 'junction':
        rac[run] = (int(v[0]), int(v[1]))
    else:
        snap[run] = dict(zip(('Wm82', 'HC', 'LC'), map(int, v)))


def type_of(copies, clip, span, s):
    evidence = clip + span + sum(s.values())
    return (
        'single copy' if copies == 1
        else 'Peking' if clip >= min_rac
        else 'unknown' if evidence < min_evidence
        else 'PI 88788' if s['HC'] >= 2 and s['HC'] > s['LC']
        else 'RAC not seen' if clip == 0
        else 'unknown'
    )


# a type's Williams 82-type copies, where they are WM82_SHARE or more of the
#   alpha-SNAP reads
def detail(kind, copies, s):
    total = sum(s.values())
    wm82 = round(copies * s['Wm82'] / total) if total and s['Wm82'] >= WM82_SHARE * total else 0
    return (
        f'{copies} copies, RAC not seen' if kind == 'RAC not seen'
        else f'{kind}-type, {wm82} of {copies} copies Wm82-type' if wm82 and kind in ('Peking', 'PI 88788')
        else f'{kind}-type' if kind in ('Peking', 'PI 88788')
        else kind
    )


lines = []
for row in open('runs.tsv'):
    run, project, label, line, spots = row.rstrip('\n').split('\t')
    if run not in q0:
        continue
    counts = q0[run]
    unit = sum(counts.get(b, 0) for b in range(first, last + 1))
    sums = [sum(counts.get(b, 0) for b in w) for w in windows]
    ratios = [unit / max(s, 1) for s in sums]
    cn = statistics.median(ratios)
    cn20 = statistics.median(sum(q20[run].get(b, 0) for b in range(first, last + 1)) / max(sum(q20[run].get(b, 0) for b in w), 1) for w in windows)
    per_kb = statistics.median(sums) / n
    copies = max(1, round(cn))
    clip, span = rac.get(run, (0, 0))
    s = snap.get(run, {'Wm82': 0, 'HC': 0, 'LC': 0})
    kind = type_of(copies, clip, span, s)
    name = canonical(line)
    deposited, matches = swapped.get(run, (name, name))
    note = f'{deposited} as deposited; reads match {matches} (Lee et al. 2015)' if matches != deposited else discordant.get(run, '')
    wgs, qpcr = lee.get(key(matches), ('', ''))
    accession = 'PI 548402' if name == 'Peking' else name
    names = by_name.get(key(accession), set())
    rating = grin.get(key(accession)) or (grin.get(next(iter(names))) if len(names) == 1 else None) or []
    lines.append({
        'row': f'{line} ({label})', 'line': name, 'run': run, 'project': project, 'spots': spots,
        'cn': cn, 'copies': copies, 'cn_low': min(ratios), 'cn_high': max(ratios), 'cn_mapq20': cn20,
        'rac_reads': clip, 'intact_reads': span, 'rac_share': clip / (clip + span) if clip + span else '',
        'snap_wm82': s['Wm82'], 'snap_hc': s['HC'], 'snap_lc': s['LC'],
        'type': detail(kind, copies, s), 'strip': kind,
        'lee2015_wgs': wgs, 'lee2015_wgs_runs': ('these runs' if project == 'PRJNA274295' else 'other runs') if wgs else '',
        'lee2015_qpcr': qpcr, 'grin_scn_race3': '; '.join(dict.fromkeys(rating)),
        'note': note, 'reads_per_kb': per_kb,
        'bins': {b: counts.get(b, 0) / max(per_kb, 1e-9) for b in range(first - 3, last + 4)},
    })
lines.sort(key=lambda r: (-r['copies'], ORDER.index(r['strip']), r['line'], r['run']))
columns = ['row', 'line', 'run', 'project', 'spots', 'cn', 'copies', 'cn_low', 'cn_high', 'cn_mapq20', 'rac_reads', 'intact_reads',
           'rac_share', 'snap_wm82', 'snap_hc', 'snap_lc', 'type', 'strip', 'lee2015_wgs', 'lee2015_wgs_runs', 'lee2015_qpcr', 'grin_scn_race3', 'note', 'reads_per_kb']
with open('soybean_rhg1_samples.tsv', 'w') as fh:
    fh.write('\t'.join(columns) + '\n')
    for r in lines:
        fh.write('\t'.join(f'{r[c]:.2f}' if isinstance(r[c], float) else str(r[c]) for c in columns) + '\n')
with open('soybean_rhg1_depth.bed', 'w') as bed:
    bed.write('#chrom\tstart\tend\tname\tsample\tcn\n')
    for r in lines:
        for b, v in r['bins'].items():
            bed.write(f'{chrom}\t{b * 1000}\t{(b + 1) * 1000}\t{v:.1f}\t{r["row"]}\t{v:.2f}\n')
with open('soybean_rhg1_copies.bed', 'w') as bed:
    bed.write('#chrom\tstart\tend\tname\tsample\tcn\tcn_reads\ttype\n')
    for r in lines:
        bed.write(f'{chrom}\t{ustart - 1}\t{uend}\t{r["copies"]} copies\t{r["row"]}\t{r["copies"]}\t{r["cn"]:.2f}\t{r["type"]}\n')

for field, kind in (('lee2015_qpcr', 'qPCR'), ('lee2015_wgs', 'read depth')):
    for runs in ('these runs', 'other runs', ''):
        compared = [r for r in lines if r[field] and (field == 'lee2015_qpcr' or r['lee2015_wgs_runs'] == runs)]
        if field == 'lee2015_qpcr' and runs or not compared or field == 'lee2015_wgs' and not runs:
            continue
        close = [r for r in compared if abs(r['cn'] - float(r[field])) <= 0.5]
        print(f"   Lee et al. 2015 {kind}{f' ({runs})' if runs else ''}: {len(close)} of {len(compared)} runs within 0.5")
        for r in compared:
            if r not in close:
                print(f"     {r['line']} ({r['run']}): {r['cn']:.2f} against {r[field]}")
print('   ' + ', '.join(f'{k}: {sum(r["strip"] == k for r in lines)}' for k in ORDER))
PY
for f in soybean_rhg1_depth soybean_rhg1_copies; do
  LC_ALL=C sort -k1,1 -k2,2n "$f.bed" | bgzip >"$f.bed.gz"
  tabix -f -C -p bed "$f.bed.gz"
  rm "$f.bed"
done
printf '%s\n' "$KASP" | awk -F'\t' 'BEGIN { OFS = "\t" } { print $1, $2 - 1, $2, $3, 0, ".", $4 }' |
  LC_ALL=C sort -k1,1 -k2,2n | bgzip >soybean_scn_kasp.bed.gz
tabix -f -C -p bed soybean_scn_kasp.bed.gz
column -t -s $'\t' soybean_rhg1_samples.tsv | cut -c1-220

echo "== config.json"
curl -fsSL "https://jbrowse.org/hubs/genark/GCF/000/004/515/$ACC/config.json" >genark.config.json
LANES="$LANES" python3 -I - "$ACC" <<'PY'
import csv
import json
import os
import re
import sys

acc = sys.argv[1]
hub = json.load(open('genark.config.json'))
lanes = [line.split('\t') for line in os.environ['LANES'].splitlines()]
names = [acc if code == 'Wm82' else code for code, *_ in lanes]
samples = list(csv.DictReader(open('soybean_rhg1_samples.tsv'), delimiter='\t'))


TYPES = {
    'Peking': '#2166ac',
    'PI 88788': '#762a83',
    'RAC not seen': '#92c5de',
    'unknown': '#bdbdbd',
    'single copy': '#f0f0f0',
}
RATINGS = {
    'Resistant': '#1a9850',
    'Moderately Resistant': '#a6d96a',
    'Moderately Susceptible': '#fdae61',
    'Susceptible': '#d73027',
}
CN = {
    'type': 'threshold',
    'domain': [1.5, 2.5, 3.5, 5.5, 7.5, 9.5],
    'range': ['#f0f0f0', '#fee391', '#fec44f', '#fe9929', '#d95f0e', '#993404', '#4d1a02'],
    'names': ['1', '2', '3', '4 to 5', '6 to 7', '8 to 9', '10 or more'],
}


# a label on Jack and the lines with a count in Lee et al. 2015, its qPCR's
#   where it has one, else its read depth's; * marks a run whose reads match
#   another line than the one deposited (the note says which)
def label(s):
    lee = s['lee2015_qpcr'] or s['lee2015_wgs']
    swapped = '*' if 'reads match' in s['note'] else ''
    return f'{float(s["cn"]):.1f} {s["line"]}{swapped}' + (f' ({lee})' if lee else '') if lee or s['line'] == 'Jack' else ''


# each row's attributes, drawn as strips beside it: its type and GRIN's
#   commonest race 3 rating
def rating(s):
    values = re.findall(r'((?:Moderately )?(?:Resistant|Susceptible))', s['grin_scn_race3'])
    return max(dict.fromkeys(values), key=values.count) if values else ''


with open('soybean_rhg1_rows.tsv', 'w') as fh:
    fh.write('sample\ttype\tgrin_scn_race3\n')
    fh.writelines(f"{s['row']}\t{s['strip']}\t{rating(s)}\n" for s in samples)


# the single-copy rows drawn: Williams 82 and those GRIN rates resistant or
#   moderately resistant to race 3, the exceptions a single copy should not
#   give; the rest are hidden, listed in rows.hidden
def shown_single(s):
    return s['line'] == 'Williams 82' or 'Resistant' in s['grin_scn_race3']


hidden = [s['row'] for s in samples if s['strip'] == 'single copy' and not shown_single(s)]


def rows_display(title):
    return {
        'type': 'LinearMultiRowFeatureDisplay',
        'rows': {
            'field': 'sample',
            'sort': [s['row'] for s in samples],
            'hidden': hidden,
            'labels': {s['row']: label(s) for s in samples},
            'annotations': [
                {
                    'field': 'type',
                    'scale': {'domain': list(TYPES), 'range': list(TYPES.values())},
                    'legend': {'title': 'Type (RAC, alpha-SNAP)'},
                },
                {
                    'field': 'grin_scn_race3',
                    'scale': {'domain': list(RATINGS), 'range': list(RATINGS.values())},
                    'legend': {'title': 'GRIN SCN race 3'},
                },
            ],
        },
        'encoding': {'color': {'field': 'cn', 'scale': CN, 'legend': {'title': title}}},
    }


config = {
    'assemblies': [
        hub['assemblies'][0],
        *[
            {
                'name': code,
                'displayName': name,
                'sequence': {
                    'type': 'ReferenceSequenceTrack',
                    'trackId': f'{code}-ReferenceSequenceTrack',
                    'adapter': {'type': 'ChromSizesAdapter', 'uri': f'{code}.chrom.sizes'},
                },
            }
            for code, name, *_ in lanes
            if code != 'Wm82'
        ],
    ],
    'tracks': [
        *[
            {
                'type': 'FeatureTrack',
                'trackId': f'soybean_rhg1_copies_{code}',
                'name': f'{name.split(" (")[0]}: Rhg1 repeat copies and their genes',
                'assemblyNames': [asm],
                'adapter': {'type': 'Gff3TabixAdapter', 'uri': f'genes/{code}.gff3.gz', 'csi': True},
            }
            for (code, name, *_), asm in zip(lanes, names)
        ],
        {
            'type': 'SyntenyTrack',
            'trackId': 'soybean_rhg1_lanes',
            'name': 'Soybean assemblies at Rhg1, each aligned to the next (minimap2)',
            'assemblyNames': names,
            'adapter': {
                'type': 'PAFAdapter',
                'uri': 'soybean_rhg1.paf',
                'assemblyNames': names,
                'assemblyNameToPanSN': {asm: f'{code}#1' for (code, *_), asm in zip(lanes, names)},
            },
        },
        {
            'type': 'FeatureTrack',
            'trackId': 'soybean_scn_kasp',
            'name': 'KASP markers for Rhg1 and Rhg4 (Shi et al. 2015), placed by their primers',
            'assemblyNames': [acc],
            'adapter': {'type': 'BedTabixAdapter', 'uri': 'soybean_scn_kasp.bed.gz', 'csi': True,
                        'columnNames': ['chrom', 'start', 'end', 'name', 'score', 'strand', 'note']},
        },
        {
            'type': 'FeatureTrack',
            'trackId': 'soybean_rhg1_depth',
            'name': f'Rhg1 copy number from read depth, one row per resequenced line ({len(hidden)} single-copy rows hidden)',
            'assemblyNames': [acc],
            'adapter': {'type': 'BedTabixAdapter', 'uri': 'soybean_rhg1_depth.bed.gz', 'csi': True, 'samplesTsvLocation': {'uri': 'soybean_rhg1_rows.tsv'}},
            'displays': [rows_display('Copies (read depth)')],
        },
        {
            'type': 'FeatureTrack',
            'trackId': 'soybean_rhg1_copy_number',
            'name': f'Rhg1 copy number, rounded, one bar per resequenced line ({len(hidden)} single-copy rows hidden)',
            'assemblyNames': [acc],
            'adapter': {'type': 'BedTabixAdapter', 'uri': 'soybean_rhg1_copies.bed.gz', 'csi': True, 'samplesTsvLocation': {'uri': 'soybean_rhg1_rows.tsv'}},
            'displays': [rows_display('Copies (rounded)')],
        },
    ],
}
with open('config.json', 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
PY

echo "Wrote $(pwd)/soybean_rhg1.paf, genes/*.gff3.gz, copies.tsv, rhg1_reads.bam, soybean_rhg1_depth.bed.gz, soybean_rhg1_copies.bed.gz, soybean_rhg1_samples.tsv and config.json"
