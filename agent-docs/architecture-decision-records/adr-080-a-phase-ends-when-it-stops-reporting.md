---
status: Accepted
summary: 'A fan-out slot retires a phase on any status that is not that phase moving forward, credits it once, and never blanks the shared label'
---

# ADR-080: A phase ends when its slot stops reporting it

## Status

Accepted.

## Context

`createStatusFanOut` gives each concurrent operation a status slot (one visible
region's RPC, in the LGV displays) and re-derives the one status the loading UI
shows through `aggregateStatus`. Slots cross phase boundaries at different
times, and phases measure different units: a summed bar of one slot downloading
`0/400000` bytes beside one laying out `150/300` features read 0.04%. Keying the
end of a phase on the `''` a phase helper writes also failed: phases nest, so a
download closes onto its enclosing label and never onto `''`, and the bytes left
the fraction as each region finished. Labels flapped several times a second.

## Decision

- **Only operations in the same phase are summed.** `current` and `total` are
  additive within a phase and incommensurable across one. A slot with nothing
  comparable is charged the mean of the known totals.
- **A determinate phase is over when its slot stops reporting it forward**: on
  any status that is not the same message with a non-decreasing `current`. It is
  credited once, to both halves of the fraction. A slot that finished the
  winning phase and moved on counts that work and no mean on top.
- **The phase that wins is the earliest the batch is still in**, by the label
  each slot last reported; the batch leaves a phase when its last slot does. A
  phase with something to measure beats one without, so a region still sizing
  its request does not hold the label over one reporting bytes.
- A winning phase nothing is measuring shows its label alone.
- **The fan-out never writes `''`.** An empty aggregate writes the last label
  alone, and it is written rather than skipped, because a write is what
  displaces a percentage queued behind the throttle window (ADR-071).
- A phase holds its last reading across a gap between reads, and only there.
- The bar does not read complete while a slot is in flight.

## Rejected alternatives

- **Averaging the per-slot fractions.** It discards size: two regions, one 10x
  the other, are not half done when the small one finishes.
- **Normalizing each slot to a fraction in the worker.** The weights that turn
  phases into one fraction are wrong by construction, and every producer would
  have to adopt it in step (ADR-071).
- **Picking the phase most slots are in.** A count changes hands as regions
  cross a boundary and changes back as they finish, so three regions of 1, 9 and
  50 kb showed download, layout, download, layout in one fetch.
- **Phase helpers closing onto `''`.** An inner phase would blank its caller's
  label for the rest of the caller's work.
- **Skipping the write when the aggregate is empty.** The status queued behind
  the throttle fires after its work ended (`FetchMixin.test.ts`).
- **Clamping the fraction so it never decreases.** A region joining a batch is
  new work and must lower the bar; telling that from a slot re-entering a phase
  fails once fan-outs nest, as MAF's does.

## Outside the fan-out

- A superseded fetch or rotation keeps the label and drops only the token and
  the throttle window; the fetch that ends clears it.
- Every stream must be closed: a fan-out cannot see the end of a batch, so an
  unclosed one leaves its last label up.

## Consequences

- A straggler holds the label for the whole batch.
- The bar goes indeterminate while every slot is between phases, and can step
  back a point or two when a slot opens a read nobody knew was coming.
- A slot can be credited for a phase it abandoned, which ends with its fetch.
