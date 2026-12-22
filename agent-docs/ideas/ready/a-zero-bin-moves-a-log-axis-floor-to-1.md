---
name: a-zero-bin-moves-a-log-axis-floor-to-1
description: "One zero-score bin on a log axis raises the floor to 1 and draws every smaller value flat; autoscale should read only positive values, with before and after captures looked at before it lands."
---

# A zero bin moves a log axis floor to 1

On a log-scale wiggle track, scores 0.02, 0.1, 0.5, 0.9 and 8 give a domain of
0.0156 to 8, and adding one 0 gives 1 to 8, so four of the five values draw
flat. CPM or RPGC bigWigs that write zero bins are the usual case. Reproduced
with a test on `LinearWiggleDisplay.domain`; that log-scale clustering collapses
the same scores is from reading.

`computeSpanStats` and `autoscaleDomainFromSpans`
(`packages/wiggle-core/src/autoscale.ts`) take zeros into the minimum, and the
log branch in `scale.ts` then floors a minimum of 0 at 1. Commit 10c95fa9d0
fixed this for color and size through `scaleExtent`, not for the y axis.

Have autoscale read only positive values when the scale is log, in the wiggle
and mark displays, and apply the mark display's `baselineReached` filter to
wiggle's rules. The scale type becomes an optional argument on public
wiggle-core functions. Leave alignments coverage alone, since its floor of 1
read is deliberate.

This changes the default picture of affected log tracks: capture before and
after and look at them before it lands.
