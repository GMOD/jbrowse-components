---
name: feature-details-rerun-a-regions-steps
description: Each feature-details click on a mark display reruns the clicked layer's steps over the region in the worker; measure the click's latency on a big region before caching anything
---

# Feature details rerun a region's steps

`executeGetEncodedFeature` refetches the region and reruns the clicked layer's
steps to find the row behind `featureIndex` (adapter caches absorb the fetch). Time
a click on a multi-row display over a whole-chromosome GFF; well under a second,
delete this, else the worker keeps the last answer's tables per display.
