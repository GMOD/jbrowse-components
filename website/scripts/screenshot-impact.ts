import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  defaultDisplay,
  lookupTrack,
  viewTrackEntries,
} from '../src/lib/spec-recipe/configs.ts'
import {
  decodeSpecUrl,
  specDisplayType,
  specTrackId,
} from '../src/lib/spec-recipe/decode.ts'
import { specs } from './screenshot-specs.ts'

import type { DecodedSpec } from '../src/lib/spec-recipe/decode.ts'
import type { ScreenshotSpec } from './screenshot-spec-types.ts'

// Which screenshot specs can a set of changed files possibly have moved?
//
// The obvious answer — walk the import graph from the changed file to the specs
// that reach it — is worthless here: every browser spec loads the same
// jbrowse-web bundle, which imports all 32 plugins, so reachability says
// "everything" for almost any change. The usable signal is not what a spec
// IMPORTS, it is what it DECLARES IT RENDERS: a spec's session is JSON in its
// own URL, naming the view / track / display / adapter types it puts on screen.
//
// So impact is computed in one direction:
//
//   changed file
//     -> owning workspace package        (path prefix)
//     -> packages that depend on it      (reverse dependency closure)
//     -> plugins in that closure
//     -> pluggable-element type names those plugins own  (directory names
//        under plugins/<x>/src, which is how this repo lays them out)
//     -> specs whose session names any of those types
//
// The closure step is what makes the wide cases fall out for free instead of
// needing a hand-kept "these are core" list: @jbrowse/core is depended on by all
// 32 plugins, so a core change selects every spec by the same rule that makes a
// wiggle-core change select the 14 plugins that use it.
//
// This is an APPROXIMATION and is meant to be used as one. It answers "which
// specs are worth re-rendering right now", not "which specs are still correct";
// the unfiltered sweep answers that. A spec whose types could not be read
// (SpecFingerprint.unresolved) is always selected rather than guessed at.

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..', '..')
// relative `?config=` paths are served out of the jbrowse-web instance's own
// directory, the same root createTestServer hands the capture
const webRoot = path.join(repoRoot, 'products', 'jbrowse-web')

// `?config=https://jbrowse.org/demos/<n>/config.json` back to the repo file it
// was deployed from. Without this the ~40 specs on a hosted demo config have no
// readable track list and have to be treated as always-affected; with it they
// narrow like any local one. demos/ IS the source of truth for what is hosted
// (scripts/deploy-demo.sh publishes it), so this cannot go stale the way a
// fetched cache would, and it keeps the network out of a question that should be
// answerable offline.
export function localConfigPath(
  config: string,
): { root: string; rel: string } | undefined {
  const demo = /^https?:\/\/jbrowse\.org\/demos\/([^/]+)\/config\.json$/.exec(
    config,
  )
  if (demo) {
    const rel = `demos/${demo[1]}/config.json`
    return fs.existsSync(path.join(repoRoot, rel))
      ? { root: repoRoot, rel }
      : undefined
  }
  return config.startsWith('http') ? undefined : { root: webRoot, rel: config }
}

// Workspace packages that are only reachable from the app shell, never from a
// plugin, so the closure below yields no plugins and no types. They still draw
// every figure's chrome, so they mean "everything".
const APP_SHELL_PACKAGES = new Set([
  '@jbrowse/web',
  '@jbrowse/app-core',
  '@jbrowse/product-core',
])

// The products that draw a spec mode of their own, outside the app: a change in
// one, or in a package it depends on, selects that mode's specs.
const MODE_PRODUCTS = new Map<string, ScreenshotSpec['mode']>([
  ['@jbrowse/img', 'cli'],
  ['@jbrowse/react-linear-genome-view2', 'embedded'],
])

export type Selection =
  | { kind: 'all'; reasons: string[] }
  | { kind: 'none'; reasons: string[] }
  | { kind: 'some'; names: Set<string>; reasons: string[] }

// ---------------------------------------------------------------------------
// workspace graph
// ---------------------------------------------------------------------------

interface WorkspacePackage {
  name: string
  dir: string // repo-relative
  deps: string[] // workspace deps only
}

function readWorkspace(): Map<string, WorkspacePackage> {
  const out = new Map<string, WorkspacePackage>()
  for (const group of ['packages', 'plugins', 'products']) {
    const groupDir = path.join(repoRoot, group)
    if (!fs.existsSync(groupDir)) {
      continue
    }
    for (const entry of fs.readdirSync(groupDir)) {
      const pkgPath = path.join(groupDir, entry, 'package.json')
      if (!fs.existsSync(pkgPath)) {
        continue
      }
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
        name?: string
        dependencies?: Record<string, string>
        peerDependencies?: Record<string, string>
      }
      if (!pkg.name) {
        continue
      }
      out.set(pkg.name, {
        name: pkg.name,
        dir: `${group}/${entry}`,
        deps: Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies }),
      })
    }
  }
  // Resolve deps to workspace members only, after every member is known — a
  // package.json lists third-party deps in the same object.
  for (const pkg of out.values()) {
    pkg.deps = pkg.deps.filter(d => out.has(d))
  }
  return out
}

// Every workspace package that transitively depends on `name`, including itself.
function dependentsOf(
  workspace: Map<string, WorkspacePackage>,
  name: string,
): Set<string> {
  const out = new Set([name])
  let grew = true
  while (grew) {
    grew = false
    for (const pkg of workspace.values()) {
      if (!out.has(pkg.name) && pkg.deps.some(d => out.has(d))) {
        out.add(pkg.name)
        grew = true
      }
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// which pluggable-element type names does each plugin own
// ---------------------------------------------------------------------------

// A plugin lays each pluggable element out in its own directory named for the
// registered type (plugins/alignments/src/BamAdapter, plugins/wiggle/src/
// LinearWiggleDisplay, ...), so the filesystem IS the registry. Reading it
// beats grepping for `name: '<T>'` (which hits test files first) and beats
// booting a PluginManager in node (the plugins are .tsx, which node's type
// stripping won't parse). Types this misses are the ones no directory is named
// for; they simply never match a spec, and the plugin-level fallback covers the
// file that defines them.
function typesOwnedBy(pluginDirs: string[]): Set<string> {
  const out = new Set<string>()
  for (const dir of pluginDirs) {
    const srcDir = path.join(repoRoot, dir, 'src')
    if (!fs.existsSync(srcDir)) {
      continue
    }
    for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
      // capitalized directory: the naming convention for a pluggable element.
      // Lowercase ones (shared/, util/) are support code, and a change in them
      // resolves to the whole plugin rather than to one type.
      if (entry.isDirectory() && /^[A-Z]/.test(entry.name)) {
        out.add(entry.name)
      }
    }
  }
  return out
}

// Every type name any in-repo plugin or package could register. Used to filter a
// session's `type` fields down to registered types: a session is full of other
// `type` keys (a feature's `type:'gene'`, a color's `type`,
// `mateAssembly`) that name no plugin and would otherwise be noise.
function allKnownTypes(workspace: Map<string, WorkspacePackage>): Set<string> {
  return typesOwnedBy(
    [...workspace.values()]
      .map(p => p.dir)
      .filter(d => d.startsWith('plugins/')),
  )
}

// ---------------------------------------------------------------------------
// spec fingerprints
// ---------------------------------------------------------------------------

interface SpecFingerprint {
  name: string
  mode: ScreenshotSpec['mode']
  // registered type names this spec's sessions (and their resolved config
  // tracks) put on screen
  types: Set<string>
  // repo-relative paths of the `?config=` files it loads, of those this repo
  // ships, and of the data files those configs name
  files: Set<string>
  // the type set is known to be incomplete, so the spec is always affected
  unresolved: boolean
  // spec drives the UI with actions/stages, so it also renders chrome its
  // session never names
  hasActions: boolean
}

function configOf(url: string) {
  const config = new URLSearchParams(url.slice(url.indexOf('?') + 1)).get(
    'config',
  )
  return config && config !== 'none' ? config : undefined
}

// The display each track entry opens as, named or the app's default: a spec
// that leaves the choice to the app names no display type in its session.
function openedDisplays({ config, spec }: DecodedSpec) {
  return viewTrackEntries(spec.views).flatMap(({ entry, viewType }) => {
    const opened =
      specDisplayType(entry) ??
      (viewType
        ? defaultDisplay(
            lookupTrack(config, specTrackId(entry), spec.sessionTracks),
            viewType,
          )
        : undefined)
    return opened ? [opened] : []
  })
}

function walk(
  node: unknown,
  onType: (t: string) => void,
  onTrackRef: (id: string) => void,
) {
  if (Array.isArray(node)) {
    for (const v of node) {
      walk(v, onType, onTrackRef)
    }
  } else if (node && typeof node === 'object') {
    const rec = node as Record<string, unknown>
    if (typeof rec.type === 'string') {
      onType(rec.type)
    }
    // `tracks: ['volvox_cram_alignments']` — a bare id, whose types live in the
    // config file rather than in the session
    if (Array.isArray(rec.tracks)) {
      for (const t of rec.tracks) {
        if (typeof t === 'string') {
          onTrackRef(t)
        }
      }
    }
    for (const v of Object.values(rec)) {
      walk(v, onType, onTrackRef)
    }
  }
}

interface ConfigIndex {
  // trackId -> the type names that track puts on screen
  tracks: Map<string, string[]>
  // repo-relative paths of the local files the config names
  data: string[]
}

// `test_data/` is how git spells the directory jbrowse-web links to, and how a
// spec's `?config=` spells it too.
function indexConfig(root: string, rel: string): ConfigIndex {
  const out = new Map<string, string[]>()
  const data: string[] = []
  const text = fs.readFileSync(path.join(root, rel), 'utf8')
  // a location's `uri`, and the plugins' `walksUri` and the like
  const parsed = JSON.parse(text, (key, value: unknown) => {
    if (
      /uri$/i.test(key) &&
      typeof value === 'string' &&
      !/^[a-z]+:/i.test(value)
    ) {
      data.push(path.join(path.dirname(rel), value))
    }
    return value
  }) as {
    tracks?: Record<string, unknown>[]
    assemblies?: { sequence?: Record<string, unknown> }[]
  }
  const add = (track: Record<string, unknown>) => {
    const id = track.trackId
    if (typeof id !== 'string') {
      return
    }
    const types: string[] = []
    walk(
      track,
      t => types.push(t),
      () => {},
    )
    out.set(id, types)
  }
  for (const track of parsed.tracks ?? []) {
    add(track)
  }
  // An assembly's sequence track is a track a session can name (`volvox_refseq`)
  // but it lives under assemblies[].sequence rather than in tracks[]. Without it
  // every reference-sequence figure looked like a spec naming a track its config
  // does not have, i.e. unresolved, i.e. always re-rendered.
  for (const assembly of parsed.assemblies ?? []) {
    if (assembly.sequence) {
      add(assembly.sequence)
    }
  }
  return { tracks: out, data }
}

function buildFingerprints(): SpecFingerprint[] {
  const workspace = readWorkspace()
  const known = allKnownTypes(workspace)
  const configCache = new Map<string, ConfigIndex | undefined>()

  const readConfig = (root: string, rel: string) => {
    if (!configCache.has(rel)) {
      try {
        configCache.set(rel, indexConfig(root, rel))
      } catch {
        configCache.set(rel, undefined)
      }
    }
    return configCache.get(rel)
  }

  return specs.map(spec => {
    const types = new Set<string>()
    const files = new Set<string>()
    let unresolved = false

    // One session's types, and those of the config tracks it names by id.
    const addSession = (
      session: unknown,
      index: Map<string, string[]> | undefined,
    ) => {
      walk(
        session,
        t => types.add(t),
        id => {
          const resolved = index?.get(id)
          if (resolved) {
            for (const t of resolved) {
              types.add(t)
            }
          } else {
            unresolved = true
          }
        },
      )
    }

    if (spec.mode === 'url') {
      const stageUrls = (spec.stages ?? []).flatMap(s => (s.url ? [s.url] : []))
      for (const url of [spec.url, ...stageUrls]) {
        const config = configOf(url)
        const local = config ? localConfigPath(config) : undefined
        const index = local ? readConfig(local.root, local.rel) : undefined
        for (const file of local ? [local.rel, ...(index?.data ?? [])] : []) {
          files.add(file)
        }
        const decoded = decodeSpecUrl(url)
        if (decoded) {
          addSession(decoded.spec, index?.tracks)
          for (const t of openedDisplays(decoded)) {
            types.add(t)
          }
        } else {
          // a landing page, a config the app fails to load, or a session that
          // is not a spec: no type set to narrow by
          unresolved = true
        }
      }
    } else if (spec.mode === 'embedded') {
      addSession(spec.viewState, undefined)
    } else if (spec.mode === 'cli') {
      // jb2export renders from CLI args, so there is no session to narrow by
      unresolved = true
    }

    const hasActions =
      spec.mode === 'url' &&
      ((spec.actions?.length ?? 0) > 0 || (spec.stages?.length ?? 0) > 0)
    const registered = new Set([...types].filter(t => known.has(t)))

    return {
      name: spec.name,
      mode: spec.mode,
      types: registered,
      files,
      hasActions,
      // Two kinds of spec draw something their session does not name: one that
      // resolved to no in-repo type at all (an import form, the assembly
      // manager, an out-of-repo plugin), and one whose session is bare views
      // that its clicks then open tracks in. compose specs own no session;
      // screenshot-select.ts pulls one in with its parts.
      unresolved:
        unresolved ||
        (spec.mode !== 'compose' && registered.size === 0) ||
        (hasActions && [...registered].every(t => t.endsWith('View'))),
    }
  })
}

// ---------------------------------------------------------------------------
// spec-file ownership: which website/scripts/specs/*.ts exports which spec
// ---------------------------------------------------------------------------

// The most common change by far is to a spec file itself, and that case needs no
// heuristic at all: import the module and read the names it exports. A spec this
// can't attribute just doesn't get the shortcut and falls through to the other
// rules — which is why a spec belongs in specs/, not in the helpers barrel. The
// jb2export CLI specs used to live in screenshot-spec-helpers.ts, and every edit
// to one of them matched the `website/scripts/screenshot-` global trigger and
// re-rendered all ~355 figures instead of the ~25 it could have moved.
//
// Any array export whose entries look like specs counts, so a module can split
// its list in two (specs/jbrowse-img.ts keeps its `CliSpec[]` separate from its
// one composed figure) without falling off this map.
//
// A spec claimed by two modules goes to the one exporting FEWER of them, which
// is the rule for a BARREL — a module that re-exports another's list. Ownership
// used to be last-writer-wins over `readdirSync` order, so a barrel took every
// name from the modules it re-exports purely because its filename sorted later,
// and the modules that actually hold the specs then owned nothing. That failure
// is silent AND inverted: `--affected` answers `none` for an edit to the file
// the specs are written in, so the sweep renders nothing and reports success.
// Counting is deterministic where readdir order is not, and a barrel is by
// construction the union of what it re-exports.
export async function specFileOwners(): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const exported = new Map<string, number>()
  const specsDir = path.join(__dirname, 'specs')
  for (const file of fs.readdirSync(specsDir)) {
    if (!file.endsWith('.ts')) {
      continue
    }
    const mod = (await import(path.join(specsDir, file))) as Record<
      string,
      unknown
    >
    const rel = `website/scripts/specs/${file}`
    const names = Object.values(mod)
      .filter(value => Array.isArray(value))
      .flat()
      .filter(
        (entry): entry is ScreenshotSpec =>
          !!entry &&
          typeof entry === 'object' &&
          typeof (entry as ScreenshotSpec).name === 'string' &&
          typeof (entry as ScreenshotSpec).mode === 'string',
      )
      .map(spec => spec.name)
    exported.set(rel, names.length)
    for (const name of names) {
      const held = out.get(name)
      if (!held || names.length < exported.get(held)!) {
        out.set(name, rel)
      }
    }
  }
  return out
}

// Every spec a file under specs/ can move: those of the module itself, of the
// modules that read it (a fixture, a session .json, a data file), and of the
// modules that import those in turn. Read off the source text, since a data file
// is named in a readFileSync or built from its stem rather than imported.
function specsReading(file: string, owners: Map<string, string>) {
  const specsDir = 'website/scripts/specs/'
  const sources = new Map(
    fs
      .readdirSync(path.join(repoRoot, specsDir))
      .filter(f => f.endsWith('.ts'))
      .map(f => [
        `${specsDir}${f}`,
        fs.readFileSync(path.join(repoRoot, specsDir, f), 'utf8'),
      ]),
  )
  const base = path.basename(file)
  const naming = (needle: string) =>
    [...sources].filter(([, text]) => text.includes(needle)).map(([rel]) => rel)
  const byName = naming(base)
  const reached = new Set(
    file.endsWith('.ts')
      ? [file]
      : byName.length > 0
        ? byName
        : naming(base.split('.')[0]!),
  )
  const queue = [...reached]
  for (let module = queue.pop(); module; module = queue.pop()) {
    for (const rel of naming(`'./${path.basename(module)}'`)) {
      if (!reached.has(rel)) {
        reached.add(rel)
        queue.push(rel)
      }
    }
  }
  return [...owners].filter(([, rel]) => reached.has(rel)).map(([name]) => name)
}

// ---------------------------------------------------------------------------
// the rule table
// ---------------------------------------------------------------------------

// Modules that change how EVERY capture is produced rather than what any one of
// them shows. Matched as prefixes: `screenshot-` takes in the generator's whole
// module family, so a module split out of it is covered the day it lands.
const GLOBAL_TRIGGERS = [
  'website/scripts/generate-screenshots.ts',
  'website/scripts/screenshot-',
  'website/scripts/actions.ts',
  'website/scripts/tooltips.ts',
  // where a click on a chord or an ideogram band lands
  'website/scripts/chordAnchor.ts',
  'website/scripts/image-pipeline.ts',
  'packages/browser-test-utils/',
  // the readiness gates every capture waits on, and the callout overlay
  'products/jbrowse-capture/src/',
  'config/webpack/',
]

// The family's `.json` and `.md` files are review verdicts and notes, and its
// review modules serve the review page.
function changesEveryCapture(file: string) {
  return (
    GLOBAL_TRIGGERS.some(t => file.startsWith(t)) &&
    !/^website\/scripts\/screenshot-(review.*|.*\.(json|md))$/.test(file)
  )
}

export async function selectAffected(
  changedFiles: string[],
): Promise<Selection> {
  const workspace = readWorkspace()
  const fingerprints = buildFingerprints()
  const owners = await specFileOwners()
  const reasons: string[] = []

  const global = changedFiles.filter(changesEveryCapture)
  if (global.length > 0) {
    return {
      kind: 'all',
      reasons: [`${global[0]} changes how every capture is produced`],
    }
  }

  // dir -> package, longest first so products/jbrowse-web wins over products/
  const byDir = [...workspace.values()].sort(
    (a, b) => b.dir.length - a.dir.length,
  )

  const selected = new Set<string>()
  const affectedTypes = new Set<string>()
  const changedPlugins = new Set<string>()
  const affectedModes = new Set<ScreenshotSpec['mode']>()

  for (const file of changedFiles) {
    // 1. a file under specs/ selects the specs written from it
    if (file.startsWith('website/scripts/specs/')) {
      const from = specsReading(file, owners)
      for (const n of from) {
        selected.add(n)
      }
      reasons.push(`${file} -> ${from.length} spec(s) written from it`)
      continue
    }

    // 2. a config the specs load, or its data, selects the specs that load it:
    // the fixtures, and the demos/ files that deploy to the hosted urls
    if (file.startsWith('test_data/') || file.startsWith('demos/')) {
      // by prefix, for an index (`x.bam.bai`), a zarr directory, or an adapter
      // that takes the stem its files share
      const from = fingerprints.filter(fp =>
        [...fp.files].some(f => file.startsWith(f)),
      )
      for (const fp of from) {
        selected.add(fp.name)
      }
      reasons.push(`${file} -> ${from.length} spec(s) whose config loads it`)
      continue
    }

    // 3. a workspace source file selects through the dependency closure
    const pkg = byDir.find(p => file.startsWith(`${p.dir}/`))
    if (!pkg) {
      continue
    }

    if (APP_SHELL_PACKAGES.has(pkg.name)) {
      return {
        kind: 'all',
        reasons: [
          `${file} is app-shell code (${pkg.name}), drawn in every figure`,
        ],
      }
    }

    const dependents = dependentsOf(workspace, pkg.name)
    const pluginDirs = [...dependents]
      .map(n => workspace.get(n)!.dir)
      .filter(d => d.startsWith('plugins/'))

    const modes = [...MODE_PRODUCTS]
      .filter(([name]) => dependents.has(name))
      .map(([, mode]) => mode)
    for (const mode of modes) {
      affectedModes.add(mode)
    }

    if (pluginDirs.length === 0) {
      reasons.push(
        modes.length > 0
          ? `${file} (${pkg.name}) -> the ${modes.join(' and ')} specs`
          : `${file} (${pkg.name}) renders no figure`,
      )
      continue
    }

    for (const d of pluginDirs) {
      changedPlugins.add(d.slice('plugins/'.length))
    }
    for (const t of typesOwnedBy(pluginDirs)) {
      affectedTypes.add(t)
    }
    reasons.push(
      `${file} (${pkg.name}) -> ${pluginDirs.length} plugin(s), ${typesOwnedBy(pluginDirs).size} type(s)`,
    )
  }

  let typeMatched = 0
  for (const fp of fingerprints) {
    if (affectedModes.has(fp.mode)) {
      selected.add(fp.name)
    }
    if (affectedTypes.size === 0) {
      continue
    }
    if ([...fp.types].some(t => affectedTypes.has(t))) {
      typeMatched++
      selected.add(fp.name)
    } else if (fp.unresolved) {
      // A spec whose types could not be fully resolved cannot be ruled out, so
      // any source change keeps it in. Under-selecting is the failure mode that
      // publishes a stale figure; over-selecting only costs wall clock.
      selected.add(fp.name)
    }
  }

  // A plugin whose types no figure names can still be all over the corpus: the
  // widget/menu plugins (trix, authentication) register no track, display or
  // adapter, so nothing about a session mentions them — they only appear in a figure that CLICKS into them.
  // Matching zero specs there would mean a track-selector change never
  // re-rendered a track-selector figure, so fall back to every spec that drives
  // the UI. Derived from "owns nothing any session names" rather than a list of
  // plugin names, so a new widget plugin is covered the day it lands.
  if (affectedTypes.size > 0 && typeMatched === 0) {
    const driven = fingerprints.filter(fp => fp.hasActions)
    for (const fp of driven) {
      selected.add(fp.name)
    }
    reasons.push(
      `${[...changedPlugins].join(', ')} own no type any session names -> the ${driven.length} spec(s) that drive the UI`,
    )
  }

  if (selected.size === 0) {
    return {
      kind: 'none',
      reasons:
        reasons.length > 0 ? reasons : ['no changed file renders a figure'],
    }
  }
  return { kind: 'some', names: selected, reasons }
}

// The smallest set of specs that still puts every declared type on screen.
//
// `--affected` answers "which figures could have moved", which for a change under
// packages/core is most of them. This answers "is the app still working": a type
// that no longer launches, paints or settles fails its assertions here exactly
// as it would in the sweep. It says nothing about whether a figure is stale.
//
// Greedy, and ties break toward a spec whose app is the local build.
export function selectCover() {
  const fingerprints = buildFingerprints()
  const local = new Set(
    specs
      .filter(s => s.mode === 'url' && !s.url.startsWith('http'))
      .map(s => s.name),
  )
  const remaining = new Set(fingerprints.flatMap(f => [...f.types]))
  const names = new Set<string>()
  for (;;) {
    let best: SpecFingerprint | undefined
    let bestScore = 0
    for (const f of fingerprints) {
      if (names.has(f.name)) {
        continue
      }
      const gain = [...f.types].filter(t => remaining.has(t)).length
      const score = gain * 2 + (local.has(f.name) ? 1 : 0)
      if (gain > 0 && score > bestScore) {
        bestScore = score
        best = f
      }
    }
    if (!best) {
      break
    }
    names.add(best.name)
    for (const t of best.types) {
      remaining.delete(t)
    }
  }
  return names
}

// Changed files as `git diff <ref>` sees them: committed since <ref>,
// uncommitted, and untracked. The WORKING TREE rather than the index, since the
// question "what should I re-render" is about the files on disk.
export function changedFilesFromGit(ref: string): string[] {
  const run = (args: string[]) =>
    execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' })
      .split('\n')
      .map(s => s.trim())
      .filter(Boolean)
  return [
    ...new Set([
      // both ends of a rename, since the figures that read the old path moved too
      ...run(['diff', '--name-only', '--no-renames', ref]),
      ...run(['ls-files', '--others', '--exclude-standard']),
    ]),
  ]
}

// ---------------------------------------------------------------------------
// CLI: inspect the mapping without rendering anything
// ---------------------------------------------------------------------------

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const args = process.argv.slice(2)
  const refFlag = args.indexOf('--since')
  const ref = refFlag === -1 ? 'HEAD' : (args[refFlag + 1] ?? 'HEAD')
  const filesFlag = args.indexOf('--files')
  const explicit =
    filesFlag === -1
      ? undefined
      : (args[filesFlag + 1] ?? '').split(',').filter(Boolean)

  if (args.includes('--fingerprints')) {
    for (const fp of buildFingerprints()) {
      console.log(
        `${fp.name}\n    types=${[...fp.types].join(',') || '(none)'}${fp.unresolved ? '  [unresolved -> always affected]' : ''}`,
      )
    }
  } else {
    const changed = explicit ?? changedFilesFromGit(ref)
    console.log(
      explicit
        ? `${changed.length} file(s) given`
        : `${changed.length} changed file(s) since ${ref}`,
    )
    const sel = await selectAffected(changed)
    for (const r of sel.reasons.slice(0, 20)) {
      console.log(`  · ${r}`)
    }
    if (sel.kind === 'all') {
      console.log(`\n=> ALL ${specs.length} specs`)
    } else if (sel.kind === 'none') {
      console.log('\n=> NO specs affected')
    } else {
      console.log(`\n=> ${sel.names.size}/${specs.length} specs`)
      console.log(
        [...sel.names]
          .sort()
          .map(n => `   ${n}`)
          .join('\n'),
      )
    }
  }
}
