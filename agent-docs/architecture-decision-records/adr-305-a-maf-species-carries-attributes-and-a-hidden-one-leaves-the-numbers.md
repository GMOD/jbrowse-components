---
status: Accepted
summary: "MAF species carry the attributes of their `samples` entry or samples table row, so `rows` takes `annotations`, `subtitle`, `filter` and `hidden` there too; a species they drop leaves coverage and conservation, narrowed in the worker off the settings as written. Amends ADR-257, 260, 298"
---

# ADR-305: A MAF species carries attributes, and a hidden one leaves the numbers

## Status

Accepted (2026-12-22). Amends ADR-257, ADR-260 and ADR-298.

## Context

MAF's `rows` left out `filter`, `annotations`, `subtitle` and `hidden` because
its rows carried no attributes. They carried none because `getSamples.ts`
dropped every samples table column and `samples` key it did not know.

## Decision

- **An unknown key is an attribute.** `getSamples.ts` keeps each extra `samples`
  key and table column; `internalRowFields` keeps `assemblyName` and
  `assemblyConfigLocation` out of the drawer and Color by.
- **`RowArrangement` holds every member but `field`**, its keyed write rule and
  the axis `grid`. One list, `ROW_ARRANGEMENT_MEMBERS`, says which members name
  rows. MAF takes no `field`, `groups` or `facet`: a row is always a species.
- **A species `kept`, `hidden` or `filter` drops leaves the coverage and
  conservation numbers** (Colin), as a focus already did, so the bands describe
  the rows drawn. That holds for the reference:
  `alignments.reference.show: false` is the setting that only stops drawing it.
- **The worker narrows, off the settings as written.** The fetch sends
  `rowNarrowing: { kept, hidden, filter }`, names sorted, and `visibleRowTest`
  resolves it against the adapter's samples. The display overrides the mixin's
  `narrowRows` with the same test over the rows the worker reported, so the rows
  drawn, the tree and the drawer's list are the rows shipped.

## Consequences

- Each checkbox and value filter on MAF refetches, as on the variant display;
  the drawer batches the checkboxes (ADR-298).
- On a track that discovers its species there are no attributes, so `filter`
  drops every row but under `noneOf` and `valid: false`, and a notice names the
  field.

## Rejected

| Alternative | Why not |
| --- | --- |
| Resolving the names on the main thread and sending a list | The attributes arrive with the first reply, so the fetch key would move when it lands: two or three fetches in place of one |
| Hiding a species from the drawing alone | The coverage band would count rows the reader cannot see |
| MAF on the full `Rows` | `field`, `groups` and the keyed writes have nothing to name there |
