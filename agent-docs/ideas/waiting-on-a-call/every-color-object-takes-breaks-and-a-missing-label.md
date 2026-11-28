---
name: every-color-object-takes-breaks-and-a-missing-label
description: Only the mark display's color object takes `legend.values` and `legend.missingLabel`. Adding them to the other color objects is additive and can follow 5.0.0, once someone says which keys want them.
---

# Every color object takes `legend.values` and a missing label

The mark display's `color` declares `legend.values`, the values its categorical
key lists and their order, and `legend.missingLabel`, the key's name for a
feature with nothing in `field` (`markColorConfigSchema.ts`). The source's rule
is that the two join another color object only where its key would read them;
the alignments, canvas, variant and MAF color objects declare neither, so a
config spelling them there is refused as an undeclared key.

Adding them is additive: no slot path moves, so it can land after the 5.0.0
freeze (ADR-120). The call is which displays' keys want them.

A consumer outside this repo: jbrowse-plugin-protein3d 2.0 speaks
`encoding.color` and declares `legend.missingLabel` on its own channel, so a
residue highlighter names its background row ("KRAS") rather than "(no
value)". That is a reason to lift both members into `ColorLegendSlots` when
the call is made, not a reason to make it now.

`unknown`, d3's color for every value a `domain` leaves out, follows the same
rule and is declared wherever a key names its row Other. The synteny and MAF
color objects paint their categories through code of their own and join when
that code reads it.
