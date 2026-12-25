#!/usr/bin/env bash
#
# Build the two-fly synteny demo that website/docs/tutorials/agent_synteny.md
# follows along in.
#
# Drosophila simulans and D. mauritiana are sister species with hosted GenArk
# configs, each carrying a 2bit sequence, a chromAlias file, NCBI RefSeq genes
# and a Trix index. Each has a liftOver to dm6 and neither has one to the
# other, which is the premise of the page: the alignment has to be made before
# anything can be compared.
#
# The script downloads both genomes, aligns simulans against mauritiana with
# minimap2, indexes the PAF as PIF, and merges the two hosted configs into one
# that carries both assemblies, their gene tracks and the new synteny track.
# The accessions and the minimap2 preset are fixed; the hub configs come live
# from jbrowse.org and the JBrowse CLI is `@next`, so a rerun can differ.
#
# The alignment is the long step: about 7 minutes with THREADS=16, 14 GB peak RSS.
#
# Requires: minimap2, bgzip and tabix (make-pif calls them), jq, curl, and node
#           (JBrowse CLI, fetched via npx unless `jbrowse` is on PATH).
# Usage:    bash scripts/build_fly_agent_synteny.sh [outdir]
#
set -euo pipefail

OUTDIR="${1:-fly_agent_synteny_build}"

for tool in minimap2 bgzip tabix jq curl node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

mkdir -p "$OUTDIR"
cd "$OUTDIR"

SIM_ACC=GCF_016746395.2
MAU_ACC=GCF_004382145.1
SIM_HUB=https://jbrowse.org/hubs/genark/GCF/016/746/395/$SIM_ACC/config.json
MAU_HUB=https://jbrowse.org/hubs/genark/GCF/004/382/145/$MAU_ACC/config.json

if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

# ── The two genomes, from the same GenArk release the hosted configs describe ─
if [ ! -f sim.fa.gz ]; then
  curl -fsSL -o sim.fa.gz.part \
    "https://genome-browser.s3.amazonaws.com/hubs/GCF/016/746/395/$SIM_ACC/$SIM_ACC.fa.gz"
  mv sim.fa.gz.part sim.fa.gz
fi
if [ ! -f mau.fa.gz ]; then
  curl -fsSL -o mau.fa.gz.part \
    "https://genome-browser.s3.amazonaws.com/hubs/GCF/004/382/145/$MAU_ACC/$MAU_ACC.fa.gz"
  mv mau.fa.gz.part mau.fa.gz
fi

# ── Align, query first ───────────────────────────────────────────────────────
# The largest chromosome measures 2.4% divergence (de:f), past asm10's 1%.
# --eqx splits CIGAR matches (=) from mismatches (X).
if [ ! -f sim_vs_mau.paf ]; then
  minimap2 -t "${THREADS:-8}" -cx asm20 --eqx mau.fa.gz sim.fa.gz > sim_vs_mau.paf.part
  mv sim_vs_mau.paf.part sim_vs_mau.paf
fi

# make-pif writes <stem>.pif.gz and its .tbi next to the input
[ -f sim_vs_mau.pif.gz ] || jb make-pif sim_vs_mau.paf

# ── Which sequences are the chromosomes ──────────────────────────────────────
# NCBI's assembly report gives each sequence's role, so a whole genome opens on
# the chromosomes, with the other scaffolds a menu row away. It leaves the UCSC
# name `na` for both flies, and JBrowse would then call chr2R 2R, so that column
# is filled from the chromAlias file the hubs use.
sequence_report() {
  local base="https://genome-browser.s3.amazonaws.com/hubs/GCF/$1/$2/$2"
  curl -fsSL "$base.chromAlias.txt" > "$2.chromAlias.txt"
  curl -fsSL "${base}_assembly_report.txt" | tr -d '\r' > "$2.assembly_report.txt"
  awk -F'\t' -v OFS='\t' '
    NR == FNR {
      if (FNR == 1) { for (i = 1; i <= NF; i++) if ($i == "ucsc") c = i }
      else ucsc[$1] = $c
      next
    }
    !/^#/ && $10 == "na" && ($7 in ucsc) { $10 = ucsc[$7] }
    { print }
  ' "$2.chromAlias.txt" "$2.assembly_report.txt" > "$2.sequence_report.txt"
}
sequence_report 016/746/395 "$SIM_ACC"
sequence_report 004/382/145 "$MAU_ACC"

# ── One config out of the two hosted ones plus the new track ─────────────────
# The hosted configs already resolved the sequence and the Trix index, so merging
# them is shorter than declaring either assembly by hand. The sequence reports
# replace their chromAlias files, and 2L, 3R and X still answer for the NC_ names
# the FASTA uses. Only the
# RefSeq gene track is kept from each; the rest of the ~19 hosted tracks are
# noise on this page. The hubs name some files relative to themselves (the
# chromSizes and Trix files), so those get the hub's url in front.
#
# assemblyNames on the adapter is query first, target second, matching the
# minimap2 argument order above. Reversed, every chromosome name fails to
# resolve and the synteny band draws empty.
curl -fsSL "$SIM_HUB" > sim_hub.json
curl -fsSL "$MAU_HUB" > mau_hub.json
jq -n \
  --slurpfile s sim_hub.json \
  --slurpfile m mau_hub.json \
  --arg dir "$PWD" \
  --arg pif "$PWD/sim_vs_mau.pif.gz" \
  --arg sim "$SIM_ACC" \
  --arg mau "$MAU_ACC" \
  --arg simBase "${SIM_HUB%config.json}" \
  --arg mauBase "${MAU_HUB%config.json}" '
  def absolutize($base):
    if type == "object" then
      with_entries(
        if .key == "metadata" then .
        elif (.key == "uri" or .key == "chromSizes")
          and (.value | type == "string" and (contains("://") | not))
        then .value = $base + .value
        else .value |= absolutize($base) end)
    elif type == "array" then map(absolutize($base))
    else . end;
  ($s[0] | absolutize($simBase)) as $s |
  ($m[0] | absolutize($mauBase)) as $m |
  {
    assemblies: ($s.assemblies + $m.assemblies | map(.refNameAliases = {
      adapter: {
        type: "NcbiSequenceReportAliasAdapter",
        location: { localPath: "\($dir)/\(.name).sequence_report.txt" }
      }
    })),
    plugins: $s.plugins,
    aggregateTextSearchAdapters:
      ($s.aggregateTextSearchAdapters + $m.aggregateTextSearchAdapters),
    tracks: ([$s.tracks[], $m.tracks[]]
      | map(select(.trackId | endswith("ncbiRefSeq")))) + [{
      type: "SyntenyTrack",
      trackId: "sim_vs_mau",
      name: "D. simulans vs D. mauritiana (minimap2 asm20)",
      assemblyNames: [$sim, $mau],
      adapter: {
        type: "PIFAdapter",
        pifGzLocation: { localPath: $pif },
        index: { location: { localPath: ($pif + ".tbi") } },
        assemblyNames: [$sim, $mau]
      }
    }]
  }' > config.json

echo
echo "Wrote $PWD/config.json"
echo "Open it in JBrowse Desktop, or point an agent at it with the MCP open tool."
