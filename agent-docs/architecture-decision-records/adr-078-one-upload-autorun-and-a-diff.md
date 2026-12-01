---
status: Accepted
summary: "Per-region streamed upload is one autorun over the map plus a reference diff, not an autorun per key"
---

# ADR-078: One upload autorun and a diff, not an autorun per key

## Status

Accepted. The helper is `installUpload`
([ADR-088](adr-088-one-upload-installer-over-one-cell-contract.md)).

## Context

Iterating a region map inside the upload callback makes MobX track every entry,
so each arrival re-fires it. A loop with no memory then re-uploads all N
regions, 1+2+…+N: 300 uploads instead of 24 on a whole-genome wiggle track. The
first answer was one autorun per key. A loop that remembers the last payload per
region uploads once per arrival anyway: the autorun re-fires N times, and the
uploads were the cost. Encode ran inside the per-key autorun too, so any wide
read there re-encoded every region.

## Decision

One upload autorun over the whole map, with two reference diffs:

- a region **re-encodes** when its map entry is replaced, or when the display's
  declared `inputs` change identity;
- a region **re-uploads** when its encoded payload changes.

`inputs` is memoized as a computed inside the helper, because a display's getter
builds a fresh object per call and its identity is what re-encodes every region.

## Consequences

- What stays quadratic is N map lookups per arrival, 576 `Map.get`s over a
  whole-genome load.
- A wide read inside `encode` re-runs the diff and encodes nothing.
- A region arrival paints once. An autorun created inside a running reaction is
  scheduled, not run inline, so the per-key form painted the pre-upload state
  first.
- A context-loss recovery re-uploads without re-encoding.
- An `encode` that throws for one region abandons that whole upload run.

## Rejected alternatives

- **Comparing `inputs` structurally.** A deep compare per upload run, and a
  silent dependence on what "equal" means for typed arrays.
- **Per-key autoruns for pure encodes beside the diff for whole-map
  computeds.** The diff serves both, and no display could tell from its own
  shape which it wanted.
- **A watcher autorun bumping a version box for `gpuProps`**, read untracked by
  the upload autorun. The two autoruns order unpredictably, leaving one frame of
  mixed state.

## Revisit if

A display whose regions are expensive to encode has `inputs` that differ per
region. The helper would need a per-region inputs key, not per-key autoruns.
