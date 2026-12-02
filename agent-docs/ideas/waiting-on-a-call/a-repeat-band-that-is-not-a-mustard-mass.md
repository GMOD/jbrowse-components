---
name: a-repeat-band-that-is-not-a-mustard-mass
description: A multi-way lane draws a tandem array whose copies are not paired as one translucent gold band per record, which piles into a dark mass; five merged looks were shot and none was liked, so the gold stays until a different idea comes.
---

# A repeat band that is not a mustard mass

Where a lane's copies of a tandem array cannot be paired one-to-one with the
anchor's, `MultiWaySyntenyDisplay` draws each array record as a translucent
band in the "Repeat, copies not paired" color. A lane holds several to dozens
of overlapping records over one stretch (the header chip's "8 more", "54
more"), so the bands stack into a dark mustard mass that fights the red and
blue ribbons. Colin, 2026-11-22: "doesn't look very good… open to ideas".

## What was tried

Branch `repeat-band-looks` (`eccf2cd304`) merges a lane's array records over
one anchor stretch into one band and draws it five ways, picked by
`localStorage.repeatLook`; the synteny shaders and the Canvas2D twin gain a
hatched kind. Shot at TSPY (chrY:9.3-9.6 Mb), P1/DAZ (chrY:23.9-24.2 Mb) and a
palindrome (chrY:18.5-18.8 Mb), five HPRC release 2 haplotypes from the pggb
chrY walk file: https://claude.ai/artifact/Xja9VCH8E4uMCjQDqY8t44 (captures in
`~/src/walks8-evidence/sessions-20261122/takeover/repeat-looks/`).

| Look | How it read |
| --- | --- |
| Merged, flat pale gold | Still an alignment ribbon, only paler |
| Merged, pale grey hatching | The building agent's pick; "a region, not data" |
| Merged, outline with bars on both axes | An empty gap |
| Merged, hatched tint of the majority strand | Claims a strand that is a coin toss at a palindrome |
| Merged, crossing hairlines between the bars | Boldest; a grey streak where one side is narrow |

Colin, 2026-12-02, from the page: "i didnt really like any of them". The gold
stays.

## Untried

- No band: the flanking ribbons and the header chip carry the repeat, and the
  gutter stays empty.
- The copies themselves: a tick per array copy on each axis, so a lane shows
  its copy count against the anchor's, with no connector between them. This
  needs per-copy positions the walk file's array records may not state.
