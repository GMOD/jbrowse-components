---
status: Accepted
summary: 'A status field aggregates across the concurrent OPERATIONS that share it, not just the regions of one fetch; a stream ends by retiring its slot, and blanks the field only when it was the last'
---

# ADR-081: A status field is one fan-out, and `clear` retires a slot

## Status

Accepted.

## Context

[ADR-080](adr-080-a-phase-ends-when-it-stops-reporting.md) settled how one
fetch's regions share a display's status field. A display runs more than one
operation, and each wrote the field directly and **blanked it when it finished**,
so one ending wiped a label the others were producing. It was live: on `reload()`
the variant display's sources and cell fetches run together, and clustering
blanked a viewport fetch.

## Decision

**A status field is a fan-out over the operations that share it.** Each takes a
slot on the one window per owner (`createStatusWindow(write)`,
`open({ isCurrent })`), and `clear` retires the slot, blanking the field only
when it was the last.

- The field has one writer, so its guard covers every status and clear.
- The window reopens when the field goes idle; `reset` is for teardown.
- **The `begin()` that supersedes a run retires its slot**, after opening the
  replacement's, so the label survives the handover. Waiting for the old run's
  `finally` summed its last reading into the replacement's bar: a load at 60%
  read 40% after a pan.
- **The last determinate reading is held only where slots are raw reporters**
  (`createStatusFanOut`), not one level up.
- Two operations are never in one phase, so the aggregate picks the earlier one
  (ADR-080). Retiring the last slot clears the phase order.

## Rejected alternatives

- **The rotation skipping its blank on a lent window.** It would decide what the
  other operations are owed, and it fixes nothing for clustering.
- **A "someone else is reporting" predicate.** Every operation told about every
  other; the answer needed is the aggregate.
- **Keeping a retired slot's `completed` totals.** One operation's bytes were
  never another's denominator, and a long-lived aggregate would accumulate them.
- **Aggregating while `clear` still blanks.** The same bug with a layer.
- **A second `.volatile` after the actions** for a type-safe writer. Another
  layer on every display's inference budget.

## Consequences

- **An operation that never retires its slot pins a label up for good**, which is
  why `openStatusStream` hands back the clear, and why the window reports in dev
  past a plausible number of streams.
- A hand-written `setStatusMessage` label is supported and is no participant.
