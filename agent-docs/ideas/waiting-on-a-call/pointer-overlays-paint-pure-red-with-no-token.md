---
name: pointer-overlays-paint-pure-red-with-no-token
description: Six overlays that mark where the user is pointing or selecting draw a hand-written pure red; one palette token would give them one color and a dark value. Waits on whether that token is red or `accent`.
---

# Pointer overlays paint pure red with no token

Six overlays spell their own red: the current-region marker in `SVGHeader.tsx` and
`OverviewScalebar.tsx`, the coordinate guide (`coordLabels.tsx`), the dotplot drag
(`MouseInteractionLayer.tsx`), the LD crosshair (`LDDisplay/.../Crosshairs.tsx`,
with a black casing that vanishes on dark), and the hovered matrix connector
(`ConnectorLines.tsx`). The core crosshair takes `currentColor` and the ui rule
says `accent`.

One `pointer` token with a dark value, read by all six; the LD casing takes the
ground. The call: red (stands out over data in both themes) or `accent` (midnight
in light mode, lost over dense blue), on captures of the overview, a dotplot
selection and the LD crosshair.
