# shellcheck shell=bash
# The commands of tutorials/k562_fusions.md, on the tables and breakpoints the
# page names and the top of its four Iso-Seq runs, against the demo's files

DEMO=https://jbrowse.org/demos/cancer_sv
ENCODE=https://www.encodeproject.org/files

check_depmap() {
  run_fence 'curl -fO https://raw.githubusercontent.com'
  # the repository's own, which main may not have yet
  cp "$REPO/scripts/depmap_to_jbrowse.py" "$REPO/scripts/lift_bnd_vcf.py" .
  curl -fsSL --retry 5 https://ndownloader.figshare.com/files/51065693 -o OmicsFusionFiltered.csv
  curl -fsSL --retry 5 https://ndownloader.figshare.com/files/51065333 -o OmicsCNSegmentsProfile.csv
  run_fence 'python3 depmap_to_jbrowse.py fusions'
  # the 44 calls of the SV inspector's figure, in the same order
  curl -fsS "$DEMO/K562.star-fusion.tsv" | cmp - K562.star-fusion.tsv
  [ "$(grep -vc '^#' K562.star-fusion.tsv)" = 44 ]
  bigWigToBedGraph "$DEMO/K562_cn.bw" published.bedGraph
  bigWigToBedGraph K562_cn.bw mine.bedGraph
  cmp published.bedGraph mine.bedGraph
  # the figure's amplicon, from ABL1 to past NUP214
  awk '$1 == "chr9" && $3 > 130800000 && $2 < 131250000 { print; n++; if ($4 > 4) up++ }
    END { exit !(n == 2 && up == 2) }' mine.bedGraph
}

check_lift() {
  cp "$REPO/scripts/lift_bnd_vcf.py" .
  curl -fsSL --retry 5 "$ENCODE/ENCFF863MPP/@@download/ENCFF863MPP.vcf.gz" -o calls.hg19.vcf.gz
  # UCSC's European mirror when the main host is unreachable, as the build script does
  curl -fsSO --connect-timeout 20 --retry 0 https://hgdownload.soe.ucsc.edu/goldenPath/hg19/liftOver/hg19ToHg38.over.chain.gz ||
    curl -fsSO https://hgdownload-euro.soe.ucsc.edu/gbdb/hg19/liftOver/hg19ToHg38.over.chain.gz
  run_fence 'python3 lift_bnd_vcf.py calls.hg19.vcf.gz'
  curl -fsS "$DEMO/K562.10x-large-sv.vcf.gz" -o published.vcf.gz
  cmp <(zcat published.vcf.gz) <(zcat K562.10x-large-sv.vcf.gz)
  # the break in BCR, whose partner in ABL1 is on hg38 as well
  tabix K562.10x-large-sv.vcf.gz chr22:23200000-23400000 | tee bcr
  [ "$(cut -f5 bcr | grep -cE 'chr9:1307[0-9]{5}[^0-9]')" = 1 ]
}

check_isoseq() {
  local i=0 acc
  for acc in ENCFF433YKW ENCFF092NLB ENCFF515YRZ ENCFF475XQX; do
    i=$((i + 1))
    samtools head -n 40000 "$ENCODE/$acc/@@download/$acc.bam" | samtools view -b -o "run$i.bam" -
  done
  # ENCODE releases these unsorted, as the page says
  if samtools index run1.bam; then return 1; fi
  run_fence 'samtools merge -f K562_isoseq.bam'
  # every read of the runs is in the demo's merged file, at the same place
  reads() { samtools view "$1" "$2" | cut -f1-6 | sort; }
  local gene=chr12:6534000-6539000
  reads K562_isoseq.bam "$gene" >mine
  # elsewhere, or samtools takes the index just made for the remote file's
  mkdir demo
  (cd demo && reads "$DEMO/K562_isoseq.bam" "$gene") >published
  wc -l mine published
  [ "$(wc -l <mine)" -gt 40 ]
  [ "$(comm -23 mine published | wc -l)" = 0 ]
  # from each of the four
  for i in 1 2 3 4; do
    samtools index "s_run$i.bam"
    reads "s_run$i.bam" "$gene"
  done | sort | cmp - mine
}
