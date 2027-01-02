import eslintReact from '@eslint-react/eslint-plugin'
import eslintPluginAstro from 'eslint-plugin-astro'
import { importX } from 'eslint-plugin-import-x'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'
import eslintPluginUnicorn from 'eslint-plugin-unicorn'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// CI-only backstop (`pnpm lint:eslint`). The primary linter is oxlint
// (`pnpm lint:fast` untyped / `pnpm lint` type-aware), which owns correctness,
// react-hooks, the full type-aware
// rule set (via tsgolint), and the portable core rules. oxfmt owns
// formatting + import ordering. This config runs ONLY the rules oxlint can't
// yet do, and deliberately carries NO type information (no
// `parserOptions.project`) so it stays fast and needs only one TypeScript
// version — the things it enforces (the unicorn denylist, @eslint-react,
// react-refresh, the no-restricted-syntax guards, astro) are all syntactic. The
// React Compiler diagnostics are oxlint's `react/*` rules. See agent-docs and .oxlintrc.json for the division of labor.
//
// This import is why .oxlintrc.json must stay strict JSON. oxlint reads it as
// JSONC and a `//` comment there lints clean, but node's JSON module loader
// throws `Expected double-quoted property name`, which fails this whole config
// rather than the one file. Rule reasons for oxlint therefore live here.
import oxlintConfig from './.oxlintrc.json' with { type: 'json' }
// The display rules ship in display-kit so a plugin repo can lint against them
// too; this tree is one consumer of that module.
import {
  displayRestrictedSyntax,
  noHandRolledAttach,
  noSessionAddTrackConf,
  noTrackWidthPx,
  noUseEffectEvent,
  unobservedComponents,
} from './packages/display-kit/src/conformance/lintRules.ts'
// The only local rule in the tree. It compares two AST nodes, which esquery has
// no back-reference for and oxlint has no custom-rule surface for at all — the
// file it lives in carries the rest of the reasoning, and a RuleTester suite
// beside it pins both messages and the fixer.
import localRules from './scripts/eslintRegionDataMapName.ts'

// oxlint 1.79 promoted the React Compiler diagnostics into its `correctness`
// category, raising 60 errors on a tree nobody had touched. Four are off in
// .oxlintrc.json and the fifth, react/globals, is off for tests only:
//
// - react/refs, 42 sites. Nearly all are the latest-ref pattern —
//   `fooRef.current = foo` beside the useRef, so an effect can depend on a
//   serialized key rather than an inline callback's identity. The rest is ref
//   forwarding, where display-ui's Tooltip writes the caller's ref object.
// - react/immutability, 2 sites, that same ref merge seen from the prop side.
// - react/set-state-in-effect and react/static-components duplicate
//   @eslint-react rules this config already read site by site and turned off;
//   the reasons are on those two entries below.
// - react/globals, 10 sites, every one a test capturing a render-time value
//   into an outer `let` to read what the component saw. Scoped to
//   `**/*.test.{ts,tsx}` rather than off, so it still runs on components.

// Shared no-restricted-syntax selectors. Flat config *overrides* (not merges)
// the rule when a later block re-declares it, so any block that needs its own
// extra selectors must re-list these. Keep them here so the message text can't
// drift between copies.
const noMockFromSrc = {
  selector:
    "CallExpression[callee.object.name='jest'][callee.property.name=/^(un)?mock$/] > Literal[value=/^@jbrowse\\/[^/]+\\/src(\\/.+)?$/]",
  message:
    'Do not mock from the src directory of another package. Use the package public API instead.',
}
const noReadableFromWeb = {
  selector:
    "CallExpression[callee.object.name='Readable'][callee.property.name='fromWeb']",
  message:
    "Do not use Readable.fromWeb on a fetch body. In renderer/worker code the global fetch returns Chromium's DOM ReadableStream, a different realm than node:stream/web, and fromWeb's instanceof check throws the misleading 'must be an instance of ReadableStream. Received an instance of ReadableStream'. Drive body.getReader() into a node Readable instead (see packages/text-indexing-core webStreamToNodeReadable).",
}
const noExportStar = {
  selector: 'ExportAllDeclaration',
  message:
    "Do not use `export *` / `export type *`. List the names explicitly (`export { a, b } from './x.ts'`) so a barrel's public surface is greppable and a new internal export can't silently become package API. Regenerate a list with the TS checker rather than hand-writing it.",
}
// Those below pin invariants that fail silently — the code keeps working, just
// wrongly, so no test catches them.
const noNamedObserver = {
  selector: "CallExpression[callee.name='observer'] > Identifier.arguments",
  message:
    'Write `observer(function Name() {…})` inline. babel-plugin-react-compiler does not compile an inline observer, but it DOES compile the `function Name(){}; observer(Name)` form, and a compiled MobX render can serve a stale read.',
}
const noForwardRefObserver = {
  selector:
    "CallExpression[callee.name='observer'] > CallExpression.arguments[callee.name='forwardRef']",
  message:
    'Take `ref` as an ordinary prop: `observer(function Name({ ref }) {…})`. babel-plugin-react-compiler compiles the function inside `observer(forwardRef(…))`, and a compiled MobX render can serve a stale read.',
}
const noSetSlot = {
  selector: 'CallExpression[callee.property.name=/^(setSlot|setSubschema)$/]',
  message:
    "Write config with `setConf`, not a config node's `setSlot` or `setSubschema`.",
}
const noAnyStateTreeNode = {
  selector:
    "TSInterfaceHeritage > TSQualifiedName[right.name='IAnyStateTreeNode'], TSInterfaceHeritage > Identifier[name='IAnyStateTreeNode']",
  message:
    'A duck-typed interface extends `IStateTreeNode`, never `IAnyStateTreeNode`. The latter resolves through `STNValue<any, …>` to `any`, which silently turns off checking for every member you just declared.',
}
// This one needs a linter rather than a reviewer: the flag agrees with `strand` on every BAM under
// test and disagrees only on the flagless PAF/synteny blocks the same pipeline
// serves, so a conversion written anywhere else "survives review and ships".
// Every strand bug this plugin has had was that.
const noSamFlagReverse = {
  selector: "Identifier[name='SAM_FLAG_REVERSE']",
  message:
    'SAM_FLAG_REVERSE may only become a strand inside an adapter feature class (SamRecordFeature.strand). Everywhere downstream reads `getStrand(feature)` / `readStrands[i]` / `FeatureData.strand`, which is universal — `getFlags` returns 0 for a PAF/synteny block, so a flag-derived strand reports every one of them forward. Rules needing a strand AND a flag live in shared/util.ts (firstOfPairStrand).',
}
// The mutation `withRegionRef` exists to prevent. Nothing does it today; the rule
// is here so nothing starts, because the failure is a wrong picture rather than a
// crash — regionRefAliasing.test.ts is the regression test.
// `computed=false` matters: `best[ref] = …` is a MemberExpression whose property
// is the identifier `ref`, and 38 of those exist in the mod-probability walks.
const noRecordRefMutation = {
  selector:
    "AssignmentExpression[left.type='MemberExpression'][left.computed=false][left.property.name='ref']",
  message:
    "Do not assign `record.ref = …`. @gmod/bam memoizes decoded records in a per-file chunk LRU, so two queries can be handed the identical objects and the last fetch to resolve rebinds the reference for every other region — resolving one region's mismatches against another region's sequence. Use `record.withRegionRef(packedRef)`, which returns a bound view. See regionRefAliasing.test.ts.",
}

// The other end of the two RPC-handle rules in display-kit's lintRules.ts:
// having decided a call reports nothing, don't manufacture a reporter for it
// one frame later. `statusCallback` is optional
// the whole way down and every consumer branches on the absence —
// `downloadStatus` withholds the reader's `onProgress`, `createProgressReporter`
// skips its emit, `openPhase` allocates no stack. A no-op default is truthy at
// all three, so it turns those branches off while reading like a tidy-up.
// Thirty-one adapters had one.
//
// The point is that the caller's decision survives, not that the resulting read
// is faster — it usually isn't
// (agent-docs/measurements/download-read-path.json).
const noNoOpStatusCallbackDefault = {
  selector:
    "AssignmentPattern[left.name='statusCallback'] > ArrowFunctionExpression",
  message:
    'Do not default `statusCallback` to a no-op. It is optional everywhere below you and the absence is a live branch — a no-op is truthy, so it silently overrides a caller who asked for no reporting and pays for progress nobody reads. Leave it `StatusCallback | undefined` and let `updateStatus`/`downloadStatus`/`createProgressReporter` handle it; call it as `statusCallback?.(…)`. See agent-docs/reference/PROGRESS_REPORTING.md.',
}

// The set every file gets. A block below that needs its own extra selectors
// spreads this rather than re-listing it — flat config overrides the rule
// instead of merging it, so a hand-copied list is a list that drifts, which is
// what the three copies of `noExportStar` used to be.
const restrictedSyntax = [
  noMockFromSrc,
  noReadableFromWeb,
  noExportStar,
  noNamedObserver,
  noForwardRefObserver,
  noAnyStateTreeNode,
]

const noRemoteStat = {
  selector:
    "CallExpression[callee.property.name='stat']:not([callee.object.name=/^(fs|fsp|fsPromises|promises)$/]):not([callee.object.property.name='promises'])",
  message:
    "Do not call `stat()` on a filehandle: for a URL it is a one-byte range request that stays in Chrome's cache, and from a server that compresses the file the next whole read returns that one byte with no error. Ask whether a file is there with `locationExists`, and learn its length from the read itself. A file on disk takes `// eslint-disable-next-line no-restricted-syntax -- a file on disk`.",
}

// An `untracked` read is a claim about an autorun's dependency set, and only
// three claims are true. The per-region fetch autorun carried two "perf guards"
// (`isLoading`, `loadedRegions`, "would re-fire mid-fetch") that were measured
// on 2026-08-23 at one idle run of a pure plan and deleted; a read the decision
// branches on is tracked, whatever it costs. Each site says which ground it
// stands on, so the next reader does not have to re-derive it.
const noUnexplainedUntracked = {
  selector: "CallExpression[callee.name='untracked']",
  message:
    'Say which ground this `untracked` stands on, as `// eslint-disable-next-line no-restricted-syntax -- <ground>`. There are three: SELF-WRITE (the body writes what it reads, so tracking it re-fires the body off its own write), EFFECT INPUT (no decision branches on the read; only the work the body launches consumes it, and the decision is keyed elsewhere — the values behind a tracked fetch key), INSTRUMENTATION (a dev-only check must not alter the production dependency set). A read the decision branches on is tracked, whatever it costs: the per-region fetch autorun\'s two "perf guards" measured at one idle run and were deleted.',
}

const noMstGetEnv = {
  name: '@jbrowse/mobx-state-tree',
  importNames: ['getEnv'],
  message:
    "MST's getEnv returns `any`, so `.pluginManager` off it is unchecked. Import getEnv from @jbrowse/core/util, which types the env.",
}
const noSrcImport = {
  group: ['@jbrowse/*/src', '@jbrowse/*/src/**'],
  message:
    'Do not import from the src directory of another package. Use the package public API instead.',
}
// A shader's text reaches a realm only through its module's `SOURCE` loaders,
// which a HAL awaits when it is built; a static import evaluates it at startup
// in every realm that reaches the importer, the RPC worker included.
const noShaderTextImport = {
  group: ['*.wgsl.generated.ts', '*.glsl.generated.ts'],
  message:
    "Import the shader's `<name>.generated.ts` and pass it to slangPass; its `SOURCE` loads the text when a HAL is built with the pass.",
}
// `SanitizedHTML` decides markup-or-text by sniffing the whole string, so a
// read name beside a `<br>` is parsed as markup and a `<abc>` in it vanishes,
// while an escaped one beside no tag reaches the screen as `&lt;abc&gt;`.
const htmlStitchingMessage =
  'Do not stitch `<br>`/`<b>` around data into an HTML string: `SanitizedHTML` sniffs the whole string, so a value holding `<` is eaten or shown escaped depending on its neighbours. Pass lines as `string[]` and render them as text (`ComparativeTooltip`, the alignments `text` tooltip payload).'
const noHtmlStitching = [
  {
    selector: String.raw`TemplateElement[value.raw=/<b>|<br\b/]`,
    message: htmlStitchingMessage,
  },
  {
    selector: String.raw`Literal[value=/<b>|<br\b/]`,
    message: htmlStitchingMessage,
  },
]

// ADR-077: the format table in @jbrowse/add-track-core is the one place that
// recognises a file by its name. Thirteen copies of it drifted apart before it
// existed, and a copy that declines a name fails silently — the file guesses
// nothing, which reads the same as an unsupported format. A regex whose
// pattern names an extension and ends at the end of the name (`\.bam$`,
// `[.]bam$`, `\.2bit$`, `\.ix(?:[?#]|$)`, `\.gz($|[?#])`, `\.bam(?=$|[?#])`)
// is that copy.
const noFileExtensionRegex = {
  selector: String.raw`Literal[regex.pattern=/(\\\.|\[\.\])\(?(\?:)?[0-9]*[a-z]/i][regex.pattern=/(\$\)?|\$\|\[[?#]{2}\]\))$/]`,
  message:
    "Recognise a file by its name through the format table in @jbrowse/add-track-core (`matchFormat`, `sequenceFormatOf`, `stemFor`, `isGzipName`, `isIndexFileName`, `indexTypeNamedBy`, `sidecarOf`, …), adding the fact it lacks there rather than a regex here; a plugin's own format registers through `adapterMetadata.alsoReads` or `indexSuffixes`. A name that is not a data file (an image or config the app writes or opens) takes `// eslint-disable-next-line no-restricted-syntax -- <what the file is>`. ADR-077.",
}

const noHandDisposedReaction = {
  selector:
    "CallExpression[callee.name='addDisposer'] > CallExpression[callee.name=/^(autorun|reaction)$/]",
  message:
    'Install it with `namedAutorun` or `namedReaction` (@jbrowse/render-core/namedReactions), which dispose it with the node and record it by name. One wired by hand is missing from `reactionDependencies`, so a test that pins the dependency sets of a node passes without it.',
}

// The set every non-test file gets. Named because the drift the comment above
// warns about had already happened to it twice: the two blocks that carve out one
// file each (`MultiRegionDisplayMixin`, `renderSvg.tsx`) re-listed `restrictedSyntax`
// by hand and so silently turned OFF the four source-only rules there — including
// both RPC-handle guards, in the two places most likely to call an RPC. Neither
// scope violates them today, so nothing was reported; that is the point. A block
// carving out one rule filters this list rather than rebuilding it.
const noDynamicTreeSidebar = {
  selector: "ImportExpression[source.value='@jbrowse/tree-sidebar']",
  message:
    'Do not `import()` @jbrowse/tree-sidebar: the barrel is also imported statically, so the rest of it lands in an async chunk (608KB against 539KB).',
}
const noBareDevicePixelRatio = {
  name: 'devicePixelRatio',
  message:
    'Take the pixel ratio from `getDpr()` (@jbrowse/render-core/canvas2dUtils), which caps it at 2 so every canvas and its uniforms agree.',
}
const noCliGlobalFetch = {
  name: 'fetch',
  message:
    "Import `fetch` from './cliFetch.ts', so a test's `jest.mock('../cliFetch')` intercepts it; the global `fetch` hits the real API.",
}
const sourceRestrictedSyntax = [
  ...restrictedSyntax,
  ...displayRestrictedSyntax,
  noSetSlot,
  noSamFlagReverse,
  noRecordRefMutation,
  noNoOpStatusCallbackDefault,
  noUnexplainedUntracked,
  noHandDisposedReaction,
  noFileExtensionRegex,
  noRemoteStat,
  noDynamicTreeSidebar,
  ...noHtmlStitching,
]

export default defineConfig(
  {
    // Agent worktrees live at `.claude/worktrees/<branch>/` — whole extra
    // checkouts inside the repo root. oxlint never sees them because it honors
    // `.gitignore`, which has `.claude/*`; ESLint's flat config reads no
    // ignore file, so it walked every worktree and linted the entire tree once
    // per concurrent session. That is not just slow: another agent editing its
    // own worktree mid-run deletes a file this run already enumerated, and the
    // whole command dies `ENOENT` on a path that has nothing to do with the
    // caller's change.
    //
    // Anchored, and that is the point — `.claude/**` contains a slash, so flat
    // config resolves it against the config's own directory rather than at any
    // depth. Running from INSIDE a worktree, that directory is the worktree, so
    // this matches its (empty) `.claude/` and not the `.claude/` in the
    // absolute path above it. The unanchored spelling would match every file in
    // the worktree and silently lint nothing.
    ignores: [...oxlintConfig.ignorePatterns, '.claude/**'],
  },
  {
    // The tree has ~84 inline `eslint-disable @typescript-eslint/*` comments
    // for rules that now run in oxlint (which honors the same comments). ESLint
    // no longer defines those rules, so it would report every one as an unused
    // directive. Turn the check off here — this is a thin CI backstop, not the
    // primary linter. Re-enable once the comments are migrated to
    // `oxlint-disable`.
    linterOptions: {
      reportUnusedDisableDirectives: 'off',
    },
  },
  {
    // **This `files` is what makes the config lint TypeScript at all**, and
    // leaving it off does not fail — it silently shrinks the run. A flat-config
    // object with no `files` applies only to files *some other object already
    // matches*, and ESLint's own default set is just `**/*.js`/`.mjs`/`.cjs`.
    // Every block below that names a `.ts` path (`**/*.generated.ts`,
    // `website/src/**/*.ts`, the electron and examples-site blocks) was
    // therefore doing double duty: turning a rule off *and* being the only
    // reason those files were linted in the first place. Everything else —
    // `packages/**/src`, `plugins/**/src`, all of `products/*/src` — matched
    // nothing and was skipped without a word. 461 files of ~4900.
    //
    // The rules this config exists for are exactly the ones that needed the
    // missing 90%: `@eslint-react`, `react-refresh`, and the
    // `useEffectEvent` import guard whose message begins "nearly every JBrowse
    // component is an observer". None of them had ever run on a component.
    //
    // `.astro` is deliberately absent; its own block near the bottom adds it,
    // along with the parser its frontmatter needs.
    files: ['**/*.{js,cjs,mjs,jsx,ts,cts,mts,tsx}'],
    languageOptions: {
      // No `project` on purpose — this config is type-information-free so it
      // stays fast. tseslint.parser is still needed to parse TS/TSX syntax.
      parser: tseslint.parser,
      globals: {
        ...globals.browser,
      },
    },
    settings: {
      react: {
        version: '19.2.4',
      },
    },
  },
  {
    plugins: {
      'react-refresh': eslintPluginReactRefresh,
      'import-x': importX,
      // Registered (rules left off) purely so the ~84 inline
      // `eslint-disable @typescript-eslint/*` comments in the tree still
      // resolve to a known rule instead of erroring "definition not found".
      // Those rules now run in oxlint (which honors the same disable comments);
      // this keeps the backstop green until the comments are migrated to
      // `oxlint-disable`.
      '@typescript-eslint': tseslint.plugin,
      local: localRules,
    },
    rules: {
      'local/region-data-map-names-its-field': 'error',
    },
  },
  eslintReact.configs['recommended-typescript'],
  // eslint-plugin-unicorn: we adopt it as a DENYLIST, not an allowlist. The
  // `recommended` preset is the base (every recommended rule is ON), and the
  // block below explicitly turns OFF the ones we reject or are deferring. This
  // way, when a new unicorn version ships new rules, they light up on the next
  // lint/upgrade and force a conscious keep-or-disable decision instead of
  // being silently ignored. `// N` comments are the violation count at the last
  // whole-tree re-measure — treat the "Deferred" section as a to-do list to
  // burn down.
  eslintPluginUnicorn.configs.recommended,
  ...eslintPluginAstro.configs.recommended,
  {
    rules: {
      // === Rejected outright ===
      // Abbreviation nannying (err->error, e->event, etc.) — we use camelCase
      // abbreviations freely.
      'unicorn/name-replacements': 'off', // 17282
      'unicorn/prefer-dom-node-html-methods': 'off',
      // We mix PascalCase (React components) with camelCase; no single case.
      'unicorn/filename-case': 'off',
      'unicorn/prefer-simple-condition-first': 'off',
      // Don't dictate named vs namespace import style (e.g. `node:fs`).
      'unicorn/import-style': 'off',
      // 752 — one-line `/** Read is unmapped */` above a constant or a field is
      // the house JSDoc style, and this wants every one of them expanded to
      // three lines. Comment layout is the formatter's half of the split this
      // config's header describes, and oxfmt leaves these alone.
      'unicorn/single-line-block-comment-style': 'off',

      // === Opinionated / high-churn, intentionally not adopted ===
      'unicorn/no-null': 'off', // 1725 — null is intentional in JSON/DOM/MST
      'unicorn/consistent-boolean-name': 'off', // 1885 — would rename serialized config-slot/prop names
      'unicorn/numeric-separators-style': 'off', // 6286 — purely cosmetic churn
      'unicorn/no-this-outside-of-class': 'off', // 928 — conflicts with MST `self` patterns

      // Uint8Array toBase64()/fromBase64() aren't widely-available baseline yet.
      'unicorn/prefer-uint8array-base64': 'off',
      // Neither Node 24 nor TypeScript's lib has Iterator.zip yet.
      'unicorn/prefer-iterator-zip': 'off',
      // 34 — unicorn 75 extended it to `const xs = []; if (c) xs.push(y)`, and
      // the only rewrite is `[...(c ? [y] : [])]`, which unicorn itself won't
      // apply to a .ts file because the spread loses contextual typing. The
      // flagged push is also just the first of a run of `if`s that read alike.
      'unicorn/no-immediate-mutation': 'off',
      // Off here because oxlint owns it: `typescript/require-array-sort-compare`
      // knows the element type, so it skips string arrays, which are nearly all
      // of this untyped rule's hits.
      'unicorn/require-array-sort-compare': 'off', // 334
      // Off after reading all 28: the two that could meet a `$` in data now take
      // a replacer function. The rest replace with a constant, or mean `$1`.
      'unicorn/no-unsafe-string-replacement': 'off', // 26
      // A new unicorn rule from the dep bump; turning optional positional
      // parameters into options objects is churn across public APIs.
      'unicorn/prefer-options-parameter': 'off',

      // === Conflicts with repo conventions (nest / ternaries over early return) ===
      // 33 — one guard per reason, and most carry their own comment saying why;
      // `||`-merging them fuses unrelated exits (a mouse button and a gesture
      // owner) into one condition.
      'unicorn/prefer-combined-guards': 'off',
      'unicorn/prefer-early-return': 'off', // 385 — we prefer nesting over early return
      'unicorn/no-useless-else': 'off', // 113 — pushes early-return de-nesting
      'unicorn/no-lonely-if': 'off', // 11 — nesting preference
      'unicorn/no-negated-condition': 'off', // 206
      'unicorn/no-nested-ternary': 'off', // 518 — nested ternaries are fine here

      // === Deferred: valid rules not adopted yet. Enable incrementally. ===
      'unicorn/no-duplicate-loops': 'off', // 34 — `for (const x of xs.filter(…))`; a perf claim, not a correctness one
      'unicorn/prefer-then-catch': 'off', // 16 — NOT a safe rewrite: `.then(a, b)` does not route a's own throw to b, `.then(a).catch(b)` does. Each site needs reading
      // Off, and do NOT try again: its autofix breaks two shapes the tree
      // relies on, and `--fix` applies it silently. `[...someUint32Array.slice(0,
      // n)]` spreads to turn a TypedArray into a `number[]` so `toEqual([…])`
      // matches, and the rule reads `.slice()` as returning an Array. `for
      // (const x of [...this.drafts])` around a `this.drafts.delete()` iterates
      // a snapshot because the loop mutates the collection.
      'unicorn/no-useless-spread': 'off', // 31
      'unicorn/no-magic-escape-sequences': 'off', // 115 — \u0000 and \u2019 in tests and key joins read fine inline
      'unicorn/no-useless-boolean-cast': 'off', // 26 — `filter(f => !!f)` states the intent; no autofix
      // Off: the sites are test queries from a known root, where nothing is
      // ambiguous about which subtree is being searched.
      'unicorn/prefer-scoped-selector': 'off', // 8
      // Off: it is the nested-ternary family, and the four entries above
      // already reject that. Its one site is the shader literal formatter,
      // whose branches carry a comment each.
      'unicorn/no-unnecessary-nested-ternary': 'off',
      'unicorn/number-literal-case': 'off', // 1035
      'unicorn/prefer-global-this': 'off', // 637
      'unicorn/catch-error-name': 'off', // 393
      'unicorn/prefer-await': 'off', // 505
      'unicorn/switch-case-braces': 'off', // 300
      'unicorn/no-useless-undefined': 'off', // 545
      'unicorn/explicit-length-check': 'off', // 594
      'unicorn/prefer-code-point': 'off', // 262
      'unicorn/consistent-function-scoping': 'off', // 895
      'unicorn/max-nested-calls': 'off', // 769
      'unicorn/no-array-sort': 'off', // 669
      'unicorn/no-for-loop': 'off', // 313
      'unicorn/no-break-in-nested-loop': 'off', // 314
      'unicorn/prefer-spread': 'off', // 170
      'unicorn/consistent-conditional-object-spread': 'off', // 270
      'unicorn/prefer-iterator-to-array': 'off', // 397
      'unicorn/no-top-level-assignment-in-function': 'off', // 237
      'unicorn/no-computed-property-existence-check': 'off', // 151
      'unicorn/no-await-expression-member': 'off', // 214 — mostly NOT auto-fixable, churn is largely test files
      'unicorn/no-unsafe-property-key': 'off', // 3 — legacy dynamic string-key access; proper fix needs type-level work
      'unicorn/prefer-continue': 'off', // 479
      'unicorn/no-return-array-push': 'off', // 161
      'unicorn/prefer-number-coercion': 'off', // 66
      'unicorn/consistent-class-member-order': 'off', // 62
      'unicorn/no-global-object-property-assignment': 'off', // 115
      'unicorn/prefer-switch': 'off', // 89
      'unicorn/prefer-global-number-constants': 'off', // 227
      'unicorn/no-asterisk-prefix-in-documentation-comments': 'off', // 9398 — strips the ` * ` gutter from every JSDoc block
      'unicorn/no-unnecessary-parameters': 'off', // 403 — per-file view of a cross-file API; mostly benches and test helpers
      'unicorn/no-unnecessary-array-flat-map': 'off', // 99 — `flatMap(x => (c ? [x] : []))` is the house filter-map
      'unicorn/prefer-short-escape-sequences': 'off', // 34 — every hit is a `\u0000` key separator, and `\0` before a digit is an octal escape, so the fix lands half-applied
      'unicorn/prefer-default-parameters': 'off', // 93 — NOT a safe rewrite: `x || d` also replaces 0 and '', a default only undefined
      'unicorn/no-array-callback-reference': 'off', // 312
      'unicorn/no-declarations-before-early-exit': 'off', // 88
      'unicorn/consistent-compound-words': 'off', // 123
      'unicorn/no-new-array': 'off', // 83
      'unicorn/no-unreadable-for-of-expression': 'off', // 267
      'unicorn/prefer-at': 'off', // 25
      'unicorn/prefer-math-trunc': 'off', // 62
      'unicorn/prefer-includes-over-repeated-comparisons': 'off', // 103
      'unicorn/no-top-level-side-effects': 'off', // 37
      'unicorn/better-dom-traversing': 'off', // 36
      'unicorn/operator-assignment': 'off', // 10
      'unicorn/no-process-exit': 'off', // 223
      'unicorn/prefer-direct-iteration': 'off', // 29
      'unicorn/prefer-optional-catch-binding': 'off', // 2
      'unicorn/prefer-export-from': 'off', // 72
      'unicorn/no-unreadable-array-destructuring': 'off', // 25
      'unicorn/prefer-add-event-listener': 'off', // 11
      'unicorn/prefer-minimal-ternary': 'off', // 38
      'unicorn/prefer-number-is-safe-integer': 'off', // 42
      'unicorn/logical-assignment-operators': 'off', // 7
      'unicorn/no-array-reverse': 'off', // 51
      'unicorn/no-useless-coercion': 'off', // 10
      'unicorn/prefer-module': 'off', // 283
      'unicorn/prefer-type-error': 'off', // 43
      'unicorn/prefer-object-iterable-methods': 'off', // 5
      'unicorn/no-for-each': 'off', // 85
      'unicorn/prefer-ternary': 'off', // 370
      'unicorn/prefer-add-event-listener-options': 'off', // 12
      'unicorn/text-encoding-identifier-case': 'off', // 10
      'unicorn/prefer-top-level-await': 'off', // 26
      'unicorn/no-negated-array-predicate': 'off', // 72
      'unicorn/prefer-boolean-return': 'off', // 3
      'unicorn/prefer-array-from-map': 'off', // 20
      'unicorn/prefer-promise-with-resolvers': 'off', // 36
      'unicorn/prefer-else-if': 'off', // 15
      'unicorn/prefer-response-static-json': 'off', // 22
      'unicorn/prefer-string-raw': 'off', // 72
      'unicorn/prefer-split-limit': 'off', // 202
      'unicorn/prefer-set-methods': 'off', // 11
      'unicorn/no-subtraction-comparison': 'off', // 8
      'unicorn/prefer-logical-operator-over-ternary': 'off', // 11
      'unicorn/prefer-single-call': 'off', // 12
      'unicorn/prefer-iterator-helpers': 'off', // 17
      'unicorn/prefer-https': 'off', // 33
      'unicorn/relative-url-style': 'off', // 6
      'unicorn/no-negated-comparison': 'off', // 1
      'unicorn/no-abusive-eslint-disable': 'off', // 1
      'unicorn/prefer-query-selector': 'off', // 46
      'unicorn/no-array-reduce': 'off', // 26
      'unicorn/consistent-json-file-read': 'off', // 5
      'unicorn/no-object-as-default-parameter': 'off', // 3
      'unicorn/consistent-existence-index-check': 'off', // 29
      'unicorn/no-unnecessary-global-this': 'off', // 43
      'unicorn/prefer-unary-minus': 'off', // 1
      'unicorn/prefer-structured-clone': 'off', // 13
      'unicorn/prefer-smaller-scope': 'off', // 2
      'unicorn/prefer-url-href': 'off', // 4
      'unicorn/prefer-blob-reading-methods': 'off', // 1
      'unicorn/prefer-dom-node-text-content': 'off', // 8
      'unicorn/prefer-string-repeat': 'off', // 18
      'unicorn/prefer-has-check': 'off', // 1
      'unicorn/prefer-string-slice': 'off', // 3
      'unicorn/prefer-unicode-code-point-escapes': 'off', // 31
      'unicorn/no-useless-recursion': 'off', // 7
      'unicorn/prefer-array-find': 'off', // 8
      'unicorn/prefer-observer-apis': 'off', // 3
      'unicorn/prefer-type-literal-last': 'off', // 4
      'unicorn/no-error-property-assignment': 'off', // 16
      'unicorn/prefer-promise-try': 'off', // 3
      'unicorn/prefer-math-min-max': 'off', // 55
      'unicorn/no-useless-collection-argument': 'off', // 8
      'unicorn/no-exports-in-scripts': 'off', // 6
      'unicorn/no-useless-continue': 'off', // 1
      'unicorn/prefer-location-assign': 'off', // 1
    },
  },
  {
    rules: {
      // Core rules oxlint doesn't own for us and oxfmt doesn't cover.
      'no-console': ['error', { allow: ['error', 'warn'] }],
      curly: 'error',
      'object-shorthand': 'error',
      'prefer-template': 'error',
      'one-var': ['error', 'never'],
      'spaced-comment': ['error', 'always', { markers: ['/'] }],
      'react-refresh/only-export-components': 'error',
      // Pluggable components (ReactComponent/HeadingComponent/etc.) are
      // resolved via pluginManager registry lookups (getViewType,
      // getWidgetType, evaluateExtensionPoint) and rendered as JSX. This rule
      // can't tell those calls return stable registered references, not
      // components defined during render, so it false-positives across the
      // whole plugin architecture.
      '@eslint-react/static-components': 'off',
      // oxlint runs react/rules-of-hooks, so this is the same check twice on
      // every file. It was 5.4% of this config's runtime — the third most
      // expensive rule here — for a verdict already reached in the 2.5s
      // linter. The header above says oxlint owns react-hooks; this makes
      // that true.
      '@eslint-react/rules-of-hooks': 'off',
      // Vite resource queries (`?raw`, `?url`, etc.) make an import resolve to
      // different content than the bare path; without this, no-duplicates
      // treats e.g. `from './x.tsx'` + `from './x.tsx?raw'` as duplicates.
      'import-x/no-duplicates': ['error', { considerQueryString: true }],
      'import-x/extensions': ['error', 'ignorePackages'],
      // Adopted out of the deferred list below: one site each (PaletteContext),
      // now fixed. On so the next context added stays on the React 19 spelling.
      '@eslint-react/no-context-provider': 'error',
      '@eslint-react/no-use-context': 'error',
      // Adopted for its ratio, not its count. One unsuppressed site; the value
      // is the 30 `eslint-disable @eslint-react/no-array-index-key -- …`
      // comments in the tree, which said nothing at all while the rule was off.
      '@eslint-react/no-array-index-key': 'error',
    },
  },
  {
    // ---------------------------------------------------------------------
    // What is left of the backlog from the day this config started matching
    // `**/*.ts`. Until then it linted 461 files of ~4900, so none of these
    // rules had run on packages/*/src, plugins/*/src or products/*/src, and
    // the first full run raised 1001 problems.
    //
    // Most of what stayed here has now been read site by site, and the honest
    // answer for all but one was reject, not defer — a "deferred" line nobody
    // can act on is worse than an "off, because" line, because it reads as a
    // promise. The reasons are below. Anything genuinely deferred keeps its
    // count and says what the work is.
    // ---------------------------------------------------------------------
    rules: {
      // 26 in 20 files, and still a to-do: each exports a helper beside a
      // component, so fixing means splitting files and rewiring imports. The
      // 17 inline disables in the tree are dead while this is off.
      'react-refresh/only-export-components': 'off',

      // Off, not deferred: it wants every useRef named `*Ref`, and all 10 of
      // ours hold latch values rather than elements — `shown`, `cursor`,
      // `lastWheelAt`, `held`, `atFocus`. `lastWheelAt.current` says what it
      // is; `lastWheelAtRef.current` says it twice. Same call as
      // unicorn/prevent-abbreviations above: a naming preference we don't share.
      '@eslint-react/naming-convention-ref-name': 'off',

      // Off, not deferred: it wants the setter of `useState(x)` named `setX`,
      // and our four exceptions are all deliberate. `const [, forceRender] =
      // useState(0)` is the force-render idiom. `setEntriesState` is named
      // apart from the `setEntries` wrapper that writes the ref alongside it,
      // so the rule's rename would collide with a real function.
      '@eslint-react/use-state': 'off',

      // Off, not deferred: all three are the reset half of fetch-into-state
      // (`setRows(undefined)` before an await), which is the pattern the rule
      // exists to catch and also the one thing you cannot derive during
      // render — the state is the user's after it seeds, they reorder and
      // uncheck it. The React answer is a `key` on the component, which is the
      // caller's to give, not this file's.
      '@eslint-react/set-state-in-effect': 'off',
    },
  },
  {
    // Node-side tooling, where printing to stdout IS the output. The last five
    // entries only became reachable when this config started matching `**/*.ts`
    // — `plugins/data-management/scripts/*.js` was the whole of the plugin
    // entry because a `.ts` sibling would not have been linted anyway.
    files: [
      'babel.config.js',
      'config/webpack/**/*',
      'scripts/**/*',
      'website/scripts/**/*',
      'products/jbrowse-img/**/*',
      'products/jbrowse-web/scripts/*',
      'products/jbrowse-cli/**/*',
      'products/jbrowse-desktop/sign.cjs',
      'plugins/*/scripts/**/*',
      // Both, not just plugins/: packages/core/benches was outside this glob
      // and its four console.logs sat red on main until a push found them.
      '{packages,plugins}/*/benches/**/*',
      // Puppeteer drivers: they print the measurement they were run to take.
      'products/jbrowse-web/browser-tests/**/*',
      // The capture CLI's entry point, and the shared examples-site doc-link
      // checker whose `log = console.log` default is its reporting channel.
      'products/jbrowse-capture/src/bin.ts',
      'packages/browser-test-utils/**/*',
    ],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    // Jest specs run under node, so `process`, `__dirname` and friends are
    // real. Without this the browser-only globals list makes `process.env` an
    // undeclared variable, and unicorn's optional-chaining rule then reports a
    // ReferenceError that cannot happen (`liveProxy.test.ts` reads
    // `process.env.JBROWSE_UCSC_PROXY_URL?.replace(…)`).
    files: ['**/*.test.{ts,tsx}', '**/tests/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // Electron main process runs in node and uses console.log for auto-updater
    // status messages.
    files: ['products/jbrowse-desktop/electron/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['products/jbrowse-web/webgpu-debug.mjs'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      'no-console': 'off',
    },
  },
  // Catch jest.mock/unmock calls that reach into another package's src/.
  // no-restricted-imports only covers import statements, not call expressions.
  {
    rules: {
      'no-restricted-syntax': ['error', ...restrictedSyntax],
    },
  },
  {
    // setConf-over-setSlot is a source rule, not a test rule: fixtures reach
    // straight for a slot, and `setSlot` is the shorter way to say it.
    ignores: ['**/*.test.{ts,tsx}', '**/tests/**', '**/browser-tests/**'],
    rules: {
      'no-restricted-syntax': ['error', ...sourceRestrictedSyntax],
    },
  },
  // `no-restricted-globals` lives in these two blocks only, and the second
  // re-lists the first's entry: a later block overrides the rule for its files.
  {
    files: ['packages/*/src/**', 'plugins/*/src/**', 'products/*/src/**'],
    ignores: [
      '**/*.test.{ts,tsx}',
      '**/tests/**',
      '**/browser-tests/**',
      'packages/render-core/src/canvas2dUtils.ts',
    ],
    rules: {
      'no-restricted-globals': ['error', noBareDevicePixelRatio],
    },
  },
  {
    files: ['products/jbrowse-cli/src/**'],
    ignores: [
      '**/*.test.{ts,tsx}',
      '**/tests/**',
      'products/jbrowse-cli/src/cliFetch.ts',
    ],
    rules: {
      'no-restricted-globals': [
        'error',
        noBareDevicePixelRatio,
        noCliGlobalFetch,
      ],
    },
  },
  // Where an extension regex is not a copy of the format table: the table
  // itself; the build, doc and bench tooling, which match the repo's own
  // source, docs and fixtures; and the R export, which mirrors ggjbrowse's
  // `guess_adapter` lists (R/features.R, R/alignments.R, R/variants.R,
  // R/assembly.R) — what the R package reads a path as, which differs from
  // the table (`.gff3.bgz`, any non-CRAM name as BAM).
  {
    files: [
      'packages/add-track-core/**',
      'scripts/**',
      'config/**',
      '**/scripts/**',
      '**/examples-site/**',
      '**/benches/**',
      'packages/shader-tools/**',
      'packages/browser-test-utils/**',
      'plugins/linear-genome-view/src/LinearGenomeView/rExport/rScript.ts',
    ],
    ignores: ['**/*.test.{ts,tsx}', '**/tests/**', '**/browser-tests/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax.filter(s => s !== noFileExtensionRegex),
      ],
    },
  },
  // `plugins/**/renderSvg.tsx` re-lists the source set further down and so
  // drops these selectors, which is the exemption those files want.
  {
    files: [
      'packages/*/src/**/*.tsx',
      'plugins/*/src/**/*.tsx',
      'products/*/src/**/*.tsx',
    ],
    ignores: [
      '**/*.test.{ts,tsx}',
      '**/tests/**',
      '**/browser-tests/**',
      '**/svgcomponents/**',
      'packages/core/src/svg/**',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax,
        ...unobservedComponents,
      ],
    },
  },
  // The installers, which are what `attachRenderingBackend` exists for. The
  // mixin declaring it needs no entry — a declaration is not a call.
  {
    files: [
      'packages/render-core/src/installUpload.ts',
      'packages/render-core/src/install*Lifecycle.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax.filter(s => s !== noHandRolledAttach),
      ],
    },
  },
  // The deprecated `isSessionWithAddTracks` alias, plus the barrel that has to
  // keep re-exporting it for the prebuilt bundles that link it.
  {
    files: [
      'packages/core/src/util/types/index.ts',
      'packages/core/src/util/index.ts',
    ],
    ignores: ['**/*.test.{ts,tsx}', '**/tests/**', '**/browser-tests/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax.filter(s => s !== noSessionAddTrackConf),
      ],
    },
  },
  // The one file allowed to read `trackWidthPx`: the getter that answers the
  // width question for everyone else. `LinearGenomeView/model.ts` defines it,
  // and its one read — `contentRightEdgePx`, publishing the clamped edge the
  // displays would otherwise each derive — carries an inline disable with the
  // reason rather than an entry here, so the exemption stays one file wide.
  {
    files: ['packages/display-kit/src/foundationView.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax.filter(s => s !== noTrackWidthPx),
      ],
    },
  },
  // The sanctioned home of the SAM_FLAG_REVERSE → strand conversion, plus the
  // package that defines and re-exports the constant and the CLI's copy of
  // its flag list. Everything else reads `getStrand`.
  {
    files: [
      'plugins/alignments/src/SamAdapter/**/*.{ts,tsx}',
      'packages/cigar-utils/src/**/*.{ts,tsx}',
      'products/jbrowse-cli/src/commands/validate/alignmentsFilterRules/samFlags.ts',
    ],
    // Same carve-out as the source block this overrides, or a test under either
    // path would get the source-only rules switched back on.
    ignores: ['**/*.test.{ts,tsx}', '**/tests/**', '**/browser-tests/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax.filter(s => s !== noSamFlagReverse),
      ],
    },
  },
  // The doc generators write markdown and static pages, where a `<br>` is the
  // output itself and no `SanitizedHTML` sniffs it.
  {
    files: ['website/scripts/**/*', 'scripts/**/*'],
    ignores: ['**/*.test.{ts,tsx}', '**/tests/**', '**/browser-tests/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax.filter(
          s => !noHtmlStitching.includes(s) && s !== noFileExtensionRegex,
        ),
        {
          selector:
            "CallExpression[callee.property.name='localeCompare'][arguments.length=1]",
          message:
            "Pass a locale: `a.localeCompare(b, 'en')`. A generator's sort order is committed, and the machine's locale (da_DK puts `aa` after `Z`) would otherwise decide it.",
        },
      ],
    },
  },
  // Shader codegen emits `export *` and must not be hand-edited (run
  // `pnpm gen:shaders`), and each product's webpack entry deliberately
  // re-exports the third-party `react-dom/client` surface — pinning a name list
  // there would freeze someone else's API.
  {
    files: ['**/*.generated.ts', 'products/*/src/webpack.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...restrictedSyntax.filter(s => s !== noExportStar),
      ],
    },
  },
  // Style rules can't apply to codegen output: the transpiler emits `1.0` for a
  // float literal, nests Math.max to mirror the shader's own two-argument
  // max, spells `sqrt(a*a + b*b)` because that is what the shader spells, and
  // carries a shader's float32 constant at the digits the shader gave it, which
  // `Math.SQRT2` is not. Each of those is a DIFFERENT, more accurate value or
  // function, so taking the autofix would stop the twin from matching the GPU,
  // which is the file's whole purpose. Autofixing any of them also edits a file
  // `pnpm gen:shaders` immediately overwrites — the Shaders CI job diffs it.
  // The config JSON Schema is a template literal (its `then` keys read as a
  // thenable in object form), and a slot description quoting a `{refseq}` URL
  // template is data.
  {
    files: ['**/*.generated.ts'],
    rules: {
      'unicorn/no-zero-fractions': 'off',
      'unicorn/prefer-flat-math-min-max': 'off',
      'unicorn/prefer-modern-math-apis': 'off',
      'unicorn/prefer-math-constants': 'off',
      'unicorn/no-incorrect-template-string-interpolation': 'off',
    },
  },
  // Guards against regressions in the SVG-export pipeline. See
  // agent-docs/reference/SVG_EXPORT.md.
  // Heavy draw paths must go through paintLayer; clipPath wrappers must use
  // SvgClipRect for consistency.
  // NOTE: must come after the global no-restricted-syntax block above so that
  // both selector sets apply to renderSvg.tsx (flat config overrides, not merges).
  {
    files: ['plugins/**/renderSvg.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...sourceRestrictedSyntax,
        {
          selector: "NewExpression[callee.name='SvgCanvas']",
          message:
            'Use paintLayer(width, height, opts, ctx => drawXxxToCtx(ctx, …)) instead of constructing SvgCanvas directly. See agent-docs/reference/SVG_EXPORT.md.',
        },
        {
          selector: "JSXOpeningElement[name.name='clipPath']",
          message:
            'Use <SvgClipRect> from @jbrowse/plugin-linear-genome-view instead of hand-rolling <defs><clipPath><rect>. See agent-docs/reference/SVG_EXPORT.md.',
        },
      ],
    },
  },
  // Plain .ts files in website/src + website/scripts have no React
  // components, so React rules are disabled.
  {
    files: ['website/src/**/*.ts', 'website/scripts/**/*.ts'],
    rules: {
      'react-refresh/only-export-components': 'off',
      // reads a WebGL `gl.useProgram` override as a misnamed hook
      '@eslint-react/no-unnecessary-use-prefix': 'off',
    },
  },
  // Each product's examples-site is demonstrative, so `console.log` (e.g.
  // logging a patch/region to show how to observe state) is legitimate.
  {
    files: ['products/*/examples-site/src/**/*.{ts,tsx}'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [noUseEffectEvent, noMstGetEnv],
          patterns: [noSrcImport, noShaderTextImport],
        },
      ],
    },
  },
  // core's own getEnv wraps MST's, and core modules reach it by path
  {
    files: ['packages/core/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [noUseEffectEvent],
          patterns: [noSrcImport, noShaderTextImport],
        },
      ],
    },
  },
  // Tests, benches and probes read a shader's text to assert on it, and no
  // realm evaluates them.
  {
    files: [
      '**/*.test.{ts,tsx}',
      '**/tests/**',
      '**/browser-tests/**',
      '**/benches/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [noUseEffectEvent, noMstGetEnv],
          patterns: [noSrcImport],
        },
      ],
    },
  },
  // A module under `packages/core/src/util` imports its siblings by path. The
  // barrel is 68 value re-exports, so one edge through it is the whole graph:
  // `fetchContext.ts` reached `getSession` that way and carried 122 files.
  // Nothing outside the package is affected — `@jbrowse/core/util` still
  // exports what it always did (it is a plugin ABI module), and this is only
  // about how the package talks to itself. Flat config overrides rather than
  // merges, so the global paths and patterns are restated here.
  {
    files: ['packages/core/src/util/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [noUseEffectEvent],
          patterns: [
            noSrcImport,
            noShaderTextImport,
            {
              group: ['./index.ts'],
              message:
                'Import the sibling module directly (e.g. ./mstUtils.ts, ./progress.ts). Going through the util barrel pulls its whole graph into this module and is what stops it being extracted.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/tables/src/**/*.ts', 'plugins/*/src/tables.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            noUseEffectEvent,
            noMstGetEnv,
            ...[
              ['dataAdapterCache', ['getAdapter']],
              [
                'getFeatureAdapter',
                ['getFeatureAdapter', 'getFeatureAdapterOrThrow'],
              ],
            ].map(([module, importNames]) => ({
              name: `@jbrowse/core/data_adapters/${module}`,
              importNames,
              message:
                'Look adapters up with tablesAdapter or tablesFeatureAdapter (@jbrowse/core/data_adapters/getFeatureAdapter), which take the sequence adapter: a BAM, SAM or CRAM looked up without it is a second instance with its own index.',
            })),
          ],
          patterns: [noSrcImport, noShaderTextImport],
        },
      ],
    },
  },
  // The one file that has to reach another package's src: it pins the app's
  // format guesser to the CLI's, and @jbrowse/cli publishes a binary rather
  // than an importable entry point, so there is no public API to compare
  // against. The paths stay on.
  {
    files: ['products/jbrowse-web/src/addTrackFormats.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [noUseEffectEvent, noMstGetEnv],
        },
      ],
    },
  },
  // The frontmatter of .astro files needs the TS parser to read TypeScript
  // (interface/`!`/etc.); the astro recommended preset doesn't set this, so
  // frontmatter would otherwise parse as plain JS. Must come last so it wins.
  {
    files: ['**/*.astro', '**/*.astro/*.js', '**/*.astro/*.ts'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
      },
    },
    rules: {
      // Astro injects client-script variables via `<script define:vars={{…}}>`,
      // which ESLint's scope analysis can't see, so no-undef false-positives on
      // them. TypeScript/astro handle real undefined-variable checks.
      'no-undef': 'off',
      // `{list.map(x => <div>)}` in an .astro template compiles to static
      // HTML, not a React reconciliation tree, so there's no virtual-DOM key
      // to provide — this rule only makes sense for actual React JSX.
      '@eslint-react/no-missing-key': 'off',
    },
  },
)
