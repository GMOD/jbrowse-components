---
name: reopen-async-menu-items-at-the-measured-size
description: "Async menu items were declined at 24.6 KB gzipped as a plugin API change. Coverage puts menu code that never runs at 24 KB gzipped on the four-track page and 9 KB on the empty one; decide whether that justifies the change in the v5 window."
---

# Reopen async menu items at the measured size

[EAGER_BUNDLE](../../reference/EAGER_BUNDLE.md) declines async menu items at 24.6
KB. `probe-unused-bytes.ts` puts files matching `menu` at 24 KB never run on the
four-track page (`groupByMenu.ts`, `variantDisplayMenuItems.ts`, the alignments
`contextMenu.ts`) and 9 KB on the empty one, each measured inside its own chunk. The call: a menu a frame later
against bytes on every track page, and whether a lazy builder can sit behind the
synchronous getter, which would make it ready.
