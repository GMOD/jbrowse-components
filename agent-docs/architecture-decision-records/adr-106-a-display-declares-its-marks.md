---
status: Accepted
summary: "A display declares a mark list (a shape bound to its payload by two lenses) and `createMarkBackend` derives both backends from it; `defineMark`'s option set is third-party ABI. Restores ADR-090's render half; ADR-091's factory rejection stands"
---

# ADR-106: A display declares its marks

## Status

Accepted (2026-09-09). Amends
[ADR-090](adr-090-a-mark-is-a-shape-plus-its-channels.md) and
[ADR-095](adr-095-a-shape-composes-a-scale-at-compile-time.md).
[ADR-091](adr-091-a-displays-settings-are-a-declaration.md)'s rejection of the
factory and the settings table stands.
[GPU_RENDERING.md](../reference/GPU_RENDERING.md) is the operational doc.

## Context

ADR-091 reverted the mark with the factory, unmeasured, because it was a field of
the spec. The render half then came back without a factory, one display at a
time.

## Decision

**A display declares a mark list.** A `MarkShape` is one `.slang` with its
packer, uniform writer and Canvas2D painter. `defineMark` binds it to a payload
through two lenses, `channels(region)` and `params(state, region, block)`, and
`createMarkBackend` is both backends; the export and the hit test come with it.

- **No spec and no factory.** A display composes its own MST chain.
- **The lens is a pick, never work.** The encode stays the display's.
- **A shape lives where its consumers are**, on ADR-040's bar.
- **A frame plan** for display-wide gates (`planMarks`, `drawPlannedPasses`): the
  pileup's per-block walk measured 1.29x and the plan 0.46x.
- **The mark layer is the published GPU path**, so `defineMark`'s options and
  `MarkShape`'s members are third-party ABI. An option is added on a second
  in-tree consumer's pull.

## The ladder

| Rung | Position |
| --- | --- |
| authoring: a reader picks a mark and wires channels | refused in general; open for the quantitative class (ADR-107) |
| a declared settings table | refused on measurement (ADR-091) |
| the mark: drawing, hit test and export from one declaration | adopted |
| a shape composing a scale at compile time | adopted (ADR-095) |

## What the layer does not hold

- **Text**, as a shape: a `fillText` in the frame loop flushes style recalc. The
  mark display's `text` is a DOM layer (ADR-162).
- **Scales as a slot on `defineMark`** (ADR-097), **and layout.**
- **A second mark vocabulary**: the pileup's rule codes are a shape's
  parameterization, data because a callback per rule was megamorphic.

## Rejected alternatives

- **The example plugin on `bar`, its shader deleted.** It is the plugin-local
  form on purpose.
- **One channel vocabulary.** `startEnd` is the worker payload, addressed by `2i`
  in 18 modules; splitting it waits for a consumer needing two arrays.
- **`sweepMarkAgainstHit` over the pileup shapes.** It wants pixel-box
  containment, and they answer inside a bp span.

## Consequences

The declaration buys a plugin with its own shape hover, export and the hit gate,
not lines (the example went from 664 to 837).
