#!/usr/bin/env bash
#
# Build the AlphaGenome 2 tracks described in
# website/docs/tutorials/alphagenome2_singlecell.md, and the PBMC Multiome
# scATAC rows, measured and predicted, that
# website/docs/tutorials/scrna_pseudobulk.md lays one above the other. Every
# AlphaGenome value is a model prediction; JBrowse only draws them.
#
# ETS2 follows DeepMind's fine-mapping notebook
# (colabs/v2/finemapping_ets2.ipynb in google-deepmind/alphagenome): the seven
# SuSiE credible-set SNPs of the IBD association at chr21q22 (Stankey et al.
# 2024, GWAS GCST004133), each scored for its effect on single-cell expression in
# seven ileum immune cell types, one row per gene, SNP and cell type in a tidy
# BED. rs2836882 is then predicted base by base for scATAC with each allele,
# every base of the 64 around it is mutated to each other base (in silico
# mutagenesis, ISM) and scored on ETS2 in macrophages, and the input gradient
# of macrophage ETS2 expression is taken over the 1 Mb around its TSS.
#
# PBMC takes one 10x Multiome experiment, RNA and ATAC read from the same
# cells. The RNA clusters are labeled with the marker panels of
# build_scrna_pseudobulk.sh (pbmc_marker_labels.py), and each label's own RNA
# counts condition AlphaGenome 2's scATAC prediction at six marker loci. The
# same barcodes' ATAC fragments, read by region over HTTPS, give the measured
# rows over the same windows. The script prints how well each predicted row
# matches its measured row, so a later model release can be compared on the
# same data.
#
# Requires: python3 (>=3.11), curl, and an AlphaGenome API key in
#           ALPHAGENOME_API_KEY (free for non-commercial use,
#           https://www.alphagenomedocs.com/installation.html)
# Output:   ets2/expression_effects.bed.gz(.tbi), ets2/credible_set.vcf.gz(.tbi),
#           ets2/*.bw, pbmc_multiome/<Cell_Type>.measured.bw and
#           .predicted.bw, pbmc_multiome/fragments.bed.gz(.tbi) and cells.tsv,
#           config.json wiring them over hg38 with RefSeq genes and opening on
#           ETS2
# Runtime:  a few minutes: about 130 requests, 192 ISM variants and a
#           gradient, a 42 MB count matrix, then the BigWig writing
#
# Usage: ALPHAGENOME_API_KEY=... bash scripts/build_alphagenome2_singlecell.sh [outdir]
#
set -euo pipefail

for tool in python3 curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HELPERS=(hosted_assembly.py pbmc_marker_labels.py)
for h in "${HELPERS[@]}"; do
  [ -f "$SCRIPT_DIR/$h" ] || { curl -fsSL -o "$SCRIPT_DIR/$h.part" \
    "https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/$h" && mv "$SCRIPT_DIR/$h.part" "$SCRIPT_DIR/$h"; }
done

OUTDIR="${1:-alphagenome2_singlecell_build}"
# Where the finished files are served from, and so what config.json points at.
# Override to build a config against local paths.
BASE="${BASE:-https://jbrowse.org/demos/alphagenome2_singlecell}"
DEMO_CONFIG="${DEMO_CONFIG:-https://jbrowse.org/code/jb2/main/test_data/config_demo.json}"

: "${ALPHAGENOME_API_KEY:?set ALPHAGENOME_API_KEY to an AlphaGenome API key}"

# htslib inside pysam reads the ATAC fragments over HTTPS with its own libcurl,
# which on many Linux distributions cannot find the system CA bundle alone.
if [ -z "${CURL_CA_BUNDLE:-}" ] && [ -f /etc/ssl/certs/ca-certificates.crt ]; then
  export CURL_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt
fi

mkdir -p "$OUTDIR/ets2" "$OUTDIR/pbmc_multiome"
cd "$OUTDIR"

[ -d venv ] || python3 -m venv venv
./venv/bin/pip install --quiet --upgrade pip
./venv/bin/pip install --quiet "alphagenome==2.0.*" pyBigWig pysam scanpy leidenalg

MULTIOME=https://cf.10xgenomics.com/samples/cell-arc/1.0.0/pbmc_granulocyte_sorted_3k/pbmc_granulocyte_sorted_3k
[ -f pbmc_multiome/matrix.h5 ] || { curl -fsSL -o pbmc_multiome/matrix.h5.part \
  "${MULTIOME}_filtered_feature_bc_matrix.h5" && mv pbmc_multiome/matrix.h5.part pbmc_multiome/matrix.h5; }

python3 "$SCRIPT_DIR/hosted_assembly.py" config.json hg38 hg38-ncbiRefSeqCurated

./venv/bin/python - "$BASE" "$DEMO_CONFIG" "$SCRIPT_DIR" "$MULTIOME" <<'PY'
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

import anndata as ad
import grpc
import numpy as np
import pandas as pd
import pyBigWig
import pysam
import scanpy as sc
from alphagenome.data import genome
from alphagenome.models.v2 import dna_client, gene_counts_condition, variant_scorers

base, demo_config, script_dir, multiome = sys.argv[1:5]
sys.path.insert(0, script_dir)
from pbmc_marker_labels import LINEAGE, cluster_and_label


def wait_out_quota(method):
    """The API answers RESOURCE_EXHAUSTED past its per-minute request quota."""

    def call(*args, **kwargs):
        for attempt in range(5):
            try:
                return method(*args, **kwargs)
            except grpc.RpcError as e:
                if e.code() != grpc.StatusCode.RESOURCE_EXHAUSTED or attempt == 4:
                    raise
                print(f'{method.__name__}: request quota reached, waiting a minute')
                time.sleep(65)

    return call


model = dna_client.create(os.environ['ALPHAGENOME_API_KEY'])
# The batch calls send each request through one of the first three, so a
# request that meets the quota waits alone; an ISM chunk has no such hook
for name in ('predict_interval', 'predict_variant', 'score_variant', 'score_ism_variants', 'predict_interval_gradients'):
    setattr(model, name, wait_out_quota(getattr(model, name)))
conditions = model.supported_conditions()
by_name = conditions.set_index('biosample_name')
by_curie = conditions.set_index('condition')

CHROM_SIZES = {
    'chr2': 242_193_529,
    'chr5': 181_538_259,
    'chr11': 135_086_622,
    'chr12': 133_275_309,
    'chr17': 83_257_441,
    'chr21': 46_709_983,
}


def slug(name):
    return name.replace(' ', '_')


def write_bigwig(path, rows, decimals=4):
    """rows: (chrom, start, values), one value per base from start. Rounding
    merges neighbouring bases into one BigWig interval, so it sets file size."""
    entries = []
    for chrom, start, values in rows:
        v = np.round(np.asarray(values, dtype=np.float64), decimals)
        change = np.flatnonzero(np.diff(v)) + 1
        s = np.concatenate([[0], change])
        e = np.concatenate([change, [len(v)]])
        keep = v[s] != 0
        entries += zip([chrom] * int(keep.sum()), start + s[keep], start + e[keep], v[s][keep])
    order = list(CHROM_SIZES)
    entries.sort(key=lambda r: (order.index(r[0]), r[1]))
    bw = pyBigWig.open(str(path), 'w')
    bw.addHeader([(c, CHROM_SIZES[c]) for c in order])
    # pyBigWig refuses an empty batch, and a row with no effect anywhere is one
    if entries:
        bw.addEntries(
            [r[0] for r in entries],
            [int(r[1]) for r in entries],
            ends=[int(r[2]) for r in entries],
            values=[float(r[3]) for r in entries],
        )
    else:
        print(f'{path}: every value rounds to zero')
    bw.close()


# ── ETS2 ─────────────────────────────────────────────────────────────────────
# Row order and colors: myeloid first, the lineage the association acts in
ILEUM = [
    ('ileum macrophage', 'Macrophage', 'Myeloid', '#d62728'),
    ('ileum monocyte', 'Monocyte', 'Myeloid', '#ff7f0e'),
    ('ileum B cell', 'B cell', 'Lymphoid', '#1f77b4'),
    ('ileum CD4-positive, alpha-beta T cell', 'CD4 T', 'Lymphoid', '#17becf'),
    ('ileum CD8-positive, alpha-beta T cell', 'CD8 T', 'Lymphoid', '#2ca02c'),
    ('ileum regulatory T cell', 'Treg', 'Lymphoid', '#9467bd'),
    ('ileum natural killer cell', 'NK', 'Lymphoid', '#8c564b'),
]
# rsid, variant, SuSiE PIP, GWAS beta of the alternate (protective) allele
CREDIBLE_SET = [
    ('rs4817986', 'chr21:39093586:G>T', 0.1306, -0.0543),
    ('rs2836878', 'chr21:39093608:G>A', 0.2520, -0.0553),
    ('rs4817987', 'chr21:39093975:C>T', 0.0980, -0.0537),
    ('rs2836881', 'chr21:39094373:G>T', 0.1095, -0.0540),
    ('rs9808651', 'chr21:39094542:G>A', 0.1235, -0.0543),
    ('rs2836882', 'chr21:39094644:G>A', 0.1553, -0.0548),
    ('rs2836883', 'chr21:39094818:G>A', 0.1292, -0.0543),
]
CAUSAL = 'chr21:39094644:G>A'
# The scATAC rows cover the enhancer and 20 kb either side, which is all the
# page zooms to; the whole 1 Mb at base resolution is ~50 MB of BigWig
ATAC_FLANK = 20_000

ileum = {label: by_name.at[biosample, 'condition'] for biosample, label, _, _ in ILEUM}

vcf = Path('ets2/credible_set.vcf')
vcf.write_text(
    '##fileformat=VCFv4.2\n'
    '##contig=<ID=chr21,length=46709983>\n'
    '##INFO=<ID=PIP,Number=1,Type=Float,Description="SuSiE posterior inclusion probability, IBD GCST004133">\n'
    '##INFO=<ID=BETA,Number=1,Type=Float,Description="GWAS beta of the alternate allele">\n'
    '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\n'
    + ''.join(
        f'{c}\t{p}\t{rsid}\t{ref}\t{alt}\t.\t.\tPIP={pip};BETA={beta}\n'
        for rsid, v, pip, beta in CREDIBLE_SET
        for c, p, ref, alt in [v.replace('>', ':').split(':')]
    )
)
pysam.tabix_index(str(vcf), preset='vcf', force=True)

intervals, variants, conds = [], [], []
for _, v, _, _ in CREDIBLE_SET:
    variant = genome.Variant.from_str(v)
    for condition in ileum.values():
        intervals.append(variant.reference_interval.resize(dna_client.SEQUENCE_LENGTH_1MB))
        variants.append(variant)
        conds.append(condition)
scores = variant_scorers.tidy_scores(
    model.score_variants(
        intervals=intervals,
        variants=variants,
        variant_scorers=[variant_scorers.RECOMMENDED_VARIANT_SCORERS['SC_GENE_EXPRESSION']],
        conditions=conds,
    ),
    filter_protein_coding=True,
)
# The 10x 3' observed track, the assay every one of the seven conditions has
expression = scores[
    (scores['output_type'] == 'SC_GENE_EXPRESSION')
    & (scores['imputation_mode'] == 'observed')
    & (scores['Assay title'] == 'scRNA-seq 10X 3')
].assign(variant_id=lambda d: d['variant_id'].astype(str))

causal = genome.Variant.from_str(CAUSAL)
window = causal.reference_interval.resize(dna_client.SEQUENCE_LENGTH_1MB)
predicted = model.predict_variants(
    intervals=window,
    variants=[causal] * len(ileum),
    conditions=list(ileum.values()),
    requested_outputs=[
        dna_client.OutputType.SC_ATAC,
        dna_client.OutputType.SC_GENE_EXPRESSION,
    ],
)
genes = (
    predicted[0].reference.sc_gene_expression.gene_metadata
    .drop_duplicates('gene_name')
    .set_index('gene_name')
)

# One row per gene, SNP and cell type, the gene's span from the model's own
# GENCODE annotation (0-based starts)
label_of = {biosample: label for biosample, label, _, _ in ILEUM}
rsid_of = {v: rsid for rsid, v, _, _ in CREDIBLE_SET}
effects = (
    expression[expression['gene_name'].isin(genes.index)]
    .groupby(['variant_id', 'biosample_name', 'gene_name'])['raw_score']
    .mean()
    .reset_index()
)
bed_rows = sorted(
    (int(genes.at[g, 'Start']), int(genes.at[g, 'End']), g, score, genes.at[g, 'strand'], label_of[b], rsid_of[v])
    for v, b, g, score in effects.itertuples(index=False)
)
bed = Path('ets2/expression_effects.bed')
bed.write_text(
    '#chrom\tchromStart\tchromEnd\tname\tscore\tstrand\tcell_type\tsnp\n'
    + ''.join(
        f'{window.chromosome}\t{s}\t{e}\t{g}\t{score:.4f}\t{strand}\t{cell}\t{rsid}\n'
        for s, e, g, score, strand, cell, rsid in bed_rows
    )
)
pysam.tabix_index(str(bed), preset='bed', force=True)

lo = causal.position - ATAC_FLANK - window.start
hi = causal.position + ATAC_FLANK - window.start
atac_limit = 0
for (biosample, label, _, _), output in zip(ILEUM, predicted):
    ref, alt = output.reference.sc_atac, output.alternate.sc_atac
    assert ref.metadata['biosample_name'].iloc[0] == biosample
    assert ref.resolution == 1
    # One protocol per row, as in the notebook: 10x scATAC through Cell Ranger
    tenx = (
        (ref.metadata['Assay title'] == 'scATAC-seq 10X')
        & (ref.metadata['data_pipeline'] == 'cellranger')
    ).to_numpy()
    r = ref.values[lo:hi, tenx].mean(axis=1)
    a = alt.values[lo:hi, tenx].mean(axis=1)
    write_bigwig(f'ets2/atac_reference_{slug(label)}.bw', [(window.chromosome, window.start + lo, r)], 2)
    write_bigwig(f'ets2/atac_change_{slug(label)}.bw', [(window.chromosome, window.start + lo, a - r)], 2)
    atac_limit = max(atac_limit, float(np.ceil(np.abs(a - r).max())))

# supported_conditions() calls these cell types' scATAC imputed: the model saw
# no ileum scATAC in training, and the track names say so
atac_modes = {by_name.at[b, 'sc_atac'] for b, _, _, _ in ILEUM}
assert atac_modes == {'imputed_supported'}, atac_modes
atac_note = 'imputed: no ileum scATAC in training'

ISM_WIDTH = 64
ism_interval = causal.reference_interval.resize(ISM_WIDTH)
ism = model.score_ism_variants(
    interval=window,
    ism_interval=ism_interval,
    condition=ileum['Macrophage'],
    variant_scorers=[variant_scorers.RECOMMENDED_VARIANT_SCORERS['SC_GENE_EXPRESSION']],
)
# A row per base mutated to, each base's score its effect on ETS2; the
# reference base's own cell is zero and draws empty
ism_by_base = {allele: np.zeros(ism_interval.width) for allele in 'ACGT'}
for [scored] in ism:
    variant = scored.uns['variant']
    gene = (scored.obs['gene_name'] == 'ETS2').to_numpy()
    track = ((scored.var['Assay title'] == 'scRNA-seq 10X 3') & (scored.var['imputation_mode'] == 'observed')).to_numpy()
    ism_by_base[variant.alternate_bases][variant.start - ism_interval.start] = scored.X[gene][:, track].item()
for allele, values in ism_by_base.items():
    write_bigwig(f'ets2/ism_{allele}.bw', [(ism_interval.chromosome, ism_interval.start, values)], 3)
ism_limit = np.ceil(float(max(np.abs(v).max() for v in ism_by_base.values())) * 20) / 20

# Gradient times input: one value per base, positive where the reference base
# raises the predicted expression
gradient = model.predict_interval_gradients(
    genes.at['ETS2', 'gene_id'],
    requested_output=dna_client.OutputType.SC_GENE_EXPRESSION,
    condition=ileum['Macrophage'],
)
per_base = gradient.gradients.sum(axis=1)
write_bigwig('ets2/gradient_ETS2_Macrophage.bw', [(gradient.interval.chromosome, gradient.interval.start, per_base)])
gradient_limit = np.ceil(float(np.abs(per_base).max()) * 20) / 20

print('ETS2 rs2836882 expression effect by cell type:')
print(
    expression[(expression['variant_id'] == CAUSAL) & expression['gene_name'].isin(['ETS2', 'PSMG1', 'BRWD1'])]
    .groupby(['gene_name', 'biosample_name'])['raw_score'].mean().unstack().round(3).to_string()
)
print(f'largest ETS2 input gradient at {gradient.interval.start + int(np.abs(per_base).argmax()) + 1:,} (1-based)')

# ── PBMC ─────────────────────────────────────────────────────────────────────
# 131 kb around each marker the scRNA/scATAC page opens
LOCI = {
    'CD8A': ('chr2', 86_800_000),
    'MS4A1': ('chr11', 60_470_000),
    'LYZ': ('chr12', 69_350_000),
    'GNLY': ('chr2', 85_690_000),
    'CCR7': ('chr17', 40_560_000),
    'CD14': ('chr5', 140_632_000),
}
# The API takes up to 256 cells per request and recommends at least 16
MAX_CELLS, MIN_CELLS = 128, 16
# Both tracks are drawn in bins this wide: one cell has a few thousand
# fragments genome-wide, so a measured cut per base is almost all zeros, and
# the predicted rows are averaged over the same bins so the two compare
BIN = 200

rna = cluster_and_label(sc.read_10x_h5('pbmc_multiome/matrix.h5'))
labels = rna.obs['cell_type'].value_counts()
rows = [(name, group, color) for name, group, color in LINEAGE if labels.get(name, 0) >= MIN_CELLS]
print('rows:', [name for name, _, _ in rows])
# AlphaGenome takes raw UMI counts, genes named by unversioned Ensembl ID
counts = ad.AnnData(
    rna.layers['counts'],
    obs=rna.obs[['cell_type']],
    var=pd.DataFrame(index=rna.var['gene_ids'].astype(str).to_numpy()),
)
# label_values leaves out labels with too few cells to condition on
cells = gene_counts_condition.subsample(
    counts, n_cells=MAX_CELLS, label_key='cell_type', label_values=[name for name, _, _ in rows], seed=0
)
label_of_barcode = dict(zip(rna.obs_names, rna.obs['cell_type']))
fragments = pysam.TabixFile(f'{multiome}_atac_fragments.tsv.gz', index=f'{multiome}_atac_fragments.tsv.gz.tbi')

# The fragments themselves, a line per labeled cell's, and the table naming each
# cell's label and cluster, for the track that draws a row per cell
rna.obs[['cell_type', 'leiden']].to_csv(
    'pbmc_multiome/cells.tsv', sep='\t', header=['cell_type', 'cluster'], index_label='barcode'
)
cell_fragments = []

predicted = {name: [] for name, _, _ in rows}
measured = {name: [] for name, _, _ in rows}
pred_bins, obs_bins = [], []
for chrom, center in LOCI.values():
    interval = genome.Interval(chrom, center, center + 1).resize(dna_client.SEQUENCE_LENGTH_100KB)
    outputs = model.predict_intervals(
        intervals=[interval] * len(rows),
        requested_outputs=[dna_client.OutputType.SC_ATAC],
        cell_conditionings=[cells[name] for name, _, _ in rows],
        cell_condition_names=[slug(name) for name, _, _ in rows],
    )
    cuts = {name: np.zeros(interval.width) for name, _, _ in rows}
    for line in fragments.fetch(chrom, interval.start, interval.end):
        _, start, end, barcode, _ = line.split('\t')
        name = label_of_barcode.get(barcode)
        if name in cuts:
            cell_fragments.append((chrom, int(start), int(end), barcode))
            # Each fragment end is one Tn5 insertion
            for cut in (int(start), int(end) - 1):
                if interval.start <= cut < interval.end:
                    cuts[name][cut - interval.start] += 1
    n_bins = interval.width // BIN
    for (name, _, _), output in zip(rows, outputs):
        td = output.sc_atac
        assert td.resolution == 1
        tenx = (
            (td.metadata['Assay title'] == 'scATAC-seq 10X')
            & (td.metadata['data_source'] == 'cellranger')
        ).to_numpy()
        assert tenx.sum() == 1, td.metadata
        values = td.values[: n_bins * BIN, tenx][:, 0].reshape(n_bins, BIN).mean(axis=1)
        # Per cell, so a label of 30 cells compares with one of 1,000
        binned = cuts[name][: n_bins * BIN].reshape(n_bins, BIN).sum(axis=1) / labels[name]
        predicted[name].append((chrom, interval.start, np.repeat(values, BIN)))
        measured[name].append((chrom, interval.start, np.repeat(binned, BIN)))
        pred_bins.append(np.log1p(values))
        obs_bins.append(np.log1p(binned))

with open('pbmc_multiome/fragments.bed', 'w') as f:
    print('#chrom', 'chromStart', 'chromEnd', 'barcode', sep='\t', file=f)
    for fragment in sorted(cell_fragments):
        print(*fragment, sep='\t', file=f)
pysam.tabix_index('pbmc_multiome/fragments.bed', preset='bed', force=True)

for name, _, _ in rows:
    write_bigwig(f'pbmc_multiome/{slug(name)}.predicted.bw', predicted[name], 3)
    write_bigwig(f'pbmc_multiome/{slug(name)}.measured.bw', measured[name], 3)

# Promoters open in every cell type dominate a raw correlation, so each row is
# compared after subtracting the mean over cell types: what is left is the
# part of the signal that tells one cell type from another
n = len(rows)
P = np.stack([np.concatenate(pred_bins[i::n]) for i in range(n)])
O = np.stack([np.concatenate(obs_bins[i::n]) for i in range(n)])
P, O = P - P.mean(axis=0), O - O.mean(axis=0)
r = [np.corrcoef(p, o)[0, 1] for p, o in zip(P, O)]
print('\nPBMC Multiome scATAC, predicted against measured, cell-type-specific r per label:')
print(pd.Series(r, index=[name for name, _, _ in rows]).round(2).to_string())


def pbmc_track(track_id, name, category, kind, title):
    return {
        'type': 'MultiQuantitativeTrack',
        'trackId': track_id,
        'name': name,
        'category': category,
        'assemblyNames': ['hg38'],
        'adapter': {
            'type': 'MultiWiggleAdapter',
            'subadapters': [
                {
                    'type': 'BigWigAdapter',
                    'name': label,
                    'group': group,
                    'color': color,
                    'uri': f'{base}/pbmc_multiome/{slug(label)}.{kind}.bw',
                }
                for label, group, color in rows
            ],
        },
        'displayDefaults': {'mark': 'bar', 'height': 300, 'encoding': {'y': {'axis': {'title': title}}}},
    }


# ── config ───────────────────────────────────────────────────────────────────
def multi(track_id, name, prefix, rows, display):
    return {
        'type': 'MultiQuantitativeTrack',
        'trackId': track_id,
        'name': name,
        'category': ['AlphaGenome 2'],
        'assemblyNames': ['hg38'],
        'adapter': {
            'type': 'MultiWiggleAdapter',
            'subadapters': [
                {
                    'type': 'BigWigAdapter',
                    'name': label,
                    'group': group,
                    'color': color,
                    'uri': f'{base}/ets2/{prefix}_{slug(label)}.bw',
                }
                for label, group, color in rows
            ],
        },
        'displayDefaults': display,
    }


def signed(limit, title, height=240):
    return {
        'mark': 'bar',
        'height': height,
        'encoding': {'y': {'scale': {'domainMin': -limit, 'domainMax': limit}, 'axis': {'title': title}}},
    }


# The notebook's heatmap laid along the genome: one section per facet value,
# each gene a rect in the score's color, overlapping genes packed into lanes
def effects_track(track_id, name, keep, facet, sort):
    return {
        'type': 'FeatureTrack',
        'trackId': track_id,
        'name': name,
        'category': ['AlphaGenome 2'],
        'assemblyNames': ['hg38'],
        'adapter': {'type': 'BedTabixAdapter', 'uri': f'{base}/ets2/expression_effects.bed.gz'},
        'displays': [
            {
                'type': 'LinearMarkDisplay',
                'displayId': f'{track_id}-LinearMarkDisplay',
                'height': 300,
                'filter': [keep],
                'facet': {'field': facet, 'sort': sort, 'transform': [{'type': 'pileup'}]},
                'encoding': {
                    'color': {
                        'field': 'score',
                        'scale': {'type': 'linear', 'scheme': 'redblue', 'domainMin': -0.3, 'domainMax': 0.3, 'domainMid': 0},
                        'legend': {'title': 'log fold change'},
                    }
                },
                'marks': [{'mark': 'rect'}],
                'tooltip': 'name',
            }
        ],
    }


cell_rows = [(label, group, color) for _, label, group, color in ILEUM]
# The ETS2 enhancer view lays the measured blood monocyte rows of the hosted
# 10x 5k PBMC scATAC track (build_scatac_pseudobulk.sh) under its prediction
with urllib.request.urlopen(demo_config) as res:
    pbmc5k = next(
        t for t in json.load(res)['tracks'] if t['trackId'] == 'pbmc5k_scatac_pseudobulk_hg38'
    )['adapter']['subadapters']
config = json.load(open('config.json'))
config['tracks'] += [
    {
        'type': 'MultiQuantitativeTrack',
        'trackId': 'pbmc5k_scatac_monocytes_hg38',
        'name': 'Single-cell ATAC pseudobulk, blood monocytes (10x 5k PBMC, SnapATAC2)',
        'category': ['Single cell'],
        'assemblyNames': ['hg38'],
        'adapter': {
            'type': 'MultiWiggleAdapter',
            'subadapters': [s for s in pbmc5k if s['name'] in ('CD14 Mono', 'CD16 Mono')],
        },
        'displayDefaults': {'mark': 'bar', 'height': 100},
    },
    {
        'type': 'VariantTrack',
        'trackId': 'ets2_ibd_credible_set',
        'name': 'IBD credible set at chr21q22',
        'assemblyNames': ['hg38'],
        'adapter': {'type': 'VcfTabixAdapter', 'uri': f'{base}/ets2/credible_set.vcf.gz'},
    },
    effects_track(
        'ag2_ets2_expression_by_cell_type',
        'rs2836882 predicted expression effect per gene, by ileum cell type',
        {'field': 'snp', 'equal': 'rs2836882'},
        'cell_type',
        [label for _, label, _, _ in ILEUM],
    ),
    effects_track(
        'ag2_ets2_macrophage_by_snp',
        'Macrophage predicted expression effect per gene, by credible-set SNP',
        {'field': 'cell_type', 'equal': 'Macrophage'},
        'snp',
        [rsid for rsid, _, _, _ in CREDIBLE_SET],
    ),
    {
        'type': 'QuantitativeTrack',
        'trackId': 'ag2_ets2_gradient',
        'name': 'Input gradient of ETS2 expression in ileum macrophage',
        'category': ['AlphaGenome 2'],
        'assemblyNames': ['hg38'],
        'adapter': {'type': 'BigWigAdapter', 'uri': f'{base}/ets2/gradient_ETS2_Macrophage.bw'},
        'displayDefaults': signed(gradient_limit, 'gradient × input', 100),
    },
    {
        'type': 'MultiQuantitativeTrack',
        'trackId': 'ag2_ets2_ism',
        'name': 'rs2836882 ISM, ETS2 expression in ileum macrophage, by base mutated to',
        'category': ['AlphaGenome 2'],
        'assemblyNames': ['hg38'],
        'adapter': {
            'type': 'MultiWiggleAdapter',
            'subadapters': [
                {'type': 'BigWigAdapter', 'name': base_to, 'uri': f'{base}/ets2/ism_{base_to}.bw'}
                for base_to in 'ACGT'
            ],
        },
        'displayDefaults': {
            'mark': 'rect',
            'height': 80,
            'encoding': {
                'y': {'scale': {'domainMin': -ism_limit, 'domainMax': ism_limit}},
                'color': {
                    'scale': {'type': 'linear', 'scheme': 'redblue', 'domainMid': 0},
                    'legend': {'title': 'log fold change'},
                },
            },
        },
    },
    multi(
        'ag2_ets2_atac_reference',
        f'Predicted scATAC, risk allele ({atac_note})',
        'atac_reference',
        cell_rows,
        {'mark': 'bar', 'height': 240, 'encoding': {'y': {'axis': {'title': 'predicted scATAC'}}}},
    ),
    multi(
        'ag2_ets2_atac_change',
        f'Predicted scATAC change, protective minus risk ({atac_note})',
        'atac_change',
        cell_rows,
        signed(atac_limit, 'scATAC change'),
    ),
    pbmc_track(
        'pbmc_multiome_scatac_measured',
        'Single-cell ATAC by RNA label, measured (10x PBMC Multiome 3k, marker loci)',
        ['Single cell'],
        'measured',
        'Tn5 cuts per cell',
    ),
    pbmc_track(
        'pbmc_multiome_scatac_predicted',
        "AlphaGenome 2 scATAC imputed from each RNA label's cells (10x PBMC Multiome 3k, marker loci)",
        ['AlphaGenome 2'],
        'predicted',
        'predicted scATAC',
    ),
    {
        'type': 'FeatureTrack',
        'trackId': 'pbmc_multiome_fragments',
        'name': 'Single-cell ATAC fragments, a row per cell (10x PBMC Multiome 3k, marker loci)',
        'category': ['Single cell'],
        'assemblyNames': ['hg38'],
        'adapter': {
            'type': 'BedTabixAdapter',
            'uri': f'{base}/pbmc_multiome/fragments.bed.gz',
            'samplesTsvLocation': {'uri': f'{base}/pbmc_multiome/cells.tsv'},
        },
        'displays': [
            {
                'type': 'LinearMultiRowFeatureDisplay',
                'displayId': 'pbmc_multiome_fragments-LinearMultiRowFeatureDisplay',
                'height': 400,
                'facet': {'field': 'cell_type', 'sort': [label for label, _, _ in rows]},
                'rows': {
                    'field': 'barcode',
                    'color': {
                        'field': 'cell_type',
                        'scale': {
                            'domain': [label for label, _, _ in rows],
                            'range': [color for _, _, color in rows],
                        },
                    },
                    'axis': {'labels': False},
                },
            }
        ],
    },
]
# ETS2 to the GET1-SH3BGR readthrough, then the enhancer with the measured
# blood monocyte rows of the PBMC track under the predicted change
config['defaultSession'] = {
    'name': 'ETS2',
    'views': [
        {
            'type': 'LinearGenomeView',
            'assembly': 'hg38',
            'loc': 'chr21:38,700,000-39,600,000',
            'tracks': [
                {'trackId': 'hg38-ncbiRefSeqCurated', 'compactness': 'compact', 'height': 70},
                {'trackId': 'ets2_ibd_credible_set', 'height': 40},
                'ag2_ets2_expression_by_cell_type',
                'ag2_ets2_gradient',
            ],
        },
        {
            'type': 'LinearGenomeView',
            'assembly': 'hg38',
            'loc': 'chr21:39,094,144-39,095,144',
            'tracks': [
                {'trackId': 'ets2_ibd_credible_set', 'height': 40},
                'ag2_ets2_atac_change',
                'pbmc5k_scatac_monocytes_hg38',
                'ag2_ets2_ism',
            ],
        },
    ],
}
Path('config.json').write_text(json.dumps(config, indent=2) + '\n')
PY

echo "built $OUTDIR"
