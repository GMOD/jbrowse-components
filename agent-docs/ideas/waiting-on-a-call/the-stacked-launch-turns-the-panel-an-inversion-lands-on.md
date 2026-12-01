---
name: the-stacked-launch-turns-the-panel-an-inversion-lands-on
description: The stacked breakpoint split view never reverses a panel, so an inversion opens as two forward windows that read against each other; turning each panel by the rule the single-row launch already has fixes the picture.
---

# The stacked launch turns the panel an inversion lands on

`navToSingleLevelBreak.ts` turns a panel by `panelIsTurned`, only across contigs.
`navToMultiLevelBreak.ts`, the shape every launch defaults to, never sets
`reversed`, so an inversion opens as two forward windows that read against each
other (worst at a foldback). Turning each by `panelIsTurned`, the first forward:

- **Past two panels the turns compound**, and neither `ChainStop` nor `PanelStop`
  carries an orientation.
- Decide how `mirror` composes with a turned panel.
- The overlay needs nothing (`placeOnRow`, `Variants.test.ts`).

The first piece of [route-as-a-launch-input](../ready/route-as-a-launch-input.md);
not
[straighten-an-inversion-by-reversing-its-span](straighten-an-inversion-by-reversing-its-span.md).
The call is the default; flipping is recommended. Undo is not one click: panels
open with `hideHeader: true`.
