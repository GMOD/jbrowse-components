---
name: small-fixes-in-the-mark-grammar
description: "Value-reading faults in mark transforms and jexl colors: a dotted filter hides every row after flatten or mate, a numeric facet field turns to text, a missing field fails the layer under alpha, randomColor paints numbers alike, mate and aggregate grouping rules."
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

## A numeric facet field turns into text after `coverage` or `aggregate`

With `facet: 'strand'`, a `coverage` and a formula testing `feature.strand ==
-1`, both sections come out positive, so a mirrored plot is silently wrong;
`feature.HP + 1` likewise gives nothing. Reproduced with a test. In
`SectionTable.own` (`featureTransforms.ts`), answer the section's first raw
value whenever `values` exists, keeping the label path for category columns, and
change the expectation of `'1'` and `'2'` in `featureTransforms.test.ts`.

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
