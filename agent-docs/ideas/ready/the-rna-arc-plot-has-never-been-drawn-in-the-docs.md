---
name: the-rna-arc-plot-has-never-been-drawn-in-the-docs
description: "The guide's RNA base pairs section — the reason `interpolate: nested` exists — carries no figure, so the one picture of nested arcs anywhere is a browser-test golden over synthetic ctgA pairs. A real secondary structure would also settle how tall the knee should stand."
---

# The RNA arc plot has never been drawn in the docs

`"interpolate": "nested"` and `mark.bandPosition` now reach pixels in CI:
`marks_links_nested` (6586f2a764) carries both from `config_marks.json` through
to a golden, over five strictly enclosed pairs on ctgA, and the validator's
sweep covers the config. So the shader branch and the config path are watched.

What is still missing is the picture. The guide's
[RNA base pairs](/docs/config_guides/mark_display#rna-base-pairs) section states
the config and the reasoning with no `<Figure>`, and five synthetic pairs over a
test contig are not that figure: the knee — how tall a nested pair stands
against the band, ADR-303's one taste decision — only reads against a real
structure, where the pairs are many, deep and uneven.

The work: a real secondary structure, archived as every tutorial input is, and
one figure for that section. Its same features under `{ "type": "coverage" }` on
a `bar` mark are the structure's mountain plot, which the section already
mentions and would pair with.
