---
name: wiggle-instance-packing-moves-to-the-worker
description: "Wiggle's instance packers (`packFillInstances` and its siblings) run on the main thread as each region arrives; moving them to the worker saves a frame but duplicates the encoder and keeps a large packed buffer resident."
---

# Wiggle instance packing could move to the worker

The four packers in `wiggleInstanceBuffer.ts` run on the main thread as each
region arrives, 9-515 ms a region at 1000 sources. A zoom across a BigWig tier
already refetches (ADR-125), so a worker-side pack rides along free there. At
ordinary size the cost is ~8 ms per fetch round, so it is verifiable only as a
frame leaving the top-self list
([INTERACTION_PERF](../../reference/INTERACTION_PERF.md)).
[wiggle-instance-records-carry-per-row-constants](../ready/wiggle-instance-records-carry-per-row-constants.md)
shrinks the same buffer.

What stands in the way, the second being the decision:

- **The encoder cannot leave, only be duplicated.** `createEncodeMemo`
  re-encodes every cached region when `gpuProps` identity moves, and color,
  plot type, summary mode and re-sort do not refetch, so those stay on the main
  thread. Two encoders must then agree for good, and the worker needs `origin`
  and the resolved color as pack arguments.
- **Retention.** The packed buffer is transient today; in the upload payload it
  is resident for the region's life, twice over, against a 256 MB
  `maxBufferSize` floor.
- **`rowIndex` is main-thread-bound.** The ordered source list is derived from
  the fetched data, so a fetch that discovers a source cannot be told its row.

[ADR-144](../../architecture-decision-records/adr-144-one-color-object-on-the-quantitative-display.md)'s
worker-or-`gpuProps` rule prices this move and does not forbid it. MAF went the other way (its GPU
encode is on the main thread, `mafEncodeViews.ts`). Measure the packers alone
first, then settle retention.
