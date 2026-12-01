---
name: tutorial-tours
description: Video tours not yet filmed, tutorial pages first and then the zero-figure user guides, each with the prose it would let its page cut, plus a recorder for a JBrowse Desktop tour. Read before writing a video spec.
audience: internal
---

# Tours worth filming

Colin's preference: tutorials before user guides. A clip retires no figure
([WEBSITE_WRITING](../../reference/WEBSITE_WRITING.md) §"Videos"), so each names
the prose it would cut. Filming: [VIDEO_TOURS](../../reference/VIDEO_TOURS.md).
Harness gaps have their own files in `ready/`. The `rnaseq.md` strand tour waits
on
[spine-the-rnaseq-tutorial-on-the-nelfe-skiv2l-pair](../waiting-on-a-call/spine-the-rnaseq-tutorial-on-the-nelfe-skiv2l-pair.md).

- **`orthofinder_synteny/same_scale`**: **Show whole genome**, then **Square view
  - same bp per pixel**, the fly rows re-scaling to genome length.
- **`local_ancestry/cluster_painting`**: **Cluster rows by similarity...** on the
  ancestry painting. The 243-animal painting does not fit the frame (2,610 px)
  and the 64-row one barely reorders; waits on a hosted per-clade cut.
- **`ui/open_connection_hub`** (`connections.md`): from
  `test_data/hg38_only.json`, expanding a category is what fetches.
- **`ui/spreadsheet_row_launch`** (`spreadsheet_view.md`): half the steps are in
  `videos/sv.ts`.
- **`synteny/launch_from_lgv`** (`linear_synteny_view.md`): a dataset field that
  refetches, a panel list and a neighbours rule.
- **`ui/circular_chords`** (`circular_view.md`): an empty ring, chords on a tick,
  a chord click opening a second view.
- **`desktop/open_a_local_file`**, for every page whose build ends on
  `npx --yes serve`. It needs a recorder: Desktop figures are Selenium over
  Electron, which has no `page.screencast`. `ffmpeg -f x11grab` on the
  `xvfb-run` display films it, native picker included, with the display pinned
  and an even-sided screen; captions come from a puppeteer facility, so a first
  clip ships without.
