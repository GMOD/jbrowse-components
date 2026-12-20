---
status: Accepted
summary: "A display's `filter` holds every test on its fetched records: the alignments display's `filter.junctions` and `filter.connections` replace `sashimi.filter` and `readConnections.filter`, and the canvas, mark and variant displays' `filter` becomes an object with `expressions`."
---

# ADR-232: A predicate lives where what it selects lives

## Status

Accepted (2026-10-17). Shapes are spelled as ADR-238, ADR-240, ADR-254 and
ADR-272 have them; what stands here is the rules and the declines. Amended
2026-12-20: the split view overlay reads its panels' records (Consequences).

## Context

- Connections were drawn twice, as arcs and as pileup connectors, and filtered
  once, so hiding inter-chromosomal evidence left the curves.
- The two marks colored one pair differently.
- Predicates sat beside `filter` on other displays, and `filter` had two shapes.
- `namespaceMetadata` inferred the write mode from a schema's `shorthand`, which
  a list shorthand on `filter` broke.
- The plot words were a hand list in core, so a plugin's band reached "Edit
  plot..." only through a core edit.

## Rules

- **A predicate lives where what it selects lives.** A display's `filter` holds
  its tests on the records it fetched and on what is derived from them, and a
  display declares `filter` only where its model reads one. A hidden facet
  section is `facet.hidden`; a row selection is `rows.kept`. A `show` toggles
  something drawn and never filters. Every part that draws one kind of data
  reads the same filter and the same color channel for it; size, place, shape
  and line width stay each part's own.
- **A band is fixed or the remainder.** A fixed band is `{ show, height, … }`;
  the band that takes what is left (`pileup`, MAF's `alignments`) is
  `{ show, … }`. A band with a `placement` draws over its host while the host is
  shown and in a strip of its own otherwise.
- **A schema declares its plot words** with `plot: true` (`plotList` for a list
  of sub-schemas), read by `plotKeysOf`. A plot word names something drawn from
  the track's source. "Edit plot..." links each key to its row in the config
  reference, so a slot's description is its one explanation.
- **A schema with a `shorthand` declares `writes`**: `'whole'`, `'members'` or
  ADR-257's keyed form; `ConfigurationSchema` throws when one is missing. A
  channel whose members are alternatives (every color object, `sort`) writes
  whole; `rows` and `facet` are keyed; a schema with no shorthand merges by
  member. `applyPlot` follows the mode, and
  the "Edit plot..." text is the whole plot (`{ whole: true }`), so a line
  deleted from it resets.
- The worker extracts junctions and fetches motifs under
  `coverage.show || sashimi.show`, so a sashimi toggle with coverage shown
  refetches nothing.
- **The connector zone is a `connectors: { show, height }` band** on the variant
  display and LD. `show` replaces a special 0, so a dragged height survives it,
  and a drag is bound against the plot it is taken from: the fixed 1000 px
  ceiling let it take the rows to 0 px with the handle out of reach.

The settings are linked: a filter applies across its parts, and a value that
menu actions keep in step has one shared source of truth rather than a duplicate
in config.

## Rejected

| Proposal | Why |
| --- | --- |
| Band-scoped filters kept in step by menu actions | A share link, an agent's plot, jbrowse-img and ggjbrowse write config without the actions, so the copies can disagree |
| A band `filter` overriding the display's | An unset category means unfiltered (ADR-231), so a band could not say "unfiltered here". A narrowing band `filter` is coherent but nothing asks, and adding one later breaks nothing |
| Filters by reference, or as ordered `transform` steps | Indirection for one-to-one links, and the read members run in the worker |
| `filter.sample` and `filter.drawn` | Each member's reach is fixed, so the split adds depth and moves the v4 `filterBy` lift's target |
| `filter.alleles` for the coverage floor and the pileup fade | Two rules over one quantity: a flat color floor at every zoom, and a depth curve that also gates clicks |
| `readConnections.placement: 'pileup'` for the connectors | `mark` would mean nothing under it, and arcs with connectors could not draw together |
| `readConnections.showOrdinaryPairs` into the connection filter | Its unset means the mark's default where every other category's means unfiltered (proposed three times) |
| A `sidebar` object | Row labels draw over the plot |
| One connector-zone object shared by LD and the variant display | Each declares its own `connectors`, whose two members both read |
| `hideSelfAlignments`, a section hide, into the read filter | It runs on the main thread; as a read member it would refetch |
| A `preProcessSnapshot` turning a `filter` list into an object | Leaves the inferred write mode wrong for the schema that broke it |
| A boolean shorthand (`sashimi: false`) | Nothing uses one |
| A raised coverage allele floor (IGV's 0.2) | Colin: the band paints sequencing errors |
| `expressions` on the alignments filter in 5.0 | No figure asks, and adding it later breaks nothing |
| A dialog line per plot declaration (`plot: '<line>'`) | A second owner of each slot's description |
| Plot-word kinds compared at every depth, with an allowlist | Slot types give noise and coarse kinds find nothing past the top level |
| A schema `omits` option dropping inherited slots for LGVSyntenyDisplay | Colin chose a shared base; the model reads the four slots through `readsConfOf`, so an unguarded read fails to compile |
| `lineZoneHeight` kept flat | The one flat height among the bands, turned off by a special 0 |
| `links`, `guides` or `leaders` for the connector band | `links` is kept for an SV links band (ADR-255), LD's hover guides take `guides`, and `leaders` is unfamiliar to a genomics reader |
| One `labels` spelling across displays | The label words name different things |
| MultiWay `lane` as `row` | The lane is that display's own unit |
| Respelling `minBpPerPx: 0` or an absent field's `''` | 0 is no minimum, and `''` is every absent field |

Later, each with a lift: canvas `displayMode` (now `compactness` and
`collapsed`), a
multi-row `rowHeight: 0` as `heightMode: 'fit'`, a MultiWay `ribbons` object.

## Consequences

- **A rename can read `undefined` without failing.** `readConfObject` returns
  `undefined` for a name the schema no longer declares, so each rename gets a
  grep sweep beside its `retired` lift.
- The tables engine exports no connectors, and chain layout's cross-region links
  read no filter.
- The breakpoint split view's overlay draws a curve only for a record a panel's
  display shows (`junctionRecords`, `JunctionSource`), so every test that
  display applies reaches it. The junction walk's hop to a window off screen
  (`makeFindJunctionsNear`) sends the variant display's record predicates
  but reads no genotype, so the site fields (`minorAlleleFrequency`,
  `missingness`) cannot apply there. The variant worker finds its junction
  records on every cell fetch, cheaply, since `junctionRecordOf` tests
  `mate` and `ALT` before parsing; the mark worker scans only when a view
  declaring `readsJunctionRecords` asks.
