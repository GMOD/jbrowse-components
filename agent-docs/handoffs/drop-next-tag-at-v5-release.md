---
name: drop-next-tag-at-v5-release
description: Install commands on the site and in READMEs say @next while latest is v4; at the v5.0.0 release they must drop it, or @next keeps installing the last release candidate.
---

# Drop `@next` when v5.0.0 ships

The site and READMEs install `@jbrowse/*@next`, since `latest` is still v4.3.0.
`publish.yml` tags a stable release `latest` only, so after v5.0.0 `@next` keeps
installing the last release candidate. At that release, remove `@next` from the
install commands (`git grep '@jbrowse/[a-z0-9-]*@next'`), and reword the
"release candidate" sentences in `quickstart_web.md`,
`embedded_components.md`, `plotting_features.md`, `user_guides/desktop.md`,
`embed_linear_genome_view.md` and the `pangenome_*.md` tutorials. Also move
`lastStableVersion` in `website/src/config.ts`, which the download page shows
beside any later release candidate.
