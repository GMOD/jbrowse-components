---
status: Proposed
summary: "Past one base per pixel a pileup mark draws opaque when at least 2 reads that are at least 25% of the depth carry it, and otherwise at the sub-pixel floor, so a heterozygote shows at any depth; `pileup.fadeLowFrequency`, now off by default, restores the depth ramp and its lerp. The synteny pileup keeps the ramp"
---

# ADR-299: A read-count floor decides a sub-pixel mark

## Status

Proposed (2026-12-20), on branch `read-count-floor` until the before/after
captures are seen. Replaces the parked idea
`a-read-count-floor-replaces-the-low-frequency-depth-ramp`.

## Context

- Past one base per pixel the worker zeroed a mismatch, insertion, clip or
  deletion whose share of the depth fell under `featureFrequencyThreshold`:
  0.8 under 10x, falling to 0.3 at 30x. A 50% allele clears it only from 22x,
  so a heterozygote below that drew at the sub-pixel floor.
- A mark that cleared it was drawn at `base + freq·(1 − base)`. The rows
  painting a column already are its read count, so a column's ink went as
  count²/depth: at 40x a het drew a quarter of a hom's ink, not half.
- `pileup.fadeLowFrequency` off drew every mark opaque and clickable,
  sequencing errors included.

## Decision

- **A mark is significant when `count ≥ 2` and `count ≥ 0.25 × depth`**
  (`passesReadCountFloor`, `MIN_SUPPORTING_READS`, `MIN_DEPTH_SHARE`). A
  singleton fails at any depth; 2 reads at 500x are 0.4%. It is the shape of
  the indicator triangles' rule, a count and a share.
- **The worker applies it where the count is in hand**
  (`isSignificantFrequency` inside the frequency walk), since the packed byte
  rounds to 1/255 and cannot tell one read from two at depth. Which test runs
  is an `rpcProps` field, so changing the setting refetches.
- **The alpha is a step**: a significant mark is opaque, the rest sit at the
  sub-pixel floor (`frequencyFadeGate`). The floor is unchanged, so the faint
  texture of sub-pixel noise stays.
- **`pileup.fadeLowFrequency` restores the ramp and its lerp exactly** and
  defaults off. Its old "off" meaning, every mark opaque, is gone.
- **`LGVSyntenyPileup` defaults it on**: a genome alignment is depth 1, where
  no mark can clear a floor of two reads.

| Reads at depth | Floor | Ramp |
| --- | --- | --- |
| 1 at 4x | dropped | dropped |
| 2 at 8x | kept | dropped |
| 5 at 10x (het) | kept | dropped |
| 1 at 500x | dropped | dropped |
| 40 at 40x (hom) | kept | kept |

## Consequences

- Every alignments track looks different past one base per pixel: hets at
  10x to 22x appear, and columns between 25% and 30% at depth draw. Captures on
  a 17x Great Dane BAM (canFam4 chr12:1.00–1.10 Mb, 661 called hets in 100 kb)
  and a ~110x HG008-T HiFi BAM (hg38 chr8:120.00–120.10 Mb) showed it. With
  the setting on, the branch's pictures were byte-identical to main's at all
  four views.
- A mark under the floor takes no clicks past one base per pixel, under either
  test.

## Rejected

| Idea | Why |
| --- | --- |
| Keep the ramp as the default and offer the floor | A het fading below 22x is a wrong answer, not a look |
| Decide on the main thread from the byte | The byte rounds to 1/255; at 500x it cannot separate 1 read from 2 |
| Keep the lerp on top of the floor | Counts the reads twice, ink as count²/depth |
| Apply the floor to the synteny pileup | Depth 1 fails it at every mark |
