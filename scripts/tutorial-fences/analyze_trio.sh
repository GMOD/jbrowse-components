# shellcheck shell=bash
# The commands of tutorials/analyze_trio.md, on the trio's whole chromosome 1

TRIO=https://jbrowse.org/demos/kgp-trio
VCF=HG02024_VN049_KHVTrio.chr1

check_mendelian() {
  curl -fsSO "$TRIO/$VCF.vcf.gz"
  run_fence 'names the trio as child,father,mother'
  [ -s "$VCF.merr.vcf.gz.tbi" ]
  curl -fsS "$TRIO/$VCF.merr.vcf.gz" -o published.vcf.gz
  cmp <(bcftools view -H published.vcf.gz) <(bcftools view -H "$VCF.merr.vcf.gz")
  # the flagged sites are the ones where no allele of the father's with one of
  # the mother's gives the child's genotype
  bcftools query -s HG02024,HG02026,HG02025 -f '%POS\t%INFO/MERR[\t%GT]\n' "$VCF.merr.vcf.gz" |
    awk -F'\t' '{ split($3, c, /[|\/]/); split($4, f, /[|\/]/); split($5, m, /[|\/]/); ok = 0
        for (i = 1; i <= 2; i++) for (j = 1; j <= 2; j++)
          if ((c[1] == f[i] && c[2] == m[j]) || (c[2] == f[i] && c[1] == m[j])) ok = 1
        if (ok == $2) { bad++; print } sites++; errors += $2 }
      END { print errors, "errors at", sites, "sites"; exit bad || errors < 100 }' | tail
  # the page's de novo candidate, and its run of errors over CFHR3 and CFHR1
  bcftools query -r 1:196762987 -f '%REF>%ALT %INFO/MERR[ %SAMPLE=%GT]\n' "$VCF.merr.vcf.gz" | tee candidate
  grep -x 'A>G 1.* HG02024=0|1.*' candidate
  [ "$(grep -o '0|0' candidate | wc -l)" = 2 ]
  [ "$(bcftools view -H -r 1:196774000-196832000 -i 'MERR=1' "$VCF.merr.vcf.gz" | wc -l)" -ge 5 ]
}

check_painting() {
  npm_tools @jbrowse/cli@next
  curl -fsSO "$TRIO/$VCF.vcf.gz"
  curl -fsSO https://faculty.washington.edu/browning/hap-ibd.jar
  curl -fsSO https://bochet.gcc.biostat.washington.edu/beagle/genetic_maps/plink.GRCh38.map.zip
  run_fence 'java -jar hap-ibd.jar'
  # every segment is between the child and a parent
  zcat trio.ibd.gz | awk '$1 != "HG02024" || ($3 != "HG02025" && $3 != "HG02026") { bad = 1 }
    END { exit bad || NR < 50 }'
  run_fence 'python3 hapibd_to_bed.py'
  [ -s trio.hapibd.bed.gz.csi ]
  zcat trio.hapibd.bed.gz | tee blocks
  published=$TRIO/$VCF.hapibd.bed.gz
  cmp <(curl -fsS "$published" | zcat | cut -f 1-4,10) <(cut -f 1-4,10 blocks)
  # in each block the child's copy from that parent, the first from the father
  # and the second from the mother, is the parent's copy the block names at more
  # of the sites than it is the other one
  bcftools query -s HG02024,HG02026,HG02025 -f '%POS[\t%GT]\n' "$VCF.vcf.gz" | tr '|' '\t' |
    awk 'NR == FNR { if (!/^#/) { s[++n] = $2; e[n] = $3; at[n] = $4 == "Father" ? 4 : 6; copy[n] = substr($5, 4) } next }
      { for (b = 1; b <= n; b++) if ($1 > s[b] && $1 <= e[b]) {
          child = at[b] == 4 ? $2 : $3; sites[b]++
          same[b] += child == $(at[b] + copy[b] - 1); other[b] += child == $(at[b] + 2 - copy[b]) } }
      END { for (b = 1; b <= n; b++) { print s[b], e[b], same[b] / sites[b], other[b] / sites[b]
            if (same[b] / sites[b] < 0.85 || same[b] - other[b] < 0.2 * sites[b]) bad = 1 }
        exit bad || n != 17 }' blocks - | tee match
}
