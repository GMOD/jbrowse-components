---
status: Accepted
summary: "The grammar holds a row order and tree (`rows.sort`, `rows.tree`), and whatever computes them writes them there: the clustering run, R, an agent. Clustering is no transform step, no jexl function and no lasting `rows.cluster`"
---

# ADR-309: The grammar holds a row arrangement, and an operation computes it

## Status

Accepted (2026-12-31).

## Context

Clustering sits beside the display grammar: `runClustering` and `clusterRegion`
start one run, clear themselves and leave `rows.sort` and `rows.tree`
([ADR-157](adr-157-a-row-displays-arrangement-is-the-rows-config-object.md)).
The question was whether the grammar should state the clustering itself, or
whether a general programmable layer such as jexl should compute it.

## Decision

- **The arrangement is grammar, and computing it is an operation.** An operation
  reads the rows and writes `rows.sort`, and `rows.tree` with its provenance, as
  one edit.
- **A session declares a run with one key.** `clusterRegion` names where, and
  `runClustering: true` takes the region in view. The key clears when the run
  ends, and a screenshot or export waits for it.
- **The programmable layer is outside the app.** A method JBrowse lacks (another
  distance or linkage, a PCA order) is computed in R, Python or by an agent over
  `jb.getFeatures`, and written to the same two members. An outside order stands
  as a run's does. An outside tree without provenance is supplied data: it
  turns towards `rows.sort`, hides while that order splits one of its clades, and
  survives a reorder, where a run's is dropped.
- **jexl stays per record.** It derives the field a mark plots, which a
  clustering run then compares.

## Rejected

| Proposal | Why not |
| --- | --- |
| A `cluster` transform step | Steps run per fetched region, so each region would order the rows its own way, and a reorder would refetch |
| A jexl function over the whole table | jexl evaluates one record, synchronously. The function would be the same built-in operation without progress, cancellation or the GPU path |
| A richer language in the config | A share link would carry code, and the validator, menus and legend could not read it |
| A lasting `rows.cluster: { region, on }` | The order would have two owners. The columns of a signal or mark run follow the view's width, so one link could give two orders; an undo or a hand reorder would start the run again; every open would read the region with no reader asking; and `on` means nothing for genotypes or identity |

## Revisit if

Admins ask for a track that opens clustered without a finished tree in its
config. That recipe's tree would be derived and never stored, entering where an
adapter's guide tree does, over a column count that does not follow the view.
