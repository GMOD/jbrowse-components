---
status: Accepted
summary: "A display declares its `valueScales` on `ScoreScaleMixin` and every axis derives from them: `DisplayChrome` places one per band on screen, `SvgYAxis` in the export, and no display places its own."
---

# ADR-109: A display declares its value scale

## Status

Accepted (2026-09-09). The y-axis counterpart of
[ADR-108](adr-108-a-display-declares-its-color-scales.md). Guides are
[ADR-142](adr-142-one-value-scale-object.md)'s members of the scale.

## Context

Nine sites placed one drawing: each quantitative display computed its own ticks
and placed its own overlay, hatches and exported axis, and the stacked-band
displays (coverage, read cloud, multi-wiggle rows, MAF) did it in three more
forms.

## Decision

- **A display declares `valueScales`** on `ScoreScaleMixin`: the domain and type,
  the band it rules (`height`, `offset`, `bandTops`), its own ladder where the
  arithmetic is its own (`ticks`), and which edge its panels leave clear (`side`,
  `left`).
- **A member describes the scale or the band it rules, never the axis.** The test
  at review is what the chrome would read it for: to choose between two drawings
  is a setting and is refused; to keep from drawing over something the display
  put there is a declaration.
- **Placement is the chrome's, for every guide on every scale**: `ChromeYAxis` on
  screen, `SvgYAxis` in the export. A band too short for tick labels is
  captioned `[min, max]` once.
- **One form.** A gutter 50 px wide. On screen numbers grow right, facing the
  plot, with the spine on the display's edge or against the panel at `left`. In
  an export a left-side axis keeps its spine on the plot's edge and its numbers
  in the margin. A label never leaves its band. A band's chips come first and
  its axis past them, section chips included. `right` is for a second scale
  ruling the same bands: a read cloud over the coverage.
- **The axis primitives live in `@jbrowse/display-ui`**, which the chrome can
  reach.

## Rejected alternatives

- **The chrome computing the ticks.** `computeYTicks` reaches d3 in wiggle-core,
  which depends on the chrome.
- **Hatches and rules left with the displays.** They layer between the plot and
  the axis and move together.
- **A `box` member in place of `height`/`offset`.** What the coverage axis needed
  was `bandTops`.
- **One scale per display with `ticks` overridden.** With two scales the override
  cannot say which.
- **Two on-screen forms chosen by an `orientation` member.** Nothing about a
  scale decides where numbers go.
- **A per-display compact threshold.** 30 px is the label geometry; 70 would
  caption every default coverage band.
- **Breaking the multi-wiggle's spines at each row, or labelling only the
  first.** Rows stack edge to edge for density, and a cropped row would have no
  numbers.
- **The coverage axis always on the right.** The left edge is where the eye
  starts.
- **An axis on the right to clear section chips.** Grouped reads did this until
  2026-12-22, and a faceted mark track was built to. Declined for the same
  reason, though a long chip row puts the axis 300 px into the reads.
- **The chrome working out `left` and `side`.** It would have to learn the tree
  sidebar and the group chips.
