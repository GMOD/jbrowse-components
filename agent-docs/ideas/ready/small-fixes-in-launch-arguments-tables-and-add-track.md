---
name: small-fixes-in-launch-arguments-tables-and-add-track
description: "Table calls skip the region check, a smoke check no longer matches its error, a jb.addTrack recipe fails, jb.describeSlots answers nothing for a non-config, and Desktop's Index track fails on hub tracks or keeps old settings."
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

## The recipe for showing the same data twice fails on an added track

`website/docs/agents_recipes.md` says to add the file again with `jb.addTrack`
under another name. The `trackId` is a hash of the adapter, so when the first copy
also came from `jb.addTrack` the second has the same id. Reproduced with a test.
Either hash the name in or have the recipe add a copy with its own `trackId`.

## jb.describeSlots answers nothing for a value that is not a config

Given a track or display model instead of its `configuration`, it returns `{}`,
which reads as a config with no slots. Reproduced with a test. `slotTree` in
`app-core/src/JbApi/jbApi.ts` falls back to an empty definition; throw there and
name `.configuration`.

## Desktop offers Index track on a track hub's track

The job always fails. From reading `DesktopSessionTrackMenuMixin`
(`jbrowse-desktop/src/sessionModel/TrackMenu.ts`), which asks only whether the
adapter can be indexed.

## Re-index on Desktop can leave the old search settings in force

Delete `textSearch` in a track's JSON editor, or point it at another adapter, then
choose Re-index track: the toast says it worked, and the saved edit's nulls still
hide the new index. Reproduced with a test. `diffValue` in
`core/src/util/trackConfigDelta.ts` resets an object member by member, which also
leaves the track a `JBrowse1TextSearchAdapter` nobody wrote.

The same happens to a reader who never touches `textSearch`. Open "Edit as JSON..."
while the track is being indexed, let the job finish, then change only the file and
Apply. The editor's old index path is saved as an edit, and every later Re-index
says it worked while search keeps the old index. Seen in the app. "Reset track
settings" recovers it and drops the other edits.

One fix to try is calling `updateTrackConfiguration` after `updateTrackBase`, with
the merged track and the new adapter.

## jbrowse validate refuses a v4 LD track that loads

A `renderer` on `LDTrackDisplay` is an error in `validate` and opens in the app.
Reproduced with a test, and rare.

## Ruled out

- GenBank locations (join, complement, order, remote, gap, origin wrap, fuzzy
  bounds) are correct and tested.
- The two hand-written adapter builders, in core and launch-args, are deliberate
  (ADR-077).
- PLINK positions rewritten as `1e+05` parse as bp 1 in `parsePlinkLD.ts`; PLINK
  writes integers, so just use `Number()` when next there.
