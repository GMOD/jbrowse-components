---
status: Accepted
summary: "`rows.annotations` on `Rows` lists `RowAnnotation` entries, each a 12 px categorical color column beside the row labels keyed by `legend.title`; none on `name` or the `rows.color` field, and one decision over the rows drawn picks the columns, label lines and keys. Amends ADR-207"
---

# ADR-260: Row annotations are color columns beside the row labels

## Status

Accepted (2026-11-09). Amends
[ADR-207](adr-207-a-rows-color-resolves-once-and-shows-beside-its-label.md);
builds on
[ADR-160](adr-160-a-rows-color-is-one-categorical-channel-on-the-row-axis.md) and
[ADR-257](adr-257-the-row-axis-owns-its-settings.md).

Amended (2026-12-12): a column is 12 px, not 8; 8 px did not read on a
projector.

## Context

A row took one color, so a reader could never show two attributes against the
same clusters, as ComplexHeatmap's row annotation and IGV's attribute panel do.
Each display also built its own sidebar props for the export.

## Decision

- **`rows.annotations` sits on `Rows`, beside `filter`**, on displays whose rows
  carry attributes. It names no row, so a reset and a field change keep it.
- **Each entry** is `field`, `scale` and `legend.title`; a string is the field.
  An entry with none, or on `name`, is refused. One on the `rows.color` field
  draws nothing of its own.
- **Categorical only**; a row with no value leaves a gap.
- **Each deals from a palette of its own**, by its place in the config list, so a
  column keeps its colors and two columns never start on one color. A pale lap
  stops at an OKLCH lightness of 0.85.
- **One decision says which columns draw** (`rowAnnotationColumns`), read by the
  columns, their label lines and their keys.
- **A column is 12 px at every row height**, the label font size. Labels cover
  the first region's data, so every px of sidebar hides a px of plot: five
  columns and a row color take 72 px against 48 at 8 px. That plot is the price
  of a column a projector reads; at 8 px it did not.
- **Two or more columns take a label line each above the first row.** It costs
  height, not width. A lone column's key titles it.
- **Each has a key**, listing only drawn values, since its entries focus nothing.
- What draws nothing says so in a notice (`rowAnnotationNotices`).
- **`rowSidebarProps` states the sidebar once**, for screen and export.

## Consequences

Several annotations show several keys. A mark display over a VCF or MAF draws
none from a samples table
(`ideas/ready/a-row-listing-carries-its-rows-attributes.md`).

## Rejected

- **`attributes`.** It names the data, not the mark.
- **`strips` or `rows.axis.strips`.** The band label is the strip, and `axis`
  holds drawing toggles.
- **`sideColors`.** Where the colors sit, not what they show.
- **`rows.color` as a list.** The first entry would paint marks and focus rows
  and the rest would not.
- **An entry defaulting to `name`.** A missing field loaded as a column that
  never drew.
- **An annotation on the `rows.color` field.** One attribute in two palettes.
- **Rotated headers.** They need about 12 px of pitch.
- **A toggle for the labels.** Two unnamed columns are unreadable.
- **A hover tooltip as the only naming.** A figure has no hover.
- **One shared palette.** EUR, GBR and male were one blue.
- **A `width` option, or a 4 px column.** A default nobody should tune, and too
  thin beside text.
- **One shared `legend.title`.** Each column is another attribute.
- **A sequential ramp.** No scale type, domain or ramp key on the entry.
- **The colors stored on the row.** A row has two colors already.
- **A line per display.** The next field would miss one.
