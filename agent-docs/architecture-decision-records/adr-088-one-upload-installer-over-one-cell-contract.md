---
status: Accepted
summary: "One installUpload over one backend contract, upload(key, data) and release(key); the three installers were one diff split by how a departed key was released and by the name of the upload method, and per-key release makes the split unnecessary"
---

# ADR-088: One upload installer over one cell contract

## Status

Accepted. `noHandRolledAttach` allows `attachRenderingBackend` in
`installUpload` alone.

## Context

`RenderLifecycleMixin.attachRenderingBackend` keeps the callbacks from its first
call, since `startRenderingBackend` fires again on every context-loss recovery
and reinstalling would double every upload. Eight displays called it directly,
each restating that rule from memory. Three installers replaced them
(per-region, keyed shared-canvas, global) over one reference diff, split only by
how a departed key was released and by the name of the upload method. The diff
already knows which keys departed, so a per-key release makes the split
unnecessary.

## Decision

- **No display calls `attachRenderingBackend`**, which takes a setup thunk run
  once on the first attach. Whatever the callbacks close over is allocated
  inside it, so the once-only rule is structural.
- **One installer**: `installUpload(self, backend, { cells, inputs?, encode?,
  render })`, a map of immutable payloads diffed by reference
  ([ADR-078](adr-078-one-upload-autorun-and-a-diff.md)).
- **One contract**: `upload(key, data)` and `release(key)`.
- **A display with two cells of different kinds keys them by name**; `encode`
  receives the key and `upload` tells the cells apart by type (HiC, LD).
  `oneCell(key, payload)` is the spelling for one.

## Consequences

- The shared-canvas rule "never prune siblings" is gone: the mechanism cannot
  express the mistake.
- `attachRenderingBackend` stays a `#action`, since an installer reaches it
  through `self`; the lint rule is the visibility modifier MST lacks.

## Rejected alternatives

- **The primitive public, with only the thunk added.** It leaves eight displays
  restating a rule no type carries.
- **The three kept as ten-line presets over `installUpload`.** Three names for
  one thing.
- **One installer over a tagged union (`{ kind: 'keyed', … }`).** A tag every
  caller writes, and a backend type the mixin sees as `any`.
- **An explicit `release` policy parameter** (`prune` or `remove`). Per-key
  release makes it a non-choice.
- **A discriminated union of cell kinds for the two-cell displays.** More type
  machinery than two sites justify.
