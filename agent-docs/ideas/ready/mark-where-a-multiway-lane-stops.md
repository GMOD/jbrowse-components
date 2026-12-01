---
name: mark-where-a-multiway-lane-stops
description: An end tick on a multi-way lane that stops partway, saying "graph stops; N kb unaligned" or "contig ends", where today the two look alike. The walk files' departure records and the lane's contig extent already hold both halves.
---

# Mark where a multi-way lane stops

A lane that stops partway looks the same whether the graph lost the haplotype or
its contig ended. Draw an end tick, "graph stops; N kb unaligned" or "contig
ends". The walk files (format 7) carry a departure record per place a path leaves
the reference, and graph-walks' `WalkDeparture.missingBp` is its sequence the
graph lacks; the graph plugin's `GfaWalksSyntenyAdapter` reads only departures
spanning the window (`departureSpans` in `walkLanes.ts`). The adapter hands back
those inside it, and the display draws a tick. The contig half has its position
(`Lane.contig`). A graph-plugin change plus a new mark here.
