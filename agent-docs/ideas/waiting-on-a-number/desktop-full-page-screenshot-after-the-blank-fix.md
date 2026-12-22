---
name: desktop-full-page-screenshot-after-the-blank-fix
description: Chrome's 1x1 page shrink during a clipped screenshot blanked views until 7fde45d43c; JBrowse Desktop's fullPage screenshot takes the same kind of shot, and CI checks only its size, so blank views would pass. Read if a Desktop fullPage image comes back with empty views.
---

# Desktop's full-page screenshot after the blank-view fix

Chrome shrinks the page to 1x1 for a moment while it takes a clipped shot with
`captureBeyondViewport`, which read as every view scrolling away and blanked
them. 7fde45d43c made `useViewVisibility` and `useRenderingBackend` ignore it.
Desktop's `captureFullPage` (`products/jbrowse-desktop/electron/mcp/screenshot.ts`)
passes the same flag with a clip, so it should benefit.

`products/jbrowse-desktop/test/mcpConformance.ts` takes two `fullPage` shots on
every push and passes with the fix in, but it reads only the images' sizes and
opens one view, so it cannot say whether a view came back blank.

Owed: the MCP `screenshot` tool with `fullPage: true` on a session of several
views taller than the window, on a build from before 7fde45d43c and one after,
counting the blank views in each over about ten shots.

If the earlier build blanks and the later one does not, add a blank check to
`mcpConformance.ts` and delete this doc. If neither blanks, delete it. If the
later one still blanks, the fix does not reach Desktop: find what blanks the
views during `captureFullPage`, which also resizes the viewport before the shot,
and fix that before adding the check.
