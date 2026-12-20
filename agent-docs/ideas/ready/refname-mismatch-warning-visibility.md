---
name: refname-mismatch-warning-visibility
description: The refName-mismatch warning mounts only from the track label, so hiding labels or exporting SVG makes a track whose file and assembly share no names look merely empty.
---

# Where the refName-mismatch warning lives when there is no label

`refNameMismatch` has one in-app reader, `TrackLabelRefNameWarning.tsx`, mounted
from the label, so with labels hidden, or in SVG export, a track whose file says
`1` against `chr1` looks merely empty. `contigLengthMismatch` (a CRAM on the wrong
build, reads that look right) shares the gap. The release notes claim this is
covered. The getter is fine; do not re-derive it.

- **A badge in the overlay layer** (`TrackOverlaySlot`): reaches every track.
  Check the portal trap, since React events do not stop at one
  (`TrackOverlayPortal`).
- **The view header**: "3 tracks have no matching reference names", far from the
  track.
- **Drawn in the output**: the only one that reaches SVG.

Ruled: the overlay badge, floating top right where a track's legend does (a
key may float over data; a label may not), and drawn in the output for SVG
export. The view header is too far from the track.

Rejected: the display chrome. Its phases are exclusive and replace the subtree,
and a dead Retry over a track that may be drawing is wrong.
