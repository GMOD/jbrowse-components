---
name: toolchain
description: How do the TypeScript 6/7 split, the oxlint/eslint split, incremental builds, the React Compiler, the pre-push fixers and pnpm autogen work, and what breaks silently? Read before changing a TypeScript version, a lint rule, a hook that reads MobX, or a docstring autogen reads.
audience: internal
kind: operations
---

# Toolchain

The dev loop runs three TypeScript versions and two linters on purpose. Don't
"fix" either by unifying them.

## Why three TypeScript versions

- **The eslint backstop needs 6.x.** `pnpm lint` is oxlint, type-aware through
  tsgolint, which uses its own TS7-based checker and ignores the ambient
  `typescript`. `pnpm lint:eslint` parses with `@typescript-eslint/parser`, whose
  `typescript` peer range is `<6.1.0`, so bumping the ambient one breaks it.
- **Typecheck and `build:esm` want 7.x for speed.** `pnpm typecheck` runs tsrs,
  the Rust port of tsc at TypeScript 7.1, by path (`scripts/typecheck.ts`);
  `build:esm` emits with the aliased `typescript7` (7.1) devDependency. Use `pnpm
  typecheck`, never a bare `tsc`. `products/jbrowse-cli` still builds with ambient 6.x.
- **typescript-eslint parses with 6.x even beside 7.1.** TypeScript 7's
  `typescript` entry exports only its version. typescript-eslint's experimental
  tsgo backend (`projectService.EXPERIMENTAL_backend`, TypeScript 7.1 aliased as
  `@typescript/native`) serves type information only, and `lint:eslint` runs
  untyped, so it would change nothing here.

The versions write **incompatible** `.tsbuildinfo` and each discards the
other's, so don't share a `.tsbuildinfo` CI cache between them.

## Incremental builds trust `.tsbuildinfo`

Incremental tsc's up-to-date check reads `.tsbuildinfo`, never the output tree
or `package.json`, and an error it replays names the stale type, not the cache.

- **An `exports`-map edit or a new dependency**, anything module resolution
  reads rather than compiles, leaves the build replaying the old resolution.
  Delete the tsbuildinfos before believing the result
  (`find packages plugins products example-plugins -maxdepth 2 -name
  "tsconfig.build.esm.tsbuildinfo" -delete`), and confirm the dependency did
  the work by hiding its `node_modules` symlink and watching the error return.
- **A typecheck that overlapped an edit** can keep printing the old type on
  reruns, and a changed exported signature can pass `pnpm verify` with its
  callers unchecked. Launch `pnpm typecheck` after the edits it reads; when it
  contradicts the file on disk, or after changing an exported signature, `rm
  tsconfig.tsbuildinfo` and rerun it before landing.

## What `pnpm typecheck` does not check

- **A removed workspace dependency.** Typecheck is one program over the root
  and jest resolves through root `node_modules`, so both stay green; only `pnpm
  build:esm` compiles each package against its own deps, and only with the
  dependent's `tsconfig.build.esm.tsbuildinfo` deleted.
- **`website/`.** `pnpm verify` runs its typecheck when the change reaches it.
  `.oxlintrc.json` ignores `website/scripts/api-docs`.

## TS7056 names the factory, not the cause

`build:esm` failing with TS7056 ("the inferred type of this node exceeds the
maximum length the compiler will serialize") names the exported model factory
where declaration emit gave up. The usual cause is an `export type X =
Instance<…>` alias a factory member mentions: an alias has no referenceable
name, so the emitter inlines the whole model. Make it `interface X extends
Instance<…> {}` (ADR-055).

- **`pnpm typecheck` cannot see it**: `--noEmit` serializes no declaration, so
  the error exists only in `build:esm` and only for an exported factory.
- **A typed `session.addView(self.type, …)` inside a view's own factory** makes
  the model circular: typecheck explodes across packages, and one TS7023 on the
  new action is the real error. Put the helper outside the factory
  (`openSpanInNewView` in `LinearGenomeView/menuItems.ts`).

## Composing another package's model

A factory with no annotated return type writes its inferred type into its own
`.d.ts`. When it composes a model or mixin from another package, declaration
emit has to name every type the base model's members mention, through that
package's entry. A missing name fails one of two ways:

- **The base package has a workspace `exports` map**: `build:esm` fails with
  TS2883 in the composing package. Export the type from a subpath the map lists.
- **It has none** (`main` only outside `publishConfig`, as in
  plugin-linear-genome-view): the build passes and the `.d.ts` names
  `@jbrowse/<pkg>/src/…`, which tarballs don't ship. `pnpm
  check-declaration-leaks` catches it after `build:esm`. Re-export the type from
  the entry `index.ts`.

`pnpm typecheck` sees neither. Post-merge runs both checks, and pre-push runs
`build:esm`. Such an export has no importer outside its package, so a tidy-up
that keeps only imported names breaks the build.

## Project references

**Module augmentations must be reachable from the package entry.** A `declare
module` block (`ExtensionPointRegistry`, `RpcRegistry`) applies only in programs that
load the declaring file, and across packages a consumer sees only the `.d.ts` files
reachable from the dependency's entry. Put cross-package augmentations in a file the
entry re-exports a named binding from. `import type {} from './X.ts'` does **not**
work: TS elides binding-less imports from declaration emit. Symptoms: `TS2488 Type
'unknown' must have a '[Symbol.iterator]()' method` at an `addToExtensionPoint`
callback, or `contributeToExtensionPoint` rejecting the name outright.

## Linting: who owns what

- **Type-aware oxlint runs tsgolint by name.** Given no `OXLINT_TSGOLINT_PATH`,
  oxlint prefers `tsrs-lint` to `tsgolint`, and the `tsrs` package that `pnpm
  typecheck` uses installs it. The pin keeps lint on the released tool while tsrs
  is a beta; switching is deleting the variable from `pnpm lint`, the pre-commit
  hook, `verify.ts` and `check-unsafe-any.ts`.
- **`eslint-disable-next-line` means the next line.** A directive followed by more
  comment lines applies to the comment and fails silently. Put the prose first and the
  directive last.
- **A rebase or `merge --ff-only` runs no pre-commit hook**, so lint green on
  every original commit can be red on the result (an unused import left by a
  conflict). Run `pnpm verify` after the last rebase, and `pnpm verify --all`
  after changing a widely read type: type-aware oxlint then flags redundant
  casts in files you never opened.

## The pre-push hook's fixes are not tested

`.githooks/pre-push` commits what its linters, formatter and `autogen
--fix-stale` rewrote, and only `build:esm` and whole-tree oxlint run after them,
so a fix that breaks website types (`.dataset` on a `querySelector` `Element`) or
a jsdom test (`CSS.escape`) lands unread. After a push whose hook reported fixes,
re-run the touched suites and `pnpm --filter @jbrowse/website-astro
typecheck`, then repair so the rule has nothing left to fix
(`querySelector<HTMLElement>`), since a revert is re-fixed on the next push.

## Formatting

**oxfmt strips the `<T,>` comma from a generic arrow in a `.ts` file**, and
babel parses `.ts` with JSX on, so the suite then fails to parse. Write generic
helpers as `function f<T>(x: T)` declarations, and run tests after `pnpm
format`, not before.

## `pnpm autogen`

**It needs a clean tree**: `pnpm gendocs` resolves sources through the workspace
links, so a dirty shared tree leaks into the output and fails the CI check. Commit
the output by itself.

**What stales it**, which typecheck, jest, lint and `build:esm` all pass over:

- An `#api` docstring (`packages/core/README.md`, `website/docs/api/core.md`),
  a config slot (the config manifest and the config pages together), doc
  frontmatter or a `todo/` entry.
- A change to what a documented `#getter`, `#method` or `#action` returns or
  accepts, with no docstring touched: the model pages and
  `typeDocs.generated.json` print each inferred type.
- Re-indenting a model body: the tables embed initializers as literal source.
- Moving or editing a `// #region` that `sync-doc-snippets` quotes: the
  pre-commit oxfmt reformats the snippet at the doc's shallower indent, so a
  line wrapped only because it sat deep re-stales it on every commit. Keep its
  lines short enough to fit at both indents.

**Shapes the generator misreads:**

- An untagged MST member still gets a row with an empty description.
- A `/** … */` block between a `#stateModel` docstring and its factory is
  absorbed into the page, and the generator stops following the mixin, so the
  mixin's members drop off every page composing it. Use `//` there.
- A shared slot builder spread into an inline sub-schema drops its slots from
  the parent page, since only slots with a `#slot` tag at the call site are
  inlined. It is free inside a schema with its own `#config` page; elsewhere
  keep the slots hand-written or split the sub-schema into its own file.
**Reading a red one:** a generated diff that deletes far more than it adds
means your tree, not main's staleness, so revert it; a stack-trace path with no
worktree segment means the generator ran against the primary checkout.
`scripts/chromeBundleSizes.json` moves raw `gzipBytes` on every run and its
checker gates only the rounded `*Kb` fields, so revert it unless one moved.

Fix CLI prose in `commands/*`, not the README, which is regenerated at pack time
and mirrored into `website/docs/cli.md`.

## A `dependencies` entry can be load-bearing without being imported

`declaredDependencies.test.ts` and `unusedDependencies.test.ts` hold both
directions for shipped source. They do not see a dep only an emitted `.d.ts`
names, which `namedByDeclarations` in the second lists by hand: `getFeatures`'s
inferred `Observable` lands there as `import("rxjs")`, and a name that resolves
off no direct dependency is TS2883 from declaration emit alone.

- **Confirm the prune before believing a green check.** Typecheck fails on a
  removed dep only once its per-package `node_modules` symlink is gone. `ls -d`
  the removed link and a kept dep as a control; an empty first result means
  nothing unless the control is still linked.

- Use `pnpm install --lockfile-only` in a shared worktree.

## React Compiler and MobX

`babel-plugin-react-compiler` runs in `pnpm test` and every app bundle, and not in
published packages (`build:esm` is plain tsc). MST nodes mutate in place with
stable identity, so a compiled function can drop a MobX update:

- **It must not call a model method whose return value feeds render**; the
  compiler memoizes on `(identity, args)`. A read inside a conditional, in a block
  that also passes the node whole to a child, goes stale too. Unconditional
  property reads stay live.
- Inline `observer(function(){})` is not compiled, so always write observers that
  way. `function Decl(){}; observer(Decl)` and **every `use`-prefixed hook are
  compiled**, even under inline observers. Pass already-read values into a hook,
  or add `'use no memo'`.
- To check a suspicion, compile the file with `babel.transformSync` and look for a
  `_c(n)` cache around the call. A unit test catches it only by re-rendering after
  mutating the observable.
- The compiler stands in for a missing `memo`, so a sabotage stays green, and
  `'use no memo'` on the component under test moves the absorption a level down.
  `NO_RC=1 npx jest <file>` (`pnpm test-ci-no-react-compiler` for the published
  packages) switches it off.
- Declined: a repo-wide observer opt-out and a custom lint rule. Compiling every
  tracked observer found only benign coarsened reads.
