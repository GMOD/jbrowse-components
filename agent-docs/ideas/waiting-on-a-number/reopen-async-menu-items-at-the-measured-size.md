---
name: reopen-async-menu-items-at-the-measured-size
description: "Async menu items were declined at 24.6 KB gzipped as a plugin API change. Coverage now puts menu-builder code that never runs at about 39 KB gzipped across 93 files; a candidate measured with `measure-web-bundle --worker` decides whether that justifies the change in the v5 window."
---

# Reopen async menu items at the measured size

[EAGER_BUNDLE](../../reference/EAGER_BUNDLE.md) declines async menu items at 24.6
KB. The coverage probe (2026-11-19) puts files matching `menu` at ~44 KB gzipped,
39 never run (`variantDisplayMenuItems.ts`, `groupByMenu.ts`, the alignments
`contextMenu.ts`), an overstatement since each gzips alone.

**The number that decides**: `measure-web-bundle --worker` on a candidate that
defers those builders, set against the 24.6 KB already declined; the cost on the
other side is a menu a frame later. A lazy builder that sits behind the
synchronous getter takes the plugin API change off the table, and with it most
of the reason for the decline.
