---
name: pick-a-data-file-and-its-index-together
description: "The Add Track form makes a user pick a BAM and then its .bai separately whenever the index cannot be found by name (local or authenticated files), though every picker we use can select both at once."
---

# Pick a data file and its index together

Colin (2026-11-04): picking the index separately "is in fact a general problem of
our picker". `detectIndexLocation` fills the index in for a URI or desktop path.
It cannot for a browser-local file or anything behind an internet account, so the
user picks twice.

The browser's picker can return several files,
`showOpenFilePicker({ multiple: true })`, as can the ones a plugin's account
opens. `BulkAddTracksWorkflow/pairLocations.ts` already pairs by name.

- `chooseLocation` becomes `chooseLocations` on `InternetAccountModel`;
  `LocalFileChooser` asks for `multiple`.
- `FileSelector` grows an optional `setLocations(locs)`. The main-file selector in
  `TrackSourceSelect` runs `pairLocations`, sets the data file and puts its index
  through `setDetectedIndex`, so a typed index still wins. With no
  `setLocations` a selector stays single.
- Two data files: take the first pair and point at the bulk workflow. An index
  with no data file: set nothing and say so. Desktop's dialog stays single,
  since its paths probe.
