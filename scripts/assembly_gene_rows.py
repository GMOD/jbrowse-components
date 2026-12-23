#!/usr/bin/env python3
"""Compare one region across genome assemblies, one row per assembly.

    python3 assembly_gene_rows.py chr2L:5,199,000-5,221,000 \\
      --reference dm6.fa --genes dm6.gff3 A2.fa B1.fa B4.fa

Finds the region of the reference in each assembly by its two ends, aligns each
row to the one below it, finds every copy of the reference's genes in each row's
sequence, and writes a folder JBrowse opens: config.json, ribbons.paf and a BED
of genes per assembly. --list prints the genes and stops, for a panel of any size.

An assembly is a FASTA file, plain or bgzipped, whose row takes the file's name,
or NAME=FILE. Its contigs need not be named as the reference's are. A sequence
named CONTIG:START-END, as samtools faidx names a slice, keeps its place on the
contig, whose size can follow as length=SIZE.

The genes are found and the rows aligned by hprc_gene_rows.py, which has to be
beside this script.

Requires: python3, samtools and minimap2.
"""

import argparse
import collections
import gzip
import json
import os
import re
import shutil
import subprocess
import sys
from types import SimpleNamespace

import hprc_gene_rows as rows_of

# how much of each end of the region is looked for in an assembly
ANCHOR = 5000
# the least of an end that has to align there
FOUND = 0.5
# how much longer than on the reference an intron may be, enough for a transposon
# and less than a tandem copy of a few genes
INSERTED = 10_000
# so a gene with short introns is not joined to the exons of a copy 15 kb on
LIMITS = (12_000, *rows_of.LIMITS)
# a match less close than this, beside a closer one, can be a related gene
RELATIVE = rows_of.CLOSE


def run(*command):
    done = subprocess.run(command, capture_output=True, text=True)
    if done.returncode:
        said = done.stderr.strip().splitlines() or ['it gave no reason']
        sys.exit(f"error: {' '.join(command[:2])} failed: {said[-1]}")
    return done.stdout


def opened(path):
    return (gzip.open if path.endswith('.gz') else open)(path, 'rt')


def check_files(fastas, others):
    """Stops at a file that is missing, or a FASTA samtools cannot read by position."""
    for path in (*fastas, *others):
        if not os.path.isfile(path):
            sys.exit(f'error: there is no file {path}')
    for path in fastas:
        with open(path, 'rb') as fh:
            head = fh.read(16)
        # bgzip is gzip whose header has a field named BC
        if head[:2] == b'\x1f\x8b' and head[12:14] != b'BC':
            sys.exit(f'error: {path} is compressed with gzip. Unpack it, or compress it with bgzip instead')


def contigs(fasta):
    """Each sequence of a FASTA as its contig, its start on it and its length."""
    if not os.path.exists(f'{fasta}.fai'):
        run('samtools', 'faidx', fasta)
    found, slices = {}, False
    with open(f'{fasta}.fai') as fh:
        for line in fh:
            name, length = line.split('\t')[:2]
            contig, start = name, 0
            if part := re.fullmatch(r'(.+):(\d+)-\d+', name):
                contig, start, slices = part[1], int(part[2]) - 1, True
            found[name] = {
                'contig': contig,
                'offset': start,
                'length': int(length),
                'whole': start + int(length),
            }
    if slices:
        # a slice can give the length of its contig in its header
        with opened(fasta) as fh:
            for line in fh:
                if line[0] == '>' and (size := re.search(r' length=(\d+)', line)):
                    found[line[1:].split()[0]]['whole'] = int(size[1])
    return found


def cut(name, fasta, sequence, start, end, out):
    """A row for a stretch of a sequence, with PADDING either side of it."""
    here = contigs(fasta)[sequence]
    low = max(0, start - rows_of.PADDING)
    high = min(here['length'], end + rows_of.PADDING)
    path = os.path.join(out, f'{name}.fa')
    if os.path.exists(path) and os.path.samefile(path, fasta):
        sys.exit(f'error: {path} would be written over. Give another folder with --out')
    run('samtools', 'faidx', '-o', path, fasta, f'{{{sequence}}}:{low + 1}-{high}')
    offset = here['offset']
    row = {
        'name': name,
        'contig': here['contig'],
        'start': offset + start,
        'end': offset + end,
        'between': (offset + start, offset + end),
        'offset': offset + low,
        'stop': offset + high,
        'length': here['whole'],
        'fasta': path,
    }
    unknown = rows_of.bases(path)[start - low:end - low].count('N')
    # an assembler that cannot size a gap writes it as 100 of them
    if unknown >= 50:
        print(f'note: {name} has {unknown:,} unknown bases (N) here, a gap that can hide copies', file=sys.stderr)
    return row


def find(name, fasta, ends, out):
    """The region's row in an assembly, or why there is none."""
    hits = {'left': [], 'right': []}
    # -N and -p keep the lesser matches of an end, which show that it is in a repeat
    for line in run('minimap2', '-c', '-x', 'asm20', '-t', '8', '-N', '50', '-p', str(FOUND), fasta, ends).splitlines():
        f = line.split('\t')
        length, first, last = int(f[1]), int(f[2]), int(f[3])
        if last - first >= FOUND * length:
            # where the whole end would lie, had all of it aligned
            before, after = (first, length - last) if f[4] == '+' else (length - last, first)
            hits[f[0]].append({
                'sequence': f[5],
                'strand': f[4],
                'start': max(0, int(f[7]) - before),
                'end': min(int(f[6]), int(f[8]) + after),
                'matched': int(f[9]),
            })
    best, repeated = [], []
    for side, found in hits.items():
        found.sort(key=lambda h: -h['matched'])
        if not found:
            return f'the {side} end of the region is not in it'
        if len(found) > 1 and found[1]['matched'] > 0.9 * found[0]['matched']:
            return f'the {side} end of the region is in it {len(found)} times. Move that end out of the repeat'
        best.append(found[0])
        if any(h['sequence'] == found[0]['sequence'] for h in found[1:]):
            repeated.append(side)
    left, right = best
    if left['sequence'] != right['sequence']:
        return f"the two ends are on {left['sequence']} and {right['sequence']}"
    if left['strand'] == right['strand'] == '-':
        return f"{left['sequence']} runs the other way. Reverse-complement it"
    if left['strand'] != right['strand'] or left['start'] > right['end']:
        return 'the two ends are rearranged'
    return {**cut(name, fasta, left['sequence'], left['start'], right['end'], out), 'repeated': repeated}


def doubts(row, top):
    """What the printed genes of a row leave open, each a line for the reader."""
    def past(r):
        return collections.Counter(g['name'] for g in r['called'] if g not in r['genes'])

    said = []
    beyond, usual = past(row), past(top)
    lost = [n for n in dict.fromkeys(g['name'] for g in top['genes']) if beyond[n] > usual[n]]
    if lost:
        said.append(f"has another copy of {', '.join(lost)} outside its row, which is not counted. Start or stop the region further out")
    elif row['repeated']:
        said.append(f"has the {' and '.join(row['repeated'])} end of the region again in part, so copies can lie outside its row. Start or stop the region further out")
    best = {}
    for g in row['genes']:
        best[g['name']] = max(g['identity'], best.get(g['name'], 0))
    for g in row['genes']:
        if g['identity'] < RELATIVE <= best[g['name']]:
            said.append(f"has a {g['name']} at {g['start'] + 1} that matches its transcript at {g['identity']:.1%} beside a closer copy, so it can be a related gene")
    return said


def attributes(column):
    return dict(pair.split('=', 1) for pair in column.strip().split(';') if '=' in pair)


def gene_models(path, contig, start, end):
    """Each coding gene that touches the stretch, by its longest coding transcript.

    A gene that runs past the stretch is the exons that are in it.
    """
    names, parents, parts, seen = {}, {}, {}, {}
    with opened(path) as fh:
        for number, line in enumerate(fh, 1):
            f = line.rstrip('\n').split('\t')
            if len(f) < 9:
                continue
            seen[f[0]] = True
            if f[0] != contig or int(f[4]) <= start or int(f[3]) > end:
                continue
            tags = attributes(f[8])
            if f[2] in ('exon', 'CDS'):
                if 'Parent' not in tags:
                    sys.exit(f'error: line {number} of {path} has {f[2]} with no Parent. The script reads GFF3, where that tag names the transcript')
                for parent in tags['Parent'].split(','):
                    parts.setdefault(parent, {'strand': f[6], 'exon': [], 'CDS': []})[f[2]].append((int(f[3]) - 1, int(f[4])))
            elif 'ID' in tags:
                name = tags.get('gene') or tags.get('Name') or tags['ID']
                names[tags['ID']] = name.replace(' ', '_')
                parents[tags['ID']] = tags.get('Parent')
    if contig not in seen:
        sys.exit(f"error: {path} has nothing on {contig}. It names sequences {', '.join([*seen][:3]) or 'not at all'}. Its sequence names must be the reference FASTA's")
    best = {}
    for transcript, part in parts.items():
        if not part['CDS'] or transcript not in names:
            continue
        exons = sorted(part['exon'] or part['CDS'])
        gene = {
            'name': names.get(parents[transcript]) or names[transcript],
            'contig': contig,
            'start': exons[0][0],
            'end': exons[-1][1],
            'strand': part['strand'],
            'coding': (min(a for a, _ in part['CDS']), max(b for _, b in part['CDS'])),
            'exons': exons,
        }
        size = (rows_of.total(part['CDS']), rows_of.total(exons))
        if gene['name'] not in best or size > best[gene['name']][0]:
            best[gene['name']] = (size, gene)
    return [gene for _, gene in best.values()]


def given_transcripts(path):
    """Transcripts from a FASTA whose headers read NAME CDS=FIRST-LAST, as gffread's do."""
    found = {}
    with opened(path) as fh:
        for record in re.split(r'^>', fh.read(), flags=re.M)[1:]:
            header, *lines = record.split('\n')
            name = header.split()[0]
            coding = re.search(r'\bCDS=(\d+)-(\d+)', header)
            if not coding:
                sys.exit(f'error: the header of {name} in {path} does not say where its coding sequence is. Add it, as in >{name} CDS=101-1300')
            first, last = coding.groups()
            found[name] = {
                'sequence': ''.join(lines).upper(),
                'coding': (int(first) - 1, int(last)),
                'home': (None, None),
                'alike': name,
                # its introns are not known, so it is given room for long ones
                'intron': 80_000,
                # a copy that lost exons is still drawn
                'least': 0.5,
            }
    return found


def config(rows, label):
    names = [r['name'] for r in rows]
    return {
        '$schema': 'https://jbrowse.org/jb2/schema/v5/config.json',
        'assemblies': [
            {
                'name': r['name'],
                'sequence': {
                    'type': 'ReferenceSequenceTrack',
                    'trackId': f"{r['name']}_sequence",
                    'adapter': {
                        'type': 'FromConfigRegionsAdapter',
                        'features': [
                            {
                                'uniqueId': r['contig'],
                                'refName': r['contig'],
                                'start': 0,
                                'end': r['length'],
                            }
                        ],
                    },
                },
            }
            for r in rows
        ],
        'tracks': [
            rows_of.rows_track(rows, names, f'{label}, one assembly per row', None, None),
            *[rows_of.genes_track(n, n, f'{n}.genes.bed') for n in names],
        ],
        'defaultSession': rows_of.rows_session(rows, names[0], label),
    }


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument('region', help='a region of the reference, CONTIG:START-END, whose ends are not repeats')
    parser.add_argument('assemblies', nargs='+', help='FILE or NAME=FILE, in row order')
    parser.add_argument('--reference', required=True, help='the reference genome, FILE or NAME=FILE')
    parser.add_argument('--genes', help="the reference's genes, GFF3")
    parser.add_argument('--transcripts', help='FASTA of transcripts to look for in place of the annotated ones, or on their own without --genes')
    parser.add_argument('--identity', type=float, default=0.9, help='how closely a copy matches its transcript (default %(default)s)')
    parser.add_argument('--shortest', type=int, default=1000, help='shortest alignment drawn, in bp (default 1000)')
    parser.add_argument('--preset', default='asm10', help='minimap2 preset for the ribbons (default %(default)s; asm20 for more distant assemblies)')
    parser.add_argument('--gap', type=int, help='end a ribbon at a gap longer than this, in bp, so each copy of a repeat gets its own')
    parser.add_argument('--list', action='store_true', help='print the genes in each assembly and draw nothing')
    parser.add_argument('--out', default='rows', help='output folder (default rows)')
    args = parser.parse_args()
    if not args.genes and not args.transcripts:
        parser.error('give --genes, --transcripts or both')
    rows_of.ALLELE = args.identity
    rows_of.INSERTED = INSERTED
    rows_of.LIMITS = LIMITS
    # every match as close as --identity is a copy, and doubts() names one that may not be
    rows_of.CLOSE = args.identity

    def named(argument):
        name, _, path = argument.rpartition('=')
        return name or re.sub(r'\.(fa|fasta|fna)(\.gz)?$', '', os.path.basename(path)), path

    for tool in ('samtools', 'minimap2'):
        if not shutil.which(tool):
            sys.exit(f'error: {tool} is not installed')
    region = re.fullmatch(r'(.+):(\d[\d,]*)-(\d[\d,]*)', args.region)
    if not region:
        sys.exit(f'error: {args.region} is not a region. Write it as CONTIG:START-END, such as chr2L:5,197,000-5,222,000')
    contig, start, end = region[1], int(region[2].replace(',', '')) - 1, int(region[3].replace(',', ''))
    if not 0 <= start < end:
        sys.exit(f'error: {args.region} has to start at 1 or later and end after its start')
    name, fasta = named(args.reference)
    given = [named(a) for a in args.assemblies]
    names = [name, *(n for n, _ in given)]
    for n in names:
        if bad := re.search('[/#?%]', n):
            sys.exit(f'error: the name {n} has a {bad[0]}, which the address of a file cannot hold. Give another as NAME=FILE')
        if names.count(n) > 1:
            sys.exit(f'error: two rows are named {n}. Give each its own name as NAME=FILE')
    check_files([fasta, *(path for _, path in given)], [f for f in (args.genes, args.transcripts) if f])
    os.makedirs(args.out, exist_ok=True)
    sequence = next(
        (n for n, c in contigs(fasta).items()
         if c['contig'] == contig and c['offset'] <= start and end <= c['offset'] + c['length']),
        None,
    )
    if sequence is None:
        sys.exit(f'error: {fasta} has no {contig}:{start + 1}-{end}')
    offset = contigs(fasta)[sequence]['offset']
    top = cut(name, fasta, sequence, start - offset, end - offset, args.out)
    # stops halfway through the padding, so a gene that is cut there is whole in every row
    models = gene_models(args.genes, contig, (top['offset'] + top['start']) // 2, (top['stop'] + top['end']) // 2) if args.genes else []
    if not models and not args.transcripts:
        sys.exit(f'error: {args.genes} has no gene with coding exons in {args.region}')

    ends = os.path.join(args.out, 'ends.fa')
    drawn = rows_of.bases(top['fasta'])[top['start'] - top['offset']:top['end'] - top['offset']]
    size = min(ANCHOR, len(drawn) // 2)
    with open(ends, 'w') as fh:
        fh.write(f'>left\n{drawn[:size]}\n>right\n{drawn[-size:]}\n')

    rows = [top]
    for name, fasta in given:
        row = find(name, fasta, ends, args.out)
        if isinstance(row, dict):
            rows.append(row)
        else:
            print(f'{name}: {row}', file=sys.stderr)
            if not args.list:
                sys.exit(1)
    os.remove(ends)
    for order, row in enumerate(rows):
        row['order'] = order
    known = [SimpleNamespace(models={contig: models}), *(SimpleNamespace(models={}) for _ in rows[1:])]
    rows_of.call_genes(rows, known, args.out, given_transcripts(args.transcripts) if args.transcripts else None)
    places = [f"{r['contig']}:{r['start'] + 1}-{r['end']}" for r in rows]
    width = max(len(r['name']) for r in rows)
    for row, place in zip(rows, places):
        size = (row['end'] - row['start']) / 1000
        print(f"{row['name']:{width}}  {place:{max(map(len, places))}}{size:7.1f} kb  {rows_of.arrangement(row)}")
    for row in rows[1:]:
        for doubt in doubts(row, top):
            print(f"note: {row['name']} {doubt}", file=sys.stderr)
    if args.list:
        return
    # a file each, since assemblies can share their contigs' names
    os.remove(os.path.join(args.out, 'genes.bed'))
    for row in rows:
        path = os.path.join(args.out, f"{row['name']}.genes.bed")
        rows_of.write_genes([(row['contig'], g) for g in row['called']], path)
    rows_of.align(rows, args.out, args.shortest, args.preset, args.gap)
    with open(os.path.join(args.out, 'config.json'), 'w') as fh:
        json.dump(config(rows, args.region), fh, indent=2)
        fh.write('\n')
    print(f'wrote {args.out}/config.json')


if __name__ == '__main__':
    main()
