---
name: a-deletion-card-in-one-window-up-to-about-50-kb
description: jb2export draws any deletion over about 1 kb as two windows, repeating the gap's length label in each; one window reads better at a 12 kb deletion. Where the cutoff sits, near 50 kb, is the call, and one window needs an in-window split count.
---

# A deletion card in one window up to about 50 kb

jb2export batch draws a deletion over ~1 kb as two windows (`recordWindows`,
`batch.ts`), and a gap across the cut repeats its length label in each. At
COLO829's 12 kb PTEN deletion (chr10:87,940,542-87,952,583) one window reads
better. The call: up to what size (about 50 kb was named, unmeasured). `links`
counts only reads joining windows, so one window needs an in-window split count.
Above the cutoff,
[a-joined-card-on-one-reference-draws-its-split-join-twice](../ready/a-joined-card-on-one-reference-draws-its-split-join-twice.md).
