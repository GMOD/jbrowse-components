---
status: Accepted
summary: "The Settings widget (`ConfigurationEditor`) is a short form of the config's, its adapters' and the drawn display's non-plot slots, and \"Edit as JSON...\" edits the whole snapshot; the recursive accordion tree goes. A track's opens on its name, category and files, the rest behind More settings (2026-12-22). Amends ADR-150"
---

# ADR-252: The settings form is short, and JSON holds the rest

## Status

Accepted (2026-10-27), Colin: "the full config editor is so complex i would
nearly never recommend it", then "do whatever you think is best".

## Context

- The editor rendered every slot of every sub-schema of every display a track
  type declares. With only its adapter set, a BED `FeatureTrack` drew 289 field
  editors under about 90 nested accordions, headed like `display 3
  LinearManhattanDisplay➔mark 1➔encoding➔strokeWidth➔scale`, most labelled
  `show`, `field`, `domain` or `value`.
- Most of that depth is the grammar objects (`encoding`, `facet`, `rows`,
  `rowColor`, `legend`), which "Edit plot..." already edits as text (ADR-204).
- Assemblies and connections embed the same component.

## Decision

- **The form holds what most edits touch.** The config's own slots, minus
  `advanced` ones; a "Data" section of the adapter's slots and those of its
  sub-schemas; a section per sub-schema holding an `adapter` (an assembly's
  `sequence`, `refNameAliases`, `cytobands`); and the drawn display's slots
  minus its plot keys, with a pointer to "Edit plot...". The editor opened
  with no view shows no display.
- **"Edit as JSON..." holds everything else.** The text is the config's
  snapshot, so it shows what is written and a deleted key returns to its
  default. A draft is built as a write would build it, so an undeclared key or
  a bad value is refused under the field, and a new `trackId` is refused.
  The text leaves out a display entry the track fills in by itself (its type
  and derived id, nothing else) wherever the shorter text loads the same
  config; a stub leading the list stays, since the declared order picks the
  default display.
- **A field's reset returns to the track's base**, its config.json entry or
  the one the session added it with (`baseTrackConfig`), built as a node and
  passed to `makeSlotFacade`. A field shows the button only where it differs
  from that base, so a track's own name no longer offers a reset to blank. A
  config with no base (an assembly, a connection) resets to the default.
- **The value editors resync.** A number, JSON or callback field holds a
  draft only while focused; callback mode follows the stored value; a
  `maybeBoolean` is a default/on/off choice.

## Consequences

- A union list (ADR-150's transform steps) loses its type picker and
  reorder buttons; the JSON text edits it.
- Browsing every setting with its description is the config reference's job;
  the dialog links the schema's page.

## Amendment (2026-12-22): a track opens on its name and files

Colin: "this has always felt way too complex for most users to even use", then
"why not use the sidebar, but keep the simplified presentation".

- The form above still opened a VCF track on 13 fields and about 800 words,
  2,565 px tall, most of it the help text of settings few tracks set.
- **A track's form opens on its name, description, category and files** under
  names a user knows ("VCF file", for `vcfGzLocation`). An optional file the
  track lacks, such as a samples table, is a button.
- **"More settings" holds every other field of the form, unchanged, and "Edit
  as JSON..."**, so no setting loses its field.
- **A track whose adapter declares no required file** (GC content, CRISPR
  guides, a multi-bigWig) keeps its data settings in view, since those are the
  track.
- **A file edit waits for Apply**: a URL is not fetched as it is typed, and a
  data file and its index change in one step. An edit not yet applied is lost
  when the drawer shows something else, as closing a dialog would lose it.
- **The text fields write live**, as every drawer does (ADR-208, ADR-298). A
  category is written when the field is left, since one written per keystroke
  would add a category to the track list for each letter. A picked category
  keeps its stored spelling; a new one splits at `>`, so a level holding a `>`
  of its own needs the JSON.
- An assembly and a connection keep the form above. A connection reads its
  file slot as it is typed, to know when it can connect.

Rejected: a modal holding the same four things. It covered the view, sent a
track with no file back to the full form, and left 30 adapter settings with no
field outside the JSON.
