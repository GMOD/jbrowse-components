---
status: Accepted
summary: "The alignments display's settings group by band: `coverage`, `pileup`, `sashimi` and `readConnections` are closed config objects holding `show`, `height` and `placement`, and `show` only toggles a drawn thing while a row predicate is a `filter`"
---

# ADR-231: An alignments band is one config object

## Status

Accepted (2026-10-16). Amended by ADR-232 (filters), ADR-240 (spelling), ADR-272
(`placement`) and ADR-288 (the `junctions` band).

## Context

`show` toggled a band on some slots and filtered rows on others, floors had three
spellings, each band spelt its own noun several ways, and there were seven height
words.

## Decision

- **One closed object per band**, whose members mean the same in each: `show`,
  `height`, `placement`. Display-wide grammar words stay top-level.
- **`show` is a boolean because the layer set is fixed.**
- **`showOrdinaryPairs` (`ordinaryPairs.show`) stays a toggle beside `mark`**:
  each mark has its own ordinary-pair test and default.
- **MAF's coverage band is the same object**
  (`@jbrowse/alignments-core/coverageBandConfigSchema`); LGVSyntenyDisplay
  inherits the bands.
- **`pileup.maxLayoutHeight`** is the layout cap, so the pileup holds no
  `maxHeight` beside `growMaxHeight`.
- The model keeps a scalar getter per member, so a reaction reads only what it
  needs.

Filters are the display's own
([ADR-232](adr-232-a-predicate-lives-where-what-it-selects-lives.md)), members
are spelled as [ADR-240](adr-240-the-alignments-display-speaks-vega-lite.md) has
them, `placement` is
[ADR-272](adr-272-an-arc-band-sits-above-over-or-below-coverage.md)'s, and the
sashimi band is `junctions`
([ADR-288](adr-288-the-junctions-band-counts-a-deletion-the-reads-carry-as-a-gap.md)),
since a reader took "Sashimi arcs" for RNA-seq or read pairs.

## Rejected

| Proposal | Why |
| --- | --- |
| Flat band-prefixed slots | The prefix was a band object spelt as four keys |
| `readConnections.filter.ordinaryPairs` | The default depends on the mark |
| A shorthand on a band object | A settings bag replaces a shorthand object whole unless it writes by member, so a share link would reset the height |
| One opacity object for the two fades | Each fades by one variable |
| `pileup.rowHeight` for the read height | `rowHeight` is the row pitch |
| `sashimi.showLabels` for `showCounts` | The word would take two types |
| `facet.collapse` for `collapseSections` | A share link writing `facet: 'HP'` would reset it |
| `pileup.sort` | `sort` orders reads as `unit` decides what a row is, and both are read-level |
| `readConnections.color.field` unset in place of `''` | Every color object spells an absent field `''` |
| Moving split reads out of `readConnections`, renaming it `pairs`, or one merged arc band | The junctions band counts joins per cut point and read connections draw one molecule's path, so a split read belongs in both; `pairs` would misname them |
| Split-read junctions in sashimi for RNA only | A circHIPK3 window holds no spliced read, so the gate hid the back-splices it was for |
| A jexl expression in place of the `show` booleans | Each toggles a layer for the display, so it reads no datum |

## Consequences

v4.3.0 spellings lift (`retired.ts`). Settings bags combined before a config node
exists merge through `mergeConfSettings`.
