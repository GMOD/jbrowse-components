---
name: mobx-state-patterns
description: Two genomics-free MobX patterns built here, splitting an autorun into a pure plan and an installer, and answering a lifecycle with one discriminated getter instead of N booleans; neither has a name outside this repo.
---

# MobX patterns

- **Split an autorun into a pure plan and an installer.** A wrong decision is
  visible in any test; a wrong dependency set leaves a correct body that never
  runs again, with no error. `planRegionFetch` returns the decision as a value
  and `installPerRegionFetchAutoruns` owns what is tracked. A thunk parameter is
  the plan's statement about tracking: `() => track.minimized` is read only on
  the path that needs it, where the bare value would wake every minimized track
  on every pan.
- **Answer a lifecycle with one discriminated getter.** `computeViewStatus` and
  `computeDisplayPhase` return one state with its payload on the branch.
  Separate booleans make each host re-derive the precedence, and the state
  nobody named is the one the demos cannot reach: `ready` as
  `!showLoading && !error` is true of a view nothing has navigated, which is
  why `noRegions` exists.
