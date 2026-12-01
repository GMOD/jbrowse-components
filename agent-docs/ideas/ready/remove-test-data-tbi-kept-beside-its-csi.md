---
name: remove-test-data-tbi-kept-beside-its-csi
description: Commit 0dff85a30d kept test_data's old `.tbi` beside each new `.csi` so the deployed docs could still read them; once the docs site serves the CSI fences, `git rm` those `.tbi`.
---

# Remove test_data's kept .tbi beside their .csi

Commit 0dff85a30d kept each old `.tbi` beside its new `.csi`
(`git show --name-only`: `test_data/alu_age/`, `test_data/dog10k/`,
`test_data/graphgenomeview/omia_cattle_variants.gff3.gz.tbi`), because deployed
tutorials (dog10k_lof, dog10k_svs, dog10k_selection, local_ancestry,
pangenome_cattle, alu_age) read them. Fetch each page from `jbrowse.org/jb2/docs/`
and check its fences carry `"csi": true`; when all do, `git rm` those `.tbi` and
grep the tree for each name. `test_data/volvox` keeps its `.tbi` on purpose.
