---
status: Accepted
summary: "No shared genome-quad vertex helper; hpmath atoms are the right granularity and the composition on top is single-consumer"
---

# ADR-040: No shared genome-quad vertex helper; hpmath atoms are the right granularity

## Status

Accepted (2026-07). Covers both shapes of the idea: a plain composition helper
and a generic vertex skeleton.

## Context

Nearly every GPU track draws instanced quads positioned by a genomic span and a
pixel row, which keeps inviting a shared vertex helper. The drift-prone **atoms**
are already shared in `hpmath.slang` and take primitives rather than a `Uniforms`
struct (`hpToClipX`, `snapToPixelX`, `extendToMinWidthX`, `quadLocal`), and
`pointGlyph.slang` is the precedent for a shared shape module.

## Decision

**No shared vertex helper, and no generic skeleton.** The bar for a shared shader
module is **two real consumers**, non-obvious math and a drift hazard.

- The full composition (`genomeSpanX`) has one consumer, `rect`: the other users
  of its atoms derive clip-x differently, and `mismatch` diverges on purpose.
- A whole shader that exists twice byte-for-byte is the other case, and is worth
  extracting (`rowRect.slang`, `diagonalGrid.slang`); check that the regenerated
  `.iface.generated.ts` is byte-identical.

## Rejected

- **`genomeSpanX` / a `genomeQuad` module.** One call site, trivial composition,
  and three readable lines moved out of sight.
- **A generic Slang skeleton over a per-mark instance struct.** A green spike
  unlocks a multi-week migration with no demand, and a red one falls back to the
  helper above. Its unknowns: whether a generic keeps attribute locations
  identical on both targets (drift is a silent per-backend bug), whether
  reflection stays a flat struct, varying layout, and the regex GLSL pass.
- **Sharing alignments' `flippedQuadPos` into canvas.** Canvas flips upstream by
  negating `bpRangeX`; a second `flipX` double-flips reversed blocks. A skeleton
  would need the two flip models reconciled first.

## Revisit if

Three or four new quad displays land together, or third-party shader ergonomics
become a concrete demand. Then spike `rect` alone and diff its generated layout.
