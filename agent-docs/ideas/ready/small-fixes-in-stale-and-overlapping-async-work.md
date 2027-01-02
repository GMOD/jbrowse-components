---
name: small-fixes-in-stale-and-overlapping-async-work
description: "What the January 2027 sweep of autoruns and stale async work left: Retry reads ready early on Hi-C, LD and multi-way synteny, and five rare cases in MAF, the spreadsheet import, admin saves, Desktop and display switching."
---

# Small fixes in stale and overlapping async work

All of these are rare, and most correct themselves on the next move or click.
Take one when already working in its file rather than as a project. Only the
first was reproduced with a test; the rest are from reading.

## Retry on Hi-C, LD and multi-way synteny reads ready over old data

Change a setting, let the refetch fail, then click Retry. `reload` in
`KeyedFetchMixin.ts` drops `loadedFetchKey`, so `staleSettingsDrawn` in
`GlobalFetchMixin.ts` turns false and the display reads `ready` and painted over
the old payload until the debounced fetch starts: 500 ms on LD, at most 1000 ms
on the other two. A script or capture sampling then sees the old setting. An SVG
export is safe, since `dataCurrent` is false.

Treating a missing key as stale is the short fix. Tests that stage a payload
with `setRpcData` and no key would then read `loading`, so they need a stamp.

## A MAF summary read refetches after a pan there and back

Pan away while a summary read is out and back before it lands, and its answer
replaces the held one, so `CoarseTierMixin` reads again. The detail fetches drop
such an answer through `unlessOutrun`. Moving that rule into `installFetch` was
declined: two `heldAnswers` callbacks also answer true for a read in flight, so
it would drop answers that are wanted.

## Returning to the spreadsheet import form leaves the import running

`returnToImportForm` in `SpreadsheetViewModel.ts` does not supersede
`importWizard.import`, so a file still loading can put its sheet up over the
form. `import` already has a `latestImport` counter to bump.

## An admin save that hangs holds every later one

`createAdminSave` in `adminSave.ts` posts one config at a time and sets no
timeout, so a request that never answers keeps later edits waiting with nothing
on screen.

## Desktop: two dialogs act on what was there before a wait

- "Add another genome" in `OpenSequenceDialog.tsx` clears the form once the
  genome is indexed, including fields typed in the meantime.
- Cancel on a link, pressed during the final save of the open session, still
  opens the link (`Loader.tsx`).

## Picking two display types quickly can end on the first

`launchDisplay` in `BaseTrackModel.ts` awaits the type's code on first use and
then swaps, so picking A then B ends on A when A's code arrives last. A claim
taken before the await and checked after it fixes this.

## Not yet tried in the running app

The fixes in 762ce9d696, 7200962d4a and b43f4c0fa2 are held by tests alone.
Worth a look by hand: a normalization change on Hi-C, a zoom in from the
too-large banner on a slow file, and a long pan over a slow file, which now
sends more requests, one at a time.

## A region looked at briefly downloads again on the next visit

In a view of several regions over a slow file, go to the second region and come
back before it loads, and its answer is dropped, so the next visit asks again.
Storing the answer was built and declined on 2027-01-02. Wiggle, alignments,
features and marks work out rows or sections from every stored region, so a
track that already read `ready` changed on screen when the answer landed. The
late answer could also replace a piece of that region held beside the screen,
which then had to be fetched again.
