---
status: Accepted
summary: "The multi-row display states its plot: a `rect` per feature, rows on `rows.field` (default `type`, else asks); unset, a mark paints the file's own BED color; One row per and Color by read the whole view's census. Supersedes ADR-263's lane rule; amends ADR-243, 245, 249"
---

# ADR-265: The multi-row display draws what its config states

## Status

Accepted (2026-11-11), Colin: "aim for the ideal end state, not stopgaps"; the
default rows rule is his call. Amends
[ADR-249](adr-249-the-multi-row-display-is-the-mark-display-with-a-paintings-default-plot.md),
[ADR-243](adr-243-a-mark-paints-a-files-own-colors-through-an-identity-key.md),
[ADR-245](adr-245-protein-domains-are-their-own-track.md) and
[ADR-263](adr-263-a-row-field-is-a-lane-field-and-the-field-scans-share-one-census.md).

## Context

On ClinVar's bigBed the display picked a rows field from one sampled feature and
wrote it into the config, keyed colors by lists of VCV accessions, and painted
every block by a parser's `type: 'block'`. Each was a guess from a sample,
persisted as if the user had said it.

## Decision

- **The plot is stated**: the schema declares a `rect` per feature.
- **Rows by `type`, a declared slot default** (`MultiRowRows`). `type` is the one
  column every annotation format means the same by. There is no effective-field
  getter.
- **One row is written `rows: ''`**, which against a `type` default is kept.
- **The keyed rule reads the field in force**, off the declaration's `unwritten`.
- **Else ask.** Where loaded features carry no such field, every feature draws in
  one row and a picker opens. Dismissing it writes `''`, so nothing asks again.
- **Formats state their plot** (the protein-domain and RepeatMasker specs).
- **Unset, a mark paints the file's own color, strictly**: a placeholder `0` or
  `0,0,0` is no color. Nothing is written, so a display-level color stated later
  reaches every mark naming none. A written identity scale keeps `0,0,0` black.
- **Precedence**: a stated `encoding.color`, the row's color, the file's, the
  default.
- **No stated key, no legend.**
- **The pickers read the whole view with counts**, and the census lists no
  geometry and no blobs.

## Rejected alternatives

| Alternative | Why |
| --- | --- |
| One row and a chip as the default | The display exists to split features into rows |
| The fewest-valued field in view | A guess the window decides |
| The track's color key, a row per color | Couples two channels, and a file without colors has no key |
| An evidence-based lane rule over the whole view | Still a guess, persisted; sparse SNVs pass any overlap test |
| Single-block is not spliced | Leaves the shadowed `type`, and an unstated plot |
| A `flatten` that keeps the parent's `type` | A grammar change for one display's guess |
| A track-level plot for every display | A second home for the display's grammar (ADR-204) |
| Offering the display only where a scan finds rows | The same guess at menu time |
| Writing the file-color default onto the display or marks | It would beat a display-level color stated later, or be a key nobody asked for |

## Consequences

The pickers' scan applies no `filter`, so a value only filtered features carry is
listed.
