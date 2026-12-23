# shellcheck shell=bash
# The commands of tutorials/alphagenome.md. Calling the model needs a key, so
# without one the scoring call runs on a stand-in for the client, which takes only
# the arguments the installed package's own does and answers with the demo's scores

DEMO=https://jbrowse.org/demos/alphagenome2_singlecell/ets2

check_scores() {
  venv 'alphagenome==2.0.*'
  curl -fsS "$DEMO/expression_effects.bed.gz" | zcat >effects.bed
  # the lines of it the page prints
  awk '/^```text$/ { on = 1; next } /^```$/ { on = 0 } on && /^chr21/' \
    "$REPO/website/docs/tutorials/alphagenome.md" | sed -E 's/B cell/B_cell/; s/ +/\t/g; s/B_cell/B cell/' >shown
  [ "$(wc -l <shown)" = 3 ]
  [ "$(grep -cxFf shown effects.bed)" = 3 ]
  cat - "$(fence 'variant_scorers.tidy_scores(')" >run.py <<'PY'
import csv
from unittest.mock import create_autospec

import anndata as ad
import numpy as np
import pandas as pd
from alphagenome.data import genome
from alphagenome.models.v2 import dna_client, variant_scorers

rows = [
    row
    for row in csv.DictReader(open("effects.bed"), delimiter="\t")
    if row["snp"] == "rs2836882" and row["name"] == "ETS2"
]


def score_variants(intervals, variants, conditions, variant_scorers, **_):
    # one table a variant and scorer, of ETS2 and a gene that codes for no protein
    genes = pd.DataFrame(
        {
            "gene_id": ["ENSG00000157557.13", "ENSG00000000000.1"],
            "gene_name": ["ETS2", "a lncRNA"],
            "gene_type": ["protein_coding", "lncRNA"],
            "strand": ["+", "+"],
        },
        index=["0", "1"],
    )
    return [
        [
            ad.AnnData(
                X=np.array([[score[condition]], [9.0]]),
                obs=genes.copy(),
                var=pd.DataFrame(
                    {"name": [condition], "strand": ["."], "imputation_mode": ["observed"], "biosample_name": [condition]},
                    index=["0"],
                ),
                uns={"interval": interval, "variant": variant, "variant_scorer": scorer},
            )
            for scorer in variant_scorers
        ]
        for interval, variant, condition in zip(intervals, variants, conditions, strict=True)
    ]


score = {row["cell_type"]: float(row["score"]) for row in rows}
model = create_autospec(dna_client.DnaClient, instance=True)
model.score_variants.side_effect = score_variants

variant = genome.Variant.from_str("chr21:39094644:G>A")
conds = list(score)
variants = [variant] * len(conds)
intervals = [variant.reference_interval.resize(dna_client.SEQUENCE_LENGTH_1MB)] * len(conds)
PY
  cat >>run.py <<'PY'
print(scores[["variant_id", "gene_name", "output_type", "biosample_name", "raw_score"]])
assert dict(zip(scores["biosample_name"], scores["raw_score"])) == score and len(scores) == 7
assert set(scores["gene_name"]) == {"ETS2"}
assert set(scores["output_type"]) == {"SC_GENE_EXPRESSION"}
PY
  python run.py
}

check_build() {
  if [ -z "${ALPHAGENOME_API_KEY:-}" ]; then
    skip_fence 'bash build_alphagenome2_singlecell.sh' 'ALPHAGENOME_API_KEY is not set'
  else
    run_fence 'bash build_alphagenome2_singlecell.sh' \
      "s|^curl -fO https://raw.*|cp $REPO/scripts/{build_alphagenome2_singlecell.sh,hosted_assembly.py,pbmc_marker_labels.py} .|; s/=your_key/=\$ALPHAGENOME_API_KEY/"
    # the demo's scores, as near as a newer release of the model gives them. Nearly
    # all are close to 0, so ETS2's two strong ones each have to be near
    effects() { zcat | awk -F'\t' -v OFS='\t' '!/^#/ { print $4 "/" $7 "/" $8, $5 }' | sort -t$'\t' -k1,1; }
    curl -fsS "$DEMO/expression_effects.bed.gz" | effects >published
    effects <alphagenome2_singlecell_build/ets2/expression_effects.bed.gz | join -t$'\t' -a 1 published - |
      awk -F'\t' '{ d = $2 - $3; if (NF == 3 && d < 0.05 && d > -0.05) { near++; if ($2 < -0.2) strong++ } }
        END { print near, "of", NR, "scores within 0.05, and", strong, "strong ones"
          exit !(NR == 392 && near > 0.95 * NR && strong == 2) }'
  fi
}
