#!/usr/bin/env bash
#
# Three tomato loci where a published structural variant drives a trait, each
# drawn as a stack of panel assemblies with every row aligned to the row under
# it, for a linear synteny view whose bands are real pairwise alignments with a
# CIGAR, and each row's genes lifted from Micro-Tom's RefSeq annotation:
#
#   - CSR (FW11.3, fruit weight): the CSR-D deletion at the 3' end of the gene
#     (Mu et al. 2017)
#   - SlKLUH (fw3.2, fruit weight): a ~50 kb tandem duplication holding SlKLUH
#     (Alonge et al. 2020, Figure 5B)
#   - STM3 (sb1, inflorescence branching): a ~22 kb tandem duplication holding
#     STM3 (Alonge et al. 2020, Figure 6D)
#
# The assemblies are the ones build_tomato_pangenome.sh builds the graph from:
# its graph/<name>.pansn.fa files, each assembly's twelve chromosomes named
# <name>#1#chr<N>. FETCH_ONLY=1 there downloads them without building the graph.
#
# For each locus the script cuts Micro-Tom's window, finds where each row's
# chromosome aligns to it, cuts that stretch, aligns each row to the row under
# it with minimap2, and lifts Micro-Tom's RefSeq genes onto every row with
# Liftoff. Coordinates are written on the whole chromosomes, so each row draws
# on its assembly's own coordinates.
#
# Requires: curl, gzip, awk, python3, samtools, minimap2, liftoff
# Usage:    bash build_tomato_sv_loci.sh <build_tomato_pangenome.sh outdir> [outdir]
#
# Your own loci: edit LOCI. A row is a locus id, Micro-Tom's window (1-based,
# inclusive) and the rows top to bottom, Micro-Tom first, as named in the
# build's panel.tsv.

set -euo pipefail

for tool in curl gzip awk python3 samtools minimap2 liftoff; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

BUILD=$(cd "${1:?usage: build_tomato_sv_loci.sh <build_tomato_pangenome.sh outdir> [outdir]}" && pwd)
OUT="${2:-tomato_sv_loci}"
mkdir -p "$OUT"
cd "$OUT"
mkdir -p chroms pieces lift
THREADS="${THREADS:-8}"
REF=MicroTom
GENARK=https://genome-browser.s3.amazonaws.com/hubs/GCF/036/512/215/GCF_036512215.1

# the genes the loci are about, under the names the papers use; RefSeq's id
# stays in refseq_gene. STM3's is inferred: the SOC1-like MADS-box gene beside
# TM3 (LOC544075), duplicated 22 kb apart in M82
GENE_NAMES="LOC101262990 CSR
LOC101258933 SlKLUH
LOC101259089 STM3"

LOCI="csr chr11 60690001 60740000 MicroTom,TS-623,Heinz1706,M82
fw32 chr3 61600001 61720000 MicroTom,Heinz1706,VF36,M82
sb1 chr1 81250001 81350000 MicroTom,TS-60,M82,Heinz1706"

echo "== Micro-Tom's RefSeq genes, renamed to chr1 to chr12"
if [ ! -s refseq.gtf ]; then
  curl -fsSL "$GENARK/GCF_036512215.1.chromAlias.txt" |
    awk -F'\t' '$5 ~ /^chr([1-9]|1[0-2])$/ { print $1 "\t" $5 }' >refseq2ucsc.tsv
  curl -fsSL "$GENARK/genes/GCF_036512215.1_SLM_r2.1.ncbiRefSeq.gtf.gz" | gzip -dc |
    awk -F'\t' -v OFS='\t' 'NR==FNR { n[$1]=$2; next } ($1 in n) { $1=n[$1]; print }' refseq2ucsc.tsv - >refseq.gtf
fi

chrom_fasta() { # name chrom
  local f="chroms/$1.$2.fa"
  if [ ! -s "$f.fai" ]; then
    [ -s "$BUILD/graph/$1.pansn.fa.fai" ] || samtools faidx "$BUILD/graph/$1.pansn.fa"
    samtools faidx "$BUILD/graph/$1.pansn.fa" "$1#1#$2" >"$f"
    samtools faidx "$f"
  fi
  echo "$f"
}

: >rows.tsv
: >adjacent.paf
while read -r locus chrom start end rows; do
  echo "== $locus: Micro-Tom $chrom:$start-$end"
  IFS=, read -r -a names <<<"$rows"
  window="pieces/$locus.$REF.fa"
  samtools faidx "$(chrom_fasta "$REF" "$chrom")" "$REF#1#$chrom:$start-$end" >"$window"

  for name in "${names[@]}"; do
    piece="pieces/$locus.$name.fa"
    if [ "$name" = "$REF" ]; then
      region="$start-$end"
    else
      # the stretch of the row's chromosome that Micro-Tom's window aligns to:
      # its primary alignments of 3 kb or more, within 2 Mb of their median
      region=$(minimap2 -t "$THREADS" -cx asm20 "$(chrom_fasta "$name" "$chrom")" "$window" 2>/dev/null |
        awk -F'\t' '$11 >= 3000 && /tp:A:P/ { print $8 "\t" $9 }' | python3 -c '
import sys
spans = sorted(tuple(map(int, line.split())) for line in sys.stdin)
mid = spans[len(spans) // 2][0]
near = [s for s in spans if abs(s[0] - mid) < 2_000_000]
print(f"{min(s[0] for s in near) + 1}-{max(s[1] for s in near)}")')
    fi
    samtools faidx "chroms/$name.$chrom.fa" "$name#1#$chrom:$region" >"$piece"
    printf '%s\t%s\t%s\t%s\n' "$locus" "$name" "$chrom" "$region" | tee -a rows.tsv
  done

  echo "   each row against the row under it"
  for ((i = 1; i < ${#names[@]}; i++)); do
    # -c writes the CIGAR the view draws indels from, --eqx splits its
    #   matches from its mismatches
    # asm20 lets a chain run between the copies of a tandem duplication
    # --secondary=no keeps each pair's primary chains; the secondary ones are
    #   duplicated copies aligning to each other
    minimap2 -t "$THREADS" -c --eqx -x asm20 --secondary=no \
      "pieces/$locus.${names[i]}.fa" "pieces/$locus.${names[i - 1]}.fa" 2>/dev/null |
      awk -F'\t' '$11 >= 2000' >>adjacent.paf
  done

  echo "   Micro-Tom's genes lifted onto each row"
  # the window's genes as GFF3 on the window's own coordinates, with the gene
  # lines Liftoff lifts and the GTF lacks
  ref_gff="lift/$locus.$REF.gff3"
  GENE_NAMES="$GENE_NAMES" python3 - refseq.gtf "$chrom" "$start" "$end" "$REF#1#$chrom:$start-$end" >"$ref_gff" <<'PY'
import os
import re
import sys

gtf, chrom, start, end, seqid = sys.argv[1:]
names = dict(line.split() for line in os.environ['GENE_NAMES'].splitlines())
offset, end = int(start) - 1, int(end)
genes, rows = {}, []
for line in open(gtf):
    f = line.rstrip('\n').split('\t')
    if f[0] != chrom or int(f[3]) <= offset or int(f[4]) > end:
        continue
    if f[2] not in ('transcript', 'exon', 'CDS'):
        continue
    attrs = dict(re.findall(r'(\w+) "([^"]*)"', f[8]))
    gene, tx = attrs['gene_id'], attrs['transcript_id']
    s, e = int(f[3]) - offset, int(f[4]) - offset
    g = genes.setdefault(gene, [s, e, f[6]])
    g[0], g[1] = min(g[0], s), max(g[1], e)
    if f[2] == 'transcript':
        rows.append((s, 'mRNA', e, f[6], '.', f'ID={tx};Parent={gene};Name={tx}'))
    else:
        rows.append((s, f[2], e, f[6], f[7], f'Parent={tx}'))
print('##gff-version 3')
for gene, (s, e, strand) in genes.items():
    name = f'{names[gene]};refseq_gene={gene}' if gene in names else gene
    rows.append((s, 'gene', e, strand, '.', f'ID={gene};Name={name}'))
order = {'gene': 0, 'mRNA': 1, 'exon': 2, 'CDS': 3}
for s, kind, e, strand, phase, attrs in sorted(rows, key=lambda r: (r[0], order[r[1]])):
    print(f'{seqid}\tRefSeq\t{kind}\t{s}\t{e}\t.\t{strand}\t{phase}\t{attrs}')
PY
  for name in "${names[@]}"; do
    [ "$name" = "$REF" ] && continue
    # -copies -sc 0.98: also place a second copy of a gene at 98% identity or
    #   more, which is what a tandem duplication holds
    liftoff -p "$THREADS" -copies -sc 0.98 -g "$ref_gff" \
      -o "lift/$locus.$name.gff3" -u "lift/$locus.$name.unmapped.txt" \
      -dir "lift/$locus.$name.intermediate" \
      "pieces/$locus.$name.fa" "$window" >"lift/$locus.$name.log" 2>&1
  done
done <<<"$LOCI"

echo "== pieces lifted back onto whole chromosomes"
# a piece is named <name>#1#<chrom>:<start>-<end>; its offset is start - 1
python3 - <<'PY'
import glob


def whole(name):
    seq, span = name.rsplit(':', 1)
    return seq, int(span.split('-')[0]) - 1


sizes = {}
for fai in glob.glob('chroms/*.fai'):
    for line in open(fai):
        seq, length = line.split('\t')[:2]
        sizes[seq] = int(length)

with open('adjacent.paf') as src, open('tomato_sv_loci.paf', 'w') as dst:
    for line in src:
        f = line.rstrip('\n').split('\t')
        q, qo = whole(f[0])
        t, to = whole(f[5])
        f[0], f[1] = q, str(sizes[q])
        f[2], f[3] = str(int(f[2]) + qo), str(int(f[3]) + qo)
        f[5], f[6] = t, str(sizes[t])
        f[7], f[8] = str(int(f[7]) + to), str(int(f[8]) + to)
        dst.write('\t'.join(f) + '\n')

rows = {line.split('\t')[1] for line in open('rows.tsv')}
genes = {}
for path in sorted(glob.glob('lift/*.gff3')):
    name = path.split('/')[-1].split('.')[1]
    if name not in rows:
        continue
    for line in open(path):
        if line.startswith('#'):
            continue
        f = line.rstrip('\n').split('\t')
        seq, offset = whole(f[0])
        f[0] = seq.split('#')[-1]
        f[3], f[4] = str(int(f[3]) + offset), str(int(f[4]) + offset)
        genes.setdefault(name, []).append(f)
for name, lines in genes.items():
    lines.sort(key=lambda f: (f[0], int(f[3])))
    out = 'MicroTom.refseq.gff3' if name == 'MicroTom' else f'{name}.liftoff.gff3'
    with open(out, 'w') as fh:
        fh.write('##gff-version 3\n')
        fh.writelines('\t'.join(f) + '\n' for f in lines)

PY
# each row's chromosome sizes, which build_tomato_pangenome.sh writes, for its
# assembly in JBrowse
for name in $(cut -f2 rows.tsv | sort -u | grep -vx "$REF"); do
  cp "$BUILD/graph/$name.chrom.sizes" .
done

echo "== config.json"
GENARK="$GENARK" python3 - <<'PY'
import json
import os

genark = os.environ['GENARK']
rows = []
for line in open('rows.tsv'):
    name = line.split('\t')[1]
    if name != 'MicroTom' and name not in rows:
        rows.append(name)
names = ['GCF_036512215.1', *rows]
graph = 'https://jbrowse.org/demos/tomato_pangenome/tomato-microtom-minigraph'
config = {
    'plugins': [
        {
            'name': 'GraphGenomeView',
            'esmUrl': 'https://jbrowse.org/plugins/jbrowse-plugin-graphgenomeviewer/latest/dist/jbrowse-plugin-graphgenomeviewer.esm.js',
        }
    ],
    'assemblies': [
        {
            'name': 'GCF_036512215.1',
            'displayName': 'Micro-Tom (SLM_r2.1)',
            'sequence': {
                'type': 'ReferenceSequenceTrack',
                'trackId': 'GCF_036512215.1-ReferenceSequenceTrack',
                'adapter': {
                    'type': 'TwoBitAdapter',
                    'uri': f'{genark}/GCF_036512215.1.2bit',
                    'chromSizes': f'{genark}/GCF_036512215.1.chrom.sizes.txt',
                },
            },
            'refNameAliases': {
                'adapter': {
                    'type': 'RefNameAliasAdapter',
                    'refNameColumnHeaderName': 'ucsc',
                    'uri': f'{genark}/GCF_036512215.1.chromAlias.txt',
                }
            },
        },
        *[
            {
                'name': name,
                'sequence': {
                    'type': 'ReferenceSequenceTrack',
                    'trackId': f'{name}-ReferenceSequenceTrack',
                    'adapter': {
                        'type': 'ChromSizesAdapter',
                        'uri': f'{name}.chrom.sizes',
                    },
                },
            }
            for name in rows
        ],
    ],
    'tracks': [
        {
            'type': 'FeatureTrack',
            'trackId': 'GCF_036512215.1-ncbiRefSeq',
            'name': 'NCBI RefSeq genes (Micro-Tom)',
            'assemblyNames': ['GCF_036512215.1'],
            'adapter': {
                'type': 'BigBedAdapter',
                'uri': f'{genark}/bbi/GCF_036512215.1_SLM_r2.1.ncbiRefSeq.bb',
                'aggregateField': 'name2',
            },
        },
        {
            'type': 'FeatureTrack',
            'trackId': 'tomato_genes_MicroTom',
            'name': 'Micro-Tom RefSeq genes at the stacked loci',
            'assemblyNames': ['GCF_036512215.1'],
            'adapter': {'type': 'Gff3Adapter', 'uri': 'MicroTom.refseq.gff3'},
        },
        {
            'type': 'GraphTrack',
            'trackId': 'tomato_minigraph_walks',
            'name': 'Tomato assemblies through the pangenome, read from the walk file',
            'assemblyNames': ['GCF_036512215.1'],
            'adapter': {
                'type': 'GfaTabixAdapter',
                'walksUri': f'{graph}.parted.MicroTom',
                'assemblyNameToPanSN': {'GCF_036512215.1': 'MicroTom#1'},
            },
        },
        {
            'type': 'FeatureTrack',
            'trackId': 'tomato_minigraph_bubbles',
            'name': 'Tomato pangenome bubbles',
            'assemblyNames': ['GCF_036512215.1'],
            'adapter': {
                'type': 'MinigraphBubbleAdapter',
                'uri': f'{graph}.bubbles.bed.gz',
                'assemblyNameToPanSN': {'GCF_036512215.1': 'MicroTom'},
            },
        },
        *[
            {
                'type': 'FeatureTrack',
                'trackId': f'tomato_liftoff_{name}',
                'name': f'{name} genes (Micro-Tom RefSeq lifted over by Liftoff)',
                'assemblyNames': [name],
                'adapter': {'type': 'Gff3Adapter', 'uri': f'{name}.liftoff.gff3'},
            }
            for name in rows
        ],
        {
            'type': 'SyntenyTrack',
            'trackId': 'tomato_sv_loci_adjacent',
            'name': 'Tomato loci, each assembly against the next (minimap2)',
            'assemblyNames': names,
            'adapter': {
                'type': 'PAFAdapter',
                'uri': 'tomato_sv_loci.paf',
                'assemblyNames': names,
                'assemblyNameToPanSN': {
                    'GCF_036512215.1': 'MicroTom#1',
                    **{name: f'{name}#1' for name in rows},
                },
            },
        },
    ],
}
with open('config.json', 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
PY

echo "Wrote $(pwd)/tomato_sv_loci.paf, MicroTom.refseq.gff3, <name>.liftoff.gff3, <name>.chrom.sizes and config.json"
