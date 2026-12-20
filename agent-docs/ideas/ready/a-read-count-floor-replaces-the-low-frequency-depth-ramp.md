---
name: a-read-count-floor-replaces-the-low-frequency-depth-ramp
description: The pileup's low-frequency threshold zeroes a heterozygote's marks below 22x; a floor of two supporting reads and 25% of depth keeps hets at every depth and drops the same errors, but it changes every alignments track at zoom-out.
---

# A read-count floor replaces the low-frequency depth ramp

`featureFrequencyThreshold` is 0.8 under 10x falling to 0.3 at 30x, so a 50%
allele clears it at 22x and a het below that fades.

- **`≥ 2 supporting reads AND ≥ 25% of depth`** drops every error the ramp does (a
  singleton at 500x is 0.2%, at 6x fails the count) and keeps hets at every depth,
  the shape the indicator triangles use.
- The fade double-counts: rows painting a mark already is the read count, and
  `frequencyAlpha` multiplies again, so ink goes as count²/depth (40x: hom 40.0,
  het 10.1). Make the alpha a step on the thresholded byte.

Ruled: the floor is the default, since a het fading below 22x is a wrong
answer, not a look; `pileup.fadeLowFrequency` keeps the old ramp. It moves
every alignments track at zoom-out: show before/after captures on real reads,
then refresh goldens.
