#!/usr/bin/env python3
"""Compare one gene's neighbourhood across HPRC release 2 haplotypes.

    python3 hprc_gene_rows.py CFHR1                       # what forms are there
    python3 hprc_gene_rows.py CFHR1 NA19700.1 HG00097.1   # draw some of them

Without haplotypes it reads the genes annotated around GENE in a sample of the
panel and prints one line per arrangement found: how long the stretch is, which
genes it has, and which haplotypes have it. With haplotypes it fetches that
stretch from GRCh38 and each assembly, aligns each row to the one below it, finds
each copy of the genes from the sequence, and writes a folder JBrowse opens:
config.json, ribbons.paf and genes.bed.

GENE is a gene symbol, or LEFT..RIGHT, the two genes to draw between. A haplotype
is SAMPLE.1 or SAMPLE.2.

Requires: python3, and for drawing samtools (built with libcurl) and minimap2.
"""

import argparse
import collections
import concurrent.futures
import csv
import gzip
import json
import os
import re
import subprocess
import sys
import urllib.request

HOSTED = 'https://jbrowse.org/pangenome/hprc-grch38'
INDEX = 'https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/assemblies_release2_v1.0.index.csv'
REFERENCE = 'GRCh38'
# forms a survey prints before it counts the rest
SHOWN = 8
# how many genes away a flanking gene is looked for
NEIGHBORS = 12
# a gap to the flanking gene past this is cut to MARGIN
DESERT = 150_000
MARGIN = 30_000
# sequence fetched past each end of the drawn stretch, so an alignment has unique
# sequence to run into on both sides of an array
PADDING = 100_000
# more unknown bases (N) than this in a drawn stretch is a gap in the assembly
UNKNOWN = 1000
# a copy matches its transcript at least this closely, counting each gap once
ALLELE = 0.97
# and this closely where the row has a copy that does, since the further one is then a
# relative: GSTTP2, a pseudogene GRCh38's chromosomes lack, matches GSTT4 at 0.970,
# as far as RHCE is from its own transcript in 8 haplotypes
CLOSE = 0.975
# how much longer than on GRCh38 an intron may be before the exons either side of
# it are taken for two copies' own
INSERTED = 20_000
# the intron limits genes are aligned under, each gene by the least it fits
LIMITS = (30_000, 100_000, 500_000)
PALETTE = [
    '#d62728',
    '#1f77b4',
    '#ff7f0e',
    '#2ca02c',
    '#9467bd',
    '#8c564b',
    '#e377c2',
    '#17becf',
]


def cached(url, cache):
    path = os.path.join(cache, url.rsplit('/', 1)[1])
    if not os.path.exists(path):
        with urllib.request.urlopen(url) as response:
            body = response.read()
        with open(f'{path}.part', 'wb') as fh:
            fh.write(body)
        os.replace(f'{path}.part', path)
    return path


def assemblies(cache):
    """Each haplotype's FASTA, named SAMPLE.1 and SAMPLE.2."""
    with open(cached(INDEX, cache), newline='') as fh:
        rows = list(csv.DictReader(fh))
    return {
        REFERENCE
        if row['sample_id'] == REFERENCE
        else f"{row['sample_id']}.{row['haplotype']}": row['assembly'].replace(
            's3://human-pangenomics/',
            'https://s3-us-west-2.amazonaws.com/human-pangenomics/',
        )
        for row in rows
    }


class Haplotype:
    """The genes annotated on one haplotype.

    `contigs` and `places` hold the protein-coding ones, and `models` every one,
    pseudogenes included.
    """

    def __init__(self, name, cache):
        self.name = name
        self.models = {}
        self.contigs = {}
        self.places = {}
        with gzip.open(cached(f'{HOSTED}/genes/{name}.genes.bed.gz', cache), 'rt') as fh:
            for line in fh:
                f = line.split('\t')
                gene = {
                    'name': f[3],
                    'contig': f[0],
                    'start': int(f[1]),
                    'end': int(f[2]),
                    'strand': f[5],
                    'coding': (int(f[6]), int(f[7])),
                    'exons': [
                        (int(f[1]) + int(at), int(f[1]) + int(at) + int(size))
                        for at, size in zip(f[11].strip(',\n').split(','), f[10].strip(',').split(','))
                    ],
                }
                self.models.setdefault(f[0], []).append(gene)
                if int(f[6]) < int(f[7]):
                    self.contigs.setdefault(f[0], []).append(gene)
                    self.places.setdefault(f[3], []).append(gene)
        for genes in self.contigs.values():
            genes.sort(key=lambda g: g['start'])

    def only(self, name):
        found = self.places.get(name, [])
        return found[0] if len(found) == 1 else None

    def runs_forward(self, contig, reference):
        """Whether most genes of a contig read the way they do on GRCh38."""
        pairs = [(g['strand'], reference.only(g['name'])) for g in self.contigs[contig]]
        same = [strand == g['strand'] for strand, g in pairs if g]
        return sum(same) * 2 >= len(same)


def in_place(haplotype, reference, name):
    """The one copy of a gene, where it is outside any inversion."""
    gene, there = haplotype.only(name), reference.only(name)
    if gene and there:
        forward = haplotype.runs_forward(gene['contig'], reference)
        return gene if (gene['strand'] == there['strand']) == forward else None
    return None


def flanks(target, reference, haplotypes, avoid=()):
    """The genes to draw between: the nearest either side that every haplotype has.

    A gene on a haplotype without its chromosome, such as an X gene on a Y
    haplotype, counts against no candidate.
    """
    if '..' in target:
        return target.split('..')
    # a gene GRCh38's chromosomes lack is looked up on a haplotype that has it
    home = next((h for h in [reference, *haplotypes] if h.only(target)), None)
    if home is None:
        sys.exit(f'error: {target} is not annotated once on GRCh38 or these haplotypes. Name the genes either side of it instead, as LEFT..RIGHT')
    here = home.only(target)
    order = home.contigs[here['contig']]
    left = [g['name'] for g in order if g['end'] < here['start']][::-1]
    right = [g['name'] for g in order if g['start'] > here['end']]
    sides = [
        [n for n in side if reference.only(n) and n not in avoid][:NEIGHBORS]
        for side in (left, right)
    ]
    near = [n for side in sides for n in side]
    having = [h for h in haplotypes if sum(n in h.places for n in near) * 2 > len(near)]

    def share(name):
        return sum(in_place(h, reference, name) is not None for h in having)

    if not all(sides):
        sys.exit(f'error: no gene beside {target} is there once in every row. Name two as LEFT..RIGHT')
    # max() keeps the first of equals, which is the nearest
    return [max(side, key=share) for side in sides]


def between(haplotype, reference, left, right):
    """The stretch from one flanking gene to the other, or why there is none."""
    a, b = haplotype.only(left), haplotype.only(right)
    if not a and not b and not (haplotype.places.get(left) or haplotype.places.get(right)):
        return f'it has neither {left} nor {right}'
    for name, gene in ((left, a), (right, b)):
        if not gene:
            return f'{name} is annotated {len(haplotype.places.get(name, []))} times'
    if a['contig'] != b['contig']:
        return f'{left} and {right} are on two contigs'
    if a['start'] > b['start']:
        return f'{left} and {right} are the other way round'
    genes = [
        g for g in haplotype.contigs[a['contig']]
        if g['start'] >= a['start'] and g['end'] <= b['end']
    ]
    start, end = a['start'], b['end']
    # past a gene desert, stop short of the flanking gene, by as much in each row
    before, after = deserts(reference, left, right)
    if before:
        start, genes = a['end'] + before - MARGIN, genes[1:]
    if after:
        end, genes = b['start'] - after + MARGIN, genes[:-1]
    return {'contig': a['contig'], 'start': start, 'end': end, 'genes': genes}


def deserts(reference, left, right):
    """The gaps on GRCh38 inside the flanking genes, where they pass DESERT."""
    a, b = reference.only(left), reference.only(right)
    inner = [
        g for g in reference.contigs[a['contig']]
        if g['start'] > a['end'] and g['end'] < b['start']
    ] if a and b else []
    if not inner:
        return 0, 0
    gaps = inner[0]['start'] - a['end'], b['start'] - max(g['end'] for g in inner)
    return [gap if gap > DESERT else 0 for gap in gaps]


def arrangement(row):
    return ' '.join(f"{g['name']}{'' if g['strand'] == '+' else '(-)'}" for g in row['genes'])


def missed(gene, top, genes, length):
    """Whether a form lacks `gene` and yet is as long as GRCh38, which has it."""
    there = next((g for g in top['genes'] if g['name'] == gene), None)
    if there is None or gene in [g.removesuffix('(-)') for g in genes.split()]:
        return False
    return abs(top['end'] - top['start'] - length) < (there['end'] - there['start']) / 2


def survey(args, names, reference, cache):
    names = names[:: max(1, len(names) // args.sample)][: args.sample]
    print(f'reading the genes of {len(names)} haplotypes', file=sys.stderr)
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda n: cached(f'{HOSTED}/genes/{n}.genes.bed.gz', cache), names))
    haplotypes = [Haplotype(n, cache) for n in names]
    left, right = flanks(args.gene, reference, haplotypes)
    top = between(reference, reference, left, right)
    if isinstance(top, str):
        sys.exit(f'error: on GRCh38, {top}')
    forms, skipped = {}, {}
    for h in haplotypes:
        row = between(h, reference, left, right)
        if isinstance(row, str):
            skipped.setdefault(row, []).append(h.name)
        else:
            forms.setdefault(arrangement(row), []).append((row['end'] - row['start'], h.name))
    # one gene list can cover several sizes, such as a deletion between genes. A
    # row cut inside a desert is as long as the desert's own small indels make it
    apart = 20_000 if any(deserts(reference, left, right)) else 1000
    lines = []
    for genes, members in forms.items():
        members.sort()
        cuts = [i for i in range(1, len(members)) if members[i][0] - members[i - 1][0] > apart]
        for lo, hi in zip([0, *cuts], [*cuts, len(members)]):
            lines.append((genes, members[lo:hi]))
    lines.sort(key=lambda form: -len(form[1]))

    def size(bp):
        return f'{bp / 1000:8.1f} kb'

    print(f"GRCh38{size(top['end'] - top['start'])}  {arrangement(top)}")
    for genes, members in lines[:SHOWN]:
        print(f"{len(members):6}{size(members[len(members) // 2][0])}  {genes}")
        print(f"{'':19}{' '.join(n for _, n in members[:4])}")
        # the annotation can lose a gene between near copies of it
        if missed(args.gene, top, genes, members[len(members) // 2][0]):
            print(f"{'':19}{args.gene} is probably here: the stretch is as long as GRCh38's")
    if len(lines) > SHOWN:
        print(f'{sum(len(m) for _, m in lines[SHOWN:]):6} more, in {len(lines) - SHOWN} rarer forms')
    for why, members in skipped.items():
        print(f"{len(members):6} left out: {why}")
        print(f"{'':19}{' '.join(members[:4])}")


def lift(line, query, target):
    """One PAF line from slice to contig coordinates, the upper row as query.

    minimap2 is given the longer sequence as its query, so half the pairs come
    out the wrong way round. JBrowse joins a row to the one below it when the
    upper row is the query, so those are turned over: the two sides trade
    places, an insertion becomes a deletion, and a reverse-strand CIGAR, which
    is written along the target, is read from its other end.
    """
    f = line.rstrip('\n').split('\t')
    sides = {}
    for row, at in ((query, 0), (target, 5)):
        lo, hi = (int(f[at + 2]), int(f[at + 3]))
        sides[at] = [
            f"{row['name']}#{row['contig']}",
            str(row['length']),
            str(lo + row['offset']),
            str(hi + row['offset']),
        ]
    tags = f[12:]
    first, second = sides[0], sides[5]
    if query['order'] > target['order']:
        first, second = second, first
        for i, tag in enumerate(tags):
            if tag.startswith('cg:Z:'):
                ops = re.findall(r'(\d+)([=XIDM])', tag[5:])
                ops = ops[::-1] if f[4] == '-' else ops
                flip = {'I': 'D', 'D': 'I'}
                tags[i] = 'cg:Z:' + ''.join(n + flip.get(o, o) for n, o in ops)
    return '\t'.join([*first, f[4], *second, *f[9:12], *tags])


def align(rows, out, shortest, preset='asm20', gap=None):
    # a ribbon that may not cross a gap this long ends at each copy of a repeat
    chaining = ['-g', str(gap), '-r', f'500,{gap}'] if gap else []
    lines = []
    for upper, lower in zip(rows, rows[1:]):
        query, target = sorted((upper, lower), key=lambda r: r['offset'] - r['stop'])
        # asm20 lets a chain run across diverged human gene copies; --secondary=no
        # drops the copies' alignments to each other
        paf = subprocess.run(
            ['minimap2', '-c', '--eqx', '-x', preset, *chaining, '--secondary=no', target['fasta'], query['fasta']],
            check=True, capture_output=True, text=True,
        ).stdout
        kept = [l for l in paf.splitlines() if int(l.split('\t')[10]) >= shortest]
        if not kept:
            print(f"warning: {upper['name']} and {lower['name']} do not align", file=sys.stderr)
        lines += [lift(l, query, target) for l in kept]
    with open(os.path.join(out, 'ribbons.paf'), 'w') as fh:
        fh.writelines(f'{l}\n' for l in lines)


def bases(fasta):
    with open(fasta) as fh:
        next(fh)
        return fh.read().replace('\n', '').upper()


def reverse(sequence):
    return sequence[::-1].translate(str.maketrans('ACGTN', 'TGCAN'))


def transcripts(rows, haplotypes):
    """Each gene of the window once, spliced out of the first row that has it.

    GRCh38 is the first row, so a haplotype supplies only the genes GRCh38 lacks.
    Pseudogenes go in as well: a copy is named by the transcript it matches best,
    and without its own a pseudogene would take its parent gene's name.
    """
    found, first = {}, {}
    for row, haplotype in zip(rows, haplotypes):
        sequence = bases(row['fasta'])
        for g in haplotype.models.get(row['contig'], []):
            if g['start'] < row['offset'] or g['end'] > row['stop'] or g['name'] in found:
                continue
            offset = row['offset']
            spliced = ''.join(sequence[a - offset:b - offset] for a, b in g['exons'])
            # where the coding stretch starts and ends along the transcript
            low, high = (
                sum(max(0, min(b, edge) - a) for a, b in g['exons']) for edge in g['coding']
            )
            if g['strand'] == '-':
                spliced = reverse(spliced)
                low, high = len(spliced) - high, len(spliced) - low
            found[g['name']] = {
                'sequence': spliced,
                'coding': (low, high),
                'home': (row['contig'], g['start']),
                # genes with one coding sequence, as AMY1A, B and C have, share a color
                'alike': first.setdefault(spliced[low:high] or g['name'], g['name']),
                'intron': max((b[0] - a[1] for a, b in zip(g['exons'], g['exons'][1:])), default=0),
            }
    return found


def spliced_hits(row, known, out):
    """Where transcripts align on a row, whole and closely, best match first."""
    hits = []
    # minimap2 joins exons of two gene copies up to the intron limit, so genes are
    # aligned in groups by the longest intron each could have.
    for low, limit in zip((-1, *LIMITS), LIMITS):
        group = {n: t for n, t in known.items() if low < t['intron'] + INSERTED <= limit}
        hits += [h for h in aligned(row, group, limit, known, out) if not h['stretched']]
    hits = without_relatives(hits)
    # A gene found nowhere may hold more extra sequence than that in one intron, as
    # LPA does with 75 kb of extra kringle copies.
    found = {h['name'] for h in hits}
    lost = {n: t for n, t in known.items() if is_coding(t) and n not in found}
    hits += aligned(row, lost, LIMITS[-1], known, out)
    return sorted(
        hits,
        # of transcripts that match alike, as AMY1A, AMY1B and AMY1C do, the one
        # annotated here names the copy
        key=lambda h: (h['stretched'], -h['identity'], not h['home'], -h['matched']),
    )


def aligned(row, group, limit, known, out):
    if not group:
        return []
    fasta = os.path.join(out, f"{row['name']}.transcripts.fa")
    with open(fasta, 'w') as fh:
        fh.writelines(f">{n}\n{t['sequence']}\n" for n, t in group.items())
    # short seeds find the small exons beside ones the row lacks
    seeds = ['-k', '12', '-w', '3'] if any('least' in t for t in group.values()) else []
    paf = subprocess.run(
        # -N and -p keep the lesser hits of a transcript, which are the gene's copies
        ['minimap2', '-c', '--eqx', '-x', 'splice:hq', *seeds, '-G', str(limit), '-N', '100', '-p', '0.3',
         row['fasta'], fasta],
        check=True, capture_output=True, text=True,
    ).stdout
    os.remove(fasta)
    return [h for line in paf.splitlines() if (h := read_hit(line, row, known))]


def read_hit(line, row, known):
    """One PAF line as a gene copy, or None where it is part of one or a relative."""
    f = line.split('\t')
    length, first, last = int(f[1]), int(f[2]), int(f[3])
    cigar = next(t[5:] for t in f[12:] if t.startswith('cg:Z:'))
    ops = [(int(n), o) for n, o in re.findall(r'(\d+)([=XIDN])', cigar)]
    # minimap2's de counts a gap once however long, so a copy short of an exon
    # or two is still a copy
    identity = 1 - next(float(t[5:]) for t in f[12:] if t.startswith('de:f:'))
    low, high = known[f[0]]['coding']
    # a transcript with no coding stretch is judged on all of itself
    if low >= high:
        low, high = 0, length
    needed = high - low
    along = first
    if f[4] == '-':
        low, high = length - high, length - low
        along = length - last
    at = start = int(f[7]) + row['offset']
    begin = at
    exons, coding, differences = [], [], []
    matched = matched_coding = 0
    for n, o in ops:
        if o == 'N':
            exons.append((start, at))
            start = at + n
        elif o in '=X':
            a, b = max(along, low), min(along + n, high)
            if a < b:
                coding += [at + a - along, at + b - along]
            if o == '=':
                matched += n
                matched_coding += max(0, b - a)
        if o in 'XID':
            differences += range(at, at + n) if o == 'X' else [at]
        along += n if o in '=XI' else 0
        at += n if o in '=XDN' else 0
    exons.append((start, at))
    longest = max((b[0] - a[1] for a, b in zip(exons, exons[1:])), default=0)
    # Coding bases alone are held to the length, since an insertion can replace a
    # gene's last untranslated bases and leave the gene whole.
    least = known[f[0]].get('least')
    if (last - first) / length < (least or 0.9) or matched_coding / needed < (least or 0.8) or identity < ALLELE:
        return None
    contig, there = known[f[0]]['home']
    return {
        'name': f[0],
        'strand': f[4],
        'start': begin,
        'end': at,
        'coding': (min(coding), max(coding)) if is_coding(known[f[0]]) else None,
        'exons': exons,
        'differences': differences,
        'identity': identity,
        'matched': matched,
        'home': contig == row['contig'] and there == begin,
        'alike': known[f[0]]['alike'],
        'stretched': longest > known[f[0]]['intron'] + INSERTED,
    }


def without_relatives(hits):
    """The hits, less the further matches of a gene the row has a close copy of."""
    close = {h['name'] for h in hits if h['identity'] >= CLOSE}
    return [h for h in hits if h['identity'] >= CLOSE or h['name'] not in close]


def is_coding(transcript):
    low, high = transcript['coding']
    return low < high


def overlap(a, b):
    """The stretches that are in both of two lists of them."""
    pairs = ((max(x[0], y[0]), min(x[1], y[1])) for x in a for y in b)
    return [(start, end) for start, end in pairs if start < end]


def total(stretches):
    return sum(end - start for start, end in stretches)


def coding_exons(hit):
    return overlap(hit['exons'], [hit['coding']]) if hit['coding'] else []


def same_copy(a, b):
    """Whether two alignments share most of the shorter one's exons or coding bases."""
    if a['strand'] != b['strand'] or a['end'] <= b['start'] or b['end'] <= a['start']:
        return False
    return any(
        total(overlap(x, y)) * 2 > min(total(x), total(y)) > 0
        for x, y in ((a['exons'], b['exons']), (coding_exons(a), coding_exons(b)))
    )


def is_whole_gene(gene, pseudogene):
    """Whether a copy is a gene rather than a pseudogene that also matches it.

    Many pseudogenes are a piece of their gene, and inside a whole copy of the
    gene the piece can match with fewer differences than the gene does. So a gene
    with coding exons past the piece is whole. Where the pseudogene spans the gene,
    as CYP21A1P spans CYP21A2, the exons both have are compared, and a tie is the
    gene's.
    """
    coding = coding_exons(gene)
    if total(overlap(coding, pseudogene['exons'])) < 0.9 * total(coding):
        return True
    shared = overlap(gene['exons'], pseudogene['exons'])

    def differences(hit):
        return sum(start <= d < end for d in hit['differences'] for start, end in shared)

    return differences(gene) <= differences(pseudogene)


def choose(hits):
    """One transcript for each copy, from hits sorted best first.

    A gene with an intron stretched past reason can be made of two others' exons,
    so it is kept only where nothing else matches.
    """
    kept = []
    for hit in hits:
        rivals = [k for k in kept if same_copy(hit, k)]
        if hit['coding'] and not hit['stretched'] and all(not k['coding'] and is_whole_gene(hit, k) for k in rivals):
            kept = [k for k in kept if k not in rivals]
            rivals = []
        if not rivals:
            kept.append(hit)
    return sorted(kept, key=lambda k: k['start'])


def write_genes(genes, path):
    """BED lines for (contig, gene) pairs."""
    lines = sorted(
        (contig, g['start'], g['end'], g['name'], 0, g['strand'], *g['coding'], 0,
         len(g['exons']), ','.join(str(b - a) for a, b in g['exons']),
         ','.join(str(a - g['start']) for a, _ in g['exons']))
        for contig, g in genes
    )
    with open(path, 'w') as fh:
        fh.writelines('\t'.join(map(str, line)) + '\n' for line in lines)


def call_genes(rows, haplotypes, out, extra=None):
    """Find every copy of the window's genes on each row, from the sequence.

    `extra` holds transcripts to use in place of the annotated ones. Returns how
    many places each gene's transcript aligns to on each row, past the drawn
    stretch included. A gene like its neighbors has more than one.
    """
    known = {**transcripts(rows, haplotypes), **(extra or {})}
    genes, counts = [], []
    for row in rows:
        hits = spliced_hits(row, known, out)
        counts.append(collections.Counter(hit['name'] for hit in hits))
        found = [k for k in choose(hits) if k['coding']]
        row['called'] = found
        genes += [(row['contig'], g) for g in found]
        first, last = row['between']
        row['genes'] = [g for g in found if g['end'] > first and g['start'] < last]
    write_genes(genes, os.path.join(out, 'genes.bed'))
    return counts


def gene_colors(rows, left, right):
    """A color for each gene between the outer two, alike genes sharing one."""
    drawn, shades = {}, {}
    for r in rows:
        for g in r['genes']:
            if g['name'] not in (left, right) and (g['alike'] in shades or len(shades) < len(PALETTE)):
                drawn[g['name']] = shades.setdefault(g['alike'], PALETTE[len(shades) % len(PALETTE)])
    return {
        'field': 'name',
        'scale': {'domain': [*drawn], 'range': [*drawn.values()], 'unknown': '#9a9a9a'},
    }


def rows_track(rows, names, name, left, right):
    """The track that draws each row, given the assembly name of each."""
    return {
        'type': 'SyntenyTrack',
        'trackId': 'rows',
        'name': name,
        'assemblyNames': names,
        'adapter': {
            'type': 'PAFAdapter',
            'uri': 'ribbons.paf',
            'assemblyNames': names,
            'assemblyNameToPanSN': dict(zip(names, (r['name'] for r in rows))),
        },
        'displays': [
            {
                'type': 'MultiWaySyntenyDisplay',
                'displayId': 'rows-MultiWaySyntenyDisplay',
                'height': 90 * len(rows) + 30,
                'rows': {
                    'field': 'assembly',
                    'kept': names[1:],
                    'sort': names[1:],
                    'labels': {names[0]: rows[0]['name']},
                    'spans': {
                        n: f"{r['contig']}:{r['start'] + 1}-{r['end']}"
                        for n, r in zip(names, rows)
                    },
                },
                'laneGeneTracks': ['genes_{assembly}'],
                'encoding': {'color': gene_colors(rows, left, right)},
                'axis': {'show': False},
                'ribbons': {
                    'encoding': {
                        'color': {
                            'field': 'strand',
                            'scale': {
                                'domain': ['1', '-1'],
                                'range': ['#a8a8a8', 'cornflowerblue'],
                                'names': [
                                    'Aligns in the same direction',
                                    'Aligns in the opposite direction',
                                ],
                            },
                        }
                    },
                    'mark': {'interpolate': 'linear'},
                },
            }
        ],
    }


def genes_track(assembly, source, uri='genes.bed'):
    return {
        'type': 'FeatureTrack',
        'trackId': f'genes_{assembly}',
        'name': f'Genes ({source})',
        'assemblyNames': [assembly],
        'adapter': {'type': 'BedAdapter', 'uri': uri},
    }


def rows_session(rows, assembly, name):
    """The top row starts the window, which is as wide as the longest row."""
    top = rows[0]
    span = max(r['end'] - r['start'] for r in rows)
    return {
        'name': name,
        'views': [
            {
                'type': 'LinearGenomeView',
                'assembly': assembly,
                'loc': f"{top['contig']}:{top['start'] + 1}-{top['start'] + span}",
                'tracks': ['rows'],
            }
        ],
    }


def config(rows, left, right):
    names = ['hg38' if r['name'] == REFERENCE else r['name'] for r in rows]
    label = f'{left} to {right}'
    return {
        '$schema': 'https://jbrowse.org/jb2/schema/v5/config.json',
        'assemblies': [
            {
                'name': 'hg38',
                'aliases': [REFERENCE],
                'uri': 'https://jbrowse.org/ucsc/hg38/hg38.chrom.sizes',
            },
            *[{'name': n, 'uri': f'{HOSTED}/{n}.chrom.sizes'} for n in names[1:]],
        ],
        'tracks': [
            rows_track(rows, names, f'{label}, one haplotype per row', left, right),
            *[genes_track(n, r['name']) for n, r in zip(names, rows)],
            {
                'type': 'VariantTrack',
                'trackId': 'hprc_variants',
                'name': 'HPRC release 2 structural variants, by ancestry',
                'assemblyNames': ['hg38'],
                'adapter': {
                    'type': 'VcfTabixAdapter',
                    'uri': f'{HOSTED}/sv-callset/hprc-v2.1-mc-grch38.sv.v4.vcf.gz',
                    'samplesTsvLocation': {'uri': 'https://jbrowse.org/demos/hprc/hprc_samples.tsv'},
                    'fetchSizeLimit': 20000000,
                },
                'displayDefaults': {
                    'rows': 'haplotype',
                    'facet': 'superpopulation',
                    'filter': ['jexl:alleleLength(feature)>=50'],
                },
            },
        ],
        'defaultSession': rows_session(rows, 'hg38', label),
    }


def gap_in(sequence):
    """The unknown bases of a stretch, or 0 where there are too few to matter."""
    unknown = sequence.count('N')
    return unknown if unknown > UNKNOWN else 0


def fetch(rows, urls, out, cache):
    """Each row's stretch of its assembly, by range request."""
    # a little of the neighbouring sequence, as much in each row
    edge = (rows[0]['end'] - rows[0]['start']) // 30
    for row in rows:
        name = row['name']
        sample, _, number = name.partition('.')
        sequence = f"{sample}#{number or 0}#{row['contig']}"
        with open(cached(f'{urls[name]}.fai', cache)) as fh:
            row['length'] = next(int(l.split('\t')[1]) for l in fh if l.split('\t')[0] == sequence)
        row['between'] = row['start'], row['end']
        row['start'] = max(0, row['start'] - edge)
        row['end'] = min(row['length'], row['end'] + edge)
        row['offset'] = max(0, row['start'] - PADDING)
        row['stop'] = min(row['length'], row['end'] + PADDING)
        row['fasta'] = os.path.abspath(os.path.join(out, f'{name}.fa'))
        # run in the cache, where samtools leaves the assembly's index files
        subprocess.run(
            ['samtools', 'faidx', '-o', row['fasta'], urls[name],
             f"{sequence}:{row['offset'] + 1}-{row['stop']}"],
            check=True, cwd=cache,
        )
        drawn = bases(row['fasta'])[row['start'] - row['offset']:row['end'] - row['offset']]
        unknown = gap_in(drawn)
        row['unknown'] = unknown
        if unknown and row['order']:
            sys.exit(
                f"error: cannot draw {name}: {unknown:,} bases of its sequence here are unknown (N), "
                'a gap in the assembly. Pick another haplotype'
            )


def draw(args, urls, reference, cache):
    haplotypes = [reference, *(Haplotype(n, cache) for n in args.haplotypes)]
    out = args.out or args.gene.replace('..', '_')
    os.makedirs(out, exist_ok=True)
    avoid = set()
    while True:
        left, right = flanks(args.gene, reference, haplotypes[1:], avoid)
        rows = []
        for order, haplotype in enumerate(haplotypes):
            row = between(haplotype, reference, left, right)
            if isinstance(row, str):
                sys.exit(f'error: cannot draw {haplotype.name}: {row}. Pick another haplotype')
            rows.append({**row, 'name': haplotype.name, 'order': order})
        fetch(rows, urls, out, cache)
        counts = call_genes(rows, haplotypes, out)
        # the annotation can put a flanking gene on a relative of it, or miss that
        # the gene is itself repeated, so its places are counted in the sequence
        cut = deserts(reference, left, right)
        unsure = {
            name for name, desert in zip((left, right), cut)
            if not desert and any(count[name] != 1 for count in counts)
        }
        if '..' in args.gene:
            unsure = {
                name for name, desert in zip((left, right), cut)
                if not desert and any(not count[name] for count in counts)
            }
            break
        if not unsure:
            break
        avoid |= unsure
    for name in unsure:
        print(f'warning: {name} was not found in every row, so the rows may end in different places', file=sys.stderr)
    if rows[0]['unknown']:
        print(
            f"note: GRCh38 has a gap of {rows[0]['unknown']:,} unknown bases (N) here, "
            'which no row aligns across',
            file=sys.stderr,
        )
    align(rows, out, args.shortest)
    for row in rows:
        size = (row['end'] - row['start']) / 1000
        print(f"{row['name']:10}{size:8.1f} kb  {arrangement(row)}")
    with open(os.path.join(out, 'config.json'), 'w') as fh:
        json.dump(config(rows, left, right), fh, indent=2)
        fh.write('\n')
    print(f'wrote {out}/config.json')


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument('gene', help='a gene symbol, or LEFT..RIGHT')
    parser.add_argument('haplotypes', nargs='*', help='SAMPLE.1 or SAMPLE.2, in row order')
    parser.add_argument('--sample', type=int, default=40, help='haplotypes to survey (default 40; 464 reads them all, about 1 GB)')
    parser.add_argument('--shortest', type=int, default=2000, help='shortest alignment drawn, in bp (default 2000)')
    parser.add_argument('--out', help='output folder (default the gene)')
    args = parser.parse_args()

    cache = 'hprc_cache'
    os.makedirs(cache, exist_ok=True)
    urls = assemblies(cache)
    reference = Haplotype(REFERENCE, cache)
    # both haplotypes of every person, which leaves out GRCh38 and CHM13
    names = sorted(n for n in urls if '.' in n and not n.startswith('CHM13'))
    unknown = [n for n in args.haplotypes if n not in names]
    if unknown:
        sys.exit(f"error: no release 2 haplotype named {', '.join(unknown)}. Names look like {names[0]}")
    if len(set(args.haplotypes)) < len(args.haplotypes):
        sys.exit('error: a haplotype is given twice')
    if args.haplotypes:
        draw(args, urls, reference, cache)
    else:
        survey(args, names, reference, cache)


if __name__ == '__main__':
    main()
