---
name: fill-the-whole-display-rectangle-not-just-the-hi-c-triangle
description: Filling the Hi-C display's empty bottom corners needs contacts whose far end is off screen, a fetch margin up to half a span past each edge, which costs panning and rules out the parked smaller fetch quantum.
---

# Fill the whole display rectangle, not just the hi-C triangle

A point `(x, y)` draws the pair `(x - y, x + y)`, so a bottom corner wants
contacts whose far end is off screen. Under `heightMode: 'fixed'` the margin is
the track height in bp separation; under `'fit'` it is half a span past each edge,
a 2x fetch. The price is vertices while panning: 609,913 against 318,024 contacts
at 50 Mb on a deep map, vsync on WebGPU and 27 ms (~37 fps) on WebGL2. It rules
out the parked smaller fetch quantum, so whichever is built kills the other.

The call: are the corners worth it, and only under `'fixed'`, where the margin is
bounded? Either way add a corner case to `hicTransform.test.ts`.
