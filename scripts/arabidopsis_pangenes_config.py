#!/usr/bin/env python3
"""config.json for the 1001G+ Arabidopsis pan-genes demo, from what is built.

Run in the directory build_arabidopsis_pangenes.sh writes: reads
accessions.tsv (id, name), the chrom.sizes and aliases written beside it, and
columns.txt, the .blocks column order orthologs2jbrowse printed, which
blockAssemblies and bedLocations list.
--base-url <prefix> writes the files as absolute URLs, for a config hosted
somewhere else.
"""

import json
import sys

BASE = sys.argv[sys.argv.index('--base-url') + 1].rstrip('/') + '/' if '--base-url' in sys.argv else ''
ANCHOR = 'Col-0.6909'
CLASSES = {'domain': ['core', 'dispensable', 'private'], 'range': ['#b8c4d0', '#e6550d', '#6a51a3']}
CLASS_COLOR = {'color': {'field': 'pangene', 'scale': CLASSES}}
SHARED_CLASS_COLOR = {
    'color': {
        'field': 'pangene',
        'scale': {key: values[:2] for key, values in CLASSES.items()},
    }
}

with open('accessions.tsv') as fh:
    ROWS = [line.rstrip('\n').split('\t') for line in fh]
NAMES = [name for _, name in ROWS]
with open('columns.txt') as fh:
    COLUMNS = fh.read().split()
if sorted(COLUMNS) != sorted(NAMES):
    sys.exit(f'columns.txt names {COLUMNS}, accessions.tsv {NAMES}')


def assembly(acc_id, name):
    return {
        'name': name,
        'displayName': name if name == acc_id else f'{name} ({acc_id})',
        'sequence': {
            'type': 'ReferenceSequenceTrack',
            'trackId': f'{name}-ReferenceSequenceTrack',
            'adapter': {'type': 'ChromSizesAdapter', 'uri': f'{BASE}{name}.chrom.sizes'},
        },
        'refNameAliases': {'uri': f'{BASE}{name}.aliases.txt'},
    }


def gene_track(name):
    return {
        'type': 'FeatureTrack',
        'trackId': f'{name}_pangenes',
        'name': f'{name} genes, by pan-gene class',
        'assemblyNames': [name],
        'adapter': {'type': 'Gff3TabixAdapter', 'uri': f'{BASE}{name}.pangenes.gff3.gz'},
        'displays': [
            {
                'type': 'LinearBasicDisplay',
                'displayId': f'{name}_pangenes-LinearBasicDisplay',
                'encoding': CLASS_COLOR,
            },
        ],
    }


config = {
    '$schema': 'https://jbrowse.org/jb2/schema/v5/config.json',
    'assemblies': [assembly(acc_id, name) for acc_id, name in ROWS],
    'tracks': [
        *(gene_track(name) for name in NAMES),
        {
            'type': 'SyntenyTrack',
            'trackId': 'pangenes_1001g',
            'name': 'Pan-genes, 1001G+ consensus annotation',
            'assemblyNames': NAMES,
            'adapter': {
                'type': 'MCScanBlocksAdapter',
                'uri': f'{BASE}pangenes.blocks.gz',
                'blockAssemblies': COLUMNS,
                'bedLocations': [f'{BASE}{name}.bed.gz' for name in COLUMNS],
                'attributeColumns': ['presence', 'pangene'],
            },
            'displays': [
                {
                    'type': 'MultiWaySyntenyDisplay',
                    'displayId': 'pangenes_1001g-MultiWaySyntenyDisplay',
                    'laneGeneTracks': ['{assembly}_pangenes'],
                    'encoding': CLASS_COLOR,
                    'ribbons': {'encoding': SHARED_CLASS_COLOR},
                    'rows': {'sort': [n for n in NAMES if n != ANCHOR]},
                },
            ],
        },
        {
            'type': 'FeatureTrack',
            'trackId': 'pangenes_pav',
            'name': 'Pan-gene presence/absence on Col-0, one row per accession',
            'assemblyNames': [ANCHOR],
            'adapter': {'type': 'BedTabixAdapter', 'uri': f'{BASE}pangenes.pav.bed.gz'},
            'displays': [
                {
                    'type': 'LinearMultiRowFeatureDisplay',
                    'displayId': 'pangenes_pav-LinearMultiRowFeatureDisplay',
                    'rows': {'field': 'sample', 'sort': NAMES},
                    'encoding': {
                        'color': {
                            'field': 'state',
                            'scale': {'domain': ['present', 'absent'], 'range': ['#3f4b5b', '#e3e3e3']},
                        },
                    },
                },
            ],
        },
    ],
    'defaultSession': {
        'name': 'RPS5 presence/absence across the 1001G+ accessions',
        'views': [
            {
                'type': 'LinearGenomeView',
                'assembly': ANCHOR,
                'loc': 'Chr1:4,140,000-4,175,000',
                'tracks': [f'{ANCHOR}_pangenes', 'pangenes_pav'],
            },
        ],
    },
}

with open('config.json', 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
