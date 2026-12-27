---
name: a-translucent-color-on-a-quantitative-track-draws-solid
description: A quantitative track drops the alpha of `encoding.color.value` and of a source's own color, so overlaid sources hide each other while a threshold key still shows the translucent color. Whether to carry the alpha or have `jbrowse validate` say it is ignored is the call.
---

# A translucent color on a quantitative track draws solid

`encoding.color.value: 'rgba(0,0,255,0.3)'` on a LinearWiggleDisplay draws solid
blue, and of several translucent sources sharing one plot the top one hides the
rest. `buildSourceRenderData` resolves colors through `cssColorToNormalizedRgb`,
which drops alpha, and five wiggle shaders write `unpackRGBA(inst.color).rgb`
opaque. Both backends agree, so the cross-backend gate cannot see it. A color
ramp's transparent stops keep their alpha on this display (24ccbd7252), the mark
display's bars keep theirs, and `thresholdColorScale` (`wiggleKeyViews.ts`) hands
the key the color as written. Found by reading, not rendered.

**The call**, one of:

- **Carry the alpha** through the layers and shaders. Neighbouring bars overlap
  at the 1.5 px floor (`WIGGLE_MIN_PX`) and Canvas2D overdraws each by
  `CANVAS_SEAM_PX`, so translucent bars would darken where they meet, and both
  need an answer first.
- **Say it is ignored**: `jbrowse validate` warns, and the key draws the color
  opaque as the track does.
