---
status: Accepted
summary: "In the linked view a read fill no field paints, with no per-base layer drawn, paints by insertSizeAndOrientation by derivation, so a config, spec or tables caller writing unit chain alone gets the menu's colors. The toggle writes no color. Amends ADR-290"
---

# ADR-292: The linked view paints a plain fill by insert size and orientation

## Status

Accepted (2026-11-29): Colin approved it from captures of a config-written
linked view before and after at three loci, and a probing review ruled ship.
Amends [ADR-290](adr-290-a-molecule-that-folds-back-over-itself-steps-down-a-row.md),
whose fold reads as two unrelated reads while the reads are grey.

## Context

- The linked view (`unit: 'chain'`, the menu's "View as pairs/link
  supplementary alignments") colored its reads only through `setUnit`, which
  wrote `insertSizeAndOrientation` over the plain fill on entering and the
  plain fill back on leaving. A config, a session spec, the tables API, R or
  the CLI writing `unit: 'chain'` alone ran no action, and its reads stayed
  grey.
- Since ADR-290 a fold takes two rows, one strand each. A cold reader and a
  design reviewer (round 6 of the long-read SV panel) both ranked the two-row
  picture best of four with the reads colored by strand and worst of four
  with them grey.
- Ten linked-view tracks in the figure specs wrote the color beside the unit
  for this reason alone.

## Decision

- **`colorSetting` resolves the unit** (`unitColorSetting` in
  `shared/alignmentsColor.ts`, read by `configSlotViews`). Under
  `unit: 'chain'`, a fill no field paints, the plain fill or a constant, with
  no `pileup.bases` layer drawn, paints by `insertSizeAndOrientation`. A
  written field paints as written, and under a per-base layer the plain fill
  stays the backdrop its marks read against. `colorEncoding`, `colorField`,
  the read bake, the key and its title and Color by's ticks read it, so SVG
  export and jbrowse-img, which draw through the display model, do too; the
  tables host composes `configSlotViews` and reads it there. `writtenColor` stays the channel as written, which
  every write builds from.
- **`setUnit` writes no color on entering.** Leaving still drops a written
  `insertSizeAndOrientation`, under no per-base layer: a session saved by the
  old toggle carries it, and without the drop it would keep a color nobody
  picked. A field picked in the pileup and carried through the linked view is
  dropped the same way, as it was before.
- **Color by's Default and Solid color... grey out in the linked view while
  insert size and orientation paints**, with help text naming the toggle, and
  no per-base layer draws. Both write a fieldless fill, which the linked view
  paints by insert size, so a click on either would change nothing on screen;
  the Insert size and orientation radio ticks, being what paints. With another
  field written (`strand`, a tag) they stay live, since Default then does
  change the picture.
- **A display whose color schema implies a field of its own keeps what it
  wrote** (`paintedColorSetting`): the synteny display's plain fill is
  `strand`, so it has no plain fill for the linked view to repaint, and a
  constant written there paints as written.

## Consequences

- A config-written linked view paints as the menu's: a fold's arms light red
  and blue, discordant pairs by orientation and insert size, the key and the
  tables saying the same.
- The linked view has no grey: a reader wanting plain reads there turns on a
  per-base layer or leaves the linked view.
- A secondary alignment loses ADR-291's pale tint in the linked view, since
  that tint marks the plain fill, as it already did under the menu's color.
- Paired RNA-seq in the linked view paints spliced pairs as long inserts, and
  outward or unmapped-mate pairs by orientation, as the menu's color did. On
  `paired_rnaseq.bam` over ctgA:1-60,000, 119 of 261 primary reads paint RL,
  35 long insert, 28 unmapped mate and 79 normal.
- Single-end reads paint Normal grey, keyed "Normal" where the plain fill
  keyed "Reads".

## Rejected

| Option | Why |
| ------ | --- |
| Leave it to the menu action | Every config-built linked view stays grey, and every spec, tables caller and CLI command has to know to write the color beside the unit; ten figure-spec tracks did |
| A setting, such as a `readConnections` or `unit` member saying whether the linked view colors its reads | A toggle for a default with one right answer; the field it would turn on is already one written `encoding.color` away |
| Writing the color into the config when the unit is read in | A snapshot written back differs from the one the author wrote, and a spec reopened from it carries a color its author never named |
| A written constant paints as written, so the linked view derives only a fill nobody wrote (`written.value === undefined` in `unitColorSetting`) | A track with a hand-picked solid color would stay solid when its user turns on the linked view, where the pair colors have always taken over and the solid color comes back on leaving. Colin kept that on 2026-11-08, when a review proposed the same condition for `setUnit`; the cost is Solid color... greyed out in the linked view |
