---
name: hosting
description: What traps govern JBrowse's hosted assets and demo data — the jbrowse.org bucket and CloudFront, the figure store, hosted genomes and PIF tiers, plugins served off jbrowse.org, datasets whose limits read as bugs? Read before uploading, citing a hosted URL, or swapping a dataset.
audience: internal
kind: operations
---

# Hosted assets and how they are published

## Bucket and CDN

Origin `s3://jbrowse.org`, fronted by CloudFront `E13LGELJOT4GQO`.

- **The distribution keys through the cache policy
  `jbrowse-org-cors-all-querystrings`** (`42ae4ec5-e759-43d8-be2a-b014f56a82cd`):
  all query strings, the `Origin` and `Access-Control-Request-*` headers, no
  cookies, TTL 0/86400/31536000, plus Brotli, which CloudFront serves only
  through a cache policy. `HttpVersion` is `http2and3`. To roll back,
  `update-distribution` with `DefaultCacheBehavior.ForwardedValues` holding that
  key and those TTLs, no `CachePolicyId`, and `HttpVersion` `http2`.
- **Run CloudFront commands as `uvx --from awscli aws cloudfront …`**: an old aws
  CLI's `get-distribution-config` can drop newer fields.
- **An rclone upload of a key the bucket has never held** needs `rclone copyto
  --s3-no-check-bucket`.
- **CloudFront allows 15 wildcard invalidations in progress**, so a bulk upload
  invalidates exact paths.

**An upload is not a publish.** The plain URL keeps serving the cached object, so
the app and the screenshot generator load the old config silently.
`scripts/deploy-demo.sh` invalidates after copying; wait for the plain URL to
reflect the change before regenerating anything that reads it.

## genomes.jbrowse.org

- **It serves only the catalog site**, through its own distribution
  (`E12EBG02P68TDO`, TTLs 0, the legacy settings), and shares one origin with
  staging: a t2.nano EC2 nginx box. Home page answering while `/ucsc/<db>/`,
  `/accession/…` and `/robots.txt` 504 after 30 s means the origin hung;
  jb2hubs' `DEVELOPERS.md` "Origin server" has how to reach, diagnose and
  reboot it (check `/proc/cmdline` still carries `kho=off` first).
- **Its pages launch main.** `/ucsc/<db>/` and `/accession/<GCF>/` link
  `https://jbrowse.org/code/jb2/main/?config=<hub config>`, which push.yml's
  "Build and deploy jbrowse-web to S3" job rewrites ~20 min after each push to
  main (a newer push cancels a pending run, so watch the newest main run). A
  rendering fix reaches the portal on push; capture the hub with
  `products/jbrowse-capture/esm/bin.js --instance
  https://jbrowse.org/code/jb2/main/ --hub <db|accession>`, once before the
  deploy for a free "before". A hub's GFF3 track is position-sorted and
  tabix-windowed (the GenArk SARS-CoV-2 GFF is in
  `plugins/gff3/src/test_data/`).

## Figure and media stores

`website/static/img/`, `website/static/media/` and `products/jbrowse-img`'s
`img/` are gitignored, tracked by `figures.lock` and `media.lock`. Bytes
live at `s3://jbrowse.org/jb2-figures/<name>.<sha256[0:12]>.<ext>`; git tracks
`figures.lock`. CLI: `website/scripts/figures.ts` (`pnpm figures`, `:pull`,
`:push`). **Keep every object in the store, orphans included**: URLs get pasted
into issues and papers. There is deliberately no `gc`.

- **A plain `pull` installs missing figures and replaces one whose bytes on
  disk are themselves in the store (left by another commit); it keeps bytes the
  store lacks. `pull --force` discards those too**, which in a shared primary
  are other sessions' unpublished figures. Use a plain `pull` there, including
  to refresh the primary after a worktree publish (pre-push's "figures on disk
  differ from figures.lock").
- **Fetch an older figure by its `figures.lock` hash** from the URL above;
  `git show <ref>:figures.lock` reaches past the current lock.
- **Publish with `push --exact --filter <names>`**, from the worktree root when
  in a worktree: `--all` rewrites both locks from whatever is on disk, another
  agent's files included. Publish only what moved. When main moved a
  figure after your base, main's line wins in the `figures.lock` merge.
- **Delete a file the manifest stopped naming**: `pull` never prunes, so a push
  publishes it back.
- **To retire a figure, drop its lock line in the same commit and delete the PNG
  last** (`push --allow-deletions`): where `static/img` is linked across
  worktrees, another agent's `pull` restores a file removed early.

## Hosted genomes and the launch surface

- **UCSC files are read from `genome-browser.s3.amazonaws.com`, never
  `hgdownload.soe.ucsc.edu`.** The bucket is UCSC's own copy of its download
  server, under the same paths (spelled `goldenPath`; S3 minds the case) and
  refreshed monthly. hgdownload stops answering a machine for hours after a burst,
  and a figure sweep is one: it blocked ada and lambda in December 2026. If it
  refuses a machine, do not go on from another. `scripts/check-ucsc-mirror.ts`
  fails on a new hgdownload url, and asks the bucket daily whether it still serves
  what we name. A hub.txt stays on hgdownload: the bucket spells its description
  pages with `.html`, so About track 404s.
- **A rebuilt UCSC aggregate index (`jbrowse.org/ucsc/<asm>/trix/`) ships only
  once FANCS and BRCA search clean.** The CLI indexes each GFF3 value on the
  feature that owns it (hg38 FANCS 369 records to 2); a build from a CLI older
  than 5.0.0-beta.20 brings the transcript-repeated synonyms back.
  `products/jbrowse-web/browser-tests/suites/text-search-hg38.ts` asserts both.
- **`latest` and a bare `jbrowse create` are the release; `main` is main.**
  `jbrowse create <dir>` installs the newest release of the CLI's major and
  `https://jbrowse.org/code/jb2/latest/` is the release (`release.yml`);
  `https://jbrowse.org/code/jb2/main/` is main (`push.yml`,
  whose run on `next` deploys it; another ref goes to `code/jb2/<ref>`), and `jbrowse create --branch <name>` (`--nightly` is main)
  fetches `code/jb2/<name>/jbrowse-web-<name>.zip`. A portal or capture showing
  an unshipped feature on `latest` renders it missing, which reads as broken.
  For unpushed work, bundle a local `products/jbrowse-web/build`.

## Docs of past majors

`https://jbrowse.org/archive/jb2/<major>/docs/` holds each past major's docs at
its last release. `node website/scripts/build-docs-archive.ts --deploy` rebuilds
and uploads them from the tags listed in `website/src/lib/doc-versions.ts`,
which the docs sidebar's version menu also reads.

- They sit outside `/jb2` because its deploy deletes whatever the current site
  does not carry. The rest of `/archive` is retired demo data, so sync one
  `<major>` prefix at a time.
- Every page is `noindex`, so a search engine offers only the current docs.
  Blocking them in `robots.txt` instead would hide that tag from the crawler.
- **Archive the outgoing major when main moves to the next one's first
  prerelease**, since the site deploys from main and the app's `?v=` links offer
  a reader only the versions in the list. Deploy the archive before the site, or
  the menu links to a page that is not there.
- **v5 needs its own site as the renderer.** The script renders with v4.3.1's,
  which does not know `<Video>`, `<Tour>` or the tagged fences, and v5's figures
  come from the store (`figures:pull`), not the tag.

## Hosted PIFs and the coarse tier

- **A file with no `#pif` header predates the coarse CIGAR.** Its coarse rows lack
  the `cr:Z:` tag (ADR-104) and draw as plain ribbons. Header version 2 adds the
  `pi:i:` id a selection holds across the tier switch. A JBrowse older than the
  coarse CIGAR draws a rebuilt file's coarse rows as single straight ribbons, so a
  hub serving such clients builds with `--no-coarse`.
- **The coarse tier never engages for a bacterial genome**: it serves only past
  `coarseBpPerPxThreshold`. `hs1_chrY_self` is `--no-coarse` by design, and a PAF
  with no CIGAR builds `--no-coarse` too (the coarse tier would repeat the fine one).
- **A PIF regen of a version-1 file is never pixel-neutral**: coarse rows shift
  every fine row's byte offset, so `syntenyId`/`uniqueId` change and dense figures
  move in ribbon overlap order.

## Plugins served off jbrowse.org, not npm

- **blat**'s `plugins/jbrowse-plugin-blat/dist/v1/…umd.production.min.js` is
  frozen: hub configs named it until the plugin store hosted the plugin, and
  configs published then still do. Nothing republishes it; the plugin
  (GMOD/jbrowse-plugin-blat) releases through the store's `latest/` path like
  the other hub plugins.

## Demo assets drift from their build scripts

`jbrowse.org/demos/<topic>/` files are uploaded by hand, so a tutorial, its build
script and its `website/scripts/specs/*.ts` can describe different data with
nothing failing. Auditing one: `curl -I` every hosted URL the doc and spec name,
then check the data matches the prose.

## Third-party mirrors, and what a bucket listing does not prove

**A key in the listing is not a file.** Some keys have size 0 (the whole
`20201028_3202_phased` release, two `.crai`), and a mapping that only asked whether
the key existed repointed a working track at an empty object. Require a nonzero
`<Size>`; `aws s3 ls --no-sign-request --recursive` gives both in one pass.

- **UCSC GenArk renames hub files in place under the same accession** (the NHGRI
  apes' `*-v2.0_pri.*` became `*-v2.1_pri.*`), so a config that
  copied hub URIs 404s silently; in MultiWaySyntenyDisplay a lane whose gene
  track 404s draws tan boxes and reads as a rendering change. `curl -I` the URIs
  and list the hub directory for a renamed sibling.
- **`tutorial-hosts.yml` asks daily whether each server the tutorials download
  from answers** (`scripts/check-tutorial-hosts.ts`), and writes those that do
  not to `demos/tutorial-status/hosts.json`. A tutorial shows a note after three
  missed checks. The run is red once a server has been gone 30 days: copy its
  files with `mirror_tutorial_third_party_files.sh`, or retire the page.

## A saved Desktop session follows a moved file only if it is listed

A Desktop session keeps its own copy of every address, so correcting a config
does not reach it. `demos/moved-files.json` does: each v5 install reads it at
launch and opens sessions through it (ADR-308,
`products/jbrowse-desktop/src/components/StartScreen/movedFiles.ts`).

- **When a host closes or a file we name moves**, add
  `{ "from": "<old>", "to": "<new>" }`, commit, and run
  `scripts/deploy-demo.sh moved-files.json`. `from` is the start of an address: a
  whole host or folder ends in `/`, and the longest match wins, so one file can
  differ from its host.
- **`http://` and another spelling of the host each need an entry**, since
  `from` is compared as text.
- **A mistake is saved into every session opened under it**, and correcting the
  entry does not bring those back. Before deploying, run `movedFiles.test.ts` and
  ask for a few of the new addresses.
- **Keep every entry.** A session last opened years ago still names the old
  address. When a file moves again, point its old entry at the newest address,
  since each address is moved once. The exception is a file that returns to its
  old host: drop the old entry, or the two swap it at every opening.
- **List a host only once it is dead for everyone**, then list whatever survives,
  one entry per file if need be. hgdownload to UCSC's bucket is not a move while
  hgdownload answers: the bucket lacks some of its files.
- **Another kind of entry needs its own key beside `moved`.** v5.0.0 applies any
  entry with a `from` and a `to`, whatever else it holds.
- **Never change the url or the shape**: v5.0.0 reads them for good.

## Demo data

Each demo's `README.txt` or build script holds provenance. What those do not say:

**Limits that look like bugs**

- Most `test_data/volvox` fixtures are ctgA-only. Both contigs:
  `posneg_rw{1..4}.bw`, `v{1..4}.cram.bw`.
- A sliced BAM fades at its cut edge and looks like coverage, so cut each region
  wider than every window that shows it.
- A `-` strand chain stores query coordinates in reverse-complement space.
- A `plink --maf` floor decides what an LD panel can say (both Anopheles 2La panels
  use 0.2, above Gabon's inverted arrangement, 5 of 138 haplotypes).
- The T2T apes Cactus chains are unnetted and nest: count CIGAR-aligned bases.
- `maf2bed --summary` needs v0.6.0.
- FinnGen R12 has no CORS: slice with remote `tabix -h`, then `bgzip`.
- The v2.1 HPRC MAF gives a haplotype one row per copy. Read v2.1, not v2.0.

**Format traps**

- Compare `.fai` lengths before translating names between two builds.
- jcvi MCScan rows are anchored on one genome; OrthoFinder is the all-vs-all
  producer. Use jcvi's `--key=ID`.
- Filter organelles and strand `?` before gffread, which exits with an empty CDS
  file.
- `hprc465vsgrch38.aln.paf.gz` is a star, and `hprc25272.aln.paf.gz` holds about
  one pair in five. Use `pgbi.vcf.gz` for an HPRC SV matrix: `wave.vcf.gz`'s
  `LV==0` blanks HLA-DRB5.
- `taffy view -r` past a contig's end writes an empty MAF and exits 0.
- Dog10K is canFam4 and any dog coordinate from a paper canFam3.1. Haplotype rows
  are 1-based.
- Two hosted HPRC configs come from two repos (`demos/hprc` here,
  `pangenome/hprc-grch38` from jb2hubs), and nothing watches a third-party URL in
  `demos/*/config.json`.
