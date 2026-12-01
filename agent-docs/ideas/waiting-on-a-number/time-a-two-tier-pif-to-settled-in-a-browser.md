---
name: time-a-two-tier-pif-to-settled-in-a-browser
description: The bytes of a two-tier PIF are measured; time to settled, the zoomed-in view and the tier crossing are not. Read before a release note claims a tiering speedup.
---

# Time a two-tier PIF to settled, in a browser

Bytes are taken
([pif-tier-wire-bytes](../../measurements/pif-tier-wire-bytes.json), whose repro
names `hs1ToMm39.over.chain.pif.gz`, a chain through `chain2paf` and `make-pif`).
Owed, when a release note wants a stopwatch:

- **Time to settled** on the `data-app-phase="ready"` gate. Loopback wall-clock is
  parse time and moved 27% between runs of one arm.
- **The zoomed-in view**, where the coarse tier's advantage should vanish.
- **The crossing cost**: zooming across `coarseBpPerPxThreshold` refetches a
  two-tier file ([SYNTENY_LOD](../../reference/SYNTENY_LOD.md)).

Land it as a `measurements/` record with a repro.
