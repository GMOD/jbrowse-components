#!/usr/bin/env python3
"""Call the CFHR deletions of every HPRC release 2 haplotype from its assembly.

    python3 hprc_cfhr_deletions.py    # writes cfhr_deletions.vcf, .tsv, panel.tsv

HPRC's own variant calls come from its pangenome graph, which writes the CFHR1 to
CFHR4 deletion as the CFHR3 to CFHR1 one and more deletions past it, the two pairs
of genes being alike.
Here each haplotype's stretch from KCNT2 to F13B, the single-copy genes either
side of the cluster, is aligned to GRCh38's. A deletion is a gap of 20 kb or more
on the GRCh38 side, and the genes found in the sequence say which one it is.

The assemblies without a gene annotation (HG06807) are left out. Reads about
1 GB. Requires: python3, samtools (built with libcurl) and minimap2, and
hprc_gene_rows.py beside this file.
"""

import collections
import concurrent.futures
import csv
import os
import re
import subprocess
import sys

import hprc_gene_rows as rows

METADATA = 'https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/sample/hprc_release2_sample_metadata.csv'
SUPERPOPULATION = {
    code: group
    for group, codes in {
        'AFR': 'ACB ASW ESN GWD LWK MSL YRI',
        'AMR': 'CLM MXL PEL PUR',
        'EAS': 'CDX CHB CHS JPT KHV',
        'EUR': 'CEU FIN GBR IBS TSI',
        'SAS': 'BEB GIH ITU PJL STU',
    }.items()
    for code in codes.split()
}
CLUSTER = ['CFH', 'CFHR3', 'CFHR1', 'CFHR4', 'CFHR2', 'CFHR5']
CACHE = 'hprc_cache'
WORK = 'cfhr_work'


def stretch(haplotype, reference, urls):
    row = rows.between(haplotype, reference, 'KCNT2', 'F13B')
    if isinstance(row, str):
        sys.exit(f'error: {haplotype.name}: {row}')
    sample, _, number = haplotype.name.partition('.')
    fasta = os.path.abspath(f'{WORK}/{haplotype.name}.fa')
    region = f"{sample}#{number or 0}#{row['contig']}:{row['start'] + 1}-{row['end']}"
    for attempt in range(3):
        done = subprocess.run(
            ['samtools', 'faidx', '-o', fasta, urls[haplotype.name], region],
            cwd=CACHE, capture_output=True, text=True,
        )
        if done.returncode == 0:
            return {**row, 'name': haplotype.name, 'offset': row['start'], 'stop': row['end'], 'fasta': fasta}
    sys.exit(f'error: {haplotype.name}: {done.stderr}')


def gaps(target, query):
    """Stretches of 20 kb or more of `target` that `query` skips, 0-based."""
    paf = subprocess.run(
        ['minimap2', '-c', '--eqx', '-x', 'asm20', '--secondary=no', target['fasta'], query['fasta']],
        check=True, capture_output=True, text=True,
    ).stdout
    found, pieces = [], []
    for line in paf.splitlines():
        f = line.split('\t')
        if f[4] != '+' or int(f[10]) < 10_000:
            continue
        at = int(f[7])
        pieces.append((int(f[2]), int(f[3]), at, int(f[8])))
        for n, op in re.findall(r'(\d+)([=XID])', next(t for t in f if t.startswith('cg:Z:'))):
            if op == 'D' and int(n) >= 20_000:
                found.append((at, at + int(n)))
            at += int(n) if op in '=XD' else 0
    pieces.sort()
    for (_, _, _, end), (_, _, start, _) in zip(pieces, pieces[1:]):
        if start - end >= 20_000:
            found.append((end, start))
    return [(a + target['offset'], b + target['offset']) for a, b in found]


def main():
    os.makedirs(CACHE, exist_ok=True)
    os.makedirs(WORK, exist_ok=True)
    urls = rows.assemblies(CACHE)
    names = sorted(n for n in urls if '.' in n and not n.startswith(('CHM13', 'HG06807')))
    reference = rows.Haplotype(rows.REFERENCE, CACHE)
    top = stretch(reference, reference, urls)
    known = rows.transcripts([top], [reference])
    transcripts = f'{WORK}/transcripts.fa'
    with open(transcripts, 'w') as fh:
        fh.writelines(f">{n}\n{t['sequence']}\n" for n, t in known.items())

    def call(name):
        rows.cached(f'{rows.HOSTED}/genes/{name}.genes.bed.gz', CACHE)
        row = stretch(rows.Haplotype(name, CACHE), reference, urls)
        kept = []
        for hit in rows.spliced_hits(row, transcripts, known):
            if not any(rows.same_copy(hit, k) for k in kept):
                kept.append(hit)
        genes = [k['name'] for k in sorted(kept, key=lambda k: k['start']) if k['name'] in CLUSTER]
        result = name, genes, gaps(top, row)
        os.remove(row['fasta'])
        return result

    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        calls = list(pool.map(call, names))

    # a deletion is named by the genes GRCh38 has across the gap and the haplotype
    # lacks. The cluster repeats itself, so one deletion can align with either end
    # up to 10 kb along, and the commonest gap stands for it in the VCF.
    def lost_in(gap, genes):
        a, b = gap
        across = [reference.only(g) for g in CLUSTER if g not in genes]
        return [g['name'] for g in across if g['start'] < b and g['end'] > a]

    deletions = collections.defaultdict(list)
    with open('cfhr_deletions.tsv', 'w') as fh:
        fh.write('haplotype\tgenes\tgaps_on_GRCh38\n')
        for name, genes, skipped in calls:
            where = ','.join(f'chr1:{a + 1}-{b}' for a, b in skipped)
            fh.write(f"{name}\t{' '.join(genes)}\t{where}\n")
            for gap in skipped:
                if lost_in(gap, genes):
                    deletions['-'.join(lost_in(gap, genes))].append((name, gap))

    with open(rows.cached(METADATA, CACHE), newline='') as fh:
        population = {r['sample_id']: r['population_abbreviation'] for r in csv.DictReader(fh)}
    samples = sorted({n.split('.')[0] for n in names})
    group = {s: SUPERPOPULATION.get(population.get(s, ''), 'Other') for s in samples}
    with open('panel.tsv', 'w') as fh:
        fh.write('name\tpopulation\tsuperpopulation\n')
        fh.writelines(f"{s}\t{population.get(s, '')}\t{group[s]}\n" for s in samples)

    records = []
    for lost, carriers in deletions.items():
        (a, b), _ = collections.Counter(span for _, span in carriers).most_common(1)[0]
        having = {name for name, _ in carriers}
        genotypes = ['|'.join('1' if f'{s}.{n}' in having else '0' for n in (1, 2)) for s in samples]
        # a deletion one haplotype has is printed below and left out of the track
        if len(having) > 1:
            info = f'SVTYPE=DEL;END={b};SVLEN={a - b};AC={len(having)};AN={2 * len(samples)}'
            fields = ['chr1', str(a), f'{lost}_deletion', 'N', '<DEL>', '.', 'PASS', info, 'GT', *genotypes]
            records.append((a, '\t'.join(fields)))
        people = {n.split('.')[0] for n in having}
        print(f'{lost}: {len(having)} of {len(names)} haplotypes, in {len(people)} of {len(samples)} people; chr1:{a + 1}-{b}')
        panel = collections.Counter(group[n.split('.')[0]] for n in names)
        carried = collections.Counter(group[n.split('.')[0]] for n in having)
        print('  ' + ', '.join(f'{g} {carried[g]}/{panel[g]}' for g in sorted(panel)))
        print('  ' + ', '.join(f'{x[1] - x[0]} bp x{n}' for x, n in collections.Counter(s for _, s in carriers).most_common(6)))
    with open('cfhr_deletions.vcf', 'w') as fh:
        fh.write(
            '##fileformat=VCFv4.3\n##contig=<ID=chr1,length=248956422>\n'
            '##ALT=<ID=DEL,Description="Deletion">\n'
            '##INFO=<ID=SVTYPE,Number=1,Type=String,Description="Type of structural variant">\n'
            '##INFO=<ID=END,Number=1,Type=Integer,Description="End position">\n'
            '##INFO=<ID=SVLEN,Number=A,Type=Integer,Description="Difference in length">\n'
            '##INFO=<ID=AC,Number=A,Type=Integer,Description="Haplotypes with the deletion">\n'
            '##INFO=<ID=AN,Number=1,Type=Integer,Description="Haplotypes aligned">\n'
            '##FORMAT=<ID=GT,Number=1,Type=String,Description="Phased genotype, haplotype 1 first">\n'
            '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\t' + '\t'.join(samples) + '\n'
        )
        fh.writelines(f'{line}\n' for _, line in sorted(records))
    odd = [(n, ' '.join(g)) for n, g, s in calls if g != CLUSTER and not any(n in dict(c) for c in deletions.values())]
    print('neither a plain deletion nor GRCh38\'s genes:', odd)


if __name__ == '__main__':
    main()
