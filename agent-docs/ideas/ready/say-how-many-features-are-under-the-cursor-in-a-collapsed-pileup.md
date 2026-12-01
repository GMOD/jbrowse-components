---
name: say-how-many-features-are-under-the-cursor-in-a-collapsed-pileup
description: the count is already in hand at hit time — the flatbush search returns every match before `topmostMatch` picks one, so a tooltip line is probably the whole job
---

# Say how many features are under the cursor in a collapsed pileup

The density collapse pins sub-pixel marks to row 0 and
`performMultiRegionHitDetection` resolves the topmost, so the rest fade but cannot
be inspected. The flatbush search returns every match before `topmostMatch` picks,
so a tooltip "+3 more here" is the job. A click-to-list is a separate decision.
