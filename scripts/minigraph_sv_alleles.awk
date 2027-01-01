# Name the alleles of a minigraph callset <DEL> and <INS>.
#
# `merge2vcf` writes every alternate allele as <X:1>, <X:2>... and states the
# lengths apart, in INFO/ALEN, the reference's first. Here an allele shorter
# than the reference's becomes <DEL> and a longer one <INS>, the names the VCF
# spec reserves, and SVLEN holds the difference. An allele of the reference's
# own length keeps its <X:n>.
#
# Usage: awk -f minigraph_sv_alleles.awk in.vcf > out.vcf

BEGIN { FS = OFS = "\t" }

/^##ALT=<ID=X:/ { next }

/^#CHROM/ {
  print "##ALT=<ID=DEL,Description=\"Shorter than the reference allele\">"
  print "##ALT=<ID=INS,Description=\"Longer than the reference allele\">"
  print "##INFO=<ID=SVLEN,Number=A,Type=Integer,Description=\"Length of each allele less the reference allele's\">"
}

/^#/ { print; next }

{
  if (!match($8, /ALEN=[^;]*/)) {
    print "error: no ALEN at " $1 ":" $2 > "/dev/stderr"
    exit 1
  }
  split(substr($8, RSTART + 5, RLENGTH - 5), len, ",")
  n = split($5, alt, ",")
  alts = svlen = ""
  for (i = 1; i <= n; i++) {
    d = len[i + 1] - len[1]
    sep = i > 1 ? "," : ""
    alts = alts sep (d < 0 ? "<DEL>" : d > 0 ? "<INS>" : alt[i])
    svlen = svlen sep d
  }
  $5 = alts
  $8 = $8 ";SVLEN=" svlen
  print
}
