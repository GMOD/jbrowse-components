---
name: pick-a-data-file-and-its-index-together
description: "The Add Track form makes a user pick a BAM and then its .bai separately whenever the index cannot be found by name (local, Google Drive, Dropbox or authenticated files), though every picker we use can select both at once."
---

# Pick a data file and its index together

Colin (2026-11-04): picking the index separately "is in fact a general problem of
our picker". `detectIndexLocation` fills the index in for a URI or desktop path.
It cannot for a browser-local file, a Drive or Dropbox pick (its own file id), or
anything behind an internet account, so the user picks twice.

Every picker can return several files: `showOpenFilePicker({ multiple: true })`,
Google's `MULTISELECT_ENABLED` (`picker.ts` resolves `docs[0]`), Dropbox's
`multiselect`. `BulkAddTracksWorkflow/pairLocations.ts` already pairs by name.

- `chooseLocation` becomes `chooseLocations` on `InternetAccountModel`;
  `LocalFileChooser` asks for `multiple`.
- `FileSelector` grows an optional `setLocations(locs)`. The main-file selector in
  `TrackSourceSelect` runs `pairLocations`, sets the data file and puts its index
  through `setDetectedIndex`, so a typed index still wins. With no
  `setLocations` a selector stays single.
- Two data files: take the first pair and point at the bulk workflow. An index
  with no data file: set nothing and say so. Desktop's dialog stays single,
  since its paths probe.
