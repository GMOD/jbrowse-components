#!/usr/bin/env bash
#
# Soybean Rhg1 in the USDA collection: the SoySNP50K genotypes of Song et al.
# 2015 (G3, 10.1534/g3.115.019000) over 1 Mb each side of the Rhg1 repeat,
# with the scans Lee et al. 2015 (Mol Ecol, 10.1111/mec.13138) drew there.
# Run after build_soybean_cn_locus.sh, on its output folder: this writes into
# <rhg1 outdir>/chip and adds its tracks to <rhg1 outdir>/config.json.
#
#   - a genotype matrix of ROWS accessions, one equal-width column per SNP:
#     every accession the resequenced panel shares with the chip and the
#     rest drawn at random (seed SEED), rows ordered by a UPGMA tree of their
#     genotypes over Lee et al. 2015's S2 block, the ten chip SNPs of its Fig.
#     6 and the chip SNPs between them; each row coloured G. max or G. soja by
#     Song et al. 2015 Table S1, beside its alleles at the ten SNPs as one of
#     Fig. 6's four named haplotypes, the RAC SNP of Bayless et al. 2019 and
#     GRIN's SCN race 3 rating. The haplotypes are read from the same chip
#     calls Lee et al. 2015 clustered, so they check consistency with its
#     Table S3, not reproduce it
#   - Tajima's D in windows of D_SNPS SNPs, D_STEP apart, as Lee et al. 2015
#     computed it for Fig. 4a: over the accessions of Song et al. 2015 Table
#     S1, each accession one haploid sequence; each window's P from
#     REPLICATES neutral coalescent trees of as many sequences with D_SNPS
#     segregating sites (msprime, as Lee et al. 2015 used ms), one-sided for
#     a high D, then a Benjamini-Hochberg false discovery rate over the
#     genome's windows. Fig. 4a is not reproduced: the S2 block's windows
#     pass the FDR, but so do most of the genome's, and the block's highest
#     D sits far below the genome's top 5%. The log prints the same for pi
#     per SNP and for G. soja alone
#   - Weir and Cockerham's Fst at each SNP between single- and multi-copy
#     accessions (vcftools), as Lee et al. 2015 Fig. 4b compared lines typed
#     by experiment: here by this panel's read depth, else by Lee et al. 2015
#     Table S1's junction PCR
#   - r2 between every pair of SNPs over the same accessions (PLINK 1.9):
#     Lee et al. 2015 Fig. 4b's triangle
#
# The VCF is SoyBase's Wm82.gnm4 remapping of the SoySNP50K calls (Wm82.a4,
# GCF_000004515.6; its chromosomes renamed here to RefSeq's by length). It
# holds 20,087 samples; the scans use the 19,280 that Song et al. 2015 Table
# S1 lists with a subcollection (G. max or G. soja), leaving out the cultivars
# merged in later. Lee et al. 2015 used 19,548 accessions, and 46 single- and
# 48 multi-copy lines for Fst.
#
# Chip signatures over-call rhg1-a: only 299 of the 705 accessions with the
# rhg1-a SoySNP50K signature carry RAC by its SNP, ss715606985 (Bayless et al.
# 2019, Plant Direct, 10.1002/pld3.164). That SNP sits on chromosome 10 of
# Williams 82, inside a relative of RAC.
#
# Requires: curl, python3 (msprime), bcftools (with its fill-tags plugin),
#           bgzip and tabix (htslib), vcftools, plink (1.9), bedGraphToBigWig
# Usage:    bash build_soybean_rhg1_chip.sh <rhg1 outdir>

set -euo pipefail

for tool in curl python3 bcftools bgzip tabix vcftools plink bedGraphToBigWig; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
python3 -c 'import msprime' 2>/dev/null || {
  echo "error: python3 has no 'msprime' package" >&2
  exit 1
}

RHG1=$(cd "${1:?usage: build_soybean_rhg1_chip.sh <rhg1 outdir>}" && pwd)
OUT=$RHG1/chip
mkdir -p "$OUT"/{src,tmp}
cd "$OUT"

CHR=NC_038254.2
REGION=$CHR:630829-2662049
D_SNPS=10
D_STEP=5
REPLICATES=10000
FDR=0.05
ROWS=1500
SEED=1
SOYBASE=https://data.soybase.org/Glycine/max/diversity/Wm82.gnm4.div.Song_Hyten_2015
PMC=https://pmc-oa-opendata.s3.amazonaws.com
RAC_SNP=ss715606985
# Lee et al. 2015 Fig. 6: the S2 block's ten SNPs, by chip id (their Glyma1.01
#   positions, 1,620,585 to 1,712,832, are the chip's Wm82.a1 positions), and
#   the alleles of its four named clusters, read off the figure, as cluster
#   (Table S3), accessions, copies and alleles in the order of the ids
S2_SNPS=ss715629217,ss715629233,ss715629248,ss715629264,ss715629273,ss715629280,ss715629286,ss715629288,ss715629291,ss715629296
LEE_FIG6=$(
  cat <<EOF
81	160	4 to 10	CCCGGGCTAC
1	707	2 or 3	CCCAGGTCAC
87	886	1	TCTGGGCTAC
15	4893	1	TCCAAATCGT
EOF
)

echo "== the SoySNP50K calls, Song et al. 2015 Table S1 and Lee et al. 2015 Tables S1 and S3"
[ -s src/Song2015_TableS1.xlsx ] || curl -fsS --retry 5 -o src/Song2015_TableS1.xlsx "$PMC/PMC4592982.1/supp_g3.115.019000_TableS1.xlsx"
[ -s src/Lee2015_TableS1.xlsx ] || curl -fsS --retry 5 -o src/Lee2015_TableS1.xlsx "$PMC/PMC4413360.1/mec0024-1774-sd2.xlsx"
[ -s src/Lee2015_TableS3.xlsx ] || curl -fsS --retry 5 -o src/Lee2015_TableS3.xlsx "$PMC/PMC4413360.1/mec0024-1774-sd3.xlsx"
if [ ! -s snp50k.vcf.gz ]; then
  [ -s src/snp50k.gnm4.vcf.gz ] || curl -fsS --retry 5 -o src/snp50k.gnm4.vcf.gz "$SOYBASE/glyma.Wm82.gnm4.div.Song_Hyten_2015.vcf.gz"
  # each chip chromosome's RefSeq name, the one of the same length
  bcftools view -h src/snp50k.gnm4.vcf.gz | python3 -I -c '
import re, sys
sizes = {int(l.split("\t")[1]): l.split("\t")[0] for l in open(sys.argv[1])}
for line in sys.stdin:
    m = re.match(r"##contig=<ID=(.*Gm\d+),length=(\d+)>", line)
    if m and int(m[2]) in sizes:
        print(m[1], sizes[int(m[2])], sep="\t")' "$RHG1/ref/wm82.fa.fai" >tmp/chroms.tsv
  bcftools view -m2 -M2 -v snps -t "$(cut -f1 tmp/chroms.tsv | paste -sd,)" src/snp50k.gnm4.vcf.gz |
    bcftools annotate --rename-chrs tmp/chroms.tsv -Oz -o snp50k.vcf.gz
  tabix -f -C -p vcf snp50k.vcf.gz
  rm src/snp50k.gnm4.vcf.gz
fi
cut -f1,2 "$RHG1/ref/wm82.fa.fai" >chrom.sizes

cat >tmp/xlsx.py <<'PY'
import re
import zipfile
from xml.etree import ElementTree as ET

M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'


def rows(path):
    """each row of the first sheet as a list of strings"""
    z = zipfile.ZipFile(path)
    shared = [''.join(t.text or '' for t in si.iter(f'{M}t')) for si in ET.fromstring(z.read('xl/sharedStrings.xml')).iter(f'{M}si')]
    for row in ET.fromstring(z.read('xl/worksheets/sheet1.xml')).iter(f'{M}row'):
        cells = {}
        for c in row.iter(f'{M}c'):
            col = 0
            for ch in re.match(r'[A-Z]+', c.get('r'))[0]:
                col = col * 26 + ord(ch) - 64
            v = c.find(f'{M}v')
            cells[col] = '' if v is None else shared[int(v.text)] if c.get('t') == 's' else v.text
        yield [(cells.get(i) or '').strip() for i in range(1, max(cells, default=0) + 1)]
PY

echo "== each accession's alleles at Lee et al. 2015 Fig. 6's ten SNPs"
printf '%s\n' "${S2_SNPS//,/$'\n'}" >tmp/s2.txt
bcftools query -l snp50k.vcf.gz >tmp/vcf_samples.txt
bcftools query -i "ID=@tmp/s2.txt" -f '%ID\t%POS\t%REF\t%ALT[\t%GT]\n' snp50k.vcf.gz >tmp/s2.tsv
LEE_FIG6="$LEE_FIG6" python3 -I - tmp/s2.txt <<'PY'
import os
import sys

order = open(sys.argv[1]).read().split()
samples = open('tmp/vcf_samples.txt').read().split()
rows = {f[0]: f for f in (l.rstrip('\n').split('\t') for l in open('tmp/s2.tsv'))}
print(f"   the ten SNPs on Wm82.a4: {', '.join(rows[i][1] for i in order)}")
COMP = str.maketrans('ACGT', 'TGCA')
named = {}
for line in os.environ['LEE_FIG6'].splitlines():
    cluster, count, copies, alleles = line.split('\t')
    label = f'{cluster}: {copies} {"copy" if copies == "1" else "copies"}'
    named[alleles] = named[alleles.translate(COMP)] = label
# each accession's haplotype: one of Fig. 6's four named ones, another where
#   all ten are homozygous calls, else blank
with open('tmp/s2_haps.tsv', 'w') as out:
    for j, s in enumerate(samples):
        letters = []
        for i in order:
            _, _, ref, alt, *gts = rows[i]
            letters.append({'0/0': ref, '1/1': alt}.get(gts[j].replace('|', '/'), '.'))
        hap = ''.join(letters)
        out.write(f"{s}\t{hap}\t{'' if '.' in hap else named.get(hap, 'another haplotype')}\n")
PY

echo "== each accession: species, Lee et al. 2015's calls, the panel's read depth and GRIN"
# a panel line's chip name: its accession, or the accession GRIN gives its
#   name alone; Peking's is PI 548402, as in the Rhg1 build
bcftools query -i "ID=\"$RAC_SNP\"" -f '%REF\t%ALT[\t%GT]\n' snp50k.vcf.gz >tmp/rac.tsv
LEE_FIG6="$LEE_FIG6" python3 -I - "$RHG1/soybean_rhg1_samples.tsv" "$RHG1/grin_nematcyst3.tsv" <<'PY'
import collections
import os
import re
import sys

sys.path.insert(0, 'tmp')
from xlsx import rows

panel_path, grin_path = sys.argv[1], sys.argv[2]
samples = open('tmp/vcf_samples.txt').read().split()
haps = {s: (h, label) for s, h, label in (l.rstrip('\n').split('\t') for l in open('tmp/s2_haps.tsv'))}


def key(name):
    return re.sub(r'^PI0+', 'PI', re.sub(r'[^A-Z0-9-]', '', name.upper()))


song = {}
for r in list(rows('src/Song2015_TableS1.xlsx'))[2:]:
    if len(r) > 1 and r[1]:
        song[key(r[0])] = ('G. soja' if r[1].lower() == 'g. soja' else r[1], r[2] if len(r) > 2 else '', r[5] if len(r) > 5 else '')

lee_s1 = {}
for r in list(rows('src/Lee2015_TableS1.xlsx'))[3:]:
    if len(r) > 4 and r[0].startswith('PI') and r[4] in ('Y', 'N'):
        lee_s1[key(r[0])] = 'multi' if r[4] == 'Y' else 'single'

lee_s3, listed = {}, {}
for r in list(rows('src/Lee2015_TableS3.xlsx'))[2:]:
    if len(r) > 3 and r[0].startswith('Cluster'):
        n = r[0].removeprefix('Cluster')
        names = [x for x in r[3].split(',') if x.strip()]
        listed[n] = (int(r[1]), len(names), r[2])
        for x in names:
            lee_s3[key(x)] = n
for n, (count, got, copies) in listed.items():
    if copies:
        print(f'   Lee et al. 2015 Table S3 cluster {n}: {count} accessions, {got} listed, copies {copies}')
fig6 = {f[0]: f[1:] for f in (l.split('\t') for l in os.environ['LEE_FIG6'].splitlines())}


def copy_class(label):
    return '' if not label or label == 'another haplotype' else 'single' if label.endswith(' copy') else 'multi'


grin_names, grin = collections.defaultdict(set), collections.defaultdict(list)
for line in list(open(grin_path))[1:]:
    accession, name, value, study = line.rstrip('\n').split('\t')
    grin[key(accession)].append(value)
    grin_names[key(name)].add(key(accession))


def rating(acc):
    values = collections.Counter(grin.get(acc, []))
    return values.most_common(1)[0][0] if values else ''


def accession(line):
    names = grin_names.get(key(line), set())
    return (
        'PI548402' if line == 'Peking'
        else key(line) if key(line) in song or key(line).startswith('PI')
        else next(iter(names)) if len(names) == 1
        else key(line)
    )


panel = collections.defaultdict(list)
header = open(panel_path).readline().rstrip('\n').split('\t')
for r in list(open(panel_path))[1:]:
    f = dict(zip(header, r.rstrip('\n').split('\t')))
    m = re.search(r'reads match (.*) \(', f['note'])
    panel[accession(m[1] if m else f['line'])].append(f)

ref, alt, *gts = open('tmp/rac.tsv').read().rstrip('\n').split('\t')
rac = {}
for s, gt in zip(samples, gts):
    alleles = [ref, alt]
    rac[s] = '' if '.' in gt else '/'.join(dict.fromkeys(alleles[int(a)] for a in re.split(r'[/|]', gt)))

on_chip, by, consistent, discordant = set(), collections.Counter(), collections.defaultdict(lambda: [0, 0]), []
with open('chip_samples.tsv', 'w') as out, open('tmp/analysis.txt', 'w') as analysis, open('tmp/soja.txt', 'w') as soja, \
        open('tmp/fst_typed.tsv', 'w') as typed:
    out.write('name\tspecies\tclass\tcountry\ts2_haplotype\tlee2015_table_s3_cluster\trac_snp\tpanel_line\tpanel_copies\tpanel_type\tcopies_typed_by\tgrin_scn_race3\n')
    for s in samples:
        k = key(s)
        species, country, kind = song.get(k, ('not in Song et al. 2015 Table S1', '', ''))
        runs = panel.get(k, [])
        copies = collections.Counter(int(f['copies']) for f in runs).most_common(1)[0][0] if runs else None
        depth = ('single' if copies == 1 else 'multi') if runs else ''
        experimental = depth or lee_s1.get(k, '')
        source = 'read depth' if depth else 'Lee 2015 Table S1' if experimental else ''
        hap, label = haps[s]
        cluster = lee_s3.get(k, '')
        out.write('\t'.join([s, species, kind, country, label, cluster, {'A': 'A (RAC)', 'G': 'G'}.get(rac[s], rac[s]),
                             runs[0]['line'] if runs else '', str(copies or ''), runs[0]['strip'] if runs else '', source, rating(k)]) + '\n')
        if k not in song:
            continue
        analysis.write(s + '\n')
        if species == 'G. soja':
            soja.write(s + '\n')
        if runs:
            on_chip.add(k)
            if copy_class(label) and copy_class(label) != depth:
                discordant.append(f"{runs[0]['line']} ({s}): reads {copies} copies, haplotype {hap} ({label})")
        if experimental:
            typed.write(f'{s}\t{experimental}\n')
            by[source, experimental] += 1
        if cluster in fig6 and '.' not in hap:
            consistent[cluster][0] += label.startswith(f'{cluster}:')
            consistent[cluster][1] += 1
print(f'   {sum(1 for _ in open("tmp/analysis.txt"))} of {len(samples)} chip samples in Song et al. 2015 Table S1, {sum(1 for _ in open("tmp/soja.txt"))} of them G. soja')
print(f'   {len(on_chip)} of {len(panel)} panel lines on the chip')
for source in ('read depth', 'Lee 2015 Table S1'):
    print(f"   Fst groups typed by {source}: {by[source, 'single']} single-copy, {by[source, 'multi']} multi-copy")
print('   Lee et al. 2015 Table S3 accessions called at all ten SNPs that carry their cluster\'s Fig. 6 haplotype: '
      + ', '.join(f'cluster {c} {a} of {n}' for c, (a, n) in consistent.items()))
print(f'   panel lines whose read depth disagrees with their haplotype\'s copy number: {len(discordant)}')
for line in discordant:
    print(f'     {line}')
PY
awk -F'\t' '$2 == "single" { print $1 }' tmp/fst_typed.tsv >tmp/fst_typed_single.txt
awk -F'\t' '$2 == "multi" { print $1 }' tmp/fst_typed.tsv >tmp/fst_typed_multi.txt

echo "== Lee et al. 2015 Fig. 6's haplotypes over the accessions of Song et al. 2015 Table S1"
LEE_FIG6="$LEE_FIG6" python3 -I - <<'PY'
import collections
import os

keep = set(open('tmp/analysis.txt').read().split())
haps = collections.Counter(h for s, h, _ in (l.rstrip('\n').split('\t') for l in open('tmp/s2_haps.tsv')) if s in keep and '.' not in h)
print(f'   {sum(haps.values())} accessions called at all ten as homozygotes, {len(haps)} combinations (Lee et al. 2015: 15,996 and 89)')
COMP = str.maketrans('ACGT', 'TGCA')
for line in os.environ['LEE_FIG6'].splitlines():
    cluster, count, copies, alleles = line.split('\t')
    here = haps.get(alleles, 0) or haps.get(alleles.translate(COMP), 0)
    print(f'   cluster {cluster}, {alleles} ({copies} copies): {here} here, {count} in Lee et al. 2015 Fig. 6')
PY

echo "== Tajima's D and pi in $D_SNPS-SNP windows, $D_STEP SNPs apart, and Fst at each SNP, along every chromosome"
bcftools view -S tmp/analysis.txt -Oz -o tmp/analysis.vcf.gz snp50k.vcf.gz
tabix -f -C -p vcf tmp/analysis.vcf.gz
for set in analysis soja; do
  bcftools view -S "tmp/$set.txt" -Ou tmp/analysis.vcf.gz | bcftools +fill-tags -Ou -- -t AN,AC |
    bcftools query -f '%CHROM\t%POS\t%AN\t%AC\n' >"tmp/freq_$set.tsv"
done
vcftools --gzvcf tmp/analysis.vcf.gz --weir-fst-pop tmp/fst_typed_single.txt --weir-fst-pop tmp/fst_typed_multi.txt --out tmp/typed 2>/dev/null

# each scan as a bigWig, its genome-wide mean and percentiles, and the values
#   in Lee et al. 2015's S2 block with their genome-wide rank
python3 -I - "$CHR" "$D_SNPS" "$D_STEP" "$REPLICATES" "$SEED" "$FDR" <<'PY'
import bisect
import json
import math
import statistics
import sys

import msprime
import numpy as np

chrom, w, step, replicates, seed, fdr = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), float(sys.argv[6])
s2 = sorted(int(l.split('\t')[1]) for l in open('tmp/s2.tsv'))
block = (s2[0], s2[-1])
harmonic = np.concatenate([[0], np.cumsum(1 / np.arange(1, 30000))])
harmonic2 = np.concatenate([[0], np.cumsum(1 / np.arange(1, 30000) ** 2)])


def tajima(pi, segregating, n):
    """Tajima's (1989) D from the summed pairwise diversity of a window"""
    a1, a2 = harmonic[n - 1], harmonic2[n - 1]
    b1, b2 = (n + 1) / (3 * (n - 1)), 2 * (n * n + n + 3) / (9 * n * (n - 1))
    c1, c2 = b1 - 1 / a1, b2 - (n + 2) / (a1 * n) + a2 / a1 ** 2
    e1, e2 = c1 / a1, c2 / (a1 ** 2 + a2)
    return (pi - segregating / a1) / math.sqrt(e1 * segregating + e2 * segregating * (segregating - 1))


def neutral(n):
    """Tajima's D of each of REPLICATES neutral trees of n sequences with w
    segregating sites dropped on the branches by length"""
    rng = np.random.default_rng(seed)
    out = []
    for ts in msprime.sim_ancestry(samples=n, ploidy=1, population_size=1, num_replicates=replicates, random_seed=seed):
        tree = ts.first()
        parent = tree.parent_array[:ts.num_nodes]
        nodes = np.flatnonzero(parent >= 0)
        length = ts.nodes_time[parent[nodes]] - ts.nodes_time[nodes]
        k = np.array([tree.num_samples(u) for u in rng.choice(nodes, size=w, p=length / length.sum())])
        out.append(tajima(float(np.sum(2 * k * (n - k))) / (n * (n - 1)), w, n))
    return np.sort(out)


def windows(path):
    """each window of w segregating SNPs, step apart, as (chrom, start, end,
    D, pi per SNP), drawn over the stretch between its middle SNPs so the
    windows tile"""
    sites = {}
    for line in open(path):
        c, pos, an, ac = line.split('\t')
        an, ac = int(an), int(ac)
        if 0 < ac < an:
            sites.setdefault(c, []).append((int(pos), an // 2, ac / an))
    out = []
    for c, rows in sites.items():
        for k in range(0, len(rows) - w + 1, step):
            win = rows[k:k + w]
            pi = sum(2 * p * (1 - p) * n / (n - 1) for _, n, p in win)
            n = int(statistics.median(n for _, n, _ in win))
            mid = w // 2 - step // 2
            start = (win[mid - 1][0] + win[mid][0]) // 2 if k else win[0][0] - 1
            end = (win[mid + step - 1][0] + win[mid + step][0]) // 2 if k + step + w <= len(rows) else win[-1][0]
            out.append((c, start, end, tajima(pi, w, n), pi / w))
    return out


def pct(values, q):
    values = sorted(values)
    return values[min(len(values) - 1, int(q * len(values)))]


def describe(name, rows):
    values = [v for *_, v in rows]
    ranked = sorted(values, reverse=True)
    near = [(s, e, v) for c, s, e, v in rows if c == chrom and s < block[1] and e > block[0]]
    top = max(near, key=lambda r: r[2])
    rank = ranked.index(top[2]) + 1
    summary = {'mean': sum(values) / len(values), 'p75': pct(values, 0.75), 'p95': pct(values, 0.95), 'count': len(values),
               's2_max': top[2], 's2_max_at': top[:2], 's2_max_rank': rank}
    print(f"   {name}: genome mean {summary['mean']:.3f}, 75th {summary['p75']:.3f}, 95th {summary['p95']:.3f} percentile;"
          f" in the S2 block {', '.join(f'{v:.3f}' for *_, v in near)}; its highest, {top[2]:.3f} at {top[0] + 1}-{top[1]}, ranks {rank} of {len(values)}")
    higher = sorted(((c, s, v) for c, s, e, v in rows if v > top[2]), key=lambda r: -r[2])[:3]
    if higher:
        print('     higher: ' + ', '.join(f'{c}:{s + 1} {v:.3f}' for c, s, v in higher))
    return summary


with open('chrom.sizes') as fh:
    sizes = dict((c, int(n)) for c, n in (l.split() for l in fh))
scans, summary = {}, {}
for name in ('analysis', 'soja'):
    rows = windows(f'tmp/freq_{name}.tsv')
    n = sum(1 for _ in open(f'tmp/{name}.txt'))
    null = neutral(n)
    p = [(replicates - bisect.bisect_left(null, d) + 1) / (replicates + 1) for *_, d, _ in rows]
    order = sorted(range(len(p)), key=lambda i: p[i])
    q, low = [1.0] * len(p), 1.0
    for rank, i in reversed(list(enumerate(order, 1))):
        low = min(low, p[i] * len(p) / rank)
        q[i] = low
    label = 'all' if name == 'analysis' else 'soja'
    scans[f'tajimad_{label}'] = [(c, s, e, d) for c, s, e, d, _ in rows]
    scans[f'pi_{label}'] = [(c, s, e, x) for c, s, e, _, x in rows]
    summary[f'tajimad_{label}'] = describe(f"Tajima's D, {label}", scans[f'tajimad_{label}'])
    summary[f'pi_{label}'] = describe(f'pi per SNP, {label}', scans[f'pi_{label}'])
    passed = [i for i in range(len(p)) if q[i] < fdr]
    s2_rows = [i for i, (c, s, e, *_) in enumerate(rows) if c == chrom and s < block[1] and e > block[0]]
    summary[f'tajimad_{label}'] |= {'fdr_windows': len(passed), 'fdr_s2_windows': sum(q[i] < fdr for i in s2_rows)}
    print(f"   Tajima's D, {label}: {n} sequences; neutral D over {replicates} trees: median {np.median(null):.2f}, 99th percentile {np.percentile(null, 99):.2f};"
          f" {len(passed)} of {len(p)} windows at FDR < {fdr}, {summary[f'tajimad_{label}']['fdr_s2_windows']} of the {len(s2_rows)} in the S2 block"
          f" (their P {', '.join(f'{p[i]:.2g}' for i in s2_rows)})")
scans['fst_typed'] = []
for line in list(open('tmp/typed.weir.fst'))[1:]:
    c, pos, v = line.split()
    if v not in ('nan', '-nan'):
        scans['fst_typed'].append((c, int(pos) - 1, int(pos), float(v)))
summary['fst_typed'] = describe('Fst, typed lines', scans['fst_typed'])
for name, rows in scans.items():
    with open(f'tmp/{name}.bedGraph', 'w') as fh:
        fh.writelines(f'{c}\t{s}\t{min(e, sizes[c])}\t{v:.5g}\n' for c, s, e, v in sorted(rows) if e > s)
json.dump(summary, open('scans.json', 'w'), indent=1)
PY
for name in tajimad_all fst_typed; do
  LC_ALL=C sort -k1,1 -k2,2n "tmp/$name.bedGraph" >"tmp/$name.sorted.bedGraph"
  bedGraphToBigWig "tmp/$name.sorted.bedGraph" chrom.sizes "rhg1_$name.bw"
done
rm -f rhg1_fst_clusters.bw rhg1_pi_all.bw rhg1_tajimad_soja.bw

echo "== r2 between the SNPs within 1 Mb of the repeat"
bcftools view -r "$REGION" -Oz -o tmp/region.vcf.gz tmp/analysis.vcf.gz
plink --vcf tmp/region.vcf.gz --allow-extra-chr --double-id --r2 --ld-window 99999 --ld-window-kb 3000 --ld-window-r2 0 \
  --out tmp/rhg1_ld >/dev/null
awk 'BEGIN { OFS = "\t" } { $1 = $1; print }' tmp/rhg1_ld.ld >rhg1_ld.ld

echo "== the RAC SNP and GRIN's SCN race 3 ratings by Lee et al. 2015 Table S3 cluster (Bayless et al. 2019 Fig. 3c, 4a)"
python3 -I - <<'PY'
import collections

header = open('chip_samples.tsv').readline().rstrip('\n').split('\t')
rows = [dict(zip(header, l.rstrip('\n').split('\t'))) for l in list(open('chip_samples.tsv'))[1:]]
for cluster in ('1', '81', '87', '15'):
    these = [r for r in rows if r['lee2015_table_s3_cluster'] == cluster]
    rac = [r for r in these if r['rac_snp'] == 'A (RAC)']
    print(f'   cluster {cluster}: {len(rac)} of {len(these)} carry the RAC SNP (A)')
    for label, group in (('RAC SNP A', rac), ('RAC SNP G', [r for r in these if r['rac_snp'] == 'G'])):
        ratings = collections.Counter(r['grin_scn_race3'] for r in group if r['grin_scn_race3'])
        if ratings:
            print(f"     {label}, GRIN race 3: " + ', '.join(f'{k} {v}' for k, v in ratings.most_common()))
print(f"   RAC SNP A in {sum(r['rac_snp'] == 'A (RAC)' for r in rows)} of {len(rows)} chip samples")
PY

echo "== the genotype matrix: $ROWS accessions, ordered by their S2 block genotypes"
python3 -I - "$ROWS" "$SEED" <<'PY'
import random
import sys

rows, seed = int(sys.argv[1]), int(sys.argv[2])
analysis = open('tmp/analysis.txt').read().split()
header = open('chip_samples.tsv').readline().rstrip('\n').split('\t')
info = {f[0]: dict(zip(header, f)) for f in (l.rstrip('\n').split('\t') for l in list(open('chip_samples.tsv'))[1:])}
panel = [s for s in analysis if info[s]['panel_line']]
rest = [s for s in analysis if not info[s]['panel_line']]
random.Random(seed).shuffle(rest)
chosen = set(panel + rest[: rows - len(panel)])
with open('tmp/rows.txt', 'w') as fh:
    fh.writelines(s + '\n' for s in analysis if s in chosen)
print(f'   {len(panel)} panel accessions and {rows - len(panel)} drawn at random from {len(rest)}')
PY
bcftools view -S tmp/rows.txt -r "$REGION" -Oz -o soybean_rhg1_chip.vcf.gz tmp/analysis.vcf.gz
tabix -f -C -p vcf soybean_rhg1_chip.vcf.gz
read -r s2_start s2_end < <(cut -f2 tmp/s2.tsv | sort -n | sed -n '1p;$p' | paste -sd' ')
bcftools query -r "$CHR:$s2_start-$s2_end" -f '[%GT\t]\n' soybean_rhg1_chip.vcf.gz >tmp/block.tsv
python3 -I - <<'PY'
import json

samples = open('tmp/rows.txt').read().split()
calls = [l.rstrip('\t\n').split('\t') for l in open('tmp/block.tsv')]
dosage = {'0/0': 0, '0|0': 0, '1/1': 2, '1|1': 2, '0/1': 1, '0|1': 1, '1|0': 1}
haps = {}
for j, s in enumerate(samples):
    haps.setdefault(tuple(dosage.get(site[j]) for site in calls), []).append(s)


def distance(a, b):
    pairs = [(x, y) for x, y in zip(a, b) if x is not None and y is not None]
    return sum(abs(x - y) for x, y in pairs) / len(pairs) if pairs else 1.0


# UPGMA over the distinct genotypes, each a leaf weighted by its accessions;
#   accessions sharing a genotype hang from one node
nodes = {i: (h, len(s), f"({','.join(s)})" if len(s) > 1 else s[0]) for i, (h, s) in enumerate(haps.items())}
d = {(i, j): distance(nodes[i][0], nodes[j][0]) for i in nodes for j in nodes if i < j}
height = {i: 0.0 for i in nodes}
while len(nodes) > 1:
    (i, j), dij = min(d.items(), key=lambda kv: kv[1])
    _, ni, ti = nodes.pop(i)
    _, nj, tj = nodes.pop(j)
    k = max(list(nodes) + [i, j]) + 1
    h = dij / 2
    tree = f'({ti}:{max(h - height[i], 0):.4f},{tj}:{max(h - height[j], 0):.4f})'
    for m in nodes:
        dim = d.pop((min(i, m), max(i, m)))
        djm = d.pop((min(j, m), max(j, m)))
        d[(m, k)] = (dim * ni + djm * nj) / (ni + nj)
    d.pop((i, j))
    nodes[k] = (None, ni + nj, tree)
    height[k] = h
newick = next(iter(nodes.values()))[2] + ';'
open('rows.nwk', 'w').write(newick)
order = [x.strip('();') for x in newick.replace('(', ',').replace(')', ',').split(',') if x.strip('();')]
order = [x.split(':')[0] for x in order if x.split(':')[0]]
json.dump(order, open('tmp/order.json', 'w'))
print(f'   {len(haps)} distinct genotypes over {len(calls)} SNPs in the S2 block')
PY


echo "== config.json"
python3 -I - "$RHG1/config.json" "$ROWS" "$D_SNPS" "$D_STEP" <<'PY'
import json
import sys

path, rows, w, step = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4])
config = json.load(open(path))
asm = config['assemblies'][0]['name']
scans = json.load(open('scans.json'))
order = json.load(open('tmp/order.json'))
analysis = sum(1 for _ in open('tmp/analysis.txt'))
typed = [l.rstrip('\n').split('\t') for l in open('tmp/fst_typed.tsv')]
header = open('chip_samples.tsv').readline().rstrip('\n').split('\t')


# a scan's track, with the genome-wide mean and 95th percentile (and the 75th
#   for Tajima's D, as Lee et al. 2015 Fig. 4a draws them) as reference lines
def wiggle(track_id, name, scan, title, percentiles=('p95',)):
    s = scans[scan]
    lines = [{'value': round(s['mean'], 3), 'label': 'genome mean'}]
    lines += [{'value': round(s[p], 3), 'color': '#b2182b', 'label': f'{p[1:]}th percentile'} for p in percentiles]
    return {
        'type': 'QuantitativeTrack',
        'trackId': track_id,
        'name': name,
        'assemblyNames': [asm],
        'adapter': {'type': 'BigWigAdapter', 'uri': f'chip/rhg1_{scan}.bw'},
        'displays': [{
            'type': 'LinearWiggleDisplay',
            'mark': {'type': 'bar'},
            'encoding': {'y': {'axis': {'title': title}, 'rules': lines}},
        }],
    }


samples = {l.split('\t')[0]: l.rstrip('\n').split('\t') for l in list(open('chip_samples.tsv'))[1:]}
typed_depth = sum(1 for s, _ in typed if samples[s][header.index('copies_typed_by')] == 'read depth')
windows = f'{w}-SNP windows {step} SNPs apart'
tracks = [
    {
        'type': 'VariantTrack',
        'trackId': 'soybean_rhg1_chip',
        'name': f'SoySNP50K within 1 Mb of Rhg1, {rows} of {analysis} USDA accessions (Song et al. 2015), ordered by their genotypes in Lee et al. 2015\'s S2 block',
        'assemblyNames': [asm],
        'adapter': {
            'type': 'VcfTabixAdapter',
            'uri': 'chip/soybean_rhg1_chip.vcf.gz',
            'csi': True,
            'samplesTsvLocation': {'uri': 'chip/chip_samples.tsv'},
        },
        'displays': [{
            'type': 'LinearVariantDisplay',
            'variantLayout': 'columns',
            'connectors': {'height': 30},
            'rows': {
                'sort': order,
                'tree': open('rows.nwk').read(),
                'color': {
                    'field': 'species',
                    'scale': {'domain': ['G. max', 'G. soja'], 'range': ['#bdbdbd', '#1b7837']},
                },
                'annotations': [
                    {
                        'field': 's2_haplotype',
                        'scale': {'domain': ['81: 4 to 10 copies', '1: 2 or 3 copies', '87: 1 copy', '15: 1 copy', 'another haplotype'],
                                  'range': ['#762a83', '#2166ac', '#fdb863', '#d9d9d9', '#f7f7f7']},
                        'legend': {'title': 'Lee 2015 Fig. 6 haplotype'},
                    },
                    {
                        'field': 'grin_scn_race3',
                        'scale': {'domain': ['Resistant', 'Moderately Resistant', 'Moderately Susceptible', 'Susceptible'],
                                  'range': ['#1a9850', '#a6d96a', '#fdae61', '#d73027']},
                        'legend': {'title': 'GRIN SCN race 3'},
                    },
                    {
                        'field': 'rac_snp',
                        'scale': {'domain': ['A (RAC)', 'G'], 'range': ['#b2182b', '#f0f0f0']},
                        'legend': {'title': 'RAC SNP (Bayless 2019)'},
                    },
                ],
            },
        }],
    },
    wiggle('soybean_rhg1_chip_tajimad', f"Tajima's D, SoySNP50K, {windows}, {analysis} accessions, as Lee et al. 2015 Fig. 4a: Rhg1 does not stand out", 'tajimad_all', "Tajima's D", ('p75', 'p95')),
    wiggle('soybean_rhg1_chip_fst_typed', f'Fst per SNP, single- vs multi-copy: {typed_depth} lines typed by read depth here, {len(typed) - typed_depth} more by Lee et al. 2015 Table S1', 'fst_typed', 'Fst'),
    {
        'type': 'LDTrack',
        'trackId': 'soybean_rhg1_chip_ld',
        'name': f'r2 between SoySNP50K SNPs within 1 Mb of Rhg1, {analysis} accessions (PLINK 1.9)',
        'assemblyNames': [asm],
        'adapter': {'type': 'PlinkLDAdapter', 'uri': 'chip/rhg1_ld.ld'},
    },
]
retired = {'soybean_rhg1_chip_fst_clusters', 'soybean_rhg1_chip_pi', 'soybean_rhg1_chip_tajimad_soja'}
ids = {t['trackId'] for t in tracks} | retired
config['tracks'] = [t for t in config['tracks'] if t['trackId'] not in ids] + tracks
with open(path, 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
PY
rm -rf tmp/analysis.vcf.gz tmp/region.vcf.gz tmp/__pycache__

echo "Wrote $(pwd)/soybean_rhg1_chip.vcf.gz, chip_samples.tsv, rhg1_*.bw, rhg1_ld.ld and the tracks in $RHG1/config.json"
