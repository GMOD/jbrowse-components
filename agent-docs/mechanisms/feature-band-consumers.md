---
name: feature-band-consumers
description: A band showing what another display draws composes that display's pipeline (layout, fit, paint, pick), never its shell (model, config, fetch), and owes the rules listed here. Read before adding a band or hosting one display inside another.
---

# A band consumes the pipeline, not the display

A strip that shows what another display draws can borrow that display's
**shell** (model, config node, fetch, lifecycle) or its **pipeline** (layout,
fit, paint, pick over a payload). Only the pipeline composes.

v4.3.0 composed at the shell: `LinearAlignmentsDisplay` held child displays as
MST nodes, and it was removed (`cfbdc6b0ec`, `0a9169a68f`, ~17k lines net). Slot
resolution stopped at the top level, so child config needed five sync autoruns;
child ids were invented; a saved snapshot's shape depended on the loaded
plugins; and each child parsed the same file again, so toggling a band could
never be a repaint.

| The band is | Answer | In tree |
| --- | --- | --- |
| another view of a payload the host has | own bands | `laneBands`, `computeStackedSections` |
| the same band two hosts draw | package it | `packages/render-core/src/coverageBand.ts` |
| another display's whole rendering | call its pipeline as functions | the variant `records` band (ADR-254), over `@jbrowse/plugin-features/band` |
| the same display with other data | inherit the model | `LGVSyntenyDisplay` |

The pipeline seam exists only where everything after the payload is plain data
and functions: no MST, React, adapter or fetch.

## What a band consumer owes

`@jbrowse/core/util/bandLayout` (ADR-096) carries "off spends 0 px" and the one
fold that the reserver, painter and pointer read. These stay prose:

- **`showX` is not `xActive`.** A display that reserves a band it cannot fill
  leaves blank space taken from its rows.
- **The fit's probe and its commit pack through one builder**, or the fit
  overflows the height it just fit and the tallest bands lose every label.
- **The pick reads the rendered label flags, not the requested ones**, since
  label overhang is part of the hit box.
- **The export re-runs the composition.** A painter and a label walk exported
  separately get welded twice, with two answers about which labels were kept.
- **The band and the plot write one hover slot**, a band hit leaving the row
  fields empty.
- **Every band with a height slot drags**, through `dragBandHeight`.
- **A display-wide height with per-lane activation is summed per lane**, never
  multiplied (`laneBandOverheads`).

Declined: a band registry, which one display would use (ADR-050); generalized
allocators, since sticky, scrolling and fixed bands differ; a mixin at the
display root (ADR-041).
