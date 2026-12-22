#!/usr/bin/env bash
#
# The demo behind website/docs/tutorials/pangenome_hprc.md: five loci, each a
# stack of HPRC release 2 haplotypes aligned row to row and drawn with the genes
# found in each row's own sequence, and the CFHR deletions of the whole panel.
#
# hprc_gene_rows.py, the script the page gives its reader, builds every stack,
# and hprc_cfhr_deletions.py calls the deletions. This names the loci, the
# haplotypes and the row labels, and joins everything into one config.
#
# Inputs: the release 2 assemblies in HPRC's S3 bucket, also in GenBank under
# the accessions in HPRC's assembly index, read by range request; and the gene
# models at jbrowse.org/pangenome/hprc-grch38/genes.
#
# Requires: python3, samtools (built with libcurl) and minimap2
# Usage:    bash build_hprc_haplotypes.sh [outdir]
#
# The files of demos/hprc_haplotypes come from this script. To publish them:
#   scripts/deploy-demo.sh demos/hprc_haplotypes hprc_haplotypes

set -euo pipefail

OUT="${1:-hprc_haplotypes}"

for tool in curl python3 samtools minimap2; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAW=https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts
# Downloaded on its own this fetches the two scripts beside itself; in a checkout
# they are already there.
HELPERS=(hprc_gene_rows.py hprc_cfhr_deletions.py)
for h in "${HELPERS[@]}"; do
  [ -f "$HERE/$h" ] || { curl -fsSL -o "$HERE/$h.part" "$RAW/$h" && mv "$HERE/$h.part" "$HERE/$h"; }
done

mkdir -p "$OUT"
cd "$OUT"

# one stack per line: its name, the genes it runs between, the rows from the top
while read -r locus genes rows; do
  echo "== $locus"
  # shellcheck disable=SC2086
  python3 "$HERE/hprc_gene_rows.py" "$genes" $rows --out "build/$locus"
done <<'EOF'
hba HBM..HBQ1 HG00642.2 HG00097.1 HG00735.1
cfhr CFH..CFHR5 NA19700.1 HG00097.1 HG03195.1 HG01934.1
gstt GSTT2..CABIN1 HG00133.1 HG00128.2
flna TKTL1..RPL10 HG00097.1 HG00126.2 HG00128.2
amy AMY2B..PRMT6 HG01361.1 HG00133.1 HG04115.2 HG00232.1
EOF

echo "== the CFHR deletions of all 462 annotated haplotypes, about 1 GB of reads"
[ -s cfhr_deletions.vcf ] || python3 "$HERE/hprc_cfhr_deletions.py"

echo "== config.json"
python3 - <<'PY'
import json
import re

HOSTED = 'https://jbrowse.org/pangenome/hprc-grch38'
LOCI = {
    'hba': {
        'name': 'HBA1 and HBA2',
        'labels': {
            'hg38': 'GRCh38, 2 α-globin genes',
            'HG00642.2': '1 α-globin gene · HG00642.2',
            'HG00097.1': '2 α-globin genes · HG00097.1',
            'HG00735.1': '3 α-globin genes · HG00735.1',
        },
        'color': {'HBA2': '#ff7f0e', 'HBA1': '#d62728'},
        'height': 390,
    },
    'cfhr': {
        'name': 'CFHR3 and CFHR1',
        'labels': {
            'hg38': 'GRCh38',
            'NA19700.1': 'CFHR3 and CFHR1 deleted · NA19700.1',
            'HG00097.1': 'No deletion · HG00097.1',
            'HG03195.1': 'CFHR1 and CFHR4 deleted · HG03195.1',
            'HG01934.1': 'CFHR1 and CFHR4 duplicated · HG01934.1',
        },
        'color': {
            'CFHR3': '#ff7f0e',
            'CFHR1': '#d62728',
            'CFHR4': '#9467bd',
            'CFHR2': '#1f77b4',
        },
        # the rows start on the last exons of CFH, a 95 kb gene
        'left': ('CFH', -12_000),
        'height': 470,
    },
    'gstt': {
        'name': 'GSTT1',
        'labels': {
            'hg38': 'GRCh38, no GSTT1',
            'HG00133.1': 'GSTT1 present · HG00133.1',
            'HG00128.2': 'No GSTT1 · HG00128.2',
        },
        'color': {'GSTT1': '#d62728', 'GSTT2': '#1f77b4'},
        # the rows end in the first 40 kb of CABIN1, a 165 kb gene
        'right': ('CABIN1', 40_000),
        'height': 300,
    },
    'flna': {
        'name': 'FLNA and EMD',
        'labels': {
            'hg38': 'GRCh38',
            'HG00097.1': 'Same order as GRCh38 · HG00097.1',
            'HG00126.2': 'FLNA and EMD inverted · HG00126.2',
            'HG00128.2': 'Same order as GRCh38 · HG00128.2',
        },
        'color': {'FLNA': '#1f77b4', 'EMD': '#d62728'},
        # the rows start on the last exons of TKTL1
        'left': ('TKTL1', -9_000),
        'height': 390,
    },
    'amy': {
        'name': 'AMY1',
        'labels': {
            'hg38': 'GRCh38, 3 AMY1 genes',
            'HG01361.1': '1 AMY1 gene · HG01361.1',
            'HG00133.1': '3 AMY1 genes · HG00133.1',
            'HG04115.2': '5 AMY1 genes · HG04115.2',
            'HG00232.1': '7 AMY1 genes · HG00232.1',
        },
        'color': {'AMY1': '#d62728', 'AMY2A': '#2ca02c', 'AMY2B': '#1f77b4'},
        'height': 470,
    },
}
# GRCh38 numbers its identical AMY1 copies A, B and C, and its two GSTT2s
SAME = {'AMY1A': 'AMY1', 'AMY1B': 'AMY1', 'AMY1C': 'AMY1', 'GSTT2B': 'GSTT2'}

assemblies, genes, rows = {}, set(), []
for locus, look in LOCI.items():
    config = json.load(open(f'build/{locus}/config.json'))
    for assembly in config['assemblies']:
        assemblies.setdefault(assembly['name'], assembly)
    bed = [line.rstrip('\n').split('\t') for line in open(f'build/{locus}/genes.bed')]
    # RefSeq's annotation of the alternate contig that has GSTT1 names the GSTT4
    # copy past it GSTTP2, a pseudogene CAT does not carry onto a haplotype
    past = {g[0]: int(g[2]) for g in bed if g[3] == 'GSTT1'}
    for gene in bed:
        if gene[3] == 'GSTT4' and int(gene[1]) > past.get(gene[0], float('inf')):
            gene[3] = 'GSTTP2'
        gene[3] = SAME.get(gene[3], gene[3])
        genes.add(tuple(gene))
    open(f'{locus}.paf', 'w').write(open(f'build/{locus}/ribbons.paf').read())

    track = next(t for t in config['tracks'] if t['type'] == 'SyntenyTrack')
    track['trackId'] = f'{locus}_rows'
    track['name'] = f"{look['name']}, one haplotype per row"
    track['adapter']['uri'] = f'{locus}.paf'
    display = track['displays'][0]
    display['displayId'] = f'{locus}_rows-MultiWaySyntenyDisplay'
    display['height'] = look['height']
    display['rows']['labels'] = look['labels']
    display['encoding']['color']['scale'] = {
        'domain': list(look['color']),
        'range': list(look['color'].values()),
        'unknown': '#9a9a9a',
    }
    spans = display['rows']['spans']
    for name, span in spans.items():
        contig, start, end = re.fullmatch(r'(.+):(\d+)-(\d+)', span).groups()
        start, end = int(start), int(end)
        inside = [
            g for g in bed if g[0] == contig and int(g[1]) < end and int(g[2]) > start
        ]
        if 'left' in look:
            gene, by = look['left']
            start = next(int(g[2]) for g in inside if g[3] == gene) + by
        if 'right' in look:
            gene, by = look['right']
            end = next(int(g[1]) for g in inside if g[3] == gene) + by
        spans[name] = f'{contig}:{start}-{end}'
    rows.append(track)


def view(track):
    """GRCh38's row starts the window, which is as wide as the longest row."""
    ends = {
        n: [int(x) for x in s.rsplit(':', 1)[1].split('-')]
        for n, s in track['displays'][0]['rows']['spans'].items()
    }
    contig = track['displays'][0]['rows']['spans']['hg38'].rsplit(':', 1)[0]
    start = ends['hg38'][0]
    return f'{contig}:{start}-{start + max(b - a for a, b in ends.values())}'


for track in rows:
    print(track['trackId'], view(track))

with open('genes.bed', 'w') as fh:
    for gene in sorted(genes, key=lambda g: (g[0], int(g[1]), int(g[2]))):
        fh.write('\t'.join(gene) + '\n')

config = {
    '$schema': 'https://jbrowse.org/jb2/schema/v5/config.json',
    'assemblies': list(assemblies.values()),
    'tracks': [
        *rows,
        *[
            {
                'type': 'FeatureTrack',
                'trackId': f'genes_{name}',
                'name': f"Genes ({'GRCh38' if name == 'hg38' else name})",
                'assemblyNames': [name],
                'adapter': {'type': 'BedAdapter', 'uri': 'genes.bed'},
            }
            for name in assemblies
        ],
        {
            'type': 'VariantTrack',
            'trackId': 'cfhr_deletions',
            'name': 'CFHR deletions in 462 haplotypes, called from the assemblies',
            'assemblyNames': ['hg38'],
            'adapter': {
                'type': 'VcfAdapter',
                'uri': 'cfhr_deletions.vcf',
                'samplesTsvLocation': {'uri': 'panel.tsv'},
            },
            'displayDefaults': {
                # a pixel or more per haplotype
                'height': 580,
                'rows': 'haplotype',
                'facet': {
                    'field': 'superpopulation',
                    'sort': ['AFR', 'SAS', 'AMR', 'EUR', 'EAS', 'Other'],
                },
            },
        },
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
    'defaultSession': {
        'name': 'HPRC release 2 haplotypes at the α-globin genes',
        'views': [
            {
                'type': 'LinearGenomeView',
                'assembly': 'hg38',
                'loc': view(rows[0]),
                'tracks': [rows[0]['trackId']],
            }
        ],
    },
}
with open('config.json', 'w') as fh:
    json.dump(config, fh, indent=2, ensure_ascii=False)
    fh.write('\n')
PY

echo "Wrote $(pwd): config.json, genes.bed, cfhr_deletions.vcf, panel.tsv and a .paf per locus"
