---
status: Accepted
summary: "A mark's `row` lane is a stable row key, and the vertex stage samples a row table (`buildRowTable`, `RowKeys`) mapping it to a drawn slot and color, so a reorder, focus, hide or recolor uploads no instance bytes"
---

# ADR-165: The row axis rides a table the vertex stage samples

## Status

Accepted (2026-09-24). The mark display drives it, under `rows` and `facet`, and
the multi-row feature display through it
([ADR-249](adr-249-the-multi-row-display-is-the-mark-display-with-a-paintings-default-plot.md)).

## Context

Every row display baked the drawn row slot, and often the color, into its
instance records, so a reorder, focus, hide or recolor re-packed whole regions:
a multi-row reorder cost 10.7 ms and 7.8 MiB a region at 1000 rows and 500k
features, and the mark display's 19.5 ms and 9.5 MiB. A render shader may bind
two combined samplers, each under its own filter, and vertex-stage sampling
ships.

## Decision

- **An instance's `row` lane is a key, and the pass binds a row table**
  (`rowTable.slang`): `rowTableLookup` answers hidden, the drawn slot and a color
  override through two `SampleLevel` reads, never `Load`. RGBA8, one texel per
  key in two planes, wrapped past 2048 keys, sampled `nearest`.
  `rowTableKeys` of −1 is a pass with no table, and the lookup is the identity.
- **One `RowTable` places a key** for the shader, the painter, the ink and the
  hit test. A shape declares `textures(params)` off the params its painter
  reads, so the backends cannot be handed different tables.
- **`RowKeys` assigns a name its key at first arrival and never moves it**, so a
  region encoded against it stays valid.
- A facet row is keyed by its section and depth (`facetRowName`,
  `facetRowTable`), hidden with its section.
- **A hidden key's instances stay in the buffer**, collapsed off clip space. At
  500k instances on an integrated GPU a focus draws 6.6 ms a frame against 0.7
  compacted, against 7 ms and 3.9 MiB a region on the focus itself.
- The multi-row category hide still re-encodes, since it changes which features
  the buffer holds.

## Consequences

- A reorder is 0.03-0.26 ms and at most 7.8 KiB for the whole display; a focus
  adds one scan per region for the key and extents.
- Hidden rows' values leave the axis through the drawn keys, with no copied
  lane.
- A display whose scaffold draws through `drawPlannedPasses` binds the table
  itself, since a plan carries no lens.
- Wiggle keeps its shapes
  ([ADR-227](adr-227-the-wiggle-display-keeps-its-shapes-and-shares-render-cores-kernels.md)).

## Rejected alternatives

- **Compacting the buffer on a focus.** Above. Revisit with a workload that pans
  a focused view at that scale, or a HAL draw taking an instance range.
- **A uniform array of slots.** WebGL2's 16 KB block tops out near 4,000 rows,
  the WebGPU ring rewrites it per block, and a scalar `uint[N]` crashes slangc.
- **A storage buffer.** Refused on the render path.
- **`Sampler2D.Load`.** Emits invalid WGSL.
- **The ramp and the table in one texture.** One filter for both, and the ramp's
  linear tap would bleed into the table.
- **The mark display through a mixed row space.** Two row spaces side by side.
- **A display lens for the table beside the params lens.** A display could
  forget one and draw differently per backend.
- **Reading "drawn" through `rowSlot` in `autoscale.ts`.** The website's figure
  recipes import that module as a dependency-free leaf.
- **Deleting `rowsLayout` and `FacetLayout.rows`.** They carry the row count,
  chip suppression and the tooltip's row label.
