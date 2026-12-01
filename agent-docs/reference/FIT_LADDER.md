---
name: fit-ladder
description: What does a feature track give up, and in what order, when its features do not fit its height? Read before changing a fit rung, a label floor or the sibling label cull.
audience: internal
kind: spec
---

# The feature track's fit ladder

Where the display fits to height, the first rung of `FIT_LADDER`
(`plugins/features/src/LinearBasicDisplay/fitLadderOrder.ts`) that fits wins,
each laid out lazily, and the last always returns. The policy is **names before
isoforms** and **names before height**.

- `full`: names and descriptions.
- `labels`: descriptions dropped.
- `isoforms`: each gene trimmed to the most transcripts whose named pack fits;
  skipped under `geneGlyphMode: 'all'`.
- `thinned`: every name kept, bodies shortened to a floor.
- `decimated`: a name only where it is isolated, then bodies grow back.
- `bodies`: no names or descriptions.
- `bare`: part labels dropped too, where rows below are reserved for them.

Rules the rungs depend on:

- **Gene names are solved over bodies at the squeeze floor (`fitMinScale`);
  other names keep the labelled floor.** Declined:
  - Using the squeeze floor only when no name survives the labelled one: one
    surviving name blocked it, so a taller track showed fewer names (RefSeq 25
    at 110 px, 17 at 115 px).
  - Keeping the larger of a labelled and a gene-only solve: it lost names as the
    track grew on 12 of 21 mixed fixtures and repacked on every pan.
  - The accepted cost is body height: mean scale 0.46 to 0.22 on an irregular
    synthetic fixture.
- **Probe both ends of the decimation bisection.** Factor 0 is not known to
  overflow and the cap is not known to fit; an unmeasured bound once hid every
  label.
- **The rungs measure the features on screen**, so a stack the fetch buffer made
  tall off screen neither strips labels nor squeezes boxes.
- **The squeeze floor is built on the shortest drawn box**, not a feature's
  laid-out extent, which counts every stacked transcript and label row.
- **The isoform count is solved after the fetch**
  ([ADR-092](../architecture-decision-records/adr-092-isoform-trimming-is-a-rung-of-the-fit-ladder.md)):
  a strand arrow takes layout width the worker never sees.
- **The kept-name pass runs only up to `MAX_KEPT_NAME_CANDIDATES` names on
  screen**, since on a dense track the one name kept would hop with every pan.
- **Two sibling part labels that meet drop one of them** (`forEachDisplayLabel`).
  Order by bp spans and label widths, not by the x a label slides to at the
  view's edge, so a pan never drops a label pinned at its own part's left edge.
  Stacking a repeat's parts onto rows of their own was declined: it costs the
  repeat its one-row height.

Across a collapsed-intron seam the packer measures on the drawn axis
(`drawnAxis.ts`). **A name's rows never reach back past a seam**, or they collide
with whatever runs into it from the other side and cost a fitted track every
non-gene name.

**An unset color slot lets the file speak; any set value wins.** A UTR falls
through to `encoding.color`, or the config beats the file at one end of a gene
and loses at the other.
