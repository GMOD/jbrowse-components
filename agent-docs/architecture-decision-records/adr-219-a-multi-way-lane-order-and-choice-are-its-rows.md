---
status: Accepted
summary: "The multi-way synteny display's lane order and choice are its `rows` (`LaneRows`, `rows.domain` and `rows.kept`), replacing the `domain` slot and `laneFilter`; a menu-hidden lane stays session state in `hiddenLaneNames`"
---

# ADR-219: A multi-way lane order and choice are its `rows`

## Status

Accepted (2026-10-07). Settles call 4 of the 2026-10-07 grammar audit and
extends [ADR-157](adr-157-a-row-displays-arrangement-is-the-rows-config-object.md)
to the one row display it did not reach.

## Context

Every row display spells its order as `rows.domain` and the rows it keeps as
`rows.kept`, written whole (ADR-215). The multi-way display, whose rows are
lanes, spelt the order as a top-level `domain` slot, landed six days before
ADR-157 moved the word into `rows`, and held the lane choice as a `laneFilter`
session property with an `only` list beside an `except` list. Edit plot could
not write the lane order (`liftPlot` refused `domain`), a share link carried
the choice as display state rather than a track delta, and the vocabulary had
two spellings of one idea.

## Decision

- **`rows` is `LaneRows`**
  (`plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/laneRowsConfigSchema.ts`),
  the shared `Rows` with `assembly` as its one field, as `SampleRows` and
  `QuantitativeRows` are built. (ADR-257 dropped that one-value `field`.) `rows.domain` is the order the Lanes menu and
  a header drag write; `rows.kept` is the lanes the picker chose, empty
  drawing the track's lanes or every lane.
- **A hidden lane stays the session's**, as `hiddenLaneNames`: a hide-set shows
  a lane discovered later, which a show-set cannot, and the display's menu
  owns it, as the multi-row display's hidden legend categories are its own.
- **No lift**: `domain` and `laneFilter` were spellings only v5 betas wrote.
  The in-tree configs, figure specs and the tutorial move by hand.

`Rows` (wiggle, variant, marks) has `rows.hidden`, written by a row checkbox in
its drawer
([ADR-298](adr-298-the-row-arrangement-dialog-is-a-drawer-that-writes-live.md)).
The rejection below was for menu hides with no editor, and holds for this
display's lanes, whose hides stay in `hiddenLaneNames`.

An empty `rows.kept` draws every lane where they number eight or fewer or fit
the height at the floor pitch. Past that it draws as many as fit unscrolled, up
to eight or more where more fit at twice the floor pitch, picked from
`rows.spans`, then `rows.sort`, then the track's lanes, then the declared ones, so a pan never swaps
them. A notice counts the rest and opens the picker, and the picker offers them
unticked, so ticking every lane writes `kept`. Nothing writes `kept` for the
reader.

`rows.order` (2026-12-21) says how the lanes `rows.sort` names none of follow:
`listed`, the track's `assemblyNames`, or `structure`. `auto` is `structure` for
a graph's haplotypes and `listed` for every other source, as the rows of every
other row display keep their source's order and cluster when asked. Over a gene
table `structure` compares which of the anchor's genes each lane holds.

Before it, an alignment with lane pairs stacked by structure while `rows.sort`
pinned none, so **Reset lane order** emptied the gutters of a file holding
neighbouring pairs alone, and a gene table or star stacked densest-first, which
reordered its lanes as the view panned. A genome's copy lanes still stack
densest-first at its place (ADR-278). All 14 non-graph configs in the tree that
wrote `rows.sort` repeated `assemblyNames`.

## Consequences

- `rows` appears in Edit plot and the agent's `plot` for a multi-way track,
  and a share link or `displayDefaults` can name the lane order and choice.
- `laneSelection.ts` reads a kept list and a hidden list rather than a filter
  object; `lanesInForce(kept, configured)` is the one rule for which lanes a
  choice leaves in force.
- A spec that wrote `laneFilter: { only: lanes }, domain: lanes` writes
  `rows: { domain: lanes, kept: lanes }`.

## Rejected alternatives

- **`rows.hidden` beside `rows.kept`.** A hide-set is interaction state the
  menu undoes, and no other row display carries one in config.
- **`rows.sort: 'structure'`, a rule's name in the list's place.** A list of
  names cannot refuse a misspelled rule, and pins could not lead a rule.
- **Structure as the default for an all-pairs alignment.** Nothing in a file
  says whether it holds every pair or neighbours alone, and only the second
  breaks, so the case that breaks sets the default.
- **Leaving `domain` as the lane order.** One word for the row order
  everywhere is the audit's point, and the plot vocabulary already has it.
