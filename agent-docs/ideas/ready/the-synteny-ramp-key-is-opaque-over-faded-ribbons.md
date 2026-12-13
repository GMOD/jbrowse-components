---
name: the-synteny-ramp-key-is-opaque-over-faded-ribbons
description: A synteny key's ramp is drawn at full color while its ribbons are faded, so a ribbon cannot be matched to a value. Giving the ramp's stops the view's alpha as `opacity` fixes the view, and ggjbrowse already draws a stop's opacity.
---

# The synteny ramp key is opaque over faded ribbons

`colorByScales` (`colorLegend.ts`) blends categorical chips at the view's alpha
(`legendChipColor`) and passes ramp stops unblended, so a ribbon at alpha 0.25
cannot be matched to the key. Sending stops through `legendChipColor` was reverted:
nine cases of `synteny.parity.test.ts` failed, since the tables ship raw colors with
a `legendAlpha` and R blends chips and draws ramps as they come.

The fix: `colorByScales` gives each ramp stop the view's alpha as its
`opacity` (`RampStop.opacity`, `packages/core/src/ui/colorScale.ts`, ADR-108),
leaving `color` raw. ggjbrowse needs no change: `ramp_frames` and `ramp_bar`
(`R/guides.R`) already read and draw each stop's opacity. Update the parity
cases in the same commit; ggjbrowse picks it up at its next engine rebuild.
