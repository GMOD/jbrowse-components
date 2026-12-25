---
status: Accepted
summary: "render-core gains a `line` shape (`lineStepMark` and `lineCenterMark` over `lineCommon`), and the mark display draws `mark: 'line'` through it, `interpolate: 'step' | 'linear'` choosing the module"
---

# ADR-184: A line is a mark

## Status

Accepted (2026-09-28). Wiggle draws its own lines
([ADR-227](adr-227-the-wiggle-display-keeps-its-shapes-and-shares-render-cores-kernels.md)).

## Context

A `line` spike measured at parity with wiggle's hand-written step and centre
lines (pack 0.96x, paint within 1.12x at a million instances) and was declined
on one ground: wiggle's payload was interleaved positions with one color and one
row per source, so porting it onto per-instance lanes would have retained 16
more bytes a feature, and without wiggle the shape had one consumer. That left
the mark display with no line, so a BigWig under `marks` could not draw the
picture a quantitative track is usually read as.

## Decision

- **Two entry modules, one uniform block.** `lineStepMark.slang` reads an
  instance's `prevY` and `nextY`, `lineCenterMark.slang` its `prevX`,
  `prevX2` and `prevY`; each reads only the neighbour its variant draws, so
  neither carries the other's fields. `lineCommon.slang` holds the `Uniforms`
  struct both bind, the two sentinels the packer writes (`GAP_Y`,
  `NO_PREV_X`) and where a value lands in its band. Wiggle split its own line
  shaders the same way for the same bytes (`plugins/wiggle/src/CLAUDE.md`).
- **The row is a key through the row table**, as `bar`, `point` and `span`
  read it: a hidden row's instances leave clip space, a color override paints
  the row, and a rowless caller draws on the canvas as one band.
- **The step joins abutting spans on one row** (`x2[i-1] === x[i]`) and drops
  to `origin` across a gap, its three quads flat-filled and meeting edge to
  edge, so a translucent joint inks once. Two verticals still overlap, and
  blend twice, where a joined bin or a gap is narrower than the stroke. **The
  linear variant links an instance to the previous one on its row within
  `gapBp`, or touching it**, one stretch or one per series, a channel the caller stamps per
  payload so both backends break a run in the same place; absent, a row is one
  run. A `window` step's own gap breaks at introns by design: bridged, real
  exome depth draws a level where no read lies. It is read off a series'
  spacings, of which one in five may be a gap, or one in two behind a `bin`
  step (`pathSeries.ts`; the cost is under Consequences). No one share serves
  both: on HG002 CpGs no step binned, one in two breaks a line 25 times in
  400 kb where one in five breaks it 0.3 times, and on NA12878 exome bins
  200 bp wide at 10 reads or deeper, one in five bridges 85% of the bases
  missing under `[-1, 1]` where one in two bridges 12%. Depth binned before it
  reached the file is still read at one in five. Its capsules union under a
  max blend with analytic coverage, as wiggle's centre line did.
- **`mark: 'line'` on the mark display**, `interpolate` a mark slot with the
  wiggle display's two values, `encoding.size` the stroke width defaulting to
  1 px, `y` required, color a constant, a categorical scale or a ramp.
- **Ink is the instance's own strokes**: the step's rise, top and drop, the
  linear variant's two half segments meeting at its midpoint, or its dot. The
  hit test answers the same instance (ADR-110), so a hover on a segment names
  its nearer end.

## Consequences

- [ADR-185](adr-185-a-color-over-the-plotted-value-reads-the-y-lane.md) resolves
  a threshold in the shader off the `y` lane, so a line's rise across a cut
  changes color at the cut.
- **A smoothed line over binned CpGs breaks more, by the bin width and the
  frame**, so an `auto` width can change how broken it looks on a zoom. Accepted:
  a break where no data lies misleads less than a level drawn across an intron.
  A written `gapBp` on the mark overrides it. Breaks in the methylation
  tutorial's HP1 file over `chr15:24,800,000-25,200,000`, where one in five
  breaks the line 1 to 3 times at any width up to 500 bp:

  | Bin width | `[-1, 1]` | `[-2, 2]` | `[-10, 10]`, the default |
  | --------- | --------- | --------- | ------------------------ |
  | none      | 1         | 1         | 1                        |
  | 10 bp     | 21        | 21        | 21                       |
  | 20 bp     | 19        | 19        | 19                       |
  | 50 bp     | 6         | 6         | 6                        |
  | 100 bp    | 388       | 99        | 1                        |
  | 200 bp    | 76        | 12        | 1                        |
  | 500 bp    | 3         | 1         | 1                        |

## Rejected alternatives

- **One module with a `variant` uniform**, the spike's shape: 40 bytes an
  instance, 12 of them the fields the other variant reads.
- **A wider channel contract for wiggle** (a constant color beside the color
  lane, a row offset in the params, interleaved positions as a channel). Each is
  a second spelling of a lane so that one consumer skips a copy.
- **Taking a written `gapBp` off the worker request, so editing it refetches
  nothing** (the 2026-11-21 mark display audit). The packer reads it in
  `linksBefore` (`lineMark.ts`), so a render-only `gapBp` would still re-pack
  and re-upload every line on a change, and the worker derives one from a
  `window` frame where none is written (`pathSeries.ts`). Riding the payload
  keeps one source both backends break a run by.
