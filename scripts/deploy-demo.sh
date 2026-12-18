#!/usr/bin/env bash
# Upload a file to the jbrowse.org demos area and invalidate the CloudFront
# cache for its path, in one step.
#
# Uploading with `aws s3 cp` alone is not enough: CloudFront (distribution
# E13LGELJOT4GQO, which fronts jbrowse.org / www.jbrowse.org) keeps serving the
# previously-cached object for hours, so the app and the screenshot generator
# load the *old* file — e.g. a synteny demo errors with "Could not resolve
# identifier <newTrackId>" because the cached config predates the new track.
# Invalidating the exact path right after upload avoids that footgun.
#
# Replacing an object whose SIZE changed is broken for about a minute after the
# invalidation, rather than merely stale: edges serve byte ranges of the old
# object against the new one, so a range-requested format tears. samtools calls
# that "[E::bgzf_read] Read block operation failed", which reads like a corrupt
# upload and is not one -- re-check before re-uploading. Wait for a real query
# to succeed:
#
#   until samtools view -c <url> <region> >/dev/null 2>&1; do sleep 20; done
#
# A config that has a checked-in copy under demos/ must be deployed FROM that
# copy. Uploading a config assembled in a scratch directory is how
# ecoli_pangenome lost its `ecoli_ava` track: nothing in review saw the
# deletion, and the bucket has no versioning to restore from. Edit
# demos/<path>, commit, then deploy. DEPLOY_DEMO_ALLOW_UNTRACKED=1 overrides,
# for a one-off asset that genuinely has no repo copy.
#
# A DIRECTORY uploads whole, with one invalidation over its prefix: a built
# page and the images beside it (a review portal is an index.html and one PNG
# per record) is one deploy, where a file at a time is an invalidation per image.
# Nothing under the prefix is deleted, so a file the new build no longer names
# stays reachable by its own URL.
#
# A file skips the invalidation when its key was not in the bucket before this
# upload, since no edge can hold a copy of it (an edge caches a 404 for ten
# seconds at most), or when the key was already uploaded no-cache. One-file
# uploads of new data and re-uploads of configs were most of the
# distribution's ~800 paid demo invalidation paths a month.
#
# Usage: scripts/deploy-demo.sh <local-file-or-dir> <demos-relative-path>
#   scripts/deploy-demo.sh demos/grape_peach_cacao/config.json grape_peach_cacao/config.json
#   scripts/deploy-demo.sh grape_peach_cacao/config.json    # same, path inferred
#   scripts/deploy-demo.sh ~/portal colo829_review          # a directory
set -euo pipefail

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo "usage: $0 [<local-file>] <demos-relative-path>" >&2
  echo "  e.g. $0 grape_peach_cacao/config.json" >&2
  exit 1
fi

repo_root="$(cd "$(dirname "$0")/.." && pwd)"

if [ "$#" -eq 1 ]; then
  demo_path="$1"
  local_file="$repo_root/demos/$demo_path"
  if [ ! -f "$local_file" ]; then
    echo "no repo copy at demos/$demo_path — pass the local file explicitly" >&2
    exit 1
  fi
else
  local_file="$1"
  demo_path="$2"
fi

tracked="$repo_root/demos/$demo_path"
if [ -f "$tracked" ] && ! cmp -s "$local_file" "$tracked"; then
  echo "refusing: $local_file differs from the checked-in demos/$demo_path" >&2
  echo "  edit and commit demos/$demo_path, then deploy that — or set" >&2
  echo "  DEPLOY_DEMO_ALLOW_UNTRACKED=1 to override." >&2
  [ "${DEPLOY_DEMO_ALLOW_UNTRACKED:-}" = "1" ] || exit 1
  echo "  DEPLOY_DEMO_ALLOW_UNTRACKED=1 set, continuing" >&2
fi

distribution_id="E13LGELJOT4GQO" # jbrowse.org / www.jbrowse.org

if [ -d "$local_file" ]; then
  prefix="demos/${demo_path%/}"
  if [ -e "$repo_root/$prefix" ]; then
    echo "refusing: $prefix is checked in, so deploy its files one at a time" >&2
    exit 1
  fi
  echo "Uploading $local_file/ -> s3://jbrowse.org/$prefix/"
  aws s3 sync "$local_file" "s3://jbrowse.org/$prefix/" --only-show-errors
  echo "Invalidating CloudFront /$prefix/*"
  aws cloudfront create-invalidation \
    --distribution-id "$distribution_id" \
    --paths "/$prefix/*" \
    --query 'Invalidation.{Id:Id,Status:Status}' \
    --output table
  exit 0
fi
s3_key="demos/${demo_path}"

# Configs and pages go up no-cache: an edge revalidates them on each request,
# so replacing one later needs no invalidation. Data files keep CloudFront's
# default day-long caching, which their range requests want.
upload_args=()
case "$s3_key" in
  *.json) upload_args=(--content-type application/json --cache-control no-cache) ;;
  *.html | *.txt | *.tsv) upload_args=(--cache-control no-cache) ;;
esac

# What the key holds now decides whether an edge can be holding a stale copy.
cached=1
if head_out=$(aws s3api head-object --bucket jbrowse.org --key "$s3_key" \
  --query CacheControl --output text 2>&1); then
  [ "$head_out" = no-cache ] && cached=0
else
  case "$head_out" in
    *"(404)"*) cached=0 ;;
    *) echo "could not check s3://jbrowse.org/$s3_key: $head_out" >&2 && exit 1 ;;
  esac
fi

echo "Uploading $local_file -> s3://jbrowse.org/$s3_key"
aws s3 cp "$local_file" "s3://jbrowse.org/$s3_key" ${upload_args[@]+"${upload_args[@]}"}

if [ "$cached" = 0 ]; then
  echo "New or no-cache key, nothing cached to invalidate"
  exit 0
fi

# `.../index.html` and the `.../` a browser actually asks for are two cache
# keys, so invalidating only the first leaves every visitor on the old page --
# a freshly deployed demo served a 13-hour-old index.html this way, while curl
# on the explicit filename showed the new one.
paths="/$s3_key"
case "$s3_key" in
  */index.html) paths="$paths /${s3_key%index.html}" ;;
esac

echo "Invalidating CloudFront $paths"
# shellcheck disable=SC2086
aws cloudfront create-invalidation \
  --distribution-id "$distribution_id" \
  --paths $paths \
  --query 'Invalidation.{Id:Id,Status:Status}' \
  --output table
