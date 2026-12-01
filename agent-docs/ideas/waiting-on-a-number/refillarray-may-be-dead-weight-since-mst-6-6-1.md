---
name: refillarray-may-be-dead-weight-since-mst-6-6-1
description: "`refillArray` works around a quadratic array reconcile that `@jbrowse/mobx-state-tree` 6.6.1 made linear; time a 5,000-name reorder through plain assignment and drop the refill if it holds."
---

# refillArray may be dead weight since MST 6.6.1

`refillArray` (`configurationSchema.ts`) refills an array slot in place, since
assigning made MST reconcile a 5,000-name reorder in seconds against 50 ms.
`@jbrowse/mobx-state-tree` 6.6.1 reconciles in linear time and the tree is past it.
Time that reorder through plain assignment; near 50 ms, drop it.
