---
name: screenshot-anchors-for-reads-arcs-blocks-and-cells
description: Screenshot callouts and clicks still guess a fraction of a track for reads, arcs, synteny blocks, MSA cells and unlabelled VCF records, because no anchor names them (the `feature`, `row`, `lane`, `domain`, dotplot, graph and structure anchors exist).
---

# Anchors for what `feature` and `row` cannot name

Specs still guess `fracY` or pixels where no capture anchor names the thing. Each
needs the display to say where it drew one, as `featuresNamed` does, through
capture's `resolveAnchor`.

- **A record with no usable name** (`graph-hprc.ts`'s KIV-2 and ABCA7
  `RECORD_BAR`; `truthset_8_1` in `cancer_sv/derivative_inserts`): match a VCF ID
  on its own.
- **An alignments read** by name (`alignments.ts`, `ui.ts`, `cancer_sv.ts`).
- **A junction arc or `link`** by its two ends.
- **A synteny chain block, or a record inside a multi-way lane**: `lane`
  names the lane and its `loc` the view's column, so a lane fit to its own span
  places a record off that column by its indels; a position in the lane's own
  genome would land on it. The ribbon band between two lanes has no anchor
  either (`synteny.ts`'s gorilla-rhesus, MAPT, flipped-lane and H9 hap2
  callouts pick it by `fracY`).
- **An MSA cell** by row name and column (`domain` names a domain's block); `sod1_codon_hover` moved from dog to
  rabbit when a row above it left.
- **An alignments group band**, by its chip's label.
- **The dotplot drag** in `synteny_from_dotplot_view`: `dotplotAnchor.ts` takes
  `hLoc`/`vLoc` already.

**`score` accepts any value within a twentieth of the axis** (`scoreAnchor.ts`),
which can hold a neighbor: on `protein/tp53_y220c` that is 0.25, and Y220S
(0.744) is 0.13 from Y220C (0.870), so with Y220C gone the callout would land on
Y220S and pass. A tolerance on the anchor would settle it. The twentieth is also
linear, so wrong on a log axis; no callout uses one yet.

A fraction stays right at a step between two scores, a whole-track box, a pileup's extent, a
ribbon, and a label parked in empty lane space.
