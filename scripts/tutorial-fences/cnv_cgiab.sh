# shellcheck shell=bash
# The commands of tutorials/cnv_cgiab.md, on the HG008-T reads the demo hosts
# around CDKN2A, against the depth, allele frequency and copy ratio tracks the
# page loads

CGIAB=https://jbrowse.org/demos/cgiab
HG008=https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis

# `tumor` writes GRCh38.fa, chr9 with N outside the stretch, and HG008-T.cram,
# the reads on it
tumor() {
  { echo '>chr9'
    { head -c 21899999 /dev/zero | tr '\0' N
      samtools faidx "$CGIAB/GRCh38_GIABv3.fa.gz" chr9:21900000-22050000 | tail -n +2 | tr -d '\n'
      head -c 116344717 /dev/zero | tr '\0' N; } | fold -w 60
    echo; } >GRCh38.fa
  samtools faidx GRCh38.fa
  samtools view -h "$CGIAB/HG008-T_PacBio-HiFi-Revio_116x.demo_slices.bam" chr9:21900000-22050000 |
    awk '!/^@SQ/ || /SN:chr9\t/' | samtools view -T GRCh38.fa -C -o HG008-T.cram -
  samtools index HG008-T.cram
}

# `same_track <mine.bw> <published.bw> <bins>` compares two bigWigs over the
# middle of the slice, whose first and last reads hang over its ends
same_track() {
  bigWigToBedGraph -chrom=chr9 -start=21930000 -end=22000000 "$1" mine.bedGraph
  bigWigToBedGraph -chrom=chr9 -start=21930000 -end=22000000 "$2" published.bedGraph
  cmp mine.bedGraph published.bedGraph
  [ "$(wc -l <mine.bedGraph)" -ge "$3" ]
}

check_depth() {
  tumor
  curl -fsS "$HG008/NIH_HiFi_Wakhan-CNA_20240308/vcf_inputs/merge_output_tumor.vcf.gz" | zcat |
    awk '/^#/ ? !/^##contig/ || /ID=chr9,/ : $1 == "chr9" && $2 > 21900000 && $2 < 22050000' |
    bgzip >merge_output_tumor.vcf.gz
  run_fence 'hificnv --bam HG008-T.cram'
  # under the name the page says HiFiCNV gives it
  same_track hificnv.HG008-T.depth.bw "$CGIAB/HG008-T.hificnv.depth.bw" 25
  # no reads over the 20 kb the page calls deleted, and the flanks at 60x or so
  awk '$3 <= 21950000 || $2 >= 21974000 { flank += $4; n++ }
    $2 == 21954000 { gone = $3 - $2; low = $4 }
    END { print gone, low, flank / n; exit !(gone >= 18000 && low < 5 && flank / n > 50) }' mine.bedGraph
}

check_baf() {
  tumor
  # NCBI answers 503 now and then, which bcftools does not try again
  for _ in 1 2 3; do
    bcftools view -r chr9:21930000-22000000 -Oz -o HG008-N-P.GRCh38.deepvariant.phased.vcf.gz \
      "$HG008/PacBio_Revio_20240125/pacbio-wgs-wdl_germline_20240206/HG008-N-P.GRCh38.deepvariant.phased.vcf.gz" && break
    rm -f HG008-N-P.*
    sleep 5
  done
  # the page's fence indexes the reference itself
  rm GRCh38.fa.fai
  run_fence 'het sites come from the normal'
  same_track HG008-T_baf.bcftools.bw "$CGIAB/HG008-T_baf.bcftools.bw" 8
  # one parental copy is left here, so every site is near 0 or 1
  awk '$4 > 0.1 && $4 < 0.9 { bad = 1 } END { exit bad }' mine.bedGraph
}

check_copy_ratio() {
  curl -fsSO "$HG008/NYGC-somatic-pipeline_20240412/GRCh38-GIABv3/HG008-T--HG008-N.bicseq2.txt"
  run_fence 'column 9 is log2.copyRatio'
  [ "$(sed -n 1p HG008-T--HG008-N.bicseq2.txt | cut -f9)" = log2.copyRatio ]
  curl -fsS "$CGIAB/HG008-T_bicseq2_log2ratio.bedgraph" | cmp - HG008-T_bicseq2_log2ratio.bedgraph
  # chr17 as the page reads it: under the 0.4 of two copies up to 40 Mb, and at
  # it from there on
  awk '$1 == "chr17" { side = $3 <= 41000000; s[side] += $4 * ($3 - $2); n[side] += $3 - $2 }
    END { print s[1] / n[1], s[0] / n[0]
      exit !(s[1] / n[1] < -0.2 && s[0] / n[0] > 0.2 && s[0] / n[0] < 0.6) }' HG008-T_bicseq2_log2ratio.bedgraph
}
