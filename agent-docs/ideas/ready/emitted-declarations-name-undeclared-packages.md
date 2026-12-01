---
name: emitted-declarations-name-undeclared-packages
description: About 20 packages publish `.d.ts` files that `import("…")` a package their manifest does not declare, mostly `@jbrowse/quick-lru` and `@gmod/newick`, because `declaredDependencies.test.ts` reads only `src/`. A consumer whose package manager does not hoist gets those types as errors, or as `any` under `skipLibCheck`.
---

# Emitted declarations name undeclared packages

tsc writes `import("pkg")` into a `.d.ts` wherever it inlines another package's
type, and `declaredDependencies.test.ts` reads only `src/`. After
`pnpm build:esm` on 2026-10-22 about 20 packages named something undeclared,
mostly `@jbrowse/quick-lru` and `@gmod/newick`; also `tree-sidebar` (gwas, 41),
`@mui/x-data-grid` and `render-core` (sv-inspector), `range-cache-filehandle`
(authentication), and `display-test-utils` (linear-genome-view, 5), a test harness
leaking into published types. Without hoisting those are errors, or `any` under
`skipLibCheck`.

- Add the pass to `scripts/check-declaration-leaks.ts`, which walks every `esm/`,
  stripping comments first.
- Declare each package, or give the surface an explicit type. Chase
  `display-test-utils` rather than declare it.
