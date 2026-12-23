# shellcheck shell=bash
# The commands of tutorials/odp_linkage_groups_synteny.md, in one check since each
# reads what the last wrote. Nematostella and amphioxus take the page's codes EMU
# and RES, cut to three chromosomes each and one protein per gene

# `conda activate` changes the shell it runs in, so conda is a function, which the
# fences' own shells inherit. Its environments go where lib.sh deletes them
conda() {
  export MAMBA_ROOT_PREFIX=$ODP_ROOT/tools
  case $1 in
    create) "${MAMBA_EXE:-micromamba}" "$@" --yes --quiet ;;
    activate) export PATH=$MAMBA_ROOT_PREFIX/envs/$2/bin:$PATH ;;
  esac
}

# `genome <code> <accession_name>` writes code.fa, code.pep and code.chrom
genome() {
  ncbi "$2" genomic.fna >whole.fa
  samtools faidx whole.fa
  cut -f1 whole.fa.fai | grep '^NC_' | sed -n 1,3p >chromosomes
  samtools faidx -r chromosomes whole.fa >"$1.fa"
  ncbi "$2" genomic.gff |
    awk -F'\t' 'NR == FNR { keep[$1]; next } $1 in keep' chromosomes - >genomic.gff
  run_fence 'NCBIgff2chrom.py genomic.gff'
  awk -F'\t' '$3 == "CDS" && match($9, /;gene=[^;]+/) {
      gene = substr($9, RSTART + 6, RLENGTH - 6)
      if (match($9, /protein_id=[^;]+/) && !(gene in seen)) {
        seen[gene]
        print substr($9, RSTART + 11, RLENGTH - 11)
      }
    }' genomic.gff | sort -u >proteins
  awk 'NR == FNR { keep[$1]; next } $1 in keep' proteins SP.chrom >"$1.chrom"
  # a line for every protein, on a sequence of the genome
  [ "$(wc -l <"$1.chrom")" = "$(wc -l <proteins)" ]
  awk -F'\t' 'NR == FNR { keep[$1]; next }
    NF != 5 || !($2 in keep) || $3 !~ /^[+-]$/ || $4 >= $5 { exit 1 }' chromosomes "$1.chrom"
  ncbi "$2" protein.faa >whole.pep
  samtools faidx whole.pep
  samtools faidx -r proteins whole.pep >"$1.pep"
  rm whole.*
}

check_odp() {
  export ODP_ROOT=$PWD
  export -f conda
  run_fence 'conda create -n odp'
  run_fence 'git clone https://github.com/conchoecia/odp.git'
  conda activate odp
  run_fence 'make -C odp'
  local db=odp/LG_db/BCnSSimakov2022/BCnSSimakov2022
  [ -s $db.rbh ]
  # 300 of its 2,361 gene families, since searching them all takes most of the
  # page's 20 minutes
  awk '{ print } /^\/\/$/ && ++n == 300 { exit }' $db.hmm >300.hmm
  mv 300.hmm $db.hmm
  # odp refuses a table with a family the profiles lack
  awk '$1 == "NAME" { print $2 }' $db.hmm >families
  awk -F'\t' 'NR == FNR { keep[$1]; next } FNR == 1 || $1 in keep' families $db.rbh >300.rbh
  [ "$(wc -l <300.rbh)" = 301 ]
  mv 300.rbh $db.rbh

  genome EMU GCF_932526225.1_jaNemVect1.1
  genome RES GCF_000003815.2_Bfl_VNyyK
  awk '/^# config.yaml/ { on = 1 } /^```/ { on = 0 } on' \
    "$REPO/website/docs/tutorials/odp_linkage_groups_synteny.md" >config.yaml
  run_fence 'odp/bin/odp run'

  # the path the page gives, then the name its conversion reads
  cp odp/step2-figures/synteny_coloredby_BCnSSimakov2022/EMU_RES_xy_reciprocal_best_hits.coloredby_BCnSSimakov2022.plotted.rbh \
    EMU_RES_xy_reciprocal_best_hits.coloredby_BCnS_LGs.plotted.rbh
  run_fence 'orthologs2jbrowse odp'
  # RES first, then EMU, each gene known to its .chrom, and some in a group
  awk -F'\t' 'FILENAME != "RES_EMU.blocks" { genome[$1] = FILENAME; next }
    genome[$1] != "RES.chrom" || genome[$2] != "EMU.chrom" || NF != 5 { exit 1 }
    { n++; grouped += $3 != "." }
    END { print n " pairs, " grouped " in a linkage group"; exit !(n > 200 && grouped > 20) }' \
    RES.chrom EMU.chrom RES_EMU.blocks
  [ -s RES_EMU/RES.bed ] && [ -s RES_EMU/EMU.bed ]
  rm -rf odp
}
