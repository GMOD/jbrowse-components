---
name: delete-the-jbrowse-img-esm-workaround-at-mui-v10
description: MUI v9 deep-imports react-transition-group without an exports map, so raw-Node ESM consumers of @jbrowse/img need a resolve rewrite, in the CLI's hook and again in the packed-tarball test. MUI v10 removes react-transition-group, and the rewrite and the test's copy go with it.
---

# Delete the jbrowse-img ESM workaround at MUI v10

MUI v9's ESM deep-imports `react-transition-group/TransitionGroupContext`, which
raw Node rejects, so `@jbrowse/img` rewrites it: `transitionGroup` in
`products/jbrowse-img/src/resolve.ts`, read by `integrationResolve.mjs`, with a copy
in `component_tests/jbrowse-img/resolve.mjs`. MUI removes the dependency in v10
([mui/material-ui#48644](https://github.com/mui/material-ui/issues/48644));
`10.0.0-alpha.0` still has it, so check the first that drops it. Then
`transitionGroup`, its test and the component test's `resolve.mjs` and
`register.mjs` go; `resolve.ts`'s other rewrites stay.

Needs no v10: a shipped `@jbrowse/img/register` subpath the component test uses.
Don't bundle `@jbrowse/img`; it freezes semver flow-through.
