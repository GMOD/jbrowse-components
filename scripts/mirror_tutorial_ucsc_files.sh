#!/usr/bin/env bash
#
# Mirror the UCSC files ggjbrowse's R tutorials read onto jbrowse.org/demos/,
# so its CI, which knits the tutorials on every push, never fetches from
# hgdownload. Each is a verbatim copy, checked against UCSC's published md5.
#
# The hosted genome hubs keep their 2bits and GenArk sidecars on hgdownload on
# purpose (jb2hubs ADR 0003); these are a few files for two tutorials.
#
# Requires: curl, md5sum, aws (via scripts/deploy-demo.sh)
# Usage:    bash scripts/mirror_tutorial_ucsc_files.sh [workdir]
set -euo pipefail

ucsc=https://genome-browser.s3.amazonaws.com
tair10=$ucsc/hubs/GCF/000/001/735/GCF_000001735.4/bbi/GCF_000001735.4_TAIR10.1
# md5, source URL, path under jbrowse.org/demos/
files=(
  "8020820193575b2dd39ca4e52083bbce $ucsc/goldenPath/canFam4/bigZips/canFam4.2bit dog10k/canFam4.2bit"
  "b9d3b27575f07deef0e0fe41f0df5ff9 $tair10.ncbiRefSeq.bb bisulfite/GCF_000001735.4_TAIR10.1.ncbiRefSeq.bb"
  "2ef94c9635cca7a51404346b324efc40 $tair10.rmsk.bb bisulfite/GCF_000001735.4_TAIR10.1.rmsk.bb"
)

repo_root="$(cd "$(dirname "$0")/.." && pwd)"
work=${1:-$(mktemp -d)}
mkdir -p "$work"

for entry in "${files[@]}"; do
  read -r md5 src dest <<<"$entry"
  local_file="$work/$(basename "$dest")"
  curl -fsSL -o "$local_file" "$src"
  echo "$md5  $local_file" | md5sum -c -
  "$repo_root/scripts/deploy-demo.sh" "$local_file" "$dest"
done
