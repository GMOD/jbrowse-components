---
name: remove-test-data-tbi-kept-beside-its-csi
description: "Commit 0dff85a30d kept test_data's old `.tbi` beside each new `.csi` until the deployed docs read the `.csi`, which they do: the 26 outside `test_data/volvox` can be removed."
---

# Remove test_data's kept .tbi beside their .csi

The six deployed tutorials (dog10k_lof, dog10k_svs, dog10k_selection,
local_ancestry, pangenome_cattle, alu_age) carry `"csi": true` on every fence that
names one of these files, read on 2026-12-01, and nothing in the tree reads the
`.tbi`. **Recommended: `git rm` every `.tbi` in `test_data` with a `.csi` beside
it, except `test_data/volvox`'s, before 5.0.0.** A fence someone copied from the
old pages then 404s on its index.
