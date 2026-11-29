// What a workspace package imports and declares, shared by
// declaredDependencies.test.ts (every import is declared) and
// unusedDependencies.test.ts (every declaration is imported).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

import ts from 'typescript'

import { workspaceFolders } from './releaseWorkspaces.ts'

export interface Manifest {
  name?: string
  private?: boolean
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  peerDependenciesMeta?: Record<string, { optional?: boolean }>
  devDependencies?: Record<string, string>
}

export function readManifest(path: string) {
  return JSON.parse(readFileSync(path, 'utf8')) as Manifest
}

// JSON.parse keeps the last of two same-named keys, so a manifest that merged
// two branches' `devDependencies` blocks silently drops one of them.
export function repeatedKeys(json: string) {
  const objects: (Set<string> | undefined)[] = []
  const repeated: string[] = []
  const tokens = json.match(/"(?:[^"\\]|\\.)*"|[{}[\]:]/g) ?? []
  tokens.forEach((token, i) => {
    if (token === '{') {
      objects.push(new Set())
    } else if (token === '[') {
      objects.push(undefined)
    } else if (token === '}' || token === ']') {
      objects.pop()
    } else if (tokens[i + 1] === ':') {
      const keys = objects.at(-1)
      if (keys?.has(token)) {
        repeated.push(token)
      }
      keys?.add(token)
    }
  })
  return repeated
}

export function workspacePackages(root: string) {
  return workspaceFolders(root)
    .filter(folder => existsSync(join(root, folder)))
    .flatMap(folder =>
      readdirSync(join(root, folder)).map(dir => join(root, folder, dir)),
    )
    .filter(dir => existsSync(join(dir, 'package.json')))
    .map(dir => ({ dir, manifest: readManifest(join(dir, 'package.json')) }))
}

// Some packages' `exports` hide `./package.json`, so fall back to walking up
// from the resolved entry point.
export function externalManifest(fromDir: string, name: string) {
  const req = createRequire(join(fromDir, 'package.json'))
  try {
    return readManifest(req.resolve(`${name}/package.json`))
  } catch {
    let dir = dirname(req.resolve(name))
    while (dir !== dirname(dir)) {
      const p = join(dir, 'package.json')
      if (existsSync(p)) {
        const m = readManifest(p)
        if (m.name === name) {
          return m
        }
      }
      dir = dirname(dir)
    }
    throw new Error(`no package.json found for ${name} from ${fromDir}`)
  }
}

export function pkgNameOf(spec: string) {
  return spec.startsWith('@')
    ? spec.split('/').slice(0, 2).join('/')
    : spec.split('/')[0]!
}

export function* sourceFiles(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') {
        yield* sourceFiles(p)
      }
    } else if (/\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts')) {
      yield p
    }
  }
}

// The files of `src/` a package's build emits: its own build config's, or
// `tsconfig.base.esm.json`'s rule for a package with no build of its own.
// That config's `exclude` is the one definition of test-only source.
export function builtFiles(root: string, pkgDir: string) {
  const buildConfig =
    ['tsconfig.build.esm.json', 'tsconfig.build.json']
      .map(name => join(pkgDir, name))
      .find(existsSync) ?? join(root, 'tsconfig.base.esm.json')
  return new Set(
    ts.parseJsonConfigFileContent(
      { extends: buildConfig },
      ts.sys,
      pkgDir,
      undefined,
      join(pkgDir, 'tsconfig.declaredDependencies.json'),
    ).fileNames,
  )
}

// Comments first, so a JSDoc line quoting `import('x')` is not an import
// (display-ui's importGraph.node.ts has exactly that). Crude — a template
// literal holding comment-like text loses its imports too — but a checker may
// under-read source; what it may not do is report the quote.
function stripComments(text: string) {
  return text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/\/\/.*/g, '')
}

// The clause between `import` and `from` is spelled out rather than matched
// as "anything up to from" so a multi-line `{ … }` list is read without letting
// the match run on through code to some later `from '…'`.
const importRe =
  /(?:^|\n)\s*(?:import|export)\s+(type\s+)?(?:[\w$]+\s*,\s*)?(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?|[\w$]+)\s*from\s+['"]([^'"]+)['"]|(?:^|\n)\s*import\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g

export function importsOf(file: string) {
  return [...stripComments(readFileSync(file, 'utf8')).matchAll(importRe)]
    .map(m => ({ spec: m[2] ?? m[3] ?? m[4], typeOnly: !!m[1] }))
    .filter(
      (i): i is { spec: string; typeOnly: boolean } =>
        i.spec !== undefined &&
        !i.spec.startsWith('.') &&
        !i.spec.startsWith('node:'),
    )
}
