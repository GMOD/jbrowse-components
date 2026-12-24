---
id: modifications-utils
title: "@jbrowse/modifications-utils"
description: "Pure MM/ML base-modification tag parsers (methylation, etc.)"
---

Auto-generated from exported functions tagged `#api` in the source. See
[imports and re-exports](/docs/developer_guides/imports_and_reexports) for how to
import these from a plugin.

## admitsSeveralCytosineContexts

Whether `mask` admits more than one level, so a call's level tells it apart
from the others drawn beside it.

```ts
import { admitsSeveralCytosineContexts } from '@jbrowse/modifications-utils'

function admitsSeveralCytosineContexts(mask: number): boolean
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/cytosineContext.ts)

## cytosineContextBit

The level bit of the context the cytosine at read position `pos` sits in,
when `mask` (`cytosineContextMask`) admits it, and 0 when it does not or the
base is no cytosine; one walk of at most three bases answers both. Under
'all' a cytosine the sequence cannot settle answers a bit that
`cytosineContextLevelOf` names no level for. A caller keeping the call keeps
this bit as its context.

The context is read on the template (the strand the C is on), 5'->3'.
For forward reads the stored sequence is the template, so we read forward from
`pos`. getModPositions works reverse-strand reads in stored-sequence space,
where the template runs backwards and complemented, so we read backwards from
`pos` and complement each base before matching.

**Char codes, not characters, and that is the whole shape of this function.**
Folding case with `& ~0x20` on the code and comparing numbers keeps a probe
to arithmetic, where lower-casing the character and the pattern base beside
it is two string operations per base. It is asked at that volume: the
fill-unmarked methylation walk asks up to twice for every aligned base of
every read (getMethBins), and bisulfite asks at every candidate cytosine.
`plugins/alignments/benches/modFillView.bench.ts` measures the saving within
the phase this runs in, which differs from the saving in isolation.

`charCodeAt` past either end of the string is NaN and `NaN & ~0x20` is 0 — an
index no base test admits and the complement table holds -1 at — so the
walk runs off the read as an unsettled context with no separate bounds test.
`features/modCoverage/readBaseCounts.ts` folds case the same way and notes it.

```ts
import { cytosineContextBit } from '@jbrowse/modifications-utils'

function cytosineContextBit(
  seq: string,
  pos: number,
  isReverse: boolean,
  mask: number,
): number
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/cytosineContext.ts)

## cytosineContextLevelOf

The level a `cytosineContextBit` names, none for 0 or an unsettled cytosine.

```ts
import { cytosineContextLevelOf } from '@jbrowse/modifications-utils'

function cytosineContextLevelOf(bit: number): CytosineContextLevel | undefined
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/cytosineContext.ts)

## cytosineContextMask

The mask `matchesCytosineContextMask` tests, built once per read or region
rather than per base. See `CytosineContexts` for what a set of levels admits.

```ts
import { cytosineContextMask } from '@jbrowse/modifications-utils'

function cytosineContextMask(contexts: CytosineContexts): number
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/cytosineContext.ts)

## getMethBins

Bins per-read base modifications and their probabilities onto the reference
offsets of `window` (the whole read without one), indexed from `refStart`.
Only cytosines in `context` are considered (default CpG), one key or a set
of levels such as `['CHG', 'CHH']`: plants methylate CHG and CHH, and
neurons CpH; a bin holds the context bit its cytosine is in. A cytosine in
context that the MM tag left implicit bins as unmethylated (probability 0)
where the tag allows it: no `?` skip flag on a 5mC or 5hmC group that
`isVisible` keeps. A hidden group drops out of
that check, since the fill then claims nothing about its type.

Every ML probability is `(N + 0.5) / 256`, which float32 holds exactly.

```ts
import { getMethBins } from '@jbrowse/modifications-utils'

function getMethBins(
  opts: ParsedModData,
  context?: CytosineContexts,
  isVisible?: (type: string) => boolean,
): MethBins
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getMethBins.ts)

## getModPositions

Parse MM tag to extract modification positions on the read sequence.

Only the calls placed inside `[readStart, readEnd)` are kept, and each
entry's `probStart` moves past the calls dropped ahead of them, so ML
indexing is unchanged. The deltas count from the read's 5' end, which is the
END of `fseq` on a reverse read: the bases between that end and the window
are still counted, but only as a tally, and nothing past the far side of the
window is walked. A run past the read clamps, for this call and every later
one; neither it nor an ML/MM length mismatch is rejected, since counting the
read measured 0.62x at a 1 kb view. The producer known to write a run past
the read, an aligner copying the whole read's MM onto a hard-clipped record,
is refused by `getModTag`.

```ts
import { getModPositions } from '@jbrowse/modifications-utils'

function getModPositions(
  mm: string,
  fseq: string,
  fstrand: number,
  readStart?: number,
  readEnd?: number,
): ModWithPositions[]
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getModPositions.ts)

## getModProbabilities

Reads the ML tag from a feature and returns per-call modification
probabilities scaled to 0..1.

```ts
import { getModProbabilities } from '@jbrowse/modifications-utils'

function getModProbabilities(feature: TaggedFeature): number[] | undefined
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getModProbabilities.ts)

## getModProbabilityBytes

The ML tag as its raw 0..255 bytes, without the scaling `getModProbabilities`
applies.

The byte maps to the probability without loss — every value on this path is
exactly `(N + 0.5) / 256` — and in the same order, so anything that only
compares probabilities (picking the most likely call at a position, testing a
threshold) can work in bytes and divide once, at the end, for the few calls
that survive. A caller that needs the numbers themselves
still wants `getModProbabilities`.

```ts
import { getModProbabilityBytes } from '@jbrowse/modifications-utils'

function getModProbabilityBytes(
  feature: TaggedFeature,
): ArrayLike<number> | undefined
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getModProbabilities.ts)

## getModTag

The read's MM tag, or undefined when its deltas count bases other than SEQ's,
so that every position it would place is wrong. Per SAMtags, MN is the
sequence length MM was written for, and a hard clip or trim since leaves it
different from SEQ's. A read with no MN is taken at its word unless it is
hard-clipped: `minimap2 -y` copies the whole read's MM onto a hard-clipped
supplementary record.

```ts
import { getModTag } from '@jbrowse/modifications-utils'

function getModTag(feature: TaggedFeature): string | undefined
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getModTag.ts)

## getModTypes

The modification types an MM tag declares, from its headers alone.

`getModPositions` answers this too, but on the way to placing every call: it
walks the delta list against the read sequence, which is the expensive half
and is only needed to DRAW marks. Anything that just wants to know what is in
the file — which types to offer in a menu, whether a track has modifications
at all — wants this instead, and avoids both the walk and the sequence decode
that feeds it.

```ts
import { getModTypes } from '@jbrowse/modifications-utils'

function getModTypes(mm: string): ModTypeHeader[]
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getModTypes.ts)

## getTag

Read a single tag by name, using the feature's targeted tag accessor when it
has one (BAM) and the full tags object otherwise (CRAM/synteny).

```ts
import { getTag } from '@jbrowse/modifications-utils'

function getTag(feature: TaggedFeature, tag: string): unknown
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getTagAlt.ts)

## getTagAlt

Read a tag by its canonical name, falling back to a lowercase-suffixed alias
(e.g. MM/Mm, ML/Ml) as emitted by some aligners.

Prefers the feature's own one-pass alias lookup when it has one. The plain
`getTag(tag) ?? getTag(alt)` form walks the record's whole tag block TWICE
whenever neither name is present — which is every read in a file without base
modifications, and this is called per read on every render. On jb2bench's
1000x.shortread that pair of walks was 12.9% of the whole BAM query, more
than the CIGAR/SEQ/MD reads the pileup actually uses.

```ts
import { getTagAlt } from '@jbrowse/modifications-utils'

function getTagAlt(feature: TaggedFeature, tag: string, alt: string): unknown
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getTagAlt.ts)

## isMethylationFillType

The modification types the methylation walk below paints — 5mC and 5hmC, the
pair that compete for one cytosine.

Stated once because two functions have to agree on it and they are in
different packages: this walk claims those types, and
`extractModifications` has to skip exactly them in the fill view so a
cytosine gets one mark rather than two. A second spelling would either
double-paint or, as it did, drop every OTHER type the read declares.

```ts
import { isMethylationFillType } from '@jbrowse/modifications-utils'

function isMethylationFillType(type: string): type is 'h' | 'm'
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getMethBins.ts)

## matchesCytosineContext

Whether the cytosine at read position `pos` sits in the given context; a
caller asking per base builds the mask once and calls
`matchesCytosineContextMask`.

```ts
import { matchesCytosineContext } from '@jbrowse/modifications-utils'

function matchesCytosineContext(
  seq: string,
  pos: number,
  isReverse: boolean,
  context: CytosineContext,
): boolean
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/cytosineContext.ts)

## matchesCytosineContextMask

Whether the cytosine at read position `pos` sits in a context `mask`
(`cytosineContextMask`) admits; `cytosineContextBit` also says which. Under
'all' it reads the cytosine alone.

```ts
import { matchesCytosineContextMask } from '@jbrowse/modifications-utils'

function matchesCytosineContextMask(
  seq: string,
  pos: number,
  isReverse: boolean,
  mask: number,
): boolean
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/cytosineContext.ts)

## modProbAt

Returns the probability value from the flat ML array for a modification's
position. `idx` is the position's index within the mod's stored `positions`
array; we recover its MM-tag order (reverse-strand reads store positions in
descending order) and step into ML by `probStart + mmOrder * probStride`.
`probStride` is >1 for combined codes (e.g. 'C+mh'), where ML values are
interleaved per position. ML is optional, and MM lists modifications, so with
no ML a call is taken as made: 1. A call past the end of an ML that is there
is 0, since the two should be one length.

```ts
import { modProbAt } from '@jbrowse/modifications-utils'

function modProbAt(
  probabilities: number[] | undefined,
  probStart: number,
  probStride: number,
  isReverse: boolean,
  idx: number,
  posLen: number,
): number
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/getModProbabilities.ts)

## parseModHeader

Parses one MM-tag modification header (e.g. `C+m`) into its base, strand,
type string, and modification code.

```ts
import { parseModHeader } from '@jbrowse/modifications-utils'

function parseModHeader(
  basemod: string,
  fullmod: string,
): { base: string; strand: string; typestr: string; mod: string }
```

[Source code](https://github.com/GMOD/jbrowse-components/blob/main/packages/modifications-utils/src/consts.ts)
