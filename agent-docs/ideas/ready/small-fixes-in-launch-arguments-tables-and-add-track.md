---
name: small-fixes-in-launch-arguments-tables-and-add-track
description: "Comparative table calls skip the region check, and an examples smoke check no longer matches the error it looks for."
---

# Small fixes in launch arguments, tables and add-track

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
