---
name: small-fixes-in-the-mark-grammar
description: "What the 2026-12-30 pass over this shelf left: a jexl member access on a made row's flat field, a reciprocal mate call that still collapses, a step field two readers disagree about, a NaN that is present to one filter spelling and missing to the other, and smaller marks and payload items."
---

# Small fixes in the mark grammar

Most of these come from the rules for reading a value (dotted path, missing,
number or text) being restated in places that disagree.

## A jexl `feature.tags.HP` reads nothing off a made row

Behind a `coverage` under `facet: 'tags.HP'`, a jexl `feature.tags.HP` reads
nothing, where `get(feature,'tags.HP')`, a predicate and a `groupby` all read the
section's value: the made row honestly holds one flat field called `tags.HP` and
no `tags` object, so jexl's own member access finds nothing to walk. Reproduced
again 2026-12-30 and declined that day: the two fixes are synthesizing a nested
record the row never had, or teaching `fieldReader` to read a bare
`feature.a.b` expression as a dotted path, which changes an `#api` reader for
every channel in every plugin to reach a spelling that already has two working
forms. Nothing in the 2026-12-30 fixes has to be undone if it is taken later —
it hangs off `tableReader` and `buildJexlContext`.

## A second event on one pair of loci, stated the other way round, still drops

`mates` now keeps two records that state one pair of spans the same way round
(2026-12-30), which was the reported fault. Two that state it from opposite
ends still collapse, because the rule drops a record whose reversed pair was
already admitted and nothing in the key tells a reciprocal call from the far
half of one junction. A merged VCF writing one call from each side loses one.
Separating them needs something the key cannot see — a record identity, a
sample, an `svType` — and guessing wrong brings back the doubled junction the
dedup exists for, so this wants a decision rather than a patch.

Left as it now is, deliberately: two ALTs of one record resolving to one pair of
loci usually differ in orientation (`A[ctgB:100[` against `A]ctgB:100]`), which
are different junctions the old key dropped one of silently. Two byte-identical
ALTs now draw twice; that input is malformed, and the narrow rule — keep the old
collapse among one record's alleles while separating records, one extra
per-record key — waits for a file that shows the duplicate.

## A step field spelled `jexl:` is called broken and runs anyway

`markProblems.ts:787` (and the validator's generated copy) reports
`step-field-expression` for any `isJexl(ref)`, while `stepReader` resolves
`jexl:feature.X` to the plain name `X` and the worker runs it. So
`groupby: ['jexl:feature.X']` draws a notice in the track's corner and works.
One of the two is wrong: either the notice narrows to the refs
`plainFieldName` cannot resolve, or the reader refuses the spelling the notice
already refuses.

## A number column's NaN is present to one reader and missing to the other

`numberTest` (`fieldPredicate.ts:271`) computes `const missing = v !== v`, so a
NaN in a typed lane always tests as missing, while `missingOf` holds that a
number is never missing, so the same value read through `get` tests as present.
For every column that sets `nanIsAbsent` the two agree; a column holding a
genuine NaN without the flag (`bigWigFeatureTable.ts` sets it false) is where
they part, and `valid` and `noneOf` verdicts flip between the spellings of one
filter. Honoring the flag in the lane means a new field on `PredicateLane` plus
a branch in the compiler that every plain-name numeric filter in alignments and
variants runs through. Found 2026-12-30 while reading the lane the
dotted-filter fix moved one spelling onto.

## Two colour sentinels one line apart

`markEncoding.ts` names them `FALLBACK_COLOR` (grey, what a callback answering
no string paints) and `INVALID_COLOR_ABGR` (magenta, what a mark with no known
scale paints), one line apart in one module, so the next reader picks the wrong
one by sight.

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

## Ruled out

- Empty tables through every step return 0 rows, and one-value or empty ramp
  domains give finite colors.
- `pileup` scanning every row costs 247 ms for 50,000 rows at depth 5,000.
- A missing `size` value drawing the thinnest link stroke is deliberate.
- A branded color type is already declined in `colorBits.ts`.
