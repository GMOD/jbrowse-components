---
status: Accepted
summary: "Display-type defaults are backed out whole — the read-time cascade, the session store, the serialization bakes and the pin; config is per track again"
---

# ADR-111: display-type defaults are backed out

## Status

Accepted (2026-09).

## What the feature was

A `promotable` config slot was a `maybe*` slot whose unset value was an inherit
sentinel. Reading one ran a three-tier cascade: the track's own value, else a
session-wide default for that display type (localStorage, never serialized),
else the slot's `promotedBase`. The user set one from a pin on a track-menu row,
which also applied the value to every open track of the type.

## Why it went

**The one control had two jobs and could only draw one of them.** A pin is a
state indicator, and the same click was a bulk edit across every open track.
Four reversals in ten weeks tried to make that learnable (apply then offer the
default, per-value pins over shared slots, toggle pins on checkbox rows, a
Preferences inventory); each fixed the report it was written for and left the
control ambiguous. The cascade, its flattening at three serialization boundaries
and the stored preference existed for that control.

## What replaces it

Nothing. `getConf` is the only reader, `setConf` the only writer, and
`undefined` resets a slot to its schema default. The bulk edit, if it returns,
returns as a multi-select in the track selector with "apply to selected tracks",
writing each track's own config.

The `maybe*` slot types stay, for slots whose `undefined` is a state of its own
(decide from the data, follow a preset, leave an optional piece out).

## Declined inside it, and still binding

- **A cascade folded into `getConf`.** Built and reverted: it needs a `getType`
  on every read, measured at about 60% over a bare `readConfObject`, to serve 4%
  of the readers, and declaring one slot promotable changed the meaning of every
  existing read of it with no diff at any call site.
- **An in-band `'inherit'` enum member.** It leaked into every enumeration,
  menu, dropdown and raw read of the slot.
- **`defaultValue` doubling as the follow signal.** A track could not hold the
  default value under a promoted non-default one.
- **A default that is not the schema's own.** At-default and unset are the same
  bytes once stripped, so it cannot survive a round trip.
- **Writing promoted values into open tracks.** The value is then
  indistinguishable from a deliberate edit, so clearing the default can only do
  nothing or clobber edits.
