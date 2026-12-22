"""Cluster a 10x PBMC RNA count matrix with scanpy and label each cluster by
the canonical marker panel it scores highest on. Shared by
build_scrna_pseudobulk.sh and build_alphagenome2_singlecell.sh, so both pages
name their cell types the same way.

The whole score matrix is printed, so each label can be checked rather than
taken on trust.
"""
import numpy as np
import scanpy as sc

PANELS = {
    # not IL7R, TCF7 or CCR7, which naive CD8 T cells express as strongly
    "CD4 T": ["CD3D", "CD3E", "CD4", "CD40LG"],
    "CD8 T": ["CD8A", "CD8B", "CD3D", "CD3E", "GZMK", "CCL5", "KLRG1"],
    "NK": ["GNLY", "NKG7", "KLRD1", "KLRF1", "NCAM1", "TYROBP", "PRF1"],
    "B": ["MS4A1", "CD79A", "CD79B", "TCL1A", "BANK1", "IGHM", "CD19"],
    "CD14 Mono": ["LYZ", "CD14", "S100A8", "S100A9", "VCAN", "FCN1", "MNDA"],
    "CD16 Mono": ["FCGR3A", "MS4A7", "CDKN1C", "LST1", "AIF1", "CSF1R", "C1QA"],
    "cDC": ["FCER1A", "CLEC10A", "CD1C", "CST3", "HLA-DQA1"],
    "pDC": ["LILRA4", "IL3RA", "CLEC4C", "SERPINF1", "ITM2C"],
    "Platelet": ["PPBP", "PF4", "GP9", "TUBB1", "ITGA2B", "TREML1"],
}

# Lineage order, sidebar group and color of each label, for the tracks that
# draw one row per label
LINEAGE = [
    ("CD4 T", "T cell", "#1f77b4"),
    ("CD8 T", "T cell", "#279e68"),
    ("NK", "NK", "#d62728"),
    ("B", "B cell", "#ff7f0e"),
    ("CD14 Mono", "Monocyte", "#8c564b"),
    ("CD16 Mono", "Monocyte", "#e377c2"),
    ("cDC", "Dendritic", "#9467bd"),
    ("pDC", "Dendritic", "#17becf"),
    ("Platelet", "Platelet", "#7f7f7f"),
]

# A cluster whose best panel score is below this has no lineage identity: the
# low-count, high-MALAT1 cluster every PBMC run produces. Labeled rather than
# folded into whichever panel happened to win.
MIN_PANEL_SCORE = 0.25


def cluster_and_label(adata, seed=0, resolution=1.0):
    """QC, normalize, cluster and label in place of the raw counts.

    Returns the cells kept by QC, with log-normalized `X`, the raw counts in
    `layers["counts"]`, and `obs["leiden"]` and `obs["cell_type"]`.
    """
    adata.var_names_make_unique()
    adata.var["mt"] = adata.var_names.str.startswith("MT-")
    sc.pp.calculate_qc_metrics(adata, qc_vars=["mt"], inplace=True, log1p=False)
    keep = (
        (adata.obs["n_genes_by_counts"] >= 200)
        & (adata.obs["n_genes_by_counts"] <= 5000)
        & (adata.obs["pct_counts_mt"] < 15)
    )
    print(f"QC keeps {int(keep.sum())}/{adata.n_obs} cells")
    adata = adata[keep].copy()
    sc.pp.filter_genes(adata, min_cells=3)

    adata.layers["counts"] = adata.X.copy()
    sc.pp.normalize_total(adata, target_sum=1e4)
    sc.pp.log1p(adata)
    sc.pp.highly_variable_genes(adata, n_top_genes=2000)
    sc.pp.pca(adata, n_comps=50, mask_var="highly_variable", random_state=seed)
    sc.pp.neighbors(adata, n_neighbors=15, n_pcs=30, random_state=seed)
    sc.tl.leiden(
        adata,
        resolution=resolution,
        key_added="leiden",
        flavor="igraph",
        n_iterations=2,
        directed=False,
        random_state=seed,
    )
    clusters = list(adata.obs["leiden"].cat.categories)
    print(f"{len(clusters)} leiden clusters at resolution {resolution}")

    panel_genes = sorted({g for p in PANELS.values() for g in p})
    present = [g for g in panel_genes if g in adata.var_names]
    sub = adata[:, present].X
    dense = np.asarray(sub.todense() if hasattr(sub, "todense") else sub, dtype=np.float32)
    z = (dense - dense.mean(0)) / np.maximum(dense.std(0), 1e-6)
    col = {g: i for i, g in enumerate(present)}

    labels_order = list(PANELS)
    leiden = adata.obs["leiden"].to_numpy()
    scores = np.zeros((len(clusters), len(labels_order)), dtype=np.float32)
    for ci, cluster in enumerate(clusters):
        mask = leiden == cluster
        for li, label in enumerate(labels_order):
            idx = [col[g] for g in PANELS[label] if g in col]
            scores[ci, li] = z[mask][:, idx].mean()

    assigned = {}
    for ci, cluster in enumerate(clusters):
        best = int(scores[ci].argmax())
        assigned[cluster] = (
            labels_order[best] if scores[ci, best] >= MIN_PANEL_SCORE else "Unassigned"
        )

    print(f'{"leiden":>6} {"n":>5} ' + " ".join(f"{l:>11}" for l in labels_order) + "    label")
    for ci, cluster in enumerate(clusters):
        n = int((leiden == cluster).sum())
        row = " ".join(f"{v:11.2f}" for v in scores[ci])
        print(f"{cluster:>6} {n:>5} {row}    {assigned[cluster]}")

    adata.obs["cell_type"] = [assigned[c] for c in leiden]
    print(adata.obs["cell_type"].value_counts())
    return adata
