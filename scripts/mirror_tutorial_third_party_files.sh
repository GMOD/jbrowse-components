#!/usr/bin/env bash
#
# Mirror the third-party files that tutorial config fences and hosted demo
# configs read at runtime onto jbrowse.org/demos/, so a reader's browser and
# the figure sweep fetch them from jbrowse.org instead of EBI, ENCODE, HPRC,
# GIAB's FTP, ONT's bucket or zenodo. Each is a verbatim copy, index included:
# the md5 of the file served from jbrowse.org must equal the md5 of the file
# downloaded from the source, or the script stops.
#
# Files a page reads only a window of are sliced instead, by
# build_1000g_tutorial_slices.sh, build_colo829_ont_slices.sh,
# build_demo_slices.sh. Pages keep linking the
# source in their data tables, as provenance.
#
# hgdownload files are out of scope (the hosted UCSC hubs read them too);
# mirror_tutorial_ucsc_files.sh covers the few that ggjbrowse's CI reads.
#
# Requires: curl, md5sum, aws (via scripts/deploy-demo.sh)
# Usage:    bash scripts/mirror_tutorial_third_party_files.sh [workdir]
set -euo pipefail

ebi=https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/data_collections
giab=https://ftp-trace.ncbi.nlm.nih.gov/ReferenceSamples/giab/data_somatic/HG008/Liss_lab/analysis
t2t=https://s3-us-west-2.amazonaws.com/human-pangenomics/T2T/HG002/assemblies
hgsvc3=$ebi/HGSVC3/release/Variant_Calls/1.0/GRCh38/variants_GRCh38_sv_insdel_sym_HGSVC2024v1.0.vcf.gz
dragen=$giab/DRAGEN-v4.2.4_ILMN-WGS_20240312/standard/dragen_4.2.4_HG008-mosaic_tumor
nygc=$giab/NYGC-somatic-pipeline_20240412/GRCh38-GIABv3/HG008-T--HG008-N
severus=$giab/NIH_HiFi_Severus-SV_20240308/somatic_SVs/severus_somatic.vcf.gz
loff=$t2t/annotation/JHULiftoff/v0.6/hg002v1.1

# source URL, path under jbrowse.org/demos/
files=(
  # population_cnv.md: HGSVC3's insertion and deletion calls
  "$hgsvc3 cnv1000g/hgsvc3/variants_GRCh38_sv_insdel_sym_HGSVC2024v1.0.vcf.gz"
  "$hgsvc3.tbi cnv1000g/hgsvc3/variants_GRCh38_sv_insdel_sym_HGSVC2024v1.0.vcf.gz.tbi"
  # test_data/config_demo.json: the HGSVC3, vamos and 1000G phase 3 callsets
  # its 1000 Genomes tracks stream (the GRCh38 SV calls are the entry above)
  "$ebi/HGSVC3/release/Variant_Calls/1.0/GRCh38/variants_GRCh38_indel_insdel_alt_HGSVC2024v1.0.vcf.gz hgsvc3/variants_GRCh38_indel_insdel_alt_HGSVC2024v1.0.vcf.gz"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/GRCh38/variants_GRCh38_indel_insdel_alt_HGSVC2024v1.0.vcf.gz.tbi hgsvc3/variants_GRCh38_indel_insdel_alt_HGSVC2024v1.0.vcf.gz.tbi"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_indel_insdel_alt_HGSVC2024v1.0.vcf.gz hgsvc3/variants_T2T-CHM13_indel_insdel_alt_HGSVC2024v1.0.vcf.gz"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_indel_insdel_alt_HGSVC2024v1.0.vcf.gz.tbi hgsvc3/variants_T2T-CHM13_indel_insdel_alt_HGSVC2024v1.0.vcf.gz.tbi"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_snv_snv_alt_HGSVC2024v1.0.vcf.gz hgsvc3/variants_T2T-CHM13_snv_snv_alt_HGSVC2024v1.0.vcf.gz"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_snv_snv_alt_HGSVC2024v1.0.vcf.gz.tbi hgsvc3/variants_T2T-CHM13_snv_snv_alt_HGSVC2024v1.0.vcf.gz.tbi"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_sv_insdel_sym_HGSVC2024v1.0.vcf.gz hgsvc3/variants_T2T-CHM13_sv_insdel_sym_HGSVC2024v1.0.vcf.gz"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_sv_insdel_sym_HGSVC2024v1.0.vcf.gz.tbi hgsvc3/variants_T2T-CHM13_sv_insdel_sym_HGSVC2024v1.0.vcf.gz.tbi"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_sv_inv_sym_HGSVC2024v1.0.vcf.gz hgsvc3/variants_T2T-CHM13_sv_inv_sym_HGSVC2024v1.0.vcf.gz"
  "$ebi/HGSVC3/release/Variant_Calls/1.0/T2T-CHM13/variants_T2T-CHM13_sv_inv_sym_HGSVC2024v1.0.vcf.gz.tbi hgsvc3/variants_T2T-CHM13_sv_inv_sym_HGSVC2024v1.0.vcf.gz.tbi"
  "$ebi/HGSVC3/working/20240829_vamos_vntr/vamos.VNTR.q-0.1.CHM13_anotations.vcf.gz hgsvc3/vamos.VNTR.q-0.1.CHM13_anotations.vcf.gz"
  "$ebi/HGSVC3/working/20240829_vamos_vntr/vamos.VNTR.q-0.1.CHM13_anotations.vcf.gz.tbi hgsvc3/vamos.VNTR.q-0.1.CHM13_anotations.vcf.gz.tbi"
  "$ebi/1000G_2504_high_coverage/working/20201028_3202_phased/CCDG_14151_B01_GRM_WGS_2020-08-05_chr1.filtered.shapeit2-duohmm-phased.vcf.gz 1000g/CCDG_14151_B01_GRM_WGS_2020-08-05_chr1.filtered.shapeit2-duohmm-phased.vcf.gz"
  "$ebi/1000G_2504_high_coverage/working/20201028_3202_phased/CCDG_14151_B01_GRM_WGS_2020-08-05_chr1.filtered.shapeit2-duohmm-phased.vcf.gz.tbi 1000g/CCDG_14151_B01_GRM_WGS_2020-08-05_chr1.filtered.shapeit2-duohmm-phased.vcf.gz.tbi"
  "https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/phase3/integrated_sv_map/supporting/GRCh38_positions/ALL.wgs.mergedSV.v8.20130502.svs.genotypes.GRCh38.vcf.gz 1000g/ALL.wgs.mergedSV.v8.20130502.svs.genotypes.GRCh38.vcf.gz"
  "https://ftp.1000genomes.ebi.ac.uk/vol1/ftp/phase3/integrated_sv_map/supporting/GRCh38_positions/ALL.wgs.mergedSV.v8.20130502.svs.genotypes.GRCh38.vcf.gz.tbi 1000g/ALL.wgs.mergedSV.v8.20130502.svs.genotypes.GRCh38.vcf.gz.tbi"
  # cancer_sv.md: the COLO829 multi-platform truth set (Valle-Inclán 2022)
  "https://zenodo.org/api/records/4716169/files/truthset_somaticSVs_COLO829_hg38lifted.vcf/content cancer_sv/truthset_somaticSVs_COLO829_hg38lifted.vcf"
  # hg002_haplotypes.md and demos/hg002/config.json: T2T-HG002 v1.2
  "$t2t/hg002v1.2.fasta.gz hg002/t2t/hg002v1.2.fasta.gz"
  "$t2t/hg002v1.2.fasta.gz.fai hg002/t2t/hg002v1.2.fasta.gz.fai"
  "$t2t/hg002v1.2.fasta.gz.gzi hg002/t2t/hg002v1.2.fasta.gz.gzi"
  "$t2t/changes/hg002v1.2_to_other_haplotype.chain.gz hg002/t2t/hg002v1.2_to_other_haplotype.chain.gz"
  "$loff.MAT.loff.v0.6.gff.gz hg002/t2t/hg002v1.1.MAT.loff.v0.6.gff.gz"
  "$loff.MAT.loff.v0.6.gff.gz.tbi hg002/t2t/hg002v1.1.MAT.loff.v0.6.gff.gz.tbi"
  "$loff.PAT.loff.v0.6.gff.gz hg002/t2t/hg002v1.1.PAT.loff.v0.6.gff.gz"
  "$loff.PAT.loff.v0.6.gff.gz.tbi hg002/t2t/hg002v1.1.PAT.loff.v0.6.gff.gz.tbi"
  "$t2t/annotation/haplotypes/v1.2.hetsites.bb hg002/t2t/v1.2.hetsites.bb"
  "$t2t/annotation/browserchains/hg002v1.2.mat2pat.bigChain.bb hg002/t2t/hg002v1.2.mat2pat.bigChain.bb"
  "$t2t/annotation/browserchains/hg002v1.2.pat2mat.bigChain.bb hg002/t2t/hg002v1.2.pat2mat.bigChain.bb"
  # cnv_cgiab.md, sv_visualization_cgiab.md and demos/cgiab/config.json: the
  # C-GIAB HG008 callsets (the V0.5 SV benchmark VCF is already beside the
  # config, as demos/cgiab/GRCh38_HG008-T-V0.5_somatic-stvar_PASS...vcf.gz)
  "$giab/NIST_HG008-T_somatic-stvar-CNV_DraftBenchmark_V0.5-20260318/GRCh38_HG008-T-V0.5_somatic-CNV_PASS.draftbenchmark.calls.bed cgiab/giab/GRCh38_HG008-T-V0.5_somatic-CNV_PASS.draftbenchmark.calls.bed"
  "$dragen.cnv.vcf.gz cgiab/giab/dragen_4.2.4_HG008-mosaic_tumor.cnv.vcf.gz"
  "$dragen.cnv.vcf.gz.tbi cgiab/giab/dragen_4.2.4_HG008-mosaic_tumor.cnv.vcf.gz.tbi"
  "$dragen.sv.vcf.gz cgiab/giab/dragen_4.2.4_HG008-mosaic_tumor.sv.vcf.gz"
  "$dragen.sv.vcf.gz.tbi cgiab/giab/dragen_4.2.4_HG008-mosaic_tumor.sv.vcf.gz.tbi"
  "$nygc.cnv.annotated.v7.final.bed cgiab/giab/HG008-T--HG008-N.cnv.annotated.v7.final.bed"
  "$nygc.sv.annotated.v7.somatic.high_confidence.final.bedpe cgiab/giab/HG008-T--HG008-N.sv.annotated.v7.somatic.high_confidence.final.bedpe"
  "$severus cgiab/giab/severus_somatic.vcf.gz"
  "$severus.tbi cgiab/giab/severus_somatic.vcf.gz.tbi"
  "$giab/NIH-NCI_minda-ensemble_20240710/HG008_minda_ensemble.vcf cgiab/giab/HG008_minda_ensemble.vcf"
  "$giab/NIH_HiFi-HiC_Wakhan-CNA_20240424/bed_output/HG008_HiFi_HiC_copynumbers_segments.bed cgiab/giab/HG008_HiFi_HiC_copynumbers_segments.bed"
  "$giab/NIH_HiFi_Wakhan-CNA_20240308/bed_output/HG008_HiFi_copynumbers_segments.bed cgiab/giab/HG008_HiFi_copynumbers_segments.bed"
  # bxd_qtl.md: GeneNetwork's consensus genotypes, from the Wayback Machine since
  # gn1.genenetwork.org stopped answering, and R/qtl2's copy of its phenotypes
  "https://web.archive.org/web/20261004105554id_/https://gn1.genenetwork.org/genotypes/BXD.geno bxd/BXD.geno"
  "https://raw.githubusercontent.com/rqtl/qtl2data/e4965ff0e9f8c34efe007e2664b4bc12af811ee4/BXD/bxd_pheno.csv bxd/bxd_pheno.csv"
  # analyze_trio.md: Beagle's GRCh38 genetic maps
  "https://bochet.gcc.biostat.washington.edu/beagle/genetic_maps/plink.GRCh38.map.zip beagle/plink.GRCh38.map.zip"
  # protein_variants_sickle_cell.md: the breed of each Dog10K animal
  "https://kiddlabshare.med.umich.edu/dog10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt dog10k/dog10K-alignment-sample-table.2022-02-23-v7.txt"
  # build_arabidopsis_pangenes.sh: the one annotation of the 27 that the
  # arabidopsis_pangenome demo has no use for
  "https://1001genomes.org/data/1001Gp/27genomes/releases/current/annotations/genes_v05_10015.gff.gz arabidopsis_pangenome/1001genomes/annotations/genes_v05_10015.gff.gz"
)

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
work=${1:-$(mktemp -d)}
mkdir -p "$work"

for entry in "${files[@]}"; do
  read -r src dest <<<"$entry"
  local_file="$work/$dest"
  mkdir -p "$(dirname "$local_file")"
  if [ ! -s "$local_file" ]; then
    curl -fsSL -o "$local_file.part" "$src"
    mv "$local_file.part" "$local_file"
  fi
  DEPLOY_DEMO_ALLOW_UNTRACKED=1 "$repo_root/scripts/deploy-demo.sh" "$local_file" "$dest"
  want=$(md5sum <"$local_file" | cut -d' ' -f1)
  got=$(curl -fsSL "https://jbrowse.org/demos/$dest" | md5sum | cut -d' ' -f1)
  if [ "$want" != "$got" ]; then
    echo "error: jbrowse.org/demos/$dest md5 $got, source $want" >&2
    exit 1
  fi
  echo "ok $want $dest"
done
