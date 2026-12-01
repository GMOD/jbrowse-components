---
name: frozen-docs-per-major-live-under-jb2-versions
description: Live /jb2/docs/ deploys from main, so a user on v4.x reads v5-beta docs for config keys and plugin APIs their version lacks; each outgoing major could freeze under /jb2/versions/vN.x/.
---

# Frozen docs per major live under /jb2/versions/

`/jb2/docs/` builds from `main`, so a 4.3.0 user reads v5 docs. Keep one docs
line per major: `/jb2/` is current, and each outgoing major freezes at its last
stable tag under `https://jbrowse.org/jb2/versions/v4.x/`. Minors get no copy;
only `v4.3.0` of the 4.x tags is an Astro site. A subdomain costs a certificate,
a distribution and a routing function per major.

## Design

- **Protect the archive from the main sync first.** The sync deletes what `dist/`
  lacks and the bucket has no versioning. `website/rclone-filter.txt` holding
  `- /versions/v[0-9]*.x/**`, passed as `--filter-from` in `deploy.sh` and
  `update-docs.yml`. Never exclude `/versions/**`: an excluded path is skipped
  both ways and `versions/index.html` would not upload. Dry-run the glob. A
  branch with an old `deploy.sh` still wipes it, so the archive workflow stays
  re-runnable.
- **Archive mode** (an env var): `noindex,follow` and no canonical, analytics
  off, and a banner linking to current docs and `/jb2/versions/`. `robots.txt`
  cannot help (root only).
- **`/jb2/versions/`** is generated from a list in `website/src/lib/`; nothing
  inside a frozen build lists versions, or it goes stale.
- **Build from a `docs-4.x` branch off `v4.3.0`**, which hardcodes
  `BASE = '/jb2'`: the base patch, `/jb2/…` stripped from `gallery.md` and
  `demos.md`, `code/jb2/latest/` and `main/` links rewritten to
  `code/jb2/v4.3.0/`, archive mode backported. Measured 2026-10-10: 43 s, 41 MB,
  443 pages, images and pagefind work under a prefix.
- **`archive-docs.yml`** (`ref`, `prefix`): refuse a prefix the filter would not
  protect, sync, invalidate, curl for 200. Plus a weekly probe.
- **Keep every major's schema** under `static/schema/`: `$schema` URLs are in
  user configs and the sync deletes what a later site stops shipping.

First move: land the filter, deploy once, then archive. The other order deletes
it.

## Calls, each with its default

- URL spelling `/jb2/versions/v4.x/`; archive v4 ahead of 5.0.0: yes; blog kept
  (dropping it saves 4.3 MB); analytics off; noindex on `/jb2-staging/`: yes.
- **Test data in release builds before 5.0.0**: 20 of 38 docs configs 404 on
  `v4.3.0`, so a `v5.x` archive needs it or accepts dead demo links.

Not doing: v1–v3 (three workarounds to build v3.7.0), a copy per minor. Later:
in-app docs links through one helper that appends `?v=<version>`.
