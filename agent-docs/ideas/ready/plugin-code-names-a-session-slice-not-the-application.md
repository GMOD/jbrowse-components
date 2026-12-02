---
name: plugin-code-names-a-session-slice-not-the-application
description: The session interface split lets a display name the one service it needs, but displays and menus name `AbstractSessionModel` again, and every `SessionWithX` extends it. Ruled build, a lint rule with an allow-list plus the app-core fix, so the type closures stay small.
---

# Plugin code names a session slice, not the application

`getSession(self)` hands a caller the whole application. The slices in
`util/types/services.ts` (`RpcHost`, `PaletteHost`, `NotificationSink`,
`DialogHost`) and `renderingServices.ts` (`AssemblyHost`) let a display name what
it needs, and `scripts/moduleClosure.test.ts` holds the type closures.

- **Cheap and dear slices live in separate files.** `AssemblyManager` and
  `TrackCatalog` drag ~370 files into any caller's type graph; the other four
  cost nothing.
- **Displays and menus name `AbstractSessionModel` again**: the Hi-C comparison
  menu (`compareTrackMenuItems.ts`), the multi-way display's `afterAttach.ts`
  and `laneHolders.ts`, `trackTableModel.ts`, `TrackLabelRefNameWarning.tsx`,
  and, through `Pick<AbstractSessionModel, …>`,
  `plugins/linear-genome-view/src/searchUtils.ts` and the LGV's
  `afterAttach.ts`. Each wants a member or two.
- **The `SessionWithX` family still `extends AbstractSessionModel`**, so naming
  one names the application. `packages/app-core` uses
  `SessionWithDrawerWidgets` for the whole session, which is where the fix
  belongs.

**Ruling: build both, the app-core fix first.**

- Cut the `SessionWithX` base, and give `packages/app-core` its own name for
  the whole session where it used `SessionWithDrawerWidgets` as one.
- Each listed display and menu takes a slice from `services.ts`, or one
  added there; a `Pick<AbstractSessionModel, …>` still names the interface
  the rule refuses.
- A lint rule refuses the name under `plugins/*/src` outside an allow-list,
  with a message naming the slices. A view model and the administration UI
  are on the list, since they hold the session whole. Test files are outside
  the rule. Nothing a user sees
  changes, and the rule keeps the closures from growing back.

The headless-engine half of the split is
[lightweight-toolkit](../waiting-on-a-call/lightweight-toolkit.md).
