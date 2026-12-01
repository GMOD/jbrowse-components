---
name: the-synteny-ramp-key-is-opaque-over-faded-ribbons
description: A synteny key's ramp is drawn at full color while its ribbons are faded, so a ribbon cannot be matched to a value. Blending the ramp fixes the view but breaks parity with the R tables' key, so it waits on a ggjbrowse change.
---

# The synteny ramp key is opaque over faded ribbons

`colorByScales` (`colorLegend.ts`) blends categorical chips at the view's alpha
(`legendChipColor`) and passes ramp stops unblended, so a ribbon at alpha 0.25
cannot be matched to the key. Sending stops through `legendChipColor` was reverted:
nine cases of `synteny.parity.test.ts` failed, since the tables ship raw colors with
a `legendAlpha` and R blends chips and draws ramps as they come.

Waits on ggjbrowse blending ramp stops, or the tables shipping blended ones (stops
take an opacity, ADR-108); either lands with the JBrowse change and a bundle
rebuild.
