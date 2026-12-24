---
name: a-ucsc-hub-loads-around-a-malformed-stanza
description: One bad stanza in a UCSC trackDb, or a blank first line in hub.txt, fails the whole genome or hub, as in 6 of the 96 public hubs readable on 2026-12-23; the lenient parse belongs in @gmod/ucsc-hub as an option.
---

# A UCSC hub loads around a malformed stanza

`TrackDbFile` and `HubFile` in `@gmod/ucsc-hub` throw on the first problem: a
track with no `bigDataUrl`, a repeated stanza name, or a stanza starting with
another key. The good tracks beside it are lost.

Of UCSC's 120 public hubs, 96 were readable and 6 of those failed to parse, one
trackDb read per hub:

- argiope, pisaster, sunflower_sea_star and Spotted_Lanternfly: "Saw both track
  and group", from leftover `group` stanzas in the trackDb.
- The Weng lab ENCODE hubs `rna22` and `dna20`. `rna22` has a blank first line in
  `hub.txt`, so the whole connection fails.

**Fix**: trim leading blank lines in `HubFile`, and give `TrackDbFile` an option
that skips bad stanzas and lists them, for the connection to name in its load
summary. An option, since a hub's author wants the strict error. It needs a
release of the library.
