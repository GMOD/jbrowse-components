---
name: the-comparative-context-menu-sits-behind-no-bring-your-own-seam
description: "`SyntenyContextMenu` reaches `@mui/material` behind no seam, so an embedder who mounted `DisplayUIProvider` to keep Material off the page still gets it from a synteny or dotplot right-click; the tooltip was refused."
---

# The comparative context menu sits behind no bring-your-own seam

`SyntenyContextMenu` (`LinearSyntenyDisplay/components/`) reaches
`@jbrowse/core/ui`'s `ContextMenu` and so `@mui/material`, so an embedder who
mounted `DisplayUIProvider` still gets Material from a synteny or dotplot
right-click. Waits on an embedder asking.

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
