---
name: a-color-pick-moves-its-value-in-the-key
description: "Picking one value's color in the arrangement drawer puts it first in the key and drops the order `scale.domain` declared, because `domain` holds both the color pairs and the key's order. Read before changing `withPairs`."
---

# A color pick moves its value in the key

`rows.color.scale.domain` pairs with `range` by position and also orders the key
(`rowColorKeyScales`). `withPairs` in
`packages/tree-sidebar/src/color/rowColorChoice.ts` rewrites it to the paired
values alone, so picking a color for `c` turns the key `a,b,c,d,e` into
`c,a,b,d,e`, a config's `d,c,b,a,e` into the same, and "Automatic" then leaves
`a,b,c,d,e`. ADR-298 says a pick moves no value in the key.

The shape cannot hold "`d` comes first and takes its dealt color", since a
`domain` entry ahead of a pair needs a `range` entry of its own. The calls open:
write the dealt color of every value ahead of the pick, which makes those values
read as hand-picked, or keep the picks in a map apart from `domain`, as
`rows.colors` does for rows. The second is a config change.
