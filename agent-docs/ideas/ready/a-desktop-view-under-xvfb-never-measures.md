---
name: a-desktop-view-under-xvfb-never-measures
description: "Under xvfb a LinearGenomeView that `jb.loadSessionSpec` creates in JBrowse Desktop intermittently never gets a width and stays `initializing`, so `test:mcp:headless` and the headless agent evals fail. The next move is a bisect on the laptop."
---

# A Desktop view under xvfb never measures

Under xvfb a LinearGenomeView `jb.loadSessionSpec` creates in Desktop
intermittently never gets a width and stays `initializing`, so
`test:mcp:headless` and headless agent evals fail. Hidden-window sessions went
from 5 of 129 (231c700ddf) to 77 of 180 (dbbe63850d). The fix is in why the window
stops measuring, not in assuming a width (`initialized` in the LGV's `model.ts`).
Next: bisect 231c700ddf..dbbe63850d on the laptop (ada has no Xvfb, Electron or
Desktop build), and check a real window.
