---
name: small-fixes-in-the-mark-display
description: "Reproduced faults of the mark display left by the 2026-12-24 review: bins of two widths cut at the fetch edge, links drawn once where a stretch shows twice, a link's hover searching every link, a smoothed line breaking under a narrow frame, a Save filter at a bigWig cut."
---

# Small fixes in the mark display

Each was reproduced with a probe on 2026-12-24 and left for the reason given.

## Bins of two widths are cut at the fetch edge

`binnedFetchRegions` (`markRequest.ts`) widens a fetch to the edges of the widest
bin drawn, so a second mark whose width does not divide it counts short in the
bin across that edge: 500 and 300 bp bins, a fetch from 3,700, a bar of 10 where
30 is right. A pan inside the loaded span shows it. Read out to every drawn
step's edges and keep the loaded span as asked, the way `windowPadBp` pads a
line's, and test whole bins against the span read. Two such widths drawn at once
are rare.

## A stretch shown twice draws its links in the first region

With `ctgA:0-1000` beside itself or `ctgA:500-1500`, `createLinkOwners`
(`linkOwners.ts`) keys a curve by refName and bp, so the copy in the second
region is dropped where a rect draws in both. Keying a foot by the region it
places in also has to answer a record fetched into a region its near foot is
outside of, which would then draw a curve from off that region's edge.

## A link's hover searches every loaded link

A link spans the view, so `nearestMarkHit` asks its Flatbush with no bp bound and
gets every instance back to sort: 14.8 ms a pointer move at 100,000 links, where
asking each instance in turn takes 2.7 ms. The index costs the worker 7.9 ms and
3.84 MB a fetch. A `hit` kind in `MARK_SPECS` that walks the instances drops the
`index` lane from the link, which ADR-196 kept without measuring it.

## An arc over the screen from two regions off it is missing from the key

`scanChunk` (`keyOnScreen.ts`) keys a link across regions by its feet, so one
crossing the screen with both feet off it keys nothing and its hover names no
category.

## A smoothed line breaks where its data does not

Behind a `window` with `frame: [-1, 1]` and no `gapBp`, 77 of 499 segments of an
irregularly spaced series were missing, 11 under `[-2, 2]` and none at the
default. `frameSpanBp` (`pathSeries.ts`) breaks past the median span of the
frame, which a frame of three rows passes often. Measuring the break over at
least the default 21 rows fixes it; the median rule is documented, so check a
sparse track's picture first.

## Save track data drops a bigWig record on a filter's cut

`score >= 0.7` drew 9,786 records and saved 9,771, since the plot tests a float32
lane with the cut rounded alike and the export tests the feature's float64
(`getTest`, `fieldPredicate.ts`). A cut with a finite float32 spelling agrees.
