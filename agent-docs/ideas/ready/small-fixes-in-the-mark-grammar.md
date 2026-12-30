---
name: small-fixes-in-the-mark-grammar
description: "Value-reading faults in mark transforms and jexl colors: a dotted filter hides every row after flatten or mate, a missing field fails the layer under alpha, randomColor paints numbers alike, mate and aggregate grouping rules."
---

# Small fixes in the mark grammar

Most of these come from the rules for reading a value (dotted path, missing,
number or text) being restated in places that disagree.

## A dotted filter hides every row after `flatten` or `mate`

A mark `filter` on `INFO.AF>=0.1` after `flatten` of `samples`, or on
`mate.refName=ctgB` after `mate`, draws nothing, while the same filter as
`jexl:` works. Reproduced with a test through the display config and worker
path. In `predicateLane` (`featureTransforms.ts`), read a dotted or `jexl:`
field with `fieldReader(field, jexl)` over `table.row(i)` and drop the two
special branches.

## One feature missing a field fails the layer under `alpha`

A color of `jexl:alpha(feature.c, 0.5)`, `hsl` or `colorString` over data where
one feature lacks `c` throws `Cannot read properties of undefined (reading
'trim')`, and the region's request fails; an unparsable name such as `'nope'`
paints black instead of the invalid-color magenta. Both reproduced with a test;
that nothing catches the throw is from reading. Have the three helpers in
`packages/core/src/util/jexl.ts` return `undefined` when the input is not a
string or fails `isCssColor`, leaving `colord`'s tested black fallback alone.

## `randomColor` paints every number the same

`jexl:randomColor(feature.HP)` gives HP 1, 2 and 3 one color, and a one-element
list throws. Reproduced with a test: a number has no `length`, so the hash loop
in `randomColor` (`util/color/index.ts`) never runs. Hash `valueText(value)` as
`categoricalColor` does, which keeps the colors of string inputs.

## `mate` drops a different event that shares both spans

Two BEDPE records on one span, from samples s1 (score 3) and s2 (score 90),
leave only s1, so a later `score >= 50` filter draws nothing; read pairs with
the same two starts collapse the same way. The behavior was reproduced with a
test; that it is worth changing is a judgment. In `mates`
(`featureTransforms.ts`), drop a record only when the reversed pair was already
admitted, keep today's rule when both ends are the same, and update the
`MateStep` doc sentence.

## `aggregate` and `distinct` count missing values their own way

With `AF=.,.`, which parses to `[undefined, undefined]`, grouping by `AF` makes
a group named `,` apart from the missing group, and `''` and an absent field are
two groups, where the facet and color key see one. Reproduced with a test. In
`groupKey` (`stepTables.ts`), return `undefined` when `isMissing(value)`, use
`valueText` for longer lists, route `''` through it in `groupRows`, and keep `1`
and `'1'` apart as the config docs state.

Behind a `coverage` under `facet: 'tags.HP'`, a jexl `feature.tags.HP` reads
nothing, where `get(feature,'tags.HP')`, a predicate and a `groupby` read the
section's value: the made row holds the dotted name and no `tags`.

An `aggregate` also joins a list it groups by into text, so with
`groupby: ['FILTER']` a later `oneOf: ['s50']` finds nothing on a record holding
`['q10', 's50']`, where the same filter ahead of it matches.

## Unused color code beside a second packed layout

`colorClasses.ts` in the features plugin calls `formatHEX(parseCssColor(css))`,
which `cssColorToHex` already does, and pairing that layout with the `abgr`
helpers swaps red and blue with no error. From reading. Switch the call, and
delete the functions in `util/color-bits/` that have no caller; the folder is
not a published subpath.

## Ruled out

- Empty tables through every step return 0 rows, and one-value or empty ramp
  domains give finite colors.
- `pileup` scanning every row costs 247 ms for 50,000 rows at depth 5,000.
- A missing `size` value drawing the thinnest link stroke is deliberate.
- A branded color type is already declined in `colorBits.ts`.

## A link whose two feet land on one px answers a hover over blank canvas

`pairHalf` 0 makes both radii 0, and the Canvas2D ellipse, the SVG arc and the
GPU hull all collapse, while `curveBox` still returns a box a stroke wide and
`hitNearest` answers distance 0 inside it. A `line` floors at `LINK_LINE_MIN_PX`
(2.5 px) and the curve shapes at nothing, so the same 1 bp event inks under
`interpolate: linear` and vanishes under `dome`. Reproduced 2026-12-30: ink box
`{left: 499, top: 99, 2x2}`, SVG `A0 0 0 0 1`, hits at (500,100), (500,99) and
(501,100) all distance 0.

Left alone deliberately: a floor on the span changes how every sub-pixel mark
inks, which wants before-and-after captures rather than a quiet fix, and the
phantom target is at least how a reader finds a 1 bp insertion today.

## The wiggle display's clustering gate has no terminal escape

`LinearWiggleDisplay`'s `autoClusterReady` (`model.ts:493`) leans on
`matrixScaleSettled` with `d.sources.some(s => s.numFeatures > 0)` as its
`holdsScores` and no uniform region wait. Per-source counts are the right
granularity there and its rows come from a listing, so the clipping fault the
mark display had does not obviously apply — but it is the same gate shape, and a
refused or failed region leaves it shut with no notice, which is what `svgReady`
now answers for the mark display.

## A held payload is read by the indices of the plot that replaced it

`region.layers[i]` is mark `i` of the plot that was current when the region was
fetched, and every main-thread reader indexes it with the plot that is current
now: `statsInView`'s `folded` set, `skippedFeatures` (`model.ts:867`),
`sparseRows`' `regionGaps`, the key's `showsMark`. Replace or reorder the marks
and, until each on-screen region's refetch lands under the scrim, old layer 0 is
folded as new mark 0 — wrong values in a domain for the length of one fetch.
ADR-006 chooses to keep drawing stale data, so this is within what it accepts,
but the indexing is not something it states.

`MarkRegionData` carries its own `request`, whose `layers` are one per mark it
was fetched for, so a reader can tell a payload from another plot; `sectionsOn`
already guards the facet field that way. One shared "this payload answers for
this plot" test would cover every reader at once. Found 2026-12-30 by the row
list going empty when `applyDefaultPlot` wrote an empty `marks` list, which is
fixed at its own site.
