# shellcheck shell=bash
# The commands of tutorials/sv_callset_review.md, on the page's COLO829 callset

# Two stand-ins ahead of the real commands on PATH: jb2export draws the first
# three records, by the page's own --limit, and `npx serve`, which never exits,
# is stopped once it has served the page
stand_ins() {
  local jb2export npx
  jb2export=$(command -v jb2export)
  npx=$(command -v npx)
  mkdir bin
  cat >bin/jb2export <<SH
#!/usr/bin/env bash
exec "$jb2export" "\$@" --limit 3
SH
  cat >bin/npx <<SH
#!/usr/bin/env bash
export PORT=$((20000 + RANDOM % 10000))
timeout 60 "$npx" --yes "\$@" &
until curl -fsSL "localhost:\$PORT" -o served.html; do
  kill -0 \$! || exit 1
  sleep 1
done
kill \$!
SH
  chmod +x bin/*
}

check_review() {
  npm_tools @jbrowse/img@next
  local path=$PATH
  stand_ins
  export PATH=$PWD/bin:$PATH
  run_fence 'git clone'
  run_fence '--outDir reads --flank 600'
  [ "$(find reads -name '*.png' -size +20k | wc -l)" = 3 ]
  [ "$(tail -n +2 reads/manifest.tsv | wc -l)" = 3 ]
  run_fence 'make-portal.mjs'
  cmp served.html portal/index.html
  tail -n +2 reads/manifest.tsv | cut -f1 | while read -r image; do
    grep -qF "$image" served.html
  done

  # the callset's own caller filtered some records out
  export PATH=$path
  cp COLO829.somatic-sv.vcf.gz calls.vcf.gz
  mkdir your
  curl -fsS https://jbrowse.org/demos/cancer_sv/config.json -o your/config.json
  run_fence '--passOnly --dryRun' \
    's/<assemblyName>/hg38/; s/<tumorTrackId>/COLO829_tumor_ont/; s/<normalTrackId>/COLO829BL_normal_ont/'
  # an image takes a record's name, and two breakends of one junction share one
  zcat calls.vcf.gz | awk -F'\t' '!/^#/ && $7 == "PASS" { print $1 ":" $2 }' >pass
  [ "$(grep -c '\.png' printed)" -gt 50 ]
  [ "$(grep -c '\.png' printed)" -le "$(wc -l <pass)" ]
  grep -q '_i_3\.png' printed
  # a record its caller found too small
  if grep -q '_i_6\.png' printed; then
    return 1
  fi
}
