---
name: a-dense-arc-band-blanks-canvas2d-under-swiftshader
description: A headless Canvas2D capture under SwiftShader loses an alignments display's coverage and pileup once its arc band strokes thousands of arcs. The fix is in the screenshot launcher, which still pairs the Canvas2D pin with SwiftShader; the browser-test runner already does not.
---

# A dense arc band blanks Canvas2D under SwiftShader

**Ruling**: fix the capture harness. A capture pinned to `renderer=canvas2d`
launches Chrome without SwiftShader, as `browser-tests/runner.ts` does
(`--disable-gpu`); `website/scripts/screenshot-browser.ts` still passes
`--enable-unsafe-swiftshader` to every capture. Stroking same-color arcs as one
path is declined: it reorders strokes where colors cross.

Past about 30 kb at SUZ12 (HG008-T Illumina, `readConnections: 'arc'`) the arc
band draws and coverage and pileup are blank, with the display reporting itself
drawn. The frame's 202,905 calls replayed into a bare canvas (Chrome 154):
blank on ANGLE/SwiftShader accelerated canvas; drawn on software canvas, ANGLE
Vulkan on AMD and ANGLE GL on Intel. A reader on a real GPU is not shown to be
affected; figures, tests and probes pairing the pin with SwiftShader are.

The threshold is between 5,000 and 8,000 ellipse strokes under the band's clip.
A synthetic stream did not reproduce it, so there is no upstream case. Untested:
the changed launch in the app.
