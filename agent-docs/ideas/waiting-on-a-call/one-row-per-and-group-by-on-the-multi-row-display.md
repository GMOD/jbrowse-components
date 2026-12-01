---
name: one-row-per-and-group-by-on-the-multi-row-display
description: The multi-row display's track menu shows both "One row per" and "Group by" while wiggle says "Rows by", because the split is ADR-257's rows.field against ADR-247's bands; relabeling belongs to the rows grammar pass, not a label sweep.
---

# "One row per" and "Group by" on the multi-row display

The multi-row menu shows **One row per** (`rows.field`, ADR-257) and **Group by**
(a facet on a row attribute, bands, ADR-247), where wiggle says **Rows by**. They
are not one control, so renaming either hides the difference. The names follow
from the rows grammar pass: whether banding folds into `rows`, then one name per
setting across multi-row, wiggle and variant, applied with the tests that assert
the old labels. Until then leave all three.
