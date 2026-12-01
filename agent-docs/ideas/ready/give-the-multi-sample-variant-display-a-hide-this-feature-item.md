---
name: give-the-multi-sample-variant-display-a-hide-this-feature-item
description: `plugins/features` has `hideFeature` and `LinearVariantDisplay` does not, so a single dominating variant cannot be taken out of the picture; the copy is `featureSetViews.ts` and `featureContextMenu.ts` plus a worker-side id filter in the cell fetch.
---

# Give LinearVariantDisplay a "hide this feature" item

A single dominating variant cannot be taken out of the picture: the records band
takes `plugins/features`' items but not its Show/hide rows. The copy is
`LinearBasicDisplay/featureSetViews.ts` and `featureContextMenu.ts`
(`filters.test.ts`, `narrowings.test.ts` pin it), plus a worker-side id filter in
the cell fetch, since the record has to leave the genotype cells too.
