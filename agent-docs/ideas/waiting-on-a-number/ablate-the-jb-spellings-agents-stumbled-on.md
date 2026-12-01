---
name: ablate-the-jb-spellings-agents-stumbled-on
description: jb accepts two forgiving spellings, `addTrack`'s `location` as a catalog trackId and `getFeatures`' positional form, each overloading a slot for a guessing agent; an eval should show whether refusing them costs sonnet or opus anything.
---

# Ablate the `jb` spellings agents stumbled on

Two helpers answer a guessing agent's spelling: `jb.addTrack`'s `location` as a
catalog trackId (`catalogName`, `jbApi.ts`, 3cb905c96b; `view.launchTrack` already
does it), and `jb.getFeatures('trackId', loc, opts)`'s positional form. The
September baseline (81 sonnet sessions, 369 calls, 42 errored) predates both: 9 of
14 `addTrack` calls errored, and the plain refusal cost one call each.

**The test**: hide each behind its refusal and run dev and held-out sets on sonnet
and opus, `--runs 5` ([AGENT_EVALS](../../reference/AGENT_EVALS.md)), on
`unknown-name`, `action-not-slot` and `count-*`. Keep a spelling only if removing
it lowers pass rate or adds turns a clearer refusal would not recover.
