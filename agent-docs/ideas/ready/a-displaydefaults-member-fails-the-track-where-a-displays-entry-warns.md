---
name: a-displaydefaults-member-fails-the-track-where-a-displays-entry-warns
description: An undeclared member inside a `displayDefaults` value fails the track's load, while the same object in a `displays` entry warns and draws (ADR-221). The router warns and drops a member every display refuses only as undeclared, amending ADR-134.
---

# A displayDefaults member fails the track where a displays entry warns

**Ruling**: warn and drop the member when every candidate display's refusal is
for an undeclared member and nothing else, matching ADR-221's other load doors;
`slotValueRefusal` says which kind a refusal is, and ADR-134 is amended.

`displayDefaults: { color: { field: 'type', scheem: 'tableau' } }` fails the
track's load: `collectDisplayOverrides` (`expandTrackConfigShorthand.ts`) asks
each color schema, the closed schema refuses the misspelt member, and a value
every candidate refuses throws. The same object on a `displays` entry warns and
draws. The case left is a misspelt member inside a channel; a namespace's
already warns (ADR-257's amendment).

The throw has to stay for a value of the wrong shape: which schema refuses the
object is what routes `color: { field }` to displays that map a field, so
warning on everything would send values to displays that cannot draw them.
