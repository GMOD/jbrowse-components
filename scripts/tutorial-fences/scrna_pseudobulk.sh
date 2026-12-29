# shellcheck shell=bash
# The commands of tutorials/scrna_pseudobulk.md, on slices of 10x's own files

DEMOS=https://jbrowse.org/demos
RNA_BAM=https://cf.10xgenomics.com/samples/cell-exp/3.0.2/5k_pbmc_v3/5k_pbmc_v3_possorted_genome_bam.bam
MULTIOME=https://cf.10xgenomics.com/samples/cell-arc/1.0.0/pbmc_granulocyte_sorted_3k/pbmc_granulocyte_sorted_3k

# MS4A1 marks B cells, CD8A CD8 T cells. KI270728.1 is an unplaced contig, which
# 10x's files hold beside the chromosomes and UCSC names differently
slice_fragments() {
  (
    echo '# id=pbmc_granulocyte_sorted_3k'
    tabix "${MULTIOME}_atac_fragments.tsv.gz" \
      chr2:86780000-86820000 chr11:60450000-60490000 KI270728.1
  ) | bgzip >fragments.tsv.gz
  curl -fsS "$DEMOS/alphagenome2_singlecell/pbmc_multiome/cells.tsv" -o cells.tsv
  curl -fsSO https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.chrom.sizes
}

check_rna_bam() {
  venv deeptools anndata
  curl -fsSO "$DEMOS/scrna_pbmc5k/pbmc5k_scrna.h5ad"
  python - <<'PY'
import anndata as ad

cells = ad.read_h5ad("pbmc5k_scrna.h5ad", backed="r").obs["cell_type"]
cells = cells[cells.isin(["B", "CD8 T", "Platelet"])]
cells.to_csv("barcodes.tsv", sep="\t", header=False)
PY
  # a label with the space and the slash a file name cannot keep
  sed -i 's|CD8 T|CD8/NK T|' barcodes.tsv
  # MS4A1 marks B cells, GNG11 platelets, and every cell expresses B2M, whose
  # reads give each label a total for CPM to divide by
  samtools view -b -o possorted_genome_bam.bam "$RNA_BAM" \
    11:60450000-60490000 7:93926610-93930610 15:44711000-44718000
  samtools index possorted_genome_bam.bam
  run_fence 'bamCoverage -p 8'
  [ "$(ls split/*.bw | wc -l)" = "$(cut -f2 barcodes.tsv | sort -u | wc -l)" ]
  highest split/B.bw 11 60455000 60471000 split/*.bw
  highest split/Platelet.bw 7 93926610 93930610 split/*.bw
}

check_fragments() {
  venv pyBigWig numpy
  slice_fragments
  awk -F'\t' '$2 == "B" { print $1 }' cells.tsv >B.barcodes.txt
  # a contig read under a barcode the fence keeps
  zcat fragments.tsv.gz | awk -F'\t' '/^KI270728/ { print $4 }' >>B.barcodes.txt
  run_fence 'bedtools genomecov'
  peaks chr11 60454800 60456600 B.bw | tee ms4a1
  peaks chr2 86785500 86787000 B.bw | tee cd8a
  awk 'NR == FNR { b = $1; next } { exit !(b > 5 * $1) }' ms4a1 cd8a
}

check_export_coverage() {
  venv snapatac2 pyBigWig numpy
  slice_fragments
  cat - "$(fence 'snap.ex.export_coverage')" >run.py <<'PY'
import csv

import snapatac2 as snap

label = {row["barcode"]: row["cell_type"] for row in csv.DictReader(open("cells.tsv"), delimiter="\t")}
adata = snap.pp.import_fragments(
    "fragments.tsv.gz", chrom_sizes=snap.genome.hg38, sorted_by_barcode=False, min_num_fragments=0
)
adata = adata[[name in label for name in adata.obs_names]].copy()
adata.obs["cell_type"] = [label[name] for name in adata.obs_names]
PY
  python run.py
  [ "$(ls bw/*.bw | wc -l)" = "$(tail -n +2 cells.tsv | cut -f2 | sort -u | wc -l)" ]
  highest bw/B.bw chr11 60454800 60456600 bw/*.bw
}

check_cluster_counts() {
  run_fence 'uniq -c'
}

check_alphagenome() {
  if [ -z "${ALPHAGENOME_API_KEY:-}" ]; then
    skip_fence 'gene_counts_condition.subsample' 'ALPHAGENOME_API_KEY is not set'
  else
    venv 'alphagenome==2.0.*' scanpy leidenalg igraph
    curl -fsS "${MULTIOME}_filtered_feature_bc_matrix.h5" -o matrix.h5
    cat - "$(fence 'gene_counts_condition.subsample')" >run.py <<'PY'
import os
import sys

import scanpy as sc

sys.path.insert(0, os.path.join(os.environ["REPO"], "scripts"))
from pbmc_marker_labels import cluster_and_label

API_KEY = os.environ["ALPHAGENOME_API_KEY"]
rna = cluster_and_label(sc.read_10x_h5("matrix.h5"))
PY
    cat >>run.py <<'PY'
assert len(outputs) == len(cells) == 8
assert all(o.sc_atac.values.max() > 0 for o in outputs)
PY
    python run.py
  fi
}

check_notebook() {
  venv scanpy
  cat "$(fence 'backup_url')" - >run.py <<'PY'
assert adata.obs["cell_type"].nunique() > 5
assert "X_umap" in adata.obsm and "MS4A1" in adata.var_names
PY
  python run.py
  skip_fence 'jbrowse_anywidget' \
    'the scrna/umap_notebook figure runs it in JupyterLab at each capture'
}
