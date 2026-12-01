---
name: alignments-still-repacks-every-row-instanced-pass-on-the-main-thread
description: An alignments relayout still repacks every row-instanced pass on the main thread, though Y is mostly the only field that changes. Nobody has profiled the cost, and every fix reaches the HALs or shaders.
---

# Alignments still repacks every row-instanced pass on the main thread

A relayout (sort, row height, new fetch) packs read, gap, mismatch, insertion,
clip, modification and per-base passes from scratch, though Y is the only
layout-dependent field. Layout stays on the main thread (ADR-053); the pack is
separable:

- **Worker packs with y = 0 and the main thread patches the Y lane.** No shader or
  HAL change; mutates a worker-owned buffer, so the upload memo needs a
  layout-generation token.
- **Y as a second instance buffer**: multi-buffer support in both HALs.
- **Y as an indirection** through a per-read table (`rowTable.slang`, ADR-165);
  ADR-211 declined it for variant cells at 25-115 ms a gesture.

**Measure first**, at a deep pileup with per-base quality on: `packReadSegments` is
0.63 ms for 60k segments, so the read pass justifies none; the per-base passes and
the upload are unmeasured. Reusing HAL buffers was declined
([GPU_RENDERING](../../reference/GPU_RENDERING.md)).
