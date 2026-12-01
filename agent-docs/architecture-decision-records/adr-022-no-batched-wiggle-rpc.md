---
status: Superseded
summary: "Reversed: wiggle batches every visible region into one RPC, because an adapter that sees every region at once can coalesce adjacent on-disk blocks across them"
---

# ADR-022: No batched wiggle RPC; per-region parallel dispatch is the right shape

## Status

Superseded: both wiggle displays batch. The rule for choosing is on the runners
in `fetchEachRegion.ts` (`fetchEachRegion`, `fetchAllRegions`,
`fetchRegionsBatched`).

## What was decided, and what reversed it

The per-region fan-out was kept because batching looked like a trade of
microseconds of dispatch against serialized fetch latency: all of one track's
calls land on one sticky worker, where N concurrent calls overlap their range
requests, and a naive batch loops over them. No condition on its revisit list
(fetches ceasing to overlap, per-call setup growing, dispatch dominating a
profile) ever came true.

What it priced at zero was **what the adapter can do once it sees every
region**. `BigWigAdapter.getFeatureArrays` hands the set to bbi, which merges
adjacent on-disk blocks across region boundaries, so a whole-genome or
collapsed-intron view issues fewer range requests. A fan-out cannot express
that.

## What still holds

- Batching buys no worker parallelism: one track's regions parse on one thread
  either way. The only lever there is sharding a track across workers, at the
  cost of duplicated adapter caches.
- A batch loses progressive drawing and cancels as one unit, so a display whose
  adapter gains nothing from adjacency fans out.
