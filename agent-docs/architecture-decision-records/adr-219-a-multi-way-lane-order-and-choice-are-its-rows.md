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

Every row display has `rows.hidden`, written by a row checkbox in its drawer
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
table `structure` compares which of the anchor's genes each lane holds. It
orders the lanes drawn by what is on screen (2026-12-28).

Before it, an alignment with lane pairs stacked by structure while `rows.sort`
pinned none, so **Reset lane order** emptied the gutters of a file holding
neighbouring pairs alone, and a gene table or star stacked densest-first, which
reordered its lanes as the view panned. A genome's copy lanes still stack
densest-first at its place (ADR-278). All 14 non-graph configs in the tree that
wrote `rows.sort` repeated `assemblyNames`.

`rows.tree` (2026-12-21, #5655) is a species tree the lanes stack down, drawn by
`tree-sidebar`'s `TreeSidebar`. `laneTree.ts` holds its rules:

- **The tree's leaves place their lanes first, and `sort` turns it**, as on every
  row display. The anchor draws first whatever the tree says, so the tree is
  turned to put it on top. Among genome lanes a `sort` naming the anchor below
  another lane was written under another anchor, and bends to this one, or
  re-anchoring would hide the tree. Any other `sort` that conflicts with the
  anchor's place hides it (2026-12-23): bent, a lane dropped between the anchor
  and its sister sprang back with no note.
- **A move the lanes do not take writes nothing** (`moveLanes`), such as one
  lifting a lane the tree does not name past one it does.
- **A `sort` no rotation lists wins, and the tree hides with a note**, as a
  supplied tree does on every row display (ADR-157). Reset lane order returns it.
- **It draws beside the first run of lanes that follows its leaves.** A lane it
  does not name stacks below with no tip. So does one the window places nothing
  of, unless its leaf comes last.
- **A clade click writes `kept`**, which selects lanes here, and `cladePick`
  holds the choice it replaced. Show all rows is offered while `kept` is still
  that pick, and returns the choice rather than the config's, which would drop
  the lanes a session or link had chosen.
- **It chooses no lanes**, so a hub can give one tree over every genome it holds
  and draw a few.

The display does not compose `TreeSidebarMixin`, whose row stages, colors and
clustering the lanes have their own of. It answers the members `TreeSidebarModel`
names. Collapsing a clade to one lane is not built.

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
- **Ordering lanes by a tree computed from the window.** A ribbon joins
  neighbours, so similarity orders by a chain, `rows.order: 'structure'`
  ([ordering-synteny-lanes-by-similarity](../ideas/ready/ordering-synteny-lanes-by-similarity.md)).
- **Ordering the lanes again on a zoom.** `holdLaneOrder` keeps an order while a
  fetch touches the window it was worked out on, so a zoom, or a jump from a whole
  contig to one gene, keeps the rows of the wider window: zoomed in tenfold, 9 of
  80 windows then lose over 5% of a window of shared sequence, against 1 ordered
  again. Built and declined 2026-12-28: the rows snap, and the gutters go blank
  for up to 0.27 s until the new neighbours' alignments land, which only fetching
  the pairs of an order not yet drawn would hide. **Order lanes by structure**
  does it when asked, as clustering rows does on every other row display.
- **Leaving `domain` as the lane order.** One word for the row order
  everywhere is the audit's point, and the plot vocabulary already has it.
