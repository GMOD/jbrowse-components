---
name: hosted-hub-configs-load-a-maf-plugin-core-already-has
description: The genomes.jbrowse.org hub configs list the external MafViewer plugin, which v5's web build carries in core; once hosted launches run v5 the entry becomes a bundle fetch on every launch's critical path that can error-page the session, so drop it when v5 ships.
---

# Hosted hub configs load a MAF plugin core already has

The genomes.jbrowse.org hub configs (jb2hubs) name MafViewer in `plugins[]`, which
v4.3.0 needs and v5 has in core (`MafPlugin`). Once hosted launches run v5 the entry
is a fetch on every launch's critical path that can error-page a session; the names
differ, so nothing dedupes them, and first-wins means core's copy draws anyway.
Drop it when v5 reaches the hosted builds.
