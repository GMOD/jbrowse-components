---
name: nested-links-have-no-worked-example-or-scene
description: "`interpolate: nested` and `mark.bandPosition` ship with an ADR, unit tests and a guide section, but no config, figure or browser scene anywhere, so the cross-backend gate never renders the link shader's newest branch and the RNA arc plot the feature exists for has never been drawn."
---

# Nested links have no worked example or scene

`"nested"` appears in the whole repo only in `website/static/schema/v5/config.json`
and the validator's generated copy of the schema. No demo config, no figure
spec, no tutorial and no browser-test scene writes it, and the guide's
[RNA base pairs](/docs/config_guides/mark_display#rna-base-pairs) section — the
one thing the feature exists for (ADR-303) — carries no `<Figure>`.

Two consequences, from the 2026-12-30 second pass:

- **The cross-backend gate never renders the branch.** `linkNestedApexPx` is a
  new apex rule in `linkMark.slang` with a scalar twin the Canvas2D and SVG
  paths run, which is exactly the pair `crossBackendGate.ts` exists to diff, and
  it needs no golden to do it. `products/jbrowse-web/browser-tests/suites/mark-display.ts`
  has a `links` scene (`mark-rows-arranged-links`) that writes no `interpolate`.
- **Nobody has looked at the picture.** The ordering claim is proved — 1.9 M
  sampled pairs crossed zero times — but a proof is not a plot, and the knee is
  a taste decision about how tall nested curves stand in a track.

The work: a nested-links track in the browser tests' config over the existing
`ctgA` data, one scene beside the `links` one, and a figure for the guide's RNA
section from a real secondary structure. A structure file must be archived
first, as every tutorial input is.

`bandPosition` rides along: it moves every foot half a base and nothing drawn
has ever exercised it.
