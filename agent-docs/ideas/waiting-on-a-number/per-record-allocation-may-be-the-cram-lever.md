---
name: per-record-allocation-may-be-the-cram-lever
description: A deep CRAM render spends 12% of the RPC worker in GC while the slice workers starve; one feature object per record is the suspect, and a CRAM allocation profile has to confirm it before anyone goes columnar.
---

# Per-record allocation may be the CRAM lever

On a 1000x short-read render the slice workers starve and the RPC worker spends 12%
(724 ms) in GC ([BAM_STACK_INTEGRATION](../../reference/BAM_STACK_INTEGRATION.md)).
The hypothesis, unmeasured: one `CramSlightlyLazyFeature` per record (153,677).
`@gmod/cram` is columnar inside and stops one layer short of us, so the fix would
be columnar to the renderer. First a CRAM allocation profile of that render.
