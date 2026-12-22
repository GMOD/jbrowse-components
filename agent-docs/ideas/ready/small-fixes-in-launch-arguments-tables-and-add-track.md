---
name: small-fixes-in-launch-arguments-tables-and-add-track
description: "The app puts an index suffix after a URL's query string, a path=value modifier turns 001 into 1, comparative table calls skip the region check, and an examples smoke check no longer matches the error it looks for."
---

# Small fixes in launch arguments, tables and add-track

## A signed URL gets its index suffix after the query

Adding `.../reads.bam?sv=2024&sig=AbC` in the app looks for
`reads.bam?sv=2024&sig=AbC.bai`, so tracks on Azure SAS or `?download=1` URLs
fail where the CLI opens them. Reproduced with a test. `makeIndex`,
`tabixShorthand.ts`, the CRAM schema, `looseTrackConfig.ts` and
`siblingLocation` each append on their own: move `splitQuery` from
`launch-args/src/fileAdapter.ts` into `add-track-core`, call it from each, and
add a query-string row per format to `addTrackFormats.test.ts`.

## A `path=value` modifier rewrites numeric-looking text

`encoding.color.scale.domain=001,002,1.10,4E10` becomes `[1, 2, 1.1,
40000000000]`, so `001` matches no sample or tag, and `encoding.color=strand`
followed by a `color.scale.range` write silently loses the field; the figure is
wrong with no error in jb2export, jb2capture and Desktop. Reproduced with a
test. In `slotPath.ts`, read a number only from a plain decimal with no leading
zero, exponent or hex form (in lists only when `String(n) === item`), and throw
when a path walks through a non-empty string the same command line wrote.

## Comparative table calls accept a malformed region

From R, `{ start: 40000, end: 10 }` is refused by `features`, but `synteny`
throws `Invalid typed array length` and `dotplot`, `multiway` and `sequence`
return empty results, against the promise in
[TABLES.md](../../reference/TABLES.md). Reproduced with a test. Call
`refuseMalformedRegions` in `packages/tables/src/index.ts` on each axis's
`regions`, the anchor's and `sequence`'s region, and check ggjbrowse sends no
such region.

## The dropped-plugin smoke check cannot match

`examplesChecks.ts` looks for `unknown (adapter|track) type`, but core now says
`AdapterType 'X' is not registered`, so the external-plugin page loses this
check when a data host stalls. The mismatch was reproduced with a test; the
effect on the gate is from reading. Match `is not registered` too and pin the
wording against `PluginManager` in a unit test.

## Ruled out

- GenBank locations (join, complement, order, remote, gap, origin wrap, fuzzy
  bounds) are correct and tested.
- The two hand-written adapter builders, in core and launch-args, are deliberate
  (ADR-077).
- PLINK positions rewritten as `1e+05` parse as bp 1 in `parsePlinkLD.ts`; PLINK
  writes integers, so just use `Number()` when next there.
