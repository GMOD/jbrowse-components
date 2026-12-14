---
name: painters-take-the-context-subset-they-paint-with
description: 48 test files cast a hand-built recording context `as unknown as` Ctx2D, CanvasRenderingContext2D or MarkContext2D, and 25 write their own `recordingCtx`, because the painters they test take the whole `Ctx2D`. Painters that take a named subset like `MarkContext2D` let render-core's typed `recordingContext()` stand in with no cast.
---

# Painters take the context subset they paint with

`Ctx2D` (`packages/core/src/util/paintLayer.tsx`) is
`CanvasRenderingContext2D | SvgCanvas`, and 24 source files paint through it,
most in maf, variants, features, linear-comparative-view and alignments. A test
can only hand such a painter a real canvas or a partial mock cast through
`unknown`, so 48 test files do the cast (30 to `Ctx2D`, 17 of those in
alignments) and 25 define a local `recordingCtx`, each recording a different
subset (ink strings, rects with fill, clips).

render-core already has the typed recorder: `recordingContext()` in
`packages/render-core/src/marks/drawAgainstHit.ts` implements `MarkContext2D`,
which both a canvas and `SvgCanvas` satisfy, and 21 files use it. A painter that
declares `MarkContext2D` (or a narrower named interface for what it calls)
takes it as is.

The call: narrowing a painter's parameter is a source change across 24 files,
not a test helper, so it waits on whether the painters should name their
surface. Proof per painter: its test drops the cast and the local recorder, and
`pnpm typecheck` stays clean.
