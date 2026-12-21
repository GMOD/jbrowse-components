---
name: an-aggregate-arc-to-a-far-partner-lies-flat
description: An aggregate arc keeps its true geometry, so a junction whose partner is megabases off screen rises a pixel or two across a breakpoint-sized window and reads as a line on the strip's floor, however many reads support it. Holding its drawn radius to the view would lift it.
---

# An aggregate arc to a far partner lies flat

The height is a log of the span (`junctionArcHeightFraction`) and the width is the
span itself, so near its foot a long arc is nearly level. In the 1000 Genomes child
HG02030 at chr1:40,494,000-40,507,000, junctions of 24 and 19 reads to
chr1:23,511,000 draw as a green and a navy line along the strip's bottom edge, while
a 28-read deletion of 3.8 kb beside them draws a full dome. HG008-T HiFi at
chr3:139,998,694, whose partner is 54 Mb away, draws the same way. The clip
indicators under the feet are what a reader notices. The strip's resize handle also
covers its floor, so in the app such an arc takes no hover and no click.

**The shape to spike**: a junction with one foot in the view and the other far past
it draws with its radius held to a fixed number of view widths, so it climbs from
its foot and leaves by the edge its partner is past. The foot, count, hover and
color stay. The clamp belongs in the marks' own placement, for the painters, hit
test and export to share, since `buildJunctionsBandFeeds` is zoom-independent.

**The call** is the look: such an arc no longer shows how far its partner is, which
the hover says, and its shape is constant in px where the others scale with zoom.
Shoot both loci above before and after. A mark for a partner on another chromosome
stays declined (ADR-297).
