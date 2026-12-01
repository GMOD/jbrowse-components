---
name: cut-webgl2-contexts-per-display
description: the 16-context ceiling is measured and one 17-track view crosses it — but the two routings that landed since, WebGPU first and Canvas2D for software rasterizers, may have emptied the population this would serve, and the analytics bit that says so has not been read
---

# Cut WebGL2 contexts per display

The ceiling is 16 live contexts and one LGV with 17 GPU tracks crosses it
([ARCHITECTURAL_LIMITS](../../reference/ARCHITECTURAL_LIMITS.md),
[ARCHITECTURAL_LIMITS](../../reference/ARCHITECTURAL_LIMITS.md)), so track-level
mount/release, or sharing a context across displays, would be worth building.
Contexts also cost each repeat visit: an 11-track volvox session on a UHD 630 opens
12 and links 52 programs (131 ms in `getContext`, 120-310 ms of shader waits), since
BAM, CRAM and SV tracks compile the same ones; WebGPU built 27 on one device
(`measure-load-latency.ts "--only=11 tracks" --warm`).

**Re-measure the population first.** What is left is hardware GL with no WebGPU and
17+ tracks: WebGPU builds no such context and software rasterizers take Canvas2D,
which is ~2x worse for this group. Read the analytics `software-rendering` bit.
