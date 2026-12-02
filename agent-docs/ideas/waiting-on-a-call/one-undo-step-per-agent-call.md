---
name: one-undo-step-per-agent-call
description: Making each run_javascript call one Ctrl-Z step, with an "Agent changed X · Undo" toast, looks like a cheap safety net for a confused-deputy agent, but the TimeTraveller's grouping, its one tracking flag and its history wipe on session replace argue against it.
---

# One undo step per agent call

`TimeTraveller` (`packages/core/src/util/TimeTraveller.ts`) groups snapshots by
300 ms of quiet, not by action, so a call that awaits a launch splits into
several steps. `stopTrackingUndo` / `resumeTrackingUndo` plus `addUndoState`
could hold one call together, but:

- the flag is one boolean, so the user's own edits during the call fold into
  the agent's step, and `canUndo` reads false meanwhile;
- a job parked on `globalThis` keeps writing after the call resumes tracking;
- `initialize()` wipes history when the session is replaced, so an "Undo" toast
  after `loadSessionSpec` or `open` would promise what it cannot do;
- history holds 20 steps, and the embedded products keep none;
- the toast itself would come back as the agent's next `notifications`.

**The call**: take it up only if users report an agent change they could not
reverse.
