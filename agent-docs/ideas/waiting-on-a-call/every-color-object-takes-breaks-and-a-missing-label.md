---
name: every-color-object-takes-breaks-and-a-missing-label
description: Only the mark display's color object takes `legend.values` and `legend.missingLabel`. Adding them to the other color objects is additive and can follow 5.0.0, once someone says which keys want them.
---

# Every color object takes `legend.values` and a missing label

Only the mark display's `color` declares `legend.values` and
`legend.missingLabel` (`markColorConfigSchema.ts`); elsewhere they are refused as
undeclared. The rule is that they join an object only where its key reads them.
Additive, after 5.0.0 (ADR-120). protein3d 2.0 declares `legend.missingLabel` on
its own channel, a reason to lift both into `ColorLegendSlots` once someone says
which keys want them. `unknown` (d3's color for values a `domain` omits) follows
the same rule; synteny and MAF paint categories through their own code.
