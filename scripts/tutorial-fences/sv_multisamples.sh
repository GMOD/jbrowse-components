# shellcheck shell=bash
# The command of tutorials/sv_multisamples.md, on the 1000 Genomes CRAMs of its
# three people, against the slices its tracks load

check_slices() {
  # samtools compares the whole of chr1 with the checksum in the CRAM's header,
  # which only the release's own copy passes: UCSC's differs from it
  local ref=https://1000genomes.s3.amazonaws.com/technical/reference/GRCh38_reference_genome/GRCh38_full_analysis_set_plus_decoy_hla.fa
  local len offset
  read -r len offset < <(curl -fsS "$ref.fai" | awk '$1 == "chr1" { print $2, $3 }')
  { echo '>chr1'
    curl -fsS -r "$offset-$((offset + len + (len + 69) / 70 - 1))" "$ref"; } >GRCh38.fa
  samtools faidx GRCh38.fa
  local person run slice
  for person in HG00113:ERR3240129 HG00096:ERR3240114 HG00097:ERR3240115; do
    run=${person#*:} person=${person%:*} slice=${person%:*}.chr1_RHD.cram
    run_fence '-T is the GRCh38 reference' "s/HG00113/$person/g; s/ERR3240129/$run/"
    [ -s "$slice.crai" ]
    mkdir -p published
    curl -fsS "https://jbrowse.org/demos/1000g_slices/$slice" -o "published/$slice"
    for f in "$slice" "published/$slice"; do samtools view -T GRCh38.fa "$f" >"$f.sam"; done
    [ "$(wc -l <"$slice.sam")" -gt 50000 ]
    cmp "$slice.sam" "published/$slice.sam"
    # mean depth over RHD, inside HGSV_1821, and over the flank to its left
    for at in 25272500-25330400 25180000-25255000; do
      samtools depth -a -r "chr1:$at" --reference GRCh38.fa "$slice" | awk '{ s += $3 } END { print s / NR }'
    done | paste -s >>depths
  done
  cat depths
  # both copies deleted, one, and neither
  awk '{ r[NR] = $1 / $2 }
    END { exit !(r[1] < 0.2 && r[2] > 0.35 && r[2] < 0.65 && r[3] > 0.8) }' depths
}
