// Validates the cross-references between docs and code that can go stale
// silently. The list below is the count; don't restate its length in this line,
// which said "four kinds" against five entries the day a section heading in
// ARCHITECTURAL_LIMITS.md was found asserting "five places" over a list of six.
//
//   1. Every `@jbrowse/*` import in a fenced code block, resolved against the
//      actual workspace package `exports` maps / on-disk files. Catches e.g. a
//      snippet importing `@jbrowse/core/gpu/renderBlock` when the module lives
//      at `@jbrowse/render-core/renderBlock`.
//      The names in its braces have to be exports of that module, and so does
//      the X of a prose "`X` from `@jbrowse/...`" (docExportNames.ts). Catches
//      an upgrade guide sending plugin authors to a named export the module
//      only has as its default.
//   2. Every repo file-path reference in prose (`packages/...`, `plugins/...`,
//      `products/...`, `agent-docs/...`, `website/...`, `scripts/...`,
//      `test_data/...`), checked to exist on disk. Catches a path left behind
//      when code moves (e.g. `packages/core/src/gpu`).
//   3. Every GitHub `blob/<ref>/<path>#<anchor>` link into this repo, checked so
//      the file exists and — when it's a markdown target — a heading slugifies
//      to the anchor. Catches a cross-doc deep link (e.g. the developer guides
//      pointing at `agent-docs/ARCHITECTURE.md#display-stacks`, and the
//      reverse) left dangling by a renamed heading.
//   4. Every relative markdown link between docs (`](../ARCHITECTURE.md#x)`),
//      the same check as 3 for the way agent-docs actually cross-links itself.
//   5. Every backticked identifier in developer-guide, ARCHITECTURE.md,
//      reference/, CLAUDE.md and skill prose (and in Accepted ADRs, past-tense
//      lines aside, against adrClaimsBaseline.json)
//      — `PascalCase`, or `camelCase` with an internal capital — checked to
//      appear somewhere in source CODE — `codeOf` strips comments first, or a
//      stale one whitelists the very name it got wrong. Catches a symbol
//      renamed out from under the prose (e.g. `AlignmentsFeatureDetailWidget`
//      for what is really
//      `AlignmentsFeatureWidget`, or `renderProps` for a method deleted with the
//      server-side block system) — the fence checks above can't see prose, and
//      `sync-doc-snippets` only guards fences that opted into an include.
//   6. Every section citation by quoted title — `DISPLAY_PIPELINE.md §"Display
//      stacks"` (a real one: this comment is inside the scan) —
//      checked so a heading still starts with the quoted text. This is the
//      checker 4 asks for, and the only reference that runs *from* code *into*
//      the docs, so it scans source as well as docs. A citation is a doc, a
//      separator and a quoted title; the separator may be a section mark, a
//      comma or a possessive, and the doc may be a markdown link, in which case
//      its target is the reference. Recognizing only the section mark is how
//      seven citations of a backlog section that moved on 2026-08-26 stayed
//      green, and `docReferenceMatching.test.ts` pins each form.
//
// They are all the same failure — a plausible-looking reference that no longer
// resolves — and nothing else in CI reads doc code fences, prose paths, blob or
// relative anchors, prose symbols, or section citations. Scans both the website
// guides (website/docs) and the agent-docs knowledge base.
//
// Only workspace-local `@jbrowse/*` specifiers are checked; third-party and
// out-of-workspace scopes are skipped, as are relative imports. Path references
// are only held to account when their package anchor is real, so illustrative
// placeholder paths pass. Run: `pnpm check-doc-imports`.
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

import { isFile, reportProblems, walkFiles } from './check-utils.ts'
import { codeOf } from './codeOf.ts'
import { exportedNames, namedImports } from './docExportNames.ts'
import { CODE_FENCE_LANGS, FENCE, fencedLines } from './docFenceRegions.ts'
import {
  anchorOf,
  citableTargets,
  citationText,
  normalizeHeading,
  repoPathRefs,
  sectionCites,
} from './docReferenceMatching.ts'
import { docRelative, docsDir, repoRoot } from './paths.ts'

// The agent-docs knowledge base (ARCHITECTURE.md et al.) is where architecture
// prose accumulates the most path/symbol drift as code moves between packages —
// scan it with the same checks as the website guides.
const agentDocsDir = join(repoRoot, 'agent-docs')

interface PkgInfo {
  dir: string
  exports?: Record<string, unknown>
  main?: string
}

// Build name -> package-info map from every workspace package.json. The
// package.json is parsed once here so checkSpecifier never re-reads it.
function collectPackages(dirs: string[]) {
  const map = new Map<string, PkgInfo>()
  for (const base of dirs) {
    const abs = join(repoRoot, base)
    for (const name of readdirSync(abs)) {
      const pkgDir = join(abs, name)
      try {
        const pkg = JSON.parse(
          readFileSync(join(pkgDir, 'package.json'), 'utf8'),
        )
        if (pkg.name) {
          const exports =
            pkg.exports && typeof pkg.exports === 'object'
              ? pkg.exports
              : undefined
          map.set(pkg.name, { dir: pkgDir, exports, main: pkg.main })
        }
      } catch {
        // not a package dir, skip
      }
    }
  }
  return map
}

const packages = collectPackages(['packages', 'plugins', 'products'])

const CODE_EXTS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '']

function fileExists(target: string) {
  const candidates = target.endsWith('/')
    ? []
    : CODE_EXTS.map(ext => target + ext)
  const withIndex = CODE_EXTS.filter(Boolean).map(ext =>
    join(target, `index${ext}`),
  )
  return [...candidates, ...withIndex].some(isFile)
}

// Pull the first string target out of an exports entry (string or conditional
// object like { types, import, default }).
function exportTarget(entry: unknown): string | undefined {
  if (typeof entry === 'string') {
    return entry
  }
  if (entry && typeof entry === 'object') {
    for (const key of ['import', 'default', 'require', 'types']) {
      const v = (entry as Record<string, unknown>)[key]
      if (typeof v === 'string') {
        return v
      }
    }
  }
  return undefined
}

interface Problem {
  file: string
  line: number
  specifier: string
  reason: string
}

// Returns a problem string if the specifier is a broken workspace import, or
// undefined if it resolves (or is external and thus skipped).
function checkSpecifier(specifier: string): string | undefined {
  // Bundler query suffixes (`?worker`, `?raw`, `?url`) are Vite's, not part of
  // the package's exports map — the embedded docs' worker snippet imports
  // `.../esm/rpcWorker?worker`, which resolves to the plain `./esm/rpcWorker`
  // export. Strip it before matching so the real subpath is what gets checked.
  const specifierPath = specifier.split('?')[0]!
  const m = /^(@[^/]+\/[^/]+)(\/.*)?$/.exec(specifierPath)
  const pkgName = m ? m[1] : specifierPath
  const subpath = m?.[2] ? `.${m[2]}` : '.'

  const pkg = packages.get(pkgName!)
  if (!pkg) {
    return undefined // external / not in this workspace — can't validate
  }

  if (pkg.exports) {
    if (!(subpath in pkg.exports)) {
      return `"${subpath}" is not an export of ${pkgName}`
    }
    const target = exportTarget(pkg.exports[subpath])
    return target && !fileExists(join(pkg.dir, target))
      ? `${pkgName} maps "${subpath}" to "${target}" but that file is missing`
      : undefined
  }

  // No exports map: resolve against main (bare) or src/<subpath>.
  const target =
    subpath === '.'
      ? join(pkg.dir, pkg.main || 'index')
      : join(pkg.dir, 'src', subpath.slice(2))
  return fileExists(target)
    ? undefined
    : `cannot resolve "${specifier}" under ${pkgName}`
}

const IMPORT_FROM = /(?:from|import)\s+['"]([^'"]+)['"]/g

function scanImports(path: string, lines: string[]): Problem[] {
  const problems: Problem[] = []
  let inCode = false
  lines.forEach((line, i) => {
    const fence = FENCE.exec(line)
    if (fence) {
      // Any ``` line closes an open block; only a known code language opens one
      // (so ```slang / ```bash / ```text blocks are skipped entirely).
      inCode = inCode ? false : CODE_FENCE_LANGS.has(fence[1]!.toLowerCase())
      return
    }
    if (inCode && line.includes('@jbrowse/')) {
      for (const match of line.matchAll(IMPORT_FROM)) {
        const spec = match[1]!
        if (spec.startsWith('@jbrowse/')) {
          const reason = checkSpecifier(spec)
          if (reason) {
            problems.push({
              file: path,
              line: i + 1,
              specifier: spec,
              reason,
            })
          }
        }
      }
    }
  })
  return problems
}

// The source a specifier resolves to, or undefined for one this workspace does
// not hold or whose package has no exports map, which goes unchecked.
function importedSource(specifier: string) {
  const m = /^(@[^/]+\/[^/]+)(\/.*)?$/.exec(specifier)
  const pkg = m ? packages.get(m[1]!) : undefined
  const target = exportTarget(pkg?.exports?.[m?.[2] ? `.${m[2]}` : '.'])
  return pkg && target ? join(pkg.dir, target) : undefined
}

function scanImportedNames(path: string, text: string): Problem[] {
  return namedImports(text).flatMap(({ name, specifier, line }) => {
    const source = importedSource(specifier)
    const names = source && isFile(source) ? exportedNames(source) : undefined
    return names && !names.has(name)
      ? [
          {
            file: path,
            line,
            specifier: `${name} from ${specifier}`,
            reason: names.has('default')
              ? 'not an export of that module, which has a default: say "the default export of"'
              : 'not an export of that module',
          },
        ]
      : []
  })
}

// Repo file-path references in prose (e.g. `packages/core/src/gpu`) can go stale
// when code moves — the same class of bug as a broken import, but not an import
// so the check above can't see it. A path is only validated when its package
// "anchor" is a real directory; that lets illustrative placeholder paths like
// `plugins/myplugin/src/...` through while still flagging a moved real path.
//
// The three single-segment roots — `website/`, `scripts/`, `test_data/` — were
// added after every stale path a hand audit of agent-docs/reference turned up
// landed in one of them, and this check reported clean over all of them:
// `scripts/check-specs.ts` and `scripts/trace-tasks.ts` for tools that live in
// `website/scripts/`, `scripts/publish-umd.sh` for one in `plugins/blat/`, a
// `scripts/config.ts` and a `scripts/buildElectronMain.ts` that are a product's,
// and a `test_data/` fixture that was never committed. They are where the repo's
// own tooling lives, so they are exactly the paths a doc cites when it tells you
// how to run something.
//
// The matching itself — which paths a line offers, and the skips that keep a
// single-segment root from reporting foreign ones — is in
// `docReferenceMatching.ts` so it can be tested. Every one of those rules is a
// reason to skip, so widening one costs a class of reference silently rather
// than reporting anything.

// Autogenerated dirs are rebuilt from source and embed GitHub blob URLs, so we
// only path-check hand-written guides.
const AUTOGEN_DIRS = new Set(['config', 'models', 'api'])

function repoPathExists(rel: string) {
  try {
    statSync(join(repoRoot, rel))
    return true
  } catch {
    return false
  }
}

// A path git is told to ignore is absent by definition on a fresh checkout, so
// holding it to account asks the machine-dependent question — and a doc naming
// one is usually naming it precisely to say the tree does not carry it
// (`website/static/img` is the figure store's local cache,
// `test_data/jb2bench_link/` is a regenerable fixture link, and each is
// described in that voice where it appears). This replaced a hardcoded
// `BUILD_DIRS` segment scan, which knew about `dist`/`esm`/`build` and so
// covered the compiled half of the same idea and none of the rest.
//
// Only ever reached for a path that is already missing, which is normally none
// of them, so the per-path spawn costs nothing in the passing case.
const ignoreCache = new Map<string, boolean>()

function isGitIgnored(rel: string) {
  let hit = ignoreCache.get(rel)
  if (hit === undefined) {
    // Both spellings, because a directory rule is written with a trailing
    // slash (`**/esm/`) and git will not apply one to a path it cannot stat as
    // a directory — which every path reaching here is, by construction.
    hit = [rel, `${rel}/`].some(
      p =>
        spawnSync('git', ['check-ignore', '-q', '--no-index', p], {
          cwd: repoRoot,
        }).status === 0,
    )
    ignoreCache.set(rel, hit)
  }
  return hit
}

function scanFilePaths(path: string, lines: string[]): Problem[] {
  const problems: Problem[] = []
  lines.forEach((line, i) => {
    for (const ref of repoPathRefs(line)) {
      // Only hold a path to account when its package anchor really exists —
      // otherwise it's a placeholder/example path, not a live repo reference.
      if (
        repoPathExists(anchorOf(ref)) &&
        !repoPathExists(ref) &&
        !isGitIgnored(ref)
      ) {
        problems.push({
          file: path,
          line: i + 1,
          specifier: ref,
          reason: `path does not exist in the repo`,
        })
      }
    }
  })
  return problems
}

// GitHub's heading-anchor algorithm (github-slugger, ASCII subset): lowercase,
// drop html + punctuation (keeping word chars, spaces, hyphens), then spaces →
// hyphens with NO run-collapsing — so a heading with ` / ` yields a double
// hyphen. Matches what the guides link to.
function slugify(heading: string) {
  return heading
    .toLowerCase()
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll(/[^\w\s-]/g, '')
    .trim()
    .replaceAll(/\s/g, '-')
}

// Cache heading-slug sets so a doc linked many times is read once.
const slugCache = new Map<string, Set<string>>()

function headingSlugs(absPath: string): Set<string> {
  const cached = slugCache.get(absPath)
  if (cached) {
    return cached
  }
  const set = new Set<string>()
  const counts = new Map<string, number>()
  const lines = readFileSync(absPath, 'utf8').split('\n')
  const fenced = fencedLines(lines)
  for (const [i, line] of lines.entries()) {
    if (!fenced[i]) {
      const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
      if (m) {
        const base = slugify(m[2]!)
        const n = counts.get(base) ?? 0
        counts.set(base, n + 1)
        // github-slugger appends -1, -2 … to repeated slugs; the first keeps
        // the bare form.
        set.add(n === 0 ? base : `${base}-${n}`)
      }
    }
  }
  slugCache.set(absPath, set)
  return set
}

const MD_EXT = /\.mdx?$/
// GitHub blob links into this repo: capture the repo-relative path (the class
// excludes `#`, `)`, and quotes, so it stops cleanly) and an optional anchor.
const BLOB =
  /github\.com\/GMOD\/jbrowse-components\/blob\/[^/]+\/([A-Za-z0-9_./-]+)(#[A-Za-z0-9._-]+)?/g

function scanBlobAnchors(path: string, lines: string[]): Problem[] {
  const problems: Problem[] = []
  lines.forEach((line, i) => {
    for (const match of line.matchAll(BLOB)) {
      const ref = match[1]!.replace(/[./]+$/, '')
      const anchor = match[2]?.slice(1).toLowerCase()
      if (!repoPathExists(ref)) {
        problems.push({
          file: path,
          line: i + 1,
          specifier: `${ref}${match[2] ?? ''}`,
          reason: `linked repo file does not exist`,
        })
      } else if (
        anchor &&
        MD_EXT.test(ref) &&
        !headingSlugs(join(repoRoot, ref)).has(anchor)
      ) {
        problems.push({
          file: path,
          line: i + 1,
          specifier: `${ref}#${anchor}`,
          reason: `no heading in ${ref} slugifies to "#${anchor}"`,
        })
      }
    }
  })
  return problems
}

// A relative markdown link between two docs in the same tree —
// `[text](reference/FOO.md#some-heading)`, `[text](../ARCHITECTURE.md#x)` — held
// to the same standard as the GitHub blob links above. It is the *same* check
// with a different way of naming the target, and it was the half not covered:
// the agent-docs knowledge base cross-links itself relatively rather than
// through github.com. ARCHITECTURE.md pointed at
// `ARCHITECTURAL_LIMITS.md#ordering-is-the-contract-in-five-places` for as long
// as it took someone to shorten that heading.
//
// Resolved against the linking doc's own directory, and only for targets inside
// the repo. Anything that escapes the tree, or is a URL, is left alone.
const RELATIVE_MD =
  /\]\((\.{0,2}\/?[A-Za-z0-9_./-]*\.mdx?)(#[A-Za-z0-9._-]+)?\)/g

function scanRelativeAnchors(path: string, lines: string[]): Problem[] {
  const problems: Problem[] = []
  const dir = dirname(path)
  lines.forEach((line, i) => {
    for (const match of line.matchAll(RELATIVE_MD)) {
      const target = resolve(dir, match[1]!)
      const anchor = match[2]?.slice(1).toLowerCase()
      const shown = `${match[1]}${match[2] ?? ''}`
      if (!target.startsWith(repoRoot)) {
        continue
      }
      if (!isFile(target)) {
        problems.push({
          file: path,
          line: i + 1,
          specifier: shown,
          reason: `linked doc does not exist`,
        })
      } else if (anchor && !headingSlugs(target).has(anchor)) {
        problems.push({
          file: path,
          line: i + 1,
          specifier: shown,
          reason: `no heading in ${match[1]} slugifies to "#${anchor}"`,
        })
      }
    }
  })
  return problems
}

// A backticked PascalCase token in prose is almost always a symbol claim ("the
// `BaseFeatureWidget` base class"), and it goes stale silently when the symbol
// is renamed. Membership in the source-wide symbol set is a weak but very cheap
// test: it can't tell you the symbol is being described *correctly*, only that
// it still exists somewhere. That is enough to catch renames, which is the
// failure that actually happens.
//
// Scoped to developer_guides, ARCHITECTURE.md, agent-docs/reference/ and every
// CLAUDE.md: the docs that state current API. The tutorials and FAQ are full of
// gene symbols (`CDKN2A`), accession IDs and third-party names, and ideas/ and
// the ADRs record proposed or superseded names (the Accepted ADRs get their own
// past-tense-aware check, scanAcceptedAdr below). A reference doc naming a gone
// symbol on purpose lists it in DOC_ABSENT_ON_PURPOSE; one naming something
// that is not ours lists it in REFERENCE_NOT_OURS.
const SYMBOL_DIRS = [
  join(docsDir, 'developer_guides'),
  join(repoRoot, 'agent-docs', 'reference'),
]
// Two pages whose subject is names that no longer exist: the v5 migration guide
// and the plugin ABI ledger. An allowlist entry per sentence would be the whole
// page, and what they say about live symbols they say through links.
const SYMBOL_EXEMPT_FILES = new Set([
  join(docsDir, 'developer_guides', 'upgrading_v5.md'),
  join(repoRoot, 'agent-docs', 'reference', 'PLUGIN_ABI_STABILITY.md'),
])
const SYMBOL_FILES = new Set([join(repoRoot, 'agent-docs', 'ARCHITECTURE.md')])
// Every CLAUDE.md and skill page is symbol-checked too — see instructionDocs().
const isClaudeDoc = (path: string) =>
  path.endsWith('/CLAUDE.md') || path.includes('/.claude/skills/')
// PascalCase, plus camelCase with an internal capital. The internal capital is
// what keeps this from flagging ordinary backticked prose (`true`, `undefined`,
// `error`) while still catching `renderProps`, `canvasWidthPx`, `isCacheValid`.
//
// The name may close on a backtick OR an open paren, because these docs write a
// method as `foo()` at least as often as `foo` — 153 references in the checked
// scope take the call shape, and requiring the backtick made the checker blind
// to every one of them. That is not hypothetical: the data-fetching guide
// published a method name for the byte gate's while-blocked re-measure that no
// such method has ever had, while REGION_TOO_LARGE.md explained at length why
// that path deliberately doesn't exist, and this check ran over the guide the
// whole time. No allowlist entry was needed to close it — every call-shaped
// reference in scope resolved once that one was fixed.
//
// A source comment naming a dead symbol used to whitelist it in every doc,
// repo-wide and invisibly, since `collectSymbols` read whole files — so this
// file could not even spell the name of the method that prompted the fix.
// `codeOf` closed that, and with it the reason the same test could never be
// pointed at source comments: they are no longer their own evidence.
// `DOC_ABSENT_ON_PURPOSE` remains the supported way for a doc to name something
// gone; source now needs no equivalent, because a comment that names a dead
// symbol is exactly what a future extension of this check would want to catch.
//
// The third alternative is CONST_CASE, which the first two cannot reach: an
// underscore is in neither character class, so every module constant a doc
// named was exempt by accident. That is the half the limits register needed
// most — it capped context recovery at a `MAX_CONTEXT_RECOVER_ATTEMPTS` that
// has never existed (the budget is `MAX_RECOVERIES`, and windowed), and gave a
// response deadline as `RESPONSE_TIMEOUT_MS`, which is real but lives in
// `@gmod/range-cache-filehandle`. Both read as precise, because a constant in
// backticks does. Spelling them here used to re-exempt them repo-wide, which is
// what `codeOf` (codeOf.ts) fixed.
const TICKED_SYMBOL =
  /`([A-Z][A-Za-z0-9]{4,}|[a-z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)[`(]/g
// Three placeholder conventions, all standing in for a name the reader
// supplies: `My*` in the guides (`MyAdapterConfig`, `MyPlugin`), `Xxx` as an
// infix in the architecture spec, where a rule holds across a family of
// per-plugin symbols (`GpuXxxRenderer`, `drawXxxToCtx`, `XxxSvgBody`), and a
// leading `X` in the root CLAUDE.md (`XSelf`).
const PLACEHOLDER = /^My[A-Z]|Xxx|^X[A-Z][a-z]/
// Symbols a doc names in order to say they are *gone* or must not be written.
// Their absence from the tree is the claim, so absence must not fail the check.
// Keep each entry pinned to the sentence that needs it — if that sentence goes,
// so does the entry.
const DOC_ABSENT_ON_PURPOSE = new Set([
  // reference/FETCH_KEYS.md §"Theme-derived render inputs are session getters": the
  // volatile-plus-useEffect shape it rules out, contrasted with the getter.
  'setColorPalette',
  // adr-068, which names the two halves of the dockview seam it removed: the
  // suppression flag that was unenforceable, and the layout-echo comparison.
  'withSuppressedPanelRemoval',
  'layoutsEqual',
])

// Symbols belonging to a DEPENDENCY, named because our behaviour turns on
// theirs. Absent from our tree by definition, and unlike DOC_ABSENT_ON_PURPOSE
// the claim is that they exist — just not here. Kept separate so the two
// reasons stay legible: an entry moving between the sets would mean something
// quite different.
//
// Deliberately small. A doc naming an upstream symbol is usually better off
// quoting the behaviour than the identifier; the ones here are cases where the
// identifier is the evidence, because a reader checking the claim has to find
// it in node_modules.
const DOC_THIRD_PARTY = new Set([
  // adr rejected-idea entry: a rolldown config key, named
  // because that entry records what happened when the lever was pulled (104 KB
  // a page worse) so nobody pulls it again. Naming the option is the whole
  // point of the note, and it is not ours to define.
  'advancedChunks',
  // ARCHITECTURAL_LIMITS.md §"A canvas past the backing-store caps draws at reduced resolution": the DOMException the browser throws, quoted because the guard
  // exists to keep it from being thrown. The name is the browser's.
  'InvalidStateError',
  // website/scripts/CLAUDE.md: the esbuild option behind tsx that breaks
  // page.evaluate'd functions.
  'keepNames',
])

// Names in agent-docs/reference/ that are not identifiers in our source: a
// dependency's, the platform's, a tool's, or a file name. The value says whose.
const REFERENCE_NOT_OURS: Record<string, string> = {
  ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX: 'Node error code',
  ELECTRON_OVERRIDE_DIST_PATH: 'Electron environment variable',
  webpackChunkName: 'webpack magic comment',
  allFunctionsCalledOnLoad: 'V8 compile-hint magic comment',
  JEST_IMAGE_SNAPSHOT_TRACK_OBSOLETE:
    'jest-image-snapshot environment variable',
  HttpVersion: 'AWS CloudFront config key (HOSTING.md)',
  CachePolicyId: 'AWS CloudFront config key (HOSTING.md)',
  E12EBG02P68TDO: 'CloudFront distribution id (HOSTING.md)',
  ERR_CERT_COMMON_NAME_INVALID: 'Chrome net error (HOSTING.md)',
  POOL_MIN_DECOMPRESSED_BYTES: '@gmod/bgzf-filehandle constant',
  Uint32: 'the JS typed-array element type',
  CustomC: "MST's creation-type parameter",
  TS2307: 'TypeScript diagnostic code',
  schemaTests: 'a jbrowse-web test directory, not a symbol',
  publicApi: 'the publicApi.test.ts file name, not a symbol',
}

// Build output, which must not contribute symbols. `esm/` holds a `.d.ts` per
// module and so matched the old `.tsx?$` filter: a symbol deleted from `src/`
// went on "existing" in a stale local build, and — since these are gitignored —
// CI, which has no build at all, disagreed with the developer's machine about
// whether a doc reference resolved. The set is now a pure function of `src/`.
//
// `bundle/` joins the list for that same reason and was missed: jbrowse-cli
// ships one 1.6MB minified file, gitignored like the rest, and walking it put
// 2074 names out of express, iconv-lite and the rest of its dependency closure
// into the set — so `sendFile` or `parseKeys` in a doc resolved on a machine
// that had built the CLI, and nowhere else.
const BUILD_DIRS = new Set([
  'node_modules',
  'dist',
  'esm',
  'cjs',
  'build',
  'bundle',
])

function collectSymbols() {
  const set = new Set<string>()
  // Not just .ts/.tsx. A doc naming a shader entry point (`screenToClip`,
  // `bpToLinear` — the architecture spec's shader section invites exactly that)
  // or a build/probe script's export would otherwise be reported as a dead
  // symbol claim, which reads as a checker bug and gets the line deleted rather
  // than the name fixed. The set only ever answers "does this exist anywhere",
  // so a wider net over real sources costs nothing but the read.
  const isSource = (name: string) =>
    /\.(tsx?|jsx?|mjs|cjs|slang|sh|py)$/.test(name)
  const add = (file: string) => {
    // Must stay in step with TICKED_SYMBOL, CONST_CASE alternative included.
    // The two regexes are one test read from both ends: widening only the doc
    // side asks about names this side never collected, which reported 61 live
    // constants as dead the first time it was tried.
    for (const m of codeOf(readFileSync(file, 'utf8')).matchAll(
      /\b(?:[A-Z][A-Za-z0-9]{4,}|[a-z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+)\b/g,
    )) {
      set.add(m[0])
    }
  }
  // `scripts` and `website/scripts` are in here for the same reason as the root
  // config below: a doc naming a generator's marker (`GOTCHA`) or a build
  // script's export is making a real reference, and the tooling is simply not
  // under a workspace directory.
  for (const base of [
    'packages',
    'plugins',
    'products',
    'example-plugins',
    'scripts',
    'website/scripts',
  ]) {
    for (const file of walkFiles(join(repoRoot, base), isSource, BUILD_DIRS)) {
      add(file)
    }
  }
  // Repo-root tooling config, non-recursively. A doc that tells you to add an
  // entry to `jest.config.js` names its keys (`testMatch`,
  // `collectCoverageFrom`), and those are real references — they just don't
  // live under a workspace directory. Without this the check calls them dead
  // and the honest fix looks like deleting the sentence.
  for (const name of readdirSync(repoRoot)) {
    if (isSource(name) || name.endsWith('.json')) {
      const file = join(repoRoot, name)
      if (isFile(file)) {
        add(file)
      }
    }
  }
  return set
}

let symbolCache: Set<string> | undefined

function scanSymbols(path: string, lines: string[]): Problem[] {
  if (SYMBOL_EXEMPT_FILES.has(path)) {
    return []
  }
  if (
    !SYMBOL_DIRS.some(d => path.startsWith(d)) &&
    !SYMBOL_FILES.has(path) &&
    !isClaudeDoc(path)
  ) {
    return []
  }
  return unresolvedSymbols(path, lines)
}

function unresolvedSymbols(path: string, lines: string[]): Problem[] {
  symbolCache ??= collectSymbols()
  const problems: Problem[] = []
  const fenced = fencedLines(lines)
  lines.forEach((line, i) => {
    if (!fenced[i]) {
      for (const match of line.matchAll(TICKED_SYMBOL)) {
        const id = match[1]!
        if (
          !PLACEHOLDER.test(id) &&
          !DOC_ABSENT_ON_PURPOSE.has(id) &&
          !DOC_THIRD_PARTY.has(id) &&
          !(
            id in REFERENCE_NOT_OURS && path.includes('/agent-docs/reference/')
          ) &&
          !symbolCache!.has(id)
        ) {
          problems.push({
            file: path,
            line: i + 1,
            specifier: id,
            reason: `no such identifier in the source tree`,
          })
        }
      }
    }
  })
  return problems
}

// A source comment or doc that cites a section by quoted title —
// `ARCHITECTURAL_LIMITS.md §"Ordering is the contract"` — is a link with no
// link syntax, so checks 2 and 3 never see it and CI never notices when the
// heading is reworded. This is the one reference direction that was entirely
// unguarded, and it drifted: `assertDisplayContract.ts` cited "…, in four
// places" against a heading that had since said five, over a list of six.
//
// Numbers in a heading are the common way this happens, which is why the
// convention is now to keep a count out of any heading a citation can name.
// What counts as a citable target, and how loosely it is matched, is
// `citableTargets` / `normalizeHeading` in docReferenceMatching.ts.
const headingTextCache = new Map<string, string[] | undefined>()

function headingTexts(absPath: string) {
  if (!headingTextCache.has(absPath)) {
    let texts: string[] | undefined
    try {
      texts = citableTargets(readFileSync(absPath, 'utf8'))
    } catch {
      texts = undefined // unreadable / missing — reported by the caller
    }
    headingTextCache.set(absPath, texts)
  }
  return headingTextCache.get(absPath)
}

// Resolve the doc a citation names, against the three roots a citation is
// actually written from: the repo, the citing file's own directory, and
// agent-docs. Only the first was tried, which meant a citation resolved or not
// by where its author was standing — `../reference/CROSS_BACKEND_GATE.md` from
// a `todo/` entry and `reference/GPU.md` from a sibling reference doc
// are both ordinary cross-links there, and neither is a repo path.
//
// A bare `CLAUDE.md` is the nearest one at or above the citing file (that is
// what a sibling-doc reference means); any other bare basename is looked up in
// agent-docs and then in the site guides, both of which are cited that way.
function resolveCitedDoc(ref: string, fromFile: string) {
  if (ref.includes('/')) {
    for (const abs of [
      join(repoRoot, ref),
      join(dirname(fromFile), ref),
      join(agentDocsDir, ref),
    ]) {
      if (isFile(abs)) {
        return abs
      }
    }
    return undefined
  }
  if (ref === 'CLAUDE.md') {
    for (let dir = fromFile; dir.includes('/');) {
      dir = dir.slice(0, dir.lastIndexOf('/'))
      const abs = join(dir, 'CLAUDE.md')
      if (isFile(abs)) {
        return abs
      }
      if (dir === repoRoot) {
        break
      }
    }
    return undefined
  }
  // Ambiguity is reported, not resolved by picking one. `hic_track.md` names two
  // real files — a user guide and a config guide — and taking the first meant
  // the heading test ran against a doc the author never cited, so a citation of
  // a heading that exists was reported as naming one that does not.
  const found = [
    ...walkFiles(agentDocsDir, name => name === ref),
    ...walkFiles(docsDir, name => name === ref),
  ]
  return found.length > 1 ? found : found[0]
}

// A slashed citation that resolves nowhere is only OURS to report when it looks
// like a path in this repo. `check-quoted-figures.ts` cites
// `bgzf-filehandle/docs/optimizations.md` — a doc in a sibling checkout, and the
// right thing to cite — and the anchor is what tells the two apart, exactly as
// `repoPathRefs` uses it for prose paths. A relative ref is local by
// construction; a bare basename never reaches this.
const CITE_ROOTS = new Set([
  'packages',
  'plugins',
  'products',
  'example-plugins',
  'component_tests',
  'agent-docs',
  'website',
  'scripts',
  'test_data',
])
const citesThisRepo = (ref: string) =>
  ref.startsWith('.') || CITE_ROOTS.has(ref.split('/')[0]!)

function scanSectionCites(path: string, lines: string[]): Problem[] {
  const problems: Problem[] = []
  lines.forEach((line, i) => {
    for (const { ref, title } of sectionCites(citationText(lines, i))) {
      const doc = resolveCitedDoc(ref, path)
      if (!doc && ref.includes('/') && !citesThisRepo(ref)) {
        continue
      }
      const problem = (reason: string) => {
        problems.push({
          file: path,
          line: i + 1,
          specifier: `${ref} §"${title}"`,
          reason,
        })
      }
      if (Array.isArray(doc)) {
        problem(
          `"${ref}" names ${doc.length} files — qualify it with a directory: ${doc
            .map(f => docRelative(f))
            .join(', ')}`,
        )
        continue
      }
      const texts = doc && headingTexts(doc)
      if (!texts) {
        problem(`cannot resolve the cited doc "${ref}"`)
      } else {
        const want = normalizeHeading(title)
        if (!texts.some(h => h.startsWith(want))) {
          problem(`no heading in ${ref} starts with "${title}"`)
        }
      }
    }
  })
  return problems
}

function isAutogen(file: string) {
  // Only website/docs has autogenerated subtrees; agent-docs is all hand-written.
  return (
    file.startsWith(docsDir) &&
    AUTOGEN_DIRS.has(docRelative(file).split('/')[0]!)
  )
}

// Point-in-time docs describe a proposed or historical layout rather than the
// current tree, so their paths/imports aren't held to resolve: RFCs / idea
// dumps / plans (forward-looking, proposed layouts) and ADRs (a decision as of
// when it was written — often pre-migration; rewriting one to chase moved code
// would falsify the record). Only docs describing the code as it stands today
// are checked.
function isPointInTimeDoc(file: string) {
  const name = file.slice(file.lastIndexOf('/') + 1)
  return (
    file.includes('/architecture-decision-records/') ||
    name.startsWith('RFC-') ||
    // was `name === 'OTHER_IDEAS.md'` until that file was exploded into one doc
    // per proposal; the exemption follows the directory
    file.includes('/agent-docs/ideas/') ||
    name.endsWith('_PLAN.md')
  )
}

// Every tracked CLAUDE.md outside the two doc trees, and every tracked skill
// page. They are loaded into an agent's context by being in the directory or by
// a trigger rather than opened deliberately, so a stale name in one misleads
// every session that touches it. Listed from git so a new one is covered by
// existing, and so a nested worktree's copies are not.
function instructionDocs() {
  const listed = spawnSync(
    'git',
    ['ls-files', '--', '*CLAUDE.md', '.claude/skills/*.md'],
    { cwd: repoRoot, encoding: 'utf8' },
  ).stdout
  return listed
    .split('\n')
    .filter(Boolean)
    .map(rel => join(repoRoot, rel))
    .filter(
      f => isFile(f) && !f.startsWith(docsDir) && !f.startsWith(agentDocsDir),
    )
}

// An Accepted ADR is a decision still in force, so a path or symbol it names
// in the present tense is a claim about the tree. A line that says what used to
// be (the past-tense markers below) is the record and is left alone; every
// other line is held to the same path and symbol checks as reference/. Known
// hits that predate the check sit in adrClaimsBaseline.json, which fails on a
// new hit and on an entry that no longer hits.
const adrDir = join(agentDocsDir, 'architecture-decision-records')
const PAST_TENSE =
  /\b(?:was|were|gone|removed|replaced|renamed|deleted|merged|folded|used to|no longer|before|formerly|retired|dropped)\b/i

function isAcceptedAdr(file: string) {
  return (
    file.startsWith(adrDir) &&
    /\/adr-\d+-/.test(file) &&
    /^status:\s*Accepted\s*$/m.test(readFileSync(file, 'utf8'))
  )
}

function scanAcceptedAdr(file: string) {
  const lines = readFileSync(file, 'utf8')
    .split('\n')
    .map(l => (PAST_TENSE.test(l) ? '' : l))
  return [...scanFilePaths(file, lines), ...unresolvedSymbols(file, lines)]
}

// Keyed by ADR file and name, not line, so an edit above a known hit does not
// move it. A count, since one ADR may name the same gone symbol twice.
const adrBaselinePath = join(repoRoot, 'website/scripts/adrClaimsBaseline.json')
const adrClaims: Problem[] = []

function adrClaimCounts(found: Problem[]) {
  const counts: Record<string, Record<string, number>> = {}
  for (const p of found) {
    const adr = p.file.slice(p.file.lastIndexOf('/') + 1)
    counts[adr] ??= {}
    counts[adr][p.specifier] = (counts[adr][p.specifier] ?? 0) + 1
  }
  return counts
}

function adrBaselineProblems(): Problem[] {
  const found = adrClaimCounts(adrClaims)
  if (process.argv.includes('--write-adr-baseline')) {
    const sorted = Object.fromEntries(
      Object.keys(found)
        .sort((a, b) => a.localeCompare(b, 'en'))
        .map(adr => [
          adr,
          Object.fromEntries(
            Object.entries(found[adr]!).sort(([a], [b]) =>
              a.localeCompare(b, 'en'),
            ),
          ),
        ]),
    )
    writeFileSync(adrBaselinePath, `${JSON.stringify(sorted, null, 2)}\n`)
    return []
  }
  const baseline = JSON.parse(readFileSync(adrBaselinePath, 'utf8')) as Record<
    string,
    Record<string, number>
  >
  const out: Problem[] = []
  for (const p of adrClaims) {
    const adr = p.file.slice(p.file.lastIndexOf('/') + 1)
    if ((found[adr]![p.specifier] ?? 0) > (baseline[adr]?.[p.specifier] ?? 0)) {
      out.push({
        ...p,
        reason: `${p.reason} (an Accepted ADR, present tense: fix the name, or say it is gone)`,
      })
    }
  }
  for (const [adr, names] of Object.entries(baseline)) {
    for (const [name, n] of Object.entries(names)) {
      if ((found[adr]?.[name] ?? 0) < n) {
        out.push({
          file: join(adrDir, adr),
          line: 0,
          specifier: name,
          reason: `fixed, so drop it from website/scripts/adrClaimsBaseline.json (or rerun with --write-adr-baseline)`,
        })
      }
    }
  }
  return out
}

// Read each doc once; imports are checked everywhere, prose paths only in
// hand-written guides (autogen dirs embed GitHub blob URLs, not repo paths).
const isDoc = (name: string) => /\.mdx?$/.test(name)
const problems = [
  ...walkFiles(docsDir, isDoc),
  ...walkFiles(agentDocsDir, isDoc),
  ...instructionDocs(),
].flatMap(file => {
  if (isAcceptedAdr(file)) {
    adrClaims.push(...scanAcceptedAdr(file))
    return []
  }
  if (isPointInTimeDoc(file)) {
    return []
  }
  const lines = readFileSync(file, 'utf8').split('\n')
  return [
    ...scanImports(file, lines),
    ...(isAutogen(file)
      ? []
      : [
          ...scanImportedNames(file, lines.join('\n')),
          ...scanFilePaths(file, lines),
          ...scanBlobAnchors(file, lines),
          ...scanRelativeAnchors(file, lines),
          ...scanSymbols(file, lines),
          ...scanSectionCites(file, lines),
        ]),
  ]
})

// Section citations are the one reference that points *from* the code *into*
// the docs, so this walk is over source rather than over docs. Cheap: the same
// tree collectSymbols already reads, and only files containing `§` are parsed.
// `esm/` and `dist/` are build output — they carry a stale copy of every
// comment until the next build, so checking them reports the previous edit.
//
// Same roots and the same net as collectSymbols, for the same stated reason: a
// citation in `eslint.config.mjs`, `scripts/` or `website/scripts/` is as real
// as one in a plugin, and the tooling is simply not under a workspace
// directory. The narrower `packages|plugins|products` × `.tsx?` version missed
// eight of them — including three in eslint.config.mjs pointing at an
// "SVG export pipeline" heading that has said "SVG export" for some time, and
// one in a generated file's source citing "The three readiness axes" against a
// heading that says two. `.py` is here because a pipeline script cites the
// graph reference; the parse is a substring test, so the language is irrelevant.
// BUILD_DIRS, not just the `/esm/`+`/dist/` test the narrow version used: with
// `.tsx?` only, a `node_modules` bundle could never match, so widening the
// extensions is what made the directory reachable. A storybook cache under
// products/ ships a bundled copy of a plugin's source comments, citation and
// all — reported against a `CLAUDE.md` that resolves to the wrong package.
const isSource = (name: string) =>
  /\.(tsx?|jsx?|mjs|cjs|py|sh|slang)$/.test(name)
const isBuildOutput = (file: string) =>
  file.includes('/esm/') || file.includes('/dist/')
// Every citation names a `.md`, so that is the cheap pre-filter. It used to be
// `§`, which is the pre-filter for ONE of the three separators — a source
// comment citing a doc with a comma was skipped here before `scanSectionCites`
// ever saw it, so widening the grammar alone changed nothing for the four in
// `plugins/` that cite a backlog item that has since moved.
const mayCite = (text: string) => text.includes('.md')
for (const base of [
  'packages',
  'plugins',
  'products',
  'example-plugins',
  'scripts',
  'website/scripts',
]) {
  for (const file of walkFiles(join(repoRoot, base), isSource, BUILD_DIRS)) {
    if (isBuildOutput(file)) {
      continue
    }
    const text = readFileSync(file, 'utf8')
    if (mayCite(text)) {
      problems.push(...scanSectionCites(file, text.split('\n')))
    }
  }
}
// Repo-root tooling config, non-recursively — the citation twin of the root
// scan collectSymbols does. `eslint.config.mjs` carries three citations in
// rule messages, which is the most read-by-a-human place one can be.
for (const name of readdirSync(repoRoot)) {
  const file = join(repoRoot, name)
  if (isSource(name) && isFile(file)) {
    const text = readFileSync(file, 'utf8')
    if (mayCite(text)) {
      problems.push(...scanSectionCites(file, text.split('\n')))
    }
  }
}

problems.push(...adrBaselineProblems())

const errorLines: string[] = []
if (problems.length > 0) {
  errorLines.push(`Found ${problems.length} broken reference(s) in docs:\n`)
  for (const p of problems) {
    const rel = p.file.slice(repoRoot.length + 1)
    errorLines.push(
      `  ${rel}:${p.line}`,
      `    ${p.specifier}`,
      `    → ${p.reason}\n`,
    )
  }
}
reportProblems(
  errorLines,
  'All @jbrowse imports and repo paths in docs resolve.',
)
