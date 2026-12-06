---
name: the-comparative-context-menu-sits-behind-no-bring-your-own-seam
description: "`SyntenyContextMenu` and the dotplot and synteny error banners reach `@mui/material` behind no seam, so an embedder who mounted `DisplayUIProvider` still gets Material from a comparative right-click or failed track; the tooltip was refused."
---

# The comparative context menu sits behind no bring-your-own seam

`SyntenyContextMenu` (`LinearSyntenyDisplay/components/`) reaches
`@jbrowse/core/ui`'s `ContextMenu` and so `@mui/material`, so an embedder who
mounted `DisplayUIProvider` still gets Material from a synteny or dotplot
right-click. The error banners are the same: dotplot draws core's
`ErrorBanner` per display (`DisplayStatusOverlays.tsx`) and synteny one
combined banner (`LevelSyntenyCanvas.tsx`), so a host's `ErrorBar` is never
used there. Waits on an embedder asking.

- The banner shape a design reviewer ruled (2026-12-06): one status component in
  `synteny-core` taking the displays and the canvas's render error, drawing
  `RenderError` first, else one `ErrorBar` whose Retry reloads every errored
  display. Not one `ErrorBarSlot` per display: `ErrorBar` is `position:
  absolute; top: 0`, so several would overlap.

- Check the shape before designing a contract. `ComparativeFetchStatus` looked
  like it needed one and reads `useChromeOverlayOverride()` with no new contract.
- A seam for the tooltip was refused
  ([DISPLAYCHROME](../../reference/DISPLAYCHROME.md) §"The bring-your-own seams"):
  `BaseTooltip` is Material-free and pinned.
- `recordMuiFromLoad` in the BYO site's `smoke.mjs` holds rendered Material
  elements to `MUI_BUDGET`, and cannot reach this menu, which needs a
  right-click. `LoadingOverlay`'s cancel and retry are Material `IconButton`s
  that appear only when a caller passes the handlers.
- It buys the look, not bytes: `@mui/material` is on that site's eager floor
  (`examples-site/eagerFloor.json`, [EAGER_BUNDLE](../../reference/EAGER_BUNDLE.md)).
