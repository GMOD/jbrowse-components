---
id: sv-core
title: "@jbrowse/sv-core"
description: "Breakpoint split view launchers, the breakend chain walk, and connector drawing constants shared by the alignments and split-view plugins"
---

Auto-generated from exported functions tagged `#api` in the source. See
[imports and re-exports](/docs/developer_guides/imports_and_reexports) for how to
import these from a plugin.

## breakendLocKey

A breakend locstring reduced to the form two spellings of one locus compare
equal in: case-folded, since a record's CHROM and ALT can differ in case
(nanomonsv writes `chr3` and `CHR3`).

For grouping ends without an assembly, not for navigation: `chr10` against
`10` needs `toCanonicalRefName`.

```ts
import { breakendLocKey } from '@jbrowse/sv-core'

function breakendLocKey(locString: string): string
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## breakendTickPx

Screen-x of the far end of a breakend's direction tick at screen-x `x`.
`keepsDir` is genomic (see `breakendKeepsDirections`); `reversed`, required,
is whether the displayed region is reversed, which mirrors it on screen.

```ts
import { breakendTickPx } from '@jbrowse/sv-core'

function breakendTickPx(
  x: number,
  keepsDir: number,
  reversed: boolean,
  lengthPx?: number,
): number
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## breakpointBpPerPx

bpPerPx that fits `windowSize` bp on each side of a breakpoint across the
view width. Falls back to a zoomed-in default when no window is requested.

```ts
import { breakpointBpPerPx } from '@jbrowse/sv-core'

function breakpointBpPerPx(windowSize: number, width: number): number
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## breakpointSplitViewId

Stable id for the breakpoint split view a given launcher spawns, so repeated
launches from the same place reuse one view instead of stacking a new one
each time. `ownerId` is the launcher: a spreadsheet view (shared by the
sheet's row menu and the SV inspector's chord clicks) or a variant feature
widget. Always build the id here: a respelled prefix silently opens a second
view.

```ts
import { breakpointSplitViewId } from '@jbrowse/sv-core'

function breakpointSplitViewId(ownerId: string, assemblyName: string): string
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## getBreakendAssemblyRegions

Loads the assembly for a breakend feature and resolves the two regions its
endpoints span. Throws if the assembly, its regions, or either endpoint's
region cannot be found.

```ts
import { getBreakendAssemblyRegions } from '@jbrowse/sv-core'

function getBreakendAssemblyRegions(opts: {
  feature: Feature
  session: AssemblyHost
  assemblyName: string
}): Promise<{
  assembly: Assembly
  coverage: {
    pos: number
    matePos: number
    refName: string
    mateRefName: string
  }
  region: BasicRegion
  mateRegion: BasicRegion
}>
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## getBreakendCoveringRegions

The two canonical-refName junction positions a breakend/SV feature spans,
through `junctionEnds`; a record with no other end spans the feature's
extent.

```ts
import { getBreakendCoveringRegions } from '@jbrowse/sv-core'

function getBreakendCoveringRegions(opts: {
  feature: Feature
  assembly: Assembly
}): { pos: number; refName: string; mateRefName: string; matePos: number }
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## junctionFlipsPanel

Whether the panel on the right of a junction reads against the panel on its
left: the two ends, each judged by `panelIsTurned` on its own side, want
different turns. Deletions, duplications and translocations join ends that
face the same way and are not flipped; an inversion's two ends (both keeping
left, or both right) are. A panel's orientation is the parity of these flips
along the route from the first panel, which stays forward.

```ts
import { junctionFlipsPanel } from '@jbrowse/sv-core'

function junctionFlipsPanel(leftKeeps: number, rightKeeps: number): boolean
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## junctionKeys

The key of the junction each record states, one per record: records of one
junction share it. `positionKey` files a record by its two ends, by default
their positions and the sides they keep, and a pair whose halves disagree on
those is joined by MATEID where both halves are in `records`.

```ts
import { junctionKeys } from '@jbrowse/sv-core'

function junctionKeys<R extends PairableRecord>(
  records: readonly R[],
  positionKey?: (record: R) => string,
): string[]
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/junctionKeys.ts)

## linearGenomeViewOf

A feature widget's view when a launch can copy its tracks: a linear genome
view, never a circle, whose tracks have displays a linear panel cannot draw.

```ts
import { linearGenomeViewOf } from '@jbrowse/sv-core'

function linearGenomeViewOf(view?: {
  type: string
}): LinearGenomeView | undefined
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## navToLoc

Navigate a feature widget's view to `locString` on the genome the widget's
track is on. A view that cannot navigate to a locus, such as the circular
view, opens the locus in a linear genome view of that genome with the track.

```ts
import { navToLoc } from '@jbrowse/sv-core'

function navToLoc(
  locString: string,
  model: IAnyStateTreeNode,
  grow?: number,
): void
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## pairedEndsLocString

A paired record's two ends as one loc string an LGV opens side by side,
`windowBp` either side of each junction. Across two contigs each panel is
turned so the sequence its end keeps reads left to right into the join; on
one contig the panels run in genome order, unturned, and merge into the
single span between them where they touch. `undefined` for a record with one
end.

```ts
import { pairedEndsLocString } from '@jbrowse/sv-core'

function pairedEndsLocString(
  feature: Feature,
  windowBp: number,
): string | undefined
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## panelIsTurned

Whether the panel showing an end has to be turned for the join to read left
to right across the seam: an end keeping the sequence to its RIGHT is
reversed on the left panel, one keeping its LEFT is reversed on the right.

```ts
import { panelIsTurned } from '@jbrowse/sv-core'

function panelIsTurned(keeps: number, side: 'left' | 'right'): boolean
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## placesBothEnds

Whether a launch can open both of a junction's ends: false where either is on
a contig the assembly lacks, such as a decoy or a virus. True until the
assembly has loaded, when it cannot say.

```ts
import { placesBothEnds } from '@jbrowse/sv-core'

function placesBothEnds(
  session: AssemblyHost,
  assemblyName: string,
  opts: { own: JunctionEnd; mate: JunctionEnd },
): boolean
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## splitRegionAtPosition

Splits a region at `pos` into two halves that both include `pos`, so a
breakend there stays visible in each.

```ts
import { splitRegionAtPosition } from '@jbrowse/sv-core'

function splitRegionAtPosition<
  T extends { refName: string; start: number; end: number },
>(
  region: T,
  pos: number,
  assemblyName?: string,
): [T & { assemblyName?: string }, T & { assemblyName?: string }]
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)

## svMateLocus

Where a record's other end is, in the feature's own refName namespace and
0-based: the junction `junctionEnds` puts there, so a chord lands where the
split view opens. `undefined` when the record names no other end (an SNV, an
indel).

```ts
import { svMateLocus } from '@jbrowse/sv-core'

function svMateLocus(
  feature: Feature,
): { refName: string; pos: number } | undefined
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/sv-core/src/util.ts)
