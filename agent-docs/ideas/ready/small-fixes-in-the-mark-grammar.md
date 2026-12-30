---
name: small-fixes-in-the-mark-grammar
description: "What two passes over this shelf left: a jexl member access on a made row's flat field, a held payload read by the current plot's indices, four displays answering one clustering gate four ways, and a 1 px link that answers a hover."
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

## Four displays answer one clustering gate four ways

`TreeSidebarMixin`'s `autoClusterReady` hook is overridden by each display that
has rows, and no two agree on what a declared run waits for: the mark display
reads `rowListingSettled && dataSettled && shownRows > 1 && rowCompare`, the
wiggle display `shownRows > 1 && dataSettled && matrixScaleSettled`, the variant
display `clusteringReady && shownRows > 1`, and the MAF display the base hook's
`drawnRows.length > 1` alone — no data wait and no terminal. MAF is sound as it
stands, for two facts neither stated nor tested: its run fetches its own matrix
(`LinearMafClusterIdentityMatrix` takes the adapter config and the regions), and
`drawnRows` comes from the adapter's species list in one write rather than
growing as regions land, which is exactly what `discoveredRows` does and what
two of the mark display's fixes were about. The call is whether the base hook
should carry the data wait, which would reach all four at once.

One residual under the wiggle display's gate, found by a reviewer 2026-12-30
and narrow enough to leave: its `holdsScores` walks every source of every held
payload, while the domain it waits for comes from `statsInView`, which filters
to `autoscaleSourceNames` — the drawn rows — inside the settled blocks. So a
payload held for an off-screen region, or for a row no longer drawn, reads as a
score the domain will never place. On a log axis with the on-screen region
refused that holds the run shut, where the terminal was meant to open it.
Filtering the predicate by the rows the domain walks is the fix; it flips the
pin at `clusterAutorun.test.ts`'s "waits for the domain while scores are
loaded", whose fixture is that disagreement written down (`numFeatures = 1` and
no stats), so it wants the same care the pin it would flip was given.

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

What the shared test needs, read 2026-12-30: `sectionsOn` compares one string,
and no field of `request.layers[i]` is the equivalent — the layer specs are the
whole declaration, so a per-read comparison is a deep one over every mark. A
cheap test wants a key per mark written where the request is built, which puts
it in `CoreGetEncodedLayersArgs`, the shape the published request builders take
(`66867004b6`) and a plugin composing the display can send. That is the reason
this is not a quiet fix: it is a change to a published request shape for a
fault ADR-006 already accepts the consequences of. Thirty-odd readers index
`region.layers`; the four above are the ones that cross a payload's index with
the current plot's arrays rather than reading a layer to draw it.

## Ruled out

- Empty tables through every step return 0 rows, and one-value or empty ramp
  domains give finite colors.
- `pileup` scanning every row costs 247 ms for 50,000 rows at depth 5,000.
- A missing `size` value drawing the thinnest link stroke is deliberate.
- A branded color type is already declined in `colorBits.ts`.
