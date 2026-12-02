---
name: reopen-async-menu-items-at-the-measured-size
description: "Async menu items were declined at 24.6 KB gzipped as a plugin API change. Coverage now puts menu-builder code that never runs at about 39 KB gzipped across 93 files; decide whether that justifies the change in the v5 window."
---

# Reopen async menu items at the measured size

[EAGER_BUNDLE](../../reference/EAGER_BUNDLE.md) declines async menu items at 24.6
KB. The coverage probe (2026-11-19) puts files matching `menu` at ~44 KB gzipped,
39 never run (`variantDisplayMenuItems.ts`, `groupByMenu.ts`, the alignments
`contextMenu.ts`), an overstatement since each gzips alone; read
`measure-web-bundle --worker` on a candidate. The call: a menu a frame later
against bytes on every track page, and whether a lazy builder can sit behind the
synchronous getter, which would make it ready.
