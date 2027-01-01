#!/usr/bin/env bash
#
# The demo behind website/docs/tutorials/pangenome_cactus.md: a Minigraph-Cactus
# pangenome of five E. coli chromosomes, and a runnable JBrowse with its tracks:
#   - the strains stacked as rows, joined by the synteny blocks halSynteny reads
#     from the HAL
#   - the variants of the graph against K12 (`--vcf --vcfwave`)
#   - the graph itself, indexed by locus with gfa-to-tabix and drawn by the graph
#     genome view plugin, which the config declares by url
#   - the short reads of a strain outside the graph, mapped through it with
#     `vg giraffe` and surjected onto K12
#   - depth over K12 (`odgi depth`), which pangenome_ecoli.md sets beside the
#     pggb graph's
#
# The five chromosomes are the pggb tutorial's (build_ecoli_pangenome_graph.sh),
# so the two graphs can be compared. The accessions, the cactus image and the
# parameters are pinned; Toil and vg run multithreaded, so a rerun can renumber
# graph nodes. With 12 cores the graph takes about five minutes.
#
# Requires: docker or singularity (the cactus image, which also carries odgi,
#           halSynteny and vg), the NCBI `datasets` CLI, samtools,
#           bedGraphToBigWig (UCSC kentUtils; optional, for the depth), python3, bgzip/tabix (htslib),
#           gfa-to-tabix, fasterq-dump (sra-tools), unzip, awk, sort,
#           gzip, and node
#           (JBrowse CLI, via npx unless `jbrowse` is on PATH).
# Usage:    bash scripts/build_ecoli_pangenome_cactus.sh [outdir]
#           CONTAINER=singularity bash scripts/build_ecoli_pangenome_cactus.sh
#
set -euo pipefail

for tool in datasets unzip awk sort gzip samtools fasterq-dump python3 bgzip tabix gfa-to-tabix node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

OUTDIR="${1:-ecoli_cactus_build}"
mkdir -p "$OUTDIR"
cd "$OUTDIR"

# Route temp files (sort, bedGraphToBigWig, bgzip, make-pif) onto the same real
# disk as the build. The default TMPDIR is often a small tmpfs `/tmp`, and the
# bigWig conversion can overflow it and fail mid-run. Override by exporting
# TMPDIR yourself before running.
export TMPDIR="${TMPDIR:-$PWD/tmp}"
# the containers below always write to /data/tmp, which is $PWD/tmp
mkdir -p "$TMPDIR" tmp

STRAINS="K12 Sakai CFT073 NCTC86 IAI39"
REF=K12          # the strain the VCF and depth are projected onto
REFPATH="K12#0#chr"

# Pin the cactus image by tag (not :latest) so re-running reproduces the same
# graph. Bump deliberately, not silently. odgi, halSynteny
# and vg all ship inside this image, so the steps below reuse it.
CACTUS_IMAGE=quay.io/comparative-genomics-toolkit/cactus:v4.0.0

# docker if this user can reach its daemon, else singularity/apptainer, which is
# what a cluster, or a machine where you have no sudo, usually has instead.
# Only this wrapper differs between the two: every `in_cactus`
# call below is unchanged, because `--bind`/`--pwd` are `-v`/`-w` and singularity
# already runs as the invoking user, so it needs no `-u`. Set CONTAINER to pick
# one explicitly.
CONTAINER="${CONTAINER:-}"
if [ -z "$CONTAINER" ]; then
  for c in docker apptainer singularity; do
    command -v "$c" >/dev/null 2>&1 || continue
    [ "$c" = docker ] && ! docker info >/dev/null 2>&1 && continue
    CONTAINER="$c"
    break
  done
fi
case "$CONTAINER" in
  docker)
    in_cactus() { docker run --rm -u "$(id -u):$(id -g)" -w /data -v "$PWD":/data --env TMPDIR=/data/tmp "$CACTUS_IMAGE" "$@"; } ;;
  singularity | apptainer)
    # TMPDIR goes in as SINGULARITYENV_/APPTAINERENV_, which --cleanenv passes
    # and every release reads; `exec --env` arrived only in singularity 3.6
    in_cactus() { SINGULARITYENV_TMPDIR=/data/tmp APPTAINERENV_TMPDIR=/data/tmp "$CONTAINER" exec --cleanenv --bind "$PWD":/data --pwd /data "docker://$CACTUS_IMAGE" "$@"; } ;;
  *)
    echo "need docker, singularity or apptainer on PATH to run $CACTUS_IMAGE" >&2
    exit 1 ;;
esac

# ── Fetch each genome + annotation; keep only the chromosome, renamed `chr` ────
# NCTC86 is GCF_002007705.1 (NZ_CP019778.1, 5,111,920 bp), the assembly the
# hosted demo was built from; GCF_003697165.2 is a different deposit of the same
# isolate (ATCC 11775, 4,903,501 bp) and would not line up with it.
#
# The cache is keyed on the ACCESSION and the unzip target is wiped first, so an
# edit to the table below takes effect on a machine that already ran this.
# Keyed on the strain name it would not: the old zip wins, and the old
# accession's directory survives under ncbi_dataset/data/ for the *.fna glob to
# find.
while read -r strain acc; do
  zip="$strain.$acc.zip"
  [ -f "$zip" ] || datasets download genome accession "$acc" \
    --include genome,gff3 --filename "$zip"
  rm -rf "$strain"
  unzip -o "$zip" -d "$strain" >/dev/null
  awk '/^>/{n++; if (n == 1) print ">chr"; next} n == 1' \
    "$strain"/ncbi_dataset/data/*/*.fna > "$strain.fa"
done <<'STRAINS_TBL'
K12     GCF_000005845.2
Sakai   GCF_000008865.2
CFT073  GCF_000007445.1
NCTC86  GCF_002007705.1
IAI39   GCF_000026345.1
STRAINS_TBL

# ── Build the graph with cactus-pangenome (Minigraph-Cactus) ──────────────────
# The seqFile maps each sample name to its FASTA (container paths under /data).
# Cactus applies PanSN `sample#haplotype#contig` naming itself, so the input
# contigs stay `chr`. Toil needs a fresh job store, so clear it on a re-run.
for strain in $STRAINS; do printf '%s\t/data/%s.fa\n' "$strain" "$strain"; done > seqfile.txt
if [ ! -f mc/ecoli.full.og ]; then
  rm -rf js
  in_cactus cactus-pangenome /data/js /data/seqfile.txt \
    --outDir /data/mc --outName ecoli --reference "$REF" \
    --vcf --vcfwave --gfa --odgi --giraffe \
    --consCores 8 --workDir /data/tmp
fi

REFLEN=$(awk '!/^>/{c += length($0)} END{print c}' "$REF.fa")
printf 'chr\t%s\n' "$REFLEN" > chrom.sizes

# ── The strains as rows: synteny blocks from the HAL ──────────────────────────
# odgi untangle projects the graph to synteny too, but on this near-colinear
# graph it merges each pair to a few whole-chromosome blocks. halSynteny reads
# the HAL's alignment. Its PSL names every sequence `chr`, so put the PanSN
# `sample#0#chr` names in, which the PIFAdapter maps to assemblies.
# --maxAnchorDistance: a gap longer than this in either strain ends a block, so
# a missing gene is a gap between ribbons (the default, 5000, bridges the 3.7 kb
# cyn operon CFT073 lacks). --minBlockSize drops blocks shorter than 1 kb.
# halSynteny keeps the query on '+' and flips only the target strand, so the PAF
# strand is the 2nd char of PSL col 9 (`++` -> '+', `+-` -> '-').
: > ecoli_cactus_ava.paf
gen_pair() { # query target
  local q="$1" t="$2"
  in_cactus halSynteny --minBlockSize 1000 --maxAnchorDistance 2000 \
    --queryGenome "$q" --targetGenome "$t" \
    /data/mc/ecoli.full.hal "/data/hs_${t}_${q}.psl"
  awk -v OFS='\t' -v qn="${q}#0#chr" -v tn="${t}#0#chr" \
    '{ strand = (substr($9, 2, 1) == "-") ? "-" : "+";
       print qn, $11, $12, $13, strand, tn, $15, $16, $17, $1, ($13 - $12), 255 }' \
    "hs_${t}_${q}.psl" >> ecoli_cactus_ava.paf
}
# Every unordered pair once, target = the strain earlier in $STRAINS. Derived
# rather than listed: the pair count is quadratic (4 strains 6 pairs, 5 strains
# 10), so a hand-written list silently omits every pair involving a strain added
# to $STRAINS later.
i=0
for t in $STRAINS; do
  i=$((i + 1)); j=0
  for q in $STRAINS; do
    j=$((j + 1))
    if [ "$j" -gt "$i" ]; then
      gen_pair "$q" "$t"
    fi
  done
done

# ── Variants ─────────────────────────────────────────────────────────────────
# Cactus deconstructs the graph against K12 into mc/ecoli.vcf.gz, a record per
# bubble with every strain's sequence through it. --vcfwave realigns each record
# and splits it into the separate differences, in mc/ecoli.wave.vcf.gz. CHROM is
# already the assembly's refName (`chr`), so both load as they are. --vcfwave
# joins differences that start at one base into one record again, so a strain's
# deletion and another's insertion share a record as long as the deletion. Give
# each its own: -m -any splits them, and -f trims each to the bases it changes.
if [ ! -s mc/ecoli.split.vcf.gz ]; then
  in_cactus bcftools norm -f /data/K12.fa -m -any -Oz \
    -o /data/mc/ecoli.split.vcf.gz /data/mc/ecoli.wave.vcf.gz
  tabix -f -p vcf mc/ecoli.split.vcf.gz
fi

# ── Depth over K12 as a bigWig ───────────────────────────────────────────────
# Skipped without bedGraphToBigWig: only the pggb tutorial draws this track.
# odgi depth counts the path steps over the nodes under each K12 position: near
# the strain count where every strain aligns, 1 where only K12 does.
if command -v bedGraphToBigWig >/dev/null 2>&1; then
  awk -v p="$REFPATH" -v len="$REFLEN" -v w=500 \
    'BEGIN { for (s = 0; s < len; s += w) { e = s + w; if (e > len) e = len; print p "\t" s "\t" e } }' \
    > depth_windows.bed
  in_cactus odgi depth -i /data/mc/ecoli.full.og -b /data/depth_windows.bed \
    | awk -v p="$REFPATH" -v OFS='\t' '$1 == p && $4 + 0 == $4 { print "chr", $2, $3, $4 }' \
    | sort -k1,1 -k2,2n > ecoli_cactus_depth.bedgraph
  bedGraphToBigWig ecoli_cactus_depth.bedgraph chrom.sizes ecoli_cactus_depth.bw
fi

# ── The graph itself, browsable by locus ─────────────────────────────────────
# `build` (gfa-to-tabix 6.9.0 or later) writes the walk file, every strain's path
# filed by its place on $REF, and the coarse tier, which the track draws zoomed
# out. --tier 1000 has the tier take over at 100 bp per pixel, not at the default
# 10000's 1,000: these strains differ so much that a megabase of their walks takes
# about ten seconds to draw. Host-side, no container.
GRAPH_GFA=mc/ecoli.gfa.gz
gfa-to-tabix build "$GRAPH_GFA" -o ecoli_cactus --reference "$REF" --tier 1000
gfa-to-tabix events "ecoli_cactus.$REF.walks.gz"

# ── Map a new isolate's short reads through the graph ────────────
# --giraffe made vg giraffe's indexes (mc/ecoli.d2.gbz + .dist/.min/.zipcodes).
# Map E. coli KTa004 (DRR063408, Illumina MiSeq), a strain outside the graph,
# then surject the graph alignment onto K12 as a BAM. The first 150,000 pairs
# (about 9x) keep it small; unmapped reads are dropped.
READS_ACC=DRR063408
mkdir -p reads
if [ ! -s "reads/${READS_ACC}_2.fastq" ] && [ ! -s reads/sub_2.fastq.gz ]; then
  # both mates from SRA: ENA has served this run's reverse mate as an empty
  # directory
  fasterq-dump --split-files -O reads "$READS_ACC"
fi
for r in 1 2; do
  [ -s "reads/sub_$r.fastq.gz" ] && continue
  # four lines per read
  awk 'NR<=600000' "reads/${READS_ACC}_$r.fastq" | gzip > "reads/sub_$r.fastq.gz.part"
  mv "reads/sub_$r.fastq.gz.part" "reads/sub_$r.fastq.gz"
done

# vg refuses to map when an index is older than something it depends on, and
# giraffe itself rewrites ecoli.d2.dist as it runs. So the FIRST run leaves .dist
# newer than the .min/.zipcodes built from it, and a re-run of this script then
# dies with "is newer than ... which depends on it". The indexes are fine; only
# the mtimes are misleading, so restamp the derived ones before mapping.
touch mc/ecoli.d2.shortread.withzip.min mc/ecoli.d2.shortread.zipcodes
in_cactus vg giraffe -p \
  -Z /data/mc/ecoli.d2.gbz -d /data/mc/ecoli.d2.dist \
  -m /data/mc/ecoli.d2.shortread.withzip.min -z /data/mc/ecoli.d2.shortread.zipcodes \
  -f /data/reads/sub_1.fastq.gz -f /data/reads/sub_2.fastq.gz > mapped.gam
# -i: giraffe writes the mates of a pair one after the other
in_cactus vg surject -x /data/mc/ecoli.d2.gbz -b -i --read-length short \
  -p "$REFPATH" \
  -N KTa004 -R KTa004 /data/mapped.gam > mapped.raw.bam
in_cactus samtools view -H /data/mapped.raw.bam | sed "s|SN:${REFPATH}|SN:chr|" > reads_hdr.sam
in_cactus samtools reheader /data/reads_hdr.sam /data/mapped.raw.bam > reads_reheader.bam
in_cactus samtools view -b -F 4 /data/reads_reheader.bam > reads_mapped.bam
in_cactus samtools sort -o /data/ecoli_cactus_reads.bam /data/reads_mapped.bam
in_cactus samtools index /data/ecoli_cactus_reads.bam

# ── Set up JBrowse (installed `jbrowse`, else the CLI via npx) ─────────────────
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi
APP=jbrowse2
[ -f "$APP/index.html" ] || jb create "$APP" --branch main

# one assembly + gene track per strain (gene seqid renamed to `chr` like the FASTA)
for strain in $STRAINS; do
  bgzip -kf "$strain.fa"
  samtools faidx "$strain.fa.gz"
  jb add-assembly "$strain.fa.gz" --name "$strain" --load copy --force --out "$APP"
  acc=$(awk '/^>/{print substr($1, 2); exit}' "$strain"/ncbi_dataset/data/*/*.fna)
  awk -F'\t' -v acc="$acc" -v OFS='\t' '$1 == acc {$1 = "chr"; print}' \
    "$strain"/ncbi_dataset/data/*/genomic.gff > "$strain.gff"
  jb sort-gff "$strain.gff" | bgzip > "$strain.gff.gz"; tabix -f -C -p gff "$strain.gff.gz"
  jb add-track "$strain.gff.gz" --trackId "${strain}_genes" -a "$strain" \
    --name "$strain genes" --indexFile "$strain.gff.gz.csi" --load copy --force --out "$APP"
done

# the strains as rows, joined by the synteny blocks. make-pif tabix-indexes the
# PAF so a range query fetches the region in view; --no-coarse because the
# blocks have no CIGAR to coarsen.
jb make-pif ecoli_cactus_ava.paf --csi --no-coarse
cp ecoli_cactus_ava.pif.gz ecoli_cactus_ava.pif.gz.csi "$APP/"
cat > ava_track.json <<'JSON'
{
  "type": "SyntenyTrack",
  "trackId": "ecoli_cactus_rows",
  "name": "MC graph: strains as rows (halSynteny)",
  "assemblyNames": ["K12", "CFT073", "Sakai", "NCTC86", "IAI39"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "ecoli_cactus_ava.pif.gz",
    "csi": true,
    "assemblyNames": ["K12", "CFT073", "Sakai", "NCTC86", "IAI39"]
  },
  "displays": [
    {
      "type": "MultiWaySyntenyDisplay",
      "displayId": "ecoli_cactus_rows-MultiWaySyntenyDisplay",
      "height": 440,
      "laneGeneTracks": ["{assembly}_genes"],
      "encoding": {
        "color": {
          "field": "jexl:substring(feature.name || '', 0, 3)",
          "scale": {
            "domain": ["cyn", "lac", "mhp"],
            "range": ["#ff7f0e", "#d62728", "#1f77b4"],
            "unknown": "#9a9a9a"
          },
          "legend": { "title": "Gene name" }
        }
      },
      "ribbons": {
        "encoding": {
          "color": {
            "field": "strand",
            "scale": {
              "domain": ["1", "-1"],
              "range": ["#a8a8a8", "cornflowerblue"],
              "names": ["Same direction", "Opposite direction"]
            }
          }
        }
      }
    }
  ]
}
JSON
jb add-track-json ava_track.json --update --out "$APP"

# the variants, one row per strain
cp mc/ecoli.split.vcf.gz "$APP/ecoli_cactus.split.vcf.gz"
tabix -f -C -p vcf "$APP/ecoli_cactus.split.vcf.gz"
cat > variants_track.json <<'JSON'
{
  "type": "VariantTrack",
  "trackId": "ecoli_cactus_variants_50bp",
  "name": "MC graph: variants of 50 bp and up (vs K12)",
  "assemblyNames": ["K12"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "ecoli_cactus.split.vcf.gz",
    "csi": true
  },
  "displayDefaults": {
    "rows": "haplotype",
    "filter": ["jexl:alleleLength(feature)>=50"],
    "records": { "labels": { "name": { "show": false } } }
  }
}
JSON
jb add-track-json variants_track.json --update --out "$APP"

[ ! -f ecoli_cactus_depth.bw ] || jb add-track ecoli_cactus_depth.bw --trackId ecoli_cactus_depth \
  --name "MC graph: pangenome depth (paths over K12)" -a K12 --load copy --force --out "$APP"

# KTa004's reads, surjected onto K12
jb add-track ecoli_cactus_reads.bam --trackId ecoli_cactus_kta004_reads \
  --name "KTa004 reads mapped through the graph (vs K12)" -a K12 --load copy --force --out "$APP"

# the graph itself, read from the walk file and drawing from the coarse tier
# past 100 bp per pixel. Cactus numbers the reference's haplotype 0, so the K12
# assembly maps to `K12#0`. Needs the files beside config.json, since
# add-track-json copies nothing.
cp ecoli_cactus."$REF".walks.gz ecoli_cactus."$REF".walks.gz.idx "$APP/"
cp ecoli_cactus.fold1000.graph.bed.gz ecoli_cactus.fold1000.graph.bed.gz.tbi "$APP/"
cat > segments_track.json <<JSON
{
  "type": "GraphTrack",
  "trackId": "ecoli_cactus_graph",
  "name": "Minigraph-Cactus graph (by locus)",
  "assemblyNames": ["$REF"],
  "adapter": {
    "type": "GfaTabixAdapter",
    "walksLocation": { "uri": "ecoli_cactus.$REF.walks.gz" },
    "walksIndex": { "uri": "ecoli_cactus.$REF.walks.gz.idx" },
    "coarse": { "uri": "ecoli_cactus.fold1000", "format": 2, "foldBelowBp": 1000 },
    "assemblyNameToPanSN": { "$REF": "$REF#0" }
  },
  "displays": [
    {
      "type": "LinearGraphDisplay",
      "nodes": {
        "encoding": {
          "color": {
            "field": "rank",
            "scale": {
              "type": "threshold",
              "domain": [1],
              "range": ["#c9ced6", "#3b3f46"],
              "names": ["$REF", "not in $REF"],
              "invalid": "#3b3f46"
            },
            "legend": { "invalid": "not in $REF" }
          }
        }
      },
      "genes": {
        "encoding": {
          "color": {
            "field": "jexl:substring(feature.name || '', 0, 3)",
            "scale": {
              "domain": ["cyn", "lac", "mhp"],
              "range": ["#ff7f0e", "#d62728", "#1f77b4"],
              "unknown": "#9a9a9a"
            },
            "legend": { "title": "Gene name" }
          }
        }
      }
    }
  ]
}
JSON
jb add-track-json segments_track.json --update --out "$APP"

# The adapter and the view both come from the graph genome view plugin, which is
# not bundled in JBrowse Web and has no CLI command, so declare it directly. It
# is a native ES module loaded at runtime from its own url. Without this the
# track above loads nothing.
python3 - "$APP/config.json" <<'PY'
import json, sys

path = sys.argv[1]
with open(path) as fh:
    config = json.load(fh)
plugins = config.setdefault('plugins', [])
name = 'GraphGenomeView'
if not any(p.get('name') == name for p in plugins):
    plugins.append({
        'name': name,
        'storePlugin': name,
        'esmUrl': 'https://jbrowse.org/plugins/jbrowse-plugin-graphgenomeviewer/latest/dist/jbrowse-plugin-graphgenomeviewer.esm.js',
    })
with open(path, 'w') as fh:
    json.dump(config, fh, indent=2)
PY

# ── Default session: the strains as rows at the lac operon ────────────────────
cat > session.json <<'JSON'
{
  "name": "Five E. coli strains at the lac operon",
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "K12",
      "loc": "chr:353,001-380,500",
      "tracks": ["ecoli_cactus_rows"]
    }
  ]
}
JSON
jb set-default-session --session session.json --out "$APP"

echo
echo "Built $APP/config.json: the $(echo "$STRAINS" | wc -w) strains with their genes, the strains"
echo "as rows, the graph's variants, the graph as a graph track, depth over K12 and"
echo "KTa004's reads mapped through the graph. Serve it:"
echo "  npx serve $(pwd)/$APP"
