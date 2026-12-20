---
name: per-region-banner-for-a-mixed-region-set
description: refusal is per region and the banner is per display, so the region that fit is downloaded and then not drawn; a visual call decides whether the banner narrows or the fetch widens
---

# A mixed region set banners the whole display

Refusal is per region (`fetchEachRegion` skips the refused one) and the banner is
per display: `commitFetchBytes` folds to `largestRegionBytes`, `regionTooLarge`
is one boolean, and `DisplayChromeBase` returns the `tooLarge` root, so the canvas
unmounts. The region that fit is downloaded, parsed and not drawn.
`multiRegionBannerScope.test.ts` pins it. Reached by `showAllRegions` over one
large chromosome and many contigs, or a chromosome beside a gene.

- **Narrow the banner**: a per-region terminal state beside a mounted canvas, for
  every display composing `DisplayChrome`.
- **Widen the refusal**: alignments back on whole-set refusal, giving up the
  per-region fetch. Cheapest.
- **Keep both**, paying the wasted payloads.

Ruled: it draws. Narrow the banner to the refused regions; the region that fit
was fetched, and blanking it hides data the reader asked for.
