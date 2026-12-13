#!/usr/bin/env bash
#
# Expression at the tomato fruit weight locus fw3.2, where a ~50 kb tandem
# duplication holds SlKLUH (Alonge et al. 2020, Cell 182:145, Figure 5B), and
# the paper's Figure 5C shows the duplicated genes expressed about twice as
# high in the accessions that carry it. Two views of the same reads:
#
#   - lanes: a stack of assemblies at fw3.2, each aligned to Micro-Tom, each
#     with Micro-Tom's RefSeq genes lifted over by Liftoff, and each with a
#     coverage bigWig of its own accession's RNA-seq aligned to its own
#     sequence, for a MultiWaySyntenyDisplay laneLayers band
#   - panel: Heinz 1706 SL4.0, the paper's reference, with ITAG4.0 genes, the
#     paper's 100-accession SV callset at fw3.2 and one coverage bigWig per
#     accession it measured, for rows sorted by the duplication
#
# The RNA-seq is the paper's own: 3' RNA-seq (Lexogen QuantSeq FWD, single-end
# 75 bp) of the vegetative apex, three replicates for each of 23 accessions,
# BioProject PRJNA557253; Figure S5A shows the cotyledon and root sets. The
# SV callset is the paper's Jasmine merge of Sniffles calls from nanopore
# reads, on SGN (solgenomics.net/projects/tomato100).
#
# Every read is aligned to SL4.0 first, genome-wide, which gives each
# accession's library size; the reads in a window around fw3.2, and the
# unmapped ones, are then aligned again to each lane's own stretch. Coverage
# is counts per million primary SL4.0 alignments, the three replicates
# pooled. Primary alignments only: a read from two identical copies lands on
# one of them at random, so each copy draws its share, and a lane whose
# assembly collapsed the copies into one draws them all there.
#
# The lanes are the panel assemblies of build_tomato_pangenome.sh (its
# graph/<name>.pansn.fa files) plus the four PRJNA865891 assemblies (Zhou et
# al. 2022) of accessions the paper measured, fetched here.
#
# Requires: curl, unzip, python3, awk, datasets, samtools, bgzip and tabix
#           (htslib), minimap2, liftoff, hisat2, bedtools, bedGraphToBigWig,
#           fasterq-dump (sra-tools)
# Usage:    bash build_tomato_fw32_expression.sh <build_tomato_pangenome.sh outdir> [outdir]

set -euo pipefail

for tool in curl unzip python3 awk datasets samtools bgzip tabix minimap2 liftoff \
  hisat2 hisat2-build bedtools bedGraphToBigWig fasterq-dump; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

BUILD=$(cd "${1:?usage: build_tomato_fw32_expression.sh <build_tomato_pangenome.sh outdir> [outdir]}" && pwd)
OUT="${2:-tomato_fw32_expression}"
mkdir -p "$OUT"
cd "$OUT"
mkdir -p ncbi reads sl4 lanes lanes/pieces lanes/lift lanes/rna panel
THREADS="${THREADS:-8}"
REF=MicroTom
GENARK=https://hgdownload.soe.ucsc.edu/hubs/GCF/036/512/215/GCF_036512215.1
SGN=https://solgenomics.net/ftp/genomes/tomato100/March_02_2020_sv_landscape
ITAG=https://solgenomics.net/ftp/tomato_genome/annotation/ITAG4.0_release/ITAG4.0_gene_models.gff
SRA=https://sra-pub-run-odp.s3.amazonaws.com/sra

# Micro-Tom's window and SL4.0's, 1-based inclusive; SL4.0's holds the
# duplication (SL4.0ch03:59,206,418-59,256,861 in the SV callset) and the
# stretch of every lane
REF_CHROM=chr3 REF_START=61600001 REF_END=61720000
SL4_WINDOW=SL4.0ch03:58900001-59600000

# lanes top to bottom, Micro-Tom first, with the accession whose apex RNA-seq
# each draws ('-' for none). The four GCA_0257 assemblies are fetched here;
# the rest come from build_tomato_pangenome.sh
LANES="MicroTom -
BGV008108 BGV008108
EA00940 EA00940
LA2706 LA2706
EA01640 EA01640
M82 M82"
EXTRA="GCA_025759675.1 BGV008108
GCA_025760065.1 EA00940
GCA_025759965.1 LA2706
GCA_025759855.1 EA01640"

GENE_NAMES="LOC101258933 SlKLUH"

echo "== four more assemblies, twelve chromosomes each, renamed <name>#1#chr<N>"
while read -r acc name; do
  fa="ncbi/$name.pansn.fa"
  [ -s "$fa" ] && continue
  rm -rf "ncbi/$acc.tmp"
  datasets download genome accession "$acc" --include genome,seq-report \
    --filename "ncbi/$acc.zip" --no-progressbar
  unzip -o -q "ncbi/$acc.zip" -d "ncbi/$acc.tmp"
  data="ncbi/$acc.tmp/ncbi_dataset/data/$acc"
  python3 -I - "$data/sequence_report.jsonl" "$name" "$data"/*.fna >"$fa.tmp" <<'PY'
import json, re, sys
report, name, fna = sys.argv[1:]
chrom = {}
for line in open(report):
    r = json.loads(line)
    m = re.fullmatch(r"(?i:ch(?:r|romosome)?)?_?0*([1-9][0-9]?)", r.get("chrName", ""))
    if r.get("role") == "assembled-molecule" and m and 1 <= int(m.group(1)) <= 12:
        chrom[r["genbankAccession"]] = "chr" + m.group(1)
keep = False
for line in open(fna):
    if line.startswith(">"):
        seqid = line[1:].split()[0]
        keep = seqid in chrom
        if keep:
            sys.stdout.write(f">{name}#1#{chrom[seqid]}\n")
    elif keep:
        sys.stdout.write(line)
PY
  mv "$fa.tmp" "$fa"
  rm -rf "ncbi/$acc.tmp" "ncbi/$acc.zip"
done <<<"$EXTRA"

lane_fasta() { # name
  if [ -s "ncbi/$1.pansn.fa" ]; then echo "ncbi/$1.pansn.fa"; else echo "$BUILD/graph/$1.pansn.fa"; fi
}

echo "== SL4.0 (GCA_000188115.5), its sequences named SL4.0ch01 to SL4.0ch12, and ITAG4.0"
if [ ! -s sl4/SL4.0.fa.fai ]; then
  datasets download genome accession GCA_000188115.5 --include genome,seq-report \
    --filename ncbi/sl4.zip --no-progressbar
  unzip -o -q ncbi/sl4.zip -d ncbi/sl4.tmp
  data=ncbi/sl4.tmp/ncbi_dataset/data/GCA_000188115.5
  python3 -I - "$data/sequence_report.jsonl" "$data"/*.fna >sl4/SL4.0.fa <<'PY'
import json, sys
names = {}
for line in open(sys.argv[1]):
    r = json.loads(line)
    if r.get("role") == "assembled-molecule" and r.get("sequenceName", "").startswith("SL4.0ch"):
        names[r["genbankAccession"]] = r["sequenceName"]
keep = False
for line in open(sys.argv[2]):
    if line.startswith(">"):
        seqid = line[1:].split()[0]
        keep = seqid in names
        if keep:
            sys.stdout.write(f">{names[seqid]}\n")
    elif keep:
        sys.stdout.write(line)
PY
  rm -rf ncbi/sl4.tmp ncbi/sl4.zip
  samtools faidx sl4/SL4.0.fa
fi
cut -f1,2 sl4/SL4.0.fa.fai >sl4/SL4.0.chrom.sizes
[ -s sl4/SL4.0.1.ht2 ] || hisat2-build -p "$THREADS" sl4/SL4.0.fa sl4/SL4.0 >sl4/hisat2-build.log 2>&1
[ -s sl4/ITAG4.0_gene_models.gff ] || { curl -fsSL -o sl4/ITAG4.0_gene_models.gff.part "$ITAG" && mv sl4/ITAG4.0_gene_models.gff.part sl4/ITAG4.0_gene_models.gff; }

echo "== the paper's apex 3' RNA-seq, each run aligned to SL4.0"
curl -fsSL "https://www.ebi.ac.uk/ena/portal/api/filereport?accession=PRJNA557253&result=read_run&fields=run_accession,sample_alias&format=tsv" |
  awk -F'\t' '$2 ~ /_apex_rep/ { split($2, a, "_"); print $1 "\t" a[1] }' | sort -k2,2 -k1,1 >reads/apex_runs.tsv
while read -r run accession; do
  [ -s "reads/$run.window.fq.gz" ] && continue
  if [ ! -s "reads/$run.fastq.gz" ]; then
    curl -fsS --retry 5 -o "reads/$run.sra" "$SRA/$run/$run"
    fasterq-dump --split-spot --skip-technical -e "$THREADS" -t "reads/tmp_$run" -o "reads/$run.fastq" "reads/$run.sra"
    rm -rf "reads/tmp_$run" "reads/$run.sra"
    bgzip -@ "$THREADS" "reads/$run.fastq"
  fi
  # QuantSeq FWD: the first 12 bases are the random primer, as the paper trims
  hisat2 -p "$THREADS" --trim5 12 -x sl4/SL4.0 -U "reads/$run.fastq.gz" 2>"reads/$run.hisat2.log" |
    samtools sort -@ 4 -o "reads/$run.sl4.bam" -
  samtools index "reads/$run.sl4.bam"
  samtools view -c -F 0x904 "reads/$run.sl4.bam" >"reads/$run.mapped"
  # the window's reads and the unmapped ones, which the lanes align again
  {
    samtools view -u -F 0x900 "reads/$run.sl4.bam" "$SL4_WINDOW" | samtools fastq - 2>/dev/null
    samtools view -u -f 4 "reads/$run.sl4.bam" | samtools fastq - 2>/dev/null
  } | gzip >"reads/$run.window.fq.gz"
  samtools view -b -o "reads/$run.sl4window.bam" "reads/$run.sl4.bam" "$SL4_WINDOW"
  samtools index "reads/$run.sl4window.bam"
  rm "reads/$run.sl4.bam" "reads/$run.sl4.bam.bai"
done <reads/apex_runs.tsv

# per accession: its runs, and counts per million primary SL4.0 alignments
python3 -I - reads/apex_runs.tsv >reads/accessions.tsv <<'PY'
import sys
runs = {}
for line in open(sys.argv[1]):
    run, accession = line.split()
    runs.setdefault(accession, []).append(run)
for accession, rs in sorted(runs.items()):
    mapped = sum(int(open(f'reads/{r}.mapped').read()) for r in rs)
    print(f'{accession}\t{",".join(rs)}\t{1e6 / mapped:.6g}')
PY

bigwig() { # bam scale chrom.sizes out.bw [offset seq]
  local bam=$1 scale=$2 sizes=$3 out=$4 offset=${5:-0} seq=${6:-}
  samtools view -u -F 0x904 "$bam" | bedtools genomecov -ibam - -bg -split -scale "$scale" |
    awk -v OFS='\t' -v o="$offset" -v s="$seq" '{ if (s != "") $1 = s; $2 += o; $3 += o; print }' |
    LC_ALL=C sort -k1,1 -k2,2n >"$out.bedGraph"
  bedGraphToBigWig "$out.bedGraph" "$sizes" "$out"
  rm "$out.bedGraph"
}

echo "== panel: one SL4.0 coverage bigWig per accession, the callset at fw3.2, ITAG4.0"
while IFS=$'\t' read -r accession runs scale; do
  [ -s "panel/$accession.apex.bw" ] && continue
  IFS=, read -r -a rs <<<"$runs"
  bams=()
  for r in "${rs[@]}"; do bams+=("reads/$r.sl4window.bam"); done
  samtools merge -f -o "panel/$accession.sl4window.bam" "${bams[@]}"
  bigwig "panel/$accession.sl4window.bam" "$scale" sl4/SL4.0.chrom.sizes "panel/$accession.apex.bw"
  rm "panel/$accession.sl4window.bam"
done <reads/accessions.tsv

if [ ! -s panel/fw32_svs.vcf.gz ]; then
  # GT only: the merged file's DR and DV hold values bcftools refuses, and
  # sample names lose their .ont.s suffix
  region=${SL4_WINDOW/:/$'\t'}
  curl -fsSL "$SGN/variants/merged.ont.v1.0.vcf.gz" | gzip -dc |
    awk -F'\t' -v OFS='\t' -v chrom="${region%%$'\t'*}" -v span="${region#*$'\t'}" '
      BEGIN { split(span, s, "-") }
      /^##(fileformat|contig|ALT|INFO|FILTER)/ { if ($0 !~ /ID=[0-9]/) print; next }
      /^##FORMAT=<ID=GT/ { print; next }
      /^##/ { next }
      /^#CHROM/ { for (i = 10; i <= NF; i++) sub(/\.ont\.s$/, "", $i); print; next }
      $1 == chrom && $2 >= s[1] && $2 <= s[2] {
        info = ""
        n = split($8, kv, ";")
        for (i = 1; i <= n; i++) if (kv[i] ~ /^(SVTYPE|END|SVLEN|SUPP|genes|PRECISE|IMPRECISE)(=|$)/) info = info (info ? ";" : "") kv[i]
        $8 = info; $9 = "GT"
        for (i = 10; i <= NF; i++) { split($i, g, ":"); $i = g[1] }
        print
      }' | bgzip >panel/fw32_svs.vcf.gz
  tabix -f -C -p vcf panel/fw32_svs.vcf.gz
fi
if [ ! -s panel/ITAG4.0.gff3.gz ]; then
  awk -F'\t' '$1 ~ /^SL4\.0ch(0[1-9]|1[0-2])$/' sl4/ITAG4.0_gene_models.gff |
    LC_ALL=C sort -t$'\t' -k1,1 -k4,4n | bgzip >panel/ITAG4.0.gff3.gz
  tabix -f -C -p gff panel/ITAG4.0.gff3.gz
fi
[ -s panel/SL4.0.fa.gz.fai ] || {
  bgzip -@ "$THREADS" -c sl4/SL4.0.fa >panel/SL4.0.fa.gz
  samtools faidx panel/SL4.0.fa.gz
}

echo "== lanes: each lane's stretch of chr3, aligned to Micro-Tom and to the lane below"
samtools faidx "$BUILD/graph/$REF.pansn.fa" "$REF#1#$REF_CHROM:$REF_START-$REF_END" >lanes/pieces/$REF.fa
: >lanes/rows.tsv
: >lanes/pairs.paf
prev=
while read -r name accession; do
  piece=lanes/pieces/$name.fa
  if [ "$name" = "$REF" ]; then
    region=$REF_START-$REF_END
  else
    fa=$(lane_fasta "$name")
    [ -s "$fa.fai" ] || samtools faidx "$fa"
    samtools faidx "$fa" "$name#1#$REF_CHROM" >lanes/chrom.fa
    # the stretch Micro-Tom's window aligns to: its primary alignments of 3 kb
    # or more, within 2 Mb of their median
    region=$(minimap2 -t "$THREADS" -cx asm20 lanes/chrom.fa lanes/pieces/$REF.fa 2>/dev/null |
      awk -F'\t' '$11 >= 3000 && /tp:A:P/ { print $8 "\t" $9 }' | python3 -c '
import sys
spans = sorted(tuple(map(int, line.split())) for line in sys.stdin)
mid = spans[len(spans) // 2][0]
near = [s for s in spans if abs(s[0] - mid) < 2_000_000]
print(f"{min(s[0] for s in near) + 1}-{max(s[1] for s in near)}")')
    samtools faidx "$fa" "$name#1#$REF_CHROM:$region" >"$piece"
    rm lanes/chrom.fa
    # against Micro-Tom, the anchor, and against the lane above
    others=("$REF")
    [ "$prev" = "$REF" ] || others+=("$prev")
    for other in "${others[@]}"; do
      minimap2 -t "$THREADS" -c --eqx -x asm20 --secondary=no "$piece" "lanes/pieces/$other.fa" 2>/dev/null |
        awk -F'\t' '$11 >= 2000' >>lanes/pairs.paf
    done
  fi
  fa=$(lane_fasta "$name")
  [ -s "$fa.fai" ] || samtools faidx "$fa"
  sed "s/^$name#1#//" "$fa.fai" | cut -f1,2 >"lanes/$name.chrom.sizes"
  printf '%s\t%s\t%s\t%s\n' "$name" "$accession" "$REF_CHROM" "$region" | tee -a lanes/rows.tsv
  prev=$name
done <<<"$LANES"
sort -u lanes/pairs.paf -o lanes/pairs.paf

echo "== Micro-Tom's RefSeq genes in the window, lifted onto each lane"
if [ ! -s lanes/refseq.gtf ]; then
  curl -fsSL "$GENARK/GCF_036512215.1.chromAlias.txt" |
    awk -F'\t' '$5 ~ /^chr([1-9]|1[0-2])$/ { print $1 "\t" $5 }' >lanes/refseq2ucsc.tsv
  curl -fsSL "$GENARK/genes/GCF_036512215.1_SLM_r2.1.ncbiRefSeq.gtf.gz" | gzip -dc |
    awk -F'\t' -v OFS='\t' 'NR==FNR { n[$1]=$2; next } ($1 in n) { $1=n[$1]; print }' lanes/refseq2ucsc.tsv - >lanes/refseq.gtf
fi
GENE_NAMES="$GENE_NAMES" python3 -I - lanes/refseq.gtf "$REF_CHROM" "$REF_START" "$REF_END" "$REF#1#$REF_CHROM:$REF_START-$REF_END" >lanes/lift/$REF.gff3 <<'PY'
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
while read -r name _ _ _; do
  [ "$name" = "$REF" ] && continue
  [ -s "lanes/lift/$name.gff3" ] && continue
  # -copies -sc 0.98: also place a second copy of a gene at 98% identity or
  #   more, which is what a tandem duplication holds
  liftoff -p "$THREADS" -copies -sc 0.98 -g lanes/lift/$REF.gff3 \
    -o "lanes/lift/$name.gff3" -u "lanes/lift/$name.unmapped.txt" \
    -dir "lanes/lift/$name.intermediate" \
    "lanes/pieces/$name.fa" lanes/pieces/$REF.fa >"lanes/lift/$name.log" 2>&1
done <lanes/rows.tsv

echo "== each lane's accession's window reads, aligned to the lane's own stretch"
while read -r name accession chrom region; do
  [ "$accession" = - ] && continue
  out="lanes/$name.apex.bw"
  [ -s "$out" ] && continue
  read -r runs scale < <(awk -F'\t' -v a="$accession" '$1 == a { print $2, $3 }' reads/accessions.tsv)
  hisat2-build -q "lanes/pieces/$name.fa" "lanes/rna/$name" >/dev/null
  IFS=, read -r -a rs <<<"$runs"
  hisat2 -p "$THREADS" --trim5 12 --no-unal -x "lanes/rna/$name" \
    -U "$(printf 'reads/%s.window.fq.gz,' "${rs[@]}" | sed 's/,$//')" 2>"lanes/rna/$name.hisat2.log" |
    samtools sort -o "lanes/rna/$name.bam" -
  samtools index "lanes/rna/$name.bam"
  bigwig "lanes/rna/$name.bam" "$scale" "lanes/$name.chrom.sizes" "$out" "$((${region%-*} - 1))" "$chrom"
done <lanes/rows.tsv

echo "== lanes on whole chromosomes"
python3 -I - <<'PY'
import glob


def whole(name):
    seq, span = name.rsplit(':', 1)
    return seq, int(span.split('-')[0]) - 1


sizes = {}
for path in glob.glob('lanes/*.chrom.sizes'):
    name = path.split('/')[-1][: -len('.chrom.sizes')]
    for line in open(path):
        chrom, length = line.split()
        sizes[f'{name}#1#{chrom}'] = int(length)

with open('lanes/pairs.paf') as src, open('lanes/fw32_lanes.paf', 'w') as dst:
    for line in src:
        f = line.rstrip('\n').split('\t')
        q, qo = whole(f[0])
        t, to = whole(f[5])
        f[0], f[1] = q, str(sizes[q])
        f[2], f[3] = str(int(f[2]) + qo), str(int(f[3]) + qo)
        f[5], f[6] = t, str(sizes[t])
        f[7], f[8] = str(int(f[7]) + to), str(int(f[8]) + to)
        dst.write('\t'.join(f) + '\n')

for path in sorted(glob.glob('lanes/lift/*.gff3')):
    name = path.split('/')[-1][: -len('.gff3')]
    rows = []
    for line in open(path):
        if line.startswith('#'):
            continue
        f = line.rstrip('\n').split('\t')
        seq, offset = whole(f[0])
        f[0] = seq.split('#')[-1]
        f[3], f[4] = str(int(f[3]) + offset), str(int(f[4]) + offset)
        rows.append(f)
    rows.sort(key=lambda f: (f[0], int(f[3])))
    with open(f'lanes/{name}.genes.gff3', 'w') as fh:
        fh.write('##gff-version 3\n')
        fh.writelines('\t'.join(f) + '\n' for f in rows)
PY

echo "== config.json"
GENARK="$GENARK" python3 -I - <<'PY'
import gzip
import json
import os

genark = os.environ['GENARK']
lanes = [line.split('\t')[:2] for line in open('lanes/rows.tsv')]
accessions = [line.split('\t')[0] for line in open('reads/accessions.tsv')]
carriers = set()
for line in gzip.open('panel/fw32_svs.vcf.gz', 'rt'):
    if line.startswith('#CHROM'):
        samples = line.rstrip('\n').split('\t')[9:]
    elif not line.startswith('#'):
        f = line.rstrip('\n').split('\t')
        info = dict(kv.split('=', 1) for kv in f[7].split(';') if '=' in kv)
        if info.get('SVTYPE') == 'DUP' and int(info['END']) - int(f[1]) > 40000 and int(f[1]) < 59210000 < int(info['END']):
            carriers |= {s for s, gt in zip(samples, f[9:]) if gt not in ('0/0', './.')}
names = ['GCF_036512215.1', *[n for n, _ in lanes if n != 'MicroTom']]
panSN = {'GCF_036512215.1': 'MicroTom#1', **{n: f'{n}#1' for n in names[1:]}}
config = {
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
                'name': n,
                'sequence': {
                    'type': 'ReferenceSequenceTrack',
                    'trackId': f'{n}-ReferenceSequenceTrack',
                    'adapter': {'type': 'ChromSizesAdapter', 'uri': f'lanes/{n}.chrom.sizes'},
                },
            }
            for n in names[1:]
        ],
        {
            'name': 'SL4.0',
            'displayName': 'Heinz 1706 (SL4.0)',
            'sequence': {
                'type': 'ReferenceSequenceTrack',
                'trackId': 'SL4.0-ReferenceSequenceTrack',
                'adapter': {
                    'type': 'BgzipFastaAdapter',
                    'uri': 'panel/SL4.0.fa.gz',
                },
            },
        },
    ],
    'tracks': [
        {
            'type': 'FeatureTrack',
            'trackId': 'GCF_036512215.1-fw32_genes',
            'name': 'Micro-Tom RefSeq genes at fw3.2',
            'assemblyNames': ['GCF_036512215.1'],
            'adapter': {'type': 'Gff3Adapter', 'uri': 'lanes/MicroTom.genes.gff3'},
        },
        *[
            {
                'type': 'FeatureTrack',
                'trackId': f'{n}-fw32_genes',
                'name': f'{n} genes (Micro-Tom RefSeq lifted over by Liftoff)',
                'assemblyNames': [n],
                'adapter': {'type': 'Gff3Adapter', 'uri': f'lanes/{n}.genes.gff3'},
            }
            for n in names[1:]
        ],
        *[
            {
                'type': 'QuantitativeTrack',
                'trackId': f'{n}-apex_rnaseq',
                'name': f'{n} apex 3\' RNA-seq, {acc} reads on {n}\'s own sequence (CPM)',
                'assemblyNames': [n],
                'adapter': {'type': 'BigWigAdapter', 'uri': f'lanes/{n}.apex.bw'},
            }
            for n, acc in lanes
            if acc != '-'
        ],
        {
            'type': 'SyntenyTrack',
            'trackId': 'tomato_fw32_lanes',
            'name': 'fw3.2 lanes, each against Micro-Tom and the lane above (minimap2)',
            'assemblyNames': names,
            'adapter': {
                'type': 'MultiGenomePAFAdapter',
                'uri': 'lanes/fw32_lanes.paf',
                'assemblyNames': names,
                'assemblyNameToPanSN': panSN,
            },
            'displays': [
                {
                    'type': 'MultiWaySyntenyDisplay',
                    'displayId': 'tomato_fw32_lanes-MultiWaySyntenyDisplay',
                    'height': 700,
                    'laneGeneTracks': ['GCF_036512215.1-fw32_genes', '{assembly}-fw32_genes'],
                    'laneLayers': [
                        {
                            'name': "apex 3' RNA-seq (CPM)",
                            'tracks': ['{assembly}-apex_rnaseq'],
                            'height': 40,
                            'marks': [{'mark': 'bar', 'encoding': {'y': 'score'}}],
                        }
                    ],
                }
            ],
        },
        {
            'type': 'FeatureTrack',
            'trackId': 'SL4.0-ITAG4.0',
            'name': 'ITAG4.0 genes',
            'assemblyNames': ['SL4.0'],
            'adapter': {
                'type': 'Gff3TabixAdapter',
                'uri': 'panel/ITAG4.0.gff3.gz',
                'csi': True,
            },
        },
        {
            'type': 'VariantTrack',
            'trackId': 'SL4.0-fw32_svs',
            'name': 'Alonge et al. 2020 SVs in 100 accessions at fw3.2 (Sniffles, Jasmine merge)',
            'assemblyNames': ['SL4.0'],
            'adapter': {
                'type': 'VcfTabixAdapter',
                'uri': 'panel/fw32_svs.vcf.gz',
                'csi': True,
            },
        },
        {
            'type': 'MultiQuantitativeTrack',
            'trackId': 'SL4.0-apex_rnaseq',
            'name': "Apex 3' RNA-seq of the 23 accessions Alonge et al. 2020 measured (CPM)",
            'assemblyNames': ['SL4.0'],
            'adapter': {
                'type': 'MultiWiggleAdapter',
                'subadapters': [
                    {
                        'type': 'BigWigAdapter',
                        'name': a,
                        'bigWigLocation': {'uri': f'panel/{a}.apex.bw'},
                        'group': 'fw3.2 duplication' if a in carriers else 'single copy',
                    }
                    for a in sorted(accessions, key=lambda a: (a not in carriers, a))
                ],
            },
        },
    ],
}
with open('config.json', 'w') as fh:
    json.dump(config, fh, indent=2)
    fh.write('\n')
PY

echo "Wrote $(pwd)/config.json, lanes/ and panel/"
