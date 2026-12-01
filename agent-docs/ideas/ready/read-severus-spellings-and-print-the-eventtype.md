---
name: read-severus-spellings-and-print-the-eventtype
description: The SV inspector and the breakend walk read only `EVENT` and `MATEID`, so a Severus callset (`CLUSTERID`, `MATE_ID`) needs a sed recipe first, and the event dropdown shows `cluster_3` without the `EVENTTYPE` that says it is a chromoplexy.
---

# Read Severus's spellings and print the `EVENTTYPE`

- **Severus writes `CLUSTERID` for `EVENT` and `MATE_ID` for `MATEID`**, so
  `sv_inspector_view.md` carries a sed recipe. The event column
  (`SV_EVENT_COLUMN`, `SpreadsheetModel.tsx`) resolves to `INFO.EVENT`, then
  `INFO.CLUSTERID`; `walkBreakendChain.ts` reads `MATEID`, then `MATE_ID`; the
  recipe becomes one sentence. It flips `SpreadsheetModel.test.ts`'s "a
  caller-specific grouping key is not read as EVENT" on purpose.
- **`EVENTTYPE`**: `svClassOf` reads it to class a breakend, but the dropdown
  shows `cluster_3` alone. Print the class after the id in the event dropdown, the
  split view's "open every locus of" and the feature detail.

Fields that change how a callset draws are
[read-the-callers-own-fields](../waiting-on-a-call/read-the-callers-own-fields.md).
