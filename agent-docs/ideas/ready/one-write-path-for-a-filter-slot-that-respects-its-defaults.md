---
name: one-write-path-for-a-filter-slot-that-respects-its-defaults
description: TrackModifiers writes a filter by field through an alignments-only path (`setFilterFields`, `writtenFilter`) because only that slot declares defaults; a core `writeFilterFields` reading the slot's declared defaults would serve every display's `filter`.
---

# One write path for a filter slot that respects its defaults

Session specs write a display's `filter` as predicates by field
(`TrackModifiers/index.ts`). The alignments filter declares defaults
(`fieldPredicateList({ defaults })`), so writing one field must keep the
defaults of the others, which `setFilterFields` and `writtenFilter` do for
alignments alone. A core `writeFilterFields(slot, fields)` that reads the
slot's declared defaults would do it for every display with a `filter`, and
retire the alignments-only path.
