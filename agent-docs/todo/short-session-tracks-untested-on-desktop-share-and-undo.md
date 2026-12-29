---
name: short-session-tracks-untested-on-desktop-share-and-undo
description: "A saved track may name its display by type alone since 1e41f12e2f, and 5047069efc drops one that does not resolve; neither was tried in JBrowse Desktop, through a real share link, or with undo in JBrowse Web."
metadata:
  area: sessions
  category: ready
  order: 2
  first_move: "in the release candidate, open a session on volvox whose track is `{ type: 'VariantTrack', configuration: 'volvox_test_vcf', displays: [{ type: 'LinearVariantDisplay' }] }`, then share it, reopen the link, change the track's height and undo"
---

# Short session tracks are untested on Desktop, a share link and undo

Since `1e41f12e2f` a display in a saved session finds its config by type and need
not name one, and since `5047069efc` a track whose display does not resolve is
dropped with a notice. `DisplayConfigByType.test.ts` covers loading in JBrowse
Web only.

## Done when

The short form opens, keeps its settings through a share link and a Desktop save
and reopen, and undo restores a changed height.
