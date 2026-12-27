---
name: show-as-table-in-a-tracks-menu
description: A variant, BED or BEDPE track has no way to open as a table except the spreadsheet import form, and the table's rows open without the reader's alignments unless a launch names them; one track menu item fixes both.
---

# "Open in spreadsheet view" in a track's menu

A click on a sheet row moves a linear genome view, but reaching the sheet means
Add > Spreadsheet view > Open from track, and the views its rows open hold only
the callset unless a link or session wrote `drilldownTracks`.

- **The item** goes in through `addExtraTrackMenuItems` from
  `plugins/spreadsheet-view`, which reaches the track selector and the in-view
  track menu alike. Offer it for the adapters `importableTracks`
  (`ImportWizard.ts`) already accepts, off one shared function that also checks
  the track type, as `detectFileType` does. `importableTracks` does not, so it
  lists a bedMethyl track, which `BedTabixAdapter` reads but which is no feature
  track.
- **The label** cannot be "Show as table": the track selector's tree/table
  switch already has that tooltip (`TreeTableToggle.tsx`), for listing the
  tracks themselves. "Open in spreadsheet view" names where it goes.
- **The launch needs a way to name a track.** Its keys take a `uri`, which
  leaves out a track on a local path or an opened file. A `track` key holding a
  trackId, resolved by the wizard to the location and file type
  `importableTracks` works out, covers those and gives a session spec or an
  agent the same shorthand. `SvInspectorViewCommands` extends the sheet's keys,
  so `svInspectorLaunchKeys` takes it too.
- **The reads come along** as `drilldownTracks`: the alignments tracks open in
  the view the menu was opened from. `TrackActionView` declares no track list,
  but both menus pass a view that has one, which `isTrackContainer` narrows to.
  With no view, pass none.
- **The assembly** is the view's where the track names several.

The sheet downloads the whole file and refuses one over 100 MB once unzipped
(`IMPORT_SIZE_LIMIT`), so the item on an indexed genome-wide VCF, even one whose
`.vcf.gz` is far smaller, can end in that error after the download.

Agreed to follow it, in this order: reviewer columns with one row per junction,
then verdicts (real, unsure, artifact) in the app. Both exist in
[variant-review-portal](https://github.com/cmdcolin/variant-review-portal), so
take its rules rather than new ones:

- **Reviewer columns are the caller's support counts.** The sheet shows a sample
  column as the file spells it (`0/1:12:30`), so no count in it sorts. The
  portal's `--support TUMOR:AD,NORMAL:AD` names a FORMAT key per sample, and
  `supportOf` (`lib/cards.mjs`) groups on it: none, in a control too, control not
  counted, sample alone.
- **Verdicts read and write the portal's TSV** (`toTsv` and its import in
  `lib/review.mjs`), which finds a record by position, ID and alleles, so a
  review moves between the two.

Grouping junctions ourselves stays out
([ADR-140](../../architecture-decision-records/adr-140-sv-analysis-is-not-ours-to-ship.md)).
Related:
[the split-view dialog's evidence tracks](../waiting-on-a-call/the-split-view-launch-dialog-offers-the-sessions-evidence-tracks.md).
