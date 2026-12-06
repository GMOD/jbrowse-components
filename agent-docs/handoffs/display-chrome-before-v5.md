---
name: display-chrome-before-v5
description: "The DisplayChrome review's last open work: the comparative views' file-fix button on a failed track and their stacked refetch chips, both on-screen changes waiting on before/after captures."
---

# DisplayChrome before v5.0.0

Six reviewers went over the display chrome
([DISPLAYCHROME](../reference/DISPLAYCHROME.md)) on 2026-12-06. Their fixes,
pins and rulings have landed; the plan and findings are in
`~/jb-chrome-freeze-2026-12-06/`.

Colin's rulings that day, which bind what follows:

- `DisplayChromeBase` stays an exported subpath, the Material-free entry a host
  writes its own display over.
- A change to what is on screen comes to him with before/after screenshots
  before it lands.

## Next

- **A failed comparative track offers no file fix.** The LGV's error bar
  offers "Fix file location..." or "Choose the file again..."
  (`fileFixAction`); the dotplot's per-display `ErrorBanner` and the synteny
  level's combined one offer only Retry, which cannot fix a wrong PAF URL.
  Being built with captures; the overlay-seam half is parked in
  `waiting-on-someone-else/the-comparative-context-menu-sits-behind-no-bring-your-own-seam`.
- **Several dotplot displays refetching at once stack their chips in one
  corner**, each in its own absolute box (`ComparativeFetchStatus.tsx`). One
  corner per view fixes it. Being built with captures.

When both land, delete this handoff.
