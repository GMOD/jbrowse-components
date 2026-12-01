---
name: desktop-autosave-cadence
description: Desktop's 1s autosave is an `autorun` throttle, so it reserializes the whole session throughout a pan, though explicit flushes have shrunk the data-loss window it guards; loosening it is a call about unsaved work.
---

# Desktop's autosave cadence

`autorun`'s `delay` is a throttle, so the 1 s autosave serializes the whole
session throughout a pan. `closeGuard`, return-to-start-screen and session swap
flush, so it is now the backstop for a crash or kill. Proposal: an interval that
scales with serialized size, which is also the session where seconds lost matter
most. The call is the acceptable loss window, not the curve.
