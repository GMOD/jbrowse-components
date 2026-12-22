#!/usr/bin/env python3
"""Draw the copies of AMY2B in six dog and wolf assemblies as rows, copy to copy.

    python3 amy2b_rows.py <slices dir> <out dir>

AMY2B sits in a repeat of 14.85 kb whose copies stand in a row, so an aligner can
pair any copy with any other. This pairs them by a rule instead: flank to flank,
copy i to copy i, and the upper row's last copy also to every further copy of the
lower row. The last part is a way to draw it and not a finding, since the copies
match each other about equally. It writes ribbons.paf, a BED of genes per
assembly, units.bed with the repeats, and config.json.

<slices dir> holds one FASTA per row, <assembly>.fa, whose header is
CONTIG:START-END length=SIZE. A contig named CONTIG_reversed is given, and
numbered, from its other end. build_species_gene_rows.sh fetches them.

Requires: python3 and minimap2.
"""

import json
import os
import re
import subprocess
import sys
import tempfile
from itertools import groupby

# the repeat on canFam4's chr6, 0-based. From this start every copy aligns whole
UNIT_START = 47_375_677
UNIT = 14_850
# drawn either side of the copies, enough that a row's label ends before its first
# gene in a window 1300 px wide
FLANK = 14_000
# left off each end of a copy's bar, so that neighbors do not touch
BAR_GAP = 120
# an indel this long cuts a ribbon, and a shorter one is left in it
SPLIT = 500
# AMY2B's exons on canFam4, from XM_038541180.1
EXONS = [
    (47_381_288, 47_381_516),
    (47_382_467, 47_382_593),
    (47_382_699, 47_382_818),
    (47_384_387, 47_384_487),
    (47_384_580, 47_384_703),
    (47_385_455, 47_385_589),
    (47_385_972, 47_386_203),
    (47_386_579, 47_386_777),
    (47_387_804, 47_387_951),
    (47_388_273, 47_388_484),
]
# and its coding sequence, from the start codon to the stop
CODING = (47_381_326, 47_388_441)
# the reference first, then by copy number
ROWS = {
    'canFam4': 'canFam4, a German Shepherd',
    'MexicanWolf.1': 'Mexican wolf',
    'Basenji_China.1': 'Basenji',
    'Beagle_D2023-6-2.1': 'Beagle',
    'Labrador_ROS1.1': 'Labrador',
    'Alfie.1': 'Labrador named Alfie',
}


def align(query, target, *options):
    with tempfile.TemporaryDirectory() as folder:
        for name, sequence in (('q', query), ('t', target)):
            with open(f'{folder}/{name}.fa', 'w') as fh:
                fh.write(f'>{name}\n{sequence}\n')
        paf = subprocess.run(
            ['minimap2', '-x', 'asm20', '-c', '--eqx', *options, f'{folder}/t.fa', f'{folder}/q.fa'],
            check=True, capture_output=True, text=True,
        ).stdout
    for line in paf.splitlines():
        f = line.split('\t')
        cigar = next(t[5:] for t in f if t.startswith('cg:Z:'))
        yield {
            'query': (int(f[2]), int(f[3])),
            'strand': f[4],
            'target': (int(f[7]), int(f[8])),
            'matched': int(f[9]),
            'size': int(f[10]),
            'cigar': [(int(n), o) for n, o in re.findall(r'(\d+)([=XID])', cigar)],
        }


def best(query, target):
    hit = max(align(query, target), key=lambda h: h['matched'])
    assert hit['strand'] == '+', 'the best alignment is on the other strand'
    return hit


def read_slice(path):
    with open(path) as fh:
        header, *lines = fh.read().splitlines()
    name, start, length = re.match(r'>(.+):(\d+)-\d+ length=(\d+)', header).groups()
    return {
        'contig': name.removesuffix('_reversed'),
        'reversed': name.endswith('_reversed'),
        'start': int(start) - 1,
        'length': int(length),
        'bases': ''.join(lines).upper(),
    }


def find_copies(name, row, unit):
    """The repeat's copies in a row's slice, whole and end to end."""
    hits = [
        h for h in align(unit, row['bases'], '-N', '60', '-p', '0.02', '--mask-level', '0.9')
        if h['size'] >= 0.9 * UNIT
    ]
    for h in hits:
        assert h['strand'] == '+', f'{name}: copies on both strands'
        assert h['query'][1] - h['query'][0] >= 0.99 * UNIT, f'{name}: a copy is not whole'
    copies = sorted(h['target'] for h in hits)
    for (_, end), (start, _) in zip(copies, copies[1:]):
        assert 0 <= start - end < 20, f'{name}: two copies are {start - end} bp apart'
    span = copies[0][0] - FLANK, copies[-1][1] + FLANK
    assert 'N' * 10 not in row['bases'][slice(*span)], f'{name}: a gap here can hide copies'
    return copies, span


def place(row, start, end):
    """A stretch of a slice in its contig's own coordinates."""
    start, end = row['start'] + start, row['start'] + end
    return (row['length'] - end, row['length'] - start) if row['reversed'] else (start, end)


def find_genes(name, row, gene):
    """AMY2B's exons and coding stretch in each copy, carried over from canFam4's."""
    first = EXONS[0][0]
    for a, b in row['copies']:
        hit = best(gene, row['bases'][a:b])
        carried, query, target = {}, hit['query'][0], a + hit['target'][0]
        for n, op in hit['cigar']:
            if op in '=X':
                carried.update((query + i, target + i) for i in range(n))
            query += n * (op != 'D')
            target += n * (op != 'I')
        ends = [(carried.get(start - first), carried.get(end - 1 - first)) for start, end in (*EXONS, CODING)]
        assert all(None not in pair for pair in ends), f'{name}: an exon is missing'
        *exons, coding = (place(row, start, end + 1) for start, end in ends)
        yield sorted(exons), coding


def pairs(upper, lower):
    """Which copy of the upper row is joined to each copy of the lower one."""
    return [(min(i, upper - 1), i) for i in range(lower)]


def cut(cigar, query, target):
    """An alignment's stretches between indels of SPLIT or more."""
    for long, run in groupby(cigar, key=lambda op: op[1] in 'ID' and op[0] >= SPLIT):
        run = list(run)
        along = sum(n for n, op in run if op != 'D')
        down = sum(n for n, op in run if op != 'I')
        if not long:
            matched = sum(n for n, op in run if op == '=')
            yield (query, query + along), (target, target + down), matched, sum(n for n, _ in run)
        query += along
        target += down


def ribbons(rows):
    for (upper_name, upper), (lower_name, lower) in zip(rows.items(), list(rows.items())[1:]):
        joined = [
            ((upper['span'][0], upper['copies'][0][0]), (lower['span'][0], lower['copies'][0][0]), 'flank'),
            ((upper['copies'][-1][1], upper['span'][1]), (lower['copies'][-1][1], lower['span'][1]), 'flank'),
            *((upper['copies'][i], lower['copies'][j], 'repeat') for i, j in pairs(len(upper['copies']), len(lower['copies']))),
        ]
        for a, b, part in joined:
            hit = best(upper['bases'][slice(*a)], lower['bases'][slice(*b)])
            for query, target, matched, size in cut(hit['cigar'], a[0] + hit['query'][0], b[0] + hit['target'][0]):
                yield (
                    f"{upper_name}#{upper['contig']}", upper['length'], *place(upper, *query),
                    '+-'[upper['reversed'] != lower['reversed']],
                    f"{lower_name}#{lower['contig']}", lower['length'], *place(lower, *target),
                    matched, size, 60, f'rp:Z:{part}',
                )


def write(path, lines):
    with open(path, 'w') as fh:
        fh.writelines('\t'.join(map(str, line)) + '\n' for line in lines)


def gene_line(row, exons, coding):
    start, end = exons[0][0], exons[-1][1]
    return (
        row['contig'], start, end, 'AMY2B', 0, '-+'[row['reversed']], *coding, 0, len(exons),
        ','.join(str(b - a) for a, b in exons), ','.join(str(a - start) for a, _ in exons),
    )


def bed_track(kind, name):
    return {
        'type': 'FeatureTrack',
        'trackId': f'{kind}_{name}',
        'name': f"{'Genes' if kind == 'genes' else 'AMY2B repeats'} ({name})",
        'assemblyNames': [name],
        'adapter': {'type': 'BedAdapter', 'uri': f'{name}.genes.bed' if kind == 'genes' else 'units.bed'},
    }


def rows_track(rows):
    names = list(rows)
    spans = {}
    for name, row in rows.items():
        start, end = place(row, *row['span'])
        spans[name] = f"{row['contig']}:{start + 1}-{end}{'[rev]' if row['reversed'] else ''}"
    return {
        'type': 'SyntenyTrack',
        'trackId': 'amy2b_rows',
        'name': 'AMY2B copies on one chromosome of each animal',
        'assemblyNames': names,
        'adapter': {
            'type': 'PAFAdapter',
            'uri': 'ribbons.paf',
            'assemblyNames': names,
            'assemblyNameToPanSN': {n: n for n in names},
            'attributeColumns': ['rp'],
        },
        'displays': [
            {
                'type': 'MultiWaySyntenyDisplay',
                'displayId': 'amy2b_rows-MultiWaySyntenyDisplay',
                'height': 620,
                'rows': {
                    'field': 'assembly',
                    'kept': names[1:],
                    'sort': names[1:],
                    'labels': {
                        n: f"{ROWS[n]}: {len(r['copies'])} cop{'y' if len(r['copies']) == 1 else 'ies'}"
                        for n, r in rows.items()
                    },
                    'spans': spans,
                },
                'laneGeneTracks': ['genes_{assembly}'],
                'laneTracks': [
                    {
                        'name': '',
                        'tracks': ['units_{assembly}'],
                        'height': 8,
                        'marks': [{'mark': 'rect', 'encoding': {'color': {'value': '#e08a1e'}}}],
                    }
                ],
                'encoding': {'color': {'value': '#222'}},
                'axis': {'show': False},
                'labels': {'lanes': {'placement': 'overlay'}},
                'ribbons': {
                    'encoding': {
                        'opacity': 1,
                        'color': {
                            'field': 'rp',
                            'scale': {
                                'type': 'ordinal',
                                'domain': ['repeat', 'flank'],
                                'range': ['#fbdfb4', '#ebebeb'],
                                'names': [
                                    'Matches the row above: the AMY2B repeat',
                                    'Matches the row above: either side of it',
                                ],
                            },
                        },
                    },
                    'mark': {'interpolate': 'linear'},
                },
            }
        ],
    }


def config(rows):
    names = list(rows)
    top = rows[names[0]]
    first = place(top, *top['span'])[0]
    longest = max(end - start for start, end in (r['span'] for r in rows.values()))
    return {
        '$schema': 'https://jbrowse.org/jb2/schema/v5/config.json',
        'assemblies': [
            {
                'name': n,
                'sequence': {
                    'type': 'ReferenceSequenceTrack',
                    'trackId': f'{n}_sequence',
                    'adapter': {
                        'type': 'FromConfigRegionsAdapter',
                        'features': [
                            {'uniqueId': r['contig'], 'refName': r['contig'], 'start': 0, 'end': r['length']}
                        ],
                    },
                },
            }
            for n, r in rows.items()
        ],
        'tracks': [
            rows_track(rows),
            *(bed_track(kind, n) for n in names for kind in ('genes', 'units')),
        ],
        'defaultSession': {
            'name': 'AMY2B',
            'views': [
                {
                    'type': 'LinearGenomeView',
                    'assembly': names[0],
                    'loc': f"{top['contig']}:{first + 1}-{first + longest}",
                    'tracks': ['amy2b_rows'],
                }
            ],
        },
    }


def main():
    slices, out = sys.argv[1:]
    os.makedirs(out, exist_ok=True)
    rows = {name: read_slice(os.path.join(slices, f'{name}.fa')) for name in ROWS}
    top = rows['canFam4']
    at = UNIT_START - top['start']
    unit = top['bases'][at:at + UNIT]
    gene = top['bases'][EXONS[0][0] - top['start']:EXONS[-1][1] - top['start']]
    units = []
    for name, row in rows.items():
        row['copies'], row['span'] = find_copies(name, row, unit)
        genes = find_genes(name, row, gene)
        write(os.path.join(out, f'{name}.genes.bed'), (gene_line(row, *found) for found in genes))
        units += [
            (row['contig'], *place(row, start + BAR_GAP, end - BAR_GAP), f'copy {i}')
            for i, (start, end) in enumerate(row['copies'], 1)
        ]
        print(f"{name:20}{len(row['copies'])} copies, {'reversed' if row['reversed'] else 'forward'}")
    write(os.path.join(out, 'units.bed'), units)
    write(os.path.join(out, 'ribbons.paf'), ribbons(rows))
    with open(os.path.join(out, 'config.json'), 'w') as fh:
        json.dump(config(rows), fh, indent=2)
        fh.write('\n')


if __name__ == '__main__':
    main()
