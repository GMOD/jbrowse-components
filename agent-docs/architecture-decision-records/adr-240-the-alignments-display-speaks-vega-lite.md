---
status: Accepted
summary: "ADR-238's end state for `LinearAlignmentsDisplay` and `LGVSyntenyDisplay`: one `filter` predicate list, `encoding.color` with a `scale` object, a `show` on every band and layer, and `readConnections.mark` as `link` or `rule`"
---

# ADR-240: The alignments display speaks Vega-Lite

## Status

Accepted (2026-10-22). The alignments stage of
[ADR-238](adr-238-every-display-speaks-vega-lite.md). The slots and their
defaults are the generated config reference's.

## Decision

- **Every band and layer has the same three members**: `show` turns it on, its
  look is its `encoding`, and which of its items draw is its `filter`.
- **The derived rows keep one display-level filter**
  ([ADR-232](adr-232-a-predicate-lives-where-what-it-selects-lives.md)):
  sashimi, its counts and the tables engine read `junction.*`; the arcs, the
  cloud, the connectors and the tables read `connection.*` and `breakpoint.*`.
  `breakpoint.reads` counts the reads in an inter-chromosomal mate-pair cluster,
  so a split read is exempt by what a row is and the compiler stays AND-only.
- **`value` is the constant only**; a read with no value under a tag takes
  `scale.invalid`, and `scale.unknown` is "not in the domain".
- **`scale.names`** names each domain value by position. A rows object keeps its
  `labels` map, ggplot2's value-to-text labels.
- **`scale.share`** shares one autoscaled domain across tracks. `group` already
  names the row-group attribute, and a ggplot reader writing a scale `name`
  would join a group.
- **`insertSizeAndOrientation` is the one paired-end coloring**, so
  `readConnections` has no color channel: connections paint that field's levels
  in the colors the reads declare.
- **`legend.show` is display-wide and the only legend switch.** A channel's
  `legend` holds `title` and `descending`.
- **`tooltip.field`** is the read hover's first line. v4's `mouseover` lifts into
  it permanently. A synteny block's hover is the block description instead.
- **`pileup.collapsed`** sits on the band it reshapes, so a share link writing
  `facet` leaves it.

### What it settled for every display

- A written `filter` list merges with the defaults by field, once at config
  resolve. Whole-list replacement silently dropped the 1540 flags and both
  floors. `plot` keeps the list as written: showing the merged one made an
  `applyPlot` of one test drop the defaults.
- A settings bag or plot draft writes its `filter` list whole. Merging it by
  field kept every field a draft left out, so a clone-edit-apply could remove
  nothing and `filter: []` cleared nothing. A menu row writing one field uses
  `setFilterFields`.
- A link's width is `strokeWidth`; `size` is a point's diameter.
- `autosize` is not borrowed: it fits guides and padding inside a size.
- A written `field` always paints. A display coloring by a field by default
  declares it as `impliedField`.
- `legend.descending` is a legend member: a channel `sort` would reassign
  colors, and a threshold domain must ascend.

## Rejected

| Proposal | Why not |
|---|---|
| `pileup.collapsed` as `pileup.stack: false` or `pileup.position` | Vega-Lite's `stack` sums values sharing a position, ADR-118 rejected `dodge`, and a collapsed section keeps its own coverage band |
| `heightMode` as `autosize` | Above |
| A field-keyed filter map | ADR-238's rejection |
| Junction and connection predicates in each band's `filter` | Several parts and the tables engine read one filter |
| `or` / `not` in the compiler for `minInterchromReads` | Nothing else needs them; `breakpoint.reads` says it with AND |
| `ordinaryPairs` as a predicate | "Ordinary" differs between the cloud and the arcs, and it would drop the pileup connectors too |
| `facet.hidden` as a predicate | A hidden section is main-thread, and coverage still counts its reads |
| `hideSelfAlignments` as a token in `facet.hidden` | A token in a value list is templating, and a field change wipes it |
| `unmodified` as a code | `code: ['unmodified']` alone draws nothing on a 5mC-only read, no read declares it for the checkboxes, and `?`-mode data needs no switch |
| Renaming `pileup.connectors` or `readConnections` | Both draw one molecule's connections and the path says where; `links` is a mark type, `mates` and `pairs` miss split segments, `curves` misses straight pairs |
| `coverage.modifications.show` | The bars stack the calls `pileup.bases` paints after its filter; a default-on band switch would keep them drawing after "Per-base coloring → None" |
| A top-level `bases` both bands read | Two fields draw only in the pileup |
| `bases.impute` for `unmodified: 'all'` | It runs another extraction path, and a probability default would break the two-color view |
| A per-channel `legend.show` | The key merges sections across channels, so a channel's switch cannot say which rows it hides; the section ✕ hides one for the sitting |
| `legend.labels` | `labels` is a boolean on `axis` and a text layer on `sashimi` |
| `size` for a link's width, `legend.descending` as a `sort` | Above |
| `maxLayoutHeight` as an engine constant | Deep-coverage users write it. Cutting `fadeLowFrequency` was declined here too, and ADR-300 cut it: the read-count floor is how the pileup draws |
| `mark: 'arc' \| 'rule'` | ADR-238 settled `link` with `interpolate`; `arc` is Vega-Lite's pie wedge |
| `pileup.showOutline` | It repaints a fixed 1 px edge no width could set; the outline follows `unit` |
| The mismatch fade's `scale.clamp` | A wider `domainMin`/`domainMax` draws the same line |
| `tooltip.show` | No request turns the alignments hover off |
| A plain `insertSize` or `pairOrientation` color field | One paired-end coloring covers both |
