---
name: keeping-a-few-rows-of-many-has-no-route
description: A reader cannot narrow a 39-row callset to three rows from the app: "Show only this row" keeps one and drops the rest from the drawer's table (ADR-298). Read before a tutorial step or figure that keeps a handful of rows.
---

# Keeping a few rows of many has no route

A figure spec's `rows.kept` of several names therefore has no click path.
`rows.kept` holds any list, but only two clicks write it: a subtree or key
click, and **Show only this row**, which writes one name. ADR-298 then drops
every row `kept` excludes from the drawer's table, so a second row cannot be
checked back in. The checkbox writes `rows.hidden`, which reaches three of 39
only by unchecking 36.

Met on 2026-12-06 driving the C. elegans sup-35 steps: a figure kept CB4856,
DL238 and QX1211 through the session spec, and a click-through probe found no
way to reach it. The figure went back to all 39 rows. The fly tutorial's
`flyThreadsSpec` figures keep rows the same way and are not reproducible
either.

The call is which of ADR-298's rules gives:

- **List what `kept` excludes, unchecked**, with a check adding the row to
  `kept`. Amends "Rows `filter` or `kept` exclude leave the table".
- **A "Show only checked" on the header ▾**, turning a checkbox selection into
  `kept`. Brings back a selection model ADR-298 removed.
