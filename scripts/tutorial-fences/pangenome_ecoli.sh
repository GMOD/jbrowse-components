# shellcheck shell=bash
# The commands of tutorials/pangenome_ecoli.md, on 160 kb of its five strains,
# with 20 kb of IAI39 turned around for odgi untangle to find

ECOLI=https://jbrowse.org/demos/ecoli_pangenome

check_pggb() {
  containers
  npm_tools @jbrowse/cli@next
  ecoli_strains
  cp K12.fa chr.fa

  run_fence 'samtools faidx all.fa.gz'
  [ "$(cut -f1 all.fa.gz.fai | paste -sd,)" = 'K12#1#chr,Sakai#1#chr,CFT073#1#chr,NCTC86#1#chr,IAI39#1#chr' ]
  run_fence 'in_pggb pggb -i'
  # the later commands use the wrapper and the variable this one sets
  # shellcheck source=/dev/null
  source <(sed '/^# -n/,$d' "$(fence 'in_pggb pggb -i')")
  export -f in_pggb
  og=$(ls pggb/*.smooth.final.og)
  export og

  run_fence 'jbrowse make-pif ecoli_pggb_ava.paf'
  [ -s ecoli_pggb_ava.pif.gz.csi ]
  # wfmash aligned every pair of strains
  [ "$(awk '{ print ($1 < $6 ? $1 " " $6 : $6 " " $1) }' ecoli_pggb_ava.paf | sort -u | wc -l)" = 10 ]

  run_fence '> ecoli_pggb_depth.bedgraph'
  run_fence 'odgi pav -i'
  # the whole genomes' published tracks, away from the cut ends
  for track in depth pav_Sakai pav_CFT073 pav_NCTC86; do
    paste <(bigWigToBedGraph -chrom=chr -start=10000 -end=150000 "ecoli_pggb_$track.bw" stdout | wide) \
      <(bigWigToBedGraph -chrom=chr -start=550000 -end=690000 "$ECOLI/ecoli_pggb_$track.bw" stdout | wide) >"$track.both"
    awk -v t="$track" '{ n++; d = $1 - $2; if (d < 0.15 && d > -0.15) same++ }
      END { print t, n, same / n; exit !(n == 280 && same / n > 0.9) }' "$track.both"
  done

  # this graph under Cactus's name for K12, in the Cactus image's odgi format
  mkdir -p mc
  sed 's/K12#1#chr/K12#0#chr/' pggb/*.smooth.final.gfa >mc/ecoli.full.gfa
  docker run --rm -u "$(id -u):$(id -g)" -w /data -v "$PWD":/data \
    quay.io/comparative-genomics-toolkit/cactus:v4.0.0 \
    odgi build -g /data/mc/ecoli.full.gfa -o /data/mc/ecoli.full.og
  run_fence 'mc/ecoli.full.og'
  cmp ecoli_cactus_depth.bedgraph ecoli_pggb_depth.bedgraph

  run_fence 'odgi untangle -i'
  # IAI39 is reversed on the turned stretch, and no strain is anywhere else
  reversed='{ if ($1 != "IAI39#1#chr" || $3 < 98000 || $4 > 122000) bad = 1; n += $4 - $3 }
    END { print n; exit bad || n < 14000 }'
  awk '$5 == "-"' ecoli_pggb_untangle.paf | awk "$reversed"

  run_fence 'untangle_to_bed.py ecoli_pggb_untangle.paf'
  [ "$(tabix ecoli_pggb_untangle_rows.bed.gz chr:1-160000 | wc -l)" = "$(wc -l <ecoli_pggb_untangle.paf)" ]
  tabix ecoli_pggb_untangle_rows.bed.gz chr:90000-106000 | grep -cP '\t-\t'

  run_fence 'bcftools annotate --rename-chrs'
  # every REF allele is K12's own sequence
  bcftools norm -c e -f chr.fa ecoli_pggb.vcf.gz >normalized.vcf
  [ "$(grep -vc '^#' normalized.vcf)" -gt 1000 ]
  [ "$(bcftools query -l ecoli_pggb.vcf.gz | paste -sd,)" = CFT073,IAI39,NCTC86,Sakai ]
  bcftools view -H -r chr:1-160000 ecoli_pggb.vcf.gz | grep -c .

  run_fence 'python3 reroot_maf.py'
  run_fence 'python3 maf_to_bed.py'
  # each row of a block is the strain's own bases at the place it names
  zcat ecoli_pggb.maf.bed.gz >blocks
  python3 - <<'PY'
import subprocess
genome = {}
for line in subprocess.run(["bgzip", "-dc", "all.fa.gz"], capture_output=True, text=True).stdout.split(">")[1:]:
    head, *seq = line.split("\n")
    genome[head.split("#")[0]] = "".join(seq).upper()
flip = str.maketrans("ACGTN", "TGCAN")
turned = {s: g.translate(flip)[::-1] for s, g in genome.items()}
covered, strands, rows = 0, set(), 0
for line in open("blocks"):
    chrom, start, end, *_, entries = line.rstrip("\n").split("\t")
    for entry in entries.split(","):
        name, at, size, strand, _, seq = entry.split(":")
        strain, at = name.split(".")[0], int(at)
        bases = seq.replace("-", "").upper()
        whole = genome if strand in "+1" else turned
        assert whole[strain][at:at + int(size)] == bases, (line[:80], entry[:80])
        rows += 1
        strands.add((strain, strand))
    covered += int(end) - int(start)
print(rows, covered, sorted(strands))
assert covered > 159000 and len(strands) > 5
PY
  run_fence 'odgi similarity -i'
  [ "$(grep -oE '[A-Z][A-Za-z0-9]+' ecoli_pggb.nh | sort | paste -sd,)" = CFT073,IAI39,K12,NCTC86,Sakai ]
  run_fence '--walks --refs K12 -o ecoli_pggb'
  haplotypes ecoli_pggb.K12.walks.gz CFT073,IAI39,NCTC86,Sakai
  tabix ecoli_pggb.fold50.graph.bed.gz 'K12#1#chr:1-160000' | grep -c .
}

# a bedGraph as one value for each 500 bp
wide() {
  awk '{ for (p = $2; p < $3; p += 500) print $4 }'
}
