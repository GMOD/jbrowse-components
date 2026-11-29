import { existsSync, readFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { join } from 'node:path'

import {
  builtFiles,
  importsOf,
  pkgNameOf,
  repeatedKeys,
  sourceFiles,
  workspacePackages,
} from './workspaceImports.ts'

// The sibling of workspaceLayering.test.ts, one axis over: that file pins
// which WORKSPACE packages may depend on which, this one pins that an external
// import is declared at all. Both exist for the same reason — pnpm links every
// installed package into the root `node_modules`, so an undeclared import
// typechecks and runs here while breaking the published package for any
// consumer whose package manager does not hoist. `@jbrowse/synteny-core`
// shipped that way with `mobx` and `react`, and `@jbrowse/plugin-blat` with
// `@jbrowse/mobx-state-tree`; nothing in tree could notice.
//
// The rule: a runtime import in a package's `src/` must be in its
// `dependencies` or `peerDependencies`. A type-only import may also live in
// `devDependencies` (it costs a consumer nothing at runtime). A file the
// package's build leaves out is exempt — its tier is `devDependencies`, and
// jest resolves those from the root. Which files that is comes from the build
// config itself (`tsconfig.base.esm.json`'s `exclude`, the one definition of
// test-only source), and a package with no build of its own is held to that
// base config's rule.

const builtins = new Set(builtinModules)

interface Violation {
  pkg: string
  file: string
  spec: string
  typeOnly: boolean
  privatePackage: boolean
}

function scan(root: string) {
  const violations: Violation[] = []
  const packages = workspacePackages(root)
  const privatePackages = new Set(
    packages.filter(p => p.manifest.private).map(p => p.manifest.name),
  )
  for (const { dir, manifest } of packages) {
    const srcPath = join(dir, 'src')
    if (manifest.name && existsSync(srcPath)) {
      const runtimeTier = new Set([
        ...Object.keys(manifest.dependencies ?? {}),
        ...Object.keys(manifest.peerDependencies ?? {}),
        manifest.name,
      ])
      const devTier = new Set(Object.keys(manifest.devDependencies ?? {}))
      const built = builtFiles(root, dir)
      for (const file of sourceFiles(srcPath)) {
        if (built.has(file)) {
          for (const { spec, typeOnly } of importsOf(file)) {
            const name = pkgNameOf(spec)
            const privatePackage =
              !manifest.private && privatePackages.has(name)
            const declared =
              runtimeTier.has(name) ||
              builtins.has(name) ||
              (typeOnly && devTier.has(name))
            if (privatePackage || !declared) {
              violations.push({
                pkg: manifest.name,
                file: file.replace(`${root}/`, ''),
                spec,
                typeOnly,
                privatePackage,
              })
            }
          }
        }
      }
    }
  }
  return violations
}

// `__dirname`, not `import.meta.dirname`: jest compiles this to CJS, where
// `import.meta` is a syntax error (same as workspaceLayering.test.ts).
const repoRoot = join(__dirname, '..')

test('every external import in a package src/ is declared by that package', () => {
  const violations = scan(repoRoot)
  const report = violations.map(v =>
    v.privatePackage
      ? `${v.pkg} is published but imports the private '${v.spec}' in ${v.file}, which no consumer can install`
      : `${v.pkg} imports '${v.spec}'${v.typeOnly ? ' (type-only)' : ''} in ${v.file} without declaring it — add it to that package.json's ${v.typeOnly ? 'dependencies, peerDependencies or devDependencies' : 'dependencies or peerDependencies'}`,
  )
  expect(report).toEqual([])
})

test('repeatedKeys names a key an object repeats, and not one two objects share', () => {
  expect(
    repeatedKeys(
      '{"devDependencies":{"a":"1"},"files":["devDependencies"],"x":{"a":"2"},"devDependencies":{"a":"1"}}',
    ),
  ).toEqual(['"devDependencies"'])
})

test('no workspace package.json repeats a key, which JSON.parse would drop', () => {
  const report = workspacePackages(repoRoot).flatMap(({ dir }) =>
    repeatedKeys(readFileSync(join(dir, 'package.json'), 'utf8')).map(
      key => `${dir.replace(`${repoRoot}/`, '')}/package.json repeats ${key}`,
    ),
  )
  expect(report).toEqual([])
})
