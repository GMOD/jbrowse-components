---
name: a-synteny-group-id-gives-a-block-one-identity-across-rows
description: A synteny feature knows only its one `mate`, so a block in a view of several genomes cannot keep one color, highlight in every row on hover, or be filtered to "present in all". An optional adapter-provided `syntenyGroupId` beside `mate` gives all three.
---

# A synteny group id gives a block one identity across rows

A synteny feature has one `mate` and no block id. An optional adapter-provided
`syntenyGroupId` beside it, an identity overlay and not a render unit, gives one
color per block across rows (a main-thread recolor), hover-highlight in every row
and "present in all N" filtering; `MultiWaySyntenyDisplay` is a third consumer.

MCScan `.anchors` already states `block` (ADR-281), numbered per file; start
there. MAF can populate it; PAF leaves it undefined. It does not draw a ribbon
that skips a row: that is a level-model and z-order change
(`LinearSyntenyDisplay/afterAttach.ts`, `connectedViews`), and the id is its
prerequisite. Chaining is
[block-level-synteny-from-external-tools](../ready/block-level-synteny-from-external-tools.md).

The call: an adapter field before a user asks, and whether a per-file number is
made global or a new id minted.
