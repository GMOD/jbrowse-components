---
status: Accepted
summary: "The worker ships every isoform; a fit-ladder `isoforms` rung between `labels` and `decimated` trims transcripts per gene so names stay drawn, and track height is no RPC cache key"
---

# ADR-092: Isoform trimming is a rung of the fit ladder

## Status

Accepted (2026-08). Amended by
[ADR-093](adr-093-level-of-detail-keys-off-what-is-on-screen.md).

## Context

A 145px fitted gene track drew ten transcripts of LDB3 and no gene name. The
count was decided in the worker before the fetch, from a row budget that could
not see the pack: the packer put LDB3 under its neighbour because a strand arrow
is 8 px of layout width, and the worker never sees `bpPerPx`. Every rung the
ladder then had gave up a name, where five of ten transcripts with the name on
is the more useful picture. No pre-fetch estimate can price a strand arrow, a
label overhang or a neighbour's row.

## Decision

**The worker ships every isoform, and the fit ladder trims where it can see the
pack.**

```
fit:    full → descriptions(most crowded dropped) → labels → isoforms(k solved, names kept) → decimated(k) → bodies(k) → squeeze
fixed:  full → isoforms(k solved against the slot)     → scroll
grow:   full
```

- **`descriptions` sits between `full` and `labels`** (2026-12): a description
  stays where it ends before the next feature starts, and the ones with the
  least room go first while the stack is too tall. Where none stays the ladder
  goes on to `labels`. Letting one run past the next feature kept more of them
  (10 against 4 on the trp operon figure) and is declined: each pushes a feature
  down a row, 17 of 32 genes on one human figure, and the operon bar fell from
  above its genes to below them.
- `k` is the largest transcripts-per-gene whose names-kept pack fits, found by
  integer bisection. At k = 1 overflowing, the rungs below inherit 1: every
  isoform goes before any name does. A gene the user expanded is never trimmed.
- **"All transcripts" withholds the rung** (`showsEveryIsoform`, off the raw
  `transcripts.mode`), so under `all` transcripts outlast names. Withheld rather
  than solved to a no-op, which would report `level: 'isoforms'` over a stack
  every transcript survived.
- What crosses the boundary for it: a child ordinal per primitive, stamped over
  the range each root child emitted so it holds at every nesting depth, and an
  `IsoformStack` per gene. The stack carries a `rank` because drawn order is not
  ranked order.
- The trim runs before `applyHeightScale`, while px and label rows are still two
  numbers.
- **The `representative` mode stays in the worker**, with the `expandedGeneIds`
  argument it needs. It is the payload gate at whole-chromosome zoom, where
  shipping every isoform was never measured.

The mechanism is `solveIsoformCount` (`fitLadder.ts`), `trimIsoformStack` and
`applyIsoformTrim` (`isoformTrim.ts`) and `IsoformStack` (`rpcTypes.ts`), in
`plugins/features/src`.

In fit mode `k` is solved over bodies at their floor, then the bodies grow back
as far as `k` allows, so rows squash before any is cut. The floor is the
labelled floor while any text draws, the one `thinned` spends to keep every
name, and the squeeze floor with none. `thinned` also runs for `below`
subfeature labels with names off, so they keep their rows by shortening bodies
before `bare` drops them. Fixed mode keeps full bodies. Solved over full bodies,
`k` reached 1 before any body shortened; over floors, RefSeq gene models at five
hg38 loci (1400 px, 80 to 320 px tall) drew 1.6 to 2.0 times the transcripts
with every name kept. A middle floor of 0.70 (1.3 to 1.4 times) is declined: it
would be a second constant keeping the cut-before-squash order.

## Rejected

- **The cap in the worker, with the budget in the RPC cache key.** It saved
  payload (4.6% at a 400 px track, 37% at 100 px), and made every track resize
  past a row boundary clear and refetch each visible region.

## Consequences

- A trim costs a re-pack, not a fetch.
- Every multi-isoform gene pays for `rankIsoforms` on every layout.
- A global `k` trims a lone gene in a sparse column to the crowded one's count;
  per-gene refinement is parked in `agent-docs/ideas/`.

## Revisit if

The worker's `representative` collapse is measured: the payload of an uncapped
whole-chr1 gene track against the same track collapsed.
