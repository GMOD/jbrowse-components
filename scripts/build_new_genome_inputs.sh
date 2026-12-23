#!/usr/bin/env bash
#
# Makes the files website/docs/tutorials/new_genome.md downloads, from the
# public archives. scripts/build_new_genome.sh turns them into the browser.
#
#   genome.fa.gz        haplotype 1 of Cardamine amara C087_203, a diploid
#                       (2n = 2x = 16): GCA_056512385.1, its eight chromosomes
#                       renamed chr1-chr8. The assembly has no organelle genomes.
#   genes.gff3.gz       the annotation its authors submitted (Sandean et al.
#                       2026: BRAKER3, GeMoMa and StringTie models merged by
#                       EVidenceModeler, then PASA), renamed to match
#   rnaseq.bam          Darwin Tree of Life RNA-seq of another C. amara plant
#                       (ERR17338134), aligned with HISAT2 and cut to 1 Mb of
#                       chr2. The authors' annotation did not use this run.
#   repeats.out.gz      RepeatMasker over a RepeatModeler library of the genome
#
# RepeatModeler and RepeatMasker take about two hours on 16 cores, and the
# RNA-seq needs about 60 GB of scratch disk.
#
# Requires: curl, samtools, bgzip + tabix (htslib), hisat2, fasterq-dump
#           (sra-tools), RepeatModeler + RepeatMasker (the
#           dfam/tetools image has both; REPEATS="apptainer exec tetools.sif"
#           runs them through it).
# Usage:    bash scripts/build_new_genome_inputs.sh [outdir]
#
set -euo pipefail

OUTDIR="${1:-new_genome_inputs}"
THREADS="${THREADS:-12}"
REPEATS="${REPEATS:-}"
RUN=ERR17338134
RNA_REGION=chr2:23,700,000-24,700,000

for tool in curl samtools bgzip tabix hisat2 hisat2-build fasterq-dump; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
repeats() { $REPEATS "$@"; }

mkdir -p "$OUTDIR/work"
cd "$OUTDIR"

fetch() {
  [ -s "$2" ] || {
    curl -fsSL --retry 5 --retry-all-errors -C - -o "$2.part" "$1"
    mv "$2.part" "$2"
  }
}

ASM=GCA_056512385.1_C.amara_C087_203_hap1
NCBI=https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/056/512/385/$ASM

# ── Genome and published genes, CM152318.1-CM152325.1 as chr1-chr8 ──────────
fetch "$NCBI/${ASM}_genomic.fna.gz" work/asm.fna.gz
fetch "$NCBI/${ASM}_genomic.gff.gz" work/asm.gff.gz
[ -s work/genome.fa ] ||
  gzip -dc work/asm.fna.gz | awk '/^>/ { print ">chr" ++n; next } { print }' >work/genome.fa
samtools faidx work/genome.fa
[ -s genome.fa.gz ] || bgzip -c work/genome.fa >genome.fa.gz
[ -s genes.gff3.gz ] || gzip -dc work/asm.gff.gz |
  awk 'BEGIN { FS = OFS = "\t"; print "##gff-version 3" }
    !/^#/ && $3 != "region" { $1 = "chr" (substr($1, 3, 6) - 152317); print }' |
  gzip >genes.gff3.gz

# ── RNA-seq ─────────────────────────────────────────────────────────────────
# --dta asks for a longer match at a new splice site
# --max-intronlen: 20 kb is past the introns of a genome this size, and keeps
#   HISAT2 from joining neighboring gene copies
if [ ! -s rnaseq.bam ]; then
  fetch "https://sra-pub-run-odp.s3.amazonaws.com/sra/$RUN/$RUN" "work/$RUN.sra"
  [ -s "work/${RUN}_2.fastq" ] ||
    fasterq-dump -e "$THREADS" -t work/tmp -O work "work/$RUN.sra"
  hisat2-build -q -p "$THREADS" work/genome.fa work/idx
  hisat2 -p "$THREADS" -x work/idx --dta --max-intronlen 20000 --no-unal \
    -1 "work/${RUN}_1.fastq" -2 "work/${RUN}_2.fastq" |
    samtools sort -@ 4 -o work/rnaseq.bam -
  samtools index work/rnaseq.bam
  samtools view -b -o rnaseq.bam work/rnaseq.bam "$RNA_REGION"
fi

# ── Repeats ─────────────────────────────────────────────────────────────────
# -genomeSampleSizeMax stops RepeatModeler after its third round, once it has
# sampled about a third of the genome; later rounds take many hours more
if [ ! -s repeats.out.gz ]; then
  (
    cd work
    repeats BuildDatabase -name cardamine genome.fa
    repeats RepeatModeler -database cardamine -threads "$THREADS" \
      -genomeSampleSizeMax 30000000
    repeats RepeatMasker -pa "$((THREADS / 4))" -lib cardamine-families.fa -dir rm genome.fa
  )
  gzip -c work/rm/genome.fa.out >repeats.out.gz
fi

ls -la genome.fa.gz genes.gff3.gz rnaseq.bam repeats.out.gz
