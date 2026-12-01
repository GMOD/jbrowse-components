---
name: a-dependency-bump-is-an-abi-event
description: Moving the `@jbrowse/mobx-state-tree` or `@mui/material` range breaks an out-of-tree plugin with hundreds of errors naming no cause, since a module augmentation cannot reach a second copy of its module, and no checker sees it.
---

# A dependency bump is an ABI event, and no checker sees it

Apollo typechecked against main ~5,200 commits past its pin gave 24 errors, each
naming its cause. With deps not aligned it gave ~500 that name none:
`@jbrowse/mobx-state-tree` reports `[$type]` missing, `@mui/material` reports
`startCodon` missing from `Palette`. A module augmentation cannot reach a second
copy of its module, which no in-tree check can see, since one install holds one
copy.

The packages that can do this are the ones whose types are in our public surface
or that we augment: by guess `@jbrowse/mobx-state-tree`, `@mui/material`,
`react`, `mobx`, `mobx-react`.

**First move: measure the set.** Grep the emitted `.d.ts` for external
specifiers. Five makes peers tractable and a detector a five-line snapshot;
fifty makes the detector the only affordable answer. Then, not exclusively:

- **Declare**: move them to `peerDependencies`, an install-time warning, at the
  cost of carrying peer ranges.
- **Detect**: snapshot the external packages the `@public` surface names, so
  adding one is a diff and bumping one needs a ledger entry.
- **Reproduce**: pin an older `@mui/material` in `component_tests/plugin-vite`
  and assert the error.

Not a case for pinning; the MUI v10 bump is wanted. The point is that a bump
announces itself in the release notes.
