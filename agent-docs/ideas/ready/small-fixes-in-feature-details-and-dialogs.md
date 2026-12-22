---
name: small-fixes-in-feature-details-and-dialogs
description: "Feature details and shared UI: flanks stop at a circular origin, a file's length column replaces the span, text in angle brackets is dropped, expanding a long array is slow, unnamed buttons, and a snackbar action dismisses the wrong toast."
---

# Small fixes in feature details and dialogs

## Flanking bases stop at a circular origin

On a 5000 bp circular contig with 100 bp flanks, a gene at 10..40 shows only 10
bases upstream while the FASTA header still says 100, which hits the genes next
to *dnaA* on bacterial chromosomes. Reproduced with a test.
`useSequenceFetch.ts` passes a length only when `originCrossingLength` says the
feature itself crosses, and `useFeatureSequence` clamps the flank at 0: pass the
contig length for any circular contig, clamp only when linear, and cap the flank
so it cannot wrap a small plasmid several times. `featureNavigator` keeps the
crossing-only function.

## A file's own `length` column replaces the Length row

A BED file with a `length` column of -5400 over a 900 bp span shows Length
-5400, BLAST tabular output shows its residue count, and a `position` column is
never shown at all. Reproduced with a test through the real adapters. In
`CoreDetails.tsx`, take `feature.length` only when it differs from the
unformatted feature's, and drop `length` and `position` from `globalOmit` in
`Attributes.tsx`; some snapshots change.

## Text in angle brackets disappears

`Allele <DEL> see https://example.com/x` displays without `<DEL>`, searching an
attribute table for "DEL" finds nothing, and a feature named `<INS:ME:ALU>` gets
the card title "insertion". Reproduced with a test. `SanitizedHTML` linkifies
before asking `looksLikeHTML`, so the added link makes the whole string count as
markup: decide first and use `linkify(escapeHTML(str))` for plain text, and have
`AttributeTable.tsx` and `BaseFeatureDetail/util.ts` strip tags only when
`looksLikeHTML` is true.

## "Show all" on a long numeric array is slow

Expanding 5000 numbers, the size of an `ML` array on a long read, mounts a
measured component per value: about 7 s and 25,002 elements in jsdom, not timed
in a browser. Reproduced with a test. In `ArrayItems` (`ArrayValue.tsx`), expand
a numeric array as one `FieldText` of `value.join(', ')`, which keeps the Copy
button.

## The dialog close button has no name

A screen reader announces the close button of every shared dialog as just
"button". Reproduced with a test. Add `aria-label="Close"` to it in
`ui/Dialog.tsx`; tests that find a button named "Close" in an `InfoDialog` will
then match two.

## The color picker's controls have no names

Its 9 preset swatches are unnamed buttons (reproduced with a test), and the
palette select and color text box have no label (from reading). In
`ui/ColorPicker.tsx`, use the color string as each swatch's `aria-label` and
label the two controls.

## A toast raised by a snackbar action is dismissed unseen

An Undo whose handler calls `notify('Could not undo')` leaves the old message up
and removes the new warning. The mechanism was reproduced with a test; no
in-repo action notifies synchronously, so only a plugin reaches it.
`Snackbar.tsx` and `display-ui/src/embed/notifications.tsx` call
`popSnackbarMessage`; call `removeSnackbarEntry(latestMessage)` and keep the
former exported.

## Ruled out

- Table cost is fine: `DetailTable` at 50,000 by 5 mounts in 187 ms and sorts in
  110 ms.
- Script links from data files cannot run: only `http(s)` becomes a bare link
  and the rest is sanitized.
- `DropDownMenu` and `DataGridFlexContainer` have no in-repo caller but are
  plugin API.
