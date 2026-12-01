---
name: follow-partial-report-parity
description: The synteny follow reports a refused spread (`partial.elsewhere`) only in a header tooltip, while the multiway lane shows the same fact as a visible label, so the reader misses it in one display.
---

# The follow's partial report reads like multiway's

Where the data reaches a second contig the display is not showing, the multiway
lane says "also on 5" in its header with **Show 5 in this lane**, and the follow
writes `partial.elsewhere` into a tooltip (`FollowSyntenyToggle.tsx`). Render the
`partial` names beside the toggle as multiway renders `alsoOn`. No navigating
button (`SyntenyFollow/CLAUDE.md`); that argument is against the control, not the
text. `planLevel` clears the decision, so the label needs no new state.
