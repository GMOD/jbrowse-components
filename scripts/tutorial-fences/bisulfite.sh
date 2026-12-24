# shellcheck shell=bash
# The commands of tutorials/bisulfite.md, on reads of the page's own run: the
# first of the library, and those the demo draws around the figure's gene and
# transposon. The result is compared with the demo's alignments and bigWigs

DEMO=https://jbrowse.org/demos/bisulfite

# `demo_reads <bam>` writes the demo's reads, and the 200 kb of chromosome 1 they
# are on as tair10.fa
demo_reads() {
  at_own_place NC_003070.9 NC_003070.9 4299001 4502000 >tair10.fa
  samtools view -b -T tair10.fa -o "$1" "$DEMO/arabidopsis_wgbs_bisulfite.cram"
}

# the methylated percentage of each site MethylDackel counted in an interval
percent() {
  awk -v s="$2" -v e="$3" 'NR > 1 && $2 >= s && $3 <= e { m += $5; u += $6 }
    END { if (m + u == 0) exit 1; printf "%d\n", 100 * m / (m + u) }' "$1"
}

# the whole of TAIR10.1: five chromosomes, the mitochondrion and the chloroplast
check_reference() {
  run_fence 'datasets download genome'
  grep '^>' tair10.fa | cut -d' ' -f1 >names
  cat names
  [ "$(wc -l <names)" = 7 ]
  [ "$(grep -cxE '>NC_003070.9|>NC_000932.1' names)" = 2 ]
}

check_wgbs() {
  demo_reads demo.bam
  at_own_place NC_000932.1 NC_000932.1 1 154478 >>tair10.fa
  rm tair10.fa.fai
  samtools collate -u -O demo.bam |
    samtools fastq -1 demo_1.fq -2 demo_2.fq -0 /dev/null -s /dev/null -
  # the chloroplast is in no published slice, and is a good part of any library
  fastq-dump -X 60000 --split-files DRR029742
  cat demo_1.fq DRR029742_1.fastq | gzip >R1.fastq.gz
  cat demo_2.fq DRR029742_2.fastq | gzip >R2.fastq.gz
  run_fence 'trim_galore --paired'

  # no read runs on into the adapter
  adapters() { zcat "$1" | awk 'NR % 4 == 2 && /AGATCGGAAGAGC/ { n++ } END { print n + 0 }'; }
  echo "reads with the adapter: $(adapters R1.fastq.gz), then $(adapters R1_val_1.fq.gz)"
  [ "$(adapters R1.fastq.gz)" -gt 10 ]
  [ "$(adapters R1_val_1.fq.gz)" = 0 ]

  # the demo's reads are where the demo has them. A reverse read starts further
  # on for each base trimmed off its end
  places() { samtools view -F 0x900 "$@" | awk '{ print $1 "/" int($2 / 64) % 4, $4 }' | sort -k1,1; }
  places demo.bam >published
  places arabidopsis_wgbs.bam NC_003070.9 | join -a 1 published - |
    awk '{ n++; if (NF == 3 && $3 - $2 < 10 && $3 >= $2) same++ }
      END { print same, "of", n, "reads in the same place"; exit !(n > 25000 && same > 0.98 * n) }'

  # the unmethylated chloroplast's rate, on no other sequence
  run_fence 'MethylDackel extract --CHH'
  [ "$(tail -n +2 conversion_CHH.bedGraph | cut -f1 | sort -u)" = NC_000932.1 ]
  missed=$(percent conversion_CHH.bedGraph 0 154478)
  echo "unconverted: $missed%"
  [ "$missed" -lt 2 ]
  awk '/% converted$/ { ok = $1 + 0 > 98 && $1 + 0 <= 100 } END { exit !ok }' printed

  run_fence 'MethylDackel extract --CHG --CHH -o arabidopsis_wgbs'
  for ctx in CpG CHG CHH; do
    for bw in "$DEMO" .; do
      bigWigToBedGraph -chrom=NC_003070.9 -start=4310000 -end=4490000 \
        "$bw/arabidopsis_wgbs_$ctx.bw" /dev/stdout |
        awk -v OFS='\t' '{ for (i = $2; i < $3; i++) print i, $4 }'
    done >both
    # a site in both files comes up twice
    sort -k1,1n both | awk -v ctx="$ctx" '$1 == at { n++; d = $2 - pct; if (d < 5 && d > -5) same++ }
      { at = $1; pct = $2; sites++ }
      END { print ctx, n, "sites in both,", same, "within 5%, of", sites - n
        exit !(n > 0.95 * (sites - n) && same > 0.95 * n) }'
  done

  # the figure: the gene methylated at CpG alone, the transposon in all three
  for ctx in CpG CHG CHH; do
    echo "$ctx $(percent "arabidopsis_wgbs_$ctx.bedGraph" 4398322 4405669) $(percent "arabidopsis_wgbs_$ctx.bedGraph" 4406000 4410000)"
  done | tee contexts
  awk '$1 == "CpG" { a = $2 > 10 && $3 > 50 } $1 == "CHG" { b = $2 < 3 && $3 > 25 }
    $1 == "CHH" { c = $2 < 3 && $3 > 5 } END { exit !(a && b && c) }' contexts
}

check_hub() {
  npm_tools @jbrowse/cli@next
  run_fence 'curl -fO https://jbrowse.org/hubs/genark'
  demo_reads arabidopsis_wgbs.bam
  samtools index arabidopsis_wgbs.bam
  run_fence 'jbrowse add-track arabidopsis_wgbs.bam'
  # beside the hub's genes, under the id and file the page's own config gives it
  node -e '
    const { assemblies, tracks } = JSON.parse(require("fs").readFileSync("config.json"))
    const [{ name, refNameAliases }] = assemblies
    const bam = tracks.filter(t => t.trackId === "arabidopsis_wgbs")
    if (name !== "GCF_000001735.4" || !tracks.some(t => t.trackId === `${name}-ncbiRefSeq`) ||
      bam.length !== 1 || bam[0].adapter.bamLocation.uri !== "arabidopsis_wgbs.bam")
      throw new Error(`not the config on the page: ${JSON.stringify(bam)}`)
    console.log(refNameAliases.adapter.uri)' >aliases
  # the four names the page gives chromosome 1
  curl -fsS "$(cat aliases)" | awk -F'\t' '/NC_003070.9/' | tr '\t' '\n' | sort -u >names
  cat names
  [ "$(grep -cxE 'NC_003070\.9|1|Chr1|chr1' names)" = 4 ]
}
