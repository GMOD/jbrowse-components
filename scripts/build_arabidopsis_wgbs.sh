#!/usr/bin/env bash
#
# Reproducibly build the Arabidopsis WGBS bisulfite view shown in
# website/docs/tutorials/bisulfite.md, then wire up a runnable JBrowse.
#
# It downloads the TAIR10 reference (NCBI datasets) and one wild-type Col-0
# WGBS run (DRR029742, from ENA), trims adapters, bisulfite-aligns with bwameth,
# downloads JBrowse, and writes a config.json whose assembly, gene track and
# RepeatMasker track are TAIR10's genome hub on genomes.jbrowse.org, taken
# verbatim, beside the per-read WGBS pileup pre-colored Bisulfite / CpG, opening
# on the AT1G12930 window from the tutorial.
#
# Everything is pinned (fixed RefSeq accession, fixed SRA run), so re-running
# reproduces the same view. The alignment step downloads a full WGBS run and can
# take hours; it's the same pipeline the tutorial documents step by step.
#
# Requires: the NCBI `datasets` CLI, unzip, wget, curl, Trim Galore, bwameth,
#           samtools, python3, and node (JBrowse CLI, fetched via npx unless
#           `jbrowse` is on PATH).
# Usage:    bash scripts/build_arabidopsis_wgbs.sh [outdir]
#
set -euo pipefail

OUTDIR="${1:-arabidopsis_wgbs_build}"
THREADS="${THREADS:-8}"

for tool in datasets unzip wget trim_galore bwameth.py samtools curl python3 node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUTDIR"
cd "$OUTDIR"

FQ=https://ftp.sra.ebi.ac.uk/vol1/fastq/DRR029/DRR029742/DRR029742
PLASTID=NC_000932.1  # TAIR10 chloroplast, the unmethylated conversion control

# ── Reference to align against (TAIR10, via the NCBI datasets CLI) ───────────
if [ ! -f tair10.fa ]; then
  datasets download genome accession GCF_000001735.4 --include genome --filename tair10.zip
  unzip -o tair10.zip -d tair10_ncbi >/dev/null
  cp tair10_ncbi/ncbi_dataset/data/*/*.fna tair10.fa
fi

# ── Reads, trim, bisulfite-align (bwameth keeps original seqs, C->T preserved) ─
# a .part name keeps an interrupted download from passing for a finished one
for r in 1 2; do
  f=DRR029742_$r.fastq.gz
  if [ ! -f "$f" ]; then
    wget -nv --continue -O "$f.part" "${FQ}_$r.fastq.gz" || {
      echo "error: could not download ${FQ}_$r.fastq.gz; run this script again to resume" >&2
      exit 1
    }
    mv "$f.part" "$f"
  fi
done
[ -f DRR029742_1_val_1.fq.gz ] || trim_galore --paired DRR029742_1.fastq.gz DRR029742_2.fastq.gz
if [ ! -f arabidopsis_wgbs.bam ]; then
  bwameth.py index tair10.fa
  bwameth.py --reference tair10.fa -t "$THREADS" DRR029742_1_val_1.fq.gz DRR029742_2_val_2.fq.gz \
    | samtools sort -@"$THREADS" -o arabidopsis_wgbs.bam -
  samtools index arabidopsis_wgbs.bam
fi

# ── Bisulfite conversion rate, from the chloroplast ───────────────────────────
# The plastid genome is unmethylated, so any cytosine still read as C there is a
# cytosine the conversion missed. That non-conversion rate is the floor under
# every methylation number from this library, and it lands almost entirely in
# CHH: true CHH methylation is a few percent, so a conversion failure and a real
# CHH call are the same observation. Reported before any methylation figure is
# read, and cheap because the plastid is 154 kb.
if command -v MethylDackel >/dev/null 2>&1; then
  if [ ! -f conversion_CHH.bedGraph ]; then
    MethylDackel extract --CHH -r "$PLASTID" -o conversion tair10.fa arabidopsis_wgbs.bam
  fi
  # MethylDackel bedGraph: chrom start end pct nMethylated nUnmethylated
  awk 'NR > 1 { m += $5; u += $6 }
       END { if (m + u == 0) { print "conversion rate: no plastid coverage"; exit }
             printf "bisulfite conversion rate: %.2f%% (non-conversion %.2f%%, %d plastid CHH calls)\n",
                    100 * u / (m + u), 100 * m / (m + u), m + u }' conversion_CHH.bedGraph
  # Per-context methylation over the two regions the tutorial contrasts, so the
  # gene-body-vs-silencing reading is a number from this run rather than a claim.
  if [ ! -f locus_CpG.bedGraph ]; then
    MethylDackel extract --CHG --CHH -r NC_003070.9:4398000-4410500 \
      -o locus tair10.fa arabidopsis_wgbs.bam
  fi
  for ctx in CpG CHG CHH; do
    awk -v ctx="$ctx" '
      NR > 1 {
        if ($2 >= 4398322 && $3 <= 4405669) { gm += $5; gu += $6 }
        else if ($2 >= 4406000 && $3 <= 4410000) { sm += $5; su += $6 }
      }
      END {
        printf "%-4s gene body AT1G12930 %6s   silenced element %6s\n", ctx,
               (gm + gu ? sprintf("%.1f%%", 100 * gm / (gm + gu)) : "n/a"),
               (sm + su ? sprintf("%.1f%%", 100 * sm / (sm + su)) : "n/a")
      }' "locus_$ctx.bedGraph"
  done
else
  echo "MethylDackel not on PATH: skipping the conversion-rate and locus checks" >&2
fi

# ── Set up JBrowse (uses an installed `jbrowse`, else the CLI via npx) ────────
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi
[ -f jbrowse2/index.html ] || jb create jbrowse2 --branch main

HUB=https://jbrowse.org/hubs/genark/GCF/000/001/735/GCF_000001735.4
if [ ! -s hub_config.json ]; then
  curl -fsS -o hub_config.json.part "$HUB/config.json"
  mv hub_config.json.part hub_config.json
fi

# The hub's assembly entry, NCBI RefSeq gene track and RepeatMasker track,
# verbatim, with `tair10` as an alias so a session can still name the assembly
# that way.
python3 - jbrowse2/config.json hub_config.json "$HUB" <<'PY'
import json, os, sys
path, hub_path, base = sys.argv[1:]
HUB = 'GCF_000001735.4'
uri_keys = {'uri', 'chromSizes'}

def absolutize(node):
    if isinstance(node, dict):
        return {
            k: f'{base}/{v}' if k in uri_keys and isinstance(v, str) and '://' not in v
            else v if k == 'metadata' else absolutize(v)
            for k, v in node.items()
        }
    return [absolutize(x) for x in node] if isinstance(node, list) else node

hub = json.load(open(hub_path))
assembly = next(a for a in hub['assemblies'] if a['name'] == HUB)
by_id = {t['trackId']: t for t in hub['tracks']}
gene = next(by_id[f'{HUB}-{k}'] for k in ['ncbiRefSeq', 'ncbiRefSeqCurated'] if f'{HUB}-{k}' in by_id)
cfg = json.load(open(path)) if os.path.exists(path) else {}
cfg['assemblies'] = [{**absolutize(assembly), 'aliases': ['tair10']}]
hub_tracks = [absolutize(gene), absolutize(by_id[f'{HUB}-repeatMasker'])]
hub_ids = {t['trackId'] for t in hub_tracks}
cfg['tracks'] = hub_tracks + [t for t in cfg.get('tracks', []) if t['trackId'] not in hub_ids]
json.dump(cfg, open(path, 'w'), indent=2)
PY
jb add-track arabidopsis_wgbs.bam --name "Arabidopsis WGBS (bwameth)" \
  --trackId arabidopsis_wgbs --assemblyNames GCF_000001735.4 \
  --load copy --force --out jbrowse2

# ── Pre-color the pileup Bisulfite/CpG and set a default session ──────────────
# (the CLI can't set a display's color field or a default session, so patch the JSON)
python3 - jbrowse2/config.json <<'PY'
import json, sys
path = sys.argv[1]
cfg = json.load(open(path))
for t in cfg["tracks"]:
    if t["trackId"] == "arabidopsis_wgbs":
        t["displays"] = [{
            "type": "LinearAlignmentsDisplay",
            "displayId": "arabidopsis_wgbs-LinearAlignmentsDisplay",
            "pileup": {"bases": {
                "show": True,
                "encoding": {"color": "bisulfite"},
                "filter": [{"field": "context", "oneOf": ["CG"]}],
            }},
        }]
cfg["defaultSession"] = {
    "name": "Arabidopsis WGBS (bisulfite / EM-seq)",
    "views": [{
        "id": "wgbs_lgv",
        "type": "LinearGenomeView",
        "assembly": "GCF_000001735.4",
        "loc": "chr1:4,398,000-4,412,000",
        "tracks": [
            "GCF_000001735.4-ncbiRefSeq",
            "GCF_000001735.4-repeatMasker",
            "arabidopsis_wgbs",
        ],
    }],
}
json.dump(cfg, open(path, "w"), indent=2)
PY

echo
echo "Built $OUTDIR/jbrowse2/config.json. It opens on chr1:4,398,000-4,412,000:"
echo "the gene body AT1G12930 (CpG-only) beside a silenced LTR element (all three"
echo "contexts). The pileup is pre-colored Bisulfite / CpG; re-color it CpG / CHG /"
echo "CHH via Color by -> Bisulfite to see each context. Serve it, e.g.:"
echo "  npx --yes serve $(pwd)/jbrowse2"
echo "or open $(pwd)/jbrowse2/config.json in JBrowse Desktop via File -> Session ->"
echo "Open config.json or .jbrowse file... (the same session, no re-adding tracks)."
