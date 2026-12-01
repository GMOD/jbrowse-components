---
name: jb2export-modifier-tables
description: The jb2export track-modifier tables are the last big hand-maintained list in the docs. They stay per-track-type prose, guarded by a presence-only checker over the modifiers registry. Read before adding a modifier or a checker.
---

# The jb2export modifier tables

**Ruling**: keep the per-track-type prose tables in
`products/jbrowse-img/README.md` (mirrored to the site by `generate-img-doc.ts`)
and add a presence-only checker: every key of `modifiers`
(`packages/launch-args/src/displaySettings.ts`) is named under
`## Track modifiers`, about 30 lines. They were not drifted when checked, so it
is a gate before a gap opens.

Declined: mapping `on` to headings (`color` rightly appears under three, so it
needs allowances, and a checker with allowances gets ignored), and one generated
table (it loses the per-category wording, and needs a tag on every entry).
