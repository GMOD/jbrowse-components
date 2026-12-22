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
import gzip
import json
import os
import re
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


def run(*command):
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout


def contigs(fasta):
    """Each sequence of a FASTA as its contig, its start on it and its length."""
    if not os.path.exists(f'{fasta}.fai'):
        run('samtools', 'faidx', fasta)
    found = {}
    with open(f'{fasta}.fai') as fh:
        for line in fh:
            name, length = line.split('\t')[:2]
            contig, start = name, 0
            if part := re.fullmatch(r'(.+):(\d+)-\d+', name):
                contig, start = part[1], int(part[2]) - 1
            found[name] = {
                'contig': contig,
                'offset': start,
                'length': int(length),
                'whole': start + int(length),
            }
    if any(':' in name for name in found):
        # a slice can give the length of its contig in its header
        with open(fasta) as fh:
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
    for line in run('minimap2', '-c', '-x', 'asm20', '-t', '8', fasta, ends).splitlines():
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
    best = []
    for side, found in hits.items():
        found.sort(key=lambda h: -h['matched'])
        if not found:
            return f'the {side} end of the region is not in it'
        if len(found) > 1 and found[1]['matched'] > 0.9 * found[0]['matched']:
            return f'the {side} end of the region is in it {len(found)} times. Move that end out of the repeat'
        best.append(found[0])
    left, right = best
    if left['sequence'] != right['sequence']:
        return f"the two ends are on {left['sequence']} and {right['sequence']}"
    if left['strand'] == right['strand'] == '-':
        return f"{left['sequence']} runs the other way. Reverse-complement it"
    if left['strand'] != right['strand'] or left['start'] > right['end']:
        return 'the two ends are rearranged'
    return cut(name, fasta, left['sequence'], left['start'], right['end'], out)


def attributes(column):
    return dict(pair.split('=', 1) for pair in column.strip().split(';') if '=' in pair)


def gene_models(path, contig, start, end):
    """Each coding gene that touches the stretch, by its longest coding transcript.

    A gene that runs past the stretch is the exons that are in it.
    """
    names, parents, parts = {}, {}, {}
    with (gzip.open if path.endswith('.gz') else open)(path, 'rt') as fh:
        for line in fh:
            f = line.rstrip('\n').split('\t')
            if len(f) < 9 or f[0] != contig or int(f[4]) <= start or int(f[3]) > end:
                continue
            tags = attributes(f[8])
            if f[2] in ('exon', 'CDS'):
                for parent in tags['Parent'].split(','):
                    parts.setdefault(parent, {'strand': f[6], 'exon': [], 'CDS': []})[f[2]].append((int(f[3]) - 1, int(f[4])))
            elif 'ID' in tags:
                name = tags.get('gene') or tags.get('Name') or tags['ID']
                names[tags['ID']] = name.replace(' ', '_')
                parents[tags['ID']] = tags.get('Parent')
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
    with open(path) as fh:
        for record in fh.read().split('>')[1:]:
            header, *lines = record.split('\n')
            name = header.split()[0]
            first, last = re.search(r'CDS=(\d+)-(\d+)', header).groups()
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
    parser.add_argument('--genes', required=True, help="the reference's genes, GFF3")
    parser.add_argument('--transcripts', help='FASTA of transcripts to look for in place of the annotated ones')
    parser.add_argument('--identity', type=float, default=0.9, help='how closely a copy matches its transcript (default %(default)s)')
    parser.add_argument('--shortest', type=int, default=1000, help='shortest alignment drawn, in bp (default 1000)')
    parser.add_argument('--preset', default='asm10', help='minimap2 preset for the ribbons (default %(default)s; asm20 for more distant assemblies)')
    parser.add_argument('--list', action='store_true', help='print the genes in each assembly and draw nothing')
    parser.add_argument('--out', default='rows', help='output folder (default rows)')
    args = parser.parse_args()
    rows_of.ALLELE = args.identity
    rows_of.INSERTED = INSERTED
    rows_of.LIMITS = LIMITS

    def named(argument):
        name, _, path = argument.rpartition('=')
        return name or re.sub(r'\.(fa|fasta|fna)(\.gz)?$', '', os.path.basename(path)), path

    os.makedirs(args.out, exist_ok=True)
    contig, start, end = re.fullmatch(r'(.+):([\d,]+)-([\d,]+)', args.region).groups()
    start, end = int(start.replace(',', '')) - 1, int(end.replace(',', ''))
    name, fasta = named(args.reference)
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
    models = gene_models(args.genes, contig, (top['offset'] + top['start']) // 2, (top['stop'] + top['end']) // 2)

    ends = os.path.join(args.out, 'ends.fa')
    drawn = rows_of.bases(top['fasta'])[top['start'] - top['offset']:top['end'] - top['offset']]
    size = min(ANCHOR, len(drawn) // 2)
    with open(ends, 'w') as fh:
        fh.write(f'>left\n{drawn[:size]}\n>right\n{drawn[-size:]}\n')

    rows = [top]
    for name, fasta in map(named, args.assemblies):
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
    if args.list:
        return
    # a file each, since assemblies can share their contigs' names
    os.remove(os.path.join(args.out, 'genes.bed'))
    for row in rows:
        path = os.path.join(args.out, f"{row['name']}.genes.bed")
        rows_of.write_genes([(row['contig'], g) for g in row['called']], path)
    rows_of.align(rows, args.out, args.shortest, args.preset)
    with open(os.path.join(args.out, 'config.json'), 'w') as fh:
        json.dump(config(rows, args.region), fh, indent=2)
        fh.write('\n')
    print(f'wrote {args.out}/config.json')


if __name__ == '__main__':
    main()
