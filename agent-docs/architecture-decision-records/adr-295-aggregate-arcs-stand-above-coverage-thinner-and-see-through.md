---
status: Accepted
summary: "The aggregate arcs draw by default in a 60 px strip above coverage, stroked 1 to 6 px on a log10 scale of the read count, a wider arc more see-through: opaque at 1 px, 0.55 at 6 px. Amends ADR-272"
---

# ADR-295: Aggregate arcs stand above coverage, thinner and see-through

## Status

Accepted (2026-11-29), Colin's pick from captures of four options at seven
loci: "we should probably go above for aggregate. we may also try to increase
the angle of the arcs to be steeper going up, and make even super-well-supported
arcs a little thinner because it drowns out thinner arcs...maybe even using a
little alpha blending", then on the captures of the result: "all three seems
good for arc style".

Amends [ADR-272](adr-272-an-arc-band-sits-above-over-or-below-coverage.md),
which added `above` and kept `overlay` as the junctions band's default, and
reverses its Rejected row on making `above` the default.
[ADR-222](adr-222-sashimi-arcs-are-link-marks.md)'s stroke scale is replaced.

## Context

- **ADR-272 kept the arcs over coverage by default**, for two reasons: the
  overlay takes no height from the pileup, and an overlaid arc grows with a
  tall coverage band for free, while a strip arc stays at the strip's height.
  Beside a 160 px coverage band the nested counts crowded a 40 px strip.
- **Over coverage the arcs hid what they explain.** At GAPDH in the K562
  Iso-Seq reads the arcs covered the coverage bars, and at STK11 the thin arcs
  were lost in the noisy long-read coverage.
- **The heavy arcs drowned the light ones.** The stroke was `ln(count + 1)`
  px, capped at 16: GAPDH's 16,944-read arc drew about 10 px wide and a
  57-read arc 4 px, so a light junction passing under a heavy one vanished.
- **A flat opacity faded the thin arcs.** The spike first painted every arc at
  70%; at STK11 the 7- and 9-read inversion arcs nearly vanished.

## Decision

- **`junctions.placement` defaults to `above`**, a strip of the band's own
  over coverage (ADR-272), **and `junctions.height` to 60 px**, so the
  tallest apex stands about 51 px over the strip's floor (the strip less the
  label clearance, times the span scale's 0.95) and the arcs rise more steeply
  than in the old 40 px strip.
- **A junction's stroke is `min(6, max(1, 1.25 * log10(count + 1)))` px**
  (`junctionStrokeWidth`, `JUNCTION_MAX_STROKE_PX` 6). GAPDH's 16,944-read arc
  draws about 5.3 px wide and a 57-read arc 2.2 px; up to 5 reads draw 1 px.
- **A wider arc is more see-through** (`junctionOpacity`): its alpha falls
  linearly with the stroke's width, from 1 at 1 px to 0.55
  (`JUNCTION_WIDEST_OPACITY`) at 6 px, so a 1 px arc is not faded at all. The
  band feed packs it into the arc's ABGR color, which the link mark's shader,
  its Canvas2D path and the SVG export already honor.
- **`junctionColor` stays opaque.** The legend swatch, the underline of a
  count set aside (`JunctionLabels`) and the tables' `color` keep the hue, and
  the count layout's twin test, which compares colors, still finds two arcs of
  one hue alike whatever their counts.
- **The tables report the alpha** as `junctions.opacity`, beside `color` and
  `strokeWidth`, as the `arcs` table reports its `opacity`. The geometry
  parity test pins it against the alpha the display's feed paints.
- **Neither the scale nor the opacity is a setting**, as the stroke never was
  (declined 2026-11-08, at `junctionStrokeWidth`): each default has one right
  answer here.
- `overlay`, `below` and `auto` mean what they did, and with coverage hidden
  `above` keeps its strip, arcs rising, as before. The track menu's placement
  radio ticks whichever placement the config resolves, so an unset track now
  ticks **Above coverage**.

## Consequences

- **The reads start 60 px lower** on every alignments track whose window holds
  a junction: a splice, a deletion of 50 bp or more carried as a gap, or a
  split read's join. A track with none reserves no strip. The strip is
  reserved from the loaded data, which runs half a screen past each edge, so a
  junction just off screen reserves it empty and the pileup shifts 60 px as
  one pans in or out, as `below` and `auto` already did.
- **On a short track coverage is fitted first** (`boundLaneBandHeights` binds
  in `LANE_BAND_ORDER` wherever the strip stacks), so the strip takes what is
  left: 35 px of a 100 px track and 15 px of an 80 px one, with coverage at
  its 45. Fitted in stacking order the strip took its 60 first and left
  coverage 20 px at 100 and none at 80.
- **The arcs no longer grow with a tall coverage band.** A track that made
  its coverage tall to give overlaid arcs room gets a 60 px strip instead,
  unless its config writes `overlay`.
- **Weak and strong junctions are closer in stroke weight**: a 57-read arc
  draws 2.2 px against a 16,944-read arc's 5.3 px, where it was 4 px against
  10. The count labels carry the exact numbers.
- **A heavy see-through arc over several near-identical junctions reads as a
  soft tube**: the overlapping strokes add alpha where they cross, so the
  bundle is denser in the middle than at its edges.
- **The band is mostly empty at a locus with little to show**, a single short
  deletion or one small split junction, which still costs the reads 60 px.
- A split junction's breakend feet (ADR-286) take the arc's color, so a heavy
  arc's feet are see-through too.
- The dark theme reads the see-through arcs better than the light one. Over its `#121212` ground
  the forward-strand pink (`#EC8B8B`) at 0.55 composites to `#8a5555`, 3.1:1
  against the ground, and the reverse-strand blue (`#8F8FD8`) to `#57577f`,
  2.7:1; over white the same arcs are 1.6:1 and 1.7:1, where opaque they were
  2.4:1 and 3.0:1. Only an arc of about 63,000 reads reaches the floor, at
  6 px wide; GAPDH's arc paints at 0.61. No theme-specific alpha was added.
- Hover and hit testing are unchanged: a junction answers within 2 px of its
  stroke (`JUNCTION_HIT_SLOP_PX`), so a 1 px arc is still hoverable, and the
  hover and selection outlines stroke over the arc in their own color.
- The count labels need no change: their span threshold
  (`junctionLabelSpanPx`) reads the count, not the stroke, the apex clearance
  (5.75 px) clears a 6 px stroke's 3 px half-width, which a 16 px stroke did
  not, and the halo is the surface color, so a count reads over a see-through
  arc as over an opaque one.
- Every figure with a junction in an alignments track that writes no
  placement moves, and so do the `products/jbrowse-web` image snapshots that
  draw one.
- ggjbrowse can read `junctions.opacity` to paint the arcs as the display
  does.

## Rejected

| Option | Why |
| ------ | --- |
| A flat 70% opacity on every arc | It faded the 1 px arcs: at STK11 the 7- and 9-read inversion arcs nearly vanished |
| Thinner strokes without opacity | A heavy arc still hides what passes under it |
| A different curve shape for a steeper rise | The arc is a half-ellipse in the shared link mark's shader; the taller band reaches the same end without a shader change |
| Keeping the `overlay` default (ADR-272) | For: no extra height, and arcs grow with a tall coverage band. Against: at GAPDH in K562 Iso-Seq the arcs hid the coverage bars, and at STK11 thin arcs were lost in noisy long-read coverage |
| Applying the opacity in `junctionColor` | The legend, a count's underline and the tables' `color` would turn see-through, and two arcs of one hue but different counts would stop counting as twins in the label layout |
| Dropping one junction class under its twin to part two arcs on one line (`f805bb5e71`) | It shows the hidden arc only when both ends are on screen, and puts the wider arc below the narrower at a small inversion |
| Leaving the split joins this band draws out of the per-read arcs (`67ef94bb53`) | Drawing each once lost one-read joins at three loci |
| Recentring a group of counts on its arcs | 318 lines at cubic cost, and no picture needed it |
| A twin tolerance that grows with the arc's span | It hid an alternative acceptor's count of 40 under an 812 with feet 21 px apart |
| Hiding the count of the PTEN gap deletion (6) beside the split-read one | ADR-288 counts those as two junctions, each with its own count |
