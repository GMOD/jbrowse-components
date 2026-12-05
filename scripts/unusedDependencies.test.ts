import { existsSync } from 'node:fs'
import { join } from 'node:path'

import {
  builtFiles,
  externalManifest,
  importsOf,
  pkgNameOf,
  sourceFiles,
  workspacePackages,
} from './workspaceImports.ts'

// The inverse of declaredDependencies.test.ts: every `dependencies` and
// `peerDependencies` entry is imported by a file the package ships, or is a
// peer one of its dependencies asks for (peerDependencies.test.ts requires
// those, optional ones included when a package opts in). A leftover entry
// costs every consumer an install and hides which edges are real.

// Shipped source outside `src/`.
const extraSources: Record<string, string[]> = {
  // The Electron main process, bundled by scripts/buildElectronMain.ts.
  '@jbrowse/desktop': ['electron'],
}

// Named by the package's emitted `.d.ts` through an inferred type, so a
// consumer typechecking against it must resolve the dependency.
const namedByDeclarations: Record<string, string[]> = {
  '@jbrowse/alignments-core': ['@jbrowse/mobx-state-tree'],
  '@jbrowse/plugin-breakpoint-split-view': ['@jbrowse/display-kit'],
  '@jbrowse/plugin-config': ['rxjs'],
  '@jbrowse/plugin-gccontent': ['rxjs'],
  '@jbrowse/plugin-gff3': ['rxjs'],
  '@jbrowse/plugin-gtf': ['rxjs'],
  '@jbrowse/plugin-gwas': [
    '@gmod/newick',
    '@jbrowse/display-ui',
    '@jbrowse/tree-sidebar',
    '@jbrowse/wiggle-core',
  ],
  '@jbrowse/plugin-hic': ['rxjs'],
  '@jbrowse/plugin-legacy-jbrowse': ['rxjs'],
  '@jbrowse/plugin-maf': ['rxjs'],
  '@jbrowse/plugin-rdf': ['rxjs'],
  '@jbrowse/plugin-sequence': ['rxjs'],
  '@jbrowse/plugin-sv-inspector': [
    '@jbrowse/display-kit',
    '@jbrowse/render-core',
    '@jbrowse/synteny-core',
  ],
  '@jbrowse/plugin-wiggle': ['generic-filehandle2'],
  '@jbrowse/react-circular-genome-view2': ['@jbrowse/synteny-core'],
  '@jbrowse/tables': ['@jbrowse/alignments-core'],
}

function shippedFiles(root: string, dir: string, name: string) {
  return [
    ...(existsSync(join(dir, 'src')) ? builtFiles(root, dir) : []),
    ...(extraSources[name] ?? []).flatMap(sub =>
      [...sourceFiles(join(dir, sub))].filter(f => !/\.test\.tsx?$/.test(f)),
    ),
  ]
}

const repoRoot = join(__dirname, '..')

test('every dependency and peer dependency of a package is used', () => {
  const packages = workspacePackages(repoRoot)
  const workspace = new Map(packages.map(p => [p.manifest.name, p.manifest]))
  const report: string[] = []
  for (const { dir, manifest } of packages) {
    const name = manifest.name
    if (name) {
      const dependencies = Object.keys(manifest.dependencies ?? {})
      const imported = new Set(
        shippedFiles(repoRoot, dir, name).flatMap(f =>
          importsOf(f).map(i => pkgNameOf(i.spec)),
        ),
      )
      const askedForByDependency = new Set(
        dependencies.flatMap(dep =>
          Object.keys(
            (workspace.get(dep) ?? externalManifest(dir, dep))
              .peerDependencies ?? {},
          ),
        ),
      )
      const exempt = new Set(namedByDeclarations[name])
      for (const dep of [
        ...dependencies,
        ...Object.keys(manifest.peerDependencies ?? {}),
      ]) {
        if (
          !imported.has(dep) &&
          !askedForByDependency.has(dep) &&
          !exempt.has(dep)
        ) {
          report.push(
            `${name} declares '${dep}' but nothing it ships imports it — remove it, or move it to devDependencies if only tests or tooling use it`,
          )
        }
      }
      for (const dep of exempt) {
        if (!dependencies.includes(dep) || imported.has(dep)) {
          report.push(
            `${name}: drop '${dep}' from namedByDeclarations, it is ${imported.has(dep) ? 'imported' : 'not a dependency'}`,
          )
        }
      }
    }
  }
  expect(report).toEqual([])
})
