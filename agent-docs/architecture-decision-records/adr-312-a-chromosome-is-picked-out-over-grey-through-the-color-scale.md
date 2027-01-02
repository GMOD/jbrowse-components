---
status: Accepted
summary: "A synteny view picks chromosomes out by coloring them over a grey rest drawn beneath, written as `scale.domain` and `scale.unknown` on a sequence field; grouping neighbors and a state of its own were not needed"
---

# ADR-312: A chromosome is picked out over grey through the color scale

## Status

Accepted (2027-01-02).

## Context

[ADR-311](adr-311-ribbon-views-hide-alignments-too-short-to-see.md) clears a
whole-genome pair whose long alignments span it, and leaves a distant one alone.
All 92,427 of hg38 against danRer11 are short, so they draw as a tangle where no
chromosome can be followed.

## Decision

- **A pick is the color channel's own scale.** On `query`, `target` or
  `reference`, `scale.domain` names the sequences in color and `scale.unknown`
  paints the rest, as both already did for a text column. So a pick is saved,
  shared and launched with the color, and `scale.range` recolors it. A `domain`
  with no `unknown` is no pick and paints as before.
- **The grey ribbons draw beneath.** Paint order is instance order on every
  backend, in the hit test and in an export, so the linear display reorders the
  fetched geometry once (`withDrawnUnder`, about 30 ms for a million instances)
  and everything reads the result. A hovered index names the geometry it was
  picked in, and a pick ends it.
- **The grey is opaque, `#e0e0e0`.** Translucent, 92,000 hairlines sum to a dark
  slab at any alpha that still shows mouse's 385.
- **A pick raises an unset opacity to 0.5.** At 0.25 a picked mouse ribbon is
  pale, and under a pick few ribbons compete.
- **A stack offers only its anchor assembly**, through `reference`. A name on any
  other row is colored on one level and not the next.
- **It is found where it is needed.** A chromosome's own menu and the palette
  menu hold it, and a view drawing over 30 alignments per pixel of width offers
  it in the corner. Zebrafish has 71 at 1300 px, and our densest figure, which
  still reads, 27.

## Alternatives

- **Grouping neighbors into blocks.** The mock-up did. The raw alignments read as
  well once the rest is grey, and a block claims a span nothing aligned.
- **Hiding the rest.** `filter: [{ field: 'query', oneOf: ['chr14'] }]` does that,
  and loses where the chromosome sits among the others.
- **A `highlight` property on the view.** A second place to say which color an
  alignment takes, which every reader of the colors would have to join.

## Consequences

- The dotplot takes a pick and does not reorder: its points seldom overlap.
- A pick is of one genome at a time, since a color channel has one field.
- A field names a side of the view and a pick means a genome, so an edit to the
  rows rewrites the field (`pickFollower`), or drops the pick where no field
  colors by that genome any more. A stack level that draws neither row of the
  picked genome is all grey.
- Grey goes beneath within one track. Where two synteny tracks share a band or a
  circle, the later one draws over the whole of the earlier, so its grey ribbons
  can cover the earlier one's picked ones, and a hover there names the grey.
- Chromosome names have no box in the color key, so the corner line is the key,
  and an exported image has neither.
