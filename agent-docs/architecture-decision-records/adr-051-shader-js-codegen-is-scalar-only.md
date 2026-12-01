---
status: Accepted
summary: "Generate the Canvas2D twin of a shader's scalar decision functions from slangc's WGSL; never transpile the vertex or fragment stage"
---

# ADR-051: Shader→JS codegen covers scalar decisions only, never a draw stage

## Status

Accepted (2026-08). What is exported, what is liftable and deliberately not, and
what the emitter refuses are generated into
[SHADER_LIFT_INVENTORY.md](../reference/SHADER_LIFT_INVENTORY.md).

## Context

Every canvas display ships a `.slang` shader and a Canvas2D draw function, the
latter because SVG export runs it. "Compile the shaders down to Canvas2D"
returns about once a quarter, and is mostly a trap:

- **slangc's CPU targets do not take graphics stages.** `-target c` refuses a
  vertex entry and `-target cpp` segfaults; a compute entry compiles on both.
- **A vertex shader is not a geometry description.** It says how to emit
  triangles: AA extrusion, an `OFFSCREEN` cull, a `dist` varying. A
  transliteration yields padded clip-space triangles a Canvas2D consumer would
  have to undo.
- **SVG export needs vector output**, and a per-fragment interpreter emits
  pixels.
- **The backends diverge on purpose** in per-backend AA compensation.
- **Performance runs backwards**: Canvas2D serves the machines with no GPU and
  is hand-tuned for them.

What is worth sharing is the thin layer of **pure scalar decisions** between
triangle emission and the canvas loop: which pixel row a glyph centers on, how a
sub-pixel span widens, how an alpha fades.

## Decision

`//! js-export: fnA, fnB` makes `pnpm gen:shaders` emit a TypeScript twin of
each function, lifted from **slangc's WGSL**: by then generics are
monomorphized, overloads resolved and conversions explicit, and the code is
still structured.

- **Scalar only, and every gap is a hard error** naming the construct. A
  transliterator that guesses is worse than a twin someone reviewed. `float2` is
  allowed in return position alone, as `[number, number]`.
- **Integer types are tracked**, since JS coerces to signed int32; signedness it
  cannot infer is refused. A plausible default type defeats a refusal, so an
  unannotated `let` takes its initializer's type or stays unknown.
- **Author a shared decision in px, with a thin clip-space wrapper over it.** A
  function that looks as if it needs vectors is usually a scalar decision in a
  packaging each backend should keep. Export a pair only where the pair is the
  decision, as `rectSpanPx` is.
- **Lift every decision an entry point makes**, not only the one needed: a
  partly-lifted `vs_main` looks finished, and the neighbour left inline is what
  drifted (the chevron window, whose Canvas2D copy dropped chevrons straddling
  an edge). Nothing inventories inline code. Two spellings of one rule that do
  not look alike are the signature to search for.
- **A twin is retired by a differential test** against a verbatim fixture.
  Check which side is right before making a sweep pass.
- `pnpm check-shader-oracle` sweeps every emittable function against slangc's
  C++, exported or not. The exported set is the half someone already thought
  about: widening it found that `Math.min`/`Math.max` propagate NaN where the
  shader drops it.
- A decline is a `//! js-skip` beside the function, checked on each build. Being
  scalar is not enough: there must be a consumer, and the two must be meant to
  agree.

## Rejected

- **SPIR-V as the intermediate.** SSA with phi needs control-flow
  reconstruction. Right only for a per-fragment test oracle.
- **Vector parameters or locals.** Vector locals and swizzles follow. Split the
  scalar decision out first.
- **Twins for `discExpand`** (Canvas2D has no quad), **`snpColor`/`baseColor`**
  (the payload is per-backend), **`scoreToY`** past its normalizer (a multiply),
  **`computeCorners`** (four calls per instance at 500k) **and `sBlend`/`yCurve`**
  as production code (one `bezierCurveTo` is better; they are exported as a test
  oracle).
- **A lint for inline decisions.** A comparison inside a `vs_main` is legitimate
  about as often as not.

## Consequences

- Generated JS is float64 where the shader is float32. Round, not truncate, a
  generated float going into bytes.
- A call costs about 0.56 ns per feature where a divisor can no longer be
  hoisted, and a hoisted reciprocal is itself a different number.
- The emitter couples the build to slangc's WGSL shape; the version is pinned.
- Where a TS constant means something only to a shader, use `export-consts`.
- A compute pass with a CPU fallback is the highest stakes: drift
  there is two users reading different numbers off one file.
