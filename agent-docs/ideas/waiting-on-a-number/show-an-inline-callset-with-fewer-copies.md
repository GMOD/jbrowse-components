---
name: show-an-inline-callset-with-fewer-copies
description: Showing the SV inspector's chords deep-copies every row five times on the main thread, then twice for the first fetch; 50,000 rows took 6.5 s of CPU in jest. Read before optimizing how a large inline track opens.
---

# Show an inline callset with fewer copies

The inspector's chord track holds the sheet's rows in its config
(`FromConfigAdapter`'s `features`), and opening a track copies its config:

- `resolveTrackDisplayChoice` once, before `Core-preProcessTrackConfig`
- `preprocessTrackConfigSnapshot` twice for the config it creates to validate,
  and twice for the track, one of each pair MST's development-only type check
- the chord fetch's `prepare` once per run of its autorun

One display of 20,000 and of 50,000 breakends of about 100 bytes of INFO took 2.1
and 6.5 s of CPU, in jest on a loaded laptop with node's own serializer standing
in for `structuredClone`.

Owed: the same in a production build in a browser, at the 25,000 records of a
germline SV callset. If it is a visible stall, the lever is the two functions in
core: copy the config but share `adapter.features`, which nothing in the
preprocessing writes to, and check that no `Core-preProcessTrackConfig` handler
does. If not, delete this doc.
