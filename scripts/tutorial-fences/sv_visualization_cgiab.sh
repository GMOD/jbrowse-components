# shellcheck shell=bash
# The commands of tutorials/sv_visualization_cgiab.md, on the demo's slices of
# the tumor's reads and assembly, against the demo's own cut and alignment

DEMO=https://jbrowse.org/demos/cgiab
TUMOR=$DEMO/HG008-T_PacBio-HiFi-Revio_116x

check_minda() {
  run_fence 'curl -fO https://jbrowse.org/demos/cgiab/giab/HG008_minda_ensemble.vcf'
}

check_reads() {
  # reads from three other loci as well, which the fence has to leave behind
  samtools view -b -o exchange.bam "$TUMOR.chr18_chrX.bam"
  samtools view -b -o others.bam "$TUMOR.demo_slices.bam"
  samtools merge tumor.bam exchange.bam others.bam
  samtools index tumor.bam
  records() { samtools view "$1" | cut -f1-6 | sort; }
  run_fence 'samtools view -b -o tumor.slice.bam'
  [ "$(samtools view -c tumor.bam)" -gt "$(samtools view -c tumor.slice.bam)" ]
  cmp <(records exchange.bam) <(records tumor.slice.bam)

  # both joined scaffolds and the tumor's other chrX, where the demo has the reads
  samtools faidx "$DEMO/HG008T_v3.2.fasta.gz" chr18_chrX_A_hap2:28980001-29130000 \
    chr18_chrX_B_hap2:94430001-94580000 chrX_hap1:98780001-98930000 >assembly.fa
  run_fence 'minimap2 -ax map-hifi --secondary=no'
  # each read's place on the whole sequence, and the demo's
  places() { samtools view -F 0x900 "$1" | awk '{ split($3, at, /[:-]/); print $1, at[1], $4 + (at[2] ? at[2] - 1 : 0) }' | sort; }
  samtools view -b -o published.bam "$TUMOR.HG008T_v3.2.chr18_chrX.bam"
  places published.bam >published
  places tumor.on_assembly.bam >mine
  # but for a few that fit one chrX of the tumor as well as the other
  echo "$(comm -12 published mine | wc -l) of $(wc -l <published) reads in the same place"
  [ "$(wc -l <published)" = "$(wc -l <mine)" ]
  [ "$(comm -13 published mine | wc -l)" -le 8 ]
  # the middle of the window the page opens on each join, which reads run across
  # in one piece
  local join spanning
  for join in chr18_chrX_A_hap2:28980001-29130000:88700 chr18_chrX_B_hap2:94430001-94580000:87300; do
    spanning=$(samtools view -F 0x900 -e '!exists([SA])' tumor.on_assembly.bam \
      "{${join%:*}}:${join##*:}-${join##*:}" | wc -l)
    echo "$join $spanning"
    [ "$spanning" -gt 20 ]
  done
}
