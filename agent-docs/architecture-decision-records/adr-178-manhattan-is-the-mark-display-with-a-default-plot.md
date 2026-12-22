---
status: Accepted
summary: "`LinearManhattanDisplay` is the mark display with a default plot of points at `score`, adding only the LD join to an index SNP; LD coloring is written as two point marks, and `scoreField`, `color` and `ManhattanColor` go."
---

# ADR-178: Manhattan is the mark display with a default plot

## Status

Accepted (2026-09-26). Colin chose "Manhattan → marks + LD". Amends
[ADR-107](adr-107-the-quantitative-class-is-authored-in-config.md).

## Context

The Manhattan display repeated the mark display's point plot by hand, about a
thousand lines, and had none of its facets, rows, transforms or Edit plot. What
it had of its own was the LD join: an index SNP, the r² each fetch joins against
it, and the menus that set both.

## Decision

- **The schema is the mark display's with a default `marks`**, and the model
  composes the mark model, adding `indexSnp`, its pick and the LD menus through
  two hooks, `adapterOptions` and `resolveAdapterOptions`.
- **The top hit is the adapter's, read off the file** and reported in a fetch's
  `facts`, one per 256 equal bins of the region, so nothing the plot does can
  move it and `topSnp` counts only a hit inside a visible block. Read off the
  drawn points, the join's own `ld_role` filter changed it and a plot refetched
  without end.
- **The index is picked once**: when a plot first joins LD with none set, and
  when "Color by LD to index SNP" is turned on. Following `topSnp` turned one
  fetch's output into the next fetch's input.
- **A plot that names an LD field joins LD** (`joinsLd` scans the worker request
  for `r2` or `ld_role`, as a field or a word of a `jexl:`). LocusZoom's plot is
  two point marks, each with an `ld_role` predicate in its own `filter`.
  `withLd` makes that pair of each point mark and `withoutLd` strips exactly
  those pieces.
- **The LD fields are the join's alone.** The adapter drops a file column of
  either name: a summary file's own `r2` is imputation quality.
- **The index's variant is found by its id** (`ldOfIndex`), read off the GWAS
  file's own row, since an LD panel holds a SNP and an indel at one position.
- **One index across a view's GWAS tracks is a pick** (2026-12-22):
  `colorAllByLdToHit` writes it on every display that `takesLdIndex`. Studies of
  a locus rarely share a top hit, so each track's own pick colors it by a
  different SNP.
- **A stack joins LD through its studies** (2026-12-22). `MultiWiggleAdapter`
  hands each `GWASAdapter` the fetch's `opts`, so the join names the index's
  contig by all its aliases and each study picks the one its own `ldAdapter`'s
  file uses. A region without the index is fetched with `ld: null`, so a study
  with no LD file drops an `r2` column of its own there too. One track is one
  index. A row per study with its own y axis is not
  built: on a shared `symlog` axis a peak of 24 reads beside one of 312.
- **"Create multi-row track" stacks GWAS tracks** (2026-12-22), carrying their LD
  marks and no other plot, which may read a column the rest lack. It draws no
  significance line: 5e-8 is a human convention.
- **A join that colors little says why** (`sparseIndexNotice`,
  `LD_FILE_HAS_NO_R2`), through the fetch's `notices`.
- The byte gate stays off: a genome-wide view is the display's case.
- LocusZoom's key comes from members every mark display's key has.

## Consequences

The insertion triangle is the SV-GWAS demo's own `shape`. `jbrowse validate` runs
the mark rules on any display whose manifest lists `marks`.

## Rejected

- **Retired spellings for `scoreField`, `color` and `size`.** Betas only, and
  three keys would merge into one list entry.
- **A model-level color preset for `r2`.** The paint would say threshold and the
  editor categorical.
- **Inferring the join from the encodings for the notice.** It held only for
  plots shaped like `LD_MARKS`.
- **The top hit after the plot's shared steps.** A filter on `ld_role` would
  make it depend on the join it picks the index for.
- **Joining whenever the track has an LD file and an index.** Every default plot
  would fetch twice to color nothing.
- **An index SNP named by its id.** No position to anchor the LD window.
- **The index following the top visible SNP under a row focus.** A focus would
  refetch every region.
- **A conditional color (Vega-Lite's `condition`) for the pink index.** Layering
  with a `filter` uses pieces the grammar has.
- **Stashing the pre-LD plot and restoring it, or a `colorByLd` flag.** A hidden
  second copy, and Edit plot would show a plot other than the one drawn.
- **Detecting a per-index LD table by its shape.** Any count is a guess, and the
  snap moves an index the user picked.
- **All-pairs demo LD tables.** On the order of a hundred million pairs at FTO.
- **Coloring a bar-only plot by LD.** No config has one; the item greys out.
- **Tracks following one index on their own.** Moving one track's index would
  refetch and recolor tracks the reader did not touch.
- **A multi-GWAS display, or this one folded into `LinearMarkDisplay`.** Rows and
  overlays of several studies already draw here over `MultiWiggleAdapter`, and
  the class holds only the LD join. Folded in, the join, the index and the menus
  would each need a general mechanism with one user.
- **A notice for an LD plot whose marks all fail `placesEachSnp`.** The
  adapter's notice covers the grey plot.
