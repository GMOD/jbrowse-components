---
status: Closed
summary: "`maxHeight` bounds pixels, not GPU instance count — no action"
---

# ADR-035: `maxHeight` bounds pixels, not GPU instance count — no action

## Context

`maxHeight` caps visible pileup rows and not uploaded GPU instances: an overflow
read takes a sentinel row (`readYs[i] = maxRows`, `sortLayout.ts`) below the
clipped content and is still packed, so buffers scale with fetched depth. The
proposed fix skipped instances on the sentinel row at pack time. It would be
safe: coverage is packed in the worker over every read, and hit testing never
reaches the sentinel row.

## Decision

No action.

- With default coloring the overflow is small: 2–3 MB of read instances at a
  50,000x amplicon, sub-megabyte in typical deep pileups.
- It reaches about 11 MB a region only in the per-base quality, per-base letter
  and modification color modes.
- GPU memory pressure here scales with width, track count and region count. The
  one GPU OOM on record was whole-chromosome coverage.
- It frees VRAM alone. The worker cannot know which reads overflow
  ([ADR-053](adr-053-alignments-layout-stays-on-the-main-thread.md)), so the
  source arrays and the packed buffer are allocated whole.
- An upload count that disagrees with a compacted buffer draws garbage.

## Revisit if

`hal.uploadBuffer` byte counts on a real session show pileup passes, not
coverage, dominating VRAM under a per-base mode. Then skip in those three
passes only, with a GPU-pack test on the count.
